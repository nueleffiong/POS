import React, { useEffect, useState } from 'react';
import { usePaySync } from '../context/PaySyncContext';
import { useI18n } from '../context/I18nContext';
import {
  RECEIPT_LANGUAGE_OPTIONS,
  ReceiptLanguage,
  UI_LANGUAGE_OPTIONS,
  UiLanguage,
  buildReceiptDocumentLabels,
} from '../i18n/translations';
import type { Branch, BusinessTaxComponent, BusinessVerticalType } from '../types/paysync';
import {
  DateFormatStyle,
  GlobalCountryEntry,
  PaperSizeFormat,
  TaxMode,
  formatDateByFormat,
  getCurrencyByCode,
} from '../data/globalLocaleRegistry';
import { calculateGlobalTaxBreakdown, formatMoney, formatPdfMoney } from '../utils/formatMoney';
import { SearchableCountryPicker, SearchableCurrencyPicker } from './GlobalLocalePickers';
import {
  BUSINESS_TYPE_OPTIONS,
  buildBusinessDomainEmail,
  getActiveBusinessTypeRules,
  getBusinessTypeLabel,
} from '../utils/businessIsolationLogic';
import {
  Building2,
  Check,
  CheckCircle2,
  Edit3,
  Globe,
  Languages,
  Mail,
  MapPin,
  MonitorSmartphone,
  Phone,
  Plus,
  Power,
  Receipt,
  Store,
  Tag,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { BusinessRulesPoliciesPanel } from './BusinessRulesPoliciesPanel';

type WorkspaceTab =
  | 'branches'
  | 'business_type'
  | 'categories_brands'
  | 'region_currency_tax'
  | 'rules_policies';

interface BranchFormState {
  name: string;
  address: string;
  managerName: string;
  managerPhone: string;
  managerEmail: string;
  dailyTarget: string;
  terminalsCount: string;
}

const EMPTY_FORM: BranchFormState = {
  name: '',
  address: '',
  managerName: '',
  managerPhone: '',
  managerEmail: '',
  dailyTarget: '2000000',
  terminalsCount: '2',
};

export const BranchManagementHubScreen: React.FC = () => {
  const {
    activeBusiness,
    branches,
    activeBranchId,
    setActiveBranchId,
    addBranch,
    updateBranch,
    deleteBranch,
    businessVertical,
    setBusinessVertical,
    customCategories,
    customBrands,
    addCustomCategory,
    removeCustomCategory,
    addCustomBrand,
    removeCustomBrand,
    formatAmount,
    activeGlobalCountry,
    activeCurrencyCode,
    activeCurrencyMeta,
    activeTaxComponents,
    updateBusinessLocale,
    applyCountryDefaults,
    setBusinessCurrencyOverride,
    workspaceMode,
    setBusinessWorkspaceMode,
    openB2BInvoicesScreen,
  } = usePaySync();
  const {
    uiLanguage,
    receiptLanguage,
    setUiLanguage,
    setReceiptLanguage,
    t,
  } = useI18n();

  const [activeTab, setActiveTab] = useState<WorkspaceTab>(() => {
    if (typeof window !== 'undefined') {
      if (window.location.hash === '#rules-policies') return 'rules_policies';
      if (window.location.hash === '#region-tax') return 'region_currency_tax';
    }
    return 'branches';
  });

  useEffect(() => {
    const syncHash = () => {
      if (window.location.hash === '#rules-policies') {
        setActiveTab('rules_policies');
      } else if (window.location.hash === '#region-tax') {
        setActiveTab('region_currency_tax');
      }
    };
    const openRulesListener = () => setActiveTab('rules_policies');
    window.addEventListener('hashchange', syncHash);
    window.addEventListener('mbite:open-rules-tab', openRulesListener);
    return () => {
      window.removeEventListener('hashchange', syncHash);
      window.removeEventListener('mbite:open-rules-tab', openRulesListener);
    };
  }, []);

  // Slide-over drawer for Add / Edit Branch
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingBranch, setEditingBranch] = useState<Branch | null>(null);
  const [form, setForm] = useState<BranchFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Delete confirmation modal
  const [branchPendingDelete, setBranchPendingDelete] = useState<Branch | null>(null);

  // Tab 3 inputs
  const [newCategoryInput, setNewCategoryInput] = useState('');
  const [newBrandInput, setNewBrandInput] = useState('');

  // Tab 4: Region, Currency & Tax interactive state
  const [pendingCountryDefaults, setPendingCountryDefaults] = useState<GlobalCountryEntry | null>(
    null
  );
  const [newTaxCompName, setNewTaxCompName] = useState('');
  const [newTaxCompRate, setNewTaxCompRate] = useState('');
  const [newPaymentLabel, setNewPaymentLabel] = useState('');

  const activeRules = getActiveBusinessTypeRules(businessVertical);
  const activeTypeLabel = getBusinessTypeLabel(businessVertical);

  const currentTaxMode: TaxMode = activeBusiness.taxMode || activeGlobalCountry.defaultTaxMode;
  const currentDateFormat: DateFormatStyle =
    activeBusiness.dateFormat || activeGlobalCountry.dateFormat;
  const currentPaperSize: PaperSizeFormat =
    activeBusiness.paperSize || activeGlobalCountry.paperSize;
  const currentTaxLabel = activeBusiness.taxLabel || activeGlobalCountry.taxLabel;
  const currentTaxIdLabel = activeBusiness.taxIdLabel || activeGlobalCountry.taxIdLabel;
  const currentPaymentLabels =
    activeBusiness.localPaymentLabels && activeBusiness.localPaymentLabels.length > 0
      ? activeBusiness.localPaymentLabels
      : activeGlobalCountry.localPaymentLabels;

  const sampleTaxPreview = calculateGlobalTaxBreakdown({
    subtotal: activeCurrencyMeta.decimals === 0 ? 15000 : 1250,
    taxRatePercent: activeBusiness.taxRatePercent ?? activeGlobalCountry.defaultTaxRate,
    taxMode: currentTaxMode,
    applyTax: true,
    taxComponents: activeTaxComponents,
    currencyCode: activeCurrencyCode,
  });

  const handleSelectCountry = (country: GlobalCountryEntry) => {
    updateBusinessLocale({ countryCode: country.iso2 });
    setPendingCountryDefaults(country);
  };

  const handleApplyPendingCountryDefaults = () => {
    if (!pendingCountryDefaults) return;
    applyCountryDefaults(pendingCountryDefaults.iso2);
    setPendingCountryDefaults(null);
  };

  const handleAddTaxComponent = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newTaxCompName.trim();
    const parsedRate = Number(newTaxCompRate);
    if (!cleanName || !Number.isFinite(parsedRate) || parsedRate <= 0) return;
    const nextComp: BusinessTaxComponent = {
      id: `tax-${Date.now()}`,
      name: cleanName,
      ratePercent: parsedRate,
    };
    const nextList = [...activeTaxComponents, nextComp];
    const combinedRate =
      Math.round(nextList.reduce((sum, c) => sum + c.ratePercent, 0) * 10000) / 10000;
    updateBusinessLocale({
      taxComponents: nextList,
      taxRatePercent: combinedRate,
    });
    setNewTaxCompName('');
    setNewTaxCompRate('');
  };

  const handleRemoveTaxComponent = (id: string) => {
    const nextList = activeTaxComponents.filter((c) => c.id !== id);
    const combinedRate =
      nextList.length > 0
        ? Math.round(nextList.reduce((sum, c) => sum + c.ratePercent, 0) * 10000) / 10000
        : activeGlobalCountry.defaultTaxRate;
    updateBusinessLocale({
      taxComponents: nextList,
      taxRatePercent: combinedRate,
    });
  };

  const handleAddPaymentLabel = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newPaymentLabel.trim();
    if (!clean) return;
    if (currentPaymentLabels.some((l) => l.toLowerCase() === clean.toLowerCase())) {
      setNewPaymentLabel('');
      return;
    }
    updateBusinessLocale({
      localPaymentLabels: [...currentPaymentLabels, clean],
    });
    setNewPaymentLabel('');
  };

  const handleRemovePaymentLabel = (label: string) => {
    if (currentPaymentLabels.length <= 1) return;
    updateBusinessLocale({
      localPaymentLabels: currentPaymentLabels.filter((l) => l !== label),
    });
  };

  const openAddDrawer = () => {
    setEditingBranch(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setDrawerOpen(true);
  };

  const openEditDrawer = (branch: Branch) => {
    setEditingBranch(branch);
    setForm({
      name: branch.name,
      address: branch.address,
      managerName: branch.managerName,
      managerPhone: branch.managerPhone || branch.phone,
      managerEmail:
        branch.managerEmail ||
        buildBusinessDomainEmail(branch.managerName, activeBusiness.domain),
      dailyTarget: String(branch.dailyTarget || 1500000),
      terminalsCount: String(branch.terminalsCount || 1),
    });
    setFormError(null);
    setDrawerOpen(true);
  };

  const handleSaveBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.address.trim() || !form.managerName.trim() || !form.managerPhone.trim()) {
      setFormError('Please enter branch name, address, manager name, and manager phone.');
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      const parsedTarget = Math.max(0, Number(form.dailyTarget.replace(/[^0-9.]/g, '')) || 0);
      const parsedTerminals = Math.max(1, Math.floor(Number(form.terminalsCount) || 1));
      const cleanEmail =
        form.managerEmail.trim() ||
        buildBusinessDomainEmail(form.managerName, activeBusiness.domain);

      if (editingBranch) {
        await updateBranch(editingBranch.id, {
          name: form.name.trim(),
          address: form.address.trim(),
          managerName: form.managerName.trim(),
          managerPhone: form.managerPhone.trim(),
          managerEmail: cleanEmail,
          dailyTarget: parsedTarget,
          terminalsCount: parsedTerminals,
        });
      } else {
        await addBranch({
          name: form.name.trim(),
          address: form.address.trim(),
          managerName: form.managerName.trim(),
          managerPhone: form.managerPhone.trim(),
          managerEmail: cleanEmail,
          dailyTarget: parsedTarget,
          terminalsCount: parsedTerminals,
        });
      }
      setDrawerOpen(false);
      setEditingBranch(null);
      setForm(EMPTY_FORM);
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!branchPendingDelete) return;
    await deleteBranch(branchPendingDelete.id);
    setBranchPendingDelete(null);
  };

  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCategoryInput.trim()) return;
    addCustomCategory(newCategoryInput.trim());
    setNewCategoryInput('');
  };

  const handleAddBrand = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBrandInput.trim()) return;
    addCustomBrand(newBrandInput.trim());
    setNewBrandInput('');
  };

  return (
    <div className="min-h-full bg-[#F7F7F5] text-[#09090B] pb-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        {/* Clean Single-Row Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#09090B]">
              {t('workspace.title')}
            </h1>
            <p className="text-sm text-zinc-500 mt-1">
              {t('workspace.subtitle')}{' '}
              <span className="font-semibold text-[#09090B]">{activeBusiness.name}</span>.
            </p>
          </div>

          {activeTab === 'branches' && (
            <button
              type="button"
              data-testid="add-branch-btn"
              onClick={openAddDrawer}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white text-sm font-semibold transition-colors cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>{t('workspace.addBranch')}</span>
            </button>
          )}
        </div>

        {/* 1-Click Workspace Mode Switcher (Retail POS · B2B Invoicing · Full TradeOS) */}
        <div
          data-testid="workspace-mode-switcher-card"
          className="bg-white dark:bg-[#111113] rounded-xl border border-[#E4E4E7] dark:border-[#27272A] p-4 space-y-3"
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-[#09090B] dark:text-white">
                  Workspace Operating Mode
                </span>
                <span className="px-2 py-0.5 rounded-md bg-[#10B981]/10 text-[#10B981] border border-[#10B981]/25 font-mono text-[10px] font-semibold">
                  1-Click Switch · Zero Data Loss
                </span>
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                All customers, products, serial numbers, and books stay shared on the same ledger when you switch modes.
              </p>
            </div>
            {workspaceMode !== 'retail_pos_only' && (
              <button
                type="button"
                data-testid="workspace-mode-open-invoices-btn"
                onClick={() => openB2BInvoicesScreen({ subTab: 'all_invoices' })}
                className="px-3 py-1.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-zinc-900 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 text-xs font-semibold text-[#09090B] dark:text-zinc-100 transition-colors cursor-pointer self-start sm:self-auto shrink-0"
              >
                Open Invoices &amp; Statements ↗
              </button>
            )}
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
            ).map((opt) => {
              const isCurrentMode = workspaceMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`switch-workspace-mode-${opt.id}`}
                  aria-pressed={isCurrentMode}
                  onClick={() => {
                    if (opt.id === 'b2b_invoicing_only') {
                      setBusinessWorkspaceMode('b2b_invoicing_only');
                    } else {
                      setBusinessWorkspaceMode(opt.id);
                    }
                  }}
                  className={`p-3.5 rounded-xl border text-start transition-all cursor-pointer flex flex-col justify-between gap-1.5 ${
                    isCurrentMode
                      ? 'border-[#2563EB] bg-[#2563EB]/[0.04] dark:bg-[#2563EB]/10 ring-1 ring-[#2563EB]/25'
                      : 'border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5]/60 dark:bg-zinc-900/50 hover:border-[#09090B]/35 dark:hover:border-zinc-600'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-bold text-[#09090B] dark:text-white leading-snug">
                      {opt.title}
                    </span>
                    {isCurrentMode ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#2563EB] text-white font-mono text-[10px] font-semibold shrink-0">
                        <Check className="w-3 h-3" />
                        Active
                      </span>
                    ) : opt.badge ? (
                      <span className="px-1.5 py-0.5 rounded bg-[#10B981]/10 text-[#10B981] border border-[#10B981]/25 font-mono text-[10px] font-semibold shrink-0">
                        {opt.badge}
                      </span>
                    ) : null}
                  </div>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                    {opt.description}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* 4 Real Working Horizontal Tabs */}
        <div className="border-b border-[#E4E4E7] flex items-center gap-1 overflow-x-auto">
          <button
            type="button"
            data-testid="tab-branches-managers"
            onClick={() => setActiveTab('branches')}
            className={`-mb-px px-4 py-2.5 text-sm font-semibold border-b-2 whitespace-nowrap cursor-pointer ${
              activeTab === 'branches'
                ? 'border-[#09090B] text-[#09090B]'
                : 'border-transparent text-zinc-500 hover:text-[#09090B]'
            }`}
          >
            {t('workspace.tab.branches')}
            <span dir="ltr" className="ms-2 font-mono text-xs text-zinc-400">{branches.length}</span>
          </button>

          <button
            type="button"
            data-testid="tab-business-type"
            onClick={() => setActiveTab('business_type')}
            className={`-mb-px px-4 py-2.5 text-sm font-semibold border-b-2 whitespace-nowrap cursor-pointer ${
              activeTab === 'business_type'
                ? 'border-[#09090B] text-[#09090B]'
                : 'border-transparent text-zinc-500 hover:text-[#09090B]'
            }`}
          >
            {t('workspace.tab.businessType')}
          </button>

          <button
            type="button"
            data-testid="tab-categories-brands"
            onClick={() => setActiveTab('categories_brands')}
            className={`-mb-px px-4 py-2.5 text-sm font-semibold border-b-2 whitespace-nowrap cursor-pointer ${
              activeTab === 'categories_brands'
                ? 'border-[#09090B] text-[#09090B]'
                : 'border-transparent text-zinc-500 hover:text-[#09090B]'
            }`}
          >
            {t('workspace.tab.categoriesBrands')}
            <span dir="ltr" className="ms-2 font-mono text-xs text-zinc-400">
              {customCategories.length + customBrands.length}
            </span>
          </button>

          <button
            type="button"
            data-testid="tab-region-currency-tax"
            onClick={() => setActiveTab('region_currency_tax')}
            className={`-mb-px px-4 py-2.5 text-sm font-semibold border-b-2 whitespace-nowrap cursor-pointer ${
              activeTab === 'region_currency_tax'
                ? 'border-[#09090B] text-[#09090B]'
                : 'border-transparent text-zinc-500 hover:text-[#09090B]'
            }`}
          >
            {t('workspace.tab.regionCurrencyTax')}
            <span dir="ltr" className="ms-2 font-mono text-xs text-zinc-400">
              {activeGlobalCountry.iso2} · {activeCurrencyCode}
            </span>
          </button>

          <button
            type="button"
            data-testid="tab-rules-policies"
            onClick={() => {
              setActiveTab('rules_policies');
              if (typeof window !== 'undefined') {
                window.location.hash = '#rules-policies';
              }
            }}
            className={`-mb-px px-4 py-2.5 text-sm font-semibold border-b-2 whitespace-nowrap cursor-pointer ${
              activeTab === 'rules_policies'
                ? 'border-[#09090B] text-[#09090B]'
                : 'border-transparent text-zinc-500 hover:text-[#09090B]'
            }`}
          >
            Rules &amp; Policies
          </button>
        </div>

        {/* TAB 1: BRANCHES & MANAGERS (FULL WIDTH — NO PERMANENT LEFT-COLUMN FORM) */}
        {activeTab === 'branches' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4" data-testid="branches-card-grid">
            {branches.map((branch) => {
              const isSelected = activeBranchId === branch.id;
              const isBranchActive = branch.isActive !== false;
              const canDelete = branches.length > 1;

              return (
                <div
                  key={branch.id}
                  data-testid={`branch-card-${branch.id}`}
                  className={`bg-white rounded-xl border p-5 flex flex-col justify-between gap-4 transition-colors ${
                    isSelected ? 'border-[#10B981]/60' : 'border-[#E4E4E7]'
                  }`}
                >
                  <div className="space-y-4">
                    {/* Card Top Row */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center flex-wrap gap-2">
                          <h2 className="text-base font-bold text-[#09090B] truncate">
                            {branch.name}
                          </h2>
                          <span className="font-mono text-[11px] font-semibold text-zinc-600 bg-[#F7F7F5] border border-[#E4E4E7] px-2 py-0.5 rounded-md">
                            {branch.code}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-500 mt-1.5 flex items-start gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-zinc-400 shrink-0 mt-0.5" />
                          <span>{branch.address}</span>
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {isSelected ? (
                          <span
                            data-testid={`active-branch-badge-${branch.id}`}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#10B981]/10 text-[#10B981] text-xs font-semibold"
                          >
                            <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
                            Active Branch
                          </span>
                        ) : (
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold ${
                              isBranchActive
                                ? 'bg-[#10B981]/10 text-[#10B981]'
                                : 'bg-zinc-100 text-zinc-500'
                            }`}
                          >
                            {isBranchActive ? 'Active' : 'Inactive'}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Manager & Contact Details */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-[#E4E4E7]">
                      <div className="space-y-1.5">
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
                          Branch Manager
                        </div>
                        <div className="text-sm font-semibold text-[#09090B] flex items-center gap-1.5">
                          <UserCheck className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                          <span className="truncate">{branch.managerName}</span>
                        </div>
                        <div className="text-xs text-zinc-600 flex items-center gap-1.5 font-mono">
                          <Phone className="w-3 h-3 text-zinc-400 shrink-0" />
                          <span dir="ltr">{branch.managerPhone || branch.phone}</span>
                        </div>
                        <div className="text-xs text-zinc-600 flex items-center gap-1.5 truncate">
                          <Mail className="w-3 h-3 text-zinc-400 shrink-0" />
                          <span dir="ltr" className="truncate">
                            {branch.managerEmail ||
                              buildBusinessDomainEmail(branch.managerName, activeBusiness.domain)}
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5 sm:border-s sm:border-[#E4E4E7] sm:ps-3">
                        <div className="bg-[#F7F7F5] rounded-lg p-2.5 border border-[#E4E4E7]/80">
                          <div className="text-[11px] text-zinc-500 font-medium">Daily Target</div>
                          <div dir="ltr" className="font-mono text-sm font-bold text-[#09090B] mt-1 text-start">
                            {formatAmount(branch.dailyTarget)}
                          </div>
                        </div>
                        <div className="bg-[#F7F7F5] rounded-lg p-2.5 border border-[#E4E4E7]/80">
                          <div className="text-[11px] text-zinc-500 font-medium">POS Terminals</div>
                          <div className="font-mono text-sm font-bold text-[#09090B] mt-1 flex items-center gap-1.5">
                            <MonitorSmartphone className="w-3.5 h-3.5 text-zinc-400" />
                            <span dir="ltr">{branch.terminalsCount}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Card Footer Actions */}
                  <div className="pt-3 border-t border-[#E4E4E7] flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {!isSelected && (
                        <button
                          type="button"
                          onClick={() => setActiveBranchId(branch.id)}
                          className="px-3 py-1.5 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-semibold transition-colors cursor-pointer"
                        >
                          Switch to Branch
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEditDrawer(branch)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] text-xs font-semibold text-[#09090B] transition-colors cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5 text-zinc-500" />
                        <span>Edit</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => updateBranch(branch.id, { isActive: !isBranchActive })}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] text-xs font-medium text-zinc-700 transition-colors cursor-pointer"
                      >
                        <Power className="w-3.5 h-3.5 text-zinc-500" />
                        <span>{isBranchActive ? 'Deactivate' : 'Activate'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={!canDelete}
                        onClick={() => setBranchPendingDelete(branch)}
                        title={
                          canDelete
                            ? 'Delete branch'
                            : 'At least one branch must remain active for this business'
                        }
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                          canDelete
                            ? 'border-[#E4E4E7] bg-white hover:border-[#E11D48]/40 hover:bg-[#E11D48]/5 text-[#E11D48] cursor-pointer'
                            : 'border-[#E4E4E7] bg-zinc-50 text-zinc-300 cursor-not-allowed'
                        }`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* TAB 2: BUSINESS TYPE & RULES */}
        {activeTab === 'business_type' && (
          <div className="space-y-6" data-testid="business-type-panel">
            <div className="bg-white rounded-xl border border-[#E4E4E7] p-5">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 border-b border-[#E4E4E7]">
                <div>
                  <h2 className="text-base font-bold text-[#09090B]">
                    Select Industry for {activeBusiness.name}
                  </h2>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    Choose the industry that matches your store. Checkout fields, stock units, and receipt labels adjust automatically.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-[#2563EB]/10 text-[#2563EB] text-xs font-semibold shrink-0">
                  <Store className="w-3.5 h-3.5" />
                  Current: {activeTypeLabel}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-4">
                {BUSINESS_TYPE_OPTIONS.map((option) => {
                  const selected = businessVertical === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      data-testid={`business-type-${option.id}`}
                      onClick={() => setBusinessVertical(option.id as BusinessVerticalType)}
                      className={`text-left p-4 rounded-xl border transition-colors cursor-pointer flex flex-col justify-between gap-2 ${
                        selected
                          ? 'border-[#09090B] bg-[#09090B]/[0.03]'
                          : 'border-[#E4E4E7] bg-white hover:border-zinc-400'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-[#09090B]">{option.label}</span>
                        {selected && (
                          <span className="w-5 h-5 rounded-full bg-[#09090B] text-white inline-flex items-center justify-center shrink-0">
                            <Check className="w-3 h-3" />
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-zinc-500 leading-relaxed">
                        {option.shortDescription}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Active Rules for Selected Business Type Only */}
            <div className="bg-white rounded-xl border border-[#E4E4E7] p-5">
              <div className="flex items-center justify-between gap-3 pb-4 border-b border-[#E4E4E7]">
                <div>
                  <h3 className="text-base font-bold text-[#09090B]">
                    Active Rules Enabled for {activeTypeLabel}
                  </h3>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    These workflows are currently active across POS checkout, inventory, and receipts for this business.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#10B981]/10 text-[#10B981] font-mono text-xs font-semibold">
                  {activeRules.length} Active
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-4">
                {activeRules.map((rule) => (
                  <div
                    key={rule.id}
                    className="p-4 rounded-xl border border-[#E4E4E7] bg-[#F7F7F5]/60 flex items-start gap-3"
                  >
                    <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
                    <div>
                      <div className="text-sm font-semibold text-[#09090B]">{rule.title}</div>
                      <p className="text-xs text-zinc-600 mt-1 leading-relaxed">{rule.detail}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: CATEGORIES & BRANDS (STRICTLY SCOPED TO ACTIVE BUSINESS) */}
        {activeTab === 'categories_brands' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5" data-testid="categories-brands-panel">
            {/* Categories Column */}
            <div className="bg-white rounded-xl border border-[#E4E4E7] p-5 flex flex-col justify-between gap-5">
              <div>
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E4E4E7]">
                  <div>
                    <h2 className="text-base font-bold text-[#09090B]">Product Categories</h2>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      Categories available inside {activeBusiness.name}.
                    </p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-zinc-500">
                    {customCategories.length}
                  </span>
                </div>

                <form onSubmit={handleAddCategory} className="flex items-center gap-2 mt-4">
                  <input
                    type="text"
                    value={newCategoryInput}
                    onChange={(e) => setNewCategoryInput(e.target.value)}
                    placeholder="e.g. Frozen Foods or Dairy"
                    className="flex-1 h-10 px-3 rounded-lg border border-[#E4E4E7] bg-white text-sm text-[#09090B] focus:outline-none focus:border-[#09090B]"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-lg bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Category</span>
                  </button>
                </form>

                <div className="flex flex-wrap gap-2 mt-4" data-testid="business-categories-list">
                  {customCategories.length === 0 ? (
                    <p className="text-xs text-zinc-400">No categories added for this business yet.</p>
                  ) : (
                    customCategories.map((category) => (
                      <span
                        key={category}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] text-xs font-medium text-[#09090B]"
                      >
                        <Tag className="w-3 h-3 text-zinc-400" />
                        <span>{category}</span>
                        <button
                          type="button"
                          aria-label={`Remove ${category}`}
                          onClick={() => removeCustomCategory(category)}
                          className="ml-0.5 text-zinc-400 hover:text-[#E11D48] cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </span>
                    ))
                  )}
                </div>
              </div>
            </div>

            {/* Brands Column */}
            <div className="bg-white rounded-xl border border-[#E4E4E7] p-5 flex flex-col justify-between gap-5">
              <div>
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E4E4E7]">
                  <div>
                    <h2 className="text-base font-bold text-[#09090B]">Product Brands</h2>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      Brands stocked and tracked by {activeBusiness.name}.
                    </p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-zinc-500">
                    {customBrands.length}
                  </span>
                </div>

                <form onSubmit={handleAddBrand} className="flex items-center gap-2 mt-4">
                  <input
                    type="text"
                    value={newBrandInput}
                    onChange={(e) => setNewBrandInput(e.target.value)}
                    placeholder="e.g. Unilever or Dangote"
                    className="flex-1 h-10 px-3 rounded-lg border border-[#E4E4E7] bg-white text-sm text-[#09090B] focus:outline-none focus:border-[#09090B]"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-lg bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Brand</span>
                  </button>
                </form>

                <div className="flex flex-wrap gap-2 mt-4" data-testid="business-brands-list">
                  {customBrands.length === 0 ? (
                    <p className="text-xs text-zinc-400">No brands added for this business yet.</p>
                  ) : (
                    customBrands.map((brand) => (
                      <span
                        key={brand}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] text-xs font-medium text-[#09090B]"
                      >
                        <Building2 className="w-3 h-3 text-zinc-400" />
                        <span>{brand}</span>
                        <button
                          type="button"
                          aria-label={`Remove ${brand}`}
                          onClick={() => removeCustomBrand(brand)}
                          className="ml-0.5 text-zinc-400 hover:text-[#E11D48] cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </span>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: REGION, CURRENCY & TAX (SCOPED PER BUSINESS) */}
        {activeTab === 'region_currency_tax' && (
          <div className="space-y-6" data-testid="region-currency-tax-panel">
            {/* Compact UI Language & Receipt Language Card (Scoped Per Business) */}
            {(() => {
              const previewLabels = buildReceiptDocumentLabels({
                receiptLanguage,
                uiLanguage,
                customTaxLabel: currentTaxLabel,
              });
              return (
                <div
                  data-testid="language-localization-card"
                  className="bg-white rounded-xl border border-[#E4E4E7] p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#E4E4E7]">
                    <div className="flex items-start gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-[#2563EB]/[0.08] border border-[#2563EB]/20 text-[#2563EB] flex items-center justify-center shrink-0 mt-0.5">
                        <Languages className="w-4 h-4" />
                      </div>
                      <div>
                        <h2 className="text-base font-bold text-[#09090B]">
                          {t('workspace.languageCardTitle')}
                        </h2>
                        <p className="text-xs text-zinc-500 mt-0.5">
                          {t('workspace.languageCardSubtitle')}
                        </p>
                      </div>
                    </div>
                    <span
                      dir="ltr"
                      className="font-mono text-[11px] font-semibold px-2.5 py-1 rounded-md bg-[#F7F7F5] border border-[#E4E4E7] text-zinc-700 shrink-0"
                    >
                      {uiLanguage.toUpperCase()} · {uiLanguage === 'ar' ? 'RTL' : 'LTR'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Compact UI Language Selector */}
                    <div>
                      <label
                        htmlFor="business-ui-language-select"
                        className="block text-xs font-semibold text-zinc-700 mb-1.5"
                      >
                        {t('workspace.uiLanguageLabel')}
                      </label>
                      <select
                        id="business-ui-language-select"
                        data-testid="business-ui-language-select"
                        value={uiLanguage}
                        onChange={(e) => setUiLanguage(e.target.value as UiLanguage)}
                        className="w-full h-10 px-3 rounded-xl border border-[#E4E4E7] bg-white text-sm font-medium text-[#09090B] focus:outline-none focus:border-[#09090B] cursor-pointer"
                      >
                        {UI_LANGUAGE_OPTIONS.map((opt) => (
                          <option key={opt.code} value={opt.code}>
                            {opt.nativeName} — {opt.name}
                          </option>
                        ))}
                      </select>
                      <div className="flex flex-wrap items-center gap-1.5 mt-2">
                        {UI_LANGUAGE_OPTIONS.map((opt) => {
                          const active = uiLanguage === opt.code;
                          return (
                            <button
                              key={opt.code}
                              type="button"
                              data-testid={`settings-ui-lang-${opt.code}`}
                              onClick={() => setUiLanguage(opt.code)}
                              className={`px-2.5 py-1 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                                active
                                  ? 'bg-[#09090B] border-[#09090B] text-white'
                                  : 'bg-[#F7F7F5] border-[#E4E4E7] text-zinc-700 hover:bg-white'
                              }`}
                            >
                              <span className={opt.code === 'ar' ? 'font-arabic' : ''}>
                                {opt.nativeName}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Compact Receipt Language Selector */}
                    <div>
                      <label
                        htmlFor="business-receipt-language-select"
                        className="block text-xs font-semibold text-zinc-700 mb-1.5"
                      >
                        {t('workspace.receiptLanguageLabel')}
                      </label>
                      <select
                        id="business-receipt-language-select"
                        data-testid="business-receipt-language-select"
                        value={receiptLanguage}
                        onChange={(e) => setReceiptLanguage(e.target.value as ReceiptLanguage)}
                        className="w-full h-10 px-3 rounded-xl border border-[#E4E4E7] bg-white text-sm font-medium text-[#09090B] focus:outline-none focus:border-[#09090B] cursor-pointer"
                      >
                        {RECEIPT_LANGUAGE_OPTIONS.map((opt) => (
                          <option key={opt.code} value={opt.code}>
                            {opt.name}
                          </option>
                        ))}
                      </select>
                      <p className="text-[11px] text-zinc-500 mt-2">
                        {t('workspace.bilingualReceiptNote')}
                      </p>
                    </div>
                  </div>

                  {/* Live Receipt Header Preview Strip */}
                  <div
                    data-testid="receipt-language-live-preview"
                    className="rounded-xl border border-[#E4E4E7] bg-[#F7F7F5]/70 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="font-mono text-[10px] font-bold uppercase text-zinc-500">
                        Receipt Header Preview (80mm &amp; {currentPaperSize} PDF)
                      </div>
                      <div className="font-semibold text-[#09090B] font-arabic">
                        {previewLabels.officialReceipt} · {previewLabels.tax} · {previewLabels.totalPaid}
                      </div>
                    </div>
                    <span
                      dir="ltr"
                      className={`font-mono text-[11px] font-bold px-2.5 py-1 rounded-lg border ${
                        previewLabels.isBilingualEnAr
                          ? 'bg-[#2563EB]/[0.08] border-[#2563EB]/30 text-[#2563EB]'
                          : 'bg-white border-[#E4E4E7] text-zinc-700'
                      }`}
                    >
                      {previewLabels.isBilingualEnAr
                        ? 'EN + AR BILINGUAL ACTIVE'
                        : previewLabels.effectiveLanguage.toUpperCase()}
                    </span>
                  </div>
                </div>
              );
            })()}

            {/* Row 1: Country Picker & Currency Override Picker */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Country & Operating Region Card */}
              <div className="bg-white rounded-xl border border-[#E4E4E7] p-5 space-y-4">
                <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#E4E4E7]">
                  <div>
                    <h2 className="text-base font-bold text-[#09090B]">
                      Business Country &amp; Region
                    </h2>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      Choose where {activeBusiness.name} operates (all ISO 3166 countries &amp; territories).
                    </p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-zinc-500 shrink-0">
                    {activeGlobalCountry.region}
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                    Operating Country
                  </label>
                  <SearchableCountryPicker
                    value={activeGlobalCountry.iso2}
                    onSelect={handleSelectCountry}
                    testId="business-country-picker"
                  />
                </div>

                {/* 1-Click Apply Country Defaults Prompt */}
                {pendingCountryDefaults && (
                  <div
                    data-testid="apply-country-defaults-banner"
                    className="p-4 rounded-xl border border-[#2563EB]/30 bg-[#2563EB]/[0.04] space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold text-[#09090B]">
                          Apply {pendingCountryDefaults.flag} {pendingCountryDefaults.name} defaults?
                        </div>
                        <p className="text-xs text-zinc-600 mt-0.5">
                          Update currency, tax rules, paper format, and checkout payment labels in one click.
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-label="Dismiss defaults prompt"
                        onClick={() => setPendingCountryDefaults(null)}
                        className="text-zinc-400 hover:text-[#09090B] cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs font-mono bg-white rounded-lg border border-[#E4E4E7] p-3">
                      <div>
                        <span className="text-zinc-400 block text-[10px]">CURRENCY</span>
                        <span className="font-bold text-[#09090B]">
                          {pendingCountryDefaults.defaultCurrency} (
                          {getCurrencyByCode(pendingCountryDefaults.defaultCurrency).symbol})
                        </span>
                      </div>
                      <div>
                        <span className="text-zinc-400 block text-[10px]">TAX RULE</span>
                        <span className="font-bold text-[#09090B]">
                          {pendingCountryDefaults.taxLabel} {pendingCountryDefaults.defaultTaxRate}% (
                          {pendingCountryDefaults.defaultTaxMode})
                        </span>
                      </div>
                      <div>
                        <span className="text-zinc-400 block text-[10px]">TAX ID LABEL</span>
                        <span className="font-bold text-[#09090B]">
                          {pendingCountryDefaults.taxIdLabel}
                        </span>
                      </div>
                      <div>
                        <span className="text-zinc-400 block text-[10px]">DATE / PAPER</span>
                        <span className="font-bold text-[#09090B]">
                          {pendingCountryDefaults.dateFormat} · {pendingCountryDefaults.paperSize}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        data-testid="apply-country-defaults-btn"
                        onClick={handleApplyPendingCountryDefaults}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Apply Country Defaults</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingCountryDefaults(null)}
                        className="px-3 py-2 rounded-lg border border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] text-xs font-semibold text-zinc-700 cursor-pointer"
                      >
                        Keep Custom Settings
                      </button>
                    </div>
                  </div>
                )}

                {/* Quick Country Summary Strip */}
                <div className="grid grid-cols-3 gap-3 pt-2 border-t border-[#E4E4E7] text-xs">
                  <div>
                    <div className="text-[11px] text-zinc-500">Dial Code</div>
                    <div className="font-mono font-bold text-[#09090B] mt-0.5">
                      {activeGlobalCountry.dialCode}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-zinc-500">Tax Authority</div>
                    <div className="font-medium text-[#09090B] mt-0.5 truncate" title={activeGlobalCountry.taxAuthority}>
                      {activeGlobalCountry.taxAuthority}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-zinc-500">Sample Date</div>
                    <div className="font-mono font-bold text-[#09090B] mt-0.5">
                      {formatDateByFormat(new Date(), currentDateFormat)}
                    </div>
                  </div>
                </div>
              </div>

              {/* Operating Currency Override Card */}
              <div className="bg-white rounded-xl border border-[#E4E4E7] p-5 space-y-4">
                <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#E4E4E7]">
                  <div>
                    <h2 className="text-base font-bold text-[#09090B]">
                      Operating Currency (ISO 4217)
                    </h2>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      Bill in any global currency—even if different from your local country (e.g. USD or EUR for exporters).
                    </p>
                  </div>
                  {activeCurrencyCode !== activeGlobalCountry.defaultCurrency && (
                    <span className="font-mono text-[11px] font-semibold text-[#2563EB] shrink-0">
                      Override Active
                    </span>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                    Active Store &amp; Ledger Currency
                  </label>
                  <SearchableCurrencyPicker
                    value={activeCurrencyCode}
                    onSelect={(curr) => setBusinessCurrencyOverride(curr.code)}
                    testId="business-currency-picker"
                  />
                </div>

                {/* Live Formatting & Historical Lock Guarantee */}
                <div className="rounded-xl border border-[#E4E4E7] bg-[#F7F7F5]/70 p-3.5 space-y-2">
                  <div className="grid grid-cols-3 gap-3 text-xs">
                    <div>
                      <div className="text-[10px] font-mono uppercase text-zinc-500">POS / Screen</div>
                      <div
                        dir="ltr"
                        data-testid="currency-display-preview"
                        className="font-mono font-bold text-[#09090B] mt-0.5 tabular-nums text-start"
                      >
                        {formatMoney(1250.5, activeCurrencyCode, activeGlobalCountry.locale)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-mono uppercase text-zinc-500">PDF / Invoice</div>
                      <div
                        dir="ltr"
                        data-testid="currency-pdf-preview"
                        className="font-mono font-bold text-[#09090B] mt-0.5 tabular-nums text-start"
                      >
                        {formatPdfMoney(1250.5, activeCurrencyCode)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-mono uppercase text-zinc-500">Decimal Places</div>
                      <div className="font-mono font-bold text-[#09090B] mt-0.5">
                        {activeCurrencyMeta.decimals} decimals
                      </div>
                    </div>
                  </div>
                  <p className="text-[11px] text-zinc-500 pt-2 border-t border-[#E4E4E7]">
                    Historical receipts, quotes, expenses, and GRNs permanently lock their original currency and tax mode so changing currency later never alters past records.
                  </p>
                </div>
              </div>
            </div>

            {/* Row 2: Flexible Tax Configuration & Document/Payment Preferences */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Flexible Tax Configuration Card (7 cols) */}
              <div className="lg:col-span-7 bg-white rounded-xl border border-[#E4E4E7] p-5 space-y-5">
                <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#E4E4E7]">
                  <div>
                    <h2 className="text-base font-bold text-[#09090B]">
                      Flexible Tax Configuration
                    </h2>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      Configure tax-inclusive vs. tax-exclusive checkout, custom labels, registration ID, and multi-component splits.
                    </p>
                  </div>
                  <span className="font-mono text-xs font-bold text-[#09090B] tabular-nums shrink-0">
                    {sampleTaxPreview.effectiveRatePercent}% Total
                  </span>
                </div>

                {/* Tax Inclusive vs Tax Exclusive Segmented Toggle */}
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-2">
                    Pricing &amp; Checkout Tax Mode
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-1 bg-[#F7F7F5] rounded-xl border border-[#E4E4E7]">
                    <button
                      type="button"
                      data-testid="tax-mode-inclusive-btn"
                      onClick={() => updateBusinessLocale({ taxMode: 'inclusive' })}
                      className={`py-2.5 px-3 rounded-lg text-xs font-semibold text-left transition-colors cursor-pointer ${
                        currentTaxMode === 'inclusive'
                          ? 'bg-[#09090B] text-white'
                          : 'text-zinc-600 hover:text-[#09090B]'
                      }`}
                    >
                      <div>Prices Include Tax (Tax-Inclusive)</div>
                      <div
                        className={`text-[11px] font-normal mt-0.5 ${
                          currentTaxMode === 'inclusive' ? 'text-zinc-300' : 'text-zinc-500'
                        }`}
                      >
                        Tax is extracted from shelf price (UK, EU, AU, UAE)
                      </div>
                    </button>
                    <button
                      type="button"
                      data-testid="tax-mode-exclusive-btn"
                      onClick={() => updateBusinessLocale({ taxMode: 'exclusive' })}
                      className={`py-2.5 px-3 rounded-lg text-xs font-semibold text-left transition-colors cursor-pointer ${
                        currentTaxMode === 'exclusive'
                          ? 'bg-[#09090B] text-white'
                          : 'text-zinc-600 hover:text-[#09090B]'
                      }`}
                    >
                      <div>Add Tax at Checkout (Tax-Exclusive)</div>
                      <div
                        className={`text-[11px] font-normal mt-0.5 ${
                          currentTaxMode === 'exclusive' ? 'text-zinc-300' : 'text-zinc-500'
                        }`}
                      >
                        Tax is added on top at checkout (US, CA, NG, KE)
                      </div>
                    </button>
                  </div>
                </div>

                {/* Tax Name, Rate %, Registration Number */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                      Tax Name
                    </label>
                    <input
                      type="text"
                      data-testid="tax-name-input"
                      value={currentTaxLabel}
                      onChange={(e) => updateBusinessLocale({ taxLabel: e.target.value })}
                      placeholder="VAT, GST, Sales Tax"
                      className="w-full h-10 px-3 rounded-lg border border-[#E4E4E7] bg-white text-sm text-[#09090B] focus:outline-none focus:border-[#09090B]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                      Standard Rate (%)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      max="100"
                      data-testid="tax-rate-input"
                      disabled={activeTaxComponents.length > 0}
                      value={
                        activeTaxComponents.length > 0
                          ? sampleTaxPreview.effectiveRatePercent
                          : activeBusiness.taxRatePercent ?? activeGlobalCountry.defaultTaxRate
                      }
                      onChange={(e) =>
                        updateBusinessLocale({
                          taxRatePercent: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="w-full h-10 px-3 rounded-lg border border-[#E4E4E7] bg-white disabled:bg-[#F7F7F5] disabled:text-zinc-500 font-mono text-sm text-[#09090B] focus:outline-none focus:border-[#09090B]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                      {currentTaxIdLabel}
                    </label>
                    <input
                      type="text"
                      data-testid="tax-reg-number-input"
                      value={activeBusiness.taxRegistrationNumber || ''}
                      onChange={(e) =>
                        updateBusinessLocale({ taxRegistrationNumber: e.target.value })
                      }
                      placeholder={`Enter ${currentTaxIdLabel}`}
                      className="w-full h-10 px-3 rounded-lg border border-[#E4E4E7] bg-white font-mono text-sm text-[#09090B] focus:outline-none focus:border-[#09090B]"
                    />
                  </div>
                </div>

                {/* Multi-Component Tax Split Builder */}
                <div className="pt-4 border-t border-[#E4E4E7] space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-xs font-bold text-[#09090B]">
                        Multi-Component Tax Split (Optional)
                      </h3>
                      <p className="text-[11px] text-zinc-500">
                        Split combined tax across jurisdictions (e.g. State Tax 6% + City Tax 2.25%, or CGST 9% + SGST 9%).
                      </p>
                    </div>
                  </div>

                  {activeTaxComponents.length > 0 && (
                    <div className="space-y-2" data-testid="tax-components-list">
                      {activeTaxComponents.map((comp) => (
                        <div
                          key={comp.id}
                          className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5]"
                        >
                          <div className="flex items-center gap-2 text-xs">
                            <span className="font-semibold text-[#09090B]">{comp.name}</span>
                            <span className="text-zinc-400">·</span>
                            <span className="font-mono font-bold text-[#2563EB]">
                              {comp.ratePercent}%
                            </span>
                          </div>
                          <button
                            type="button"
                            aria-label={`Remove ${comp.name}`}
                            onClick={() => handleRemoveTaxComponent(comp.id)}
                            className="text-zinc-400 hover:text-[#E11D48] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <form onSubmit={handleAddTaxComponent} className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                    <input
                      type="text"
                      data-testid="new-tax-comp-name"
                      value={newTaxCompName}
                      onChange={(e) => setNewTaxCompName(e.target.value)}
                      placeholder="Component name (e.g. State Tax)"
                      className="flex-1 min-w-[160px] h-9 px-3 rounded-lg border border-[#E4E4E7] bg-white text-xs text-[#09090B] focus:outline-none focus:border-[#09090B]"
                    />
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      data-testid="new-tax-comp-rate"
                      value={newTaxCompRate}
                      onChange={(e) => setNewTaxCompRate(e.target.value)}
                      placeholder="Rate %"
                      className="w-24 h-9 px-3 rounded-lg border border-[#E4E4E7] bg-white font-mono text-xs text-[#09090B] focus:outline-none focus:border-[#09090B]"
                    />
                    <button
                      type="submit"
                      data-testid="add-tax-comp-btn"
                      className="h-9 px-3 rounded-lg bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Split</span>
                    </button>
                  </form>
                </div>

                {/* Live Receipt Tax Preview */}
                <div className="rounded-xl border border-[#E4E4E7] bg-[#F7F7F5]/60 p-3.5 text-xs space-y-1.5">
                  <div className="flex items-center justify-between text-zinc-500">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#09090B]">
                      <Receipt className="w-3.5 h-3.5 text-zinc-500" />
                      Live Receipt Tax Breakdown Preview
                    </span>
                    <span className="font-mono text-[11px] uppercase">
                      {currentTaxMode === 'inclusive' ? 'Tax-Inclusive' : 'Tax-Exclusive'}
                    </span>
                  </div>
                  <div className="flex justify-between pt-1">
                    <span className="text-zinc-600">Net Subtotal</span>
                    <span className="font-mono tabular-nums text-[#09090B]">
                      {formatMoney(sampleTaxPreview.netSubtotal, activeCurrencyCode, activeGlobalCountry.locale)}
                    </span>
                  </div>
                  {sampleTaxPreview.components.length > 0 ? (
                    sampleTaxPreview.components.map((c) => (
                      <div key={c.id} className="flex justify-between text-zinc-600">
                        <span>
                          {c.name} ({c.ratePercent}%)
                        </span>
                        <span className="font-mono tabular-nums text-[#09090B]">
                          {formatMoney(c.amount, activeCurrencyCode, activeGlobalCountry.locale)}
                        </span>
                      </div>
                    ))
                  ) : (
                    <div className="flex justify-between text-zinc-600">
                      <span>
                        {currentTaxLabel} ({sampleTaxPreview.effectiveRatePercent}%)
                      </span>
                      <span className="font-mono tabular-nums text-[#09090B]">
                        {formatMoney(sampleTaxPreview.taxAmount, activeCurrencyCode, activeGlobalCountry.locale)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between pt-1.5 border-t border-[#E4E4E7] font-bold text-[#09090B]">
                    <span>Checkout Total</span>
                    <span className="font-mono tabular-nums text-[#10B981]">
                      {formatMoney(sampleTaxPreview.totalAmount, activeCurrencyCode, activeGlobalCountry.locale)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Document Format & Local Payment Labels Card (5 cols) */}
              <div className="lg:col-span-5 bg-white rounded-xl border border-[#E4E4E7] p-5 space-y-5">
                <div className="pb-3 border-b border-[#E4E4E7]">
                  <h2 className="text-base font-bold text-[#09090B]">
                    Receipts, Paper &amp; Payment Labels
                  </h2>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    Controls A4 / US Letter PDFs, date formatting, and cashier tender buttons.
                  </p>
                </div>

                {/* Date Format */}
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                    Date Format
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD'] as DateFormatStyle[]).map((fmt) => (
                      <button
                        key={fmt}
                        type="button"
                        onClick={() => updateBusinessLocale({ dateFormat: fmt })}
                        className={`py-2 px-2.5 rounded-lg border font-mono text-xs font-semibold cursor-pointer transition-colors ${
                          currentDateFormat === fmt
                            ? 'bg-[#09090B] border-[#09090B] text-white'
                            : 'bg-white border-[#E4E4E7] text-zinc-700 hover:bg-[#F7F7F5]'
                        }`}
                      >
                        {fmt}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Paper Size */}
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                    PDF Invoice &amp; Waybill Paper Size
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { id: 'A4' as PaperSizeFormat, label: 'A4 (210 × 297 mm)', sub: 'Global Standard' },
                      { id: 'LETTER' as PaperSizeFormat, label: 'US Letter (8.5 × 11 in)', sub: 'North America' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => updateBusinessLocale({ paperSize: opt.id })}
                        className={`p-2.5 rounded-lg border text-left cursor-pointer transition-colors ${
                          currentPaperSize === opt.id
                            ? 'bg-[#09090B] border-[#09090B] text-white'
                            : 'bg-white border-[#E4E4E7] text-zinc-700 hover:bg-[#F7F7F5]'
                        }`}
                      >
                        <div className="text-xs font-semibold">{opt.label}</div>
                        <div
                          className={`text-[10px] mt-0.5 ${
                            currentPaperSize === opt.id ? 'text-zinc-300' : 'text-zinc-500'
                          }`}
                        >
                          {opt.sub}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Local Checkout Payment Labels */}
                <div className="pt-3 border-t border-[#E4E4E7] space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700">
                      Local Payment Labels (POS &amp; Receipts)
                    </label>
                    <p className="text-[11px] text-zinc-500 mt-0.5">
                      Matched to {activeGlobalCountry.name}. Add or remove tender labels used by cashiers.
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {currentPaymentLabels.map((label) => (
                      <span
                        key={label}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] text-xs font-medium text-[#09090B]"
                      >
                        <span>{label}</span>
                        {currentPaymentLabels.length > 1 && (
                          <button
                            type="button"
                            aria-label={`Remove ${label}`}
                            onClick={() => handleRemovePaymentLabel(label)}
                            className="text-zinc-400 hover:text-[#E11D48] cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </span>
                    ))}
                  </div>

                  <form onSubmit={handleAddPaymentLabel} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={newPaymentLabel}
                      onChange={(e) => setNewPaymentLabel(e.target.value)}
                      placeholder="e.g. Pix, UPI, M-Pesa, Faster Payments"
                      className="flex-1 h-9 px-3 rounded-lg border border-[#E4E4E7] bg-white text-xs text-[#09090B] focus:outline-none focus:border-[#09090B]"
                    />
                    <button
                      type="submit"
                      className="h-9 px-3 rounded-lg border border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] text-xs font-semibold text-[#09090B] cursor-pointer shrink-0"
                    >
                      Add Label
                    </button>
                  </form>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: BUSINESS RULES & POLICIES */}
        {activeTab === 'rules_policies' && <BusinessRulesPoliciesPanel />}

        {/* Subtle Footer Promo when running in B2B Invoicing & Trade Only mode */}
        {workspaceMode === 'b2b_invoicing_only' && (
          <div
            data-testid="b2b-only-pos-footer-promo"
            className="mt-4 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
          >
            <div className="flex items-center gap-2.5 text-xs text-zinc-600 dark:text-zinc-300">
              <MonitorSmartphone className="w-4 h-4 text-[#2563EB] shrink-0" />
              <span className="font-medium text-[#09090B] dark:text-white">
                Need a counter cash register? Switch to Full TradeOS in 1 click
              </span>
              <span className="hidden md:inline text-zinc-400">
                — Your products, customers, and books are already synced.
              </span>
            </div>
            <button
              type="button"
              data-testid="b2b-footer-switch-full-tradeos-btn"
              onClick={() => setBusinessWorkspaceMode('pos_and_b2b')}
              className="px-3.5 py-1.5 rounded-lg bg-[#09090B] dark:bg-white hover:bg-zinc-800 dark:hover:bg-zinc-200 text-white dark:text-[#09090B] text-xs font-semibold transition-colors cursor-pointer shrink-0 self-start sm:self-auto"
            >
              Switch to Full TradeOS
            </button>
          </div>
        )}
      </div>

      {/* Slide-Over Modal: Add / Edit Branch */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex justify-end">
          <div className="w-full max-w-md bg-white h-full border-s border-[#E4E4E7] shadow-2xl flex flex-col">
            <div className="px-6 py-4 border-b border-[#E4E4E7] flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-[#09090B]">
                  {editingBranch ? 'Edit Branch' : 'Add Branch'}
                </h2>
                <p className="text-xs text-zinc-500 mt-0.5">{activeBusiness.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="w-8 h-8 rounded-lg border border-[#E4E4E7] flex items-center justify-center text-zinc-500 hover:text-[#09090B] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveBranch} className="flex-1 overflow-y-auto p-6 space-y-4">
              {formError && (
                <div className="p-3 rounded-lg bg-[#E11D48]/10 border border-[#E11D48]/30 text-xs font-medium text-[#E11D48]">
                  {formError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Branch Name
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="e.g. Surulere Flagship Store"
                  className="w-full h-10 px-3 rounded-lg border border-[#E4E4E7] text-sm focus:outline-none focus:border-[#09090B]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Shop Address
                </label>
                <input
                  type="text"
                  required
                  value={form.address}
                  onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                  placeholder="Street address, city, state"
                  className="w-full h-10 px-3 rounded-lg border border-[#E4E4E7] text-sm focus:outline-none focus:border-[#09090B]"
                />
              </div>

              <div className="pt-2 border-t border-[#E4E4E7]">
                <div className="text-xs font-semibold uppercase tracking-wide text-zinc-400 mb-3">
                  Branch Manager Details
                </div>
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                      Manager Full Name
                    </label>
                    <input
                      type="text"
                      required
                      value={form.managerName}
                      onChange={(e) => setForm((f) => ({ ...f, managerName: e.target.value }))}
                      placeholder="e.g. Chinedu Okafor"
                      className="w-full h-10 px-3 rounded-lg border border-[#E4E4E7] text-sm focus:outline-none focus:border-[#09090B]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                      Manager Phone
                    </label>
                    <input
                      type="tel"
                      required
                      value={form.managerPhone}
                      onChange={(e) => setForm((f) => ({ ...f, managerPhone: e.target.value }))}
                      placeholder="+234 803 000 0000"
                      className="w-full h-10 px-3 rounded-lg border border-[#E4E4E7] text-sm font-mono focus:outline-none focus:border-[#09090B]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                      Manager Email
                    </label>
                    <input
                      type="email"
                      value={form.managerEmail}
                      onChange={(e) => setForm((f) => ({ ...f, managerEmail: e.target.value }))}
                      placeholder={`manager@${activeBusiness.domain}`}
                      className="w-full h-10 px-3 rounded-lg border border-[#E4E4E7] text-sm focus:outline-none focus:border-[#09090B]"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#E4E4E7]">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                    Daily Sales Target
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={form.dailyTarget}
                    onChange={(e) => setForm((f) => ({ ...f, dailyTarget: e.target.value }))}
                    className="w-full h-10 px-3 rounded-lg border border-[#E4E4E7] text-sm font-mono focus:outline-none focus:border-[#09090B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                    POS Terminals
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="25"
                    value={form.terminalsCount}
                    onChange={(e) => setForm((f) => ({ ...f, terminalsCount: e.target.value }))}
                    className="w-full h-10 px-3 rounded-lg border border-[#E4E4E7] text-sm font-mono focus:outline-none focus:border-[#09090B]"
                  />
                </div>
              </div>

              <div className="pt-4 border-t border-[#E4E4E7] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="px-4 py-2 rounded-lg border border-[#E4E4E7] bg-white text-sm font-semibold text-zinc-700 hover:bg-[#F7F7F5] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-[#09090B] hover:bg-zinc-800 text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
                >
                  {saving ? 'Saving...' : editingBranch ? 'Save Changes' : 'Create Branch'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {branchPendingDelete && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-xl border border-[#E4E4E7] shadow-2xl p-6 space-y-4">
            <div>
              <h3 className="text-base font-bold text-[#09090B]">Delete Branch?</h3>
              <p className="text-sm text-zinc-600 mt-1.5">
                Are you sure you want to remove{' '}
                <span className="font-semibold text-[#09090B]">{branchPendingDelete.name}</span>{' '}
                from {activeBusiness.name}? This removes the branch from your active locations list.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setBranchPendingDelete(null)}
                className="px-4 py-2 rounded-lg border border-[#E4E4E7] bg-white text-sm font-semibold text-zinc-700 hover:bg-[#F7F7F5] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-lg bg-[#E11D48] hover:bg-rose-700 text-white text-sm font-semibold cursor-pointer"
              >
                Delete Branch
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
