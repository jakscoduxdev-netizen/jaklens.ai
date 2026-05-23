import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { DocumentService } from '../../core/services/document.service';
import { Document, ExtractedData, LineItem } from '../../core/models/document.model';
import { TransactionService } from '../../core/services/transaction.service';
import { Transaction, TransactionType } from '../../core/models/transaction.model';
import { TransactionFormComponent } from '../transactions/transaction-form.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge/status-badge.component';
import { FileSizePipe } from '../../shared/pipes/file-size.pipe';

@Component({
  selector: 'app-document-detail',
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule, StatusBadgeComponent, FileSizePipe, TransactionFormComponent],
  templateUrl: './document-detail.component.html'
})
export class DocumentDetailComponent implements OnInit, OnDestroy {
  public document?: Document;
  public isProcessing = false;
  public activeTab: 'fields' | 'audit' = 'fields';
  public activeOcrField = '';
  public zoomLevel = 1.0;
  public previewBase64 = '';
  public isLoadingPreview = false;

  get zoomPercent(): number {
    return Math.round(this.zoomLevel * 100);
  }

  zoomIn(): void {
    if (this.zoomLevel < 3.0) {
      this.zoomLevel = Number((this.zoomLevel + 0.1).toFixed(1));
      this.cdr.detectChanges();
    }
  }

  zoomOut(): void {
    if (this.zoomLevel > 0.5) {
      this.zoomLevel = Number((this.zoomLevel - 0.1).toFixed(1));
      this.cdr.detectChanges();
    }
  }

  zoomReset(): void {
    this.zoomLevel = 1.0;
    this.cdr.detectChanges();
  }

  // Local edit forms
  public editData?: ExtractedData;
  public auditComments = '';

  // Transaction form state
  public showTransactionForm  = false;
  public transactionType: TransactionType = 'expense';
  public transactionPrefill?: Partial<Transaction>;
  public transactionSavedMsg  = '';

  public linkedTransaction?: Transaction;

