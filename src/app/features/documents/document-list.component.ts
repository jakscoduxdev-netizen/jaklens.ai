import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { BehaviorSubject, Observable, combineLatest, Subscription } from 'rxjs';
import { map } from 'rxjs/operators';
import { DocumentService } from '../../core/services/document.service';
import { Document, DocStatus } from '../../core/models/document.model';
import { StatusBadgeComponent } from '../../shared/components/status-badge/status-badge.component';
import { FileSizePipe } from '../../shared/pipes/file-size.pipe';
import { ManualInvoiceFormComponent } from './manual-invoice-form.component';

@Component({
  selector: 'app-document-list',
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule, StatusBadgeComponent, FileSizePipe, ManualInvoiceFormComponent],
  templateUrl: './document-list.component.html'
})
export class DocumentListComponent implements OnInit, OnDestroy {
  // Reactive filter streams
  private selectedTabSubject = new BehaviorSubject<string>('all');
  private searchQuerySubject = new BehaviorSubject<string>('');

  public selectedTab$ = this.selectedTabSubject.asObservable();
  public searchQuery$ = this.searchQuerySubject.asObservable();

  public filteredDocuments$: Observable<Document[]>;
  public activeTab = 'all';
  public searchString = '';

  public processingStates: { [key: string]: boolean } = {};
  public showManualForm = false;
  public isExporting = false;
  public exportMsg = '';
  private docSub?: Subscription;

  constructor(private docService: DocumentService, private cdr: ChangeDetectorRef) {
    // Combine latest from state subject, selected tab, and search string
    this.filteredDocuments$ = combineLatest([
      this.docService.getDocuments(),
      this.selectedTabSubject,
      this.searchQuerySubject
    ]).pipe(
      map(([docs, tab, query]) => {
        let filtered = [...docs];

        // 1. Status Tab filter
        if (tab !== 'all') {
          filtered = filtered.filter(d => d.status === tab);
        }

        // 2. Search query filter (filename, vendor, amount)
        if (query.trim() !== '') {
          const q = query.toLowerCase().trim();
          filtered = filtered.filter(d => 
            d.fileName.toLowerCase().includes(q) ||
            (d.vendor && d.vendor.toLowerCase().includes(q)) ||
            d.amount.toString().includes(q) ||
            d.currency.toLowerCase().includes(q)
          );
        }

        return filtered;
      })
    );
  }

  ngOnInit(): void {
    this.docSub = this.docService.getDocuments().subscribe(docs => {
      this.monitorProcessingDocuments(docs);
    });
  }

  ngOnDestroy(): void {
    if (this.docSub) {
      this.docSub.unsubscribe();
    }
  }

  getProcessingProgress(docId: string): number {
    return this.docService.getProcessingProgress(docId);
  }

  private monitorProcessingDocuments(docs: Document[]): void {
    docs.forEach(doc => {
      if (doc.status === 'processing') {
        this.processingStates[doc.id] = true;
      } else {
        this.processingStates[doc.id] = false;
      }
    });
  }

  // Change selected status tab filter
  setTab(tabName: string): void {
    this.activeTab = tabName;
    this.selectedTabSubject.next(tabName);
  }

  // Handle character-by-character searching
  onSearchChange(): void {
    this.searchQuerySubject.next(this.searchString);
  }

  // Clear query string
  clearSearch(): void {
    this.searchString = '';
    this.searchQuerySubject.next('');
  }

  // Start AI pipeline
  runAIExtraction(event: MouseEvent, docId: string): void {
    event.stopPropagation();
    event.preventDefault();
    
    this.docService.processDocument(docId).subscribe({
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

  // Quick Approval trigger
  quickApprove(event: MouseEvent, docId: string): void {
    event.stopPropagation();
    event.preventDefault();
    this.docService.approveDocument(docId, 'Quick approved from invoice table view.').subscribe();
  }

  // Quick Rejection trigger
  quickReject(event: MouseEvent, docId: string): void {
    event.stopPropagation();
    event.preventDefault();
    const reason = prompt('Please enter the rejection audit reason:', 'Required billing metadata is illegible.');
    if (reason !== null) {
      this.docService.rejectDocument(docId, reason).subscribe();
    }
  }

  // Open / close manual invoice form
  openManualForm(): void {
    this.showManualForm = true;
  }

  closeManualForm(): void {
    this.showManualForm = false;
  }

  // Export visible documents to Excel
  async exportExcel(): Promise<void> {
    this.isExporting = true;
    this.exportMsg = '';
    this.cdr.detectChanges();

    try {
      // Get the currently filtered list (first emission)
      const docs = await new Promise<Document[]>(resolve =>
        this.filteredDocuments$.subscribe(d => resolve(d))
      );
      const result = await this.docService.exportToExcel(docs);
      if (result.cancelled) {
        this.exportMsg = '';
      } else if (result.success) {
        this.exportMsg = `✅ Exported ${docs.length} invoice(s) successfully.`;
      }
    } catch (e: any) {
      this.exportMsg = `❌ Export failed: ${e?.message || e}`;
    }

    this.isExporting = false;
    this.cdr.detectChanges();
    if (this.exportMsg) setTimeout(() => { this.exportMsg = ''; this.cdr.detectChanges(); }, 4000);
  }

  // Delete document permanently from SQLite
  deleteDoc(event: MouseEvent, docId: string, fileName: string): void {
    event.stopPropagation();
    event.preventDefault();
    const confirmed = confirm(`Are you sure you want to permanently delete "${fileName}"?\n\nThis will remove it from the local database and cannot be undone.`);
    if (confirmed) {
      this.docService.deleteDocument(docId).subscribe({
        next: () => {
          this.cdr.detectChanges();
        },
        error: (err) => {
          alert(`Failed to delete document: ${err?.message || err}`);
        }
      });
    }
  }
}
