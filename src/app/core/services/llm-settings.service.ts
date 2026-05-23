import { Injectable, signal } from '@angular/core';

export type LlmMode = 'on-premises';

@Injectable({
  providedIn: 'root'
})
export class LlmSettingsService {
  // Signal-based state for reactive UI updates
  public mode = signal<LlmMode>('on-premises');

  // Embedded Llama.cpp status — true when the Electron bridge is available
  public llamaReady = signal<boolean>(false);

  constructor() {
    // Detect native Electron bridge availability on boot
    const hasNativeBridge = typeof window !== 'undefined' &&
      !!(window as any).electronAPI?.runNativeLlamaExtraction;

    this.llamaReady.set(hasNativeBridge);

    if (hasNativeBridge) {
      console.log('[LlmSettings] Embedded Llama.cpp native bridge detected and ready.');
    } else {
      console.warn('[LlmSettings] Embedded Llama.cpp native bridge NOT found. Extraction will be blocked until the desktop wrapper is running.');
    }
  }
}
