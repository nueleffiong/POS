import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Globe,
  Hammer,
  ImagePlus,
  Layers,
  MapPin,
  Package,
  Phone,
  Pill,
  Plus,
  Receipt,
  Shirt,
  ShoppingCart,
  Smartphone,
  Sparkles,
  Store,
  Sun,
  Trash2,
  Upload,
  Wine,
  X,
} from 'lucide-react';
import { useMbiteCore } from '../context/MbiteCoreContext';
import {
  getCountryByIso2,
  getCurrencyByCode,
} from '../data/globalLocaleRegistry';
import { UI_LANGUAGE_OPTIONS } from '../i18n/translations';
import type { BusinessVerticalType, UiLanguageCode } from '../types/paysync';
import {
  ONBOARDING_BUSINESS_TYPES,
  type OnboardingDraftState,
  type OnboardingQuickProductDraft,
  buildIndustryCsvTemplate,
  buildRegionalPreviewSummary,
  generateIndustrySampleCatalog,
  getOnboardingBusinessTypeConfig,
  parseCsvTextToOnboardingRows,
  parseOnboardingSpreadsheetRows,
  validateOnboardingStep,
} from '../utils/onboardingLogic';
import { formatMoney } from '../utils/formatMoney';
import {
  SearchableCountryPicker,
  SearchableCurrencyPicker,
} from './GlobalLocalePickers';
import { trackEvent } from '../lib/analytics';

type WizardStep = 1 | 2 | 3 | 4;

const STEP_META: Array<{ id: WizardStep; label: string }> = [
  { id: 1, label: 'Region' },
  { id: 2, label: 'Business Type' },
  { id: 3, label: 'Store Details' },
  { id: 4, label: 'Products' },
];

function renderBusinessTypeIcon(type: BusinessVerticalType, active: boolean) {
  const cls = `w-5 h-5 ${active ? 'text-[#2563EB]' : 'text-[#09090B]'}`;
  switch (type) {
    case 'solar_energy':
      return <Sun className={cls} />;
    case 'wholesale_fmcg':
      return <Layers className={cls} />;
    case 'liquor_drinks':
      return <Wine className={cls} />;
    case 'hardware_building':
      return <Hammer className={cls} />;
    case 'supermarket':
      return <ShoppingCart className={cls} />;
    case 'pharmacy':
      return <Pill className={cls} />;
    case 'phones_and_gadgets':
      return <Smartphone className={cls} />;
    case 'boutique':
      return <Shirt className={cls} />;
    default:
      return <Store className={cls} />;
  }
}

function createEmptyQuickRow(index: number, defaultFeatureEnabled: boolean): OnboardingQuickProductDraft {
  return {
    id: `quick-${Date.now()}-${index}`,
    name: '',
    sellingPrice: '',
    costPrice: '',
    openingStock: '10',
    featureEnabled: defaultFeatureEnabled,
    unitsPerBulk: '12',
    expiryDate: '',
  };
}

