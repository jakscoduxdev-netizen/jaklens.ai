import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { DocumentService } from '../../core/services/document.service';
import { Document, DocStatus } from '../../core/models/document.model';
import { DemoDataService } from '../../core/services/demo-data.service';
import { StatusBadgeComponent } from '../../shared/components/status-badge/status-badge.component';
import { FileSizePipe } from '../../shared/pipes/file-size.pipe';
import { CurrencyService } from '../../core/services/currency.service';
import { TransactionService } from '../../core/services/transaction.service';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, RouterModule, StatusBadgeComponent, FileSizePipe],
  templateUrl: './dashboard.component.html'
})
export class DashboardComponent implements OnInit {
  documents$: Observable<Document[]>;
  
  // Computed metrics
  totalCount$: Observable<number>;
  pendingCount$: Observable<number>; // uploaded + extracted
  processingCount$: Observable<number>;
  approvedCount$: Observable<number>;
  rejectedCount$: Observable<number>;
  
  totalApprovedUSD$: Observable<number>;
  avgConfidence$: Observable<number>;
  recentDocs$: Observable<Document[]>;

  // Parser Orchestration real stats
  totalFileSize$: Observable<number>;        // bytes across all docs
  extractedCount$: Observable<number>;       // docs with status extracted/approved/rejected
  queuedCount$: Observable<number>;          // processing + queued

  // Ledger summary metrics
  totalIncome$: Observable<number>;
  totalExpense$: Observable<number>;
  netBalance$: Observable<number>;

  processingStates: { [key: string]: boolean } = {};

  // Demo toolkit state
  demoLoading = false;
  demoStatus  = '';

  constructor(
    private docService: DocumentService,
    private demoService: DemoDataService,
    public currencyService: CurrencyService,
    private txnService: TransactionService
  ) {
    this.documents$ = this.docService.getDocuments();

    this.totalCount$ = this.documents$.pipe(map(docs => docs.length));
    
    this.pendingCount$ = this.documents$.pipe(
      map(docs => docs.filter(d => d.status === 'uploaded' || d.status === 'extracted').length)
    );
    
    this.processingCount$ = this.documents$.pipe(
      map(docs => docs.filter(d => d.status === 'processing').length)
    );
    
    this.approvedCount$ = this.documents$.pipe(
      map(docs => docs.filter(d => d.status === 'approved').length)
    );

    this.rejectedCount$ = this.documents$.pipe(
      map(docs => docs.filter(d => d.status === 'rejected').length)
    );

    // Sum Approved amounts (Normalized: assumed 1 EUR = 1.08 USD for simplicity)
    this.totalApprovedUSD$ = this.documents$.pipe(
      map(docs => docs
        .filter(d => d.status === 'approved')
        .reduce((sum, d) => {
          const rate = d.currency === 'EUR' ? 1.08 : 1.0;
          return sum + (d.amount * rate);
        }, 0)
      )
    );

    // Calculate Average AI confidence score for extracted/approved/rejected docs
    this.avgConfidence$ = this.documents$.pipe(
      map(docs => {
        const ratedDocs = docs.filter(d => d.confidenceScore !== undefined);
        if (ratedDocs.length === 0) return 0;
        const total = ratedDocs.reduce((sum, d) => sum + (d.confidenceScore || 0), 0);
        return Math.round(total / ratedDocs.length);
      })
    );

    // Take top 5 most recent
    this.recentDocs$ = this.documents$.pipe(
      map(docs => [...docs].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).slice(0, 5))
    );

    // Parser Orchestration real metrics
    this.totalFileSize$ = this.documents$.pipe(
      map(docs => docs.reduce((sum, d) => sum + (d.fileSize || 0), 0))
    );

    this.extractedCount$ = this.documents$.pipe(
      map(docs => docs.filter(d => ['extracted', 'approved', 'rejected'].includes(d.status)).length)
    );

    this.queuedCount$ = this.documents$.pipe(
      map(docs => docs.filter(d => d.status === 'processing' || d.status === 'queued').length)
    );

    // Load ledger summaries reactively
    const summary$ = this.txnService.getSummary();
    this.totalIncome$ = summary$.pipe(map(s => s.totalIncome));
    this.totalExpense$ = summary$.pipe(map(s => s.totalExpense));
    this.netBalance$ = summary$.pipe(map(s => s.net));
  }

  ngOnInit(): void {}

  // ── Demo Toolkit ──────────────────────────────────────────────────────────

  loadDemoData(): void {
    this.demoLoading = true;
    this.demoStatus  = '⏳ Loading demo transactions...';
    this.demoService.addDemoData().subscribe({
      next: (count) => {
        this.demoLoading = false;
        this.demoStatus  = count > 0
          ? `✅ ${count} demo transactions added successfully.`
          : `✅ Demo data already loaded (no duplicates added).`;
      },
      error: (e) => {
        this.demoLoading = false;
        this.demoStatus  = `❌ Failed: ${e?.message || 'Unknown error'}`;
      }
    });
  }

  resetDemoData(): void {
    if (!confirm('Remove ALL demo-tagged transactions? This cannot be undone.')) return;
    this.demoLoading = true;
    this.demoStatus  = '⏳ Removing demo transactions...';
    this.demoService.resetDemoData().then(count => {
      this.demoLoading = false;
      this.demoStatus  = `✅ ${count} demo transactions removed.`;
    }).catch(e => {
      this.demoLoading = false;
      this.demoStatus  = `❌ Failed: ${e?.message || 'Unknown error'}`;
    });
  }

  loadDemoDocuments(): void {
    this.demoLoading = true;
    this.demoStatus  = '⏳ Loading demo invoices...';
    this.demoService.addDemoDocuments().then(count => {
      this.demoLoading = false;
      this.demoStatus  = `✅ ${count} demo invoices added successfully.`;
    }).catch(e => {
      this.demoLoading = false;
      this.demoStatus  = `❌ Failed: ${e?.message || 'Unknown error'}`;
    });
  }

  resetDemoDocuments(): void {
    if (!confirm('Remove ALL demo invoices? This cannot be undone.')) return;
    this.demoLoading = true;
    this.demoStatus  = '⏳ Removing demo invoices...';
    this.demoService.resetDemoDocuments().then(count => {
      this.demoLoading = false;
      this.demoStatus  = `✅ ${count} demo invoices removed.`;
    }).catch(e => {
      this.demoLoading = false;
      this.demoStatus  = `❌ Failed: ${e?.message || 'Unknown error'}`;
    });
  }

  // Run AI simulation on a document from the quick action dashboard
  runAIExtraction(event: MouseEvent, docId: string): void {
    event.stopPropagation();
    event.preventDefault();
    
    this.processingStates[docId] = true;
    this.docService.processDocument(docId).subscribe({
      next: (doc) => {
        if (doc) {
          this.processingStates[docId] = false;
        }
      },
      error: () => {
        this.processingStates[docId] = false;
      }
    });
  }

  // Quick approve document
  quickApprove(event: MouseEvent, docId: string): void {
    event.stopPropagation();
    event.preventDefault();
    this.docService.approveDocument(docId, 'Quick approved from administrator dashboard.').subscribe();
  }

  // Quick reject document
  quickReject(event: MouseEvent, docId: string): void {
    event.stopPropagation();
    event.preventDefault();
    const reason = prompt('Please enter a rejection reason:', 'Invoice amounts do not match order ledger.');
    if (reason !== null) {
      this.docService.rejectDocument(docId, reason).subscribe();
    }
  }
}
