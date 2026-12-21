import { Globe } from 'lucide-react';
import { useCurrency } from '../context/CurrencyContext';
import {
  CURRENCY_CONFIG,
  SUPPORTED_CURRENCIES,
  type CurrencyCode,
} from '../utils/catalogueLogic';

interface CurrencySelectorProps {
  compact?: boolean;
  className?: string;
}

export function CurrencySelector({ compact = false, className = '' }: CurrencySelectorProps) {
  const { currency, setCurrency } = useCurrency();

  return (
    <div
      className={`relative inline-flex h-9 items-center rounded-xl border border-black/[0.08] bg-white/90 text-[#1d1d1f] transition-colors hover:border-black/20 dark:border-white/[0.1] dark:bg-white/[0.05] dark:text-[#f5f5f7] dark:hover:border-white/25 ${className}`}
    >
      <Globe className="pointer-events-none ml-2.5 h-3.5 w-3.5 shrink-0 text-[#0071e3] dark:text-[#0a84ff]" />
      <label htmlFor={`currency-select-${compact ? 'compact' : 'full'}`} className="sr-only">
        Select store currency
      </label>
      <select
        id={`currency-select-${compact ? 'compact' : 'full'}`}
        aria-label="Store currency"
        value={currency}
        onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
        className={`h-9 cursor-pointer appearance-none bg-transparent pl-1.5 pr-6 font-mono-tabular text-xs font-semibold text-[#1d1d1f] focus:outline-none dark:text-[#f5f5f7] ${
          compact ? 'max-w-[96px]' : ''
        }`}
      >
        {SUPPORTED_CURRENCIES.map((code) => {
          const item = CURRENCY_CONFIG[code];
          return (
            <option
              key={code}
              value={code}
              className="bg-white text-[#1d1d1f] dark:bg-[#14161c] dark:text-[#f5f5f7]"
            >
              {compact ? `${item.symbol} ${item.code}` : `${item.symbol} ${item.code} · ${item.region}`}
            </option>
          );
        })}
      </select>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute right-2 text-[10px] text-[#6e6e73] dark:text-[#86868b]"
      >
        ▾
      </span>
    </div>
  );
}
