import { signal, computed } from '@angular/core';
import { CurrencyService, SUPPORTED_CURRENCIES } from './core/services/currency.service';

/** Test double for CurrencyService (INR, no HTTP). */
export function currencyStub(code = 'INR') {
  const cfg = signal(SUPPORTED_CURRENCIES.find(c => c.code === code) || SUPPORTED_CURRENCIES[0]);
  return {
    provide: CurrencyService,
    useValue: {
      currencyConfig: cfg,
      currencyCode: computed(() => cfg().code),
      currencySymbol: computed(() => cfg().symbol),
      currencyLocale: computed(() => cfg().locale),
      format: (n: number) => new Intl.NumberFormat(cfg().locale, { style: 'currency', currency: cfg().code }).format(n || 0),
      formatShort: (n: number) => `${cfg().symbol}${n}`,
    },
  };
}
