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
import type {
  BankAccount,
  Branch,
  BusinessTaxComponent,
  BusinessVerticalType,
  POSTerminalProvider,
} from '../types/paysync';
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
  NIGERIAN_CBN_BANKS,
  findCbnBankByCodeOrName,
  isValidNubanDigits,
} from '../utils/mbiteNubanPayoutLogic';
import { resolveEmployeeNubanSandboxPreview } from '../utils/hrPayrollLogic';
import {
  Building2,
  Check,
  CheckCircle2,
  CreditCard,
  Edit3,
  FileCheck2,
  Globe,
  Landmark,
  Languages,
  Loader2,
  Mail,
  MapPin,
  MonitorSmartphone,
  Phone,
  Plus,
  Power,
  Receipt,
  Save,
  ShieldCheck,
  Store,
  Tag,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { BusinessRulesPoliciesPanel } from './BusinessRulesPoliciesPanel';
import { MbiteStorefrontConnectionCard } from './MbiteStorefrontConnectionCard';

type WorkspaceTab =
  | 'branches'
  | 'company_profile'
  | 'business_type'
  | 'categories_brands'
  | 'region_currency_tax'
  | 'rules_policies';

const POS_PROVIDER_OPTIONS: POSTerminalProvider[] = [
  'Moniepoint',
  'OPay',
  'Paystack',
  'GTBank',
  'PalmPay',
  'Traditional Bank POS',
  'Stripe Terminal',
  'Other',
];

interface DraftBranchBankAccount {
  tempId: string;
  label: string;
  bankCode: string;
  bankName: string;
  accountNumber: string;
  accountName: string;
  isDefaultForTransfers: boolean;
  nubanVerified: boolean;
}

interface DraftBranchPosTerminal {
  tempId: string;
  label: string;
  terminalId: string;
  provider: POSTerminalProvider;
  settlementBankRef: string;
}

interface BranchFormState {
  name: string;
  code: string;
  cityState: string;
  address: string;
  managerName: string;
  managerPhone: string;
  managerEmail: string;
  dailyTarget: string;
  terminalsCount: string;
  isActive: boolean;
}

const EMPTY_FORM: BranchFormState = {
  name: '',
  code: '',
  cityState: '',
  address: '',
  managerName: '',
  managerPhone: '',
  managerEmail: '',
  dailyTarget: '2000000',
  terminalsCount: '2',
  isActive: true,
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
    updateBusinessProfile,
    staffMembers,
    bankAccounts,
    posTerminals,
    addBankAccount,
    setDefaultTransferBankAccount,
    toggleBankAccountActive,
    deleteBankAccount,
    addPosTerminal,
    togglePosTerminalActive,
    deletePosTerminal,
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
      if (window.location.hash === '#company-profile') return 'company_profile';
    }
    return 'branches';
  });

  useEffect(() => {
    const syncHash = () => {
      if (window.location.hash === '#rules-policies') {
        setActiveTab('rules_policies');
      } else if (window.location.hash === '#region-tax') {
        setActiveTab('region_currency_tax');
      } else if (window.location.hash === '#company-profile') {
        setActiveTab('company_profile');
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

  // Company Profile & Compliance Data form state (synced with activeBusiness)
  const [companyForm, setCompanyForm] = useState({
    legalName: activeBusiness.legalName || activeBusiness.name,
    tradingName: activeBusiness.tradingName || activeBusiness.name,
    cacNumber: activeBusiness.cacNumber || '',
    taxRegistrationNumber: activeBusiness.taxRegistrationNumber || '',
    primaryEmail: activeBusiness.primaryEmail || `ops@${activeBusiness.domain}`,
    primaryPhone: activeBusiness.primaryPhone || '',
    headOfficeAddress: activeBusiness.headOfficeAddress || '',
    currencyCode: activeBusiness.currencyCode || 'NGN',
    taxRatePercent: String(activeBusiness.taxRatePercent ?? 7.5),
    receiptHeaderNote: activeBusiness.receiptHeaderNote || '',
    receiptFooterNote: activeBusiness.receiptFooterNote || '',
  });
  const [companySavedFlash, setCompanySavedFlash] = useState(false);

  useEffect(() => {
    setCompanyForm({
      legalName: activeBusiness.legalName || activeBusiness.name,
      tradingName: activeBusiness.tradingName || activeBusiness.name,
      cacNumber: activeBusiness.cacNumber || '',
      taxRegistrationNumber: activeBusiness.taxRegistrationNumber || '',
      primaryEmail: activeBusiness.primaryEmail || `ops@${activeBusiness.domain}`,
      primaryPhone: activeBusiness.primaryPhone || '',
      headOfficeAddress: activeBusiness.headOfficeAddress || '',
      currencyCode: activeBusiness.currencyCode || 'NGN',
      taxRatePercent: String(activeBusiness.taxRatePercent ?? 7.5),
      receiptHeaderNote: activeBusiness.receiptHeaderNote || '',
      receiptFooterNote: activeBusiness.receiptFooterNote || '',
    });
  }, [activeBusiness.id]);

  const handleSaveCompanyProfile = (e: React.FormEvent) => {
    e.preventDefault();
    updateBusinessProfile({
      legalName: companyForm.legalName,
      tradingName: companyForm.tradingName,
      name: companyForm.tradingName || companyForm.legalName,
      cacNumber: companyForm.cacNumber,
      taxRegistrationNumber: companyForm.taxRegistrationNumber,
      primaryEmail: companyForm.primaryEmail,
      primaryPhone: companyForm.primaryPhone,
      headOfficeAddress: companyForm.headOfficeAddress,
      currencyCode: companyForm.currencyCode,
      taxRatePercent: Math.max(0, Number(companyForm.taxRatePercent) || 0),
      receiptHeaderNote: companyForm.receiptHeaderNote,
      receiptFooterNote: companyForm.receiptFooterNote,
    });
    setCompanySavedFlash(true);
    setTimeout(() => setCompanySavedFlash(false), 3000);
  };

  // Slide-over drawer for Add / Edit Branch + Bank Accounts + POS Terminals
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingBranch, setEditingBranch] = useState<Branch | null>(null);
  const [form, setForm] = useState<BranchFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Draft / Inline Bank Account form inside Branch Drawer
  const [draftBranchBanks, setDraftBranchBanks] = useState<DraftBranchBankAccount[]>([]);
  const [draftBranchTerminals, setDraftBranchTerminals] = useState<DraftBranchPosTerminal[]>([]);
  const [newBankLabel, setNewBankLabel] = useState('');
  const [newBankCode, setNewBankCode] = useState('058');
  const [newBankAccountNumber, setNewBankAccountNumber] = useState('');
  const [newBankAccountName, setNewBankAccountName] = useState('');
  const [newBankDefault, setNewBankDefault] = useState(true);
  const [resolvingBranchNuban, setResolvingBranchNuban] = useState(false);
  const [branchNubanVerified, setBranchNubanVerified] = useState(false);
  const [branchNubanError, setBranchNubanError] = useState<string | null>(null);

  // Inline Physical POS Terminal form inside Branch Drawer
  const [newTermLabel, setNewTermLabel] = useState('');
  const [newTermId, setNewTermId] = useState('');
  const [newTermProvider, setNewTermProvider] = useState<POSTerminalProvider>('Moniepoint');
  const [newTermSettlementBankId, setNewTermSettlementBankId] = useState('');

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

  const resetBranchBankAndTerminalInputs = () => {
    setNewBankLabel('');
    setNewBankCode('058');
    setNewBankAccountNumber('');
    setNewBankAccountName('');
    setNewBankDefault(false);
    setBranchNubanVerified(false);
    setBranchNubanError(null);
    setResolvingBranchNuban(false);
    setNewTermLabel('');
    setNewTermId('');
    setNewTermProvider('Moniepoint');
    setNewTermSettlementBankId('');
  };

  // Auto-resolve 10-digit NUBAN inside Branch Bank Account setup
  useEffect(() => {
    const cleanDigits = newBankAccountNumber.replace(/\D/g, '');
    if (cleanDigits.length !== 10) {
      setBranchNubanVerified(false);
      setBranchNubanError(null);
      return;
    }
    let cancelled = false;
    setResolvingBranchNuban(true);
    setBranchNubanError(null);

    const resolveAccount = async () => {
      try {
        const res = await fetch('/api/mbite/payouts/resolve-nuban', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            accountNumber: cleanDigits,
            bankCode: newBankCode,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          if (!cancelled && data?.accountName) {
            setNewBankAccountName(String(data.accountName));
            setBranchNubanVerified(true);
            setResolvingBranchNuban(false);
            return;
          }
        }
      } catch {
        // Fallback to instant sandbox preview
      }
      if (cancelled) return;
      const preview = resolveEmployeeNubanSandboxPreview({
        bankCodeOrName: newBankCode,
        accountNumber: cleanDigits,
        employeeName: activeBusiness.legalName || activeBusiness.name,
      });
      if (preview.ok) {
        setNewBankAccountName(preview.accountName);
        setBranchNubanVerified(true);
        setBranchNubanError(null);
      } else {
        setBranchNubanVerified(false);
        setBranchNubanError(preview.error || 'Could not resolve NUBAN account.');
      }
      setResolvingBranchNuban(false);
    };

    resolveAccount();
    return () => {
      cancelled = true;
    };
  }, [newBankAccountNumber, newBankCode, activeBusiness.legalName, activeBusiness.name]);

  const activeStaffCandidates = staffMembers.filter(
    (s) =>
      (s.status === 'active' || s.status === 'on_leave') &&
      s.role !== 'sales_agent' &&
      s.role !== 'paysyncos_internal_admin'
  );

  const openAddDrawer = () => {
    setEditingBranch(null);
    setForm(EMPTY_FORM);
    setDraftBranchBanks([]);
    setDraftBranchTerminals([]);
    resetBranchBankAndTerminalInputs();
    setNewBankDefault(true);
    setFormError(null);
    setDrawerOpen(true);
  };

  const openEditDrawer = (branch: Branch) => {
    setEditingBranch(branch);
    setForm({
      name: branch.name,
      code: branch.code || '',
      cityState: branch.cityState || '',
      address: branch.address,
      managerName: branch.managerName,
      managerPhone: branch.managerPhone || branch.phone,
      managerEmail:
        branch.managerEmail ||
        buildBusinessDomainEmail(branch.managerName, activeBusiness.domain),
      dailyTarget: String(branch.dailyTarget || 1500000),
      terminalsCount: String(branch.terminalsCount || 1),
      isActive: branch.isActive !== false,
    });
    setDraftBranchBanks([]);
    setDraftBranchTerminals([]);
    resetBranchBankAndTerminalInputs();
    const existingBranchBanks = bankAccounts.filter((b) => b.branchId === branch.id);
    setNewTermSettlementBankId(existingBranchBanks[0]?.id || '');
    setFormError(null);
    setDrawerOpen(true);
  };

  const handleAddBranchBankInline = () => {
    const cleanDigits = newBankAccountNumber.replace(/\D/g, '');
    if (!isValidNubanDigits(cleanDigits) || !newBankAccountName.trim()) {
      setBranchNubanError('Enter a valid 10-digit NUBAN and confirm account name.');
      return;
    }
    const matchedBank = findCbnBankByCodeOrName(newBankCode) || NIGERIAN_CBN_BANKS[0];
    const label = newBankLabel.trim() || `${matchedBank.shortName} Counter`;

    if (editingBranch) {
      const created = addBankAccount({
        branchId: editingBranch.id,
        label,
        bankName: matchedBank.name,
        accountNumber: cleanDigits,
        accountName: newBankAccountName.trim(),
        currencyCode: activeCurrencyCode,
        isDefaultForTransfers:
          newBankDefault ||
          bankAccounts.filter((b) => b.branchId === editingBranch.id).length === 0,
        active: true,
      });
      if (!newTermSettlementBankId) setNewTermSettlementBankId(created.id);
    } else {
      const tempId = `draft-bank-${Date.now()}`;
      setDraftBranchBanks((prev) => {
        const shouldDefault = newBankDefault || prev.length === 0;
        const normalized = shouldDefault
          ? prev.map((b) => ({ ...b, isDefaultForTransfers: false }))
          : prev;
        return [
          ...normalized,
          {
            tempId,
            label,
            bankCode: matchedBank.code,
            bankName: matchedBank.name,
            accountNumber: cleanDigits,
            accountName: newBankAccountName.trim(),
            isDefaultForTransfers: shouldDefault,
            nubanVerified: branchNubanVerified,
          },
        ];
      });
      if (!newTermSettlementBankId) setNewTermSettlementBankId(tempId);
    }
    resetBranchBankAndTerminalInputs();
  };

  const handleAddBranchTerminalInline = () => {
    if (!newTermLabel.trim() || !newTermId.trim()) return;
    if (editingBranch) {
      const branchBanks = bankAccounts.filter((b) => b.branchId === editingBranch.id);
      const linkedBankId =
        newTermSettlementBankId ||
        branchBanks.find((b) => b.isDefaultForTransfers)?.id ||
        branchBanks[0]?.id;
      addPosTerminal({
        branchId: editingBranch.id,
        label: newTermLabel.trim(),
        terminalId: newTermId.trim().toUpperCase(),
        provider: newTermProvider,
        settlementBankAccountId: linkedBankId,
        active: true,
      });
      const currentCount = posTerminals.filter((t) => t.branchId === editingBranch.id).length + 1;
      setForm((prev) => ({
        ...prev,
        terminalsCount: String(Math.max(Number(prev.terminalsCount) || 1, currentCount)),
      }));
    } else {
      const tempId = `draft-term-${Date.now()}`;
      setDraftBranchTerminals((prev) => {
        const next = [
          ...prev,
          {
            tempId,
            label: newTermLabel.trim(),
            terminalId: newTermId.trim().toUpperCase(),
            provider: newTermProvider,
            settlementBankRef: newTermSettlementBankId || draftBranchBanks[0]?.tempId || '',
          },
        ];
        setForm((f) => ({
          ...f,
          terminalsCount: String(Math.max(Number(f.terminalsCount) || 1, next.length)),
        }));
        return next;
      });
    }
    setNewTermLabel('');
    setNewTermId('');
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
          code: form.code.trim().toUpperCase() || editingBranch.code,
          cityState: form.cityState.trim(),
          address: form.address.trim(),
          managerName: form.managerName.trim(),
          managerPhone: form.managerPhone.trim(),
          managerEmail: cleanEmail,
          dailyTarget: parsedTarget,
          terminalsCount: parsedTerminals,
          isActive: form.isActive,
        });
      } else {
        const createdBranch = await addBranch({
          name: form.name.trim(),
          code: form.code.trim().toUpperCase() || undefined,
          cityState: form.cityState.trim() || undefined,
          address: form.address.trim(),
          managerName: form.managerName.trim(),
          managerPhone: form.managerPhone.trim(),
          managerEmail: cleanEmail,
          dailyTarget: parsedTarget,
          terminalsCount: Math.max(parsedTerminals, draftBranchTerminals.length || 1),
          isActive: form.isActive,
        });

        const bankIdMap = new Map<string, string>();
        for (const draftBank of draftBranchBanks) {
          const createdBank = addBankAccount({
            branchId: createdBranch.id,
            label: draftBank.label,
            bankName: draftBank.bankName,
            accountNumber: draftBank.accountNumber,
            accountName: draftBank.accountName,
            currencyCode: activeCurrencyCode,
            isDefaultForTransfers: draftBank.isDefaultForTransfers,
            active: true,
          });
          bankIdMap.set(draftBank.tempId, createdBank.id);
        }

        for (const draftTerm of draftBranchTerminals) {
          addPosTerminal({
            branchId: createdBranch.id,
            label: draftTerm.label,
            terminalId: draftTerm.terminalId,
            provider: draftTerm.provider,
            settlementBankAccountId:
              bankIdMap.get(draftTerm.settlementBankRef) ||
              Array.from(bankIdMap.values())[0] ||
              '',
            active: true,
          });
        }
      }
      setDrawerOpen(false);
      setEditingBranch(null);
      setForm(EMPTY_FORM);
      setDraftBranchBanks([]);
      setDraftBranchTerminals([]);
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

        {/* Horizontal Tabs */}
        <div className="border-b border-[#E4E4E7] dark:border-[#27272A] flex items-center gap-1 overflow-x-auto">
          <button
            type="button"
            data-testid="tab-branches-managers"
            onClick={() => setActiveTab('branches')}
            className={`-mb-px px-4 py-2.5 text-sm font-semibold border-b-2 whitespace-nowrap cursor-pointer ${
              activeTab === 'branches'
                ? 'border-[#09090B] dark:border-white text-[#09090B] dark:text-white'
                : 'border-transparent text-zinc-500 hover:text-[#09090B] dark:hover:text-white'
            }`}
          >
            {t('workspace.tab.branches')}
            <span dir="ltr" className="ms-2 font-mono text-xs text-zinc-400">{branches.length}</span>
          </button>

          <button
            type="button"
            data-testid="tab-company-profile"
            onClick={() => setActiveTab('company_profile')}
            className={`-mb-px px-4 py-2.5 text-sm font-semibold border-b-2 whitespace-nowrap cursor-pointer ${
              activeTab === 'company_profile'
                ? 'border-[#09090B] dark:border-white text-[#09090B] dark:text-white'
                : 'border-transparent text-zinc-500 hover:text-[#09090B] dark:hover:text-white'
            }`}
          >
            Company &amp; Compliance
          </button>

          <button
            type="button"
            data-testid="tab-business-type"
            onClick={() => setActiveTab('business_type')}
            className={`-mb-px px-4 py-2.5 text-sm font-semibold border-b-2 whitespace-nowrap cursor-pointer ${
              activeTab === 'business_type'
                ? 'border-[#09090B] dark:border-white text-[#09090B] dark:text-white'
                : 'border-transparent text-zinc-500 hover:text-[#09090B] dark:hover:text-white'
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
                ? 'border-[#09090B] dark:border-white text-[#09090B] dark:text-white'
                : 'border-transparent text-zinc-500 hover:text-[#09090B] dark:hover:text-white'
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
                ? 'border-[#09090B] dark:border-white text-[#09090B] dark:text-white'
                : 'border-transparent text-zinc-500 hover:text-[#09090B] dark:hover:text-white'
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
                ? 'border-[#09090B] dark:border-white text-[#09090B] dark:text-white'
                : 'border-transparent text-zinc-500 hover:text-[#09090B] dark:hover:text-white'
            }`}
          >
            Rules &amp; Policies
          </button>
        </div>

        {/* TAB 1: BRANCHES & MANAGERS */}
        {activeTab === 'branches' && (
          <div className="space-y-4">
            {/* Compact Company Legal & Tax Identity Strip */}
            <div
              data-testid="company-identity-summary-strip"
              className="bg-white dark:bg-[#111113] rounded-xl border border-[#E4E4E7] dark:border-[#27272A] px-4 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3"
            >
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs">
                <div>
                  <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400 block">
                    Legal Entity
                  </span>
                  <span className="font-bold text-[#09090B] dark:text-white">
                    {activeBusiness.legalName || activeBusiness.name}
                  </span>
                </div>
                <div>
                  <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400 block">
                    CAC / RC No.
                  </span>
                  <span className="font-mono font-semibold text-[#09090B] dark:text-zinc-200">
                    {activeBusiness.cacNumber || 'Not set'}
                  </span>
                </div>
                <div>
                  <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400 block">
                    Federal TIN
                  </span>
                  <span className="font-mono font-semibold text-[#09090B] dark:text-zinc-200">
                    {activeBusiness.taxRegistrationNumber || 'Not set'}
                  </span>
                </div>
                <div>
                  <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400 block">
                    Default VAT / Currency
                  </span>
                  <span className="font-mono font-semibold text-[#10B981]">
                    {activeCurrencyCode} · {activeBusiness.taxRatePercent ?? 7.5}%
                  </span>
                </div>
              </div>
              <button
                type="button"
                data-testid="edit-company-profile-shortcut-btn"
                onClick={() => setActiveTab('company_profile')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-zinc-900 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 text-xs font-semibold text-[#09090B] dark:text-white cursor-pointer shrink-0 self-start md:self-auto"
              >
                <FileCheck2 className="w-3.5 h-3.5 text-[#2563EB]" />
                <span>Edit Company &amp; Compliance</span>
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4" data-testid="branches-card-grid">
              {branches.map((branch) => {
                const isSelected = activeBranchId === branch.id;
                const isBranchActive = branch.isActive !== false;
                const canDelete = branches.length > 1;
                const branchBankList = bankAccounts.filter((b) => b.branchId === branch.id);
                const branchPosList = posTerminals.filter((t) => t.branchId === branch.id);

                return (
                  <div
                    key={branch.id}
                    data-testid={`branch-card-${branch.id}`}
                    className={`bg-white dark:bg-[#111113] rounded-xl border p-5 flex flex-col justify-between gap-4 transition-colors ${
                      isSelected
                        ? 'border-[#10B981]/60'
                        : 'border-[#E4E4E7] dark:border-[#27272A]'
                    }`}
                  >
                    <div className="space-y-4">
                      {/* Card Top Row */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center flex-wrap gap-2">
                            <h2 className="text-base font-bold text-[#09090B] dark:text-white truncate">
                              {branch.name}
                            </h2>
                            <span className="font-mono text-[11px] font-semibold text-zinc-600 dark:text-zinc-300 bg-[#F7F7F5] dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A] px-2 py-0.5 rounded-md">
                              {branch.code}
                            </span>
                            {branch.cityState && (
                              <span className="text-[11px] font-medium text-[#2563EB] bg-[#2563EB]/[0.06] border border-[#2563EB]/20 px-2 py-0.5 rounded-md">
                                {branch.cityState}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1.5 flex items-start gap-1.5">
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
                                  : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500'
                              }`}
                            >
                              {isBranchActive ? 'Active' : 'Inactive'}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Manager & Contact Details */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-[#E4E4E7] dark:border-[#27272A]">
                        <div className="space-y-1.5">
                          <div className="text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
                            Branch Manager
                          </div>
                          <div className="text-sm font-semibold text-[#09090B] dark:text-white flex items-center gap-1.5">
                            <UserCheck className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                            <span className="truncate">{branch.managerName}</span>
                          </div>
                          <div className="text-xs text-zinc-600 dark:text-zinc-400 flex items-center gap-1.5 font-mono">
                            <Phone className="w-3 h-3 text-zinc-400 shrink-0" />
                            <span dir="ltr">{branch.managerPhone || branch.phone}</span>
                          </div>
                          <div className="text-xs text-zinc-600 dark:text-zinc-400 flex items-center gap-1.5 truncate">
                            <Mail className="w-3 h-3 text-zinc-400 shrink-0" />
                            <span dir="ltr" className="truncate">
                              {branch.managerEmail ||
                                buildBusinessDomainEmail(branch.managerName, activeBusiness.domain)}
                            </span>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5 sm:border-s sm:border-[#E4E4E7] dark:sm:border-[#27272A] sm:ps-3">
                          <div className="bg-[#F7F7F5] dark:bg-zinc-900 rounded-lg p-2.5 border border-[#E4E4E7]/80 dark:border-[#27272A]">
                            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 font-medium">
                              Daily Target
                            </div>
                            <div dir="ltr" className="font-mono text-sm font-bold text-[#09090B] dark:text-white mt-1 text-start">
                              {formatAmount(branch.dailyTarget)}
                            </div>
                          </div>
                          <div className="bg-[#F7F7F5] dark:bg-zinc-900 rounded-lg p-2.5 border border-[#E4E4E7]/80 dark:border-[#27272A]">
                            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 font-medium">
                              POS Terminals
                            </div>
                            <div className="font-mono text-sm font-bold text-[#09090B] dark:text-white mt-1 flex items-center gap-1.5">
                              <MonitorSmartphone className="w-3.5 h-3.5 text-zinc-400" />
                              <span dir="ltr">
                                {Math.max(branch.terminalsCount || 0, branchPosList.length)}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Mapped Bank Accounts & Physical POS Terminals Strip */}
                      <div className="pt-3 border-t border-[#E4E4E7] dark:border-[#27272A] space-y-2 text-[11px]">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono uppercase text-[10px] font-bold text-zinc-400 inline-flex items-center gap-1 mr-1">
                            <Landmark className="w-3 h-3 text-[#2563EB]" />
                            Banks ({branchBankList.length}):
                          </span>
                          {branchBankList.length === 0 ? (
                            <span className="text-zinc-400">No bank mapped yet</span>
                          ) : (
                            branchBankList.map((bank) => (
                              <span
                                key={bank.id}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-zinc-900 font-mono text-[10px] text-[#09090B] dark:text-zinc-200"
                              >
                                <span>{bank.bankName}</span>
                                <span className="text-zinc-400">·</span>
                                <span>{bank.accountNumber}</span>
                                {bank.isDefaultForTransfers && (
                                  <span className="text-[#10B981] font-bold">Default</span>
                                )}
                              </span>
                            ))
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono uppercase text-[10px] font-bold text-zinc-400 inline-flex items-center gap-1 mr-1">
                            <CreditCard className="w-3 h-3 text-[#10B981]" />
                            POS ({branchPosList.length}):
                          </span>
                          {branchPosList.length === 0 ? (
                            <span className="text-zinc-400">No physical POS mapped</span>
                          ) : (
                            branchPosList.map((term) => (
                              <span
                                key={term.id}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-zinc-900 font-mono text-[10px] text-[#09090B] dark:text-zinc-200"
                              >
                                <span>{term.provider}</span>
                                <span className="text-zinc-400">·</span>
                                <span>{term.terminalId}</span>
                              </span>
                            ))
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Card Footer Actions */}
                    <div className="pt-3 border-t border-[#E4E4E7] dark:border-[#27272A] flex flex-wrap items-center justify-between gap-2">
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
                          data-testid={`edit-branch-${branch.id}`}
                          onClick={() => openEditDrawer(branch)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-zinc-900 hover:bg-[#F7F7F5] dark:hover:bg-zinc-800 text-xs font-semibold text-[#09090B] dark:text-white transition-colors cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5 text-zinc-500" />
                          <span>Edit Branch &amp; Terminals</span>
                        </button>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => updateBranch(branch.id, { isActive: !isBranchActive })}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-zinc-900 hover:bg-[#F7F7F5] dark:hover:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-300 transition-colors cursor-pointer"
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
                              ? 'border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-zinc-900 hover:border-[#E11D48]/40 hover:bg-[#E11D48]/5 text-[#E11D48] cursor-pointer'
                              : 'border-[#E4E4E7] dark:border-[#27272A] bg-zinc-50 dark:bg-zinc-900/50 text-zinc-300 dark:text-zinc-600 cursor-not-allowed'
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

            <MbiteStorefrontConnectionCard
              mode="workspace"
              ssoMerchant={(() => {
                const primaryBank =
                  bankAccounts.find((b) => b.branchId === activeBranchId && b.isDefaultForTransfers && b.active) ||
                  bankAccounts.find((b) => b.isDefaultForTransfers && b.active) ||
                  bankAccounts.find((b) => b.active);
                return {
                  businessName: activeBusiness.tradingName || activeBusiness.name,
                  bankName: primaryBank?.bankName,
                  accountNumber: primaryBank?.accountNumber,
                  accountName: primaryBank?.accountName,
                  email: activeBusiness.primaryEmail,
                  phone: activeBusiness.primaryPhone,
                  countryCode: activeGlobalCountry?.iso2,
                  currencyCode: activeBusiness.currencyCode,
                };
              })()}
            />
          </div>
        )}

        {/* TAB 2: COMPANY PROFILE & COMPLIANCE DATA MANAGER */}
        {activeTab === 'company_profile' && (
          <form
            onSubmit={handleSaveCompanyProfile}
            data-testid="company-profile-compliance-panel"
            className="bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] p-6 space-y-6"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E4E4E7] dark:border-[#27272A]">
              <div>
                <div className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#2563EB]">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>COMPANY IDENTITY &amp; STATUTORY COMPLIANCE</span>
                </div>
                <h2 className="text-lg font-bold text-[#09090B] dark:text-white mt-1">
                  Company Profile &amp; Receipt Branding
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Configure legal registration details, tax defaults, head office contact info, and custom POS receipt headers &amp; footers.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {companySavedFlash && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#10B981]/10 text-[#10B981] border border-[#10B981]/25 font-mono text-xs font-bold">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Saved</span>
                  </span>
                )}
                <button
                  type="submit"
                  data-testid="save-company-profile-btn"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#09090B] dark:bg-white hover:bg-zinc-800 dark:hover:bg-zinc-200 text-white dark:text-[#09090B] text-xs font-bold cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save Company Profile</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Legal Business Name
                </label>
                <input
                  type="text"
                  required
                  data-testid="company-legal-name-input"
                  value={companyForm.legalName}
                  onChange={(e) =>
                    setCompanyForm((prev) => ({ ...prev, legalName: e.target.value }))
                  }
                  placeholder="e.g. Eko Mega Supermarket Limited"
                  className="w-full h-10 px-3 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] text-sm text-[#09090B] dark:text-white focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div>
                <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Trading Name (Shown on POS &amp; Invoices)
                </label>
                <input
                  type="text"
                  required
                  data-testid="company-trading-name-input"
                  value={companyForm.tradingName}
                  onChange={(e) =>
                    setCompanyForm((prev) => ({ ...prev, tradingName: e.target.value }))
                  }
                  placeholder="e.g. Eko Mega Supermarket Ltd"
                  className="w-full h-10 px-3 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] text-sm text-[#09090B] dark:text-white focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div>
                <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  CAC / RC Registration Number
                </label>
                <input
                  type="text"
                  data-testid="company-cac-input"
                  value={companyForm.cacNumber}
                  onChange={(e) =>
                    setCompanyForm((prev) => ({ ...prev, cacNumber: e.target.value }))
                  }
                  placeholder="e.g. RC 1849201"
                  className="w-full h-10 px-3 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] font-mono text-sm text-[#09090B] dark:text-white focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div>
                <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Federal TIN (Tax ID)
                </label>
                <input
                  type="text"
                  data-testid="company-tin-input"
                  value={companyForm.taxRegistrationNumber}
                  onChange={(e) =>
                    setCompanyForm((prev) => ({ ...prev, taxRegistrationNumber: e.target.value }))
                  }
                  placeholder="e.g. 24091822-0001"
                  className="w-full h-10 px-3 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] font-mono text-sm text-[#09090B] dark:text-white focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div>
                <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Primary Email
                </label>
                <input
                  type="email"
                  data-testid="company-email-input"
                  value={companyForm.primaryEmail}
                  onChange={(e) =>
                    setCompanyForm((prev) => ({ ...prev, primaryEmail: e.target.value }))
                  }
                  placeholder="accounts@company.ng"
                  className="w-full h-10 px-3 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] text-sm text-[#09090B] dark:text-white focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div>
                <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Primary Phone
                </label>
                <input
                  type="tel"
                  data-testid="company-phone-input"
                  value={companyForm.primaryPhone}
                  onChange={(e) =>
                    setCompanyForm((prev) => ({ ...prev, primaryPhone: e.target.value }))
                  }
                  placeholder="+234 803 000 0000"
                  className="w-full h-10 px-3 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] font-mono text-sm text-[#09090B] dark:text-white focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Head Office Address
                </label>
                <input
                  type="text"
                  data-testid="company-address-input"
                  value={companyForm.headOfficeAddress}
                  onChange={(e) =>
                    setCompanyForm((prev) => ({ ...prev, headOfficeAddress: e.target.value }))
                  }
                  placeholder="Full registered head office street, city & state"
                  className="w-full h-10 px-3 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] text-sm text-[#09090B] dark:text-white focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div>
                <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Default Currency
                </label>
                <select
                  data-testid="company-currency-select"
                  value={companyForm.currencyCode}
                  onChange={(e) =>
                    setCompanyForm((prev) => ({ ...prev, currencyCode: e.target.value }))
                  }
                  className="w-full h-10 px-3 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] font-mono text-sm text-[#09090B] dark:text-white focus:outline-none focus:border-[#2563EB]"
                >
                  <option value="NGN">NGN (₦) — Nigerian Naira</option>
                  <option value="USD">USD ($) — US Dollar</option>
                  <option value="GBP">GBP (£) — British Pound</option>
                  <option value="EUR">EUR (€) — Euro</option>
                  <option value="GHS">GHS (₵) — Ghanaian Cedi</option>
                  <option value="KES">KES (KSh) — Kenyan Shilling</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Default VAT %
                </label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.1"
                  data-testid="company-vat-input"
                  value={companyForm.taxRatePercent}
                  onChange={(e) =>
                    setCompanyForm((prev) => ({ ...prev, taxRatePercent: e.target.value }))
                  }
                  className="w-full h-10 px-3 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] font-mono text-sm text-[#09090B] dark:text-white focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div>
                <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Custom POS Receipt Header Note
                </label>
                <textarea
                  rows={2}
                  data-testid="company-receipt-header-input"
                  value={companyForm.receiptHeaderNote}
                  onChange={(e) =>
                    setCompanyForm((prev) => ({ ...prev, receiptHeaderNote: e.target.value }))
                  }
                  placeholder="Printed directly below business name on POS receipts"
                  className="w-full p-3 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] text-xs text-[#09090B] dark:text-white focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div>
                <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Custom POS Receipt Footer Notes
                </label>
                <textarea
                  rows={2}
                  data-testid="company-receipt-footer-input"
                  value={companyForm.receiptFooterNote}
                  onChange={(e) =>
                    setCompanyForm((prev) => ({ ...prev, receiptFooterNote: e.target.value }))
                  }
                  placeholder="Return policy, customer care line, or thank-you note"
                  className="w-full p-3 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] text-xs text-[#09090B] dark:text-white focus:outline-none focus:border-[#2563EB]"
                />
              </div>
            </div>
          </form>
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

      {/* Slide-Over Modal: Add / Edit Branch + Bank Accounts & POS Terminals */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex justify-end">
          <div className="w-full max-w-xl bg-white dark:bg-[#111113] h-full border-s border-[#E4E4E7] dark:border-[#27272A] shadow-2xl flex flex-col">
            <div className="px-6 py-4 border-b border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-[#09090B] dark:text-white">
                  {editingBranch ? `Edit Branch — ${editingBranch.name}` : 'Add New Branch'}
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  {activeBusiness.name} · Branch details, settlement banks &amp; physical POS terminals
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="w-8 h-8 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-center text-zinc-500 hover:text-[#09090B] dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveBranch} className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
              {formError && (
                <div className="p-3 rounded-lg bg-[#E11D48]/10 border border-[#E11D48]/30 text-xs font-medium text-[#E11D48]">
                  {formError}
                </div>
              )}

              {/* Branch Identity */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Branch Name
                  </label>
                  <input
                    type="text"
                    required
                    data-testid="branch-name-input"
                    value={form.name}
                    onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder="e.g. Surulere Flagship Store"
                    className="w-full h-10 px-3 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] text-sm text-[#09090B] dark:text-white focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Short Code
                  </label>
                  <input
                    type="text"
                    data-testid="branch-code-input"
                    value={form.code}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))
                    }
                    placeholder="IKJ-01"
                    className="w-full h-10 px-3 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] font-mono text-sm uppercase text-[#09090B] dark:text-white focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                    State / City
                  </label>
                  <input
                    type="text"
                    data-testid="branch-city-state-input"
                    value={form.cityState}
                    onChange={(e) => setForm((f) => ({ ...f, cityState: e.target.value }))}
                    placeholder="e.g. Ikeja, Lagos"
                    className="w-full h-10 px-3 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] text-sm text-[#09090B] dark:text-white focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
                <div className="flex items-end">
                  <label className="flex items-center justify-between w-full h-10 px-3 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] cursor-pointer">
                    <span className="font-semibold text-[#09090B] dark:text-white">
                      Branch Status
                    </span>
                    <span className="inline-flex items-center gap-2">
                      <span
                        className={`font-mono text-[11px] font-bold ${
                          form.isActive ? 'text-[#10B981]' : 'text-zinc-400'
                        }`}
                      >
                        {form.isActive ? 'ACTIVE' : 'INACTIVE'}
                      </span>
                      <input
                        type="checkbox"
                        checked={form.isActive}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, isActive: e.target.checked }))
                        }
                        className="accent-[#10B981]"
                      />
                    </span>
                  </label>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Shop Address
                </label>
                <input
                  type="text"
                  required
                  data-testid="branch-address-input"
                  value={form.address}
                  onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                  placeholder="Street address, city, state"
                  className="w-full h-10 px-3 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] text-sm text-[#09090B] dark:text-white focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              {/* Assigned Branch Manager */}
              <div className="pt-3 border-t border-[#E4E4E7] dark:border-[#27272A] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                    Assigned Branch Manager
                  </div>
                  <select
                    aria-label="Pick manager from staff"
                    defaultValue=""
                    onChange={(e) => {
                      const picked = activeStaffCandidates.find((s) => s.id === e.target.value);
                      if (picked) {
                        setForm((f) => ({
                          ...f,
                          managerName: picked.name,
                          managerPhone: picked.phone,
                          managerEmail: picked.email,
                        }));
                      }
                    }}
                    className="px-2.5 py-1 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#09090B] text-[11px] font-semibold text-[#2563EB] cursor-pointer"
                  >
                    <option value="">Autofill from Staff Directory...</option>
                    {activeStaffCandidates.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.role})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                      Manager Full Name
                    </label>
                    <input
                      type="text"
                      required
                      value={form.managerName}
                      onChange={(e) => setForm((f) => ({ ...f, managerName: e.target.value }))}
                      placeholder="e.g. Chinedu Okafor"
                      className="w-full h-9 px-3 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] text-xs text-[#09090B] dark:text-white focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                      Branch / Manager Phone
                    </label>
                    <input
                      type="tel"
                      required
                      value={form.managerPhone}
                      onChange={(e) => setForm((f) => ({ ...f, managerPhone: e.target.value }))}
                      placeholder="+234 803 000 0000"
                      className="w-full h-9 px-3 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] font-mono text-xs text-[#09090B] dark:text-white focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    Manager Email
                  </label>
                  <input
                    type="email"
                    value={form.managerEmail}
                    onChange={(e) => setForm((f) => ({ ...f, managerEmail: e.target.value }))}
                    placeholder={`manager@${activeBusiness.domain}`}
                    className="w-full h-9 px-3 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] text-xs text-[#09090B] dark:text-white focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
              </div>

              {/* Targets & Terminal Count */}
              <div className="grid grid-cols-2 gap-3 pt-3 border-t border-[#E4E4E7] dark:border-[#27272A]">
                <div>
                  <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    Daily Sales Target ({activeCurrencyCode})
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={form.dailyTarget}
                    onChange={(e) => setForm((f) => ({ ...f, dailyTarget: e.target.value }))}
                    className="w-full h-9 px-3 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] font-mono text-xs text-[#09090B] dark:text-white focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    POS Terminals Count
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="25"
                    value={form.terminalsCount}
                    onChange={(e) => setForm((f) => ({ ...f, terminalsCount: e.target.value }))}
                    className="w-full h-9 px-3 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] font-mono text-xs text-[#09090B] dark:text-white focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
              </div>

              {/* Mapped Bank Accounts Section */}
              <div className="pt-3 border-t border-[#E4E4E7] dark:border-[#27272A] space-y-3">
                <div className="flex items-center justify-between">
                  <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                    <Landmark className="w-3.5 h-3.5 text-[#2563EB]" />
                    <span>Branch Bank Accounts (NUBAN Verified)</span>
                  </div>
                  <span className="font-mono text-[11px] font-bold text-[#09090B] dark:text-white">
                    {editingBranch
                      ? bankAccounts.filter((b) => b.branchId === editingBranch.id).length
                      : draftBranchBanks.length}{' '}
                    linked
                  </span>
                </div>

                {/* Existing / Draft Bank List */}
                {editingBranch
                  ? bankAccounts
                      .filter((b) => b.branchId === editingBranch.id)
                      .map((acct: BankAccount) => (
                        <div
                          key={acct.id}
                          className="p-2.5 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5]/80 dark:bg-[#09090B]/60 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-[#09090B] dark:text-white truncate">
                              {acct.label} · {acct.bankName}
                            </div>
                            <div className="font-mono text-[11px] text-zinc-500">
                              {acct.accountNumber} — {acct.accountName}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => setDefaultTransferBankAccount(acct.id)}
                              className={`px-2 py-1 rounded-md font-mono text-[10px] font-bold cursor-pointer ${
                                acct.isDefaultForTransfers
                                  ? 'bg-[#10B981]/10 text-[#10B981] border border-[#10B981]/30'
                                  : 'bg-white dark:bg-zinc-900 text-zinc-500 border border-[#E4E4E7] dark:border-[#27272A]'
                              }`}
                            >
                              {acct.isDefaultForTransfers ? 'Default' : 'Set Default'}
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleBankAccountActive(acct.id)}
                              className="px-2 py-1 rounded-md border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-zinc-900 font-mono text-[10px] text-zinc-600 dark:text-zinc-300 cursor-pointer"
                            >
                              {acct.active ? 'Active' : 'Off'}
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteBankAccount(acct.id)}
                              className="p-1 text-zinc-400 hover:text-[#E11D48] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))
                  : draftBranchBanks.map((b) => (
                      <div
                        key={b.tempId}
                        className="p-2.5 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5]/80 dark:bg-[#09090B]/60 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-[#09090B] dark:text-white truncate">
                            {b.label} · {b.bankName}
                          </div>
                          <div className="font-mono text-[11px] text-zinc-500">
                            {b.accountNumber} — {b.accountName}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setDraftBranchBanks((prev) =>
                              prev.filter((item) => item.tempId !== b.tempId)
                            )
                          }
                          className="p-1 text-zinc-400 hover:text-[#E11D48] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}

                {/* Inline Add Bank Account Sub-form */}
                <div className="p-3 rounded-xl border border-dashed border-[#E4E4E7] dark:border-[#27272A] space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <select
                      aria-label="Select Bank"
                      value={newBankCode}
                      onChange={(e) => setNewBankCode(e.target.value)}
                      className="h-9 px-2.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#09090B] text-xs text-[#09090B] dark:text-white"
                    >
                      {NIGERIAN_CBN_BANKS.map((bank) => (
                        <option key={bank.code} value={bank.code}>
                          {bank.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      maxLength={10}
                      value={newBankAccountNumber}
                      onChange={(e) =>
                        setNewBankAccountNumber(e.target.value.replace(/\D/g, '').slice(0, 10))
                      }
                      placeholder="10-digit NUBAN"
                      className="h-9 px-2.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#09090B] font-mono text-xs text-[#09090B] dark:text-white"
                    />
                  </div>
                  {resolvingBranchNuban && (
                    <div className="flex items-center gap-1.5 text-[11px] text-[#2563EB] font-medium">
                      <Loader2 className="w-3 h-3 animate-spin" />
                      <span>Resolving NUBAN account name...</span>
                    </div>
                  )}
                  {branchNubanError && (
                    <div className="text-[11px] font-medium text-[#E11D48]">{branchNubanError}</div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={newBankAccountName}
                      onChange={(e) => setNewBankAccountName(e.target.value)}
                      placeholder="Resolved Account Name"
                      className="h-9 px-2.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#09090B] text-xs text-[#09090B] dark:text-white"
                    />
                    <input
                      type="text"
                      value={newBankLabel}
                      onChange={(e) => setNewBankLabel(e.target.value)}
                      placeholder="Account label (e.g. Counter Till #1)"
                      className="h-9 px-2.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#09090B] text-xs text-[#09090B] dark:text-white"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 text-[11px] text-zinc-600 dark:text-zinc-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={newBankDefault}
                          onChange={(e) => setNewBankDefault(e.target.checked)}
                          className="accent-[#10B981]"
                        />
                        <span>Default transfer account</span>
                      </label>
                      {branchNubanVerified && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#10B981]/10 text-[#10B981] font-mono text-[10px] font-bold">
                          <CheckCircle2 className="w-3 h-3" />
                          Verified NUBAN
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      data-testid="branch-drawer-add-bank-btn"
                      onClick={handleAddBranchBankInline}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-[11px] font-bold cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Add Bank</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Physical POS Terminals Section */}
              <div className="pt-3 border-t border-[#E4E4E7] dark:border-[#27272A] space-y-3">
                <div className="flex items-center justify-between">
                  <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                    <MonitorSmartphone className="w-3.5 h-3.5 text-[#10B981]" />
                    <span>Physical POS Terminals</span>
                  </div>
                  <span className="font-mono text-[11px] font-bold text-[#09090B] dark:text-white">
                    {editingBranch
                      ? posTerminals.filter((t) => t.branchId === editingBranch.id).length
                      : draftBranchTerminals.length}{' '}
                    mapped
                  </span>
                </div>

                {editingBranch
                  ? posTerminals
                      .filter((t) => t.branchId === editingBranch.id)
                      .map((term) => (
                        <div
                          key={term.id}
                          className="p-2.5 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5]/80 dark:bg-[#09090B]/60 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-[#09090B] dark:text-white truncate">
                              {term.label} · {term.provider}
                            </div>
                            <div className="font-mono text-[11px] text-zinc-500">
                              Terminal ID: {term.terminalId}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => togglePosTerminalActive(term.id)}
                              className="px-2 py-1 rounded-md border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-zinc-900 font-mono text-[10px] text-zinc-600 dark:text-zinc-300 cursor-pointer"
                            >
                              {term.active ? 'Active' : 'Off'}
                            </button>
                            <button
                              type="button"
                              onClick={() => deletePosTerminal(term.id)}
                              className="p-1 text-zinc-400 hover:text-[#E11D48] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))
                  : draftBranchTerminals.map((term) => (
                      <div
                        key={term.tempId}
                        className="p-2.5 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5]/80 dark:bg-[#09090B]/60 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-[#09090B] dark:text-white truncate">
                            {term.label} · {term.provider}
                          </div>
                          <div className="font-mono text-[11px] text-zinc-500">
                            Terminal ID: {term.terminalId}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setDraftBranchTerminals((prev) =>
                              prev.filter((t) => t.tempId !== term.tempId)
                            )
                          }
                          className="p-1 text-zinc-400 hover:text-[#E11D48] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}

                <div className="p-3 rounded-xl border border-dashed border-[#E4E4E7] dark:border-[#27272A] space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={newTermLabel}
                      onChange={(e) => setNewTermLabel(e.target.value)}
                      placeholder="Label (e.g. Till #1 POS)"
                      className="h-9 px-2.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#09090B] text-xs text-[#09090B] dark:text-white"
                    />
                    <input
                      type="text"
                      value={newTermId}
                      onChange={(e) => setNewTermId(e.target.value)}
                      placeholder="Terminal ID (e.g. 2044MP08)"
                      className="h-9 px-2.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#09090B] font-mono text-xs text-[#09090B] dark:text-white"
                    />
                    <select
                      aria-label="POS Provider"
                      value={newTermProvider}
                      onChange={(e) => setNewTermProvider(e.target.value as POSTerminalProvider)}
                      className="h-9 px-2.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#09090B] text-xs text-[#09090B] dark:text-white"
                    >
                      {POS_PROVIDER_OPTIONS.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <select
                      aria-label="Settlement Bank Account"
                      value={newTermSettlementBankId}
                      onChange={(e) => setNewTermSettlementBankId(e.target.value)}
                      className="flex-1 h-9 px-2.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#09090B] text-xs text-[#09090B] dark:text-white"
                    >
                      <option value="">Link settlement bank (optional)</option>
                      {editingBranch
                        ? bankAccounts
                            .filter((b) => b.branchId === editingBranch.id)
                            .map((b) => (
                              <option key={b.id} value={b.id}>
                                {b.label} ({b.accountNumber})
                              </option>
                            ))
                        : draftBranchBanks.map((b) => (
                            <option key={b.tempId} value={b.tempId}>
                              {b.label} ({b.accountNumber})
                            </option>
                          ))}
                    </select>
                    <button
                      type="button"
                      data-testid="branch-drawer-add-terminal-btn"
                      onClick={handleAddBranchTerminalInline}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#09090B] dark:bg-white text-white dark:text-[#09090B] text-[11px] font-bold cursor-pointer shrink-0"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Add POS</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="px-4 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-zinc-900 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-[#F7F7F5] dark:hover:bg-zinc-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  data-testid="save-branch-drawer-btn"
                  disabled={saving}
                  className="px-4 py-2 rounded-xl bg-[#09090B] dark:bg-white hover:bg-zinc-800 dark:hover:bg-zinc-200 text-white dark:text-[#09090B] text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {saving ? 'Saving...' : editingBranch ? 'Save Branch Changes' : 'Create Branch'}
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