export const OnboardingWizardScreen: React.FC = () => {
  const {
    businesses,
    onboardingPrefill,
    createBusinessFromOnboarding,
    navigateTo,
    isAuthenticated,
  } = useMbiteCore();

  const defaultCountry = getCountryByIso2(onboardingPrefill?.countryCode || 'US');

  const [step, setStep] = useState<WizardStep>(1);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [taxSectionExpanded, setTaxSectionExpanded] = useState(true);
  const [importError, setImportError] = useState<string | null>(null);
  const [importFileName, setImportFileName] = useState<string | null>(null);
  const [logoError, setLogoError] = useState<string | null>(null);

  useEffect(() => {
    trackEvent('onboarding_step_view', {
      step,
      step_name: STEP_META[step - 1]?.label || `Step ${step}`,
    });
  }, [step]);

  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [draft, setDraft] = useState<OnboardingDraftState>(() => ({
    countryCode: defaultCountry.iso2,
    currencyCode: defaultCountry.defaultCurrency,
    uiLanguage: 'en',
    businessType: 'solar_energy',
    workspaceMode: 'pos_and_b2b',
    businessName: onboardingPrefill?.businessName || '',
    branchName: 'Main Branch',
    branchAddress: onboardingPrefill?.branchAddress || '',
    businessPhone: onboardingPrefill?.businessPhone || '',
    logoDataUrl: undefined,
    taxEnabled: defaultCountry.defaultTaxRate > 0,
    taxLabel: defaultCountry.taxLabel,
    taxRatePercent: defaultCountry.defaultTaxRate,
    taxMode: defaultCountry.defaultTaxMode,
    taxRegistrationNumber: '',
    inventoryStartPath: 'sample_data',
    quickProducts: [createEmptyQuickRow(1, true)],
    importedProducts: [],
  }));

  const selectedCountry = useMemo(
    () => getCountryByIso2(draft.countryCode),
    [draft.countryCode]
  );
  const selectedCurrency = useMemo(
    () => getCurrencyByCode(draft.currencyCode),
    [draft.currencyCode]
  );
  const selectedBusinessConfig = useMemo(
    () => getOnboardingBusinessTypeConfig(draft.businessType),
    [draft.businessType]
  );
  const regionalPreview = useMemo(
    () => buildRegionalPreviewSummary(draft.countryCode, draft.currencyCode),
    [draft.countryCode, draft.currencyCode]
  );

  const sampleCatalogPreview = useMemo(
    () =>
      generateIndustrySampleCatalog({
        businessType: draft.businessType,
        businessId: 'preview',
        branchId: 'preview-branch',
        currencyCode: draft.currencyCode,
        countryIso2: draft.countryCode,
      }),
    [draft.businessType, draft.currencyCode, draft.countryCode]
  );

  const canExitToWorkspace =
    isAuthenticated && businesses.length > 0 && !onboardingPrefill?.isFirstTimeSignup;

  const handleSelectCountry = (iso2: string) => {
    const nextCountry = getCountryByIso2(iso2);
    setDraft((prev) => ({
      ...prev,
      countryCode: nextCountry.iso2,
      currencyCode: nextCountry.defaultCurrency,
      taxEnabled: nextCountry.defaultTaxRate > 0,
      taxLabel: nextCountry.taxLabel,
      taxRatePercent: nextCountry.defaultTaxRate,
      taxMode: nextCountry.defaultTaxMode,
    }));
    setErrors({});
  };

  const handleLogoFile = (file: File | null) => {
    setLogoError(null);
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setLogoError('Please choose a PNG, JPG, SVG, or WebP image file.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setLogoError('Logo image must be smaller than 2 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setDraft((prev) => ({ ...prev, logoDataUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDownloadTemplate = () => {
    const { filename, csvContent } = buildIndustryCsvTemplate(
      draft.businessType,
      draft.currencyCode
    );
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleCatalogFileUpload = async (file: File | null) => {
    setImportError(null);
    if (!file) return;
    const ext = file.name.toLowerCase();
    const defaultCategory = selectedBusinessConfig.categories[0];

    try {
      if (ext.endsWith('.csv') || file.type.includes('csv') || file.type === 'text/plain') {
        const text = await file.text();
        const parsed = parseCsvTextToOnboardingRows(text, defaultCategory);
        if (parsed.length === 0) {
          setImportError('No valid product rows were found in that CSV file.');
          return;
        }
        setImportFileName(file.name);
        setDraft((prev) => ({
          ...prev,
          inventoryStartPath: 'import_csv',
          importedProducts: parsed,
        }));
        setErrors((prev) => ({ ...prev, importedProducts: '' }));
      } else if (ext.endsWith('.xlsx') || ext.endsWith('.xls')) {
        const buffer = await file.arrayBuffer();
        const workbook = XLSX.read(buffer, { type: 'array' });
        const firstSheet = workbook.SheetNames[0];
        if (!firstSheet) {
          setImportError('The Excel workbook does not contain any sheets.');
          return;
        }
        const rows = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[firstSheet], {
          header: 1,
          defval: '',
        });
        const parsed = parseOnboardingSpreadsheetRows(rows, defaultCategory);
        if (parsed.length === 0) {
          setImportError('No valid product rows were found in the first sheet.');
          return;
        }
        setImportFileName(file.name);
        setDraft((prev) => ({
          ...prev,
          inventoryStartPath: 'import_csv',
          importedProducts: parsed,
        }));
        setErrors((prev) => ({ ...prev, importedProducts: '' }));
      } else {
        setImportError('Upload a .xlsx, .xls, or .csv spreadsheet.');
      }
    } catch {
      setImportError('Could not read that file. Please try downloading and filling the template.');
    }
  };

  const handleUpdateQuickRow = (
    id: string,
    patch: Partial<OnboardingQuickProductDraft>
  ) => {
    setDraft((prev) => ({
      ...prev,
      quickProducts: prev.quickProducts.map((row) =>
        row.id === id ? { ...row, ...patch } : row
      ),
    }));
    if (errors.quickProducts) {
      setErrors((prev) => ({ ...prev, quickProducts: '' }));
    }
  };

  const handleAddQuickRow = () => {
    if (draft.quickProducts.length >= 5) return;
    setDraft((prev) => ({
      ...prev,
      quickProducts: [
        ...prev.quickProducts,
        createEmptyQuickRow(
          prev.quickProducts.length + 1,
          selectedBusinessConfig.quickAddFeature.key !== 'none'
        ),
      ],
    }));
  };

  const handleRemoveQuickRow = (id: string) => {
    setDraft((prev) => {
      if (prev.quickProducts.length <= 1) return prev;
      return {
        ...prev,
        quickProducts: prev.quickProducts.filter((row) => row.id !== id),
      };
    });
  };

  const handleContinue = () => {
    const stepErrors = validateOnboardingStep(step, draft);
    if (Object.keys(stepErrors).length > 0) {
      setErrors(stepErrors);
      return;
    }
    setErrors({});
    if (step < 4) {
      setStep((step + 1) as WizardStep);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    trackEvent('onboarding_business_launched', {
      business_type: draft.businessType,
      workspace_mode: draft.workspaceMode || 'pos_and_b2b',
      country: draft.countryCode,
      currency: draft.currencyCode,
    });
    createBusinessFromOnboarding(draft);
  };

  const handleBack = () => {
    setErrors({});
    if (step > 1) {
      setStep((step - 1) as WizardStep);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const formatPreviewMoney = (amount: number) =>
    formatMoney(amount, draft.currencyCode);

  return (
    <div
      data-testid="onboarding-wizard-shell"
      className="min-h-screen bg-[#F7F7F5] text-[#09090B] flex flex-col"
    >
      {/* Minimal Top Bar */}
      <header className="sticky top-0 z-30 bg-[#FFFFFF]/95 backdrop-blur border-b border-[#E4E4E7]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          {/* Minimal M. MbiteOS Brand */}
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="w-8 h-8 rounded-lg bg-[#09090B] text-white flex items-center justify-center font-mono text-sm font-bold tracking-tight">
              M.
            </div>
            <span className="text-[15px] font-bold tracking-tight text-[#09090B]">
              MbiteOS
            </span>
          </div>

          {/* 4-Step Progress Indicator */}
          <nav
            aria-label="Business setup progress"
            className="hidden md:flex items-center gap-2"
          >
            {STEP_META.map((item, idx) => {
              const isCurrent = item.id === step;
              const isComplete = item.id < step;
              return (
                <React.Fragment key={item.id}>
                  <button
                    type="button"
                    disabled={!isComplete}
                    onClick={() => isComplete && setStep(item.id)}
                    className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      isCurrent
                        ? 'text-[#09090B] font-semibold bg-[#F7F7F5] border border-[#E4E4E7]'
                        : isComplete
                        ? 'text-[#10B981] hover:bg-[#10B981]/5 cursor-pointer'
                        : 'text-zinc-400 cursor-default'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-full flex items-center justify-center font-mono text-[11px] font-bold ${
                        isComplete
                          ? 'bg-[#10B981] text-white'
                          : isCurrent
                          ? 'bg-[#09090B] text-white'
                          : 'bg-zinc-200 text-zinc-500'
                      }`}
                    >
                      {isComplete ? <Check className="w-3 h-3" /> : item.id}
                    </span>
                    <span>
                      {item.id}. {item.label}
                    </span>
                  </button>
                  {idx < STEP_META.length - 1 && (
                    <span className="text-zinc-300 text-xs select-none" aria-hidden="true">
                      →
                    </span>
                  )}
                </React.Fragment>
              );
            })}
          </nav>

          {/* Right: Subtle Exit Link (ONLY if user already has an existing business) */}
          <div className="flex items-center justify-end min-w-[120px]">
            {canExitToWorkspace ? (
              <button
                type="button"
                data-testid="onboarding-exit-workspace"
                onClick={() => navigateTo('/app/dashboard', 'owner')}
                className="text-xs font-medium text-zinc-500 hover:text-[#09090B] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Exit / Back to Workspace
              </button>
            ) : (
              <span className="font-mono text-[11px] text-zinc-400 md:hidden">
                Step {step} of 4
              </span>
            )}
          </div>
        </div>

        {/* Mobile Compact Progress Strip */}
        <div className="md:hidden px-4 pb-2.5 flex items-center gap-1.5">
          {STEP_META.map((item) => (
            <div
              key={item.id}
              className={`h-1 flex-1 rounded-full transition-colors ${
                item.id < step
                  ? 'bg-[#10B981]'
                  : item.id === step
                  ? 'bg-[#09090B]'
                  : 'bg-[#E4E4E7]'
              }`}
            />
          ))}
        </div>
      </header>

      {/* Main Centered Wizard Card */}
      <main className="flex-1 flex flex-col items-center justify-start px-4 py-5 sm:py-6">
        <div className="w-full max-w-2xl bg-[#FFFFFF] border border-[#E4E4E7] rounded-2xl shadow-sm overflow-visible">
          {/* Card Body */}
          <div className="p-5 sm:p-6">
            {/* STEP 1: COUNTRY, CURRENCY & LANGUAGE */}
            {step === 1 && (
              <div data-testid="onboarding-step-1" className="space-y-5">
                <div>
                  <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#2563EB]">
                    Step 1 of 4 · Global Region
                  </p>
                  <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-[#09090B]">
                    Where is your business located?
                  </h1>
                  <p className="mt-1 text-sm text-zinc-500">
                    Choose your country, primary currency, and display language. MbiteOS configures your tax format, receipt size, and local payments automatically.
                  </p>
                </div>

                {/* Searchable Country Picker */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[#09090B]">
                    Country / Region <span className="text-[#E11D48]">*</span>
                  </label>
                  <SearchableCountryPicker
                    value={draft.countryCode}
                    onSelect={(c) => handleSelectCountry(c.iso2)}
                    testId="onboarding-country-picker"
                  />
                  {errors.countryCode && (
                    <p className="text-xs font-medium text-[#E11D48]">{errors.countryCode}</p>
                  )}
                </div>

                {/* Auto-Filled Editable Currency Picker */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-semibold text-[#09090B]">
                      Primary Currency <span className="text-[#E11D48]">*</span>
                    </label>
                    <span className="text-[11px] text-zinc-500">
                      Auto-filled from country · editable anytime
                    </span>
                  </div>
                  <SearchableCurrencyPicker
                    value={draft.currencyCode}
                    onSelect={(curr) =>
                      setDraft((prev) => ({ ...prev, currencyCode: curr.code }))
                    }
                    testId="onboarding-currency-picker"
                  />
                  {errors.currencyCode && (
                    <p className="text-xs font-medium text-[#E11D48]">{errors.currencyCode}</p>
                  )}
                </div>

                {/* Language Selector */}
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-[#09090B]">
                    Display Language
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    {UI_LANGUAGE_OPTIONS.map((lang) => {
                      const active = draft.uiLanguage === lang.code;
                      return (
                        <button
                          key={lang.code}
                          type="button"
                          data-testid={`onboarding-lang-${lang.code}`}
                          onClick={() =>
                            setDraft((prev) => ({
                              ...prev,
                              uiLanguage: lang.code as UiLanguageCode,
                            }))
                          }
                          className={`px-3 py-2.5 rounded-xl border text-center transition-all cursor-pointer ${
                            active
                              ? 'border-[#2563EB] bg-[#2563EB]/[0.06] text-[#09090B] font-semibold ring-1 ring-[#2563EB]/20'
                              : 'border-[#E4E4E7] bg-white text-zinc-700 hover:border-[#09090B]/30'
                          }`}
                        >
                          <div className="text-xs font-semibold truncate">
                            {lang.code === 'ar' ? 'العربية (RTL)' : lang.nativeName}
                          </div>
                          <div className="font-mono text-[10px] text-zinc-400 mt-0.5">
                            {lang.shortCode}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Live Regional Preview Strip */}
                <div
                  data-testid="onboarding-regional-preview"
                  className="rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] px-4 py-3 flex items-start gap-3"
                >
                  <Globe className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-zinc-500">
                      Automatic regional defaults for {selectedCountry.name}
                    </div>
                    <p className="mt-0.5 text-xs font-medium text-[#09090B] leading-relaxed">
                      {regionalPreview.formattedLine}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* STEP 2: BUSINESS TYPE */}
            {step === 2 && (
              <div data-testid="onboarding-step-2" className="space-y-4">
                <div>
                  <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#2563EB]">
                    Step 2 of 4 · Business Type
                  </p>
                  <h1 className="mt-1 text-xl sm:text-2xl font-bold tracking-tight text-[#09090B]">
                    What kind of business do you run?
                  </h1>
                  <p className="mt-0.5 text-sm text-zinc-500">
                    Pick your primary trade. MbiteOS turns on only the tools your shop needs and keeps everything else out of the way.
                  </p>
                </div>

                {/* Workspace Mode 3-Card Selector ("How do you mostly sell?") Directly Above Business Type Cards */}
                <div
                  data-testid="onboarding-workspace-mode-selector"
                  className="rounded-xl border border-[#E4E4E7] bg-[#F7F7F5]/65 p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#09090B]">
                      How do you mostly sell?
                    </span>
                    <span className="text-[11px] text-zinc-500">
                      You can switch modes anytime in 1 click
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                    {(
                      [
                        {
                          id: 'pos_and_b2b' as const,
                          title: 'Full TradeOS (POS + B2B Invoices)',
                          badge: 'Recommended',
                          description:
                            'Counter register, inventory, quotes, waybills, invoices & books',
                        },
                        {
                          id: 'b2b_invoicing_only' as const,
                          title: 'B2B Invoicing & Trade Only',
                          badge: null,
                          description:
                            'Quotes, milestone invoices, waybills, WHT, statements & bookkeeping — no cash register',
                        },
                        {
                          id: 'retail_pos_only' as const,
                          title: 'Counter POS & Retail Only',
                          badge: null,
                          description:
                            'Fast barcode register, shifts, stock & books',
                        },
                      ]
                    ).map((modeOpt) => {
                      const activeMode =
                        (draft.workspaceMode || 'pos_and_b2b') === modeOpt.id;
                      return (
                        <button
                          key={modeOpt.id}
                          type="button"
                          data-testid={`onboarding-mode-${modeOpt.id}`}
                          onClick={() =>
                            setDraft((prev) => ({
                              ...prev,
                              workspaceMode: modeOpt.id,
                            }))
                          }
                          className={`relative p-3 rounded-xl border text-start transition-all cursor-pointer flex flex-col justify-between gap-1.5 ${
                            activeMode
                              ? 'border-[#2563EB] bg-white ring-1 ring-[#2563EB]/25'
                              : 'border-[#E4E4E7] bg-white hover:border-[#09090B]/35'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="text-[12.5px] font-bold text-[#09090B] leading-snug">
                              {modeOpt.title}
                            </div>
                            {activeMode ? (
                              <span className="w-4 h-4 rounded-full bg-[#2563EB] text-white flex items-center justify-center shrink-0 mt-0.5">
                                <Check className="w-2.5 h-2.5" />
                              </span>
                            ) : modeOpt.badge ? (
                              <span className="px-1.5 py-0.5 rounded bg-[#10B981]/10 text-[#10B981] border border-[#10B981]/25 font-mono text-[10px] font-semibold shrink-0">
                                {modeOpt.badge}
                              </span>
                            ) : null}
                          </div>
                          <p className="text-[11px] text-zinc-500 leading-relaxed">
                            {modeOpt.description}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Clean 3x3 Clickable Icon Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                  {ONBOARDING_BUSINESS_TYPES.map((biz) => {
                    const active = draft.businessType === biz.id;
                    return (
                      <button
                        key={biz.id}
                        type="button"
                        data-testid={`onboarding-type-${biz.id}`}
                        onClick={() => {
                          setDraft((prev) => ({
                            ...prev,
                            businessType: biz.id,
                          }));
                          setErrors({});
                        }}
                        className={`relative p-3.5 rounded-xl border text-start transition-all cursor-pointer flex flex-col justify-between gap-2.5 ${
                          active
                            ? 'border-[#2563EB] bg-[#2563EB]/[0.04] ring-1 ring-[#2563EB]/25'
                            : 'border-[#E4E4E7] bg-white hover:border-[#09090B]/35 hover:bg-[#F7F7F5]/60'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div
                            className={`w-9 h-9 rounded-lg flex items-center justify-center border ${
                              active
                                ? 'bg-white border-[#2563EB]/30'
                                : 'bg-[#F7F7F5] border-[#E4E4E7]'
                            }`}
                          >
                            {renderBusinessTypeIcon(biz.id, active)}
                          </div>
                          {active && (
                            <span className="w-5 h-5 rounded-full bg-[#2563EB] text-white flex items-center justify-center shrink-0">
                              <Check className="w-3 h-3" />
                            </span>
                          )}
                        </div>
                        <div>
                          <div className="text-[13px] font-semibold text-[#09090B] leading-snug">
                            {biz.label}
                          </div>
                          <p className="mt-0.5 text-[11px] text-zinc-500 leading-relaxed line-clamp-2">
                            {biz.shortTagline}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Single Calm Mint Summary Line (Only 3 Features for Selected Business Type) */}
                <div
                  data-testid="onboarding-enabled-automatically"
                  className="rounded-xl bg-[#10B981]/[0.07] border border-[#10B981]/25 px-4 py-3.5"
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#09090B]">
                    <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
                    <span>
                      Enabled automatically for {selectedBusinessConfig.label}:
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 ps-6 text-xs text-zinc-700">
                    {selectedBusinessConfig.enabledAutomatically.map((feature, idx) => (
                      <span key={idx} className="inline-flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] shrink-0" />
                        <span>{feature}</span>
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* STEP 3: BUSINESS IDENTITY, FIRST BRANCH & TAX MODE */}
            {step === 3 && (
              <div data-testid="onboarding-step-3" className="space-y-4">
                <div>
                  <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#2563EB]">
                    Step 3 of 4 · Store Details
                  </p>
                  <h1 className="mt-1 text-xl sm:text-2xl font-bold tracking-tight text-[#09090B]">
                    Tell us about your business &amp; first branch
                  </h1>
                  <p className="mt-0.5 text-sm text-zinc-500">
                    These details appear on your customer receipts, invoices, and storefront. You can add more branches or bank details later.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {/* Business Name */}
                  <div className="sm:col-span-2 space-y-1.5">
                    <label
                      htmlFor="ob-business-name"
                      className="block text-xs font-semibold text-[#09090B]"
                    >
                      Business Name <span className="text-[#E11D48]">*</span>
                    </label>
                    <div className="relative">
                      <Building2 className="w-4 h-4 text-zinc-400 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="ob-business-name"
                        data-testid="onboarding-business-name"
                        type="text"
                        value={draft.businessName}
                        onChange={(e) => {
                          setDraft((prev) => ({ ...prev, businessName: e.target.value }));
                          if (errors.businessName) {
                            setErrors((prev) => ({ ...prev, businessName: '' }));
                          }
                        }}
                        placeholder="e.g. SunGrid Energy UK Ltd"
                        className={`w-full ps-10 pe-3.5 py-2.5 rounded-xl border text-sm text-[#09090B] placeholder:text-zinc-400 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 ${
                          errors.businessName ? 'border-[#E11D48]' : 'border-[#E4E4E7]'
                        }`}
                      />
                    </div>
                    {errors.businessName && (
                      <p className="text-xs font-medium text-[#E11D48]">{errors.businessName}</p>
                    )}
                  </div>

                  {/* Main Branch Name */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="ob-branch-name"
                      className="block text-xs font-semibold text-[#09090B]"
                    >
                      Main Branch / Shop Name <span className="text-[#E11D48]">*</span>
                    </label>
                    <input
                      id="ob-branch-name"
                      data-testid="onboarding-branch-name"
                      type="text"
                      value={draft.branchName}
                      onChange={(e) => {
                        setDraft((prev) => ({ ...prev, branchName: e.target.value }));
                        if (errors.branchName) {
                          setErrors((prev) => ({ ...prev, branchName: '' }));
                        }
                      }}
                      placeholder="Main Branch"
                      className={`w-full px-3.5 py-2.5 rounded-xl border text-sm text-[#09090B] placeholder:text-zinc-400 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 ${
                        errors.branchName ? 'border-[#E11D48]' : 'border-[#E4E4E7]'
                      }`}
                    />
                    {errors.branchName && (
                      <p className="text-xs font-medium text-[#E11D48]">{errors.branchName}</p>
                    )}
                  </div>

                  {/* Business Phone with Step 1 Dial Code Prefix */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="ob-business-phone"
                      className="block text-xs font-semibold text-[#09090B]"
                    >
                      Business Phone <span className="text-[#E11D48]">*</span>
                    </label>
                    <div
                      className={`flex items-center rounded-xl border overflow-hidden focus-within:border-[#2563EB] focus-within:ring-2 focus-within:ring-[#2563EB]/15 ${
                        errors.businessPhone ? 'border-[#E11D48]' : 'border-[#E4E4E7]'
                      }`}
                    >
                      <span
                        dir="ltr"
                        data-testid="onboarding-phone-dial-code"
                        className="px-3 py-2.5 bg-[#F7F7F5] border-e border-[#E4E4E7] font-mono text-xs font-semibold text-zinc-700 shrink-0"
                      >
                        {selectedCountry.dialCode}
                      </span>
                      <div className="relative flex-1">
                        <input
                          id="ob-business-phone"
                          data-testid="onboarding-business-phone"
                          type="tel"
                          dir="ltr"
                          value={draft.businessPhone}
                          onChange={(e) => {
                            setDraft((prev) => ({ ...prev, businessPhone: e.target.value }));
                            if (errors.businessPhone) {
                              setErrors((prev) => ({ ...prev, businessPhone: '' }));
                            }
                          }}
                          placeholder="7700 900123"
                          className="w-full px-3 py-2.5 text-sm text-[#09090B] placeholder:text-zinc-400 focus:outline-none"
                        />
                      </div>
                    </div>
                    {errors.businessPhone && (
                      <p className="text-xs font-medium text-[#E11D48]">{errors.businessPhone}</p>
                    )}
                  </div>

                  {/* Branch Street Address & City */}
                  <div className="sm:col-span-2 space-y-1.5">
                    <label
                      htmlFor="ob-branch-address"
                      className="block text-xs font-semibold text-[#09090B]"
                    >
                      Branch Street Address &amp; City <span className="text-[#E11D48]">*</span>
                    </label>
                    <div className="relative">
                      <MapPin className="w-4 h-4 text-zinc-400 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="ob-branch-address"
                        data-testid="onboarding-branch-address"
                        type="text"
                        value={draft.branchAddress}
                        onChange={(e) => {
                          setDraft((prev) => ({ ...prev, branchAddress: e.target.value }));
                          if (errors.branchAddress) {
                            setErrors((prev) => ({ ...prev, branchAddress: '' }));
                          }
                        }}
                        placeholder="e.g. 42 Deansgate, Manchester"
                        className={`w-full ps-10 pe-3.5 py-2.5 rounded-xl border text-sm text-[#09090B] placeholder:text-zinc-400 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 ${
                          errors.branchAddress ? 'border-[#E11D48]' : 'border-[#E4E4E7]'
                        }`}
                      />
                    </div>
                    {errors.branchAddress && (
                      <p className="text-xs font-medium text-[#E11D48]">{errors.branchAddress}</p>
                    )}
                  </div>
                </div>

                {/* Store Logo (Optional Drag-and-Drop Image Uploader) */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-[#09090B]">
                      Store Logo <span className="font-normal text-zinc-400">(optional)</span>
                    </label>
                    <span className="text-[11px] text-zinc-500">
                      Used on PDF receipts &amp; Storefront
                    </span>
                  </div>
                  <div
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      handleLogoFile(e.dataTransfer.files?.[0] || null);
                    }}
                    className="rounded-xl border border-dashed border-[#E4E4E7] bg-[#F7F7F5]/60 px-4 py-3 flex items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {draft.logoDataUrl ? (
                        <img
                          src={draft.logoDataUrl}
                          alt="Store logo preview"
                          className="w-11 h-11 rounded-lg object-contain bg-white border border-[#E4E4E7] p-1 shrink-0"
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-lg bg-white border border-[#E4E4E7] flex items-center justify-center shrink-0">
                          <ImagePlus className="w-5 h-5 text-zinc-400" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-[#09090B] truncate">
                          {draft.logoDataUrl ? 'Logo ready for receipts' : 'Drag & drop logo or browse image'}
                        </div>
                        <div className="text-[11px] text-zinc-500">
                          PNG, JPG, or WebP up to 2 MB
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <input
                        ref={logoInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleLogoFile(e.target.files?.[0] || null)}
                      />
                      <button
                        type="button"
                        onClick={() => logoInputRef.current?.click()}
                        className="px-3 py-1.5 rounded-lg border border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] text-xs font-semibold text-[#09090B] cursor-pointer whitespace-nowrap shrink-0"
                      >
                        {draft.logoDataUrl ? 'Change' : 'Upload Logo'}
                      </button>
                      {draft.logoDataUrl && (
                        <button
                          type="button"
                          aria-label="Remove logo"
                          onClick={() =>
                            setDraft((prev) => ({ ...prev, logoDataUrl: undefined }))
                          }
                          className="p-1.5 rounded-lg text-zinc-400 hover:text-[#E11D48] hover:bg-white cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                  {logoError && (
                    <p className="text-xs font-medium text-[#E11D48]">{logoError}</p>
                  )}
                </div>

                {/* Collapsible Simple Tax Card */}
                <div className="rounded-xl border border-[#E4E4E7] bg-white overflow-hidden">
                  <div className="px-4 py-3.5 bg-[#F7F7F5]/70 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setTaxSectionExpanded((v) => !v)}
                      className="flex items-center gap-2.5 text-start cursor-pointer min-w-0"
                    >
                      <Receipt className="w-4 h-4 text-[#09090B] shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#09090B]">
                          Sales Tax Settings
                        </div>
                        <div className="text-[11px] text-zinc-500 truncate">
                          {draft.taxEnabled
                            ? `${draft.taxLabel} (${draft.taxRatePercent}%) · ${
                                draft.taxMode === 'inclusive'
                                  ? 'Prices include tax'
                                  : 'Added at checkout'
                              }`
                            : 'Tax disabled on sales'}
                        </div>
                      </div>
                    </button>

                    {/* Toggle Charge Tax on Sales */}
                    <label className="inline-flex items-center gap-2 cursor-pointer shrink-0">
                      <span className="text-xs font-medium text-zinc-700">
                        Charge Tax on Sales
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={draft.taxEnabled}
                        data-testid="onboarding-tax-toggle"
                        onClick={() =>
                          setDraft((prev) => ({ ...prev, taxEnabled: !prev.taxEnabled }))
                        }
                        className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer ${
                          draft.taxEnabled ? 'bg-[#09090B]' : 'bg-zinc-300'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                            draft.taxEnabled ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </label>
                  </div>

                  {draft.taxEnabled && taxSectionExpanded && (
                    <div className="p-4 border-t border-[#E4E4E7] space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="space-y-1">
                          <label
                            htmlFor="ob-tax-name"
                            className="block text-[11px] font-semibold text-zinc-600"
                          >
                            Tax Name
                          </label>
                          <input
                            id="ob-tax-name"
                            data-testid="onboarding-tax-label"
                            type="text"
                            value={draft.taxLabel}
                            onChange={(e) =>
                              setDraft((prev) => ({ ...prev, taxLabel: e.target.value }))
                            }
                            placeholder="VAT"
                            className="w-full px-3 py-2 rounded-lg border border-[#E4E4E7] text-xs font-medium text-[#09090B] focus:outline-none focus:border-[#2563EB]"
                          />
                        </div>

                        <div className="space-y-1">
                          <label
                            htmlFor="ob-tax-rate"
                            className="block text-[11px] font-semibold text-zinc-600"
                          >
                            Rate (%)
                          </label>
                          <input
                            id="ob-tax-rate"
                            data-testid="onboarding-tax-rate"
                            type="number"
                            min={0}
                            max={50}
                            step="0.1"
                            dir="ltr"
                            value={draft.taxRatePercent}
                            onChange={(e) =>
                              setDraft((prev) => ({
                                ...prev,
                                taxRatePercent: Number(e.target.value),
                              }))
                            }
                            className="w-full px-3 py-2 rounded-lg border border-[#E4E4E7] font-mono text-xs font-medium text-[#09090B] focus:outline-none focus:border-[#2563EB]"
                          />
                        </div>

                        <div className="space-y-1">
                          <label
                            htmlFor="ob-tax-id"
                            data-testid="onboarding-tax-id-label"
                            className="block text-[11px] font-semibold text-zinc-600"
                          >
                            {selectedCountry.taxIdLabel}{' '}
                            <span className="font-normal text-zinc-400">(optional)</span>
                          </label>
                          <input
                            id="ob-tax-id"
                            data-testid="onboarding-tax-id-input"
                            type="text"
                            value={draft.taxRegistrationNumber}
                            onChange={(e) =>
                              setDraft((prev) => ({
                                ...prev,
                                taxRegistrationNumber: e.target.value,
                              }))
                            }
                            placeholder={`Enter ${selectedCountry.taxIdLabel}`}
                            className="w-full px-3 py-2 rounded-lg border border-[#E4E4E7] font-mono text-xs text-[#09090B] placeholder:text-zinc-400 focus:outline-none focus:border-[#2563EB]"
                          />
                        </div>
                      </div>

                      {/* Tax Pricing Mode Radio */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <label
                          className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                            draft.taxMode === 'inclusive'
                              ? 'border-[#2563EB] bg-[#2563EB]/[0.05] text-[#09090B] font-semibold'
                              : 'border-[#E4E4E7] bg-white text-zinc-600 hover:bg-[#F7F7F5]'
                          }`}
                        >
                          <input
                            type="radio"
                            name="onboarding-tax-mode"
                            checked={draft.taxMode === 'inclusive'}
                            onChange={() =>
                              setDraft((prev) => ({ ...prev, taxMode: 'inclusive' }))
                            }
                            className="accent-[#2563EB]"
                          />
                          <span>Prices already include tax</span>
                        </label>
                        <label
                          className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                            draft.taxMode === 'exclusive'
                              ? 'border-[#2563EB] bg-[#2563EB]/[0.05] text-[#09090B] font-semibold'
                              : 'border-[#E4E4E7] bg-white text-zinc-600 hover:bg-[#F7F7F5]'
                          }`}
                        >
                          <input
                            type="radio"
                            name="onboarding-tax-mode"
                            checked={draft.taxMode === 'exclusive'}
                            onChange={() =>
                              setDraft((prev) => ({ ...prev, taxMode: 'exclusive' }))
                            }
                            className="accent-[#2563EB]"
                          />
                          <span>Add tax at checkout</span>
                        </label>
                      </div>
                      {(errors.taxLabel || errors.taxRatePercent) && (
                        <p className="text-xs font-medium text-[#E11D48]">
                          {errors.taxLabel || errors.taxRatePercent}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* STEP 4: FAST INVENTORY START */}
            {step === 4 && (
              <div data-testid="onboarding-step-4" className="space-y-6">
                <div>
                  <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#2563EB]">
                    Step 4 of 4 · Products
                  </p>
                  <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-[#09090B]">
                    How would you like to load your products?
                  </h1>
                  <p className="mt-1 text-sm text-zinc-500">
                    Start with your own items right now, import a spreadsheet, or explore with clean sample products built for{' '}
                    <span className="font-semibold text-[#09090B]">
                      {selectedBusinessConfig.label}
                    </span>
                    .
                  </p>
                </div>

                {/* 3 Path Selector Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <button
                    type="button"
                    data-testid="onboarding-path-quick-add"
                    onClick={() => {
                      setDraft((prev) => ({ ...prev, inventoryStartPath: 'quick_add' }));
                      setErrors({});
                    }}
                    className={`p-3.5 rounded-xl border text-start transition-all cursor-pointer ${
                      draft.inventoryStartPath === 'quick_add'
                        ? 'border-[#2563EB] bg-[#2563EB]/[0.05] ring-1 ring-[#2563EB]/25'
                        : 'border-[#E4E4E7] bg-white hover:border-[#09090B]/35'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <Package className="w-4 h-4 text-[#09090B]" />
                      {draft.inventoryStartPath === 'quick_add' && (
                        <CheckCircle2 className="w-4 h-4 text-[#2563EB]" />
                      )}
                    </div>
                    <div className="mt-2.5 text-xs font-semibold text-[#09090B]">
                      Quick-Add Products Now
                    </div>
                    <p className="mt-0.5 text-[11px] text-zinc-500 leading-snug">
                      Add 1–5 starter items directly here in seconds.
                    </p>
                  </button>

                  <button
                    type="button"
                    data-testid="onboarding-path-import-csv"
                    onClick={() => {
                      setDraft((prev) => ({ ...prev, inventoryStartPath: 'import_csv' }));
                      setErrors({});
                    }}
                    className={`p-3.5 rounded-xl border text-start transition-all cursor-pointer ${
                      draft.inventoryStartPath === 'import_csv'
                        ? 'border-[#2563EB] bg-[#2563EB]/[0.05] ring-1 ring-[#2563EB]/25'
                        : 'border-[#E4E4E7] bg-white hover:border-[#09090B]/35'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <FileSpreadsheet className="w-4 h-4 text-[#09090B]" />
                      {draft.inventoryStartPath === 'import_csv' && (
                        <CheckCircle2 className="w-4 h-4 text-[#2563EB]" />
                      )}
                    </div>
                    <div className="mt-2.5 text-xs font-semibold text-[#09090B]">
                      Import Excel / CSV
                    </div>
                    <p className="mt-0.5 text-[11px] text-zinc-500 leading-snug">
                      Download a template or upload your existing sheet.
                    </p>
                  </button>

                  <button
                    type="button"
                    data-testid="onboarding-path-sample-data"
                    onClick={() => {
                      setDraft((prev) => ({ ...prev, inventoryStartPath: 'sample_data' }));
                      setErrors({});
                    }}
                    className={`p-3.5 rounded-xl border text-start transition-all cursor-pointer ${
                      draft.inventoryStartPath === 'sample_data'
                        ? 'border-[#2563EB] bg-[#2563EB]/[0.05] ring-1 ring-[#2563EB]/25'
                        : 'border-[#E4E4E7] bg-white hover:border-[#09090B]/35'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <Sparkles className="w-4 h-4 text-[#10B981]" />
                      {draft.inventoryStartPath === 'sample_data' && (
                        <CheckCircle2 className="w-4 h-4 text-[#2563EB]" />
                      )}
                    </div>
                    <div className="mt-2.5 text-xs font-semibold text-[#09090B]">
                      Explore with Sample Data
                    </div>
                    <p className="mt-0.5 text-[11px] text-zinc-500 leading-snug">
                      Load {sampleCatalogPreview.products.length} clean items in{' '}
                      {selectedCurrency.code}. Clear in 1 click anytime.
                    </p>
                  </button>
                </div>

                {/* PATH 1: QUICK-ADD MINI-FORM */}
                {draft.inventoryStartPath === 'quick_add' && (
                  <div className="rounded-xl border border-[#E4E4E7] bg-[#F7F7F5]/60 p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#09090B]">
                        Add 1–5 products ({draft.quickProducts.length}/5)
                      </span>
                      {draft.quickProducts.length < 5 && (
                        <button
                          type="button"
                          data-testid="onboarding-add-quick-row"
                          onClick={handleAddQuickRow}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Another Product</span>
                        </button>
                      )}
                    </div>

                    <div className="space-y-3">
                      {draft.quickProducts.map((row, idx) => (
                        <div
                          key={row.id}
                          className="rounded-xl border border-[#E4E4E7] bg-white p-3.5 space-y-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[11px] font-semibold text-zinc-500">
                              Product #{idx + 1}
                            </span>
                            {draft.quickProducts.length > 1 && (
                              <button
                                type="button"
                                aria-label={`Remove product ${idx + 1}`}
                                onClick={() => handleRemoveQuickRow(row.id)}
                                className="p-1 text-zinc-400 hover:text-[#E11D48] cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                            <div className="sm:col-span-5">
                              <label className="block text-[11px] font-medium text-zinc-600 mb-1">
                                Product Name *
                              </label>
                              <input
                                type="text"
                                data-testid={`quick-product-name-${idx}`}
                                value={row.name}
                                onChange={(e) =>
                                  handleUpdateQuickRow(row.id, { name: e.target.value })
                                }
                                placeholder={
                                  sampleCatalogPreview.products[idx]?.name ||
                                  'Enter product name'
                                }
                                className="w-full px-3 py-2 rounded-lg border border-[#E4E4E7] text-xs text-[#09090B] placeholder:text-zinc-400 focus:outline-none focus:border-[#2563EB]"
                              />
                            </div>

                            <div className="sm:col-span-3">
                              <label className="block text-[11px] font-medium text-zinc-600 mb-1">
                                Selling ({selectedCurrency.symbol}) *
                              </label>
                              <input
                                type="number"
                                min="0"
                                step="any"
                                dir="ltr"
                                data-testid={`quick-product-sell-${idx}`}
                                value={row.sellingPrice}
                                onChange={(e) =>
                                  handleUpdateQuickRow(row.id, {
                                    sellingPrice: e.target.value,
                                  })
                                }
                                placeholder="0.00"
                                className="w-full px-3 py-2 rounded-lg border border-[#E4E4E7] font-mono text-xs text-[#09090B] focus:outline-none focus:border-[#2563EB]"
                              />
                            </div>

                            <div className="sm:col-span-2">
                              <label className="block text-[11px] font-medium text-zinc-600 mb-1">
                                Cost ({selectedCurrency.symbol})
                              </label>
                              <input
                                type="number"
                                min="0"
                                step="any"
                                dir="ltr"
                                value={row.costPrice}
                                onChange={(e) =>
                                  handleUpdateQuickRow(row.id, { costPrice: e.target.value })
                                }
                                placeholder="Auto"
                                className="w-full px-2.5 py-2 rounded-lg border border-[#E4E4E7] font-mono text-xs text-[#09090B] focus:outline-none focus:border-[#2563EB]"
                              />
                            </div>

                            <div className="sm:col-span-2">
                              <label className="block text-[11px] font-medium text-zinc-600 mb-1">
                                Stock
                              </label>
                              <input
                                type="number"
                                min="0"
                                step="any"
                                dir="ltr"
                                value={row.openingStock}
                                onChange={(e) =>
                                  handleUpdateQuickRow(row.id, {
                                    openingStock: e.target.value,
                                  })
                                }
                                className="w-full px-2.5 py-2 rounded-lg border border-[#E4E4E7] font-mono text-xs text-[#09090B] focus:outline-none focus:border-[#2563EB]"
                              />
                            </div>
                          </div>

                          {/* Relevant Step-2 Business Type Quick Toggle */}
                          {selectedBusinessConfig.quickAddFeature.key !== 'none' && (
                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#E4E4E7]/70">
                              <label className="inline-flex items-center gap-2 text-xs text-zinc-700 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={row.featureEnabled}
                                  onChange={(e) =>
                                    handleUpdateQuickRow(row.id, {
                                      featureEnabled: e.target.checked,
                                    })
                                  }
                                  className="rounded accent-[#2563EB]"
                                />
                                <span className="font-medium text-[#09090B]">
                                  {selectedBusinessConfig.quickAddFeature.label}
                                </span>
                                <span className="text-[11px] text-zinc-400 hidden sm:inline">
                                  — {selectedBusinessConfig.quickAddFeature.hint}
                                </span>
                              </label>

                              {selectedBusinessConfig.quickAddFeature.key === 'pack' &&
                                row.featureEnabled && (
                                  <div className="inline-flex items-center gap-1.5 text-[11px] text-zinc-600">
                                    <span>
                                      Units /{' '}
                                      {selectedBusinessConfig.quickAddFeature.defaultBulkLabel ||
                                        'Pack'}
                                      :
                                    </span>
                                    <input
                                      type="number"
                                      min={2}
                                      dir="ltr"
                                      value={row.unitsPerBulk || '12'}
                                      onChange={(e) =>
                                        handleUpdateQuickRow(row.id, {
                                          unitsPerBulk: e.target.value,
                                        })
                                      }
                                      className="w-14 px-2 py-1 rounded border border-[#E4E4E7] font-mono text-xs text-[#09090B]"
                                    />
                                  </div>
                                )}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>

                    {errors.quickProducts && (
                      <p className="text-xs font-medium text-[#E11D48]">
                        {errors.quickProducts}
                      </p>
                    )}
                  </div>
                )}

                {/* PATH 2: IMPORT EXCEL / CSV */}
                {draft.inventoryStartPath === 'import_csv' && (
                  <div className="rounded-xl border border-[#E4E4E7] bg-[#F7F7F5]/60 p-4 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="text-xs font-semibold text-[#09090B]">
                          Import from Excel (.xlsx) or CSV
                        </div>
                        <p className="text-[11px] text-zinc-500 mt-0.5">
                          Need a clean starting sheet? Download a template tailored for{' '}
                          {selectedBusinessConfig.label}.
                        </p>
                      </div>
                      <button
                        type="button"
                        data-testid="onboarding-download-template"
                        onClick={handleDownloadTemplate}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] text-xs font-semibold text-[#09090B] cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Download className="w-3.5 h-3.5 text-[#2563EB]" />
                        <span>Download Template</span>
                      </button>
                    </div>

                    <div
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        e.preventDefault();
                        void handleCatalogFileUpload(e.dataTransfer.files?.[0] || null);
                      }}
                      className="rounded-xl border border-dashed border-[#E4E4E7] bg-white px-5 py-6 text-center space-y-2"
                    >
                      <Upload className="w-6 h-6 text-[#2563EB] mx-auto" />
                      <div className="text-xs font-semibold text-[#09090B]">
                        {importFileName
                          ? `Loaded ${importFileName} (${draft.importedProducts.length} products)`
                          : 'Drop your .xlsx or .csv catalog file here'}
                      </div>
                      <p className="text-[11px] text-zinc-500">
                        Columns matched automatically: SKU, Product Name, Category, Selling Price, Cost Price, Stock
                      </p>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept=".csv,.xlsx,.xls"
                        className="hidden"
                        onChange={(e) =>
                          void handleCatalogFileUpload(e.target.files?.[0] || null)
                        }
                      />
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="px-3.5 py-2 rounded-lg bg-[#09090B] text-white text-xs font-semibold hover:bg-zinc-800 cursor-pointer"
                        >
                          {importFileName ? 'Choose Different File' : 'Select Spreadsheet File'}
                        </button>
                      </div>
                    </div>

                    {importError && (
                      <p className="text-xs font-medium text-[#E11D48]">{importError}</p>
                    )}
                    {errors.importedProducts && (
                      <p className="text-xs font-medium text-[#E11D48]">
                        {errors.importedProducts}
                      </p>
                    )}

                    {draft.importedProducts.length > 0 && (
                      <div className="rounded-lg border border-[#E4E4E7] bg-white overflow-hidden">
                        <div className="px-3 py-2 bg-[#F7F7F5] border-b border-[#E4E4E7] flex items-center justify-between text-[11px] font-semibold text-zinc-600">
                          <span>Preview ({draft.importedProducts.length} items ready)</span>
                          <span className="text-[#10B981]">Verified</span>
                        </div>
                        <div className="divide-y divide-[#E4E4E7] max-h-44 overflow-y-auto">
                          {draft.importedProducts.slice(0, 6).map((row, idx) => (
                            <div
                              key={`${row.sku}-${idx}`}
                              className="px-3 py-2 flex items-center justify-between gap-3 text-xs"
                            >
                              <div className="min-w-0">
                                <div className="font-medium text-[#09090B] truncate">
                                  {row.name}
                                </div>
                                <div className="font-mono text-[10px] text-zinc-400">
                                  {row.sku} · {row.category} · {row.stock} {row.unit}
                                </div>
                              </div>
                              <span dir="ltr" className="font-mono text-xs font-semibold text-[#09090B] shrink-0">
                                {formatPreviewMoney(row.sellingPrice)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* PATH 3: CLEAN INDUSTRY SAMPLE DATA */}
                {draft.inventoryStartPath === 'sample_data' && (
                  <div
                    data-testid="onboarding-sample-preview"
                    className="rounded-xl border border-[#E4E4E7] bg-white overflow-hidden"
                  >
                    <div className="px-4 py-3 bg-[#10B981]/[0.07] border-b border-[#E4E4E7] flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-[#09090B]">
                        <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
                        <span>
                          {sampleCatalogPreview.products.length} {selectedBusinessConfig.label}{' '}
                          sample products &amp; {sampleCatalogPreview.suppliers.length} suppliers in{' '}
                          {selectedCurrency.code}
                        </span>
                      </div>
                      <span className="text-[11px] font-medium text-zinc-500">
                        1-click reset anytime
                      </span>
                    </div>

                    <div className="divide-y divide-[#E4E4E7] max-h-56 overflow-y-auto">
                      {sampleCatalogPreview.products.map((item) => (
                        <div
                          key={item.id}
                          className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-medium text-[#09090B] truncate">
                              {item.name}
                            </div>
                            <div className="text-[11px] text-zinc-500 flex items-center gap-2">
                              <span>{item.category}</span>
                              <span>·</span>
                              <span dir="ltr" className="font-mono">
                                {item.stock} {item.baseUnitLabel}
                              </span>
                              {item.requiresSerialTracking && (
                                <>
                                  <span>·</span>
                                  <span className="text-[#2563EB] font-medium">
                                    Serial Tracked
                                  </span>
                                </>
                              )}
                              {item.bulkUnitLabel && item.unitsPerBulk && (
                                <>
                                  <span>·</span>
                                  <span className="text-zinc-600">
                                    {item.unitsPerBulk}/{item.bulkUnitLabel}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                          <span
                            dir="ltr"
                            className="font-mono text-xs font-semibold text-[#09090B] shrink-0"
                          >
                            {formatPreviewMoney(item.sellingPrice)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Card Footer Navigation */}
          <div className="px-5 sm:px-6 py-3.5 bg-[#F7F7F5]/60 border-t border-[#E4E4E7] rounded-b-2xl flex items-center justify-between gap-3">
            <div>
              {step > 1 ? (
                <button
                  type="button"
                  data-testid="onboarding-back-btn"
                  onClick={handleBack}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] text-xs font-semibold text-[#09090B] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back</span>
                </button>
              ) : (
                <span className="text-xs text-zinc-400">
                  Takes under 3 minutes
                </span>
              )}
            </div>

            <button
              type="button"
              data-testid={step === 4 ? 'onboarding-launch-btn' : 'onboarding-continue-btn'}
              onClick={handleContinue}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>{step === 4 ? 'Launch My Business' : 'Continue'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </main>
    </div>
  );
};
