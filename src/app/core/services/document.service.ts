import { Injectable, NgZone } from '@angular/core';
import { BehaviorSubject, Observable, from, of, throwError } from 'rxjs';
import { catchError, map, switchMap } from 'rxjs/operators';
import { Document, DocStatus, ExtractedData, LineItem, AuditLog } from '../models/document.model';
import { VendorIntelligenceService } from './vendor-intelligence.service';
import { CurrencyService } from './currency.service';

@Injectable({
  providedIn: 'root'
})
export class DocumentService {
  private documentsSubject = new BehaviorSubject<Document[]>([]);
  public documents$ = this.documentsSubject.asObservable();

  private processingQueue: string[] = [];
  private currentProcessingId?: string;

  private processingProgress: { [id: string]: number } = {};
  private progressIntervals: { [id: string]: any } = {};

  public getProcessingProgress(id: string): number {
    return this.processingProgress[id] || 0;
  }

  public startProgressSimulation(id: string): void {
    if (this.progressIntervals[id]) return;

    this.processingProgress[id] = 10;
    this.documentsSubject.next([...this.documentsSubject.value]);

    this.progressIntervals[id] = setInterval(() => {
      const current = this.processingProgress[id] || 10;
      if (current < 90) {
        this.processingProgress[id] = current + Math.floor(Math.random() * 8) + 2;
      } else if (current < 98) {
        this.processingProgress[id] = current + 1;
      }
      this.documentsSubject.next([...this.documentsSubject.value]);
    }, 300);
  }

  public stopProgressSimulation(id: string, isSuccess: boolean): void {
    if (this.progressIntervals[id]) {
      clearInterval(this.progressIntervals[id]);
      delete this.progressIntervals[id];
    }

    if (isSuccess) {
      this.processingProgress[id] = 100;
      this.documentsSubject.next([...this.documentsSubject.value]);
      
      setTimeout(() => {
        delete this.processingProgress[id];
        this.documentsSubject.next([...this.documentsSubject.value]);
      }, 1000);
    } else {
      delete this.processingProgress[id];
      this.documentsSubject.next([...this.documentsSubject.value]);
    }
  }

  public getQueuePosition(id: string): number {
    const idx = this.processingQueue.indexOf(id);
    if (idx !== -1) {
      return idx + 1;
    }
    if (this.currentProcessingId === id) {
      return 0;
    }
    return -1;
  }

  constructor(
    private intelligence: VendorIntelligenceService,
    private currencyService: CurrencyService,
    private zone: NgZone
  ) {
    const api = (window as any).electronAPI;
    if (api && typeof api.getDocuments === 'function') {
      api.getDocuments().then((docs: Document[]) => {
        this.zone.run(() => {
          if (docs && docs.length > 0) {
            // Filter out dummy/mock seed documents starting with 'doc_00' to keep it completely clean
            const realDocs = docs.filter(d => !d.id.startsWith('doc_00'));
            this.documentsSubject.next(realDocs);
          } else {
            this.initializeMockData();
          }
        });
      }).catch((err: any) => {
        console.error('[DocumentService] Failed to load documents from SQLite:', err);
        this.zone.run(() => {
          this.initializeMockData();
        });
      });
    } else {
      this.initializeMockData();
    }
  }

  private initializeMockData() {
    this.documentsSubject.next([]);
  }

  public getDocuments(): Observable<Document[]> {
    return this.documents$;
  }

  public getDocumentById(id: string): Observable<Document | undefined> {
    return this.documents$.pipe(map(docs => docs.find(d => d.id === id)));
  }

