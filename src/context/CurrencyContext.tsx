import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  CURRENCY_CONFIG,
  DEFAULT_CURRENCY,
  SUPPORTED_CURRENCIES,
  type CurrencyCode,
  type CurrencyMeta,
} from '../utils/catalogueLogic';

interface CurrencyContextValue {
  currency: CurrencyCode;
  meta: CurrencyMeta;
  setCurrency: (next: CurrencyCode) => void;
}

const STORAGE_KEY = 'mtp_currency';

const CurrencyContext = createContext<CurrencyContextValue>({
  currency: DEFAULT_CURRENCY,
  meta: CURRENCY_CONFIG[DEFAULT_CURRENCY],
  setCurrency: () => {},
});

export function CurrencyProvider({ children }: { children: ReactNode }) {
  const [currency, setCurrencyState] = useState<CurrencyCode>(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY) as CurrencyCode | null;
      if (saved && SUPPORTED_CURRENCIES.includes(saved)) {
        return saved;
      }
    } catch {
      // default to INR
    }
    return DEFAULT_CURRENCY;
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, currency);
    } catch {
      // ignore storage quota errors
    }
  }, [currency]);

  const setCurrency = (next: CurrencyCode) => {
    if (SUPPORTED_CURRENCIES.includes(next)) {
      setCurrencyState(next);
    }
  };

  return (
    <CurrencyContext.Provider
      value={{
        currency,
        meta: CURRENCY_CONFIG[currency],
        setCurrency,
      }}
    >
      {children}
    </CurrencyContext.Provider>
  );
}

export function useCurrency(): CurrencyContextValue {
  return useContext(CurrencyContext);
}
