import { Component, EventEmitter, Output, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { DocumentService } from '../../core/services/document.service';
import { ExtractedData, LineItem } from '../../core/models/document.model';
import { CurrencyService } from '../../core/services/currency.service';

@Component({
  selector: 'app-manual-invoice-form',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './manual-invoice-form.component.html'
})
export class ManualInvoiceFormComponent {
  @Output() cancelled = new EventEmitter<void>();

  // Top-level document metadata
  public invoiceName  = '';
  public get currency(): string { return this.currencyService.selected(); }
  public set currency(v: string) { this.currencyService.setCurrency(v); }
  public get currencies() { return this.currencyService.currencies; }

  // Extracted invoice fields
  public formData: ExtractedData = {
    vendorName:    '',
    taxId:         '',
    invoiceNumber: '',
    invoiceDate:   new Date().toISOString().split('T')[0],
    dueDate:       '',
    paymentTerms:  'NET 30',
    subtotal:      0,
    taxAmount:     0,
    grandTotal:    0,
    lineItems: [
      {
        id: 'li_' + Math.random().toString(36).substr(2, 9),
        description: '',
        quantity: 1,
        unitPrice: 0,
        amount: 0
      }
    ]
  };

  public isSaving = false;
  public validationError = '';

  constructor(
    private docService: DocumentService,
    private router: Router,
    private cdr: ChangeDetectorRef,
    private currencyService: CurrencyService
  ) {}

  // ── Line item helpers ────────────────────────────────────────────────────────

  updateLineAmount(item: LineItem): void {
    item.amount = Number((item.quantity * item.unitPrice).toFixed(2));
    this.recalculateTotals();
  }

  recalculateTotals(): void {
    const sub = this.formData.lineItems.reduce((s, i) => s + i.amount, 0);
    this.formData.subtotal  = Number(sub.toFixed(2));
    this.formData.grandTotal = Number((this.formData.subtotal + this.formData.taxAmount).toFixed(2));
  }

  onTaxChange(): void {
    this.formData.grandTotal = Number((this.formData.subtotal + this.formData.taxAmount).toFixed(2));
  }

  addLine(): void {
    this.formData.lineItems.push({
      id: 'li_' + Math.random().toString(36).substr(2, 9),
      description: '',
      quantity: 1,
      unitPrice: 0,
      amount: 0
    });
  }

  removeLine(i: number): void {
    if (this.formData.lineItems.length <= 1) return; // keep at least one row
    this.formData.lineItems.splice(i, 1);
    this.recalculateTotals();
  }

  // ── Save ─────────────────────────────────────────────────────────────────────

  save(): void {
    this.validationError = '';

    if (!this.formData.vendorName.trim()) {
      this.validationError = 'Vendor Name is required.';
      return;
    }
    if (this.formData.grandTotal <= 0) {
      this.validationError = 'Grand Total must be greater than zero.';
      return;
    }

    this.isSaving = true;
    const fileName = this.invoiceName.trim() ||
      `${this.formData.vendorName.trim()} — ${this.formData.invoiceNumber || new Date().toISOString().split('T')[0]}`;

    this.docService.createManualDocument(fileName, this.currency, this.formData).subscribe(doc => {
      this.isSaving = false;
      this.router.navigate(['/documents', doc.id]);
    });
  }

  cancel(): void {
    this.cancelled.emit();
  }
}