  private routeSub?: Subscription;
  private linkedTxnSub?: Subscription;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private docService: DocumentService,
    private txnService: TransactionService,
    private cdr: ChangeDetectorRef,
    private sanitizer: DomSanitizer
  ) {}

  ngOnInit(): void {
    this.routeSub = this.route.params.subscribe(params => {
      const docId = params['id'];
      if (docId) {
        this.loadDocument(docId);
      }
    });
  }

  ngOnDestroy(): void {
    if (this.routeSub) this.routeSub.unsubscribe();
    if (this.linkedTxnSub) this.linkedTxnSub.unsubscribe();
  }

  // Load document records
  private loadDocument(id: string): void {
    this.docService.getDocumentById(id).subscribe(doc => {
      if (doc) {
        this.document = doc;
        
        // Deep copy extracted fields to edit forms
        if (doc.extractedData) {
          this.editData = JSON.parse(JSON.stringify(doc.extractedData));
        } else {
          this.editData = undefined;
        }

        // Keep local loading sync
        this.isProcessing = (doc.status === 'processing');

        // Subscribe to linked transaction (live — updates if txn is edited)
        if (this.linkedTxnSub) this.linkedTxnSub.unsubscribe();
        if (doc.linkedTransactionId) {
          this.linkedTxnSub = this.txnService
            .getTransactionById(doc.linkedTransactionId)
            .subscribe(txn => {
              this.linkedTransaction = txn;
              this.cdr.detectChanges();
            });
        } else {
          this.linkedTransaction = undefined;
        }

        this.cdr.detectChanges();
      } else {
        // Redirect to ledger grid if not found
        this.router.navigate(['/documents']);
      }
    });
  }

  getProcessingProgress(docId: string): number {
    return this.docService.getProcessingProgress(docId);
  }

  // Trigger AI OCR parsing pipeline
  runAIExtraction(): void {
    if (!this.document) return;

    this.docService.processDocument(this.document.id).subscribe({
      next: () => {
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.cdr.detectChanges();
        alert(`AI Ingestion Blocked:\n${err?.message || 'Failed to read document or extract structured billing fields.'}`);
      }
    });
  }

  getQueuePosition(docId: string): number {
    return this.docService.getQueuePosition(docId);
  }



  isImageFile(): boolean {
    if (!this.document) return false;
    const name = this.document.fileName.toLowerCase();
    const imageExtensions = ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.svg', '.jfif', '.heic', '.heif'];
    return imageExtensions.some(ext => name.endsWith(ext));
  }

  loadPreview(): void {
    if (this.previewBase64 || this.isLoadingPreview) return;
    const api = (window as any).electronAPI;
    const filePath = this.document?.filePath;
    if (api?.readFileBase64 && filePath) {
      this.isLoadingPreview = true;
      this.cdr.detectChanges();
      api.readFileBase64(filePath).then((base64: string) => {
        this.previewBase64 = base64;
        this.isLoadingPreview = false;
        this.cdr.detectChanges();
      }).catch(() => {
        this.isLoadingPreview = false;
        this.cdr.detectChanges();
      });
    }
  }

  public getPreviewUrl(): SafeResourceUrl | undefined {
    if (!this.document) return undefined;
    
    const fileBase64 = this.previewBase64 || this.document.fileBase64 || this.document.base64Image;
    if (!fileBase64) return undefined;

    const ext = this.document.fileName.toLowerCase().split('.').pop() || '';
    let mimeType = 'application/pdf';
    
    if (ext !== 'pdf') {
      const allowedImageExts: { [key: string]: string } = {
        png: 'image/png',
        jpg: 'image/jpeg',
        jpeg: 'image/jpeg',
        webp: 'image/webp',
        gif: 'image/gif',
        bmp: 'image/bmp',
        svg: 'image/svg+xml',
        jfif: 'image/jpeg',
        heic: 'image/heic',
        heif: 'image/heif'
      };
      mimeType = allowedImageExts[ext] || 'image/png';
    }

    const dataUrl = `data:${mimeType};base64,${fileBase64}`;
    return this.sanitizer.bypassSecurityTrustResourceUrl(dataUrl);
  }

  // Focus a specific OCR bounding box on the mockup invoice template
  selectOcrField(fieldName: string): void {
    this.activeOcrField = fieldName;
  }

  // Highlight input binding field
  onInputFocus(fieldName: string): void {
    this.activeOcrField = fieldName;
  }

  // Helper calculation for total amount updates on line-item edits
  updateLineAmount(item: LineItem): void {
    item.amount = Number((item.quantity * item.unitPrice).toFixed(2));
    this.recalculateFormTotals();
  }

  // Recalculates subtotal and taxes
  recalculateFormTotals(): void {
    if (!this.editData) return;
    
    const sub = this.editData.lineItems.reduce((sum, item) => sum + item.amount, 0);
    this.editData.subtotal = Number(sub.toFixed(2));
    
    // Maintain tax ratio (e.g. 20% or keep original and match)
    const originalTaxRatio = this.document?.extractedData 
      ? (this.document.extractedData.taxAmount / (this.document.extractedData.subtotal || 1)) 
      : 0.20;
    
    this.editData.taxAmount = Number((this.editData.subtotal * originalTaxRatio).toFixed(2));
    this.editData.grandTotal = Number((this.editData.subtotal + this.editData.taxAmount).toFixed(2));
  }

  // Add empty line item row
  addLineItem(): void {
    if (!this.editData) return;
    this.editData.lineItems.push({
      id: 'li_' + Math.random().toString(36).substr(2, 9),
      description: '',
      quantity: 1,
      unitPrice: 0.00,
      amount: 0.00
    });
  }

  // Remove line item row
  removeLineItem(idx: number): void {
    if (!this.editData) return;
    this.editData.lineItems.splice(idx, 1);
    this.recalculateFormTotals();
  }

  // Save manual modifications back to document store
  saveManualEdits(): void {
    if (!this.document || !this.editData) return;
    
    this.docService.updateDocumentData(this.document.id, this.editData).subscribe(updated => {
      if (updated) {
        this.document = updated;
        alert('Audit Ingestion: Manual correction of AI extracted invoice fields saved successfully.');
      }
    });
  }

  // Approve invoice
  approveInvoice(): void {
    if (!this.document) return;
    
    // If fields were edited, save edits first
    if (this.editData && JSON.stringify(this.editData) !== JSON.stringify(this.document.extractedData)) {
      this.docService.updateDocumentData(this.document.id, this.editData).subscribe();
    }

    const comment = this.auditComments.trim() || 'Invoice matches ledger, approved for payout.';
    this.docService.approveDocument(this.document.id, comment).subscribe(updated => {
      if (updated) {
        this.document = updated;
        this.auditComments = '';
        alert(`Invoice APPROVED. The invoice has been routed to the disbursements ledger.`);
      }
    });
  }

  // ── OCR → Transaction ────────────────────────────────────────────────────

  openTransactionForm(type: TransactionType): void {
    // Guard: only approved + not yet linked invoices can be added
    if (this.document?.status !== 'approved' || this.document?.linkedTransactionId) return;

    const ed = this.document?.extractedData;

    // Build a description from line items (up to 3)
    const itemsSummary = (ed?.lineItems || [])
      .slice(0, 3)
      .map(i => i.description)
      .filter(Boolean)
      .join(', ');

    // Normalise invoice date to yyyy-mm-dd
    let invoiceDate = ed?.invoiceDate || '';
    if (invoiceDate && !/^\d{4}-\d{2}-\d{2}$/.test(invoiceDate)) {
      const parsed = new Date(invoiceDate);
      if (!isNaN(parsed.getTime())) {
        invoiceDate = parsed.toISOString().split('T')[0];
      } else {
        invoiceDate = new Date().toISOString().split('T')[0];
      }
    }
    if (!invoiceDate) invoiceDate = new Date().toISOString().split('T')[0];

    this.transactionType   = type;
    this.transactionPrefill = {
      type,
      amount:           ed?.grandTotal    || this.document?.amount  || 0,
      currency:         this.document?.currency || 'USD',
      date:             invoiceDate,
      vendor:           ed?.vendorName    || '',
      referenceNo:      ed?.invoiceNumber || '',
      taxAmount:        ed?.taxAmount     || 0,
      description:      itemsSummary      || this.document?.fileName || '',
      source:           'ocr',
      status:           'confirmed',
      linkedDocumentId: this.document?.id   // link back to this invoice
    };

    this.showTransactionForm = true;
    this.transactionSavedMsg = '';
    this.cdr.detectChanges();

    setTimeout(() => {
      document.querySelector('app-transaction-form')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  }

  onTransactionSaved(txn: Transaction): void {
    this.showTransactionForm = false;

    // Lock the invoice — mark it linked to this transaction
    if (this.document) {
      this.docService.markAsLinked(this.document.id, txn.id);
      // Update local reference so buttons hide immediately
      this.document = { ...this.document, linkedTransactionId: txn.id };
    }

    this.transactionSavedMsg =
      `✅ ${txn.type === 'expense' ? 'Expense' : 'Income'} of ${txn.amount} ${txn.currency} added and invoice locked.`;
    this.cdr.detectChanges();
  }

  onTransactionCancelled(): void {
    this.showTransactionForm = false;
    this.cdr.detectChanges();
  }

  // Reject invoice
  rejectInvoice(): void {
    if (!this.document) return;

    const reason = this.auditComments.trim() || prompt('Specify a rejection audit reason:', 'Invoice amounts do not match departmental ledger.');
    if (reason === null) return;
    if (!reason.trim()) {
      alert('Action Blocked: A rejection reason is mandatory to document the audit trail.');
      return;
    }

    this.docService.rejectDocument(this.document.id, reason).subscribe(updated => {
      if (updated) {
        this.document = updated;
        this.auditComments = '';
        alert('Invoice REJECTED. The status has been set and logged in the audit trail.');
      }
    });
  }
}
