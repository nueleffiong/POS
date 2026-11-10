import React, { useState } from 'react';
import { usePaySync } from '../context/PaySyncContext';
import { Branch, BusinessVerticalType } from '../types/paysync';
import {
  BUSINESS_VERTICAL_CONFIGS,
  validateBranchFormInput,
} from '../utils/multiVerticalLogic';
import {
  Building2,
  CheckCircle2,
  Edit3,
  FileSpreadsheet,
  Layers,
  MapPin,
  Package,
  Phone,
  Pill,
  Plus,
  Power,
  ShieldCheck,
  Shirt,
  ShoppingCart,
  Smartphone,
  Sparkles,
  Store,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';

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
    navigateTo,
    bulkImportCsvProducts,
    customCategories,
    customBrands,
    addCustomCategory,
    addCustomBrand,
  } = usePaySync();

  // Branch Create / Edit Form State
  const [editingBranchId, setEditingBranchId] = useState<string | null>(null);
  const [branchName, setBranchName] = useState('');
  const [locationAddress, setLocationAddress] = useState('');
  const [managerName, setManagerName] = useState('');
  const [managerPhone, setManagerPhone] = useState('');
  const [dailyTarget, setDailyTarget] = useState('1200000');
  const [terminalsCount, setTerminalsCount] = useState('3');
  const [branchType, setBranchType] = useState('retail_branch');
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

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

  const handleSelectVertical = (vertical: BusinessVerticalType) => {
    setBusinessVertical(vertical, storeNameInput);
    const cfg = BUSINESS_VERTICAL_CONFIGS[vertical];
    setCsvText([cfg.sampleCsvHeader, ...cfg.sampleCsvRows].join('\n'));
    setCsvImportResult(null);
  };

  const startEditBranch = (branch: Branch) => {
    setEditingBranchId(branch.id);
    setBranchName(branch.name);
    setLocationAddress(branch.address);
    setManagerName(branch.managerName);
    setManagerPhone(branch.managerPhone || branch.phone);
    setDailyTarget(String(branch.dailyTarget || 1000000));
    setTerminalsCount(String(branch.terminalsCount || 2));
    setBranchType(branch.type || 'retail_branch');
    setFormError(null);
    setFormSuccess(null);
  };

  const resetBranchForm = () => {
    setEditingBranchId(null);
    setBranchName('');
    setLocationAddress('');
    setManagerName('');
    setManagerPhone('');
    setDailyTarget('1200000');
    setTerminalsCount('3');
    setBranchType('retail_branch');
    setFormError(null);
  };

  const handleBranchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    const validation = validateBranchFormInput({
      branchName,
      locationAddress,
      managerName,
      managerPhone,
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
        dailyTarget: Number(dailyTarget) || 1000000,
        terminalsCount: Number(terminalsCount) || 2,
      });
      setFormSuccess(`Updated branch "${branchName}" • Person in Charge: ${managerName}`);
      resetBranchForm();
    } else {
      const created = await addBranch({
        name: branchName,
        address: locationAddress,
        managerName,
        managerPhone,
        dailyTarget: Number(dailyTarget) || 1000000,
        terminalsCount: Number(terminalsCount) || 2,
        type: branchType,
      });
      setFormSuccess(
        `Added new branch "${created.name}" (${created.code}) • Person in Charge: ${created.managerName}`
      );
      resetBranchForm();
    }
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

  const verticalOptions: Array<{ id: BusinessVerticalType; label: string; icon: React.ReactNode }> = [
    { id: 'supermarket', label: 'Supermarket', icon: <ShoppingCart className="w-4 h-4" /> },
    { id: 'pharmacy', label: 'Pharmacy', icon: <Pill className="w-4 h-4" /> },
    { id: 'boutique', label: 'Boutique', icon: <Shirt className="w-4 h-4" /> },
    { id: 'phones_and_gadgets', label: 'Phones & Gadgets', icon: <Smartphone className="w-4 h-4" /> },
    { id: 'homeware', label: 'Homeware', icon: <Package className="w-4 h-4" /> },
    { id: 'general_retail', label: 'General Retail / QSR', icon: <Store className="w-4 h-4" /> },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Header Banner */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-mono uppercase text-[11px] font-bold text-slate-500">
              Multi-Vertical Store Operations
            </span>
            <span className="text-slate-300">•</span>
            <span className="font-mono uppercase text-[11px] font-bold text-emerald-700">
              /app/dashboard/settings/branches
            </span>
            <span
              className={`text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded border ${activeVerticalConfig.badgeColor}`}
            >
              ACTIVE VERTICAL: {activeVerticalConfig.shortTag}
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
            Branch Management Hub, Manager Assignment & Business Vertical Setup
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 max-w-3xl">
            Add or update store branches, assign the Branch Manager in charge with direct phone contact, switch your store’s operating vertical (Supermarket, Pharmacy, Boutique, Gadgets, Homeware), and bulk-import SKUs via CSV.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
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

      {/* SECTION 1: BUSINESS VERTICAL SELECTOR & ONBOARDING WIZARD */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-[#E2E8F0]">
          <div>
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-emerald-600" />
              <h2 className="text-sm font-extrabold text-slate-900">
                1. Business Vertical & Store Mode Selector (Not Supermarket Only)
              </h2>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Select your business type to automatically tailor POS catalog filters, SKU attributes (dosages, sizes, IMEI, cartons), and CSV templates.
            </p>
          </div>
          <span className="text-[11px] font-mono text-slate-500">
            Table: <code className="bg-slate-100 px-1.5 py-0.5 rounded">organizations.business_type</code>
          </span>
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
                <div className="text-xs font-extrabold">{v.label}</div>
              </button>
            );
          })}
        </div>

        <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="space-y-0.5">
            <div className="font-bold text-slate-900">
              Active Vertical Configuration: {activeVerticalConfig.label}
            </div>
            <div className="text-slate-600">{activeVerticalConfig.description}</div>
          </div>
          <div className="shrink-0 font-mono text-[11px] px-3 py-1.5 rounded-lg bg-white border border-[#E2E8F0] text-slate-800 font-bold">
            SKU Field: {activeVerticalConfig.skuAttributeLabel}
          </div>
        </div>
      </div>

      {/* SECTION 2: BRANCH MANAGEMENT HUB (ADD / UPDATE BRANCH & MANAGER IN CHARGE) */}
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
                Table: <code className="font-mono bg-slate-100 px-1 rounded">branches</code> (with Manager in Charge)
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
                Physical Location Address *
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
                <span>Person in Charge of Branch (Branch Manager)</span>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Branch Manager Full Name *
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

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Manager Phone / WhatsApp Alert Contact *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. +234 803 482 9104"
                  value={managerPhone}
                  onChange={(e) => setManagerPhone(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-white text-slate-900 font-mono font-semibold"
                />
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
              className="w-full py-2.5 px-4 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white font-bold text-xs transition cursor-pointer flex items-center justify-center gap-2"
            >
              <Plus className="w-4 h-4 text-emerald-400" />
              <span>
                {editingBranchId
                  ? 'Save Branch & Manager Updates'
                  : 'Create Branch & Assign Manager'}
              </span>
            </button>
          </form>
        </div>

        {/* Right 7 Columns: Active Store Branches Directory */}
        <div className="lg:col-span-7 bg-white rounded-xl border border-[#E2E8F0] p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">
                Active Store Branches & Assigned Managers ({branches.length})
              </h2>
              <p className="text-xs text-slate-500">
                Click any branch to edit its location address, change who is in charge, or inspect its inventory
              </p>
            </div>
            <span className="text-[11px] font-mono font-bold px-2.5 py-1 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
              {branches.filter((b) => b.isActive !== false).length} ACTIVE BRANCHES
            </span>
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
                          {isBranchActive ? 'ACTIVE' : 'PAUSED'}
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

                      {/* Person in Charge Highlight Pill */}
                      <div className="pt-1 flex flex-wrap items-center gap-3 text-xs">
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
                        <div className="text-[11px] font-mono text-slate-500">
                          Terminals: <strong>{branch.terminalsCount}</strong> • Target:{' '}
                          <strong>₦{(branch.dailyTarget || 850000).toLocaleString()}</strong>
                        </div>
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
                          onClick={() => startEditBranch(branch)}
                          className="px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 text-[11px] font-bold transition cursor-pointer inline-flex items-center gap-1"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>Edit Manager / Branch</span>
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
                          <span>{isBranchActive ? 'Deactivate' : 'Activate'}</span>
                        </button>
                        {branches.length > 1 && (
                          <button
                            type="button"
                            onClick={() => deleteBranch(branch.id)}
                            className="p-1.5 rounded-lg bg-white hover:bg-rose-50 text-rose-600 border border-[#E2E8F0] transition cursor-pointer"
                            title="Delete branch"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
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

          <div className="flex items-center gap-2">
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
              Load {activeVerticalConfig.shortTag} Template
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form onSubmit={handleRunCsvImport} className="lg:col-span-7 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <label className="font-bold text-slate-700">
                Target Branch for Bulk SKU Import:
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

      {/* SECTION 4: SUGGESTED HIGH-IMPACT MULTI-VERTICAL UPGRADES */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-500" />
            <h3 className="text-sm font-extrabold text-slate-900">
              Recommended Operational Upgrades for {activeVerticalConfig.label}
            </h3>
          </div>
          <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 font-bold">
            AI Architecture Recommendations
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {activeVerticalConfig.suggestedUpgrades.map((upg) => (
            <div
              key={upg.title}
              className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex flex-col justify-between gap-2"
            >
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-slate-900">{upg.title}</span>
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                    {upg.impactMetric}
                  </span>
                </div>
                <p className="text-xs text-slate-600">{upg.description}</p>
              </div>
              <div className="text-[10px] font-mono uppercase text-slate-500 font-semibold">
                Module: {upg.category} • Active in PaySyncOS
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
