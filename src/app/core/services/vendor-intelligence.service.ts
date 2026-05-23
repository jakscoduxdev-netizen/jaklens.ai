import { Injectable } from '@angular/core';
import { ExtractedData, Document } from '../models/document.model';

export interface VendorProfile {
  id: string;
  name: string;
  taxId: string;
  currency: string;
  paymentTerms: string;
  invoiceCount: number;
  lastSeen: string;
  nameAliases: string[];
}

export interface SmartContext {
  prefilledData: Partial<ExtractedData>;
  fieldConfidence: Record<string, number>;
  vendorProfile: VendorProfile | null;
  lineItemsOnlyMode: boolean; // true = skip full extraction, only ask LLM for line items
}

@Injectable({ providedIn: 'root' })
export class VendorIntelligenceService {

  private get api(): any {
    return (window as any).electronAPI;
  }

  /**
   * Main entry — builds a SmartContext from rules + vendor memory.
   * Always safe: returns empty context on any failure.
   */
  async buildSmartContext(rawText: string): Promise<SmartContext> {
    try {
      const rules = this.extractByRules(rawText);
      const fieldConfidence = rules.confidence;
      const vendorProfile = await this.findVendor(rules.vendorName, rawText).catch(() => null);

      const prefilledData: Partial<ExtractedData> = {
        vendorName:    rules.vendorName    || vendorProfile?.name         || '',
        taxId:         rules.taxId         || vendorProfile?.taxId        || '',
        invoiceNumber: rules.invoiceNumber || '',
        invoiceDate:   rules.invoiceDate   || '',
        dueDate:       rules.dueDate       || '',
        paymentTerms:  rules.paymentTerms  || vendorProfile?.paymentTerms || '',
        grandTotal:    rules.grandTotal    || 0,
        subtotal:      rules.subtotal      || 0,
        taxAmount:     rules.taxAmount     || 0,
        lineItems:     []
      };

      // Apply stored corrections on top of prefilled values
      if (vendorProfile) {
        const corrections = await this.getCorrections(vendorProfile.name).catch(() => []);
        for (const c of corrections) {
          const field = c.field as keyof ExtractedData;
          if ((prefilledData as any)[field] === c.wrongValue) {
            (prefilledData as any)[field] = c.correctValue;
            rules.confidence[c.field] = 100;
          }
        }
      }

      // lineItemsOnly: header fields already known — only send LLM the table section
      const lineItemsOnlyMode =
        (fieldConfidence['grandTotal'] >= 70) &&
        (fieldConfidence['vendorName'] >= 50 || !!vendorProfile) &&
        (fieldConfidence['invoiceNumber'] >= 60 || fieldConfidence['invoiceDate'] >= 60);

      console.log(`[Intelligence] lineItemsOnlyMode=${lineItemsOnlyMode} (grandTotal=${fieldConfidence['grandTotal']}, vendor=${fieldConfidence['vendorName']}, inv#=${fieldConfidence['invoiceNumber']})`);

      return { prefilledData, fieldConfidence: rules.confidence, vendorProfile, lineItemsOnlyMode };
    } catch (e) {
      console.warn('[Intelligence] buildSmartContext failed (non-fatal):', e);
      return { prefilledData: {} as Partial<ExtractedData>, fieldConfidence: {}, vendorProfile: null, lineItemsOnlyMode: false };
    }
  }

