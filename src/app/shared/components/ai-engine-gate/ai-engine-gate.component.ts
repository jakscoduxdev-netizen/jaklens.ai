import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AiEngineService } from '../../../core/services/ai-engine.service';

@Component({
  selector: 'app-ai-engine-gate',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="flex flex-col items-center justify-center h-full py-16 px-6 text-center animate-fade-in">

      <!-- Icon -->
      <div class="w-20 h-20 rounded-2xl flex items-center justify-center mb-6 shadow-[0_0_40px_rgba(99,102,241,0.2)]"
           [ngClass]="{
             'bg-gradient-to-tr from-indigo-600 to-violet-500': state !== 'error' && state !== 'incompatible',
             'bg-amber-500/20': state === 'incompatible',
             'bg-rose-500/20': state === 'error'
           }">
        <!-- CPU icon -->
        <svg *ngIf="state !== 'error'" class="w-10 h-10 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"
            d="M9 3H7a2 2 0 00-2 2v2M9 3h6M9 3v2m6-2h2a2 2 0 012 2v2m0 0V7m0 0h2M3 9v6m18-6v6M3 15h2m16 0h2M9 21h6m-6 0H7a2 2 0 01-2-2v-2m8 4v-2m0 0h-2m2 0h2M15 3v2m0 14v2m-6-2v2" />
        </svg>
        <!-- Error icon -->
        <svg *ngIf="state === 'error'" class="w-10 h-10 text-rose-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"
            d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
        </svg>
      </div>

      <!-- Checking -->
      <ng-container *ngIf="state === 'checking'">
        <h2 class="text-lg font-bold text-white mb-2">Checking AI Engine…</h2>
        <div class="w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
      </ng-container>

      <!-- Not installed -->
      <ng-container *ngIf="state === 'not-installed'">
        <h2 class="text-lg font-bold text-white mb-2">AI Engine Not Installed</h2>
        <p class="text-sm text-slate-400 max-w-sm leading-relaxed mb-2">
          This feature requires the local AI model (<span class="text-slate-300 font-medium">~900 MB</span>).
          It runs entirely on your device — no internet needed after download.
        </p>
        <p class="text-xs text-slate-600 mb-8">
          Model: Qwen2.5 1.5B · Quantized Q4_K_M · One-time download
        </p>
        <button
          (click)="startDownload()"
          class="px-6 py-3 text-sm font-bold rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white transition-all shadow-[0_0_20px_rgba(99,102,241,0.35)] focus:outline-none flex items-center space-x-2"
        >
          <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.2"
              d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
          </svg>
          <span>Download AI Engine</span>
        </button>
      </ng-container>

      <!-- Downloading -->
      <ng-container *ngIf="state === 'downloading'">
        <h2 class="text-lg font-bold text-white mb-1">Downloading AI Engine…</h2>
        <p class="text-xs text-slate-500 mb-6">Do not close the app. This is a one-time download.</p>

        <!-- Progress bar -->
        <div class="w-full max-w-sm bg-slate-800 rounded-full h-2.5 mb-3 overflow-hidden">
          <div
            class="h-2.5 rounded-full bg-gradient-to-r from-indigo-500 to-violet-500 transition-all duration-300"
            [style.width.%]="pct"
          ></div>
        </div>
        <p class="text-sm font-semibold text-indigo-400">{{ pct }}%</p>
        <p class="text-[10px] text-slate-600 mt-2">Downloading from Hugging Face…</p>
      </ng-container>

      <!-- Incompatible CPU -->
      <ng-container *ngIf="state === 'incompatible'">
        <h2 class="text-lg font-bold text-white mb-2">Device Not Compatible</h2>
        <p class="text-sm text-slate-400 max-w-sm leading-relaxed mb-3">{{ errMsg }}</p>
        <p class="text-xs text-slate-600 max-w-xs leading-relaxed" *ngIf="!errMsg.includes('RAM') && !errMsg.includes('architecture')">
          The local AI engine requires a CPU with <span class="text-slate-400">AVX2</span> support (Intel 4th gen+ / AMD Ryzen+).
          Older or low-power devices may not be supported.
        </p>
      </ng-container>

      <!-- Download error -->
      <ng-container *ngIf="state === 'error'">
        <h2 class="text-lg font-bold text-white mb-2">Download Failed</h2>
        <p class="text-sm text-rose-400 max-w-xs mb-6">{{ errMsg }}</p>
        <button
          (click)="startDownload()"
          class="px-5 py-2.5 text-sm font-bold rounded-xl bg-rose-600 hover:bg-rose-500 text-white transition-all focus:outline-none"
        >
          Retry Download
        </button>
      </ng-container>

    </div>
  `
})
export class AiEngineGateComponent implements OnInit {

  get state() { return this.aiEngine.state(); }
  get pct()   { return this.aiEngine.pct(); }
  get errMsg(){ return this.aiEngine.errMsg(); }

  constructor(
    public aiEngine: AiEngineService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.aiEngine.check().then(() => this.cdr.detectChanges());
  }

  startDownload(): void {
    this.aiEngine.download().then(() => this.cdr.detectChanges());
  }
}
