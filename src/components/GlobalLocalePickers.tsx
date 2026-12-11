import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  GLOBAL_COUNTRIES,
  GLOBAL_CURRENCIES_LIST,
  GlobalCountryEntry,
  GlobalCurrencyEntry,
  getCountryByIso2,
  getCurrencyByCode,
  searchCountries,
  searchCurrencies,
} from '../data/globalLocaleRegistry';
import {
  RECEIPT_LANGUAGE_OPTIONS,
  ReceiptLanguage,
  UI_LANGUAGE_OPTIONS,
  UiLanguage,
} from '../i18n/translations';
import { useI18n } from '../context/I18nContext';
import { Check, ChevronDown, Globe, Languages, Search, X } from 'lucide-react';

interface SearchableCountryPickerProps {
  value: string;
  onSelect: (country: GlobalCountryEntry) => void;
  testId?: string;
  placeholder?: string;
}

export const SearchableCountryPicker: React.FC<SearchableCountryPickerProps> = ({
  value,
  onSelect,
  testId = 'country-picker',
  placeholder = 'Search country, ISO code, or dial code (e.g. United, UAE, Kenya, +44)...',
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const selected = useMemo(() => getCountryByIso2(value), [value]);
  const matches = useMemo(() => searchCountries(query), [query]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 10);
    } else {
      setQuery('');
    }
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        data-testid={`${testId}-trigger`}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="w-full px-3.5 py-2.5 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-zinc-900 hover:border-[#09090B]/40 dark:hover:border-zinc-600 flex items-center justify-between gap-3 text-start transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="text-lg leading-none shrink-0" aria-hidden="true">
            {selected.flag}
          </span>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-[#09090B] dark:text-white truncate">
              {selected.name}
            </div>
            <div dir="ltr" className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400 truncate text-start">
              {selected.iso2} · {selected.dialCode} · {selected.region} · Default {selected.defaultCurrency}
            </div>
          </div>
        </div>
        <ChevronDown
          className={`w-4 h-4 text-zinc-400 shrink-0 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          data-testid={`${testId}-dropdown`}
          className="absolute left-0 right-0 mt-1.5 bg-white dark:bg-[#111113] border border-[#E4E4E7] dark:border-[#27272A] rounded-xl shadow-xl z-50 overflow-hidden"
        >
          <div className="p-2.5 border-b border-[#E4E4E7] dark:border-[#27272A] flex items-center gap-2 bg-[#F7F7F5]/60 dark:bg-zinc-900">
            <Search className="w-4 h-4 text-zinc-400 shrink-0" />
            <input
              ref={inputRef}
              type="text"
              data-testid={`${testId}-search`}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={placeholder}
              className="flex-1 bg-transparent text-sm text-[#09090B] dark:text-white placeholder:text-zinc-400 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                aria-label="Clear country search"
                onClick={() => setQuery('')}
                className="p-1 text-zinc-400 hover:text-[#09090B] dark:hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <div className="px-3 py-1.5 border-b border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400 bg-white dark:bg-[#111113]">
            <span>Showing {matches.length} of {GLOBAL_COUNTRIES.length} countries &amp; territories</span>
            <span className="font-mono">ISO 3166</span>
          </div>
          <div className="max-h-72 overflow-y-auto divide-y divide-[#E4E4E7]/60 dark:divide-zinc-800/70">
            {matches.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
                No matching countries for &ldquo;{query}&rdquo;.
              </div>
            ) : (
              matches.map((country) => {
                const isSelected = country.iso2 === selected.iso2;
                return (
                  <button
                    key={country.iso2}
                    type="button"
                    data-testid={`${testId}-option-${country.iso2}`}
                    onClick={() => {
                      onSelect(country);
                      setOpen(false);
                    }}
                    className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-start hover:bg-[#F7F7F5] dark:hover:bg-zinc-900 transition-colors cursor-pointer ${
                      isSelected ? 'bg-[#2563EB]/[0.07]' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="text-base leading-none shrink-0" aria-hidden="true">
                        {country.flag}
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[#09090B] dark:text-white truncate">
                          {country.name}
                        </div>
                        <div dir="ltr" className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400 truncate text-start">
                          {country.iso2} · {country.dialCode} · {country.taxLabel} {country.defaultTaxRate}%
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span dir="ltr" className="font-mono text-xs font-semibold text-zinc-600 dark:text-zinc-300">
                        {country.defaultCurrency}
                      </span>
                      {isSelected && <Check className="w-4 h-4 text-[#2563EB]" />}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};

interface SearchableCurrencyPickerProps {
  value: string;
  onSelect: (currency: GlobalCurrencyEntry) => void;
  testId?: string;
  placeholder?: string;
}

export const SearchableCurrencyPicker: React.FC<SearchableCurrencyPickerProps> = ({
  value,
  onSelect,
  testId = 'currency-picker',
  placeholder = 'Search currency code, name, or symbol (e.g. USD, GBP, KWD, Yen)...',
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const selected = useMemo(() => getCurrencyByCode(value), [value]);
  const matches = useMemo(() => searchCurrencies(query), [query]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 10);
    } else {
      setQuery('');
    }
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        data-testid={`${testId}-trigger`}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="w-full px-3.5 py-2.5 rounded-xl border border-[#E4E4E7] bg-white hover:border-[#09090B]/40 flex items-center justify-between gap-3 text-start transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span dir="ltr" className="w-9 h-8 rounded-lg bg-[#F7F7F5] border border-[#E4E4E7] font-mono text-xs font-bold text-[#09090B] flex items-center justify-center shrink-0">
            {selected.symbol}
          </span>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-[#09090B] truncate">
              <span dir="ltr" className="font-mono">{selected.code}</span> — {selected.name}
            </div>
            <div className="font-mono text-[11px] text-zinc-500 truncate">
              {selected.decimals} decimals · PDF code: <span dir="ltr">{selected.pdfSafeCode}</span>
            </div>
          </div>
        </div>
        <ChevronDown
          className={`w-4 h-4 text-zinc-400 shrink-0 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          data-testid={`${testId}-dropdown`}
          className="absolute left-0 right-0 mt-1.5 bg-white border border-[#E4E4E7] rounded-xl shadow-xl z-50 overflow-hidden"
        >
          <div className="p-2.5 border-b border-[#E4E4E7] flex items-center gap-2 bg-[#F7F7F5]/60">
            <Search className="w-4 h-4 text-zinc-400 shrink-0" />
            <input
              ref={inputRef}
              type="text"
              data-testid={`${testId}-search`}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={placeholder}
              className="flex-1 bg-transparent text-sm text-[#09090B] placeholder:text-zinc-400 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                aria-label="Clear currency search"
                onClick={() => setQuery('')}
                className="p-1 text-zinc-400 hover:text-[#09090B] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <div className="px-3 py-1.5 border-b border-[#E4E4E7] flex items-center justify-between text-[11px] text-zinc-500 bg-white">
            <span>Showing {matches.length} of {GLOBAL_CURRENCIES_LIST.length} currencies</span>
            <span className="font-mono">ISO 4217</span>
          </div>
          <div className="max-h-72 overflow-y-auto divide-y divide-[#E4E4E7]/60">
            {matches.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-zinc-500">
                No matching currencies for &ldquo;{query}&rdquo;.
              </div>
            ) : (
              matches.map((curr) => {
                const isSelected = curr.code === selected.code;
                return (
                  <button
                    key={curr.code}
                    type="button"
                    data-testid={`${testId}-option-${curr.code}`}
                    onClick={() => {
                      onSelect(curr);
                      setOpen(false);
                    }}
                    className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-start hover:bg-[#F7F7F5] transition-colors cursor-pointer ${
                      isSelected ? 'bg-[#2563EB]/[0.05]' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span dir="ltr" className="w-10 text-center font-mono text-xs font-bold text-[#09090B] bg-[#F7F7F5] border border-[#E4E4E7] rounded-md py-1 shrink-0">
                        {curr.code}
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[#09090B] truncate">
                          {curr.name}
                        </div>
                        <div dir="ltr" className="font-mono text-[11px] text-zinc-500 text-start">
                          Symbol: {curr.symbol} · {curr.decimals} dec
                        </div>
                      </div>
                    </div>
                    {isSelected && <Check className="w-4 h-4 text-[#2563EB] shrink-0" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};

interface TopBarLocaleQuickSwitcherProps {
  countryIso2: string;
  currencyCode: string;
  onSelectCountry: (iso2: string) => void;
  onSelectCurrency: (code: string) => void;
  onOpenFullSettings: () => void;
}

export const TopBarLocaleQuickSwitcher: React.FC<TopBarLocaleQuickSwitcherProps> = ({
  countryIso2,
  currencyCode,
  onSelectCountry,
  onSelectCurrency,
  onOpenFullSettings,
}) => {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<'country' | 'currency'>('country');
  const [query, setQuery] = useState('');
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const country = useMemo(() => getCountryByIso2(countryIso2), [countryIso2]);
  const currency = useMemo(() => getCurrencyByCode(currencyCode), [currencyCode]);

  const countryResults = useMemo(() => searchCountries(query).slice(0, 60), [query]);
  const currencyResults = useMemo(() => searchCurrencies(query).slice(0, 60), [query]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, []);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 10);
    } else {
      setQuery('');
    }
  }, [open, mode]);

  return (
    <div ref={wrapRef} className="relative hidden md:block">
      <button
        type="button"
        data-testid="topbar-locale-switcher"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        title={`${country.name} · ${currency.code} (${currency.name})`}
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] font-mono text-[11px] font-semibold text-[#09090B] cursor-pointer whitespace-nowrap"
      >
        <span aria-hidden="true">{country.flag}</span>
        <span dir="ltr">{currency.code}</span>
        <ChevronDown className="w-3 h-3 text-zinc-400" />
      </button>

      {open && (
        <div
          data-testid="topbar-locale-popover"
          className="absolute end-0 mt-1.5 w-80 max-w-[calc(100vw-24px)] bg-white border border-[#E4E4E7] rounded-xl shadow-2xl z-50 overflow-hidden"
        >
          {/* Mode Segmented Toggle */}
          <div className="p-2 border-b border-[#E4E4E7] bg-[#F7F7F5]/70 flex items-center gap-1">
            <button
              type="button"
              data-testid="topbar-switch-tab-country"
              onClick={() => {
                setMode('country');
                setQuery('');
              }}
              className={`flex-1 py-1.5 px-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                mode === 'country'
                  ? 'bg-white text-[#09090B] border border-[#E4E4E7]'
                  : 'text-zinc-500 hover:text-[#09090B]'
              }`}
            >
              Country ({GLOBAL_COUNTRIES.length})
            </button>
            <button
              type="button"
              data-testid="topbar-switch-tab-currency"
              onClick={() => {
                setMode('currency');
                setQuery('');
              }}
              className={`flex-1 py-1.5 px-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                mode === 'currency'
                  ? 'bg-white text-[#09090B] border border-[#E4E4E7]'
                  : 'text-zinc-500 hover:text-[#09090B]'
              }`}
            >
              Currency ({GLOBAL_CURRENCIES_LIST.length})
            </button>
          </div>

          {/* Search Input */}
          <div className="px-3 py-2 border-b border-[#E4E4E7] flex items-center gap-2">
            <Search className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
            <input
              ref={inputRef}
              type="text"
              data-testid="topbar-locale-search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                mode === 'country'
                  ? 'Search country, code, or +dial...'
                  : 'Search currency code or name...'
              }
              className="flex-1 text-xs text-[#09090B] placeholder:text-zinc-400 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setQuery('')}
                className="text-zinc-400 hover:text-[#09090B] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Results List */}
          <div className="max-h-64 overflow-y-auto divide-y divide-[#E4E4E7]/60 text-xs">
            {mode === 'country' ? (
              countryResults.length === 0 ? (
                <div className="p-6 text-center text-zinc-500">No countries match &ldquo;{query}&rdquo;.</div>
              ) : (
                countryResults.map((c) => {
                  const active = c.iso2 === country.iso2;
                  return (
                    <button
                      key={c.iso2}
                      type="button"
                      data-testid={`topbar-country-${c.iso2}`}
                      onClick={() => {
                        onSelectCountry(c.iso2);
                        setOpen(false);
                      }}
                      className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-start hover:bg-[#F7F7F5] cursor-pointer ${
                        active ? 'bg-[#2563EB]/[0.06] font-semibold text-[#2563EB]' : 'text-[#09090B]'
                      }`}
                    >
                      <span className="truncate">
                        {c.flag} {c.name}{' '}
                        <span dir="ltr" className="font-mono text-[10px] text-zinc-400">({c.iso2})</span>
                      </span>
                      <span dir="ltr" className="font-mono text-[10px] text-zinc-500 shrink-0">
                        {c.defaultCurrency}
                      </span>
                    </button>
                  );
                })
              )
            ) : currencyResults.length === 0 ? (
              <div className="p-6 text-center text-zinc-500">No currencies match &ldquo;{query}&rdquo;.</div>
            ) : (
              currencyResults.map((curr) => {
                const active = curr.code === currency.code;
                return (
                  <button
                    key={curr.code}
                    type="button"
                    data-testid={`topbar-currency-${curr.code}`}
                    onClick={() => {
                      onSelectCurrency(curr.code);
                      setOpen(false);
                    }}
                    className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-start hover:bg-[#F7F7F5] cursor-pointer ${
                      active ? 'bg-[#2563EB]/[0.06] font-semibold text-[#2563EB]' : 'text-[#09090B]'
                    }`}
                  >
                    <span className="truncate">
                      <span dir="ltr" className="font-mono font-bold">{curr.code}</span> · {curr.name}
                    </span>
                    <span dir="ltr" className="font-mono text-[10px] text-zinc-500 shrink-0">
                      {curr.symbol} ({curr.decimals}d)
                    </span>
                  </button>
                );
              })
            )}
          </div>

          {/* Footer Settings Link */}
          <div className="p-2 border-t border-[#E4E4E7] bg-[#F7F7F5]/50">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenFullSettings();
              }}
              className="w-full py-1.5 px-2.5 rounded-lg text-[11px] font-semibold text-[#2563EB] hover:bg-white border border-transparent hover:border-[#E4E4E7] flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>Region, Currency &amp; Tax Settings</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

interface TopBarLanguageSwitcherProps {
  onOpenFullSettings?: () => void;
}

export const TopBarLanguageSwitcher: React.FC<TopBarLanguageSwitcherProps> = ({
  onOpenFullSettings,
}) => {
  const { uiLanguage, receiptLanguage, setUiLanguage, setReceiptLanguage, t } = useI18n();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  const activeUiOption =
    UI_LANGUAGE_OPTIONS.find((opt) => opt.code === uiLanguage) || UI_LANGUAGE_OPTIONS[0];
  const activeReceiptOption =
    RECEIPT_LANGUAGE_OPTIONS.find((opt) => opt.code === receiptLanguage) ||
    RECEIPT_LANGUAGE_OPTIONS[0];

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, []);

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        data-testid="topbar-language-switcher"
        aria-label={t('shell.language')}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        title={`${t('shell.uiLanguage')}: ${activeUiOption.nativeName} · ${t('shell.receiptLanguage')}: ${activeReceiptOption.shortLabel}`}
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] font-mono text-[11px] font-semibold text-[#09090B] cursor-pointer whitespace-nowrap"
      >
        <Globe className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
        <span dir="ltr">{activeUiOption.shortCode}</span>
        {receiptLanguage === 'en_ar_bilingual' && (
          <span
            dir="ltr"
            className="hidden sm:inline px-1 py-0.5 rounded bg-[#2563EB]/10 text-[#2563EB] text-[9px] font-bold"
          >
            EN+AR
          </span>
        )}
        <ChevronDown className="w-3 h-3 text-zinc-400" />
      </button>

      {open && (
        <div
          data-testid="topbar-language-popover"
          className="absolute end-0 mt-1.5 w-72 max-w-[calc(100vw-24px)] bg-white border border-[#E4E4E7] rounded-xl shadow-2xl z-50 overflow-hidden text-xs divide-y divide-[#E4E4E7]"
        >
          {/* UI Language Section */}
          <div className="p-2">
            <div className="px-2 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-500 flex items-center justify-between">
              <span>{t('shell.uiLanguage')}</span>
              <Languages className="w-3 h-3 text-zinc-400" />
            </div>
            <div className="mt-1 space-y-0.5">
              {UI_LANGUAGE_OPTIONS.map((opt) => {
                const selected = opt.code === uiLanguage;
                return (
                  <button
                    key={opt.code}
                    type="button"
                    data-testid={`topbar-ui-lang-${opt.code}`}
                    onClick={() => {
                      setUiLanguage(opt.code as UiLanguage);
                      setOpen(false);
                    }}
                    className={`w-full px-2.5 py-1.5 rounded-lg flex items-center justify-between gap-2 text-start transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#09090B] text-white font-semibold'
                        : 'text-[#09090B] hover:bg-[#F7F7F5]'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        dir="ltr"
                        className={`font-mono text-[10px] font-bold px-1.5 py-0.5 rounded ${
                          selected
                            ? 'bg-white/15 text-white'
                            : 'bg-[#F7F7F5] border border-[#E4E4E7] text-zinc-600'
                        }`}
                      >
                        {opt.shortCode}
                      </span>
                      <span className={opt.code === 'ar' ? 'font-arabic truncate' : 'truncate'}>
                        {opt.nativeName}
                      </span>
                    </span>
                    <span className="flex items-center gap-1.5 shrink-0">
                      {opt.dir === 'rtl' && (
                        <span
                          dir="ltr"
                          className={`font-mono text-[9px] font-bold px-1 rounded ${
                            selected ? 'bg-[#10B981]/25 text-[#10B981]' : 'bg-[#2563EB]/10 text-[#2563EB]'
                          }`}
                        >
                          RTL
                        </span>
                      )}
                      {selected && <Check className="w-3.5 h-3.5 text-[#10B981]" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Receipt Language Quick Toggle */}
          <div className="p-2 bg-[#F7F7F5]/60">
            <div className="px-2 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-500">
              {t('shell.receiptLanguage')}
            </div>
            <div className="mt-1 grid grid-cols-2 gap-1">
              {(
                [
                  { code: 'match_ui' as ReceiptLanguage, label: 'Match UI' },
                  { code: 'en_ar_bilingual' as ReceiptLanguage, label: 'EN + AR Bilingual' },
                  { code: 'en' as ReceiptLanguage, label: 'English' },
                  { code: 'ar' as ReceiptLanguage, label: 'العربية' },
                ] as const
              ).map((opt) => {
                const selected = receiptLanguage === opt.code;
                return (
                  <button
                    key={opt.code}
                    type="button"
                    data-testid={`topbar-receipt-lang-${opt.code}`}
                    onClick={() => {
                      setReceiptLanguage(opt.code);
                      setOpen(false);
                    }}
                    className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer truncate ${
                      selected
                        ? 'bg-[#2563EB] text-white border-[#2563EB]'
                        : 'bg-white text-zinc-700 border-[#E4E4E7] hover:border-[#09090B]/40'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {onOpenFullSettings && (
            <div className="p-2 bg-white">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenFullSettings();
                }}
                className="w-full py-1.5 px-2.5 rounded-lg text-[11px] font-semibold text-[#2563EB] hover:bg-[#F7F7F5] flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <Globe className="w-3.5 h-3.5" />
                <span>{t('shell.regionCurrencyTaxSettings')}</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
