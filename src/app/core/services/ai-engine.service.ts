import { Injectable, signal, computed } from '@angular/core';

export type AiEngineState = 'checking' | 'not-installed' | 'downloading' | 'ready' | 'error' | 'incompatible';

@Injectable({ providedIn: 'root' })
export class AiEngineService {

  private _state   = signal<AiEngineState>('checking');
  private _pct     = signal<number>(0);
  private _errMsg  = signal<string>('');

  readonly state   = computed(() => this._state());
  readonly pct     = computed(() => this._pct());
  readonly errMsg  = computed(() => this._errMsg());
  readonly isReady = computed(() => this._state() === 'ready');

  private get api(): any { return (window as any).electronAPI; }

  /** Call once on first visit to AI/OCR page. */
  async check(): Promise<void> {
    if (this._state() === 'ready' || this._state() === 'downloading') return;
    this._state.set('checking');
    try {
      const status: { ready: boolean; error: string; modelExists: boolean } =
        await this.api.modelReady();

      if (status.ready) {
        this._state.set('ready');
      } else if (status.error && status.error.startsWith('system-spec-fail:')) {
        this._state.set('incompatible');
        this._errMsg.set(status.error.replace('system-spec-fail:', ''));
      } else if (status.error === 'incompatible-cpu') {
        this._state.set('incompatible');
        this._errMsg.set(
          'Your device\'s CPU does not support the AI engine binaries (requires AVX2). ' +
          'The AI assistant and OCR extraction are not available on this device.'
        );
      } else {
        // model missing or other init error — show download gate
        this._state.set('not-installed');
      }
    } catch {
      this._state.set('error');
      this._errMsg.set('Could not check AI engine status.');
    }
  }

  /** Handle error codes thrown by ask-assistant / run-llama-extraction IPC */
  handleIpcError(code: string): void {
    if (code === 'INCOMPATIBLE_CPU') {
      this._state.set('incompatible');
      this._errMsg.set(
        'Your device\'s CPU does not support the AI engine. ' +
        'This feature is not available on this device.'
      );
    } else if (code === 'NOT_DOWNLOADED') {
      this._state.set('not-installed');
    }
  }

  /** Begin download — progress is streamed via IPC. */
  async download(): Promise<void> {
    if (this._state() === 'downloading' || this._state() === 'ready') return;
    this._state.set('downloading');
    this._pct.set(0);

    // Subscribe to progress events from main process
    this.api.onModelDownloadProgress((data: { pct: number }) => {
      this._pct.set(data.pct);
    });

    try {
      await this.api.downloadModel();
      this._pct.set(100);

      // Re-query the main process to get the real engine state.
      // Must set state away from 'downloading' first so check()'s guard doesn't skip.
      this._state.set('checking');
      await this.check();
    } catch (e: any) {
      this._state.set('error');
      this._errMsg.set(e?.message || 'Download failed. Please try again.');
    }
  }
}
