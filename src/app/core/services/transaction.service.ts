import { Injectable, NgZone } from '@angular/core';
import { BehaviorSubject, Observable, from, of } from 'rxjs';
import { map, catchError } from 'rxjs/operators';
import {
  Transaction, TransactionType, Category,
  TransactionSummary, ALL_DEFAULT_CATEGORIES
} from '../models/transaction.model';

@Injectable({ providedIn: 'root' })
export class TransactionService {

  private transactionsSubject = new BehaviorSubject<Transaction[]>([]);
  public transactions$ = this.transactionsSubject.asObservable();

  private categoriesSubject = new BehaviorSubject<Category[]>([]);
  public categories$ = this.categoriesSubject.asObservable();

  private get api(): any { return (window as any).electronAPI; }

  constructor(private zone: NgZone) {
    this.loadAll();
  }

  // ── Boot ────────────────────────────────────────────────────────────────────

  private async loadAll(): Promise<void> {
    await Promise.all([this.loadTransactions(), this.loadCategories()]);
  }

  private async loadTransactions(): Promise<void> {
    if (!this.api?.getTransactions) return;
    try {
      const txns: Transaction[] = await this.api.getTransactions({});
      this.zone.run(() => {
        this.transactionsSubject.next(txns || []);
      });
    } catch (e) {
      console.error('[TransactionService] Failed to load transactions:', e);
    }
  }

  private async loadCategories(): Promise<void> {
    if (!this.api?.getCategories) {
      this.zone.run(() => {
        this.categoriesSubject.next(ALL_DEFAULT_CATEGORIES);
      });
      return;
    }
    try {
      const cats: Category[] = await this.api.getCategories(null);
      this.zone.run(() => {
        if (!cats || cats.length === 0) {
          // Seed defaults on first run
          this.seedDefaultCategories();
        } else {
          this.categoriesSubject.next(cats);
        }
      });
    } catch {
      this.zone.run(() => {
        this.categoriesSubject.next(ALL_DEFAULT_CATEGORIES);
      });
    }
  }

  private async seedDefaultCategories(): Promise<void> {
    for (const cat of ALL_DEFAULT_CATEGORIES) {
      try { await this.api.saveCategory(cat); } catch { /* non-fatal */ }
    }
    this.zone.run(() => {
      this.categoriesSubject.next(ALL_DEFAULT_CATEGORIES);
    });
  }

  // ── Queries ─────────────────────────────────────────────────────────────────

  public getTransactions(type?: TransactionType): Observable<Transaction[]> {
    return this.transactions$.pipe(
      map(txns => type ? txns.filter(t => t.type === type) : txns)
    );
  }

  public getTransactionById(id: string): Observable<Transaction | undefined> {
    return this.transactions$.pipe(map(txns => txns.find(t => t.id === id)));
  }

  public getCategories(type?: TransactionType): Observable<Category[]> {
    return this.categories$.pipe(
      map(cats => type ? cats.filter(c => c.type === type) : cats)
    );
  }

  public addCategory(cat: Omit<Category, 'id'>): Observable<Category> {
    const newCat: Category = {
      ...cat,
      id: 'cat_' + Math.random().toString(36).substr(2, 9)
    };

    // Update local cache
    const current = this.categoriesSubject.value;
    const next = [...current, newCat];
    
    this.zone.run(() => {
      this.categoriesSubject.next(next);
    });

    // Persist to database
    if (this.api?.saveCategory) {
      this.api.saveCategory(newCat).catch((e: any) =>
        console.error('[TransactionService] Failed to save category to SQLite:', e)
      );
    }

    return of(newCat);
  }

  public getSummary(): Observable<{ totalIncome: number; totalExpense: number; net: number }> {
    return this.transactions$.pipe(
      map(txns => {
        const totalIncome  = txns.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0);
        const totalExpense = txns.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
        return { totalIncome, totalExpense, net: totalIncome - totalExpense };
      })
    );
  }

  // ── Save ────────────────────────────────────────────────────────────────────

  public saveTransaction(txn: Transaction): Observable<Transaction> {
    const current = this.transactionsSubject.value;
    const idx = current.findIndex(t => t.id === txn.id);
    const updated = idx !== -1
      ? [...current.slice(0, idx), txn, ...current.slice(idx + 1)]
      : [txn, ...current];
    this.transactionsSubject.next(updated);
    this.persist(txn);
    return of(txn);
  }

  public addTransaction(partial: Omit<Transaction, 'id' | 'createdAt' | 'auditLogs'>): Observable<Transaction> {
    const txn: Transaction = {
      ...partial,
      id: 'txn_' + Math.random().toString(36).substr(2, 9),
      createdAt: new Date().toISOString(),
      auditLogs: [{
        id: 'log_' + Math.random().toString(36).substr(2, 9),
        timestamp: new Date().toISOString(),
        action: partial.source === 'ocr' ? 'Created via OCR'
               : partial.source === 'excel' ? 'Imported via Excel'
               : 'Created manually',
        notes: `${partial.type === 'income' ? 'Income' : 'Expense'} of ${partial.amount} ${partial.currency} — ${partial.category}`
      }]
    };
    return this.saveTransaction(txn);
  }

  public updateTransaction(id: string, changes: Partial<Transaction>): Observable<Transaction | undefined> {
    const current = this.transactionsSubject.value;
    const idx = current.findIndex(t => t.id === id);
    if (idx === -1) return of(undefined);
    const updated: Transaction = {
      ...current[idx],
      ...changes,
      auditLogs: [...current[idx].auditLogs, {
        id: 'log_' + Math.random().toString(36).substr(2, 9),
        timestamp: new Date().toISOString(),
        action: 'Updated',
        notes: 'Transaction fields edited manually.'
      }]
    };
    return this.saveTransaction(updated);
  }

  // ── Delete ───────────────────────────────────────────────────────────────────

  public deleteTransaction(id: string): Observable<boolean> {
    this.transactionsSubject.next(this.transactionsSubject.value.filter(t => t.id !== id));
    if (this.api?.deleteTransaction) {
      return from(this.api.deleteTransaction(id)).pipe(
        map(() => true),
        catchError(() => of(false))
      );
    }
    return of(true);
  }

  // ── Excel Export ─────────────────────────────────────────────────────────────

  public async exportToExcel(txns?: Transaction[]): Promise<{ success?: boolean; cancelled?: boolean; path?: string }> {
    if (!this.api?.exportTransactionsExcel) return { cancelled: true };
    const payload = txns || this.transactionsSubject.value;
    return this.api.exportTransactionsExcel(payload);
  }

  // ── Reload (used after demo-data reset) ─────────────────────────────────────

  public async reloadTransactions(): Promise<void> {
    await this.loadTransactions();
  }

  // ── Bulk import (Excel) ──────────────────────────────────────────────────────

  public bulkSave(transactions: Transaction[]): Observable<number> {
    const current = this.transactionsSubject.value;
    const existingIds = new Set(current.map(t => t.id));
    const newOnes = transactions.filter(t => !existingIds.has(t.id));
    this.transactionsSubject.next([...newOnes, ...current]);
    newOnes.forEach(t => this.persist(t));
    return of(newOnes.length);
  }

  // ── Persist to SQLite ────────────────────────────────────────────────────────

  private persist(txn: Transaction): void {
    if (!this.api?.saveTransaction) return;
    this.api.saveTransaction(txn).catch((e: any) =>
      console.error('[TransactionService] Persist failed:', e)
    );
  }
}
