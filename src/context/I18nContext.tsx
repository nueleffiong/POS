import React, { createContext, useContext, useEffect, useMemo } from 'react';
import { usePaySync } from './PaySyncContext';
import {
  ReceiptDocumentLabels,
  ReceiptLanguage,
  TranslationKey,
  UiLanguage,
  buildReceiptDocumentLabels,
  isRtlLanguage,
  normalizeReceiptLanguage,
  normalizeUiLanguage,
  resolveEffectiveReceiptLanguage,
  translateKey,
} from '../i18n/translations';

const ARABIC_FONT_LINK_ID = 'mbite-arabic-font';
const ARABIC_FONT_HREF =
  'https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&display=swap';

export interface I18nContextValue {
  uiLanguage: UiLanguage;
  receiptLanguage: ReceiptLanguage;
  effectiveReceiptLanguage: Exclude<ReceiptLanguage, 'match_ui'>;
  isRtl: boolean;
  dir: 'ltr' | 'rtl';
  setUiLanguage: (lang: UiLanguage) => void;
  setReceiptLanguage: (lang: ReceiptLanguage) => void;
  t: (key: TranslationKey) => string;
  receiptLabels: ReceiptDocumentLabels;
}

const I18nContext = createContext<I18nContextValue | undefined>(undefined);

function ensureArabicFontLoaded(): void {
  if (typeof document === 'undefined') return;
  if (document.getElementById(ARABIC_FONT_LINK_ID)) return;
  const link = document.createElement('link');
  link.id = ARABIC_FONT_LINK_ID;
  link.rel = 'stylesheet';
  link.href = ARABIC_FONT_HREF;
  document.head.appendChild(link);
}

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    activeBusiness,
    activeGlobalCountry,
    updateBusinessLocale,
  } = usePaySync();

  const uiLanguage: UiLanguage = normalizeUiLanguage(activeBusiness.uiLanguage);
  const receiptLanguage: ReceiptLanguage = normalizeReceiptLanguage(
    activeBusiness.receiptLanguage
  );
  const effectiveReceiptLanguage = resolveEffectiveReceiptLanguage(
    receiptLanguage,
    uiLanguage
  );
  const isRtl = isRtlLanguage(uiLanguage);
  const dir: 'ltr' | 'rtl' = isRtl ? 'rtl' : 'ltr';

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.lang = uiLanguage;
    document.documentElement.dir = dir;

    if (
      uiLanguage === 'ar' ||
      receiptLanguage === 'ar' ||
      receiptLanguage === 'en_ar_bilingual'
    ) {
      ensureArabicFontLoaded();
    }
  }, [uiLanguage, dir, receiptLanguage]);

  const setUiLanguage = (lang: UiLanguage) => {
    updateBusinessLocale({ uiLanguage: normalizeUiLanguage(lang) });
  };

  const setReceiptLanguage = (lang: ReceiptLanguage) => {
    updateBusinessLocale({ receiptLanguage: normalizeReceiptLanguage(lang) });
  };

  const taxLabel = activeBusiness.taxLabel || activeGlobalCountry.taxLabel || 'VAT';

  const receiptLabels = useMemo(
    () =>
      buildReceiptDocumentLabels({
        receiptLanguage,
        uiLanguage,
        customTaxLabel: taxLabel,
      }),
    [receiptLanguage, uiLanguage, taxLabel]
  );

  const value = useMemo<I18nContextValue>(
    () => ({
      uiLanguage,
      receiptLanguage,
      effectiveReceiptLanguage,
      isRtl,
      dir,
      setUiLanguage,
      setReceiptLanguage,
      t: (key: TranslationKey) => translateKey(uiLanguage, key),
      receiptLabels,
    }),
    [uiLanguage, receiptLanguage, effectiveReceiptLanguage, isRtl, dir, receiptLabels]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    // Graceful fallback if rendered outside I18nProvider (e.g., isolated tests)
    const fallbackLabels = buildReceiptDocumentLabels({
      receiptLanguage: 'match_ui',
      uiLanguage: 'en',
      customTaxLabel: 'VAT',
    });
    return {
      uiLanguage: 'en',
      receiptLanguage: 'match_ui',
      effectiveReceiptLanguage: 'en',
      isRtl: false,
      dir: 'ltr',
      setUiLanguage: () => {},
      setReceiptLanguage: () => {},
      t: (key: TranslationKey) => translateKey('en', key),
      receiptLabels: fallbackLabels,
    };
  }
  return ctx;
}
