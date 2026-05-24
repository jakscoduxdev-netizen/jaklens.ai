import { Injectable, signal, computed } from '@angular/core';

export interface Currency {
  code: string;
  symbol: string;
  label: string;
}

export const SUPPORTED_CURRENCIES: Currency[] = [
  { code: 'USD', symbol: '$',     label: 'US Dollar' },
  { code: 'EUR', symbol: '€',     label: 'Euro' },
  { code: 'GBP', symbol: '£',     label: 'British Pound' },
  { code: 'SAR', symbol: '﷼',     label: 'Saudi Riyal' },
  { code: 'AED', symbol: 'د.إ',   label: 'UAE Dirham' },
  { code: 'QAR', symbol: 'ر.ق',   label: 'Qatari Riyal' },
  { code: 'KWD', symbol: 'د.ك',   label: 'Kuwaiti Dinar' },
  { code: 'BHD', symbol: '.د.ب',  label: 'Bahraini Dinar' },
  { code: 'OMR', symbol: 'ر.ع.',  label: 'Omani Rial' },
  { code: 'EGP', symbol: 'E£',    label: 'Egyptian Pound' },
  { code: 'TRY', symbol: '₺',     label: 'Turkish Lira' },
  { code: 'JPY', symbol: '¥',     label: 'Japanese Yen' },
  { code: 'CNY', symbol: '¥',     label: 'Chinese Yuan' },
  { code: 'INR', symbol: '₹',     label: 'Indian Rupee' },
  { code: 'CAD', symbol: 'C$',    label: 'Canadian Dollar' },
  { code: 'AUD', symbol: 'A$',    label: 'Australian Dollar' },
];

const STORAGE_KEY = 'jaslensCurrency';

@Injectable({ providedIn: 'root' })
export class CurrencyService {

  private readonly _selected = signal<string>(
    localStorage.getItem(STORAGE_KEY) || 'USD'
  );

  /** Currently selected currency code (e.g. 'USD') */
  readonly selected = this._selected.asReadonly();

  /** Full Currency object for the selected code */
  readonly selectedCurrency = computed(() =>
    SUPPORTED_CURRENCIES.find(c => c.code === this._selected()) ?? SUPPORTED_CURRENCIES[0]
  );

  /** All supported currencies */
  readonly currencies = SUPPORTED_CURRENCIES;

  setCurrency(code: string): void {
    this._selected.set(code);
    localStorage.setItem(STORAGE_KEY, code);
  }
}
