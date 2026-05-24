import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterModule, Router } from '@angular/router';
import { Subject, combineLatest } from 'rxjs';
import { switchMap, takeUntil } from 'rxjs/operators';
import { TransactionService } from '../../core/services/transaction.service';
import { Transaction, TransactionType, Category } from '../../core/models/transaction.model';
import { TransactionFormComponent } from './transaction-form.component';
import { CurrencyService } from '../../core/services/currency.service';
import { DocumentService } from '../../core/services/document.service';

@Component({
  selector: 'app-transaction-page',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, TransactionFormComponent],
  template: `
    <div class="space-y-5 animate-fade-in">

      <!-- Page Header -->
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 class="text-xl font-bold text-white tracking-tight">
            {{ icon }} {{ title }}
          </h1>
          <p class="text-xs text-slate-500 mt-0.5">
            {{ isExpense ? 'Track and manage your business expenses' : 'Track your income and revenue streams' }}
          </p>
        </div>
        <div class="flex items-center space-x-2">
          <!-- Export Excel -->
          <button
            (click)="exportExcel()"
            [disabled]="isExporting"
            title="Export visible transactions to Excel"
            class="px-3 py-1.5 text-xs font-semibold rounded-lg border border-emerald-500/25 bg-emerald-500/10 hover:bg-emerald-600 hover:border-transparent text-emerald-400 hover:text-white transition-all disabled:opacity-60 disabled:cursor-not-allowed flex items-center space-x-1.5"
          >
            <svg *ngIf="!isExporting" class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            <svg *ngIf="isExporting" class="animate-spin w-3.5 h-3.5" viewBox="0 0 24 24" fill="none">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
            </svg>
            <span>{{ isExporting ? 'Exporting...' : 'Export Excel' }}</span>
          </button>
          <!-- Add button -->
          <button
            (click)="openAddForm()"
            [class]="isExpense
              ? 'bg-rose-600 hover:bg-rose-500 shadow-[0_0_15px_rgba(239,68,68,0.25)]'
              : 'bg-emerald-600 hover:bg-emerald-500 shadow-[0_0_15px_rgba(16,185,129,0.25)]'"
            class="px-4 py-1.5 text-xs font-bold rounded-lg text-white transition-all focus:outline-none flex items-center space-x-1.5"
          >
            <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M12 4v16m8-8H4" />
            </svg>
            <span>Add {{ isExpense ? 'Expense' : 'Income' }}</span>
          </button>
        </div>
      </div>

      <!-- Stats Cards -->
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <!-- Total -->
        <div class="glass-panel rounded-xl p-4">
          <p class="text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
            Total {{ isExpense ? 'Expenses' : 'Income' }}
          </p>
          <p class="text-2xl font-bold" [class]="isExpense ? 'text-rose-400' : 'text-emerald-400'">
            {{ totalAmount | number:'1.2-2' }}
            <span class="text-sm font-normal text-slate-400 ml-1">{{ currencyService.selected() }}</span>
          </p>
        </div>
        <!-- Count -->
        <div class="glass-panel rounded-xl p-4">
          <p class="text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">Transactions</p>
          <p class="text-2xl font-bold text-white">{{ transactions.length }}
            <span class="text-sm font-normal text-slate-400 ml-1">records</span>
          </p>
        </div>
        <!-- Average -->
        <div class="glass-panel rounded-xl p-4">
          <p class="text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">Average Per Transaction</p>
          <p class="text-2xl font-bold text-white">
            {{ transactions.length ? (totalAmount / transactions.length | number:'1.2-2') : '0.00' }}
            <span class="text-sm font-normal text-slate-400 ml-1">{{ currencyService.selected() }}</span>
          </p>
        </div>
      </div>

      <!-- Inline Add / Edit Form -->
      <div *ngIf="showForm" class="animate-slide-up">
        <app-transaction-form
          [defaultType]="type"
          [prefill]="editTarget"
          (saved)="onFormSaved($event)"
          (cancelled)="onFormCancelled()"
        ></app-transaction-form>
      </div>

      <!-- Filter / Search Bar -->
      <div class="glass-panel rounded-xl p-4 flex flex-wrap items-center gap-3">
        <!-- Search -->
        <div class="relative flex-1 min-w-[180px]">
          <svg class="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-500 pointer-events-none" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            type="text"
            [(ngModel)]="searchQuery"
            (ngModelChange)="applyFilters()"
            placeholder="Search by description, vendor, ref..."
            class="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg glass-input"
          />
        </div>
        <!-- Category Filter -->
        <select
          [(ngModel)]="filterCategory"
          (ngModelChange)="applyFilters()"
          class="px-3 py-1.5 text-xs rounded-lg glass-input w-44"
        >
          <option value="">All Categories</option>
          <option *ngFor="let cat of categories" [value]="cat.name">{{ cat.name }}</option>
        </select>
        <!-- Status Filter -->
        <select
          [(ngModel)]="filterStatus"
          (ngModelChange)="applyFilters()"
          class="px-3 py-1.5 text-xs rounded-lg glass-input w-36"
        >
          <option value="">All Status</option>
          <option value="confirmed">Confirmed</option>
          <option value="pending">Pending</option>
        </select>
        <!-- Clear filters -->
        <button
          *ngIf="searchQuery || filterCategory || filterStatus"
          (click)="clearFilters()"
          class="text-xs text-slate-500 hover:text-white transition-colors focus:outline-none"
        >
          Clear
        </button>
        <!-- Record count -->
        <span class="text-xs text-slate-500 ml-auto">
          {{ filteredTransactions.length }} of {{ transactions.length }} records
        </span>
      </div>

      <!-- Transaction Table -->
      <div class="glass-panel rounded-xl overflow-hidden">

        <!-- Table Header -->
        <div class="grid gap-4 px-5 py-3 bg-slate-900/60 border-b border-slate-800/60 text-[10px] font-semibold uppercase tracking-wider text-slate-500"
          style="grid-template-columns: 130px 1fr 1fr 0.8fr 110px 90px 72px">
          <span>Date</span>
          <span>Description</span>
          <span>Category</span>
          <span>Vendor / Source</span>
          <span class="text-right">Amount</span>
          <span>Status</span>
          <span></span>
        </div>

        <!-- Empty State -->
        <div *ngIf="!filteredTransactions.length" class="flex flex-col items-center justify-center py-16 text-center">
          <div class="text-5xl mb-4 opacity-60">{{ isExpense ? '💸' : '💰' }}</div>
          <p class="text-sm font-semibold text-slate-300">No {{ title.toLowerCase() }} found</p>
          <p class="text-xs text-slate-500 mt-1 mb-5">
            {{ searchQuery || filterCategory || filterStatus
              ? 'Try adjusting your filters'
              : 'Add your first entry manually, via OCR invoice scan, or import from Excel' }}
          </p>
          <button
            *ngIf="!searchQuery && !filterCategory && !filterStatus"
            (click)="openAddForm()"
            [class]="isExpense ? 'bg-rose-600 hover:bg-rose-500' : 'bg-emerald-600 hover:bg-emerald-500'"
            class="px-4 py-1.5 text-xs font-bold rounded-lg text-white transition-all focus:outline-none"
          >
            + Add {{ isExpense ? 'Expense' : 'Income' }}
          </button>
        </div>

        <!-- Rows -->
        <div
          *ngFor="let txn of filteredTransactions; trackBy: trackById"
          class="grid gap-4 px-5 py-3.5 border-b border-slate-800/30 hover:bg-slate-800/20 transition-colors items-center group last:border-b-0"
          style="grid-template-columns: 130px 1fr 1fr 0.8fr 110px 90px 72px"
        >
          <!-- Date + Ref + Source badge -->
          <div>
            <p class="text-xs font-medium text-white">{{ txn.date }}</p>
            <p *ngIf="txn.referenceNo" class="text-[10px] text-slate-500 truncate" [title]="txn.referenceNo">
              {{ txn.referenceNo }}
            </p>
            <span
              class="inline-block mt-0.5 px-1.5 py-0.5 rounded text-[9px] font-semibold uppercase tracking-wider"
              [class]="txn.source === 'ocr'
                ? 'bg-indigo-500/15 text-indigo-400'
                : txn.source === 'excel'
                  ? 'bg-amber-500/15 text-amber-400'
                  : 'bg-slate-700/50 text-slate-500'"
            >{{ txn.source }}</span>
          </div>

          <!-- Description -->
          <div>
            <p class="text-xs text-slate-200 truncate" [title]="txn.description">
              {{ txn.description || '—' }}
            </p>
            <p *ngIf="txn.subCategory" class="text-[10px] text-slate-500 truncate">{{ txn.subCategory }}</p>
            <div class="flex flex-wrap gap-1 mt-0.5">
              <!-- Invoice link chip -->
              <a
                *ngIf="txn.linkedDocumentId"
                [routerLink]="['/documents', txn.linkedDocumentId]"
                class="inline-flex items-center space-x-1 px-1.5 py-0.5 rounded text-[9px] font-semibold bg-indigo-500/15 text-indigo-400 hover:bg-indigo-500/30 hover:text-indigo-300 transition-colors border border-indigo-500/20"
                title="View source invoice"
              >
                <svg class="w-2.5 h-2.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
                <span>Invoice</span>
              </a>
              <span *ngFor="let tag of txn.tags" class="px-1.5 py-0.5 rounded text-[9px] bg-slate-800 text-slate-400">
                {{ tag }}
              </span>
            </div>
          </div>

          <!-- Category -->
          <div>
            <p class="text-xs font-medium text-slate-300">{{ txn.category }}</p>
          </div>

          <!-- Vendor / Source -->
          <div>
            <p class="text-xs text-slate-400 truncate" [title]="txn.vendor">{{ txn.vendor || '—' }}</p>
          </div>

          <!-- Amount -->
          <div class="text-right">
            <p class="text-sm font-bold" [class]="isExpense ? 'text-rose-400' : 'text-emerald-400'">
              {{ txn.amount | number:'1.2-2' }}
            </p>
            <p class="text-[10px] text-slate-500">{{ txn.currency }}</p>
            <p *ngIf="txn.taxAmount && txn.taxAmount > 0" class="text-[9px] text-slate-600">
              Tax: {{ txn.taxAmount | number:'1.2-2' }}
            </p>
          </div>

          <!-- Status -->
          <div>
            <span
              class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold"
              [class]="txn.status === 'confirmed'
                ? 'bg-emerald-500/15 text-emerald-400'
                : 'bg-amber-500/15 text-amber-400'"
            >
              {{ txn.status }}
            </span>
          </div>

          <!-- Row Actions -->
          <div class="flex items-center justify-end space-x-1 opacity-0 group-hover:opacity-100 transition-opacity">

            <!-- View Invoice link (only when linked to a document) -->
            <a
              *ngIf="txn.linkedDocumentId"
              [routerLink]="['/documents', txn.linkedDocumentId]"
              title="View source invoice"
              class="p-1.5 rounded-lg hover:bg-indigo-500/20 text-slate-400 hover:text-indigo-400 transition-colors focus:outline-none"
            >
              <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
              </svg>
            </a>

            <button
              (click)="openEditForm(txn)"
              title="Edit"
              class="p-1.5 rounded-lg hover:bg-slate-700/60 text-slate-400 hover:text-white transition-colors focus:outline-none"
            >
              <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
              </svg>
            </button>
            <button
              (click)="deleteTransaction(txn.id)"
              title="Delete"
              class="p-1.5 rounded-lg hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 transition-colors focus:outline-none"
            >
              <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
            </button>
          </div>

        </div>
      </div>

    </div>
  `
})
export class TransactionPageComponent implements OnInit, OnDestroy {

