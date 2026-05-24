import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app.component';

// Override global alert, confirm, and prompt to resolve focus-loss bugs in Electron on Windows
const api = (window as any).electronAPI;
if (api && typeof api.alertSync === 'function' && typeof api.confirmSync === 'function') {
  window.alert = (message?: any) => {
    api.alertSync(String(message ?? ''));
  };

  window.confirm = (message?: string) => {
    return api.confirmSync(String(message ?? ''));
  };

  const originalPrompt = window.prompt;
  window.prompt = (message?: string, defaultValue?: string) => {
    const response = originalPrompt(message, defaultValue);
    if (typeof api.refocusWindow === 'function') {
      api.refocusWindow();
    }
    return response;
  };
}

bootstrapApplication(App, appConfig)
  .catch((err) => console.error(err));