  // ── Upload ─────────────────────────────────────────────────────────────────
  // rawText: text extracted from text-based PDFs via pdfjs-dist
  // base64Image: base64 of image files or scanned PDFs for vision models
  public uploadDocument(
    fileName: string,
    fileSize: number,
    rawText?: string,
    base64Image?: string,
    fileBase64?: string,
    filePath?: string
  ): Observable<Document> {
    const tempId = 'doc_' + Math.random().toString(36).substr(2, 9);
    const hasText = !!(rawText && rawText.trim().length > 50);
    const hasImage = !!(base64Image && base64Image.length > 100);

    const newDoc: Document = {
      id: tempId,
      fileName,
      fileSize,
      vendor: 'Pending Extraction',
      amount: 0,
      currency: this.currencyService.selected(),
      status: 'uploaded',
      createdAt: new Date().toISOString(),
      rawText: rawText || '',
      base64Image: base64Image || '',
      fileBase64: fileBase64 || '',
      filePath: filePath || '',
      auditLogs: [{
        id: 'log_' + Math.random().toString(36).substr(2, 9),
        timestamp: new Date().toISOString(),
        user: 'System Ingest',
        action: 'Document Uploaded',
        notes: hasText
          ? `"${fileName}" uploaded — ${rawText!.length} chars extracted from PDF text. Ready for AI extraction.`
          : hasImage
          ? `"${fileName}" uploaded — stored as base64 for vision model extraction.`
          : `"${fileName}" uploaded — no text extractable. Check file format.`
      }]
    };

    const current = this.documentsSubject.value;
    this.documentsSubject.next([newDoc, ...current]);
    this.persistDoc(newDoc);
    return of(newDoc);
  }

  // ── AI Processing ──────────────────────────────────────────────────────────
  public processDocument(id: string): Observable<Document | undefined> {
    const currentDocs = [...this.documentsSubject.value];
    const docIndex = currentDocs.findIndex(d => d.id === id);
    if (docIndex === -1) return of(undefined);

    const doc = { ...currentDocs[docIndex] };
    
    if (this.processingQueue.includes(id) || this.currentProcessingId === id || doc.status === 'processing' || doc.status === 'queued') {
      return this.getDocumentById(id);
    }

    doc.status = 'queued';
    doc.auditLogs = [...doc.auditLogs, {
      id: 'log_' + Math.random().toString(36).substr(2, 9),
      timestamp: new Date().toISOString(),
      user: 'System Orchestrator',
      action: 'Added to Processing Queue',
      notes: 'Placed in sequential line for AI information extraction.'
    }];
    currentDocs[docIndex] = doc;
    this.documentsSubject.next(currentDocs);
    this.persistDoc(doc);

    this.processingQueue.push(id);

    setTimeout(() => {
      this.processNextInQueue();
    }, 0);

    return this.getDocumentById(id);
  }

  private processNextInQueue(): void {
    if (this.currentProcessingId || this.processingQueue.length === 0) {
      return;
    }

    const nextId = this.processingQueue.shift()!;
    this.currentProcessingId = nextId;

    this.runAIExtractionPipeline(nextId).subscribe({
      next: (updatedDoc) => {
        console.log(`[DocumentService] Sequential processing of ${nextId} completed successfully.`);
        this.currentProcessingId = undefined;
        this.processNextInQueue();
      },
      error: (err) => {
        console.error(`[DocumentService] Sequential processing of ${nextId} failed:`, err);
        this.currentProcessingId = undefined;
        this.processNextInQueue();
      }
    });
  }

