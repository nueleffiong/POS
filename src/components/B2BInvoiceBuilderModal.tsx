import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Package,
  Plus,
  Trash2,
  Truck,
  X,
  Check,
  AlertCircle,
  UserPlus,
  Building2,
} from 'lucide-react';
import { useMbiteCore } from '../context/MbiteCoreContext';
import {
  B2BInvoiceKind,
  B2BInvoiceMilestone,
  B2BTaxCategory,
} from '../types/paysync';
import { formatMoney } from '../utils/formatMoney';
import {
  calculateInvoiceFinancials,
  calculateInvoiceLineItem,
  roundMoney2,
  validateMilestones,
} from '../utils/b2bInvoicingLogic';

interface DraftLine {
  id: string;
  productId?: string;
  sku?: string;
  description: string;
  hsnOrIsicCode: string;
  qty: number;
  unitCode: string;
  unitPrice: number;
  discountAmount: number;
  taxCategory: B2BTaxCategory;
}

interface B2BInvoiceBuilderModalProps {
  open: boolean;
  preselectedCustomerId?: string;
  onClose: () => void;
  onCreated?: (invoiceId: string) => void;
}

export const B2BInvoiceBuilderModal: React.FC<B2BInvoiceBuilderModalProps> = ({
  open,
  preselectedCustomerId,
  onClose,
  onCreated,
}) => {
  const {
    customers,
    products,
    bankAccounts,
    activeBusiness,
    activeBusinessRules,
    activeCurrencyCode,
    createB2BInvoice,
    registerOrLookupCustomer,
    updateCustomerTradeProfile,
    navigateTo,
  } = useMbiteCore();

  const defaultTaxRate = activeBusiness?.taxRatePercent ?? 7.5;
  const taxMode = activeBusiness?.taxMode ?? 'exclusive';
  const currencyCode = activeBusiness?.currencyCode || activeCurrencyCode || 'NGN';
  const defaultTermsDays = activeBusinessRules.invoicingRules.defaultPaymentTermsDays || 14;

  const todayIso = new Date().toISOString().slice(0, 10);
  const defaultDueIso = new Date(Date.now() + defaultTermsDays * 86_400_000)
    .toISOString()
    .slice(0, 10);

  const [customerId, setCustomerId] = useState<string>(
    preselectedCustomerId || customers[0]?.id || ''
  );
  const [invoiceKind, setInvoiceKind] = useState<B2BInvoiceKind>('B2B');
  const [purchaseOrderRef, setPurchaseOrderRef] = useState<string>('');
  const [issueDate, setIssueDate] = useState<string>(todayIso);
  const [dueDate, setDueDate] = useState<string>(defaultDueIso);
  const [bankAccountId, setBankAccountId] = useState<string>(bankAccounts[0]?.id || '');
  const [notes, setNotes] = useState<string>('');

  // Inline Quick-Add New Customer
  const [quickAddCustomerOpen, setQuickAddCustomerOpen] = useState(false);
  const [quickCustName, setQuickCustName] = useState('');
  const [quickCustContact, setQuickCustContact] = useState('');
  const [quickCustAddress, setQuickCustAddress] = useState('');
  const [quickCustTaxId, setQuickCustTaxId] = useState('');
  const [quickCustError, setQuickCustError] = useState<string | null>(null);
  const [quickCustSaving, setQuickCustSaving] = useState(false);

  // Inline Edit Missing Address / Tax ID for selected customer
  const [editCustomerMetaOpen, setEditCustomerMetaOpen] = useState(false);
  const [editCustAddress, setEditCustAddress] = useState('');
  const [editCustTaxId, setEditCustTaxId] = useState('');

  // Optional Tax / Customs Codes column toggle (hidden by default for clean spacious layout)
  const [showCustomsCodes, setShowCustomsCodes] = useState(false);

  const [draftLines, setDraftLines] = useState<DraftLine[]>(() => [
    {
      id: `ln-${Date.now()}-1`,
      description: '',
      hsnOrIsicCode: '',
      qty: 1,
      unitCode: 'EA',
      unitPrice: 0,
      discountAmount: 0,
      taxCategory: 'STANDARD',
    },
  ]);

  // Collapsible Milestones panel (collapsed by default)
  const [milestonesEnabled, setMilestonesEnabled] = useState(false);
  const [milestonesOpen, setMilestonesOpen] = useState(false);
  const [milestones, setMilestones] = useState<
    Array<{ id: string; label: string; percentage: number; dueDate: string }>
  >([
    { id: 'ms-1', label: '50% Deposit', percentage: 50, dueDate: todayIso },
    { id: 'ms-2', label: '30% On Delivery', percentage: 30, dueDate: defaultDueIso },
    { id: 'ms-3', label: '20% Commissioning', percentage: 20, dueDate: defaultDueIso },
  ]);

  // Collapsible WHT, Retention & Stamp Duty panel (collapsed by default)
  const [taxWhtOpen, setTaxWhtOpen] = useState(false);
  const [whtEnabled, setWhtEnabled] = useState(false);
  const [whtRatePercent, setWhtRatePercent] = useState<number>(
    activeBusinessRules.invoicingRules.defaultWhtRate || 5
  );
  const [retentionEnabled, setRetentionEnabled] = useState(false);
  const [retentionPercent, setRetentionPercent] = useState<number>(5);
  const [retentionReleaseDate, setRetentionReleaseDate] = useState<string>(
    new Date(Date.now() + 45 * 86_400_000).toISOString().slice(0, 10)
  );
  const [stampDutyAmount, setStampDutyAmount] = useState<number>(0);

  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setCustomerId((prev) => {
        if (preselectedCustomerId) return preselectedCustomerId;
        if (prev && customers.some((c) => c.id === prev)) return prev;
        return customers[0]?.id || '';
      });
      setBankAccountId((prev) => prev || bankAccounts[0]?.id || '');
      setFormError(null);
      setQuickCustError(null);
    }
  }, [open, preselectedCustomerId, customers, bankAccounts]);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === customerId) || (customerId ? undefined : customers[0]),
    [customers, customerId]
  );

  useEffect(() => {
    setEditCustomerMetaOpen(false);
    setEditCustAddress(selectedCustomer?.address || '');
    setEditCustTaxId(selectedCustomer?.companyOrTin || '');
  }, [selectedCustomer?.id]);

  const computedLines = useMemo(
    () =>
      draftLines.map((l) =>
        calculateInvoiceLineItem({
          id: l.id,
          productId: l.productId,
          sku: l.sku,
          description: l.description || 'Line Item',
          hsnOrIsicCode: l.hsnOrIsicCode || undefined,
          qty: l.qty,
          unitCode: l.unitCode,
          unitPrice: l.unitPrice,
          discountAmount: l.discountAmount,
          taxCategory: l.taxCategory,
          standardTaxRate: defaultTaxRate,
          taxMode,
        })
      ),
    [draftLines, defaultTaxRate, taxMode]
  );

  const financials = useMemo(
    () =>
      calculateInvoiceFinancials({
        lineItems: computedLines,
        whtEnabled,
        whtRatePercent,
        retentionPercent: retentionEnabled ? retentionPercent : 0,
        stampDutyAmount,
        amountPaid: 0,
        taxMode,
      }),
    [computedLines, whtEnabled, whtRatePercent, retentionEnabled, retentionPercent, stampDutyAmount, taxMode]
  );

  const milestoneValidation = useMemo(
    () => (milestonesEnabled ? validateMilestones(milestones) : { valid: true, totalPercent: 100 }),
    [milestonesEnabled, milestones]
  );

  if (!open) return null;

  const handleQuickAddCustomer = async () => {
    const trimmedName = quickCustName.trim();
    if (!trimmedName) {
      setQuickCustError('Customer or company name is required.');
      return;
    }
    setQuickCustError(null);
    setQuickCustSaving(true);
    try {
      const contact = quickCustContact.trim();
      const isEmail = contact.includes('@');
      const created = await registerOrLookupCustomer({
        fullName: trimmedName,
        phoneNumber: isEmail ? '' : contact,
        email: isEmail ? contact : undefined,
        address: quickCustAddress.trim() || undefined,
        companyOrTin: quickCustTaxId.trim() || undefined,
        priceTier: invoiceKind === 'B2B' ? 'wholesale' : 'retail',
      });
      setCustomerId(created.id);
      setQuickAddCustomerOpen(false);
      setQuickCustName('');
      setQuickCustContact('');
      setQuickCustAddress('');
      setQuickCustTaxId('');
      setFormError(null);
    } finally {
      setQuickCustSaving(false);
    }
  };

  const handleSaveCustomerMeta = () => {
    if (!selectedCustomer) return;
    updateCustomerTradeProfile(selectedCustomer.id, {
      address: editCustAddress.trim(),
      companyOrTin: editCustTaxId.trim(),
    });
    setEditCustomerMetaOpen(false);
  };

  const handleAddSkuLine = (productId: string) => {
    const prod = products.find((p) => p.id === productId);
    if (!prod) return;
    const price =
      selectedCustomer?.priceTier === 'wholesale' && prod.wholesalePrice
        ? prod.wholesalePrice
        : prod.price;
    const newLine: DraftLine = {
      id: `ln-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      productId: prod.id,
      sku: prod.sku,
      description: prod.name,
      hsnOrIsicCode: '',
      qty: 1,
      unitCode: 'EA',
      unitPrice: price,
      discountAmount: 0,
      taxCategory: 'STANDARD',
    };
    setDraftLines((prev) => {
      if (prev.length === 1 && !prev[0].description.trim() && prev[0].unitPrice === 0) {
        return [newLine];
      }
      return [...prev, newLine];
    });
  };

  const handleAddCustomServiceLine = () => {
    setDraftLines((prev) => [
      ...prev,
      {
        id: `ln-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        description: '',
        hsnOrIsicCode: '',
        qty: 1,
        unitCode: 'SERVICE',
        unitPrice: 0,
        discountAmount: 0,
        taxCategory: 'STANDARD',
      },
    ]);
  };

  const handleSubmit = (asDraft: boolean) => {
    setFormError(null);
    if (!selectedCustomer) {
      setFormError('Please select or add a customer for this invoice.');
      return;
    }
    const validLines = draftLines.filter((l) => l.description.trim() && l.unitPrice > 0 && l.qty > 0);
    if (validLines.length === 0) {
      setFormError('Add at least one product or service line with a description and unit price.');
      return;
    }
    if (milestonesEnabled && !milestoneValidation.valid) {
      setFormError(milestoneValidation.error || 'Milestone percentages must sum to 100%.');
      return;
    }

    const finalLines = validLines.map((l) =>
      calculateInvoiceLineItem({
        id: l.id,
        productId: l.productId,
        sku: l.sku,
        description: l.description.trim(),
        hsnOrIsicCode: l.hsnOrIsicCode.trim() || undefined,
        qty: l.qty,
        unitCode: l.unitCode || 'EA',
        unitPrice: l.unitPrice,
        discountAmount: l.discountAmount,
        taxCategory: l.taxCategory,
        standardTaxRate: defaultTaxRate,
        taxMode,
      })
    );

    const finalMilestones: B2BInvoiceMilestone[] | undefined = milestonesEnabled
      ? milestones.map((m, idx) => ({
          id: m.id,
          label: m.label.trim(),
          percentage: m.percentage,
          amount: roundMoney2((financials.netCashCollectible * m.percentage) / 100),
          dueDate: m.dueDate || dueDate,
          status: idx === 0 ? 'due' : 'pending',
        }))
      : undefined;

    const created = createB2BInvoice({
      customerId: selectedCustomer.id,
      customerName: selectedCustomer.fullName,
      customerEmail: selectedCustomer.email,
      customerPhone: selectedCustomer.phoneNumber,
      customerTaxId: selectedCustomer.companyOrTin,
      customerAddress: selectedCustomer.address,
      invoiceKind,
      issueDate,
      dueDate,
      purchaseOrderRef,
      bankAccountId: bankAccountId || undefined,
      notes,
      lineItems: finalLines,
      milestones: finalMilestones,
      whtEnabled,
      whtRatePercent: whtEnabled ? whtRatePercent : 0,
      retentionPercent: retentionEnabled ? retentionPercent : 0,
      retentionReleaseDate: retentionEnabled ? retentionReleaseDate : undefined,
      stampDutyAmount,
      asDraft,
    });

    onCreated?.(created.id);
    onClose();
  };

  const hasDeductions =
    (whtEnabled && financials.whtAmount > 0) ||
    (retentionEnabled && financials.retentionHeldAmount > 0);
  const totalDeductions =
    (whtEnabled ? financials.whtAmount : 0) +
    (retentionEnabled ? financials.retentionHeldAmount : 0);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="New Invoice"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        data-testid="b2b-invoice-builder-modal"
        className="max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden bg-white dark:bg-[#111113] text-[#09090B] dark:text-zinc-100 rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] shadow-2xl"
      >
        {/* Fixed Header */}
        <div className="shrink-0 px-6 py-4 border-b border-[#E4E4E7] dark:border-[#27272A] flex items-start justify-between gap-4 bg-white dark:bg-[#111113]">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-[#09090B] dark:text-white tracking-tight">
              New Invoice
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Create a standard or milestone invoice with optional tax, WHT, and client payment link
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close invoice builder"
            className="p-1.5 rounded-lg text-zinc-500 hover:text-[#09090B] dark:hover:text-white hover:bg-[#F7F7F5] dark:hover:bg-zinc-800 transition cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Middle Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {formError && (
            <div
              data-testid="invoice-builder-error"
              className="px-4 py-3 rounded-xl bg-[#E11D48]/10 border border-[#E11D48]/30 text-xs font-semibold text-[#E11D48] flex items-center gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          {/* Section 1: Customer, Kind, Dates & PO */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Customer
                </label>
                <button
                  type="button"
                  data-testid="inv-builder-new-customer-btn"
                  onClick={() => {
                    setQuickAddCustomerOpen((o) => !o);
                    setQuickCustError(null);
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>{quickAddCustomerOpen ? 'Close quick add' : '+ New Customer'}</span>
                </button>
              </div>

              {customers.length === 0 && !quickAddCustomerOpen ? (
                <div
                  data-testid="inv-builder-empty-customers"
                  className="px-3.5 py-3 rounded-xl bg-[#F7F7F5] dark:bg-zinc-900 border border-dashed border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-between gap-3"
                >
                  <span className="text-xs text-zinc-500 dark:text-zinc-400">
                    No customers saved yet for this business.
                  </span>
                  <button
                    type="button"
                    data-testid="inv-builder-empty-add-customer-btn"
                    onClick={() => setQuickAddCustomerOpen(true)}
                    className="px-3 py-1.5 rounded-lg bg-[#09090B] dark:bg-white text-white dark:text-[#09090B] text-xs font-semibold cursor-pointer shrink-0"
                  >
                    + New Customer
                  </button>
                </div>
              ) : (
                <select
                  data-testid="inv-builder-customer-select"
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#F7F7F5] dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A] text-xs font-medium text-[#09090B] dark:text-white"
                >
                  {customers.length === 0 && (
                    <option value="">Select or create a customer...</option>
                  )}
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.fullName} {c.companyOrTin ? `(${c.companyOrTin})` : ''}
                    </option>
                  ))}
                </select>
              )}

              {/* Inline Quick-Add Customer Form */}
              {quickAddCustomerOpen && (
                <div
                  data-testid="inv-builder-quick-customer-box"
                  className="p-3.5 rounded-xl bg-[#F7F7F5] dark:bg-zinc-900 border border-[#2563EB]/30 space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#09090B] dark:text-white">
                      Quick Add Customer
                    </span>
                    <button
                      type="button"
                      onClick={() => setQuickAddCustomerOpen(false)}
                      className="text-[11px] text-zinc-500 hover:text-[#09090B] dark:hover:text-white cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                  {quickCustError && (
                    <div className="text-[11px] font-semibold text-[#E11D48]">
                      {quickCustError}
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      data-testid="quick-cust-name"
                      placeholder="Name or company *"
                      value={quickCustName}
                      onChange={(e) => setQuickCustName(e.target.value)}
                      className="px-2.5 py-2 rounded-lg bg-white dark:bg-zinc-950 border border-[#E4E4E7] dark:border-[#27272A] text-xs text-[#09090B] dark:text-white"
                    />
                    <input
                      type="text"
                      data-testid="quick-cust-contact"
                      placeholder="Phone or email"
                      value={quickCustContact}
                      onChange={(e) => setQuickCustContact(e.target.value)}
                      className="px-2.5 py-2 rounded-lg bg-white dark:bg-zinc-950 border border-[#E4E4E7] dark:border-[#27272A] text-xs text-[#09090B] dark:text-white"
                    />
                    <input
                      type="text"
                      data-testid="quick-cust-address"
                      placeholder="Billing address"
                      value={quickCustAddress}
                      onChange={(e) => setQuickCustAddress(e.target.value)}
                      className="px-2.5 py-2 rounded-lg bg-white dark:bg-zinc-950 border border-[#E4E4E7] dark:border-[#27272A] text-xs text-[#09090B] dark:text-white"
                    />
                    <input
                      type="text"
                      data-testid="quick-cust-taxid"
                      placeholder="Tax ID (Optional)"
                      value={quickCustTaxId}
                      onChange={(e) => setQuickCustTaxId(e.target.value)}
                      className="px-2.5 py-2 rounded-lg bg-white dark:bg-zinc-950 border border-[#E4E4E7] dark:border-[#27272A] font-mono text-xs text-[#09090B] dark:text-white"
                    />
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      data-testid="quick-cust-save-btn"
                      disabled={quickCustSaving}
                      onClick={handleQuickAddCustomer}
                      className="px-3.5 py-1.5 rounded-lg bg-[#09090B] dark:bg-white text-white dark:text-[#09090B] text-xs font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                    >
                      {quickCustSaving ? 'Saving...' : 'Save & Select Customer'}
                    </button>
                  </div>
                </div>
              )}

              {/* Customer Address / Tax ID Inline Helper */}
              {selectedCustomer && !quickAddCustomerOpen && (
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                    {selectedCustomer.address ? (
                      <>
                        <span>{selectedCustomer.address}</span>
                        {selectedCustomer.companyOrTin && (
                          <span className="font-mono">· Tax ID: {selectedCustomer.companyOrTin}</span>
                        )}
                        <button
                          type="button"
                          onClick={() => setEditCustomerMetaOpen((o) => !o)}
                          className="text-[#2563EB] hover:underline font-medium cursor-pointer"
                        >
                          Edit
                        </button>
                      </>
                    ) : (
                      <>
                        {selectedCustomer.companyOrTin && (
                          <span className="font-mono">Tax ID: {selectedCustomer.companyOrTin} ·</span>
                        )}
                        <button
                          type="button"
                          data-testid="inv-builder-add-address-btn"
                          onClick={() => setEditCustomerMetaOpen((o) => !o)}
                          className="text-[#2563EB] hover:underline font-medium cursor-pointer"
                        >
                          + Add address / Tax ID
                        </button>
                      </>
                    )}
                  </div>
                  {editCustomerMetaOpen && (
                    <div className="p-2.5 rounded-xl bg-[#F7F7F5] dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A] flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        placeholder="Billing address"
                        value={editCustAddress}
                        onChange={(e) => setEditCustAddress(e.target.value)}
                        className="flex-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-zinc-950 border border-[#E4E4E7] dark:border-[#27272A] text-xs text-[#09090B] dark:text-white"
                      />
                      <input
                        type="text"
                        placeholder="Tax ID (Optional)"
                        value={editCustTaxId}
                        onChange={(e) => setEditCustTaxId(e.target.value)}
                        className="sm:w-40 px-2.5 py-1.5 rounded-lg bg-white dark:bg-zinc-950 border border-[#E4E4E7] dark:border-[#27272A] font-mono text-xs text-[#09090B] dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={handleSaveCustomerMeta}
                        className="px-3 py-1.5 rounded-lg bg-[#09090B] dark:bg-white text-white dark:text-[#09090B] text-xs font-semibold cursor-pointer shrink-0"
                      >
                        Save
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Invoice Kind
              </label>
              <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#F7F7F5] dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A]">
                {(['B2B', 'B2G', 'B2C'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    data-testid={`inv-builder-kind-${k}`}
                    onClick={() => setInvoiceKind(k)}
                    className={`py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      invoiceKind === k
                        ? 'bg-[#09090B] dark:bg-white text-white dark:text-[#09090B]'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-[#09090B] dark:hover:text-white'
                    }`}
                  >
                    {k}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Issue Date
              </label>
              <input
                type="date"
                value={issueDate}
                onChange={(e) => setIssueDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#F7F7F5] dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A] font-mono text-xs text-[#09090B] dark:text-white"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Due Date
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#F7F7F5] dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A] font-mono text-xs text-[#09090B] dark:text-white"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Purchase Order (PO) Ref
              </label>
              <input
                type="text"
                data-testid="inv-builder-po-input"
                placeholder="e.g. PO-2026-884"
                value={purchaseOrderRef}
                onChange={(e) => setPurchaseOrderRef(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#F7F7F5] dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A] font-mono text-xs text-[#09090B] dark:text-white"
              />
            </div>

            <div className="md:col-span-3 space-y-1.5">
              <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Receiving Bank Account (Printed on Invoice)
              </label>
              {bankAccounts.length === 0 ? (
                <div className="px-3.5 py-2.5 rounded-xl bg-[#F7F7F5] dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A] flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-zinc-500 dark:text-zinc-400">
                    No receiving bank accounts configured yet.
                  </span>
                  <button
                    type="button"
                    data-testid="inv-builder-add-bank-shortcut"
                    onClick={() => {
                      onClose();
                      navigateTo('/app/dashboard/settings/hardware', 'hardware_hub');
                    }}
                    className="inline-flex items-center gap-1 font-semibold text-[#2563EB] hover:underline cursor-pointer"
                  >
                    <Building2 className="w-3.5 h-3.5" />
                    <span>+ Add receiving bank account in Hardware &amp; Receipts</span>
                  </button>
                </div>
              ) : (
                <select
                  value={bankAccountId}
                  onChange={(e) => setBankAccountId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#F7F7F5] dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A] text-xs text-[#09090B] dark:text-white"
                >
                  {bankAccounts.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.label} — {b.bankName} ({b.accountNumber})
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {/* Section 2: Line Items (Clean Spacious Grid + Live Line Total) */}
          <div className="space-y-3 pt-4 border-t border-[#E4E4E7] dark:border-[#27272A]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <span className="text-xs font-bold text-[#09090B] dark:text-white">
                  Invoice Line Items
                </span>
                <button
                  type="button"
                  data-testid="inv-builder-toggle-customs-btn"
                  onClick={() => setShowCustomsCodes((v) => !v)}
                  className="text-[11px] font-medium text-[#2563EB] hover:underline cursor-pointer"
                >
                  {showCustomsCodes ? 'Hide Tax / Customs Codes' : 'Show Tax / Customs Codes'}
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Add inventory SKU"
                  data-testid="inv-builder-add-sku-select"
                  defaultValue=""
                  onChange={(e) => {
                    if (e.target.value) {
                      handleAddSkuLine(e.target.value);
                      e.target.value = '';
                    }
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#F7F7F5] dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A] text-xs font-medium text-[#09090B] dark:text-white"
                >
                  <option value="">+ Add Inventory SKU...</option>
                  {products.slice(0, 25).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.stock} in stock · {formatMoney(p.price, currencyCode)})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  data-testid="inv-builder-add-service-btn"
                  onClick={handleAddCustomServiceLine}
                  className="px-3 py-1.5 rounded-lg bg-white dark:bg-zinc-900 hover:bg-[#F7F7F5] dark:hover:bg-zinc-800 border border-[#E4E4E7] dark:border-[#27272A] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Line</span>
                </button>
              </div>
            </div>

            <div className="space-y-2.5">
              {draftLines.map((line, idx) => {
                const rowNet = roundMoney2(Math.max(0, (Number(line.qty) || 0) * (Number(line.unitPrice) || 0)));
                return (
                  <div
                    key={line.id}
                    data-testid={`inv-builder-line-${idx}`}
                    className="grid grid-cols-12 gap-2.5 items-end p-3 rounded-xl bg-[#F7F7F5]/70 dark:bg-zinc-900/60 border border-[#E4E4E7] dark:border-[#27272A]"
                  >
                    <div className={`col-span-12 ${showCustomsCodes ? 'sm:col-span-4' : 'sm:col-span-5'} space-y-1`}>
                      <label className="text-[11px] font-medium text-zinc-500">Description</label>
                      <input
                        type="text"
                        data-testid={`inv-line-desc-${idx}`}
                        placeholder="Product or service description"
                        value={line.description}
                        onChange={(e) =>
                          setDraftLines((prev) =>
                            prev.map((l) =>
                              l.id === line.id ? { ...l, description: e.target.value } : l
                            )
                          )
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-zinc-950 border border-[#E4E4E7] dark:border-[#27272A] text-xs text-[#09090B] dark:text-white"
                      />
                    </div>

                    {showCustomsCodes && (
                      <div className="col-span-6 sm:col-span-2 space-y-1">
                        <label className="text-[11px] font-medium text-zinc-500">HSN / ISIC</label>
                        <input
                          type="text"
                          data-testid={`inv-line-hsn-${idx}`}
                          placeholder="Optional"
                          value={line.hsnOrIsicCode}
                          onChange={(e) =>
                            setDraftLines((prev) =>
                              prev.map((l) =>
                                l.id === line.id ? { ...l, hsnOrIsicCode: e.target.value } : l
                              )
                            )
                          }
                          className="w-full px-2 py-1.5 rounded-lg bg-white dark:bg-zinc-950 border border-[#E4E4E7] dark:border-[#27272A] font-mono text-xs text-[#09090B] dark:text-white"
                        />
                      </div>
                    )}

                    <div className="col-span-4 sm:col-span-1 space-y-1">
                      <label className="text-[11px] font-medium text-zinc-500">Qty</label>
                      <input
                        type="number"
                        min={0.01}
                        step="any"
                        data-testid={`inv-line-qty-${idx}`}
                        value={line.qty}
                        onChange={(e) =>
                          setDraftLines((prev) =>
                            prev.map((l) =>
                              l.id === line.id ? { ...l, qty: Number(e.target.value) || 0 } : l
                            )
                          )
                        }
                        className="w-full px-2 py-1.5 rounded-lg bg-white dark:bg-zinc-950 border border-[#E4E4E7] dark:border-[#27272A] font-mono text-xs text-right tabular-nums text-[#09090B] dark:text-white"
                      />
                    </div>

                    <div className="col-span-8 sm:col-span-2 space-y-1">
                      <label className="text-[11px] font-medium text-zinc-500">Unit Price</label>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        data-testid={`inv-line-price-${idx}`}
                        value={line.unitPrice}
                        onChange={(e) =>
                          setDraftLines((prev) =>
                            prev.map((l) =>
                              l.id === line.id ? { ...l, unitPrice: Number(e.target.value) || 0 } : l
                            )
                          )
                        }
                        className="w-full px-2 py-1.5 rounded-lg bg-white dark:bg-zinc-950 border border-[#E4E4E7] dark:border-[#27272A] font-mono text-xs text-right tabular-nums text-[#09090B] dark:text-white"
                      />
                    </div>

                    <div className={`col-span-6 ${showCustomsCodes ? 'sm:col-span-1' : 'sm:col-span-2'} space-y-1`}>
                      <label className="text-[11px] font-medium text-zinc-500">Tax</label>
                      <select
                        value={line.taxCategory}
                        onChange={(e) =>
                          setDraftLines((prev) =>
                            prev.map((l) =>
                              l.id === line.id
                                ? { ...l, taxCategory: e.target.value as B2BTaxCategory }
                                : l
                            )
                          )
                        }
                        className="w-full px-2 py-1.5 rounded-lg bg-white dark:bg-zinc-950 border border-[#E4E4E7] dark:border-[#27272A] text-xs text-[#09090B] dark:text-white"
                      >
                        <option value="STANDARD">Standard ({defaultTaxRate}%)</option>
                        <option value="ZERO_RATED">Zero (0%)</option>
                        <option value="EXEMPT">Exempt</option>
                      </select>
                    </div>

                    <div className="col-span-6 sm:col-span-2 flex items-end justify-end gap-1.5">
                      <div className="text-right min-w-0 flex-1">
                        <div className="text-[11px] font-medium text-zinc-500">Line Total</div>
                        <div
                          data-testid={`inv-line-total-${idx}`}
                          className="font-mono text-xs font-bold text-[#09090B] dark:text-white tabular-nums py-1.5 truncate"
                        >
                          {formatMoney(rowNet, currencyCode)}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={draftLines.length <= 1}
                        onClick={() =>
                          setDraftLines((prev) => prev.filter((l) => l.id !== line.id))
                        }
                        aria-label="Remove line item"
                        className="p-1.5 rounded-lg text-zinc-400 hover:text-[#E11D48] disabled:opacity-30 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Collapsible Panel A: Split Into Payment Milestones (collapsed by default) */}
          <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] overflow-hidden">
            <div className="px-4 py-3 bg-[#F7F7F5]/60 dark:bg-zinc-900/50 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setMilestonesOpen((o) => !o)}
                className="flex items-center gap-2 text-xs font-bold text-[#09090B] dark:text-white cursor-pointer text-left"
              >
                {milestonesOpen ? <ChevronUp className="w-4 h-4 shrink-0" /> : <ChevronDown className="w-4 h-4 shrink-0" />}
                <span>Split Into Payment Milestones</span>
                <span className="font-normal text-zinc-500 hidden sm:inline">
                  (Optional · e.g. 50% Deposit, 30% Delivery, 20% Final)
                </span>
              </button>
              <button
                type="button"
                role="switch"
                aria-checked={milestonesEnabled}
                data-testid="inv-builder-toggle-milestones"
                onClick={() => {
                  const next = !milestonesEnabled;
                  setMilestonesEnabled(next);
                  setMilestonesOpen(next);
                }}
                className={`w-10 h-5 rounded-full transition-colors p-0.5 cursor-pointer shrink-0 ${
                  milestonesEnabled ? 'bg-[#10B981]' : 'bg-zinc-300 dark:bg-zinc-700'
                }`}
              >
                <span
                  className={`block w-4 h-4 rounded-full bg-white transition-transform ${
                    milestonesEnabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
            {milestonesOpen && milestonesEnabled && (
              <div className="p-4 space-y-3 border-t border-[#E4E4E7] dark:border-[#27272A]">
                {milestones.map((ms, idx) => (
                  <div key={ms.id} className="grid grid-cols-12 gap-2 items-center">
                    <input
                      type="text"
                      value={ms.label}
                      onChange={(e) =>
                        setMilestones((prev) =>
                          prev.map((m) => (m.id === ms.id ? { ...m, label: e.target.value } : m))
                        )
                      }
                      className="col-span-5 px-2.5 py-1.5 rounded-lg bg-[#F7F7F5] dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A] text-xs"
                    />
                    <div className="col-span-2 flex items-center gap-1">
                      <input
                        type="number"
                        min={1}
                        max={100}
                        data-testid={`inv-milestone-pct-${idx}`}
                        value={ms.percentage}
                        onChange={(e) =>
                          setMilestones((prev) =>
                            prev.map((m) =>
                              m.id === ms.id ? { ...m, percentage: Number(e.target.value) || 0 } : m
                            )
                          )
                        }
                        className="w-full px-2 py-1.5 rounded-lg bg-[#F7F7F5] dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A] font-mono text-xs text-right"
                      />
                      <span className="text-xs text-zinc-500">%</span>
                    </div>
                    <input
                      type="date"
                      value={ms.dueDate}
                      onChange={(e) =>
                        setMilestones((prev) =>
                          prev.map((m) => (m.id === ms.id ? { ...m, dueDate: e.target.value } : m))
                        )
                      }
                      className="col-span-3 px-2 py-1.5 rounded-lg bg-[#F7F7F5] dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A] font-mono text-xs"
                    />
                    <div className="col-span-2 flex items-center justify-end gap-2">
                      <span className="font-mono text-xs text-zinc-600 dark:text-zinc-400 tabular-nums">
                        {formatMoney(
                          roundMoney2((financials.netCashCollectible * ms.percentage) / 100),
                          currencyCode
                        )}
                      </span>
                      {milestones.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setMilestones((prev) => prev.filter((m) => m.id !== ms.id))
                          }
                          aria-label="Remove milestone"
                          className="text-zinc-400 hover:text-[#E11D48] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      setMilestones((prev) => [
                        ...prev,
                        {
                          id: `ms-${Date.now()}`,
                          label: `Stage ${prev.length + 1}`,
                          percentage: 0,
                          dueDate,
                        },
                      ])
                    }
                    className="text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
                  >
                    + Add Milestone Stage
                  </button>
                  <span
                    data-testid="inv-milestone-sum"
                    className={`font-mono text-xs font-bold ${
                      milestoneValidation.valid ? 'text-[#10B981]' : 'text-[#E11D48]'
                    }`}
                  >
                    Total: {milestoneValidation.totalPercent}%{' '}
                    {milestoneValidation.valid ? '(Valid)' : '(Must equal 100%)'}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Collapsible Panel B: WHT, Contract Retention & Stamp Duty (collapsed by default) */}
          <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] overflow-hidden">
            <button
              type="button"
              data-testid="inv-builder-toggle-wht-section"
              onClick={() => setTaxWhtOpen((o) => !o)}
              className="w-full px-4 py-3 bg-[#F7F7F5]/60 dark:bg-zinc-900/50 flex items-center justify-between gap-2 text-xs font-bold text-[#09090B] dark:text-white cursor-pointer"
            >
              <span className="flex items-center gap-2 text-left">
                {taxWhtOpen ? <ChevronUp className="w-4 h-4 shrink-0" /> : <ChevronDown className="w-4 h-4 shrink-0" />}
                <span>WHT, Contract Retention &amp; Stamp Duty</span>
              </span>
              <span className="font-mono text-[11px] text-zinc-500 shrink-0">
                {whtEnabled ? `WHT ${whtRatePercent}%` : 'Optional'}
                {retentionEnabled ? ` · Retention ${retentionPercent}%` : ''}
                {stampDutyAmount > 0 ? ` · Stamp ${formatMoney(stampDutyAmount, currencyCode)}` : ''}
              </span>
            </button>
            {taxWhtOpen && (
              <div className="p-4 grid grid-cols-1 md:grid-cols-3 gap-4 border-t border-[#E4E4E7] dark:border-[#27272A]">
                <div className="space-y-2">
                  <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      data-testid="inv-builder-wht-checkbox"
                      checked={whtEnabled}
                      onChange={(e) => setWhtEnabled(e.target.checked)}
                      className="rounded border-zinc-300"
                    />
                    <span>Deduct Withholding Tax (WHT)</span>
                  </label>
                  {whtEnabled && (
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {[2, 5, 10].map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setWhtRatePercent(r)}
                          className={`px-2 py-1 rounded text-xs font-mono font-semibold border cursor-pointer ${
                            whtRatePercent === r
                              ? 'bg-[#2563EB] text-white border-[#2563EB]'
                              : 'bg-white dark:bg-zinc-900 border-[#E4E4E7] dark:border-[#27272A]'
                          }`}
                        >
                          {r}%
                        </button>
                      ))}
                      <input
                        type="number"
                        min={0}
                        max={30}
                        step="0.5"
                        data-testid="inv-builder-wht-rate-input"
                        value={whtRatePercent}
                        onChange={(e) => setWhtRatePercent(Number(e.target.value) || 0)}
                        className="w-16 px-2 py-1 rounded-lg bg-[#F7F7F5] dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A] font-mono text-xs text-right"
                      />
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      data-testid="inv-builder-retention-checkbox"
                      checked={retentionEnabled}
                      onChange={(e) => setRetentionEnabled(e.target.checked)}
                      className="rounded border-zinc-300"
                    />
                    <span>Contract Retention Holdback</span>
                  </label>
                  {retentionEnabled && (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min={1}
                        max={50}
                        data-testid="inv-builder-retention-pct-input"
                        value={retentionPercent}
                        onChange={(e) => setRetentionPercent(Number(e.target.value) || 0)}
                        className="w-14 px-2 py-1 rounded-lg bg-[#F7F7F5] dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A] font-mono text-xs text-right"
                      />
                      <span className="text-[11px] text-zinc-500">% until</span>
                      <input
                        type="date"
                        value={retentionReleaseDate}
                        onChange={(e) => setRetentionReleaseDate(e.target.value)}
                        className="flex-1 min-w-0 px-2 py-1 rounded-lg bg-[#F7F7F5] dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A] font-mono text-xs"
                      />
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Stamp Duty (Optional)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    data-testid="inv-builder-stamp-duty-input"
                    value={stampDutyAmount}
                    onChange={(e) => setStampDutyAmount(Number(e.target.value) || 0)}
                    className="w-full px-3 py-1.5 rounded-lg bg-[#F7F7F5] dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A] font-mono text-xs text-right"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Invoice Notes / Payment Instructions */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              Notes &amp; Payment Terms (Optional)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Payment instructions, warranty terms, or delivery notes..."
              className="w-full px-3 py-2 rounded-xl bg-[#F7F7F5] dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A] text-xs text-[#09090B] dark:text-white"
            />
          </div>
        </div>

        {/* Pinned Bottom Bar: Compact Live Totals Summary Strip + Action Buttons */}
        <div className="shrink-0 border-t border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-zinc-900/90 px-6 py-3.5 space-y-3">
          <div
            data-testid="inv-builder-summary"
            className="flex flex-wrap items-center justify-between gap-x-5 gap-y-1.5 text-xs"
          >
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-zinc-600 dark:text-zinc-400">
              <span>
                Subtotal:{' '}
                <strong className="font-mono tabular-nums text-[#09090B] dark:text-white">
                  {formatMoney(financials.subtotal, currencyCode)}
                </strong>
              </span>
              <span className="text-zinc-300 dark:text-zinc-700">|</span>
              <span>
                {activeBusiness?.taxLabel || 'Tax'}:{' '}
                <strong className="font-mono tabular-nums text-[#09090B] dark:text-white">
                  {formatMoney(financials.taxTotal, currencyCode)}
                </strong>
              </span>
              {hasDeductions && (
                <>
                  <span className="text-zinc-300 dark:text-zinc-700">|</span>
                  <span className="text-[#2563EB]">
                    {whtEnabled && retentionEnabled
                      ? 'WHT / Retention'
                      : whtEnabled
                      ? `WHT (${whtRatePercent}%)`
                      : `Retention (${retentionPercent}%)`}
                    :{' '}
                    <strong className="font-mono tabular-nums">
                      -{formatMoney(totalDeductions, currencyCode)}
                    </strong>
                  </span>
                </>
              )}
              {stampDutyAmount > 0 && (
                <>
                  <span className="text-zinc-300 dark:text-zinc-700">|</span>
                  <span>
                    Stamp Duty:{' '}
                    <strong className="font-mono tabular-nums text-[#09090B] dark:text-white">
                      {formatMoney(stampDutyAmount, currencyCode)}
                    </strong>
                  </span>
                </>
              )}
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Net Payable
              </span>
              <span
                data-testid="inv-builder-net-payable"
                className="font-mono text-base font-bold text-[#10B981] tabular-nums"
              >
                {formatMoney(financials.netCashCollectible, currencyCode)}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-[#E4E4E7] dark:border-[#27272A]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] text-xs font-semibold text-zinc-600 dark:text-zinc-300 hover:bg-[#F7F7F5] dark:hover:bg-zinc-800 cursor-pointer"
            >
              Cancel
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                data-testid="inv-builder-save-draft-btn"
                onClick={() => handleSubmit(true)}
                className="px-4 py-2 rounded-xl bg-white dark:bg-[#111113] border border-[#E4E4E7] dark:border-[#27272A] text-xs font-semibold text-[#09090B] dark:text-white hover:bg-[#F7F7F5] dark:hover:bg-zinc-800 cursor-pointer"
              >
                Save as Draft
              </button>
              <button
                type="button"
                data-testid="inv-builder-create-btn"
                onClick={() => handleSubmit(false)}
                className="px-4 py-2 rounded-xl bg-[#09090B] dark:bg-white text-white dark:text-[#09090B] text-xs font-bold hover:opacity-90 cursor-pointer"
              >
                Create &amp; Issue Invoice
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// CONSOLIDATE SIGNED WAYBILLS MODAL
// ---------------------------------------------------------------------------

interface ConsolidateWaybillsModalProps {
  open: boolean;
  onClose: () => void;
  onConsolidated?: (invoiceId: string) => void;
}

export const ConsolidateWaybillsModal: React.FC<ConsolidateWaybillsModalProps> = ({
  open,
  onClose,
  onConsolidated,
}) => {
  const {
    signedWaybills,
    customers,
    activeBusiness,
    activeCurrencyCode,
    consolidateWaybillsToInvoice,
  } = useMbiteCore();

  const unbilledWaybills = useMemo(
    () => signedWaybills.filter((w) => !w.billedInvoiceId),
    [signedWaybills]
  );

  const customersWithUnbilled = useMemo(() => {
    const ids = Array.from(new Set(unbilledWaybills.map((w) => w.customerId)));
    return ids.map((id) => {
      const cust = customers.find((c) => c.id === id);
      const wb = unbilledWaybills.find((w) => w.customerId === id);
      return { id, name: cust?.fullName || wb?.customerName || 'Customer' };
    });
  }, [unbilledWaybills, customers]);

  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(
    customersWithUnbilled[0]?.id || ''
  );
  const [selectedWaybillIds, setSelectedWaybillIds] = useState<string[]>([]);
  const [poRef, setPoRef] = useState<string>('');

  useEffect(() => {
    if (open) {
      const defaultCust = customersWithUnbilled[0]?.id || '';
      setSelectedCustomerId(defaultCust);
      setSelectedWaybillIds([]);
      setPoRef('');
    }
  }, [open, customersWithUnbilled]);

  const customerWaybills = useMemo(
    () => unbilledWaybills.filter((w) => w.customerId === selectedCustomerId),
    [unbilledWaybills, selectedCustomerId]
  );

  const currencyCode = activeBusiness?.currencyCode || activeCurrencyCode || 'NGN';

  const selectedTotal = useMemo(() => {
    return customerWaybills
      .filter((w) => selectedWaybillIds.includes(w.id))
      .reduce(
        (sum, w) =>
          sum + w.items.reduce((s, item) => s + item.qty * item.unitPrice, 0),
        0
      );
  }, [customerWaybills, selectedWaybillIds]);

  if (!open) return null;

  const toggleWb = (id: string) => {
    setSelectedWaybillIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleCombine = () => {
    if (selectedWaybillIds.length === 0) return;
    const inv = consolidateWaybillsToInvoice({
      waybillIds: selectedWaybillIds,
      purchaseOrderRef: poRef.trim() || undefined,
    });
    if (inv) {
      onConsolidated?.(inv.id);
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[1px] overflow-y-auto p-4 sm:p-6 flex items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-label="Consolidate Signed Waybills Into 1 Invoice"
    >
      <div
        data-testid="consolidate-waybills-modal"
        className="w-full max-w-2xl bg-white dark:bg-[#111113] text-[#09090B] dark:text-zinc-100 rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] shadow-xl overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Truck className="w-4 h-4 text-[#2563EB]" />
            <div>
              <h2 className="text-base font-bold">Consolidate Signed Waybills</h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Combine multiple unbilled delivery notes into 1 commercial invoice — billed waybills are locked automatically.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close consolidate waybills modal"
            className="p-1.5 rounded-lg text-zinc-500 hover:text-[#09090B] dark:hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {customersWithUnbilled.length === 0 ? (
            <div className="py-8 text-center space-y-2">
              <Package className="w-8 h-8 mx-auto text-zinc-400" />
              <div className="text-sm font-semibold">All signed waybills have been billed</div>
              <p className="text-xs text-zinc-500">
                There are no unbilled signed waybills pending consolidation for this business.
              </p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Customer with Unbilled Deliveries
                  </label>
                  <select
                    data-testid="consolidate-wb-customer-select"
                    value={selectedCustomerId}
                    onChange={(e) => {
                      setSelectedCustomerId(e.target.value);
                      setSelectedWaybillIds([]);
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-[#F7F7F5] dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A] text-xs font-medium"
                  >
                    {customersWithUnbilled.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Combined PO Reference (Optional)
                  </label>
                  <input
                    type="text"
                    value={poRef}
                    onChange={(e) => setPoRef(e.target.value)}
                    placeholder="e.g. PO-CONSOL-2026"
                    className="w-full px-3 py-2 rounded-xl bg-[#F7F7F5] dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A] font-mono text-xs"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-zinc-600 dark:text-zinc-300">
                    Signed Unbilled Waybills ({customerWaybills.length})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedWaybillIds(
                        selectedWaybillIds.length === customerWaybills.length
                          ? []
                          : customerWaybills.map((w) => w.id)
                      )
                    }
                    className="text-[#2563EB] font-semibold hover:underline cursor-pointer"
                  >
                    {selectedWaybillIds.length === customerWaybills.length
                      ? 'Clear Selection'
                      : 'Select All'}
                  </button>
                </div>

                {customerWaybills.map((wb) => {
                  const checked = selectedWaybillIds.includes(wb.id);
                  const wbSub = wb.items.reduce((s, i) => s + i.qty * i.unitPrice, 0);
                  return (
                    <label
                      key={wb.id}
                      data-testid={`waybill-option-${wb.waybillNumber}`}
                      className={`flex items-start gap-3 p-3.5 rounded-xl border transition cursor-pointer ${
                        checked
                          ? 'border-[#2563EB] bg-[#2563EB]/5'
                          : 'border-[#E4E4E7] dark:border-[#27272A] hover:bg-[#F7F7F5] dark:hover:bg-zinc-900'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleWb(wb.id)}
                        className="mt-0.5 rounded border-zinc-300"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-bold text-[#09090B] dark:text-white">
                            {wb.waybillNumber}
                          </span>
                          <span className="font-mono text-xs font-bold tabular-nums">
                            {formatMoney(wbSub, currencyCode)}
                          </span>
                        </div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                          Delivered {wb.deliveredAt} · Signed by {wb.signedBy}
                          {wb.vehicleOrDriver ? ` · ${wb.vehicleOrDriver}` : ''}
                        </div>
                        <div className="text-[11px] text-zinc-600 dark:text-zinc-300 mt-1">
                          {wb.items
                            .map((i) => `${i.qty} ${i.unitCode} × ${i.description}`)
                            .join(', ')}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            </>
          )}
        </div>

        <div className="px-6 py-4 border-t border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5]/60 dark:bg-zinc-900/50 flex items-center justify-between gap-3">
          <div className="text-xs text-zinc-600 dark:text-zinc-400">
            Selected:{' '}
            <span className="font-mono font-bold text-[#09090B] dark:text-white">
              {selectedWaybillIds.length} waybills · {formatMoney(selectedTotal, currencyCode)}
            </span>{' '}
            (excl. tax)
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              data-testid="combine-waybills-submit-btn"
              disabled={selectedWaybillIds.length === 0}
              onClick={handleCombine}
              className="px-4 py-2 rounded-xl bg-[#09090B] dark:bg-white text-white dark:text-[#09090B] disabled:opacity-40 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Combine Into 1 Invoice</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
