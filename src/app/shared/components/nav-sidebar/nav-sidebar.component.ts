import { Component, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { DocumentService } from '../../../core/services/document.service';
import { TransactionService } from '../../../core/services/transaction.service';

@Component({
  selector: 'app-nav-sidebar',
  standalone: true,
  imports: [CommonModule, RouterModule],
  template: `
    <!-- Mobile Drawer Overlay -->
    <div 
      *ngIf="isOpen" 
      (click)="closeSidebar.emit()"
      class="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden transition-opacity duration-300"
    ></div>

    <!-- Sidebar container -->
    <aside 
      [class.translate-x-0]="isOpen" 
      [class.-translate-x-full]="!isOpen"
      class="fixed top-0 bottom-0 left-0 z-50 flex flex-col w-64 border-r border-slate-800/80 bg-slate-950 lg:bg-slate-950/60 lg:backdrop-blur-md transition-transform duration-300 ease-in-out lg:translate-x-0 lg:static lg:z-auto"
    >
      <!-- Brand Logo -->
      <div class="flex items-center justify-between h-16 px-6 border-b border-slate-800/80">
        <a routerLink="/dashboard" class="flex items-center space-x-2.5" (click)="closeSidebar.emit()">
          <!-- Premium Pulsing Logo -->
          <div class="relative flex items-center justify-center w-8 h-8 rounded-lg bg-gradient-to-tr from-indigo-600 to-violet-500 shadow-[0_0_12px_rgba(99,102,241,0.4)]">
            <span class="text-white font-bold text-sm tracking-wider">JL</span>
            <span class="absolute inset-0 rounded-lg bg-indigo-500/20 animate-ping opacity-75"></span>
          </div>
          <span class="text-lg font-bold tracking-tight bg-gradient-to-r from-white via-slate-100 to-slate-300 bg-clip-text text-transparent">
            jaslens.ai
          </span>
        </a>

        <!-- Mobile Close Button -->
        <button 
          (click)="closeSidebar.emit()"
          class="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800/60 lg:hidden focus:outline-none"
        >
          <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      <!-- Navigation Links -->
      <nav class="flex-1 py-5 px-4 space-y-1 overflow-y-auto">

        <!-- ── Finance ── -->
        <div class="px-3 mb-2 text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
          Finance
        </div>

        <a
          routerLink="/dashboard"
          routerLinkActive="bg-indigo-600/10 text-indigo-400 border-indigo-500/40 font-medium"
          [routerLinkActiveOptions]="{ exact: true }"
          class="flex items-center px-3.5 py-2.5 rounded-lg text-sm text-slate-400 border border-transparent hover:text-slate-100 hover:bg-slate-900/60 transition-all duration-200"
          (click)="closeSidebar.emit()"
        >
          <svg class="w-4 h-4 mr-3 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.75" d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
          </svg>
          Dashboard
        </a>

        <!-- Expenses -->
        <a
          routerLink="/expenses"
          routerLinkActive="bg-rose-600/10 text-rose-400 border-rose-500/40 font-medium"
          class="flex items-center px-3.5 py-2.5 rounded-lg text-sm text-slate-400 border border-transparent hover:text-slate-100 hover:bg-slate-900/60 transition-all duration-200"
          (click)="closeSidebar.emit()"
        >
          <svg class="w-4 h-4 mr-3 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.75" d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z" />
          </svg>
          Expenses
        </a>

        <!-- Income & Sales -->
        <a
          routerLink="/income"
          routerLinkActive="bg-emerald-600/10 text-emerald-400 border-emerald-500/40 font-medium"
          class="flex items-center px-3.5 py-2.5 rounded-lg text-sm text-slate-400 border border-transparent hover:text-slate-100 hover:bg-slate-900/60 transition-all duration-200"
          (click)="closeSidebar.emit()"
        >
          <svg class="w-4 h-4 mr-3 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.75" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          Income & Sales
        </a>

        <!-- ── Documents ── -->
        <div class="pt-5 px-3 mb-2 text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
          Documents
        </div>

        <a
          routerLink="/documents"
          routerLinkActive="bg-indigo-600/10 text-indigo-400 border-indigo-500/40 font-medium"
          class="flex items-center px-3.5 py-2.5 rounded-lg text-sm text-slate-400 border border-transparent hover:text-slate-100 hover:bg-slate-900/60 transition-all duration-200"
          (click)="closeSidebar.emit()"
        >
          <svg class="w-4 h-4 mr-3 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.75" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
          Invoices & Docs
        </a>

        <a
          routerLink="/upload"
          routerLinkActive="bg-indigo-600/10 text-indigo-400 border-indigo-500/40 font-medium"
          class="flex items-center px-3.5 py-2.5 rounded-lg text-sm text-slate-400 border border-transparent hover:text-slate-100 hover:bg-slate-900/60 transition-all duration-200"
          (click)="closeSidebar.emit()"
        >
          <svg class="w-4 h-4 mr-3 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.75" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
          </svg>
          Upload Portal
        </a>

        <!-- ── AI ── -->
        <div class="pt-5 px-3 mb-2 text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
          AI Tools
        </div>

        <!-- AI Assistant -->
        <a
          routerLink="/assistant"
          routerLinkActive="bg-violet-600/10 text-violet-400 border-violet-500/40 font-medium"
          class="flex items-center px-3.5 py-2.5 rounded-lg text-sm text-slate-400 border border-transparent hover:text-slate-100 hover:bg-slate-900/60 transition-all duration-200"
          (click)="closeSidebar.emit()"
        >
          <svg class="w-4 h-4 mr-3 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.75" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
          </svg>
          AI Assistant
          <span class="ml-auto px-1.5 py-0.5 rounded text-[9px] font-semibold bg-violet-500/20 text-violet-400">NEW</span>
        </a>

        <div class="px-3.5 py-2.5 rounded-lg border border-slate-800/40 bg-slate-900/30 mt-1">
          <div class="flex items-center text-xs text-indigo-400 font-semibold mb-1">
            <svg class="w-3.5 h-3.5 mr-1.5 animate-pulse shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
            jaslens.ai Engine v4.2
          </div>
          <p class="text-[11px] text-slate-500 leading-relaxed">
            OCR extraction &amp; vendor intelligence active.
          </p>
        </div>

      </nav>

      <!-- Reset All Data — hidden for production -->
      <!-- <div class="p-4 border-t border-slate-800/60"> ... </div> -->

    </aside>
  `
})
export class NavSidebarComponent {
  @Input() isOpen: boolean = false;
  @Output() closeSidebar = new EventEmitter<void>();

  confirmingReset = false;
  resetting = false;
  resetDone = false;

  constructor(
    private docService: DocumentService,
    private txnService: TransactionService
  ) {}

  async doReset(): Promise<void> {
    this.confirmingReset = false;
    this.resetting = true;

    const api = (window as any).electronAPI;
    if (api?.clearAllData) {
      try {
        await api.clearAllData();
      } catch (e) {
        console.error('[Reset] SQLite clear failed:', e);
      }
    }

    // Clear in-memory state so the UI empties immediately
    (this.docService as any).documentsSubject.next([]);
    (this.txnService as any).transactionsSubject.next([]);

    this.resetting = false;
    this.resetDone = true;

    // Reset badge back to normal after 3 s
    setTimeout(() => { this.resetDone = false; }, 3000);
  }
}
