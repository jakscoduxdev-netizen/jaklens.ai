import { Component, Output, EventEmitter, HostListener, ElementRef, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LlmSettingsService } from '../../../core/services/llm-settings.service';
import { CurrencyService, SUPPORTED_CURRENCIES } from '../../../core/services/currency.service';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <header class="flex items-center justify-between h-16 px-6 border-b border-slate-800/80 bg-slate-950/20 backdrop-blur-md sticky top-0 z-30">

      <!-- Mobile Drawer Open Trigger -->
      <div class="flex items-center space-x-3 lg:hidden">
        <button
          (click)="toggleSidebar.emit()"
          class="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-900/60 focus:outline-none"
        >
          <svg class="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>
        <span class="text-sm font-bold tracking-tight bg-gradient-to-r from-white to-slate-300 bg-clip-text text-transparent">
          jaslens.ai
        </span>
      </div>

      <!-- Quick Search Bar (Desktop) -->
      <div class="hidden md:flex items-center flex-1 max-w-md">
        <div class="relative w-full">
          <span class="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-slate-500">
            <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </span>
          <input
            type="text"
            placeholder="Quick search invoices, vendors, status..."
            class="w-full pl-9 pr-12 py-1.5 text-xs rounded-lg glass-input focus:ring-1 focus:ring-indigo-500/40"
          />
          <span class="absolute inset-y-0 right-0 flex items-center pr-3 pointer-events-none text-[10px] font-semibold text-slate-600 bg-slate-900/60 border border-slate-800/80 rounded px-1.5 my-1.5 mr-1.5">
            ⌘K
          </span>
        </div>
      </div>

      <!-- Actions Area -->
      <div class="flex items-center space-x-3 ml-auto">

        <!-- ── Currency Picker ──────────────────────────────────── -->
        <div class="relative" (click)="$event.stopPropagation()">
          <button
            (click)="currencyOpen = !currencyOpen"
            class="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900/60 border border-slate-800/60 hover:border-indigo-500/40 transition-colors"
          >
            <svg class="w-3.5 h-3.5 text-indigo-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span class="text-[11px] font-bold tracking-wider text-indigo-400 uppercase">
              {{ currencyService.selected() }}
            </span>
            <svg class="w-3 h-3 text-slate-500 transition-transform duration-200"
              [class.rotate-180]="currencyOpen"
              fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
            </svg>
          </button>

          <!-- Dropdown -->
          <div
            *ngIf="currencyOpen"
            class="absolute right-0 top-full mt-2 w-52 rounded-xl border border-slate-800/80 bg-slate-950 shadow-2xl shadow-black/40 z-50 overflow-hidden"
          >
            <div class="px-3 py-2 border-b border-slate-800/60">
              <p class="text-[9px] font-bold uppercase tracking-widest text-slate-500">Select Currency</p>
            </div>
            <div class="max-h-64 overflow-y-auto py-1">
              <button
                *ngFor="let c of currencies"
                (click)="selectCurrency(c.code)"
                class="w-full flex items-center justify-between px-3 py-2 text-left hover:bg-slate-800/60 transition-colors"
                [class.text-indigo-400]="currencyService.selected() === c.code"
                [class.text-slate-300]="currencyService.selected() !== c.code"
              >
                <span class="text-xs font-semibold">{{ c.code }}</span>
                <span class="text-[11px] text-slate-500">{{ c.label }}</span>
                <svg *ngIf="currencyService.selected() === c.code"
                  class="w-3.5 h-3.5 text-indigo-400 shrink-0"
                  fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 13l4 4L19 7" />
                </svg>
              </button>
            </div>
          </div>
        </div>

        <!-- Embedded Llama.cpp Status Pill -->
        <div class="flex items-center space-x-2 bg-slate-900/60 border border-slate-800/60 px-3 py-1.5 rounded-xl">
          <span
            *ngIf="llmSettings.llamaReady()"
            class="relative flex h-2 w-2"
            title="Embedded Llama.cpp ready"
          >
            <span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
            <span class="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
          </span>
          <span
            *ngIf="!llmSettings.llamaReady()"
            class="relative flex h-2 w-2"
            title="Llama.cpp bridge unavailable"
          >
            <span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
            <span class="relative inline-flex rounded-full h-2 w-2 bg-rose-500"></span>
          </span>
          <span class="text-[10px] font-semibold tracking-wider uppercase flex items-center space-x-1.5"
            [class.text-emerald-400]="llmSettings.llamaReady()"
            [class.text-rose-400]="!llmSettings.llamaReady()"
          >
            <svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
            </svg>
            <span>{{ llmSettings.llamaReady() ? 'Llama.cpp Ready' : 'Engine Offline' }}</span>
          </span>
        </div>

        <!-- Notifications -->
        <button class="relative p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-900/60 transition-colors focus:outline-none">
          <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.75" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
          </svg>
          <span class="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-indigo-500 ring-2 ring-slate-950"></span>
        </button>

        <!-- Help Docs -->
        <button class="hidden sm:block p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-900/60 transition-colors focus:outline-none">
          <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.75" d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        </button>

      </div>
    </header>
  `
})
export class HeaderComponent {
  @Output() toggleSidebar = new EventEmitter<void>();

  currencyOpen = false;
  readonly currencies = SUPPORTED_CURRENCIES;

  constructor(
    public llmSettings: LlmSettingsService,
    public currencyService: CurrencyService,
    private eRef: ElementRef
  ) {}

  selectCurrency(code: string): void {
    this.currencyService.setCurrency(code);
    this.currencyOpen = false;
  }

  @HostListener('document:click')
  closeDropdown() {
    this.currencyOpen = false;
  }
}