  /**
   * Pure regex rule extraction — runs entirely in the browser, zero latency.
   */
  extractByRules(rawText: string): {
    vendorName: string; taxId: string; invoiceNumber: string;
    invoiceDate: string; dueDate: string; paymentTerms: string;
    grandTotal: number; subtotal: number; taxAmount: number;
    confidence: Record<string, number>;
  } {
    const confidence: Record<string, number> = {};
    const text = this.normalizeNumerals(rawText);

    // ── Invoice Number ────────────────────────────────────────────────────────
    const invMatch = text.match(
      /(?:invoice\s*(?:no\.?|num(?:ber)?|#)?|inv\.?\s*(?:no\.?|#)?|فاتورة\s*رقم|رقم\s*الفاتورة|رقم)[:\s#]*([A-Z0-9\-\/]{2,25})/i
    );
    const invoiceNumber = invMatch?.[1]?.trim() || '';
    confidence['invoiceNumber'] = invoiceNumber ? 80 : 0;

    // ── Dates ─────────────────────────────────────────────────────────────────
    const labeledDateMatch = text.match(
      /(?:invoice\s*date|date\s*of\s*invoice|تاريخ\s*الفاتورة|التاريخ)[:\s]*(\d{1,4}[\/\-\.]\d{1,2}[\/\-\.]\d{2,4})/i
    );
    const allDates = text.match(/\d{1,4}[\/\-\.]\d{1,2}[\/\-\.]\d{2,4}/g) || [];
    const invoiceDate = labeledDateMatch?.[1]
      ? this.normalizeDate(labeledDateMatch[1])
      : (allDates[0] ? this.normalizeDate(allDates[0]) : '');
    const dueDate = allDates[1] ? this.normalizeDate(allDates[1]) : '';
    confidence['invoiceDate'] = invoiceDate ? (labeledDateMatch ? 85 : 50) : 0;
    confidence['dueDate']     = dueDate ? 50 : 0;

    // ── Grand Total ───────────────────────────────────────────────────────────
    const totalMatch = text.match(
      /(?:grand\s*total|total\s*amount|amount\s*due|net\s*payable|balance\s*due|الإجمالي(?:\s*الكلي)?|المجموع(?:\s*الكلي)?|إجمالي\s*المبلغ|المبلغ\s*الإجمالي)[:\s]*([0-9]+(?:[.,][0-9]+)?)/i
    );
    const grandTotal = totalMatch ? parseFloat(totalMatch[1].replace(',', '')) : 0;
    confidence['grandTotal'] = grandTotal > 0 ? 85 : 0;

    // ── Subtotal ──────────────────────────────────────────────────────────────
    const subMatch = text.match(
      /(?:sub\s*total|subtotal|المجموع\s*الفرعي|قبل\s*الضريبة)[:\s]*([0-9]+(?:[.,][0-9]+)?)/i
    );
    const subtotal = subMatch ? parseFloat(subMatch[1].replace(',', '')) : 0;

    // ── Tax Amount ────────────────────────────────────────────────────────────
    const taxAmtMatch = text.match(
      /(?:vat\s*amount|tax\s*amount|ضريبة\s*القيمة\s*المضافة|مبلغ\s*الضريبة)[:\s]*([0-9]+(?:[.,][0-9]+)?)/i
    );
    const taxAmount = taxAmtMatch ? parseFloat(taxAmtMatch[1].replace(',', '')) : 0;

    // ── Tax / VAT ID ──────────────────────────────────────────────────────────
    const taxIdMatch = text.match(
      /(?:vat\s*(?:no\.?|num(?:ber)?|reg(?:\.|\s*no\.?)?)?|tax\s*(?:id|no\.?|reg)|trn|crn|الرقم\s*الضريبي|رقم\s*التسجيل\s*الضريبي)[:\s#]*([A-Z0-9\-]{5,25})/i
    );
    const taxId = taxIdMatch?.[1]?.trim() || '';
    confidence['taxId'] = taxId ? 90 : 0;

    // ── Payment Terms ─────────────────────────────────────────────────────────
    const termsMatch = text.match(/\b(NET\s*\d+|DUE\s*ON\s*RECEIPT|CASH\s*ON\s*DELIVERY|IMMEDIATE)\b/i);
    const paymentTerms = termsMatch?.[1]?.toUpperCase().trim() || '';
    confidence['paymentTerms'] = paymentTerms ? 90 : 0;

    // ── Vendor Name ───────────────────────────────────────────────────────────
    // Use the first meaningful non-numeric, non-keyword line
    const lines = rawText.split('\n').map(l => l.trim()).filter(l => l.length > 2 && l.length < 80);
    const vendorLine = lines.find(l =>
      !/^[\d\s\W]+$/.test(l) &&
      !/(?:invoice|فاتورة|receipt|bill|tax|date|total|due|payment)/i.test(l)
    );
    const vendorName = vendorLine?.replace(/[0-9]/g, '').trim() || '';
    confidence['vendorName'] = vendorName ? 50 : 0;

    return { vendorName, taxId, invoiceNumber, invoiceDate, dueDate, paymentTerms, grandTotal, subtotal, taxAmount, confidence };
  }

  /**
   * Looks up a vendor in the local SQLite DB by name similarity.
   */
  async findVendor(vendorName: string, rawText: string): Promise<VendorProfile | null> {
    if (!this.api?.searchVendor) return null;
    const name = vendorName || rawText.split('\n')[0]?.trim() || '';
    if (name.length < 2) return null;
    return this.api.searchVendor(name).catch(() => null);
  }

  /**
   * Fetch stored corrections for a vendor.
   */
  async getCorrections(vendorName: string): Promise<{ field: string; wrongValue: string; correctValue: string }[]> {
    if (!this.api?.getCorrections || !vendorName) return [];
    return this.api.getCorrections(vendorName).catch(() => []);
  }

  /**
   * Save or update vendor profile after a successful extraction.
   * Safe — never throws.
   */
  async saveVendorProfile(doc: Document): Promise<void> {
    if (!this.api?.saveVendor || !doc.extractedData?.vendorName) return;
    try {
      const name = doc.extractedData.vendorName.trim();
      const id   = 'vendor_' + name.toLowerCase().replace(/\s+/g, '_').replace(/[^a-z0-9_؀-ۿ]/g, '').substring(0, 60);
      await this.api.saveVendor({
        id,
        name,
        taxId:        doc.extractedData.taxId        || '',
        currency:     doc.currency                   || 'USD',
        paymentTerms: doc.extractedData.paymentTerms || '',
        lastSeen:     new Date().toISOString(),
        nameAliases:  [name]
      });
      console.log(`[Intelligence] Vendor profile saved: "${name}"`);
    } catch (e) {
      console.warn('[Intelligence] saveVendorProfile failed (non-fatal):', e);
    }
  }

  /**
   * Detect field changes between AI result and manual correction, then persist them.
   * Safe — never throws.
   */
  async detectAndSaveCorrections(vendorName: string, aiData: ExtractedData, correctedData: ExtractedData): Promise<void> {
    if (!vendorName || !this.api?.saveCorrection) return;
    const trackFields: (keyof ExtractedData)[] = ['vendorName', 'taxId', 'invoiceNumber', 'paymentTerms', 'invoiceDate', 'dueDate'];
    for (const field of trackFields) {
      try {
        const aiVal        = String((aiData as any)[field]        || '').trim();
        const correctedVal = String((correctedData as any)[field] || '').trim();
        if (aiVal && correctedVal && aiVal !== correctedVal) {
          await this.api.saveCorrection({ vendorName, field, wrongValue: aiVal, correctValue: correctedVal });
          console.log(`[Intelligence] Correction saved — "${field}": "${aiVal}" → "${correctedVal}"`);
        }
      } catch { /* non-fatal */ }
    }
  }

  // ── Helpers ──────────────────────────────────────────────────────────────────

  private normalizeNumerals(text: string): string {
    const arabic = ['٠','١','٢','٣','٤','٥','٦','٧','٨','٩'];
    let out = text;
    arabic.forEach((d, i) => { out = out.replace(new RegExp(d, 'g'), String(i)); });
    return out.replace(/٫/g, '.');
  }

  private normalizeDate(dateStr: string): string {
    if (!dateStr) return '';
    const parts = dateStr.split(/[\/\-\.]/);
    if (parts.length !== 3) return dateStr;
    const [a, b, c] = parts.map(p => p.padStart(2, '0'));
    if (a.length === 4) return `${a}-${b}-${c}`;         // YYYY-MM-DD
    if (c.length === 4) return `${c}-${b}-${a}`;         // DD/MM/YYYY
    if (c.length === 2) return `20${c}-${b}-${a}`;       // DD/MM/YY
    return dateStr;
  }
}