  type: TransactionType = 'expense';

  // UI state
  showForm    = false;
  editTarget?: Transaction;

  // Filter state
  searchQuery    = '';
  filterCategory = '';
  filterStatus   = '';

  // Data
  transactions:         Transaction[] = [];
  filteredTransactions: Transaction[] = [];
  categories:           Category[]    = [];
  totalAmount = 0;

  // Export state
  isExporting = false;

  private destroy$ = new Subject<void>();
  private statePrefill: any = null;

  get isExpense() { return this.type === 'expense'; }
  get title()     { return this.isExpense ? 'Expenses' : 'Income & Sales'; }
  get icon()      { return this.isExpense ? '💸' : '💰'; }

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private txnService: TransactionService,
    private cdr: ChangeDetectorRef,
    public currencyService: CurrencyService,
    private docService: DocumentService
  ) {
    const navigation = this.router.getCurrentNavigation();
    this.statePrefill = navigation?.extras?.state?.['prefill'];
  }

  ngOnInit(): void {
    // Fallback to window history state if statePrefill is not captured in constructor
    if (!this.statePrefill) {
      this.statePrefill = window.history.state?.['prefill'];
    }
    if (this.statePrefill && !this.statePrefill.amount && !this.statePrefill.vendor && !this.statePrefill.linkedDocumentId) {
      this.statePrefill = null;
    }

    this.route.data.pipe(
      takeUntil(this.destroy$),
      switchMap(data => {
        this.type          = (data['type'] as TransactionType) || 'expense';
        this.showForm      = false;
        this.editTarget    = undefined;
        this.searchQuery   = '';
        this.filterCategory = '';
        this.filterStatus   = '';
        return combineLatest([
          this.txnService.getTransactions(this.type),
          this.txnService.getCategories(this.type)
        ]);
      })
    ).subscribe(([txns, cats]) => {
      this.transactions = txns;
      this.categories   = cats;
      this.applyFilters();

      if (this.statePrefill && this.statePrefill.type === this.type) {
        this.showForm = true;
        this.editTarget = { ...this.statePrefill };

        // Clear prefill so it doesn't get re-applied on subsequent category/transaction emissions
        this.statePrefill = null;
        if (window.history.state && window.history.state['prefill']) {
          try {
            history.replaceState({ ...history.state, prefill: null }, '');
          } catch (e) {
            console.warn('[TransactionPage] Failed to clean history state:', e);
          }
        }

        // Scroll to the inline form smoothly
        setTimeout(() => {
          const formEl = document.querySelector('app-transaction-form');
          const mainEl = document.querySelector('main');
          if (formEl && mainEl) {
            const rect = formEl.getBoundingClientRect();
            const mainRect = mainEl.getBoundingClientRect();
            const relativeTop = rect.top - mainRect.top + mainEl.scrollTop;
            mainEl.scrollTo({ top: relativeTop, behavior: 'smooth' });
          }
        }, 80);
      }

      this.cdr.detectChanges();
    });
  }

  applyFilters(): void {
    let result = [...this.transactions];

    if (this.searchQuery.trim()) {
      const q = this.searchQuery.toLowerCase();
      result = result.filter(t =>
        (t.description  || '').toLowerCase().includes(q) ||
        (t.vendor       || '').toLowerCase().includes(q) ||
        (t.category     || '').toLowerCase().includes(q) ||
        (t.referenceNo  || '').toLowerCase().includes(q)
      );
    }

    if (this.filterCategory) {
      result = result.filter(t => t.category === this.filterCategory);
    }

    if (this.filterStatus) {
      result = result.filter(t => t.status === this.filterStatus);
    }

    // Newest date first
    result.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    this.filteredTransactions = result;
    this.totalAmount = this.transactions.reduce((s, t) => s + (t.amount || 0), 0);
  }

  clearFilters(): void {
    this.searchQuery    = '';
    this.filterCategory = '';
    this.filterStatus   = '';
    this.applyFilters();
  }

  openAddForm(): void {
    this.editTarget = undefined;
    this.showForm   = true;
    // Scroll to form after render without shifting parent layout/header
    setTimeout(() => {
      const formEl = document.querySelector('app-transaction-form');
      const mainEl = document.querySelector('main');
      if (formEl && mainEl) {
        const rect = formEl.getBoundingClientRect();
        const mainRect = mainEl.getBoundingClientRect();
        const relativeTop = rect.top - mainRect.top + mainEl.scrollTop;
        mainEl.scrollTo({ top: relativeTop, behavior: 'smooth' });
      }
    }, 50);
  }

  openEditForm(txn: Transaction): void {
    this.editTarget = { ...txn };
    this.showForm   = true;
    setTimeout(() => {
      const formEl = document.querySelector('app-transaction-form');
      const mainEl = document.querySelector('main');
      if (formEl && mainEl) {
        const rect = formEl.getBoundingClientRect();
        const mainRect = mainEl.getBoundingClientRect();
        const relativeTop = rect.top - mainRect.top + mainEl.scrollTop;
        mainEl.scrollTo({ top: relativeTop, behavior: 'smooth' });
      }
    }, 50);
  }

  onFormSaved(txn: Transaction): void {
    const docId = txn.linkedDocumentId;
    this.showForm   = false;
    this.editTarget = undefined;
    if (docId) {
      this.docService.markAsLinked(docId, txn.id);
      this.router.navigate(['/documents', docId]);
    }
  }

  onFormCancelled(): void {
    const docId = this.editTarget?.linkedDocumentId;
    this.showForm   = false;
    this.editTarget = undefined;
    if (docId) {
      this.router.navigate(['/documents', docId]);
    }
  }

  deleteTransaction(id: string): void {
    if (!confirm('Delete this transaction? This action cannot be undone.')) return;
    this.txnService.deleteTransaction(id).subscribe();
  }

  async exportExcel(): Promise<void> {
    this.isExporting = true;
    this.cdr.detectChanges();
    try {
      const result = await this.txnService.exportToExcel(this.filteredTransactions);
      if (result.success) {
        // brief visual feedback is enough — file dialog confirmed it
      }
    } catch (e: any) {
      alert(`Export failed: ${e?.message || e}`);
    }
    this.isExporting = false;
    this.cdr.detectChanges();
  }

  trackById(_: number, txn: Transaction): string {
    return txn.id;
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }
}
