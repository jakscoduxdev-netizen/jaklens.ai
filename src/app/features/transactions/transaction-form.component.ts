import { Component, OnInit, AfterViewInit, Input, Output, EventEmitter, ChangeDetectorRef, NgZone, ViewChild, ElementRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TransactionService } from '../../core/services/transaction.service';
import { Transaction, TransactionType, Category } from '../../core/models/transaction.model';
import { CurrencyService } from '../../core/services/currency.service';

@Component({
  selector: 'app-transaction-form',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="glass-panel rounded-xl p-6 space-y-5 animate-fade-in">

      <!-- Header -->
      <div class="flex items-center justify-between border-b border-slate-800/80 pb-4">
        <div class="flex items-center space-x-3">
          <h2 class="text-sm font-bold text-white tracking-tight">
            {{ editMode ? 'Edit Transaction' : 'Add New Transaction' }}
          </h2>
        </div>

        <!-- Type Toggle -->
        <div class="flex items-center bg-slate-900 border border-slate-800 rounded-lg p-0.5">
          <button
            (click)="form.type = 'expense'"
            [class]="form.type === 'expense' ? 'bg-rose-500/20 text-rose-400 border-rose-500/30' : 'text-slate-500 border-transparent hover:text-slate-300'"
            class="px-3 py-1.5 text-xs font-semibold rounded-md border transition-all focus:outline-none"
          >
            💸 Expense
          </button>
          <button
            (click)="form.type = 'income'"
            [class]="form.type === 'income' ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30' : 'text-slate-500 border-transparent hover:text-slate-300'"
            class="px-3 py-1.5 text-xs font-semibold rounded-md border transition-all focus:outline-none"
          >
            💰 Income
          </button>
        </div>
      </div>

      <!-- Form Grid -->
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">

        <!-- Amount -->
        <div>
          <label class="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">Amount *</label>
          <div class="flex space-x-2">
            <select [(ngModel)]="formCurrency" class="px-2 py-1.5 text-xs rounded-lg glass-input w-24">
              <option *ngFor="let c of currencies" [value]="c.code">{{ c.code }} {{ c.symbol }}</option>
            </select>
            <input
              #amountInput
              type="number"
              [(ngModel)]="form.amount"
              min="0"
              step="0.01"
              placeholder="0.00"
              class="flex-1 px-3 py-1.5 text-xs rounded-lg glass-input"
            />
          </div>
        </div>

        <!-- Date -->
        <div>
          <label class="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">Date *</label>
          <input
            type="date"
            [(ngModel)]="form.date"
            class="w-full px-3 py-1.5 text-xs rounded-lg glass-input"
          />
        </div>

        <!-- Category -->
        <div>
          <label class="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">Category *</label>
          <div class="flex space-x-1.5">
            <select
              [(ngModel)]="form.category"
              (ngModelChange)="onCategoryChange()"
              class="flex-1 px-3 py-1.5 text-xs rounded-lg glass-input"
            >
              <option value="">Select category...</option>
              <option *ngFor="let cat of filteredCategories" [value]="cat.name">{{ cat.name }}</option>
            </select>
            <button
              type="button"
              (click)="openAddCategoryModal()"
              title="Add New Category"
              class="px-2.5 py-1.5 text-xs font-bold rounded-lg border border-slate-700/80 bg-slate-900/50 hover:bg-slate-800 hover:border-slate-600 text-slate-400 hover:text-white transition-all cursor-pointer flex items-center justify-center shrink-0"
            >
              + Add
            </button>
          </div>
        </div>

        <!-- Sub Category -->
        <div>
          <label class="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">Sub Category</label>
          <select [(ngModel)]="form.subCategory" class="w-full px-3 py-1.5 text-xs rounded-lg glass-input" [disabled]="!subCategories.length">
            <option value="">None</option>
            <option *ngFor="let sub of subCategories" [value]="sub">{{ sub }}</option>
          </select>
        </div>

        <!-- Vendor / Customer -->
        <div>
          <label class="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
            {{ form.type === 'expense' ? 'Vendor / Supplier' : 'Customer / Source' }}
          </label>
          <input
            dir="auto"
            type="text"
            [(ngModel)]="form.vendor"
            placeholder="{{ form.type === 'expense' ? 'e.g. Amazon, Office Depot' : 'e.g. Client Name' }}"
            class="w-full px-3 py-1.5 text-xs rounded-lg glass-input"
          />
        </div>

        <!-- Reference Number -->
        <div>
          <label class="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">Reference / Invoice No.</label>
          <input
            type="text"
            [(ngModel)]="form.referenceNo"
            placeholder="e.g. INV-001, REC-2024"
            class="w-full px-3 py-1.5 text-xs rounded-lg glass-input"
          />
        </div>

        <!-- Tax Amount -->
        <div>
          <label class="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">Tax / VAT Amount</label>
          <input
            type="number"
            [(ngModel)]="form.taxAmount"
            min="0"
            step="0.01"
            placeholder="0.00"
            class="w-full px-3 py-1.5 text-xs rounded-lg glass-input"
          />
        </div>

        <!-- Tags -->
        <div>
          <label class="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">Tags (comma separated)</label>
          <input
            type="text"
            [(ngModel)]="tagsInput"
            placeholder="e.g. Q1, urgent, project-x"
            class="w-full px-3 py-1.5 text-xs rounded-lg glass-input"
          />
        </div>

      </div>

      <!-- Description -->
      <div>
        <label class="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">Description</label>
        <textarea
          dir="auto"
          [(ngModel)]="form.description"
          rows="2"
          placeholder="Add notes or details about this transaction..."
          class="w-full px-3 py-1.5 text-xs rounded-lg glass-input resize-none"
        ></textarea>
      </div>

      <!-- Error -->
      <p *ngIf="errorMsg" class="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-lg px-3 py-2">
        {{ errorMsg }}
      </p>

      <!-- Actions -->
      <div class="flex items-center justify-end space-x-3 pt-2 border-t border-slate-800/60">
        <button
          (click)="onCancel()"
          class="px-4 py-1.5 text-xs font-semibold rounded-lg border border-slate-800 text-slate-400 hover:text-white hover:bg-slate-800/60 transition-all focus:outline-none"
        >
          Cancel
        </button>
        <button
          (click)="onSave()"
          [disabled]="isSaving"
          [class]="form.type === 'income'
            ? 'bg-emerald-600 hover:bg-emerald-500 shadow-[0_0_15px_rgba(16,185,129,0.3)]'
            : 'bg-rose-600 hover:bg-rose-500 shadow-[0_0_15px_rgba(239,68,68,0.3)]'"
          class="px-5 py-1.5 text-xs font-bold rounded-lg text-white transition-all disabled:opacity-60 focus:outline-none"
        >
          {{ isSaving ? 'Saving...' : (editMode ? 'Update' : ('Add ' + (form.type === 'income' ? 'Income' : 'Expense'))) }}
        </button>
      </div>

      <!-- ── Category Add Sub-Modal ── -->
      <div
        *ngIf="showCategoryAddModal"
        class="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto"
      >
        <!-- Backdrop -->
        <div class="absolute inset-0 bg-black/80 backdrop-blur-sm" (click)="closeAddCategoryModal()"></div>
        <!-- Dialog Panel -->
        <div class="relative z-10 w-full max-w-md glass-panel rounded-xl p-5 space-y-4 animate-slide-up border border-slate-800/80 bg-slate-950/90 shadow-2xl">
          <!-- Header -->
          <div class="flex items-center justify-between border-b border-slate-800/80 pb-3">
            <h3 class="text-sm font-bold text-white tracking-tight">Add New Category</h3>
            <button
              type="button"
              (click)="closeAddCategoryModal()"
              class="text-slate-400 hover:text-white transition-colors focus:outline-none"
            >
              <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <!-- Body -->
          <div class="space-y-3.5">
            <!-- Name -->
            <div>
              <label class="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">Category Name *</label>
              <input
                type="text"
                [(ngModel)]="newCat.name"
                placeholder="e.g. Software Subscriptions"
                class="w-full px-3 py-1.5 text-xs rounded-lg glass-input"
              />
            </div>

            <!-- Type -->
            <div>
              <label class="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">Type</label>
              <div class="flex space-x-2 bg-slate-900 border border-slate-800 rounded-lg p-0.5 w-max">
                <button
                  type="button"
                  (click)="newCat.type = 'expense'"
                  [class]="newCat.type === 'expense' ? 'bg-rose-500/20 text-rose-400 border-rose-500/30' : 'text-slate-500 border-transparent hover:text-slate-300'"
                  class="px-2.5 py-1.5 text-[10px] font-semibold rounded-md border transition-all focus:outline-none"
                >
                  Expense
                </button>
                <button
                  type="button"
                  (click)="newCat.type = 'income'"
                  [class]="newCat.type === 'income' ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30' : 'text-slate-500 border-transparent hover:text-slate-300'"
                  class="px-2.5 py-1.5 text-[10px] font-semibold rounded-md border transition-all focus:outline-none"
                >
                  Income
                </button>
              </div>
            </div>

            <!-- Sub Categories -->
            <div>
              <label class="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">Sub Categories (comma separated)</label>
              <input
                type="text"
                [(ngModel)]="newCatSubInput"
                placeholder="e.g. Photoshop, Office 365, Zoom"
                class="w-full px-3 py-1.5 text-xs rounded-lg glass-input"
              />
            </div>

            <!-- Error -->
            <p *ngIf="newCatError" class="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-lg px-2.5 py-1.5">
              {{ newCatError }}
            </p>
          </div>

          <!-- Footer Actions -->
          <div class="flex items-center justify-end space-x-3 pt-3 border-t border-slate-800/60">
            <button
              type="button"
              (click)="closeAddCategoryModal()"
              class="px-3.5 py-1.5 text-[11px] font-semibold rounded-lg border border-slate-800 text-slate-400 hover:text-white hover:bg-slate-800/60 transition-all focus:outline-none"
            >
              Cancel
            </button>
            <button
              type="button"
              (click)="saveNewCategory()"
              [disabled]="isSavingNewCat"
              [class]="newCat.type === 'income'
                ? 'bg-emerald-600 hover:bg-emerald-500 shadow-[0_0_15px_rgba(16,185,129,0.3)]'
                : 'bg-rose-600 hover:bg-rose-500 shadow-[0_0_15px_rgba(239,68,68,0.3)]'"
              class="px-4 py-1.5 text-[11px] font-bold rounded-lg text-white transition-all disabled:opacity-60 focus:outline-none"
            >
              {{ isSavingNewCat ? 'Saving...' : 'Save Category' }}
            </button>
          </div>
        </div>
      </div>

    </div>
  `
})
export class TransactionFormComponent implements OnInit, AfterViewInit {
  @Input() prefill?: Partial<Transaction>;
  @Input() defaultType: TransactionType = 'expense';
  @Output() saved   = new EventEmitter<Transaction>();
  @Output() cancelled = new EventEmitter<void>();

  @ViewChild('amountInput') amountInputRef!: ElementRef<HTMLInputElement>;

  editMode = false;
  isSaving = false;
  errorMsg = '';
  tagsInput = '';
  subCategories: string[] = [];
  allCategories: Category[] = [];

  // Category Add Sub-Modal state
  showCategoryAddModal = false;
  isSavingNewCat = false;
  newCatError = '';
  newCatSubInput = '';
  newCat: Omit<Category, 'id'> = { name: '', type: 'expense', subCategories: [], color: '#64748b', icon: 'tag' };

  /** Proxy currency through global CurrencyService signal */
  get formCurrency(): string { return this.currencyService.selected(); }
  set formCurrency(v: string) { this.currencyService.setCurrency(v); }

  get currencies() { return this.currencyService.currencies; }

  form: Partial<Transaction> = {};

  get filteredCategories(): Category[] {
    return this.allCategories.filter(c => c.type === this.form.type);
  }

  constructor(
    private txnService: TransactionService,
    private cdr: ChangeDetectorRef,
    private currencyService: CurrencyService,
    private zone: NgZone
  ) {}

  ngOnInit(): void {
    // Reset and apply prefill BEFORE subscribing so the synchronous BehaviorSubject
    // emission from getCategories() sees the correct form.type when detectChanges() runs.
    this.resetForm();

    if (this.prefill) {
      this.editMode = !!this.prefill.id;
      this.form = { ...this.form, ...this.prefill };
      this.tagsInput = (this.prefill.tags || []).join(', ');
      this.onCategoryChange();
    }

    this.txnService.getCategories().subscribe(cats => {
      this.zone.run(() => {
        this.allCategories = cats;
        if (this.form.category) {
          this.onCategoryChange();
        }
        this.cdr.detectChanges();
      });
    });
  }

  ngAfterViewInit(): void {
    setTimeout(() => this.amountInputRef?.nativeElement?.focus());
  }

  resetForm(): void {
    this.form = {
      type:        this.defaultType,
      amount:      0,
      date:        new Date().toISOString().split('T')[0],
      category:    '',
      subCategory: '',
      vendor:      '',
      referenceNo: '',
      taxAmount:   0,
      description: '',
      source:      'manual',
      status:      'confirmed'
    };
    this.tagsInput = '';
    this.subCategories = [];
    this.errorMsg = '';
  }

  onCategoryChange(): void {
    const cat = this.allCategories.find(c => c.name === this.form.category && c.type === this.form.type);
    this.subCategories = cat?.subCategories || [];
    // Only clear the subcategory if categories have been loaded, to avoid clearing valid prefilled values during initial async fetch
    if (this.allCategories.length > 0) {
      if (!this.subCategories.includes(this.form.subCategory || '')) {
        this.form.subCategory = '';
      }
    }
  }

  onSave(): void {
    this.errorMsg = '';
    if (!this.form.amount || this.form.amount <= 0) { this.errorMsg = 'Amount must be greater than zero.'; return; }
    if (!this.form.date)     { this.errorMsg = 'Date is required.'; return; }
    if (!this.form.category) { this.errorMsg = 'Category is required.'; return; }

    this.isSaving = true;
    const tags = this.tagsInput.split(',').map(t => t.trim()).filter(Boolean);

    const payload = { ...this.form, tags, currency: this.currencyService.selected() } as Omit<Transaction, 'id' | 'createdAt' | 'auditLogs'>;

    const obs = this.editMode && this.prefill?.id
      ? this.txnService.updateTransaction(this.prefill.id!, { ...payload })
      : this.txnService.addTransaction(payload);

    obs.subscribe({
      next: (txn) => {
        this.isSaving = false;
        this.resetForm();
        this.saved.emit(txn as Transaction);
        this.cdr.detectChanges();
      },
      error: () => { this.isSaving = false; this.errorMsg = 'Failed to save. Please try again.'; }
    });
  }

  onCancel(): void {
    this.resetForm();
    this.cancelled.emit();
  }

  // ── Category Creation Methods ───────────────────────────────────────────────

  openAddCategoryModal(): void {
    this.newCat = {
      name: '',
      type: this.form.type || this.defaultType,
      subCategories: [],
      color: this.form.type === 'income' ? '#34d399' : '#60a5fa',
      icon: 'tag'
    };
    this.newCatSubInput = '';
    this.newCatError = '';
    this.showCategoryAddModal = true;
    this.cdr.detectChanges();
  }

  closeAddCategoryModal(): void {
    this.showCategoryAddModal = false;
    this.cdr.detectChanges();
  }

  saveNewCategory(): void {
    this.newCatError = '';
    const name = this.newCat.name.trim();
    if (!name) {
      this.newCatError = 'Category Name is required.';
      return;
    }

    // Check if category already exists
    const exists = this.allCategories.some(c => c.name.toLowerCase() === name.toLowerCase() && c.type === this.newCat.type);
    if (exists) {
      this.newCatError = 'A category with this name already exists.';
      return;
    }

    this.isSavingNewCat = true;
    const subCategories = this.newCatSubInput
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);

    const payload: Omit<Category, 'id'> = {
      ...this.newCat,
      name,
      subCategories
    };

    this.txnService.addCategory(payload).subscribe({
      next: (createdCat) => {
        this.isSavingNewCat = false;
        this.showCategoryAddModal = false;
        
        // Auto-select the newly created category
        this.form.type = createdCat.type;
        this.form.category = createdCat.name;
        this.onCategoryChange();
        
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.isSavingNewCat = false;
        this.newCatError = err?.message || 'Failed to save category.';
        this.cdr.detectChanges();
      }
    });
  }
}
