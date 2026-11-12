import React, { useState } from 'react';
import { usePaySync } from '../context/PaySyncContext';
import { Branch, BusinessVerticalType } from '../types/paysync';
import {
  BUSINESS_VERTICAL_CONFIGS,
  getVerticalFeatureFlags,
  validateBranchFormInput,
} from '../utils/multiVerticalLogic';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Edit3,
  FileSpreadsheet,
  Layers,
  Mail,
  MapPin,
  Package,
  Phone,
  Pill,
  Plus,
  Power,
  QrCode,
  ShieldCheck,
  Shirt,
  ShoppingCart,
  Smartphone,
  Sparkles,
  Store,
  Trash2,
  UserCheck,
  UtensilsCrossed,
  X,
} from 'lucide-react';

import {
  evaluateBranchCreationGuard,
  LITE_BRANCH_RESTRICTION_MESSAGE,
} from '../utils/liteTierAndStorefrontLogic';
import { Lock } from 'lucide-react';

export const BranchManagementHubScreen: React.FC = () => {
  const {
    branches,
    activeBranchId,
    setActiveBranchId,
    addBranch,
    updateBranch,
    deleteBranch,
    businessVertical,
    setBusinessVertical,
    currentTenant,
    currentRoute,
    activeModule,
    navigateTo,
    bulkImportCsvProducts,
    customCategories,
    customBrands,
    addCustomCategory,
    addCustomBrand,
    subscription,
    updateSubscriptionState,
  } = usePaySync();

  const isLiteTier = subscription.tier === 'Starter';
  const branchGuard = evaluateBranchCreationGuard(subscription.tier, branches.length);

  // Branch Create / Edit Form State (inline + modal)
  const [branchModalOpen, setBranchModalOpen] = useState(false);
  const [editingBranchId, setEditingBranchId] = useState<string | null>(null);
  const [branchName, setBranchName] = useState('');
  const [locationAddress, setLocationAddress] = useState('');
  const [managerName, setManagerName] = useState('');
  const [managerPhone, setManagerPhone] = useState('');
  const [managerEmail, setManagerEmail] = useState('');
  const [dailyTarget, setDailyTarget] = useState('1200000');
  const [terminalsCount, setTerminalsCount] = useState('3');
  const [branchType, setBranchType] = useState('retail_branch');
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  // Branch Delete Guardrail Modal State
  const [branchToDelete, setBranchToDelete] = useState<Branch | null>(null);

  // Business Vertical & CSV Bulk Setup Wizard State
  const [storeNameInput, setStoreNameInput] = useState(currentTenant.businessName);
  const [csvText, setCsvText] = useState(() => {
    const cfg = BUSINESS_VERTICAL_CONFIGS[businessVertical];
    return [cfg.sampleCsvHeader, ...cfg.sampleCsvRows].join('\n');
  });
  const [csvTargetBranch, setCsvTargetBranch] = useState<string>(
    activeBranchId === 'all' ? 'ikeja' : activeBranchId
  );
  const [newCategoryInput, setNewCategoryInput] = useState('');
  const [newBrandInput, setNewBrandInput] = useState('');
  const [csvImportResult, setCsvImportResult] = useState<{
    importedCount: number;
    categoriesAdded: string[];
    brandsAdded: string[];
  } | null>(null);

  const activeVerticalConfig = BUSINESS_VERTICAL_CONFIGS[businessVertical];
  const activeFlags = getVerticalFeatureFlags(businessVertical);

  const handleSelectVertical = (vertical: BusinessVerticalType) => {
    setBusinessVertical(vertical, storeNameInput);
    const cfg = BUSINESS_VERTICAL_CONFIGS[vertical];
    setCsvText([cfg.sampleCsvHeader, ...cfg.sampleCsvRows].join('\n'));
    setCsvImportResult(null);
  };

  const openAddBranchModal = () => {
    if (!branchGuard.allowed) {
      setFormError(LITE_BRANCH_RESTRICTION_MESSAGE);
      return;
    }
    resetBranchForm();
    setBranchModalOpen(true);
  };

  const startEditBranch = (branch: Branch, openModal = true) => {
    setEditingBranchId(branch.id);
    setBranchName(branch.name);
    setLocationAddress(branch.address);
    setManagerName(branch.managerName);
    setManagerPhone(branch.managerPhone || branch.phone);
    setManagerEmail(branch.managerEmail || `${branch.managerName.toLowerCase().replace(/[^a-z0-9]+/g, '.')}@paysyncos.africa`);
    setDailyTarget(String(branch.dailyTarget || 1000000));
    setTerminalsCount(String(branch.terminalsCount || 2));
    setBranchType(branch.type || 'retail_branch');
    setFormError(null);
    setFormSuccess(null);
    if (openModal) {
      setBranchModalOpen(true);
    }
  };

  const resetBranchForm = () => {
    setEditingBranchId(null);
    setBranchName('');
    setLocationAddress('');
    setManagerName('');
    setManagerPhone('');
    setManagerEmail('');
    setDailyTarget('1200000');
    setTerminalsCount('3');
    setBranchType('retail_branch');
    setFormError(null);
  };

  const handleBranchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    if (!editingBranchId && !branchGuard.allowed) {
      setFormError(LITE_BRANCH_RESTRICTION_MESSAGE);
      return;
    }

    const validation = validateBranchFormInput({
      branchName,
      locationAddress,
      managerName,
      managerPhone,
      managerEmail,
    });

    if (!validation.valid) {
      setFormError(validation.error || 'Invalid branch details.');
      return;
    }

    if (editingBranchId) {
      await updateBranch(editingBranchId, {
        name: branchName,
        address: locationAddress,
        managerName,
        managerPhone,
        managerEmail: managerEmail || undefined,
        dailyTarget: Number(dailyTarget) || 1000000,
        terminalsCount: Number(terminalsCount) || 2,
      });
      setFormSuccess(`Updated branch "${branchName}" • Person in Charge: ${managerName}`);
      resetBranchForm();
      setBranchModalOpen(false);
    } else {
      const created = await addBranch({
        name: branchName,
        address: locationAddress,
        managerName,
        managerPhone,
        managerEmail: managerEmail || undefined,
        dailyTarget: Number(dailyTarget) || 1000000,
        terminalsCount: Number(terminalsCount) || 2,
        type: branchType,
      });
      setFormSuccess(
        `Added new branch "${created.name}" (${created.code}) • Person in Charge: ${created.managerName}`
      );
      resetBranchForm();
      setBranchModalOpen(false);
    }
  };

  const handleConfirmDeleteBranch = async () => {
    if (!branchToDelete) return;
    const deletedName = branchToDelete.name;
    await deleteBranch(branchToDelete.id);
    setBranchToDelete(null);
    setFormSuccess(`Branch "${deletedName}" removed from organization directory.`);
  };

  const handleRunCsvImport = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await bulkImportCsvProducts(csvText, csvTargetBranch);
    setCsvImportResult(res);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      const content = String(evt.target?.result || '');
      if (content.trim()) {
        setCsvText(content);
      }
    };
    reader.readAsText(file);
  };

  const handleDownloadSampleTemplate = () => {
    const cfg = BUSINESS_VERTICAL_CONFIGS[businessVertical];
    const csvContent = [cfg.sampleCsvHeader, ...cfg.sampleCsvRows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `paysyncos-${businessVertical}-sample-template.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const verticalOptions: Array<{
    id: BusinessVerticalType;
    label: string;
    subtitle: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'supermarket',
      label: 'Supermarket',
      subtitle: 'Batch/Expiry & Carton Break',
      icon: <ShoppingCart className="w-4 h-4" />,
    },
    {
      id: 'pharmacy',
      label: 'Pharmacy',
      subtitle: 'NAFDAC Batch & Expiry Lockout',
      icon: <Pill className="w-4 h-4" />,
    },
    {
      id: 'boutique',
      label: 'Boutique',
      subtitle: 'Size & Color Variant Matrix',
      icon: <Shirt className="w-4 h-4" />,
    },
    {
      id: 'phones_and_gadgets',
      label: 'Phones & Gadgets',
      subtitle: 'Mandatory 15-Digit IMEI Scan',
      icon: <Smartphone className="w-4 h-4" />,
    },
    {
      id: 'homeware',
      label: 'Homeware',
      subtitle: 'Appliance Serial & Gate-Pass',
      icon: <Package className="w-4 h-4" />,
    },
    {
      id: 'qsr_eatery',
      label: 'QSR / Eatery',
      subtitle: 'Recipe BOM Depletion Engine',
      icon: <UtensilsCrossed className="w-4 h-4" />,
    },
  ];

  const isBusinessProfileFocused =
    currentRoute === '/app/dashboard/settings/business-profile' ||
    activeModule === 'business_profile';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Header Banner */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-mono uppercase text-[11px] font-bold text-slate-500">
              Multi-Vertical Store Operations & Branch CRUD
            </span>
            <span className="text-slate-300">•</span>
            <span className="font-mono uppercase text-[11px] font-bold text-emerald-700">
              {isBusinessProfileFocused
                ? 'Business Profile Settings'
                : 'Branch Directory Settings'}
            </span>
            <span
              className={`text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded border ${activeVerticalConfig.badgeColor}`}
            >
              ACTIVE VERTICAL: {activeVerticalConfig.shortTag}
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
            {isBusinessProfileFocused
              ? 'Business Type & Vertical Setup + Multi-Branch Directory'
              : 'Branch Management CRUD Hub & Business Vertical Engine'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 max-w-3xl">
            Configure your organization’s operating vertical (Supermarket, Pharmacy, Boutique, Phones & Gadgets, Homeware, QSR/Eatery) and manage all company branches with full Create, Read, Update, and Delete (CRUD) controls for the Person in Charge.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {branchGuard.allowed ? (
            <button
              type="button"
              onClick={openAddBranchModal}
              className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5 shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>+ Add New Branch</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() =>
                updateSubscriptionState({
                  tier: 'Growth',
                  status: 'active',
                  monthlyPrice: 15000,
                  branchesIncluded: 5,
                  terminalsIncluded: 15,
                })
              }
              title={LITE_BRANCH_RESTRICTION_MESSAGE}
              className="px-3.5 py-2 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5"
            >
              <Lock className="w-3.5 h-3.5 text-amber-600" />
              <span>Add Branch Locked (Lite Plan — 1 Outlet Max)</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => navigateTo('/app/dashboard/settings/storefront', 'storefront_settings')}
            className="px-3.5 py-2 rounded-lg bg-white hover:bg-slate-50 text-slate-800 border border-[#E2E8F0] text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5"
          >
            <Store className="w-3.5 h-3.5 text-emerald-600" />
            <span>Mini-Storefront</span>
          </button>
          <button
            type="button"
            onClick={() => navigateTo('/app/dashboard/inventory', 'inventory')}
            className="px-3.5 py-2 rounded-lg bg-white hover:bg-slate-50 text-slate-800 border border-[#E2E8F0] text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5"
          >
            <Package className="w-3.5 h-3.5 text-emerald-600" />
            <span>Branch Inventory & SKU Performance</span>
          </button>
          <button
            type="button"
            onClick={() => navigateTo('/app/pos', 'cashier')}
            className="px-4 py-2 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5"
          >
            <ShoppingCart className="w-3.5 h-3.5 text-emerald-400" />
            <span>Open Cashier POS</span>
          </button>
        </div>
      </div>

      {/* Lite Tier Single Outlet Restriction & Upgrade Prompt Banner */}
      {isLiteTier && (
        <div className="bg-amber-50/90 border border-amber-300 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-950 space-y-0.5">
              <div className="font-extrabold">
                Lite Plan Single-Outlet Mode Active (1 Branch / Outlet • 300 SKUs Max)
              </div>
              <p className="text-amber-900 font-medium">
                {LITE_BRANCH_RESTRICTION_MESSAGE}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              updateSubscriptionState({
                tier: 'Growth',
                status: 'active',
                monthlyPrice: 15000,
                branchesIncluded: 5,
                terminalsIncluded: 15,
              })
            }
            className="px-3.5 py-2 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-extrabold shrink-0 cursor-pointer transition inline-flex items-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            <span>Upgrade to Pro Plan (₦15,000/mo)</span>
          </button>
        </div>
      )}

      {/* Route Sub-Navigation Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-xl border border-[#E2E8F0] p-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => navigateTo('/app/dashboard/branches', 'branches_hub')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition cursor-pointer inline-flex items-center gap-2 ${
              !isBusinessProfileFocused
                ? 'bg-[#0F172A] text-white'
                : 'bg-[#F8FAFC] text-slate-700 hover:bg-slate-100 border border-[#E2E8F0]'
            }`}
          >
            <Building2 className="w-3.5 h-3.5 text-blue-400" />
            <span>Branch Management CRUD Hub</span>
          </button>
          <button
            type="button"
            onClick={() => navigateTo('/app/dashboard/settings/business-profile', 'business_profile')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition cursor-pointer inline-flex items-center gap-2 ${
              isBusinessProfileFocused
                ? 'bg-[#0F172A] text-white'
                : 'bg-[#F8FAFC] text-slate-700 hover:bg-slate-100 border border-[#E2E8F0]'
            }`}
          >
            <Layers className="w-3.5 h-3.5 text-emerald-400" />
            <span>Business Type & Vertical Setup</span>
          </button>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="text-slate-500 font-semibold">Subscription Tier:</span>
          {(
            [
              { id: 'Starter', label: 'Lite (₦6.5k/mo)' },
              { id: 'Growth', label: 'Pro (₦15k/mo)' },
              { id: 'Enterprise', label: 'Enterprise' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                updateSubscriptionState({
                  tier: t.id,
                  status: 'active',
                  monthlyPrice: t.id === 'Starter' ? 6500 : t.id === 'Growth' ? 15000 : 45000,
                  branchesIncluded: t.id === 'Starter' ? 1 : t.id === 'Growth' ? 5 : 999,
                });
                if (t.id === 'Starter' && activeBranchId === 'all') {
                  setActiveBranchId(branches[0]?.id || 'ikeja');
                }
              }}
              className={`px-2.5 py-1 rounded-md font-mono text-[11px] uppercase font-bold border transition cursor-pointer ${
                subscription.tier === t.id
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                  : 'bg-[#F8FAFC] text-slate-500 border-[#E2E8F0]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* SECTION 1: BUSINESS TYPE & VERTICAL SETUP */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-[#E2E8F0]">
          <div>
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-emerald-600" />
              <h2 className="text-sm font-extrabold text-slate-900">
                1. Business Type & Vertical Setup Engine
              </h2>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Switching your Business Type dynamically toggles vertical guardrails across POS checkout, Inventory columns, and AI Sentinel alerts.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={storeNameInput}
              onChange={(e) => setStoreNameInput(e.target.value)}
              placeholder="Organization Business Name"
              className="px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-xs font-bold text-slate-900"
            />
            <span className="text-[11px] font-mono text-slate-500 hidden md:inline">
              <code className="bg-slate-100 px-1.5 py-0.5 rounded">organizations.business_type</code>
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {verticalOptions.map((v) => {
            const isSelected = businessVertical === v.id;
            return (
              <button
                key={v.id}
                type="button"
                onClick={() => handleSelectVertical(v.id)}
                className={`p-3 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between gap-2 ${
                  isSelected
                    ? 'bg-[#0F172A] text-white border-[#0F172A] shadow-xs'
                    : 'bg-[#F8FAFC] hover:bg-slate-100 text-slate-800 border-[#E2E8F0]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className={isSelected ? 'text-emerald-400' : 'text-slate-600'}>{v.icon}</span>
                  {isSelected && (
                    <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-bold">
                      ACTIVE
                    </span>
                  )}
                </div>
                <div>
                  <div className="text-xs font-extrabold">{v.label}</div>
                  <div className={`text-[10px] mt-0.5 ${isSelected ? 'text-slate-300' : 'text-slate-500'}`}>
                    {v.subtitle}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Dynamic Vertical Feature Flags Matrix */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          <div
            className={`p-3 rounded-xl border text-xs ${
              activeFlags.enablePosExpiryLockout
                ? 'bg-emerald-50/60 border-emerald-200 text-emerald-950'
                : 'bg-[#F8FAFC] border-[#E2E8F0] text-slate-500'
            }`}
          >
            <div className="flex items-center justify-between font-bold mb-1">
              <span>Batch & POS Expiry Lockout</span>
              <span className="font-mono text-[10px] uppercase px-1.5 py-0.5 rounded bg-white border border-[#E2E8F0]">
                {activeFlags.enablePosExpiryLockout ? 'ENABLED' : 'STANDBY'}
              </span>
            </div>
            <p className="text-[11px] opacity-85">
              Pharmacy & Supermarket: Enables Batch Number & Expiry Date columns and locks expired items at POS.
            </p>
          </div>

          <div
            className={`p-3 rounded-xl border text-xs ${
              activeFlags.enableSerialImeiCapture
                ? 'bg-indigo-50/60 border-indigo-200 text-indigo-950'
                : 'bg-[#F8FAFC] border-[#E2E8F0] text-slate-500'
            }`}
          >
            <div className="flex items-center justify-between font-bold mb-1">
              <span>Mandatory IMEI / Serial Capture</span>
              <span className="font-mono text-[10px] uppercase px-1.5 py-0.5 rounded bg-white border border-[#E2E8F0]">
                {activeFlags.enableSerialImeiCapture ? 'ENABLED' : 'STANDBY'}
              </span>
            </div>
            <p className="text-[11px] opacity-85">
              Phones, Gadgets & Homeware: Prompts cashier for 15-digit IMEI / Serial Number and prints on receipt.
            </p>
          </div>

          <div
            className={`p-3 rounded-xl border text-xs ${
              activeFlags.enableSizeColorVariants
                ? 'bg-purple-50/60 border-purple-200 text-purple-950'
                : 'bg-[#F8FAFC] border-[#E2E8F0] text-slate-500'
            }`}
          >
            <div className="flex items-center justify-between font-bold mb-1">
              <span>Boutique Size & Color Matrix</span>
              <span className="font-mono text-[10px] uppercase px-1.5 py-0.5 rounded bg-white border border-[#E2E8F0]">
                {activeFlags.enableSizeColorVariants ? 'ENABLED' : 'STANDBY'}
              </span>
            </div>
            <p className="text-[11px] opacity-85">
              Boutique & Apparel: Enables JSONB Size, Color & Fabric variant tags on catalog and POS cards.
            </p>
          </div>

          <div
            className={`p-3 rounded-xl border text-xs ${
              activeFlags.enableRecipeBomDepletion
                ? 'bg-rose-50/60 border-rose-200 text-rose-950'
                : 'bg-[#F8FAFC] border-[#E2E8F0] text-slate-500'
            }`}
          >
            <div className="flex items-center justify-between font-bold mb-1">
              <span>QSR Recipe BOM Depletion</span>
              <span className="font-mono text-[10px] uppercase px-1.5 py-0.5 rounded bg-white border border-[#E2E8F0]">
                {activeFlags.enableRecipeBomDepletion ? 'ENABLED' : 'STANDBY'}
              </span>
            </div>
            <p className="text-[11px] opacity-85">
              QSR / Eatery: Automatically depletes raw kitchen ingredients (rice, chicken, oil) per plate sold.
            </p>
          </div>
        </div>
      </div>

      {/* SECTION 2: BRANCH MANAGEMENT CRUD HUB (/app/dashboard/branches) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 5 Columns: Add / Update Branch Form */}
        <div className="lg:col-span-5 bg-white rounded-xl border border-[#E2E8F0] p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <Building2 className="w-4 h-4 text-blue-600" />
                <span>{editingBranchId ? 'Update Store Branch & Manager' : 'Add New Business Branch'}</span>
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Table: <code className="font-mono bg-slate-100 px-1 rounded">branches</code> (Full CRUD + Manager Contact)
              </p>
            </div>
            {editingBranchId && (
              <button
                type="button"
                onClick={resetBranchForm}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800 inline-flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Cancel Edit</span>
              </button>
            )}
          </div>

          {formError && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800">
              {formError}
            </div>
          )}

          {formSuccess && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{formSuccess}</span>
            </div>
          )}

          <form onSubmit={handleBranchSubmit} className="space-y-3.5 text-xs">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Branch Name *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Lekki Phase 1 Pharmacy & Wellness Hub"
                value={branchName}
                onChange={(e) => setBranchName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white text-slate-900 font-medium"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Location Address *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. 28 Admiralty Way, Lekki Phase 1, Lagos"
                value={locationAddress}
                onChange={(e) => setLocationAddress(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white text-slate-900 font-medium"
              />
            </div>

            <div className="p-3.5 rounded-xl bg-blue-50/50 border border-blue-200/80 space-y-3">
              <div className="flex items-center gap-1.5 text-blue-950 font-extrabold text-xs">
                <UserCheck className="w-4 h-4 text-blue-700" />
                <span>Person In Charge (Branch Manager Details)</span>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Person In Charge (Manager Name) *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Dr. Chioma Adebayo or Afolabi Nnamdi"
                  value={managerName}
                  onChange={(e) => setManagerName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-white text-slate-900 font-semibold"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Manager Phone Number *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="+234 803 482 9104"
                    value={managerPhone}
                    onChange={(e) => setManagerPhone(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-white text-slate-900 font-mono font-semibold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Manager Email *
                  </label>
                  <input
                    type="email"
                    placeholder="manager@paysyncos.africa"
                    value={managerEmail}
                    onChange={(e) => setManagerEmail(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-white text-slate-900 font-mono"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Daily Sales Target (₦)
                </label>
                <input
                  type="number"
                  value={dailyTarget}
                  onChange={(e) => setDailyTarget(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] font-mono font-bold text-slate-900"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Physical POS Terminals
                </label>
                <input
                  type="number"
                  value={terminalsCount}
                  onChange={(e) => setTerminalsCount(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] font-mono font-bold text-slate-900"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={!editingBranchId && !branchGuard.allowed}
              className="w-full py-2.5 px-4 rounded-lg bg-[#0F172A] hover:bg-slate-800 disabled:bg-slate-300 disabled:text-slate-600 text-white font-bold text-xs transition cursor-pointer flex items-center justify-center gap-2"
            >
              {!editingBranchId && !branchGuard.allowed ? (
                <>
                  <Lock className="w-4 h-4 text-amber-600" />
                  <span>{LITE_BRANCH_RESTRICTION_MESSAGE}</span>
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4 text-emerald-400" />
                  <span>
                    {editingBranchId
                      ? 'Save Branch & Manager Updates'
                      : 'Create Branch & Assign Manager'}
                  </span>
                </>
              )}
            </button>
          </form>
        </div>

        {/* Right 7 Columns: Active Store Branches Directory */}
        <div className="lg:col-span-7 bg-white rounded-xl border border-[#E2E8F0] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E2E8F0]">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">
                Company Branches & Assigned Managers ({isLiteTier ? '1 Active Outlet — Lite Plan' : branches.length})
              </h2>
              <p className="text-xs text-slate-500">
                {isLiteTier
                  ? LITE_BRANCH_RESTRICTION_MESSAGE
                  : 'Update manager details, toggle Active/Inactive status, or delete branches with confirmation guardrails'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-mono font-bold px-2.5 py-1 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                {isLiteTier ? '1 OUTLET MAX' : `${branches.filter((b) => b.isActive !== false).length} ACTIVE`}
              </span>
              {branchGuard.allowed && (
                <button
                  type="button"
                  onClick={openAddBranchModal}
                  className="px-3 py-1.5 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Add Branch Modal</span>
                </button>
              )}
            </div>
          </div>

          <div className="space-y-3">
            {branches.map((branch) => {
              const isSelectedContext = activeBranchId === branch.id;
              const isBranchActive = branch.isActive !== false;
              return (
                <div
                  key={branch.id}
                  className={`p-4 rounded-xl border transition ${
                    isSelectedContext
                      ? 'border-emerald-500 bg-emerald-50/20'
                      : 'border-[#E2E8F0] bg-[#F8FAFC]'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-extrabold text-slate-900">
                          {branch.name}
                        </span>
                        <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-white border border-[#E2E8F0] text-slate-700">
                          {branch.code}
                        </span>
                        <span
                          className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded uppercase ${
                            isBranchActive
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          {isBranchActive ? 'ACTIVE' : 'INACTIVE'}
                        </span>
                        {isSelectedContext && (
                          <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-blue-600 text-white">
                            CURRENT WORKSPACE
                          </span>
                        )}
                      </div>

                      <div className="text-xs text-slate-600 flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>{branch.address}</span>
                      </div>

                      {/* Person in Charge Highlight Row */}
                      <div className="pt-1 flex flex-wrap items-center gap-2 text-xs">
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white border border-[#E2E8F0] text-slate-800">
                          <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                          <span>
                            In Charge: <strong className="text-slate-900">{branch.managerName}</strong>
                          </span>
                        </div>
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white border border-[#E2E8F0] font-mono text-[11px] text-slate-700">
                          <Phone className="w-3 h-3 text-blue-600" />
                          <span>{branch.managerPhone || branch.phone}</span>
                        </div>
                        {branch.managerEmail && (
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white border border-[#E2E8F0] font-mono text-[11px] text-slate-600">
                            <Mail className="w-3 h-3 text-indigo-600" />
                            <span>{branch.managerEmail}</span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap sm:flex-col items-end gap-1.5 shrink-0">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setActiveBranchId(branch.id)}
                          className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-800 border border-[#E2E8F0] text-[11px] font-bold transition cursor-pointer"
                        >
                          Switch Context
                        </button>
                        <button
                          type="button"
                          onClick={() => startEditBranch(branch, true)}
                          className="px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 text-[11px] font-bold transition cursor-pointer inline-flex items-center gap-1"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>Edit Branch</span>
                        </button>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            updateBranch(branch.id, { isActive: !isBranchActive })
                          }
                          className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 text-slate-600 border border-[#E2E8F0] text-[10px] font-semibold transition cursor-pointer inline-flex items-center gap-1"
                        >
                          <Power className="w-3 h-3" />
                          <span>{isBranchActive ? 'Set Inactive' : 'Set Active'}</span>
                        </button>
                        {branches.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setBranchToDelete(branch)}
                            className="px-2 py-1 rounded-lg bg-white hover:bg-rose-50 text-rose-600 border border-[#E2E8F0] text-[10px] font-bold transition cursor-pointer inline-flex items-center gap-1"
                            title="Delete branch with confirmation guardrail"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Delete</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* SECTION 3: BULK CSV / EXCEL INVENTORY, CATEGORIES & BRANDS PARSER */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#E2E8F0]">
          <div>
            <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
              <span>Bulk CSV / Excel Inventory, Category & Brand Pre-Fill Parser</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Upload a `.csv` file or paste spreadsheet rows below to bulk-populate `inventory_items`, `product_categories`, and `brand_types` for your selected branch.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadSampleTemplate}
              className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-[#E2E8F0] text-xs font-bold text-slate-800 cursor-pointer"
            >
              Download Sample Industry Template (.CSV)
            </button>
            <label className="px-3 py-1.5 rounded-lg bg-[#F8FAFC] hover:bg-slate-100 border border-[#E2E8F0] text-xs font-bold text-slate-700 cursor-pointer">
              <span>Upload .CSV File</span>
              <input
                type="file"
                accept=".csv,.txt"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>
            <button
              type="button"
              onClick={() => {
                const cfg = BUSINESS_VERTICAL_CONFIGS[businessVertical];
                setCsvText([cfg.sampleCsvHeader, ...cfg.sampleCsvRows].join('\n'));
              }}
              className="px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold cursor-pointer"
            >
              Load {activeVerticalConfig.shortTag} Sample
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form onSubmit={handleRunCsvImport} className="lg:col-span-7 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <label className="font-bold text-slate-700">
                Target Branch for Isolated SKU Import:
              </label>
              <select
                value={csvTargetBranch}
                onChange={(e) => setCsvTargetBranch(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-xs font-bold text-slate-900"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.code}) — Mgr: {b.managerName}
                  </option>
                ))}
              </select>
            </div>

            <textarea
              rows={5}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              className="w-full p-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] font-mono text-[11px] text-slate-800 leading-relaxed"
              placeholder="sku_code,item_name,category,brand,cost_price,selling_price,stock_quantity,variant_meta"
            />

            {csvImportResult && (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 font-semibold flex items-center justify-between">
                <span>
                  ✓ Imported {csvImportResult.importedCount} SKUs ({csvImportResult.categoriesAdded.length} categories, {csvImportResult.brandsAdded.length} brands)
                </span>
                <button
                  type="button"
                  onClick={() => navigateTo('/app/dashboard/inventory', 'inventory')}
                  className="underline font-bold cursor-pointer"
                >
                  View in Branch Inventory →
                </button>
              </div>
            )}

            <button
              type="submit"
              className="w-full py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition cursor-pointer"
            >
              Parse CSV & Bulk Import SKUs into Branch Catalog
            </button>
          </form>

          {/* Custom Category & Brand Quick Creator */}
          <div className="lg:col-span-5 space-y-3 bg-[#F8FAFC] p-4 rounded-xl border border-[#E2E8F0]">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
              Custom Categories & Brand Types ({activeVerticalConfig.shortTag})
            </h3>

            <div className="flex gap-2">
              <input
                type="text"
                placeholder="New category (e.g. Prescription Skin Care)"
                value={newCategoryInput}
                onChange={(e) => setNewCategoryInput(e.target.value)}
                className="flex-1 px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  addCustomCategory(newCategoryInput);
                  setNewCategoryInput('');
                }}
                className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold cursor-pointer"
              >
                + Category
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5 max-h-20 overflow-y-auto">
              {customCategories.slice(0, 10).map((cat) => (
                <span
                  key={cat}
                  className="text-[10px] font-mono px-2 py-0.5 rounded bg-white border border-[#E2E8F0] text-slate-700 font-semibold"
                >
                  {cat}
                </span>
              ))}
            </div>

            <div className="flex gap-2 pt-1">
              <input
                type="text"
                placeholder="New brand (e.g. Pfizer / Samsung / Zara)"
                value={newBrandInput}
                onChange={(e) => setNewBrandInput(e.target.value)}
                className="flex-1 px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  addCustomBrand(newBrandInput);
                  setNewBrandInput('');
                }}
                className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold cursor-pointer"
              >
                + Brand
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5 max-h-20 overflow-y-auto">
              {customBrands.slice(0, 10).map((br) => (
                <span
                  key={br}
                  className="text-[10px] font-mono px-2 py-0.5 rounded bg-white border border-[#E2E8F0] text-slate-700 font-semibold"
                >
                  {br}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ADD / EDIT BRANCH MODAL FORM */}
      {branchModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#E2E8F0] max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  {editingBranchId ? 'Edit Branch & Person In Charge' : 'Add New Company Branch'}
                </h3>
                <p className="text-xs text-slate-500">
                  Assign branch location and manager contact for shift & inventory alerts
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBranchModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {formError && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800">
                {formError}
              </div>
            )}

            <form onSubmit={handleBranchSubmit} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Branch Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Victoria Island Flagship Store"
                  value={branchName}
                  onChange={(e) => setBranchName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-slate-900 font-semibold"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Location Address *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 19 Adeola Odeku Street, Victoria Island, Lagos"
                  value={locationAddress}
                  onChange={(e) => setLocationAddress(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-slate-900 font-medium"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Person In Charge (Manager Name) *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Chidinma Nwosu"
                  value={managerName}
                  onChange={(e) => setManagerName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-slate-900 font-semibold"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Manager Phone Number *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="+234 803 555 0192"
                    value={managerPhone}
                    onChange={(e) => setManagerPhone(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-slate-900 font-mono font-semibold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Manager Email *</label>
                  <input
                    type="email"
                    required
                    placeholder="chidinma@paysyncos.africa"
                    value={managerEmail}
                    onChange={(e) => setManagerEmail(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-slate-900 font-mono"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setBranchModalOpen(false)}
                  className="px-4 py-2 rounded-lg bg-[#F8FAFC] hover:bg-slate-100 text-slate-700 border border-[#E2E8F0] font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white font-bold cursor-pointer"
                >
                  {editingBranchId ? 'Save Branch Changes' : 'Create Branch'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE BRANCH CONFIRMATION GUARDRAIL MODAL */}
      {branchToDelete && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-rose-200 max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-extrabold text-slate-900">
                  Delete Branch Confirmation Guardrail
                </h3>
                <p className="text-xs text-slate-600">
                  Are you sure you want to permanently remove{' '}
                  <strong className="text-slate-900">{branchToDelete.name}</strong> (Managed by{' '}
                  <strong>{branchToDelete.managerName}</strong>)? Isolated branch stock will be archived.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E2E8F0] text-xs">
              <button
                type="button"
                onClick={() => setBranchToDelete(null)}
                className="px-4 py-2 rounded-lg bg-[#F8FAFC] hover:bg-slate-100 text-slate-700 border border-[#E2E8F0] font-bold cursor-pointer"
              >
                Keep Branch
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteBranch}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer"
              >
                Confirm Delete Branch
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