  public runAIExtractionPipeline(id: string): Observable<Document | undefined> {
    const currentDocs = [...this.documentsSubject.value];
    const docIndex = currentDocs.findIndex(d => d.id === id);
    if (docIndex === -1) return of(undefined);

    const doc = { ...currentDocs[docIndex] };
    const hasNativeLlama = typeof window !== 'undefined' && !!(window as any).electronAPI?.runNativeLlamaExtraction;
    const hasText = !!(doc.rawText && doc.rawText.trim().length > 5);
    const hasImage = !!(doc.base64Image && doc.base64Image.length > 100);
    const canExtract = hasNativeLlama && (hasText || hasImage);

    doc.status = 'processing';
    this.startProgressSimulation(id);
    doc.auditLogs = [...doc.auditLogs, {
      id: 'log_' + Math.random().toString(36).substr(2, 9),
      timestamp: new Date().toISOString(),
      user: 'System Orchestrator',
      action: 'AI Processing Started',
      notes: 'Using Embedded Llama.cpp via Electron native bridge.'
    }];
    currentDocs[docIndex] = doc;
    this.documentsSubject.next(currentDocs);

    console.log(`[ProcessDoc] nativeLlama=${hasNativeLlama} hasText=${hasText} hasImage=${hasImage}`);

    if (canExtract) {
      const inputContent = hasText ? doc.rawText! : doc.base64Image!;

      // Build smart context (rules + vendor memory) before calling LLM — non-blocking fallback
      return from(this.intelligence.buildSmartContext(doc.rawText || '').catch(() => ({ prefilledData: {} as Partial<ExtractedData>, fieldConfidence: {} as Record<string, number>, vendorProfile: null, lineItemsOnlyMode: false }))).pipe(
        switchMap(smartContext => {
          console.log(`[Intelligence] Smart context built — vendor: "${smartContext.prefilledData.vendorName || 'unknown'}", prefilled fields: ${Object.keys(smartContext.fieldConfidence).filter(k => smartContext.fieldConfidence[k] > 0).join(', ') || 'none'}`);

          const lineItemsOnly = smartContext.lineItemsOnlyMode;
          console.log(`[ProcessDoc] lineItemsOnly=${lineItemsOnly}`);
          const extractionRequest = from(
            (window as any).electronAPI.runNativeLlamaExtraction(inputContent, { lineItemsOnly })
          );

          return extractionRequest.pipe(
        map((extracted: any) => {
          console.log('[ProcessDoc] Embedded Llama.cpp extracted:', extracted);

          // lineItemsOnly: LLM returned only { lineItems }, merge with smart prefill for header fields
          if (lineItemsOnly && smartContext.prefilledData) {
            const pf = smartContext.prefilledData;
            const items = Array.isArray(extracted) ? extracted : (extracted?.lineItems || []);
            const merged = {
              vendorName:    pf.vendorName    || '',
              taxId:         pf.taxId         || '',
              invoiceNumber: pf.invoiceNumber || '',
              invoiceDate:   pf.invoiceDate   || '',
              dueDate:       pf.dueDate       || '',
              paymentTerms:  pf.paymentTerms  || '',
              subtotal:      pf.subtotal      || 0,
              taxAmount:     pf.taxAmount     || 0,
              grandTotal:    pf.grandTotal    || 0,
              lineItems:     items
            };
            extracted = merged;
          }

          // 1. Ensure extracted is a JS object (could be returned as string)
          let data = extracted;
          if (typeof data === 'string') {
            try {
              const cleaned = data.trim()
                .replace(/^```json\s*/i, '')
                .replace(/^```\s*/i, '')
                .replace(/\s*```$/i, '')
                .trim();
              data = JSON.parse(cleaned);
            } catch (e: any) {
              console.error('[ProcessDoc] Failed to parse extracted string:', e);
              data = {};
            }
          }

          if (!data) data = {};

          // 2. Robust fuzzy mapping of keys (supporting camelCase, snake_case, and alternate naming)
          const extractedVendorName = data.vendorName || data.vendor_name || data.vendor || '';
          const extractedTaxId = data.taxId || data.tax_id || data.taxReg || data.tax_reg || '';
          const extractedInvoiceNumber = data.invoiceNumber || data.invoice_number || data.invoiceNo || data.invoice_no || data.invoice || '';
          const extractedInvoiceDate = data.invoiceDate || data.invoice_date || data.date || '';
          const extractedDueDate = data.dueDate || data.due_date || data.due || '';
          const extractedPaymentTerms = data.paymentTerms || data.payment_terms || data.terms || '';
          
          const extractedTaxAmount = this.normalizeNumerals(data.taxAmount ?? data.tax_amount ?? data.tax ?? 0);
          const extractedSubtotal = this.normalizeNumerals(data.subtotal ?? data.sub_total ?? 0);
          const extractedGrandTotal = this.normalizeNumerals(data.grandTotal ?? data.grand_total ?? data.total ?? data.totalAmount ?? data.total_amount ?? 0);
          const rawLineItems = data.lineItems || data.line_items || data.items || [];

          // Fuzzy-parse backup parameters from raw OCR text if the model returned empty/malformed values
          const grandTotal = extractedGrandTotal || this.runFuzzyNumericFallback(doc.rawText || '', 0);
          const vendorName = extractedVendorName || this.runFuzzyVendorFallback(doc.rawText || '', '');

          if (!grandTotal && !vendorName && (!rawLineItems || rawLineItems.length === 0)) {
            throw new Error('Embedded Llama.cpp read the document but could not extract structured billing parameters. Please verify file legibility.');
          }

          const freshDocs = [...this.documentsSubject.value];
          const idx = freshDocs.findIndex(d => d.id === id);
          if (idx === -1) return undefined;

          const updatedDoc = { ...freshDocs[idx] };
          const lineItems = (rawLineItems || []).map((item: any) => {
            const desc = item.description || item.desc || '';
            const qty = this.normalizeNumerals(item.quantity ?? item.qty ?? 1) || 1;
            const price = this.normalizeNumerals(item.unitPrice ?? item.unit_price ?? item.price ?? item.rate ?? 0);
            const amt = this.normalizeNumerals(item.amount ?? item.total ?? item.line_total ?? item.lineTotal ?? 0);
            return {
              id: 'li_' + Math.random().toString(36).substr(2, 9),
              description: String(desc),
              quantity: qty,
              unitPrice: price || amt || 0,
              amount: amt || price || 0
            };
          });

          const taxAmount = extractedTaxAmount || 0;
          const subtotal = extractedSubtotal || (grandTotal - taxAmount);

          updatedDoc.status = 'extracted';
          updatedDoc.confidenceScore = hasText ? 100 : 85;
          updatedDoc.vendor = vendorName || updatedDoc.vendor;
          updatedDoc.amount = grandTotal || updatedDoc.amount;
          // Smart prefill: use rules/vendor memory for any field the LLM missed
          const pf = smartContext.prefilledData;
          updatedDoc.extractedData = {
            vendorName:    vendorName                        || pf.vendorName    || '',
            taxId:         String(extractedTaxId             || pf.taxId         || ''),
            invoiceNumber: String(extractedInvoiceNumber     || pf.invoiceNumber || ''),
            invoiceDate:   String(extractedInvoiceDate       || pf.invoiceDate   || ''),
            dueDate:       String(extractedDueDate           || pf.dueDate       || ''),
            paymentTerms:  String(extractedPaymentTerms      || pf.paymentTerms  || ''),
            subtotal,
            taxAmount,
            grandTotal: grandTotal || (pf.grandTotal as number) || updatedDoc.amount,
            lineItems
          };

          const prefillApplied = Object.keys(pf).filter(k => pf[k as keyof typeof pf] && !(extracted as any)[k]).join(', ');
          updatedDoc.auditLogs = [...updatedDoc.auditLogs, {
            id: 'log_' + Math.random().toString(36).substr(2, 9),
            timestamp: new Date().toISOString(),
            user: 'Embedded Llama.cpp Engine',
            action: 'AI Extraction Completed',
            notes: [
              hasText ? `Text-based PDF — ${lineItems.length} line item(s). Confidence: 100%.` : `Vision/scanned — ${lineItems.length} line item(s). Confidence: 85%.`,
              prefillApplied ? `Smart prefill applied for: ${prefillApplied}.` : ''
            ].filter(Boolean).join(' ')
          }];

          this.stopProgressSimulation(id, true);
          freshDocs[idx] = updatedDoc;
          this.documentsSubject.next(freshDocs);
          this.persistDoc(updatedDoc);

          // Save vendor profile for future invoices (non-blocking)
          this.intelligence.saveVendorProfile(updatedDoc);

          return updatedDoc;
        }),
        catchError((err) => {
          this.stopProgressSimulation(id, false);
          console.error('[ProcessDoc] Embedded Llama.cpp EXTRACTION FAILED!', err);

          const freshDocs = [...this.documentsSubject.value];
          const idx = freshDocs.findIndex(d => d.id === id);
          if (idx !== -1) {
            const updatedDoc = { ...freshDocs[idx] };
            updatedDoc.status = 'uploaded';
            updatedDoc.auditLogs = [...updatedDoc.auditLogs, {
              id: 'log_' + Math.random().toString(36).substr(2, 9),
              timestamp: new Date().toISOString(),
              user: 'System Orchestrator',
              action: 'AI Extraction Failed',
              notes: `Embedded Llama.cpp failed: ${err.message || err}`
            }];
            freshDocs[idx] = updatedDoc;
            this.documentsSubject.next(freshDocs);
            this.persistDoc(updatedDoc);
          }
          return throwError(() => err);
        })
          ); // end extractionRequest.pipe
        })   // end switchMap
      );     // end from(buildSmartContext).pipe
    }

    // ── NO CONTENT OR ENGINE UNAVAILABLE ─────────────────────────────────────
    const freshDocs = [...this.documentsSubject.value];
    const idx = freshDocs.findIndex(d => d.id === id);
    const errorMsg = hasNativeLlama
      ? 'The document has no extractable text or image content. Please upload a higher-resolution file.'
      : 'Embedded Llama.cpp engine is not available. Please ensure the desktop app is running with the native bridge enabled.';

    this.stopProgressSimulation(id, false);
    if (idx !== -1) {
      const updatedDoc = { ...freshDocs[idx] };
      updatedDoc.status = 'uploaded';
      updatedDoc.auditLogs = [...updatedDoc.auditLogs, {
        id: 'log_' + Math.random().toString(36).substr(2, 9),
        timestamp: new Date().toISOString(),
        user: 'System Orchestrator',
        action: 'AI Extraction Blocked',
        notes: errorMsg
      }];
      freshDocs[idx] = updatedDoc;
      this.documentsSubject.next(freshDocs);
      this.persistDoc(updatedDoc);
    }
    return throwError(() => new Error(errorMsg));
  }

  // ── Approve ────────────────────────────────────────────────────────────────
  public approveDocument(id: string, comment?: string): Observable<Document | undefined> {
    const currentDocs = [...this.documentsSubject.value];
    const idx = currentDocs.findIndex(d => d.id === id);
    if (idx === -1) return of(undefined);

    const doc = { ...currentDocs[idx] };
    doc.status = 'approved';
    doc.auditLogs = [...doc.auditLogs, {
      id: 'log_' + Math.random().toString(36).substr(2, 9),
      timestamp: new Date().toISOString(),
      user: 'sarah.connor@jaslens.ai',
      action: 'Document Approved',
      notes: comment || 'Approved for disbursement matching guidelines'
    }];

    currentDocs[idx] = doc;
    this.documentsSubject.next(currentDocs);
    this.persistDoc(doc);
    return of(doc);
  }

  // ── Reject ─────────────────────────────────────────────────────────────────
  public rejectDocument(id: string, reason: string): Observable<Document | undefined> {
    const currentDocs = [...this.documentsSubject.value];
    const idx = currentDocs.findIndex(d => d.id === id);
    if (idx === -1) return of(undefined);

    const doc = { ...currentDocs[idx] };
    doc.status = 'rejected';
    doc.auditLogs = [...doc.auditLogs, {
      id: 'log_' + Math.random().toString(36).substr(2, 9),
      timestamp: new Date().toISOString(),
      user: 'sarah.connor@jaslens.ai',
      action: 'Document Rejected',
      notes: `Rejection Reason: ${reason}`
    }];

    currentDocs[idx] = doc;
    this.documentsSubject.next(currentDocs);
    this.persistDoc(doc);
    return of(doc);
  }

  // ── Manual Field Correction ────────────────────────────────────────────────
  public updateDocumentData(id: string, updatedData: ExtractedData): Observable<Document | undefined> {
    const currentDocs = [...this.documentsSubject.value];
    const idx = currentDocs.findIndex(d => d.id === id);
    if (idx === -1) return of(undefined);

    const doc = { ...currentDocs[idx] };

    // Learn from corrections — save field changes to vendor memory (non-blocking)
    if (doc.extractedData && doc.extractedData.vendorName) {
      this.intelligence.detectAndSaveCorrections(doc.extractedData.vendorName, doc.extractedData, updatedData);
    }

    doc.extractedData = updatedData;
    doc.vendor = updatedData.vendorName;
    doc.amount = updatedData.grandTotal;
    doc.confidenceScore = 100;
    doc.auditLogs = [...doc.auditLogs, {
      id: 'log_' + Math.random().toString(36).substr(2, 9),
      timestamp: new Date().toISOString(),
      user: 'sarah.connor@jaslens.ai',
      action: 'AI Fields Corrected Manually',
      notes: 'Adjusted billing amounts or metadata fields via form review.'
    }];

    currentDocs[idx] = doc;
    this.documentsSubject.next(currentDocs);
    this.persistDoc(doc);
    return of(doc);
  }

  // ── Manual Raw Text Correction ─────────────────────────────────────────────
  public updateDocumentRawText(id: string, rawText: string): Observable<Document | undefined> {
    const currentDocs = [...this.documentsSubject.value];
    const idx = currentDocs.findIndex(d => d.id === id);
    if (idx === -1) return of(undefined);

    const doc = { ...currentDocs[idx] };
    doc.rawText = rawText;
    doc.auditLogs = [...doc.auditLogs, {
      id: 'log_' + Math.random().toString(36).substr(2, 9),
      timestamp: new Date().toISOString(),
      user: 'sarah.connor@jaslens.ai',
      action: 'Raw Text Adjusted Manually',
      notes: 'Manually corrected document text content via OCR editor panel.'
    }];

    currentDocs[idx] = doc;
    this.documentsSubject.next(currentDocs);
    this.persistDoc(doc);
    return of(doc);
  }

  // ── Delete Document ─────────────────────────────────────────────────────────
  public deleteDocument(id: string): Observable<boolean> {
    // Check if the invoice is linked to a transaction
    const doc = this.documentsSubject.value.find(d => d.id === id);
    if (doc && doc.linkedTransactionId) {
      return throwError(() => new Error('This invoice is linked to a transaction. Please delete or unlink the transaction first before deleting the invoice.'));
    }

    // 1. Remove from in-memory state
    const currentDocs = this.documentsSubject.value.filter(d => d.id !== id);
    this.documentsSubject.next(currentDocs);

    // 2. Clean up any active processing state
    if (this.progressIntervals[id]) {
      clearInterval(this.progressIntervals[id]);
      delete this.progressIntervals[id];
    }
    delete this.processingProgress[id];

    // 3. Remove from processing queue if queued
    const queueIdx = this.processingQueue.indexOf(id);
    if (queueIdx !== -1) {
      this.processingQueue.splice(queueIdx, 1);
    }

    // 4. Call Electron SQLite bridge to delete from disk
    const api = (window as any).electronAPI;
    if (api && typeof api.deleteDocument === 'function') {
      return from(api.deleteDocument(id)).pipe(
        map(() => {
          console.log(`[DocumentService] Document ${id} permanently deleted from SQLite.`);
          return true;
        }),
        catchError((err) => {
          console.error(`[DocumentService] Failed to delete document ${id} from SQLite:`, err);
          return of(false);
        })
      );
    }

    console.log(`[DocumentService] Document ${id} removed from memory (web mode).`);
    return of(true);
  }

  // ── Manual Invoice Creation ───────────────────────────────────────────────────

  public createManualDocument(fileName: string, currency: string, data: ExtractedData): Observable<Document> {
    const doc: Document = {
      id: 'doc_' + Math.random().toString(36).substr(2, 9),
      fileName,
      fileSize: 0,
      vendor: data.vendorName,
      amount: data.grandTotal,
      currency,
      status: 'extracted',
      createdAt: new Date().toISOString(),
      filePath: 'manual',
      rawText: '',
      base64Image: '',
      fileBase64: '',
      extractedData: { ...data, lineItems: data.lineItems.map(li => ({ ...li })) },
      auditLogs: [{
        id: 'log_' + Math.random().toString(36).substr(2, 9),
        timestamp: new Date().toISOString(),
        user: 'sarah.connor@jaslens.ai',
        action: 'Invoice Created Manually',
        notes: `Manual entry — vendor: "${data.vendorName}", ref: "${data.invoiceNumber || '—'}", total: ${data.grandTotal} ${currency}.`
      }]
    };

    const current = this.documentsSubject.value;
    this.documentsSubject.next([doc, ...current]);
    this.persistDoc(doc);
    return of(doc);
  }

  // ── Demo helpers ─────────────────────────────────────────────────────────────

  public async saveDocumentDirect(doc: Document): Promise<void> {
    const current = this.documentsSubject.value;
    if (!current.find(d => d.id === doc.id)) {
      this.documentsSubject.next([doc, ...current]);
    }
    const api = (window as any).electronAPI;
    if (api?.saveDocument) await api.saveDocument(doc);
  }

  public markAsLinked(docId: string, transactionId: string): void {
    const current = this.documentsSubject.value;
    const idx = current.findIndex(d => d.id === docId);
    if (idx === -1) return;
    const updated = { ...current[idx], linkedTransactionId: transactionId };
    const next = [...current];
    next[idx] = updated;
    this.documentsSubject.next(next);
    // Persist to SQLite
    const api = (window as any).electronAPI;
    if (api?.saveDocument) {
      api.saveDocument(updated).catch((e: any) =>
        console.error('[DocumentService] markAsLinked persist failed:', e)
      );
    }
  }

  // ── Excel Export ─────────────────────────────────────────────────────────────

  public async exportToExcel(docs?: Document[]): Promise<{ success?: boolean; cancelled?: boolean; path?: string }> {
    const api = (window as any).electronAPI;
    if (!api?.exportInvoicesExcel) return { cancelled: true };

    // Strip base64 blobs to keep IPC payload small
    const payload = (docs || this.documentsSubject.value).map(d => ({
      ...d,
      rawText: undefined,
      base64Image: undefined,
      fileBase64: undefined
    }));

    return api.exportInvoicesExcel(payload);
  }

  public reloadDocuments(): void {
    const api = (window as any).electronAPI;
    if (api?.getDocuments) {
      api.getDocuments().then((docs: Document[]) => {
        this.documentsSubject.next(docs || []);
      }).catch(() => {});
    }
  }

  // ── Electron SQLite Persistence Helper ─────────────────────────────────────
  private persistDoc(doc: Document): void {
    const api = (window as any).electronAPI;
    if (api && typeof api.saveDocument === 'function') {
      api.saveDocument(doc).then(() => {
        console.log(`[DocumentService] Document ${doc.id} persisted to local SQLite database.`);
      }).catch((err: any) => {
        console.error(`[DocumentService] Failed to persist document ${doc.id} to SQLite:`, err);
      });
    } else {
      console.log(`[DocumentService] Document ${doc.id} updated in memory (web mode).`);
    }
  }

  public normalizeNumerals(val: any): number {
    if (val === null || val === undefined) return 0;
    if (typeof val === 'number') return val;
    
    let str = String(val).trim();
    
    // Map of Eastern Arabic numerals (٠-٩) to standard Western digits (0-9)
    const arabicDigits = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
    for (let i = 0; i < 10; i++) {
      const regex = new RegExp(arabicDigits[i], 'g');
      str = str.replace(regex, String(i));
    }
    
    // Convert Arabic decimal separator (٫) to dot (.)
    str = str.replace(/٫/g, '.');
    
    // Strip commas, currency codes (AED, SAR, etc.) or any non-numeric/non-dot symbols
    // but keep minus sign and dot
    str = str.replace(/[^\d.-]/g, '');
    
    const parsed = parseFloat(str);
    return isNaN(parsed) ? 0 : parsed;
  }

  private runFuzzyNumericFallback(rawText: string, currentTotal: number): number {
    if (currentTotal > 0) return currentTotal;
    if (!rawText) return 0;

    // Normalize any Eastern Arabic characters inside rawText
    let normalized = rawText;
    const arabicDigits = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
    for (let i = 0; i < 10; i++) {
      const regex = new RegExp(arabicDigits[i], 'g');
      normalized = normalized.replace(regex, String(i));
    }
    normalized = normalized.replace(/٫/g, '.');

    // Case-insensitive regex checks for common total labels followed by a decimal number
    const regexes = [
      /(?:total|sum|amount|pay|due|grand|الاجمالي|المجموع|الصافي)[\s:#]*([0-9]+(?:\.[0-9]+)?)/i,
      /([0-9]+(?:\.[0-9]+)?)\s*(?:usd|sar|aed|egp|ريال|درهم|جنيه)/i,
      /(?:total|الاجمالي)[\s\S]*?([0-9]+(?:\.[0-9]+)?)/i,
      /([0-9]+(?:\.[0-9]+)?)/ // Fallback to any positive float on very short handwriting lines
    ];

    for (const rx of regexes) {
      const match = normalized.match(rx);
      if (match && match[1]) {
        const val = parseFloat(match[1]);
        if (!isNaN(val) && val > 0) {
          console.log(`[FuzzyFallback] Regex successfully matched total: ${val}`);
          return val;
        }
      }
    }

    return 0;
  }

  private runFuzzyVendorFallback(rawText: string, currentVendor: string): string {
    if (currentVendor && currentVendor.trim().length > 0) return currentVendor;
    if (!rawText) return 'Unknown Vendor';

    // Guess the vendor name using the first available text lines
    const lines = rawText.split('\n').map(l => l.trim()).filter(l => l.length > 2);
    if (lines.length > 0) {
      const cleanLine = lines[0].replace(/[0-9]/g, '').trim();
      if (cleanLine.length > 2 && cleanLine.length < 50) {
        return cleanLine;
      }
    }
    return 'Unknown Vendor';
  }
}
