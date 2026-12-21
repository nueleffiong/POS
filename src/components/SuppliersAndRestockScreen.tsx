import React, { useMemo, useRef, useState } from 'react';
import { usePaySync } from '../context/PaySyncContext';
import type {
  OperatingExpense,
  Product,
  PurchaseOrder,
  PurchaseOrderGRN,
  PurchaseOrderLineItem,
  Supplier,
} from '../types/paysync';
import { computeSuppliersRestockSummary } from '../utils/businessIsolationLogic';
import { calculateLandedCostAllocation } from '../utils/globalCommercialLogic';
import { downloadPurchaseOrderPdf } from '../utils/receiptPdfGenerator';
import { formatMoney } from '../utils/formatMoney';
import { getReceiptPrintPageCssRule, triggerIsolatedDomPrint } from '../utils/printIsolation';
import { SupplierCombobox } from './SupplierCombobox';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  CreditCard,
  Download,
  Edit3,
  FileText,
  Mail,
  MessageCircle,
  PackagePlus,
  Plus,
  Printer,
  Search,
  Send,
  Ship,
  Trash2,
  Truck,
  X,
} from 'lucide-react';

type SuppliersTab = 'purchase_orders' | 'grn_history' | 'suppliers_directory' | 'low_stock_reorder';

interface PoLineDraft {
  id: string;
  productId: string;
  unitMode: 'base' | 'bulk';
  orderedQty: string;
  unitCostSupplier: string;
}

interface GrnLineDraft {
  id: string;
  productId: string;
  unitMode: 'base' | 'bulk';
  qty: string;
  unitCost: string;
  batchNumber: string;
  expiryDate: string;
}

interface SupplierFormState {
  name: string;
  contactPerson: string;
  phone: string;
  email: string;
  category: string;
  leadTimeDays: string;
}

const EMPTY_SUPPLIER_FORM: SupplierFormState = {
  name: '',
  contactPerson: '',
  phone: '',
  email: '',
  category: '',
  leadTimeDays: '2',
};

export const SuppliersAndRestockScreen: React.FC = () => {
  const {
    activeBusiness,
    branches,
    activeBranchId,
    activeBranch,
    products,
    suppliers,
    purchaseOrders,
    supplierPurchaseOrders,
    createPurchaseOrder,
    updatePurchaseOrderStatus,
    restockViaGRN,
    addSupplier,
    updateSupplier,
    recordSupplierPayment,
    formatAmount,
    activeCurrencyCode,
    activeGlobalCountry,
    exchangeRates,
  } = usePaySync();

  const [activeTab, setActiveTab] = useState<SuppliersTab>('purchase_orders');
  const [supplierSearch, setSupplierSearch] = useState('');
  const [toastBanner, setToastBanner] = useState<string | null>(null);
  const grnPrintableRef = useRef<HTMLDivElement | null>(null);

  const showSuppliersToast = (msg: string) => {
    setToastBanner(msg);
    setTimeout(() => setToastBanner(null), 4000);
  };

  // New Purchase Order Modal State
  const [poModalOpen, setPoModalOpen] = useState(false);
  const [poSupplierId, setPoSupplierId] = useState('');
  const [poBranchId, setPoBranchId] = useState('');
  const [poExpectedDate, setPoExpectedDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d.toISOString().slice(0, 10);
  });
  const [poCurrency, setPoCurrency] = useState<string>(activeCurrencyCode || 'NGN');
  const [poExchangeRate, setPoExchangeRate] = useState<string>('1');
  const [poNotes, setPoNotes] = useState('');
  const [poLines, setPoLines] = useState<PoLineDraft[]>([]);
  const [poError, setPoError] = useState<string | null>(null);

  // Receive Stock (GRN) Modal State
  const [grnModalOpen, setGrnModalOpen] = useState(false);
  const [grnLinkedPoId, setGrnLinkedPoId] = useState<string | undefined>(undefined);
  const [grnLinkedPoNumber, setGrnLinkedPoNumber] = useState<string | undefined>(undefined);
  const [grnSupplierId, setGrnSupplierId] = useState('');
  const [grnBranchId, setGrnBranchId] = useState('');
  const [grnInvoiceRef, setGrnInvoiceRef] = useState('');
  const [grnPaymentMode, setGrnPaymentMode] = useState<'paid_cash' | 'paid_transfer' | 'partial' | 'credit'>('paid_transfer');
  const [grnAmountPaidNow, setGrnAmountPaidNow] = useState('');
  const [grnDueDate, setGrnDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return d.toISOString().slice(0, 10);
  });
  const [grnLines, setGrnLines] = useState<GrnLineDraft[]>([]);
  const [grnError, setGrnError] = useState<string | null>(null);

  // Collapsible Landed Cost Calculator State inside GRN Modal
  const [landedCostExpanded, setLandedCostExpanded] = useState(false);
  const [landedFreight, setLandedFreight] = useState('');
  const [landedCustoms, setLandedCustoms] = useState('');
  const [landedClearing, setLandedClearing] = useState('');
  const [landedAllocationMethod, setLandedAllocationMethod] = useState<'by_value' | 'by_qty'>('by_value');

  // Add / Edit Supplier Modal State
  const [supplierModalOpen, setSupplierModalOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [supplierForm, setSupplierForm] = useState<SupplierFormState>(EMPTY_SUPPLIER_FORM);

  // Record Payment Modal State
  const [paymentSupplier, setPaymentSupplier] = useState<Supplier | null>(null);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentAccount, setPaymentAccount] = useState<OperatingExpense['accountPaidFrom']>('Primary Bank Account');
  const [paymentRef, setPaymentRef] = useState('');
  const [paymentNotes, setPaymentNotes] = useState('');

  // View / Print GRN Modal State
  const [viewingGrn, setViewingGrn] = useState<PurchaseOrderGRN | null>(null);

  const summary = useMemo(
    () =>
      computeSuppliersRestockSummary({
        suppliers,
        purchaseOrders,
        products,
        activeBranchId,
      }),
    [suppliers, purchaseOrders, products, activeBranchId]
  );

  const filteredSuppliers = useMemo(() => {
    const q = supplierSearch.trim().toLowerCase();
    if (!q) return suppliers;
    return suppliers.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.contactPerson.toLowerCase().includes(q) ||
        s.phone.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q)
    );
  }, [suppliers, supplierSearch]);

  const defaultBranchIdForGrn =
    activeBranchId && activeBranchId !== 'all'
      ? activeBranchId
      : branches[0]?.id || activeBranch?.id || 'ikeja';

  const makeLineForProduct = (product?: Product, suggestedQty?: number): GrnLineDraft => {
    const target = product || products[0];
    const hasBulk = Boolean(target && (target.unitsPerBulk || target.cartonRatio) && (target.unitsPerBulk || target.cartonRatio)! > 1);
    const packFactor = target ? target.unitsPerBulk || target.cartonRatio || 1 : 1;
    const defaultMode: 'base' | 'bulk' = hasBulk ? 'bulk' : 'base';
    const qtyVal =
      suggestedQty && suggestedQty > 0
        ? defaultMode === 'bulk'
          ? Math.max(1, Math.ceil(suggestedQty / packFactor))
          : suggestedQty
        : defaultMode === 'bulk'
        ? 2
        : 5;

    return {
      id: `line-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      productId: target?.id || '',
      unitMode: defaultMode,
      qty: String(qtyVal),
      unitCost: String(target?.costPrice || 0),
      batchNumber: target?.batchNumber || '',
      expiryDate: target?.expiryDate || '',
    };
  };

  const suggestFxRate = (supplierCurr: string): string => {
    if (supplierCurr === activeCurrencyCode) return '1';
    if (activeCurrencyCode === 'NGN') {
      const defaults: Record<string, number> = {
        USD: exchangeRates?.USD || 1550,
        EUR: exchangeRates?.EUR || 1680,
        GBP: exchangeRates?.GBP || 1960,
        CNY: 215,
      };
      return String(defaults[supplierCurr] || 1);
    }
    const usdDefaults: Record<string, number> = {
      USD: 1,
      EUR: 1.08,
      GBP: 1.27,
      CNY: 0.14,
    };
    return String(usdDefaults[supplierCurr] || 1);
  };

  const makePoLine = (product?: Product): PoLineDraft => {
    const target = product || products[0];
    const hasBulk = Boolean(
      target && (target.unitsPerBulk || target.cartonRatio) && (target.unitsPerBulk || target.cartonRatio)! > 1
    );
    const packSize = target ? target.unitsPerBulk || target.cartonRatio || 1 : 1;
    const mode: 'base' | 'bulk' = hasBulk ? 'bulk' : 'base';
    const baseCost = target?.costPrice || 0;
    const unitCost = mode === 'bulk' ? baseCost * packSize : baseCost;
    return {
      id: `po-line-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      productId: target?.id || '',
      unitMode: mode,
      orderedQty: mode === 'bulk' ? '5' : '20',
      unitCostSupplier: String(unitCost),
    };
  };

  const openNewPoModal = () => {
    setPoSupplierId(suppliers[0]?.id || '');
    setPoBranchId(defaultBranchIdForGrn);
    setPoCurrency(activeCurrencyCode || 'NGN');
    setPoExchangeRate('1');
    setPoNotes('');
    setPoLines([makePoLine()]);
    setPoError(null);
    setPoModalOpen(true);
  };

  const poSubtotalSupplier = useMemo(
    () =>
      poLines.reduce(
        (sum, l) => sum + Math.max(0, Number(l.orderedQty) || 0) * Math.max(0, Number(l.unitCostSupplier) || 0),
        0
      ),
    [poLines]
  );

  const poExchangeRateNum = Math.max(0.0001, Number(poExchangeRate) || 1);
  const poSubtotalLocal = Math.round(poSubtotalSupplier * poExchangeRateNum * 100) / 100;

  const handleSavePurchaseOrder = (status: 'draft' | 'sent') => {
    const supplierObj = suppliers.find((s) => s.id === poSupplierId);
    if (!supplierObj) {
      setPoError('Please select a supplier for this Purchase Order.');
      return;
    }

    const builtItems: PurchaseOrderLineItem[] = poLines
      .map((line): PurchaseOrderLineItem | null => {
        const prod = products.find((p) => p.id === line.productId);
        const qty = Math.max(0, Number(line.orderedQty) || 0);
        const cost = Math.max(0, Number(line.unitCostSupplier) || 0);
        if (!prod || qty <= 0) return null;
        const packSize = prod.unitsPerBulk || prod.cartonRatio || 1;
        const isBulk = line.unitMode === 'bulk' && packSize > 1;
        return {
          productId: prod.id,
          sku: prod.sku,
          productName: prod.name,
          unitMode: isBulk ? 'bulk' : 'base',
          unitLabel: isBulk ? prod.bulkUnitLabel || 'Carton' : prod.baseUnitLabel || prod.unit || 'Unit',
          unitsPerBulk: isBulk ? packSize : 1,
          orderedQty: qty,
          receivedQty: 0,
          unitCostSupplier: cost,
        };
      })
      .filter((x): x is PurchaseOrderLineItem => x !== null);

    if (builtItems.length === 0) {
      setPoError('Add at least one product with an ordered quantity greater than 0.');
      return;
    }

    const created = createPurchaseOrder({
      supplierId: supplierObj.id,
      supplierName: supplierObj.name,
      branchId: poBranchId || defaultBranchIdForGrn,
      expectedDate: poExpectedDate,
      supplierCurrency: poCurrency,
      exchangeRateToLocal: poCurrency === activeCurrencyCode ? 1 : poExchangeRateNum,
      items: builtItems,
      status,
      notes: poNotes.trim() || undefined,
    });

    setPoModalOpen(false);
    setActiveTab('purchase_orders');
    showSuppliersToast(
      `Purchase Order ${created.poNumber} saved (${status === 'sent' ? 'Sent to Supplier' : 'Draft'}).`
    );
  };

  const handleDownloadPoPdf = (po: PurchaseOrder) => {
    const targetBranch = branches.find((b) => b.id === po.branchId) || activeBranch;
    const filename = downloadPurchaseOrderPdf({
      storeName: activeBusiness.name,
      branchName: targetBranch?.name || activeBranch?.name,
      branchAddress: targetBranch?.address,
      branchPhone: targetBranch?.phone,
      localCurrencyCode: activeCurrencyCode,
      paperSize: activeGlobalCountry?.paperSize || 'A4',
      dateFormat: activeGlobalCountry?.dateFormat || 'DD/MM/YYYY',
      purchaseOrder: po,
    });
    showSuppliersToast(`Downloaded ${filename}`);
  };

  const buildPoShareLinks = (po: PurchaseOrder) => {
    const supplier = suppliers.find((s) => s.id === po.supplierId);
    const totalSupplier = po.items.reduce((s, it) => s + it.orderedQty * it.unitCostSupplier, 0);
    const lines = [
      `*PURCHASE ORDER ${po.poNumber}* — ${activeBusiness.name}`,
      `Supplier: ${po.supplierName}`,
      `Expected Delivery: ${po.expectedDate}`,
      `---`,
      ...po.items.map(
        (it, idx) =>
          `${idx + 1}. ${it.productName} (${it.sku}) — ${it.orderedQty} ${it.unitLabel || 'units'} @ ${formatMoney(it.unitCostSupplier, po.supplierCurrency)}`
      ),
      `---`,
      `Order Total: ${formatMoney(totalSupplier, po.supplierCurrency)}`,
      po.notes ? `Notes: ${po.notes}` : '',
    ].filter(Boolean);
    const body = lines.join('\n');
    const cleanPhone = (supplier?.phone || '').replace(/\D/g, '');
    return {
      whatsappUrl: `https://wa.me/${cleanPhone}?text=${encodeURIComponent(body)}`,
      mailtoUrl: `mailto:${encodeURIComponent(supplier?.email || '')}?subject=${encodeURIComponent(
        `Purchase Order ${po.poNumber} - ${activeBusiness.name}`
      )}&body=${encodeURIComponent(body)}`,
    };
  };

  const openReceiveStockModal = (prefill?: {
    supplierId?: string;
    product?: Product;
    suggestedQty?: number;
    purchaseOrder?: PurchaseOrder;
  }) => {
    setLandedCostExpanded(false);
    setLandedFreight('');
    setLandedCustoms('');
    setLandedClearing('');
    setLandedAllocationMethod('by_value');

    if (prefill?.purchaseOrder) {
      const po = prefill.purchaseOrder;
      const fx = po.exchangeRateToLocal > 0 ? po.exchangeRateToLocal : 1;
      const remainingLines: GrnLineDraft[] = po.items
        .map((item) => {
          const remaining = Math.max(0, item.orderedQty - item.receivedQty);
          if (remaining <= 0) return null;
          const prod = products.find((p) => p.id === item.productId || p.sku === item.sku);
          const packSize = item.unitsPerBulk || prod?.unitsPerBulk || prod?.cartonRatio || 1;
          const isBulk = item.unitMode === 'bulk' && packSize > 1;
          // Convert PO supplier unit cost into local cost per base unit
          const localCostPerPoUnit = item.unitCostSupplier * fx;
          const localCostPerBaseUnit =
            isBulk && packSize > 1
              ? Math.round((localCostPerPoUnit / packSize) * 100) / 100
              : Math.round(localCostPerPoUnit * 100) / 100;
          return {
            id: `grn-po-${item.productId}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            productId: prod?.id || item.productId,
            unitMode: isBulk ? 'bulk' : 'base',
            qty: String(remaining),
            unitCost: String(localCostPerBaseUnit),
            batchNumber: prod?.batchNumber || '',
            expiryDate: prod?.expiryDate || '',
          };
        })
        .filter((x): x is GrnLineDraft => x !== null);

      setGrnLinkedPoId(po.id);
      setGrnLinkedPoNumber(po.poNumber);
      setGrnSupplierId(po.supplierId || suppliers[0]?.id || '');
      setGrnBranchId(po.branchId || defaultBranchIdForGrn);
      setGrnInvoiceRef(po.poNumber);
      setGrnPaymentMode('paid_transfer');
      setGrnAmountPaidNow('');
      setGrnLines(remainingLines.length > 0 ? remainingLines : [makeLineForProduct()]);
      setGrnError(null);
      setGrnModalOpen(true);
      return;
    }

    const chosenSupplierId =
      prefill?.supplierId ||
      (prefill?.product
        ? suppliers.find(
            (s) =>
              s.name.toLowerCase() ===
              (prefill.product?.supplierName || prefill.product?.supplier || '').toLowerCase()
          )?.id
        : undefined) ||
      suppliers[0]?.id ||
      '';

    setGrnLinkedPoId(undefined);
    setGrnLinkedPoNumber(undefined);
    setGrnSupplierId(chosenSupplierId);
    setGrnBranchId(defaultBranchIdForGrn);
    setGrnInvoiceRef('');
    setGrnPaymentMode('paid_transfer');
    setGrnAmountPaidNow('');
    setGrnLines([makeLineForProduct(prefill?.product, prefill?.suggestedQty)]);
    setGrnError(null);
    setGrnModalOpen(true);
  };

  const computeLineBaseUnitsAndTotal = (line: GrnLineDraft) => {
    const prod = products.find((p) => p.id === line.productId);
    const packSize = prod ? prod.unitsPerBulk || prod.cartonRatio || 1 : 1;
    const rawQty = Math.max(0, Number(line.qty) || 0);
    const baseUnits = line.unitMode === 'bulk' && packSize > 1 ? rawQty * packSize : rawQty;
    const costPerBaseUnit = Math.max(0, Number(line.unitCost) || 0);
    const lineTotal = Math.round(baseUnits * costPerBaseUnit * 100) / 100;
    return { prod, packSize, rawQty, baseUnits, costPerBaseUnit, lineTotal };
  };

  const grnLandedCostSummary = useMemo(() => {
    const validLineInputs = grnLines
      .map((line) => {
        const calc = computeLineBaseUnitsAndTotal(line);
        if (!calc.prod || calc.baseUnits <= 0) return null;
        return {
          productId: calc.prod.id,
          sku: calc.prod.sku,
          productName: calc.prod.name,
          baseUnitsReceived: calc.baseUnits,
          unitCostSupplier: calc.costPerBaseUnit,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    return calculateLandedCostAllocation({
      items: validLineInputs,
      exchangeRateToLocal: 1,
      landedCosts: {
        freight: Math.max(0, Number(landedFreight) || 0),
        customsDuty: Math.max(0, Number(landedCustoms) || 0),
        clearingOther: Math.max(0, Number(landedClearing) || 0),
        allocationMethod: landedAllocationMethod,
      },
    });
  }, [grnLines, products, landedFreight, landedCustoms, landedClearing, landedAllocationMethod]);

  const grnGrandTotal = grnLandedCostSummary.totalSupplierCostLocal;

  const handleSubmitGrn = (e: React.FormEvent) => {
    e.preventDefault();
    const supplierObj = suppliers.find((s) => s.id === grnSupplierId);
    if (!supplierObj) {
      setGrnError('Please select a supplier before receiving stock.');
      return;
    }

    const landedByProductId = new Map(
      grnLandedCostSummary.lines.map((l) => [l.productId, l.trueLandedUnitCost])
    );
    const hasExtraLandedCosts = grnLandedCostSummary.totalExtraLandedCosts > 0;

    const validItems = grnLines
      .map((line) => {
        const calc = computeLineBaseUnitsAndTotal(line);
        if (!calc.prod || calc.baseUnits <= 0) return null;
        const unitLabel =
          line.unitMode === 'bulk' && calc.packSize > 1
            ? calc.prod.bulkUnitLabel || 'Carton'
            : calc.prod.baseUnitLabel || calc.prod.unit || 'Unit';
        const trueLandedUnitCost = landedByProductId.get(calc.prod.id) ?? calc.costPerBaseUnit;
        return {
          productId: calc.prod.id,
          sku: calc.prod.sku,
          productName: calc.prod.name,
          category: calc.prod.category,
          sellingPrice: calc.prod.sellingPrice,
          quantityReceived: calc.baseUnits,
          unitMode: line.unitMode,
          unitLabel,
          packsReceived: line.unitMode === 'bulk' && calc.packSize > 1 ? calc.rawQty : undefined,
          unitsPerBulk: line.unitMode === 'bulk' && calc.packSize > 1 ? calc.packSize : undefined,
          costPerUnit: calc.costPerBaseUnit,
          trueLandedUnitCost: hasExtraLandedCosts ? trueLandedUnitCost : undefined,
          totalCost: calc.lineTotal,
          batchNumber: line.batchNumber.trim() || undefined,
          expiryDate: line.expiryDate.trim() || undefined,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    if (validItems.length === 0) {
      setGrnError('Add at least one product with quantity greater than 0.');
      return;
    }

    const totalCost = validItems.reduce((sum, i) => sum + (i.totalCost || 0), 0);
    let paymentStatus: 'paid' | 'partial' | 'unpaid' = 'paid';
    let amountPaid = totalCost;
    let paymentMethod: 'cash' | 'transfer' | 'credit' = 'transfer';

    if (grnPaymentMode === 'paid_cash') {
      paymentStatus = 'paid';
      amountPaid = totalCost;
      paymentMethod = 'cash';
    } else if (grnPaymentMode === 'paid_transfer') {
      paymentStatus = 'paid';
      amountPaid = totalCost;
      paymentMethod = 'transfer';
    } else if (grnPaymentMode === 'partial') {
      const paidVal = Math.min(totalCost, Math.max(0, Number(grnAmountPaidNow) || 0));
      paymentStatus = paidVal >= totalCost ? 'paid' : paidVal > 0 ? 'partial' : 'unpaid';
      amountPaid = paidVal;
      paymentMethod = 'transfer';
    } else {
      paymentStatus = 'unpaid';
      amountPaid = 0;
      paymentMethod = 'credit';
    }

    const targetBranch = branches.find((b) => b.id === grnBranchId) || branches[0];

    restockViaGRN({
      supplierId: supplierObj.id,
      supplierName: supplierObj.name,
      branchId: targetBranch?.id,
      branchName: targetBranch?.name,
      poId: grnLinkedPoId,
      poNumber: grnLinkedPoNumber,
      invoiceRef: grnInvoiceRef.trim() || undefined,
      invoiceNumber: grnInvoiceRef.trim() || undefined,
      date: Date.now(),
      dateReceived: Date.now(),
      dueDate: paymentStatus !== 'paid' ? grnDueDate : undefined,
      paymentMethod,
      totalCost,
      amountPaid,
      paymentStatus,
      landedCosts: hasExtraLandedCosts
        ? {
            freight: Math.max(0, Number(landedFreight) || 0),
            customsDuty: Math.max(0, Number(landedCustoms) || 0),
            clearingOther: Math.max(0, Number(landedClearing) || 0),
            allocationMethod: landedAllocationMethod,
          }
        : undefined,
      items: validItems,
    });

    setGrnModalOpen(false);
    setActiveTab('grn_history');
    showSuppliersToast(
      grnLinkedPoNumber
        ? `Received stock against ${grnLinkedPoNumber}${hasExtraLandedCosts ? ' with Landed Cost unit updates.' : '.'}`
        : `Stock delivery logged${hasExtraLandedCosts ? ' with Landed Cost unit updates.' : '.'}`
    );
  };

  const openAddSupplierModal = () => {
    setEditingSupplier(null);
    setSupplierForm(EMPTY_SUPPLIER_FORM);
    setSupplierModalOpen(true);
  };

  const openEditSupplierModal = (sup: Supplier) => {
    setEditingSupplier(sup);
    setSupplierForm({
      name: sup.name,
      contactPerson: sup.contactPerson,
      phone: sup.phone,
      email: sup.email || '',
      category: sup.category || '',
      leadTimeDays: String(sup.leadTimeDays ?? 2),
    });
    setSupplierModalOpen(true);
  };

  const handleSaveSupplier = (e: React.FormEvent) => {
    e.preventDefault();
    if (!supplierForm.name.trim() || !supplierForm.contactPerson.trim() || !supplierForm.phone.trim()) {
      return;
    }
    const parsedLeadDays = Math.max(1, Math.floor(Number(supplierForm.leadTimeDays) || 2));
    if (editingSupplier) {
      updateSupplier(editingSupplier.id, {
        name: supplierForm.name.trim(),
        contactPerson: supplierForm.contactPerson.trim(),
        phone: supplierForm.phone.trim(),
        email: supplierForm.email.trim(),
        category: supplierForm.category.trim() || 'General Supplies',
        leadTimeDays: parsedLeadDays,
      });
    } else {
      addSupplier({
        name: supplierForm.name.trim(),
        contactPerson: supplierForm.contactPerson.trim(),
        phone: supplierForm.phone.trim(),
        email: supplierForm.email.trim(),
        category: supplierForm.category.trim() || 'General Supplies',
        leadTimeDays: parsedLeadDays,
      });
    }
    setSupplierModalOpen(false);
  };

  const openPaymentModal = (sup: Supplier) => {
    setPaymentSupplier(sup);
    setPaymentAmount(String(sup.outstandingBalance || 0));
    setPaymentAccount('Primary Bank Account');
    setPaymentRef('');
    setPaymentNotes('');
  };

  const handleRecordPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentSupplier) return;
    const numericAmt = Math.max(0, Number(paymentAmount) || 0);
    if (numericAmt <= 0) return;

    recordSupplierPayment({
      supplierId: paymentSupplier.id,
      amount: numericAmt,
      accountPaidFrom: paymentAccount,
      reference: paymentRef.trim() || undefined,
      notes: paymentNotes.trim() || undefined,
    });
    setPaymentSupplier(null);
  };

  const formatGrnDate = (ts?: number | string) => {
    if (!ts) return '—';
    return new Date(ts).toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  };

  const renderItemsSummary = (grn: PurchaseOrderGRN) => {
    if (!grn.items || grn.items.length === 0) return '—';
    const first = grn.items[0];
    const qtyDisplay =
      first.unitMode === 'bulk' && first.packsReceived && first.unitsPerBulk
        ? `${first.packsReceived} ${first.unitLabel || 'Pack'}s (${first.quantityReceived} units)`
        : `${first.quantityReceived} ${first.unitLabel || 'unit'}${first.quantityReceived === 1 ? '' : 's'}`;
    if (grn.items.length === 1) {
      return `${first.productName} · ${qtyDisplay}`;
    }
    return `${first.productName} · ${qtyDisplay} +${grn.items.length - 1} more`;
  };

  return (
    <div className="min-h-full bg-[#F7F7F5] text-[#09090B] pb-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-5">
        {/* Clean Header Row */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#09090B]">
              Suppliers &amp; Restock
            </h1>
            <p className="text-sm text-zinc-500 mt-1">
              Manage your distributors, log incoming stock (GRN), and track supplier balances for{' '}
              <span className="font-semibold text-[#09090B]">{activeBusiness.name}</span>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="add-supplier-btn"
              onClick={openAddSupplierModal}
              className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl border border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] text-xs sm:text-sm font-semibold text-[#09090B] transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4 text-zinc-600" />
              <span>Add Supplier</span>
            </button>
            <button
              type="button"
              data-testid="new-purchase-order-btn"
              onClick={openNewPoModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[#2563EB]/30 bg-[#2563EB]/[0.06] hover:bg-[#2563EB]/[0.12] text-xs sm:text-sm font-semibold text-[#2563EB] transition-colors cursor-pointer"
            >
              <ClipboardList className="w-4 h-4" />
              <span>New Purchase Order</span>
            </button>
            <button
              type="button"
              data-testid="receive-stock-grn-btn"
              onClick={() => openReceiveStockModal()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
            >
              <PackagePlus className="w-4 h-4" />
              <span>Receive Stock (GRN)</span>
            </button>
          </div>
        </div>

        {toastBanner && (
          <div className="p-3 rounded-xl bg-[#10B981]/[0.08] border border-[#10B981]/25 text-xs font-semibold text-[#10B981] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{toastBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setToastBanner(null)}
              className="text-[#10B981] hover:opacity-75 cursor-pointer"
              aria-label="Dismiss notification"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* 4 Compact KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {/* Card 1: Active Suppliers */}
          <div className="bg-white rounded-xl border border-[#E4E4E7] p-4">
            <div className="text-xs font-medium text-zinc-500">Active Suppliers</div>
            <div
              className="font-mono text-2xl font-bold text-[#09090B] mt-1.5"
              data-testid="kpi-active-suppliers"
            >
              {summary.activeSuppliersCount}
            </div>
            <div className="text-xs text-zinc-500 mt-1">
              Distributors linked to {activeBusiness.name.split(' ')[0]}
            </div>
          </div>

          {/* Card 2: Restocks This Month */}
          <div className="bg-white rounded-xl border border-[#E4E4E7] p-4">
            <div className="text-xs font-medium text-zinc-500">Restocks This Month</div>
            <div
              className="font-mono text-2xl font-bold text-[#09090B] mt-1.5"
              data-testid="kpi-restocks-month"
            >
              {formatAmount(summary.restocksThisMonthValue)}
            </div>
            <div className="text-xs text-zinc-500 mt-1 font-mono">
              {summary.restocksThisMonthCount} delivery
              {summary.restocksThisMonthCount === 1 ? '' : ' entries'} ·{' '}
              {activeBranchId === 'all' ? 'All Branches' : activeBranch?.code || 'Branch'}
            </div>
          </div>

          {/* Card 3: Owed to Suppliers (Payables) */}
          <div className="bg-white rounded-xl border border-[#E4E4E7] p-4">
            <div className="text-xs font-medium text-zinc-500">Owed to Suppliers (Payables)</div>
            <div
              data-testid="kpi-supplier-payables"
              className={`font-mono text-2xl font-bold mt-1.5 ${
                summary.hasOverduePayables ? 'text-[#E11D48]' : 'text-[#09090B]'
              }`}
            >
              {formatAmount(summary.totalOwedToSuppliers)}
            </div>
            <div className="text-xs mt-1">
              {summary.hasOverduePayables ? (
                <span className="text-[#E11D48] font-medium">
                  Includes overdue credit balance
                </span>
              ) : summary.totalOwedToSuppliers > 0 ? (
                <span className="text-zinc-500">Open supplier credit terms</span>
              ) : (
                <span className="text-[#10B981] font-medium">All supplier accounts settled</span>
              )}
            </div>
          </div>

          {/* Card 4: Low Stock Items Ready to Reorder */}
          <div className="bg-white rounded-xl border border-[#E4E4E7] p-4 flex flex-col justify-between">
            <div>
              <div className="text-xs font-medium text-zinc-500">
                Low Stock Items Ready to Reorder
              </div>
              <div
                data-testid="kpi-low-stock-reorder"
                className={`font-mono text-2xl font-bold mt-1.5 ${
                  summary.lowStockItems.length > 0 ? 'text-[#E11D48]' : 'text-[#10B981]'
                }`}
              >
                {summary.lowStockItems.length}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('low_stock_reorder')}
              className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer w-fit"
            >
              <span>Create Restock</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* 4 Clean Horizontal Tabs (Purchase Orders FIRST) */}
        <div className="border-b border-[#E4E4E7] flex items-center gap-1 overflow-x-auto">
          <button
            type="button"
            data-testid="tab-purchase-orders"
            onClick={() => setActiveTab('purchase_orders')}
            className={`-mb-px px-4 py-2.5 text-sm font-semibold border-b-2 whitespace-nowrap cursor-pointer ${
              activeTab === 'purchase_orders'
                ? 'border-[#09090B] text-[#09090B]'
                : 'border-transparent text-zinc-500 hover:text-[#09090B]'
            }`}
          >
            Purchase Orders
            <span className="ml-2 font-mono text-xs text-zinc-400">
              {supplierPurchaseOrders.length}
            </span>
          </button>

          <button
            type="button"
            data-testid="tab-grn-history"
            onClick={() => setActiveTab('grn_history')}
            className={`-mb-px px-4 py-2.5 text-sm font-semibold border-b-2 whitespace-nowrap cursor-pointer ${
              activeTab === 'grn_history'
                ? 'border-[#09090B] text-[#09090B]'
                : 'border-transparent text-zinc-500 hover:text-[#09090B]'
            }`}
          >
            Restock History (GRN)
            <span className="ml-2 font-mono text-xs text-zinc-400">{purchaseOrders.length}</span>
          </button>

          <button
            type="button"
            data-testid="tab-suppliers-directory"
            onClick={() => setActiveTab('suppliers_directory')}
            className={`-mb-px px-4 py-2.5 text-sm font-semibold border-b-2 whitespace-nowrap cursor-pointer ${
              activeTab === 'suppliers_directory'
                ? 'border-[#09090B] text-[#09090B]'
                : 'border-transparent text-zinc-500 hover:text-[#09090B]'
            }`}
          >
            Suppliers Directory
            <span className="ml-2 font-mono text-xs text-zinc-400">{suppliers.length}</span>
          </button>

          <button
            type="button"
            data-testid="tab-low-stock-reorder"
            onClick={() => setActiveTab('low_stock_reorder')}
            className={`-mb-px px-4 py-2.5 text-sm font-semibold border-b-2 whitespace-nowrap cursor-pointer ${
              activeTab === 'low_stock_reorder'
                ? 'border-[#09090B] text-[#09090B]'
                : 'border-transparent text-zinc-500 hover:text-[#09090B]'
            }`}
          >
            Low Stock Reorder List
            <span
              className={`ml-2 font-mono text-xs ${
                summary.lowStockItems.length > 0 ? 'text-[#E11D48] font-bold' : 'text-zinc-400'
              }`}
            >
              {summary.lowStockItems.length}
            </span>
          </button>
        </div>

        {/* TAB 1: PURCHASE ORDERS (PO -> GRN) */}
        {activeTab === 'purchase_orders' && (
          <div className="bg-white rounded-xl border border-[#E4E4E7] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse" data-testid="purchase-orders-table">
                <thead>
                  <tr className="border-b border-[#E4E4E7] bg-[#F7F7F5]/70 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                    <th className="py-3 pl-4 pr-3 whitespace-nowrap">PO #</th>
                    <th className="py-3 px-3">Supplier &amp; Branch</th>
                    <th className="py-3 px-3 whitespace-nowrap">Expected</th>
                    <th className="py-3 px-3">Ordered / Received</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">Order Total</th>
                    <th className="py-3 px-3 whitespace-nowrap">Status</th>
                    <th className="py-3 pl-3 pr-4 text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E4E7] text-sm">
                  {supplierPurchaseOrders.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-zinc-500">
                        No Purchase Orders created for {activeBusiness.name} yet. Click{' '}
                        <span className="font-semibold text-[#09090B]">New Purchase Order</span> to send one to a supplier.
                      </td>
                    </tr>
                  ) : (
                    supplierPurchaseOrders.map((po) => {
                      const totalOrdered = po.items.reduce((s, it) => s + it.orderedQty, 0);
                      const totalReceived = po.items.reduce((s, it) => s + it.receivedQty, 0);
                      const poTotalSupplier = po.items.reduce(
                        (s, it) => s + it.orderedQty * it.unitCostSupplier,
                        0
                      );
                      const poTotalLocal = poTotalSupplier * (po.exchangeRateToLocal || 1);
                      const isForeign = po.supplierCurrency !== activeCurrencyCode;
                      const targetBranch = branches.find((b) => b.id === po.branchId);
                      const shareLinks = buildPoShareLinks(po);
                      const canReceive =
                        po.status === 'draft' || po.status === 'sent' || po.status === 'partial';

                      const statusMeta =
                        po.status === 'received'
                          ? { label: 'Fully Received', cls: 'bg-[#10B981]/10 text-[#10B981]' }
                          : po.status === 'partial'
                          ? { label: 'Partially Received', cls: 'bg-[#2563EB]/10 text-[#2563EB]' }
                          : po.status === 'sent'
                          ? { label: 'Sent', cls: 'bg-[#09090B]/10 text-[#09090B]' }
                          : po.status === 'cancelled'
                          ? { label: 'Cancelled', cls: 'bg-[#E11D48]/10 text-[#E11D48]' }
                          : { label: 'Draft', cls: 'bg-zinc-100 text-zinc-600' };

                      return (
                        <tr
                          key={po.id}
                          data-testid={`po-row-${po.poNumber}`}
                          className="hover:bg-[#F7F7F5]/60 transition-colors"
                        >
                          <td className="py-3 pl-4 pr-3 font-mono text-xs font-bold text-[#09090B] whitespace-nowrap">
                            <div>{po.poNumber}</div>
                            <div className="text-[10px] font-normal text-zinc-400">
                              {formatGrnDate(po.createdAt)}
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <div className="font-semibold text-[#09090B]">{po.supplierName}</div>
                            <div className="text-xs text-zinc-500">
                              {targetBranch?.name || activeBranch?.name || 'Main Branch'}
                            </div>
                          </td>
                          <td className="py-3 px-3 font-mono text-xs text-zinc-600 whitespace-nowrap">
                            {po.expectedDate}
                          </td>
                          <td className="py-3 px-3 text-xs text-zinc-700">
                            <div className="font-mono font-semibold text-[#09090B]">
                              {totalReceived} / {totalOrdered} {po.items[0]?.unitLabel || 'units'}
                            </div>
                            <div className="text-[11px] text-zinc-500 truncate max-w-[180px]">
                              {po.items.map((it) => it.productName).join(', ')}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-right font-mono whitespace-nowrap">
                            <div className="text-sm font-bold text-[#09090B]">
                              {formatMoney(poTotalSupplier, po.supplierCurrency)}
                            </div>
                            {isForeign && (
                              <div className="text-[10px] text-zinc-500">
                                ≈ {formatAmount(poTotalLocal)} (@ {po.exchangeRateToLocal})
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold ${statusMeta.cls}`}
                            >
                              {statusMeta.label}
                            </span>
                          </td>
                          <td className="py-3 pl-3 pr-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                data-testid={`po-pdf-btn-${po.poNumber}`}
                                onClick={() => handleDownloadPoPdf(po)}
                                title="Download PO PDF"
                                className="p-1.5 rounded-lg border border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] text-zinc-600 hover:text-[#09090B] cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5" />
                              </button>
                              <a
                                href={shareLinks.whatsappUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="Send PO via WhatsApp"
                                className="p-1.5 rounded-lg border border-[#E4E4E7] bg-white hover:bg-[#10B981]/10 text-[#10B981]"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                              </a>
                              <a
                                href={shareLinks.mailtoUrl}
                                title="Send PO via Email"
                                className="p-1.5 rounded-lg border border-[#E4E4E7] bg-white hover:bg-[#2563EB]/10 text-[#2563EB]"
                              >
                                <Mail className="w-3.5 h-3.5" />
                              </a>
                              {po.status === 'draft' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    updatePurchaseOrderStatus(po.id, 'sent');
                                    showSuppliersToast(`${po.poNumber} marked as Sent.`);
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] text-xs font-semibold text-[#09090B] cursor-pointer"
                                >
                                  <Send className="w-3 h-3" />
                                  <span>Mark Sent</span>
                                </button>
                              )}
                              {canReceive && (
                                <button
                                  type="button"
                                  data-testid={`po-receive-btn-${po.poNumber}`}
                                  onClick={() => openReceiveStockModal({ purchaseOrder: po })}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold cursor-pointer"
                                >
                                  <span>Receive Stock →</span>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2: RESTOCK HISTORY (GRN) */}
        {activeTab === 'grn_history' && (
          <div className="bg-white rounded-xl border border-[#E4E4E7] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse" data-testid="grn-history-table">
                <thead>
                  <tr className="border-b border-[#E4E4E7] bg-[#F7F7F5]/70 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                    <th className="py-3 pl-4 pr-3 whitespace-nowrap">GRN #</th>
                    <th className="py-3 px-3 whitespace-nowrap">Date</th>
                    <th className="py-3 px-3">Supplier</th>
                    <th className="py-3 px-3">Branch</th>
                    <th className="py-3 px-3">Items Received</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">Total Cost</th>
                    <th className="py-3 px-3 whitespace-nowrap">Payment Status</th>
                    <th className="py-3 pl-3 pr-4 text-right whitespace-nowrap">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E4E7] text-sm">
                  {purchaseOrders.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-zinc-500">
                        No restock deliveries recorded for {activeBusiness.name} yet. Click{' '}
                        <span className="font-semibold text-[#09090B]">Receive Stock (GRN)</span> to log one.
                      </td>
                    </tr>
                  ) : (
                    purchaseOrders.map((grn) => {
                      const statusLabel =
                        grn.paymentStatus === 'paid'
                          ? 'Paid'
                          : grn.paymentStatus === 'partial'
                          ? 'Part-Paid'
                          : 'Credit';
                      const statusStyle =
                        grn.paymentStatus === 'paid'
                          ? 'bg-[#10B981]/10 text-[#10B981]'
                          : grn.paymentStatus === 'partial'
                          ? 'bg-[#2563EB]/10 text-[#2563EB]'
                          : 'bg-[#E11D48]/10 text-[#E11D48]';
                      const itemsSummary = renderItemsSummary(grn);
                      const branchLabel = grn.branchName || activeBranch?.name || 'Main Branch';

                      return (
                        <tr key={grn.id} className="hover:bg-[#F7F7F5]/60 transition-colors">
                          <td className="py-3 pl-4 pr-3 font-mono text-xs font-bold text-[#09090B] whitespace-nowrap">
                            {grn.grnNumber}
                          </td>
                          <td className="py-3 px-3 font-mono text-xs text-zinc-600 whitespace-nowrap">
                            {formatGrnDate(grn.dateReceived || grn.date)}
                          </td>
                          <td className="py-3 px-3 font-medium text-[#09090B] max-w-[175px]">
                            <div className="leading-snug truncate" title={grn.supplierName}>
                              {grn.supplierName}
                            </div>
                            {grn.invoiceRef && (
                              <div
                                className="font-mono text-[11px] text-zinc-400 mt-0.5 truncate"
                                title={grn.invoiceRef}
                              >
                                Ref: {grn.invoiceRef}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3 text-xs text-zinc-600 max-w-[140px]">
                            <div className="truncate" title={branchLabel}>
                              {branchLabel}
                            </div>
                          </td>
                          <td
                            className="py-3 px-3 text-xs text-zinc-700 max-w-[170px] truncate"
                            title={itemsSummary}
                          >
                            {itemsSummary}
                          </td>
                          <td className="py-3 px-3 font-mono text-sm font-bold text-[#09090B] text-right whitespace-nowrap">
                            {formatAmount(grn.totalCost)}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold ${statusStyle}`}
                            >
                              {statusLabel}
                            </span>
                          </td>
                          <td className="py-3 pl-3 pr-4 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => setViewingGrn(grn)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] text-xs font-semibold text-[#09090B] cursor-pointer"
                            >
                              <FileText className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                              <span>View / Print GRN</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2: SUPPLIERS DIRECTORY */}
        {activeTab === 'suppliers_directory' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="relative w-full max-w-sm">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={supplierSearch}
                  onChange={(e) => setSupplierSearch(e.target.value)}
                  placeholder="Search suppliers, contact person, or products..."
                  className="w-full h-10 pl-9 pr-3 rounded-xl border border-[#E4E4E7] bg-white text-sm text-[#09090B] focus:outline-none focus:border-[#09090B]"
                />
              </div>
            </div>

            <div className="bg-white rounded-xl border border-[#E4E4E7] overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse" data-testid="suppliers-directory-table">
                  <thead>
                    <tr className="border-b border-[#E4E4E7] bg-[#F7F7F5]/70 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                      <th className="py-3 px-4">Supplier Name</th>
                      <th className="py-3 px-4">Contact Person &amp; Phone</th>
                      <th className="py-3 px-4">Main Products Supplied</th>
                      <th className="py-3 px-4 text-right">Total Supplied</th>
                      <th className="py-3 px-4 text-right">Balance Owed</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E4E7] text-sm">
                    {filteredSuppliers.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-zinc-500">
                          No suppliers match your search for {activeBusiness.name}.
                        </td>
                      </tr>
                    ) : (
                      filteredSuppliers.map((sup) => {
                        const totalSupplied =
                          summary.supplierTotalSuppliedMap[sup.id] || sup.totalSupplied || 0;
                        const hasBalance = sup.outstandingBalance > 0;
                        const hasOverdue = (sup.overdueBalance || 0) > 0;

                        return (
                          <tr key={sup.id} className="hover:bg-[#F7F7F5]/60 transition-colors">
                            <td className="py-3 px-4">
                              <div className="font-semibold text-[#09090B]">{sup.name}</div>
                              {sup.email && (
                                <div className="text-xs text-zinc-500">{sup.email}</div>
                              )}
                            </td>
                            <td className="py-3 px-4">
                              <div className="text-sm text-[#09090B]">{sup.contactPerson}</div>
                              <div className="font-mono text-xs text-zinc-500">{sup.phone}</div>
                            </td>
                            <td className="py-3 px-4 text-xs text-zinc-700">{sup.category}</td>
                            <td className="py-3 px-4 font-mono text-sm font-semibold text-[#09090B] text-right whitespace-nowrap">
                              {formatAmount(totalSupplied)}
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <div
                                className={`font-mono text-sm font-bold ${
                                  hasOverdue
                                    ? 'text-[#E11D48]'
                                    : hasBalance
                                    ? 'text-[#09090B]'
                                    : 'text-[#10B981]'
                                }`}
                              >
                                {formatAmount(sup.outstandingBalance)}
                              </div>
                              {hasOverdue && (
                                <div className="text-[11px] font-medium text-[#E11D48]">
                                  Overdue
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openReceiveStockModal({ supplierId: sup.id })}
                                  className="px-2.5 py-1.5 rounded-lg bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold cursor-pointer"
                                >
                                  Restock
                                </button>
                                <button
                                  type="button"
                                  data-testid={`record-payment-${sup.id}`}
                                  disabled={!hasBalance}
                                  onClick={() => openPaymentModal(sup)}
                                  className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                                    hasBalance
                                      ? 'border-[#2563EB]/40 bg-[#2563EB]/5 hover:bg-[#2563EB]/10 text-[#2563EB] cursor-pointer'
                                      : 'border-[#E4E4E7] bg-zinc-50 text-zinc-300 cursor-not-allowed'
                                  }`}
                                >
                                  Record Payment
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEditSupplierModal(sup)}
                                  className="p-1.5 rounded-lg border border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] text-zinc-600 cursor-pointer"
                                  title="Edit supplier"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: LOW STOCK REORDER LIST */}
        {activeTab === 'low_stock_reorder' && (
          <div className="bg-white rounded-xl border border-[#E4E4E7] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse" data-testid="low-stock-reorder-table">
                <thead>
                  <tr className="border-b border-[#E4E4E7] bg-[#F7F7F5]/70 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                    <th className="py-3 px-4">Product</th>
                    <th className="py-3 px-4">Usual Supplier</th>
                    <th className="py-3 px-4 text-right">In Stock ({activeBranchId === 'all' ? 'All' : activeBranch?.code})</th>
                    <th className="py-3 px-4 text-right">Reorder Point</th>
                    <th className="py-3 px-4 text-right">Suggested Qty</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E4E7] text-sm">
                  {summary.lowStockItems.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center">
                        <div className="inline-flex items-center gap-2 text-[#10B981] font-semibold">
                          <CheckCircle2 className="w-4 h-4" />
                          <span>All products in this branch are above their reorder threshold.</span>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    summary.lowStockItems.map((entry) => (
                      <tr key={entry.product.id} className="hover:bg-[#F7F7F5]/60 transition-colors">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-[#09090B]">{entry.product.name}</div>
                          <div className="font-mono text-xs text-zinc-500">
                            {entry.product.sku} · {entry.product.category}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs text-zinc-700">
                          {entry.usualSupplierName}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-[#E11D48]">
                          {entry.branchStock} {entry.product.baseUnitLabel || entry.product.unit}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs text-zinc-600">
                          {entry.reorderLevel}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs font-semibold text-[#09090B]">
                          +{entry.suggestedReorderQty} {entry.product.baseUnitLabel || entry.product.unit}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            data-testid={`restock-now-${entry.product.id}`}
                            onClick={() =>
                              openReceiveStockModal({
                                supplierId: entry.usualSupplierId,
                                product: entry.product,
                                suggestedQty: entry.suggestedReorderQty,
                              })
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold cursor-pointer"
                          >
                            <Truck className="w-3.5 h-3.5" />
                            <span>Restock Now</span>
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* MODAL 1: RECEIVE STOCK (GRN) */}
      {grnModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-3xl bg-white rounded-2xl border border-[#E4E4E7] shadow-2xl overflow-hidden my-6">
            <div className="px-6 py-4 border-b border-[#E4E4E7] flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-[#09090B]">Receive Stock (GRN)</h2>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Log supplier delivery into branch inventory and update payables automatically.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setGrnModalOpen(false)}
                className="w-8 h-8 rounded-lg border border-[#E4E4E7] flex items-center justify-center text-zinc-500 hover:text-[#09090B] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitGrn} className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
              {grnLinkedPoNumber && (
                <div
                  data-testid="grn-linked-po-banner"
                  className="p-3 rounded-xl bg-[#2563EB]/[0.06] border border-[#2563EB]/25 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="flex items-center gap-2 text-[#2563EB] font-semibold">
                    <ClipboardList className="w-4 h-4 shrink-0" />
                    <span>
                      Receiving stock against Purchase Order{' '}
                      <strong className="font-mono">{grnLinkedPoNumber}</strong> — remaining quantities pre-filled.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setGrnLinkedPoId(undefined);
                      setGrnLinkedPoNumber(undefined);
                    }}
                    className="text-[11px] font-semibold text-zinc-500 hover:text-[#09090B] cursor-pointer"
                  >
                    Unlink
                  </button>
                </div>
              )}

              {grnError && (
                <div className="p-3 rounded-lg bg-[#E11D48]/10 border border-[#E11D48]/30 text-xs font-medium text-[#E11D48] flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{grnError}</span>
                </div>
              )}

              {/* Supplier, Branch & Invoice Ref */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <SupplierCombobox
                    label="Supplier *"
                    suppliers={suppliers}
                    value={grnSupplierId}
                    onChange={(id) => {
                      setGrnSupplierId(id);
                      if (grnError) setGrnError(null);
                    }}
                    onQuickAddSupplier={(input) => addSupplier(input)}
                    testIdPrefix="grn"
                    hasError={Boolean(grnError && !suppliers.some((s) => s.id === grnSupplierId))}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                    Destination Branch
                  </label>
                  <select
                    value={grnBranchId}
                    onChange={(e) => setGrnBranchId(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#E4E4E7] bg-white text-sm focus:outline-none focus:border-[#09090B]"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                    Supplier Invoice / Waybill #
                  </label>
                  <input
                    type="text"
                    value={grnInvoiceRef}
                    onChange={(e) => setGrnInvoiceRef(e.target.value)}
                    placeholder="Optional ref e.g. INV-4021"
                    className="w-full h-10 px-3 rounded-lg border border-[#E4E4E7] text-sm font-mono focus:outline-none focus:border-[#09090B]"
                  />
                </div>
              </div>

              {/* Line Items */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                    Products Received
                  </div>
                  <button
                    type="button"
                    onClick={() => setGrnLines((prev) => [...prev, makeLineForProduct()])}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Another Product</span>
                  </button>
                </div>

                <div className="space-y-3">
                  {grnLines.map((line) => {
                    const calc = computeLineBaseUnitsAndTotal(line);
                    const hasBulk = calc.packSize > 1;
                    return (
                      <div
                        key={line.id}
                        className="p-3.5 rounded-xl border border-[#E4E4E7] bg-[#F7F7F5]/60 space-y-3"
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                          <div className="sm:col-span-5">
                            <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                              Product
                            </label>
                            <select
                              value={line.productId}
                              onChange={(e) => {
                                const nextProd = products.find((p) => p.id === e.target.value);
                                setGrnLines((prev) =>
                                  prev.map((l) =>
                                    l.id === line.id
                                      ? {
                                          ...l,
                                          productId: e.target.value,
                                          unitMode:
                                            nextProd && (nextProd.unitsPerBulk || nextProd.cartonRatio || 1) > 1
                                              ? 'bulk'
                                              : 'base',
                                          unitCost: String(nextProd?.costPrice || 0),
                                          batchNumber: nextProd?.batchNumber || '',
                                          expiryDate: nextProd?.expiryDate || '',
                                        }
                                      : l
                                  )
                                );
                              }}
                              className="w-full h-9 px-2.5 rounded-lg border border-[#E4E4E7] bg-white text-xs focus:outline-none focus:border-[#09090B]"
                            >
                              {products.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name} ({p.sku})
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="sm:col-span-2">
                            <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                              Unit Mode
                            </label>
                            <select
                              value={hasBulk ? line.unitMode : 'base'}
                              disabled={!hasBulk}
                              onChange={(e) =>
                                setGrnLines((prev) =>
                                  prev.map((l) =>
                                    l.id === line.id
                                      ? { ...l, unitMode: e.target.value as 'base' | 'bulk' }
                                      : l
                                  )
                                )
                              }
                              className="w-full h-9 px-2 rounded-lg border border-[#E4E4E7] bg-white text-xs disabled:bg-zinc-100"
                            >
                              <option value="base">
                                Single ({calc.prod?.baseUnitLabel || calc.prod?.unit || 'Unit'})
                              </option>
                              {hasBulk && (
                                <option value="bulk">
                                  {calc.prod?.bulkUnitLabel || 'Carton'} ({calc.packSize})
                                </option>
                              )}
                            </select>
                          </div>

                          <div className="sm:col-span-2">
                            <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                              Qty
                            </label>
                            <input
                              type="number"
                              min="1"
                              step={calc.prod?.allowDecimalQty ? '0.5' : '1'}
                              value={line.qty}
                              onChange={(e) =>
                                setGrnLines((prev) =>
                                  prev.map((l) =>
                                    l.id === line.id ? { ...l, qty: e.target.value } : l
                                  )
                                )
                              }
                              className="w-full h-9 px-2.5 rounded-lg border border-[#E4E4E7] bg-white text-xs font-mono"
                            />
                          </div>

                          <div className="sm:col-span-2">
                            <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                              Cost / Base Unit
                            </label>
                            <input
                              type="number"
                              min="0"
                              value={line.unitCost}
                              onChange={(e) =>
                                setGrnLines((prev) =>
                                  prev.map((l) =>
                                    l.id === line.id ? { ...l, unitCost: e.target.value } : l
                                  )
                                )
                              }
                              className="w-full h-9 px-2.5 rounded-lg border border-[#E4E4E7] bg-white text-xs font-mono"
                            />
                          </div>

                          <div className="sm:col-span-1 flex justify-end">
                            <button
                              type="button"
                              disabled={grnLines.length <= 1}
                              onClick={() =>
                                setGrnLines((prev) => prev.filter((l) => l.id !== line.id))
                              }
                              className="h-9 w-9 rounded-lg border border-[#E4E4E7] bg-white hover:text-[#E11D48] text-zinc-400 flex items-center justify-center disabled:opacity-30 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-center pt-1">
                          <input
                            type="text"
                            value={line.batchNumber}
                            onChange={(e) =>
                              setGrnLines((prev) =>
                                prev.map((l) =>
                                  l.id === line.id ? { ...l, batchNumber: e.target.value } : l
                                )
                              )
                            }
                            placeholder="Batch # (optional)"
                            className="h-8 px-2.5 rounded-lg border border-[#E4E4E7] bg-white text-xs font-mono"
                          />
                          <input
                            type="date"
                            value={line.expiryDate}
                            onChange={(e) =>
                              setGrnLines((prev) =>
                                prev.map((l) =>
                                  l.id === line.id ? { ...l, expiryDate: e.target.value } : l
                                )
                              )
                            }
                            className="h-8 px-2.5 rounded-lg border border-[#E4E4E7] bg-white text-xs font-mono"
                          />
                          <div className="text-right font-mono text-xs text-zinc-600">
                            +{calc.baseUnits} base units ·{' '}
                            <span className="font-bold text-[#09090B]">
                              {formatAmount(calc.lineTotal)}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Collapsible Landed Cost Calculator (Shipping, Customs & Clearing) */}
              <div
                data-testid="grn-landed-cost-section"
                className="rounded-xl border border-[#E4E4E7] bg-[#F7F7F5]/60 overflow-hidden"
              >
                <button
                  type="button"
                  data-testid="toggle-landed-cost-btn"
                  onClick={() => setLandedCostExpanded((v) => !v)}
                  className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-[#F7F7F5] transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <Ship className="w-4 h-4 text-[#2563EB] shrink-0" />
                    <span className="text-xs font-bold text-[#09090B]">
                      Add Shipping, Customs &amp; Clearing Costs (Landed Cost)
                    </span>
                    {grnLandedCostSummary.totalExtraLandedCosts > 0 && (
                      <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-[#2563EB]/10 text-[#2563EB]">
                        +{formatAmount(grnLandedCostSummary.totalExtraLandedCosts)}
                      </span>
                    )}
                  </div>
                  {landedCostExpanded ? (
                    <ChevronUp className="w-4 h-4 text-zinc-500" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-zinc-500" />
                  )}
                </button>

                {landedCostExpanded && (
                  <div className="px-4 pb-4 pt-3 border-t border-[#E4E4E7] bg-white space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                          Freight / Shipping ({activeCurrencyCode})
                        </label>
                        <input
                          type="number"
                          min="0"
                          data-testid="landed-freight-input"
                          value={landedFreight}
                          onChange={(e) => setLandedFreight(e.target.value)}
                          placeholder="0"
                          className="w-full h-9 px-2.5 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] focus:bg-white font-mono text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                          Customs / Duty ({activeCurrencyCode})
                        </label>
                        <input
                          type="number"
                          min="0"
                          data-testid="landed-customs-input"
                          value={landedCustoms}
                          onChange={(e) => setLandedCustoms(e.target.value)}
                          placeholder="0"
                          className="w-full h-9 px-2.5 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] focus:bg-white font-mono text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                          Clearing / Handling ({activeCurrencyCode})
                        </label>
                        <input
                          type="number"
                          min="0"
                          data-testid="landed-clearing-input"
                          value={landedClearing}
                          onChange={(e) => setLandedClearing(e.target.value)}
                          placeholder="0"
                          className="w-full h-9 px-2.5 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] focus:bg-white font-mono text-xs"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-zinc-600">
                        Cost Allocation Method:
                      </span>
                      <div className="inline-flex p-0.5 rounded-lg bg-[#F7F7F5] border border-[#E4E4E7]">
                        <button
                          type="button"
                          data-testid="landed-split-by-value-btn"
                          onClick={() => setLandedAllocationMethod('by_value')}
                          className={`px-3 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                            landedAllocationMethod === 'by_value'
                              ? 'bg-[#09090B] text-white'
                              : 'text-zinc-600 hover:text-[#09090B]'
                          }`}
                        >
                          Split by Item Value
                        </button>
                        <button
                          type="button"
                          data-testid="landed-split-by-qty-btn"
                          onClick={() => setLandedAllocationMethod('by_qty')}
                          className={`px-3 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                            landedAllocationMethod === 'by_qty'
                              ? 'bg-[#09090B] text-white'
                              : 'text-zinc-600 hover:text-[#09090B]'
                          }`}
                        >
                          Split by Quantity
                        </button>
                      </div>
                    </div>

                    {grnLandedCostSummary.lines.length > 0 && (
                      <div
                        data-testid="landed-cost-preview-table"
                        className="rounded-lg border border-[#E4E4E7] overflow-hidden"
                      >
                        <table className="w-full text-left text-[11px] border-collapse">
                          <thead>
                            <tr className="bg-[#F7F7F5] border-b border-[#E4E4E7] font-mono text-[10px] uppercase text-zinc-500">
                              <th className="py-2 px-3">Item</th>
                              <th className="py-2 px-2 text-right">Base Units</th>
                              <th className="py-2 px-3 text-right">Supplier Cost ➔ True Landed Cost</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E4E4E7] font-mono">
                            {grnLandedCostSummary.lines.map((row) => (
                              <tr key={row.productId}>
                                <td className="py-2 px-3 font-sans font-medium text-[#09090B]">
                                  {row.productName}
                                </td>
                                <td className="py-2 px-2 text-right text-zinc-600">
                                  {row.baseUnitsReceived}
                                </td>
                                <td className="py-2 px-3 text-right">
                                  <span className="text-zinc-500">{formatAmount(row.unitCostLocal)}</span>
                                  <span className="mx-1.5 text-zinc-400">➔</span>
                                  <span className="font-bold text-[#2563EB]">
                                    {formatAmount(row.trueLandedUnitCost)}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Payment Status */}
              <div className="pt-3 border-t border-[#E4E4E7] grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                    Payment Status
                  </label>
                  <select
                    value={grnPaymentMode}
                    onChange={(e) => setGrnPaymentMode(e.target.value as any)}
                    className="w-full h-10 px-3 rounded-lg border border-[#E4E4E7] bg-white text-sm focus:outline-none focus:border-[#09090B]"
                  >
                    <option value="paid_transfer">Paid Now — Bank Transfer</option>
                    <option value="paid_cash">Paid Now — Cash Drawer</option>
                    <option value="partial">Part-Paid (Balance on Credit)</option>
                    <option value="credit">On Supplier Credit (Pay Later)</option>
                  </select>
                </div>

                {grnPaymentMode === 'partial' && (
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                        Amount Paid Now
                      </label>
                      <input
                        type="number"
                        min="0"
                        max={grnGrandTotal}
                        value={grnAmountPaidNow}
                        onChange={(e) => setGrnAmountPaidNow(e.target.value)}
                        placeholder="0"
                        className="w-full h-10 px-3 rounded-lg border border-[#E4E4E7] text-sm font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                        Due Date
                      </label>
                      <input
                        type="date"
                        value={grnDueDate}
                        onChange={(e) => setGrnDueDate(e.target.value)}
                        className="w-full h-10 px-3 rounded-lg border border-[#E4E4E7] text-sm font-mono"
                      />
                    </div>
                  </div>
                )}

                {grnPaymentMode === 'credit' && (
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                      Payment Due Date
                    </label>
                    <input
                      type="date"
                      value={grnDueDate}
                      onChange={(e) => setGrnDueDate(e.target.value)}
                      className="w-full h-10 px-3 rounded-lg border border-[#E4E4E7] text-sm font-mono"
                    />
                  </div>
                )}
              </div>

              {/* Footer Summary & Submit */}
              <div className="pt-4 border-t border-[#E4E4E7] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <div className="text-xs text-zinc-500">
                    {grnLandedCostSummary.totalExtraLandedCosts > 0
                      ? 'Supplier Stock Cost + Landed Costs'
                      : 'Total Restock Cost'}
                  </div>
                  <div className="font-mono text-xl font-bold text-[#09090B]">
                    {formatAmount(grnLandedCostSummary.grandTotalLandedCost)}
                  </div>
                  {grnLandedCostSummary.totalExtraLandedCosts > 0 && (
                    <div className="font-mono text-[11px] text-[#2563EB]">
                      Stock: {formatAmount(grnGrandTotal)} + Shipping/Duty:{' '}
                      {formatAmount(grnLandedCostSummary.totalExtraLandedCosts)}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setGrnModalOpen(false)}
                    className="px-4 py-2.5 rounded-xl border border-[#E4E4E7] bg-white text-sm font-semibold text-zinc-700 hover:bg-[#F7F7F5] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    data-testid="submit-grn-btn"
                    className="px-5 py-2.5 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white text-sm font-semibold cursor-pointer"
                  >
                    Confirm &amp; Receive Stock
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: ADD / EDIT SUPPLIER */}
      {supplierModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl border border-[#E4E4E7] shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E4E4E7] flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-[#09090B]">
                  {editingSupplier ? 'Edit Supplier' : 'Add Supplier'}
                </h2>
                <p className="text-xs text-zinc-500 mt-0.5">{activeBusiness.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setSupplierModalOpen(false)}
                className="w-8 h-8 rounded-lg border border-[#E4E4E7] flex items-center justify-center text-zinc-500 hover:text-[#09090B] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveSupplier} className="p-6 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Supplier / Distributor Name
                </label>
                <input
                  type="text"
                  required
                  value={supplierForm.name}
                  onChange={(e) => setSupplierForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="e.g. Unilever Nigeria Depot"
                  className="w-full h-10 px-3 rounded-lg border border-[#E4E4E7] text-sm focus:outline-none focus:border-[#09090B]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">
                    Contact Person
                  </label>
                  <input
                    type="text"
                    required
                    value={supplierForm.contactPerson}
                    onChange={(e) =>
                      setSupplierForm((f) => ({ ...f, contactPerson: e.target.value }))
                    }
                    placeholder="e.g. Alhaji Musa"
                    className="w-full h-10 px-3 rounded-lg border border-[#E4E4E7] text-sm focus:outline-none focus:border-[#09090B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    required
                    value={supplierForm.phone}
                    onChange={(e) => setSupplierForm((f) => ({ ...f, phone: e.target.value }))}
                    placeholder="0803-000-0000"
                    className="w-full h-10 px-3 rounded-lg border border-[#E4E4E7] text-sm font-mono focus:outline-none focus:border-[#09090B]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Email (Optional)
                </label>
                <input
                  type="email"
                  value={supplierForm.email}
                  onChange={(e) => setSupplierForm((f) => ({ ...f, email: e.target.value }))}
                  placeholder="orders@distributor.ng"
                  className="w-full h-10 px-3 rounded-lg border border-[#E4E4E7] text-sm focus:outline-none focus:border-[#09090B]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Main Products Supplied
                </label>
                <input
                  type="text"
                  required
                  value={supplierForm.category}
                  onChange={(e) => setSupplierForm((f) => ({ ...f, category: e.target.value }))}
                  placeholder="e.g. Beverages, Cartons & Cooking Oil"
                  className="w-full h-10 px-3 rounded-lg border border-[#E4E4E7] text-sm focus:outline-none focus:border-[#09090B]"
                />
              </div>

              <div className="pt-3 border-t border-[#E4E4E7] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSupplierModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-[#E4E4E7] bg-white text-sm font-semibold text-zinc-700 hover:bg-[#F7F7F5] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#09090B] hover:bg-zinc-800 text-white text-sm font-semibold cursor-pointer"
                >
                  {editingSupplier ? 'Save Changes' : 'Save Supplier'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: RECORD SUPPLIER PAYMENT */}
      {paymentSupplier && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl border border-[#E4E4E7] shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E4E4E7] flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-[#09090B]">Record Supplier Payment</h2>
                <p className="text-xs text-zinc-500 mt-0.5">{paymentSupplier.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setPaymentSupplier(null)}
                className="w-8 h-8 rounded-lg border border-[#E4E4E7] flex items-center justify-center text-zinc-500 hover:text-[#09090B] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleRecordPayment} className="p-6 space-y-4">
              <div className="p-3.5 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-600">Current Balance Owed</span>
                <span className="font-mono text-base font-bold text-[#E11D48]">
                  {formatAmount(paymentSupplier.outstandingBalance)}
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Payment Amount
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  max={paymentSupplier.outstandingBalance}
                  value={paymentAmount}
                  onChange={(e) => setPaymentAmount(e.target.value)}
                  data-testid="supplier-payment-amount-input"
                  className="w-full h-10 px-3 rounded-lg border border-[#E4E4E7] text-sm font-mono focus:outline-none focus:border-[#09090B]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Paid From Account
                </label>
                <select
                  value={paymentAccount}
                  onChange={(e) =>
                    setPaymentAccount(e.target.value as OperatingExpense['accountPaidFrom'])
                  }
                  className="w-full h-10 px-3 rounded-lg border border-[#E4E4E7] bg-white text-sm focus:outline-none focus:border-[#09090B]"
                >
                  <option value="Primary Bank Account">Primary Bank Account</option>
                  <option value="Card Settlement Account">Card Settlement Account</option>
                  <option value="Cash Drawer">Cash Drawer</option>
                  <option value="General Safe">General Safe</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                    Transfer / Receipt Ref
                  </label>
                  <input
                    type="text"
                    value={paymentRef}
                    onChange={(e) => setPaymentRef(e.target.value)}
                    placeholder="Optional ref"
                    className="w-full h-10 px-3 rounded-lg border border-[#E4E4E7] text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                    Note (Optional)
                  </label>
                  <input
                    type="text"
                    value={paymentNotes}
                    onChange={(e) => setPaymentNotes(e.target.value)}
                    placeholder="e.g. Part settlement"
                    className="w-full h-10 px-3 rounded-lg border border-[#E4E4E7] text-sm"
                  />
                </div>
              </div>

              <p className="text-xs text-zinc-500">
                This payment reduces the supplier&apos;s balance owed and records the outflow in Bookkeeping &amp; Expenses.
              </p>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPaymentSupplier(null)}
                  className="px-4 py-2 rounded-lg border border-[#E4E4E7] bg-white text-sm font-semibold text-zinc-700 hover:bg-[#F7F7F5] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  data-testid="confirm-supplier-payment-btn"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#09090B] hover:bg-zinc-800 text-white text-sm font-semibold cursor-pointer"
                >
                  <CreditCard className="w-4 h-4" />
                  <span>Confirm Payment</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: VIEW / PRINT GRN */}
      {viewingGrn && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-white rounded-2xl border border-[#E4E4E7] shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E4E4E7] flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-[#09090B]">
                  Goods Received Note · {viewingGrn.grnNumber}
                </h2>
                <p className="text-xs text-zinc-500 mt-0.5">
                  {activeBusiness.name} · {viewingGrn.branchName || activeBranch?.name}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="print-grn-btn"
                  onClick={() =>
                    triggerIsolatedDomPrint({
                      sourceElement: grnPrintableRef.current,
                      pageCssRule: getReceiptPrintPageCssRule('A4'),
                      contentWidthCss: '100%',
                      contentPaddingCss: '8mm',
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] text-xs font-semibold text-[#09090B] cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print GRN</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewingGrn(null)}
                  className="w-8 h-8 rounded-lg border border-[#E4E4E7] flex items-center justify-center text-zinc-500 hover:text-[#09090B] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div ref={grnPrintableRef} className="p-6 space-y-5 bg-white text-[#09090B]">
              <div className="hidden print:block border-b border-[#E4E4E7] pb-3 mb-2">
                <div className="text-base font-bold text-[#09090B]">
                  Goods Received Note · {viewingGrn.grnNumber}
                </div>
                <div className="text-xs text-zinc-500">
                  {activeBusiness.name} · {viewingGrn.branchName || activeBranch?.name}
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-[#F7F7F5] p-4 rounded-xl border border-[#E4E4E7]">
                <div>
                  <div className="text-zinc-500">Supplier</div>
                  <div className="font-semibold text-[#09090B] mt-0.5">
                    {viewingGrn.supplierName}
                  </div>
                </div>
                <div>
                  <div className="text-zinc-500">Date Received</div>
                  <div className="font-mono font-semibold text-[#09090B] mt-0.5">
                    {formatGrnDate(viewingGrn.dateReceived || viewingGrn.date)}
                  </div>
                </div>
                <div>
                  <div className="text-zinc-500">Invoice Ref</div>
                  <div className="font-mono font-semibold text-[#09090B] mt-0.5">
                    {viewingGrn.invoiceRef || viewingGrn.invoiceNumber || '—'}
                  </div>
                </div>
                <div>
                  <div className="text-zinc-500">Received By</div>
                  <div className="font-semibold text-[#09090B] mt-0.5">
                    {viewingGrn.receivedBy || 'Store Manager'}
                  </div>
                </div>
              </div>

              <div className="border border-[#E4E4E7] rounded-xl overflow-hidden">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#E4E4E7] bg-[#F7F7F5] text-zinc-500 uppercase font-semibold">
                      <th className="py-2.5 px-3">Product</th>
                      <th className="py-2.5 px-3 text-right">Qty Received</th>
                      <th className="py-2.5 px-3 text-right">Unit Cost</th>
                      <th className="py-2.5 px-3 text-right">Line Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E4E7]">
                    {viewingGrn.items.map((item, idx) => {
                      const lineCost =
                        item.totalCost ?? Math.round(item.quantityReceived * item.costPerUnit);
                      return (
                        <tr key={`${item.productId}-${idx}`}>
                          <td className="py-2.5 px-3 font-medium text-[#09090B]">
                            <div>{item.productName}</div>
                            {(item.batchNumber || item.expiryDate) && (
                              <div className="font-mono text-[10px] text-zinc-500">
                                {item.batchNumber ? `Batch: ${item.batchNumber}` : ''}
                                {item.batchNumber && item.expiryDate ? ' · ' : ''}
                                {item.expiryDate ? `Exp: ${item.expiryDate}` : ''}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-zinc-700">
                            {item.unitMode === 'bulk' && item.packsReceived && item.unitsPerBulk
                              ? `${item.packsReceived} ${item.unitLabel || 'Pack'}s (${item.quantityReceived})`
                              : `${item.quantityReceived} ${item.unitLabel || 'units'}`}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-zinc-700">
                            {formatAmount(item.costPerUnit)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold text-[#09090B]">
                            {formatAmount(lineCost)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {viewingGrn.landedCosts &&
                viewingGrn.landedCosts.freight +
                  viewingGrn.landedCosts.customsDuty +
                  viewingGrn.landedCosts.clearingOther >
                  0 && (
                  <div className="p-3.5 rounded-xl bg-[#2563EB]/[0.05] border border-[#2563EB]/20 text-xs flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[#2563EB]">
                      Landed Costs Applied ({viewingGrn.landedCosts.allocationMethod === 'by_qty' ? 'By Quantity' : 'By Value'})
                    </span>
                    <span className="font-mono text-[#09090B]">
                      Freight: {formatAmount(viewingGrn.landedCosts.freight)} · Customs:{' '}
                      {formatAmount(viewingGrn.landedCosts.customsDuty)} · Clearing:{' '}
                      {formatAmount(viewingGrn.landedCosts.clearingOther)}
                    </span>
                  </div>
                )}

              <div className="flex items-center justify-between pt-2 border-t border-[#E4E4E7]">
                <div className="text-xs text-zinc-500 flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-zinc-400" />
                  <span>
                    Paid: <strong className="font-mono text-[#09090B]">{formatAmount(viewingGrn.amountPaid)}</strong>
                    {' · '}
                    Balance:{' '}
                    <strong className="font-mono text-[#09090B]">
                      {formatAmount(Math.max(0, viewingGrn.totalCost - viewingGrn.amountPaid))}
                    </strong>
                  </span>
                </div>
                <div className="text-right">
                  <div className="text-xs text-zinc-500">Total Cost</div>
                  <div className="font-mono text-lg font-bold text-[#09090B]">
                    {formatAmount(viewingGrn.totalCost)}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 5: NEW PURCHASE ORDER */}
      {poModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="New Purchase Order"
          data-testid="new-po-modal"
          className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4 overflow-y-auto"
        >
          <div className="w-full max-w-3xl bg-white rounded-2xl border border-[#E4E4E7] shadow-2xl overflow-hidden my-6">
            <div className="px-6 py-4 border-b border-[#E4E4E7] flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-[#09090B]">New Purchase Order</h2>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Create an official supplier order, export PDF, or receive stock when it arrives.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPoModalOpen(false)}
                className="w-8 h-8 rounded-lg border border-[#E4E4E7] flex items-center justify-center text-zinc-500 hover:text-[#09090B] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
              {poError && (
                <div className="p-3 rounded-lg bg-[#E11D48]/10 border border-[#E11D48]/30 text-xs font-medium text-[#E11D48] flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{poError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <SupplierCombobox
                    label="Supplier *"
                    suppliers={suppliers}
                    value={poSupplierId}
                    onChange={(id) => {
                      setPoSupplierId(id);
                      if (poError) setPoError(null);
                    }}
                    onQuickAddSupplier={(input) => addSupplier(input)}
                    testIdPrefix="po"
                    hasError={Boolean(poError && !suppliers.some((s) => s.id === poSupplierId))}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                    Destination Branch
                  </label>
                  <select
                    value={poBranchId}
                    onChange={(e) => setPoBranchId(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#E4E4E7] bg-white text-sm"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                    Expected Delivery Date
                  </label>
                  <input
                    type="date"
                    value={poExpectedDate}
                    onChange={(e) => setPoExpectedDate(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#E4E4E7] text-sm font-mono"
                  />
                </div>
              </div>

              {/* Supplier Currency & Editable Exchange Rate */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7]">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">
                    Supplier Currency
                  </label>
                  <select
                    data-testid="po-currency-select"
                    value={poCurrency}
                    onChange={(e) => {
                      const nextCurr = e.target.value;
                      setPoCurrency(nextCurr);
                      setPoExchangeRate(suggestFxRate(nextCurr));
                    }}
                    className="w-full h-9 px-3 rounded-lg border border-[#E4E4E7] bg-white text-xs font-mono font-bold"
                  >
                    {Array.from(new Set([activeCurrencyCode, 'USD', 'EUR', 'GBP', 'CNY'])).map(
                      (code) => (
                        <option key={code} value={code}>
                          {code} {code === activeCurrencyCode ? '(Local Currency)' : '(Import FX)'}
                        </option>
                      )
                    )}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">
                    Exchange Rate (1 {poCurrency} = ? {activeCurrencyCode})
                  </label>
                  <input
                    type="number"
                    min="0.0001"
                    step="any"
                    disabled={poCurrency === activeCurrencyCode}
                    data-testid="po-fx-rate-input"
                    value={poCurrency === activeCurrencyCode ? '1' : poExchangeRate}
                    onChange={(e) => setPoExchangeRate(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-[#E4E4E7] bg-white disabled:bg-zinc-100 text-xs font-mono font-bold"
                  />
                </div>
              </div>

              {/* PO Line Items */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                    Order Items
                  </span>
                  <button
                    type="button"
                    onClick={() => setPoLines((prev) => [...prev, makePoLine()])}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Item</span>
                  </button>
                </div>

                {poLines.map((line) => {
                  const prod = products.find((p) => p.id === line.productId);
                  const packSize = prod ? prod.unitsPerBulk || prod.cartonRatio || 1 : 1;
                  const hasBulk = packSize > 1;
                  const lineTotal =
                    Math.max(0, Number(line.orderedQty) || 0) *
                    Math.max(0, Number(line.unitCostSupplier) || 0);
                  return (
                    <div
                      key={line.id}
                      className="p-3 rounded-xl border border-[#E4E4E7] bg-[#F7F7F5]/60 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
                    >
                      <div className="sm:col-span-5">
                        <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                          Product
                        </label>
                        <select
                          value={line.productId}
                          onChange={(e) => {
                            const nextProd = products.find((p) => p.id === e.target.value);
                            const nextPack = nextProd
                              ? nextProd.unitsPerBulk || nextProd.cartonRatio || 1
                              : 1;
                            const nextMode: 'base' | 'bulk' = nextPack > 1 ? 'bulk' : 'base';
                            const unitCost =
                              nextMode === 'bulk'
                                ? (nextProd?.costPrice || 0) * nextPack
                                : nextProd?.costPrice || 0;
                            setPoLines((prev) =>
                              prev.map((l) =>
                                l.id === line.id
                                  ? {
                                      ...l,
                                      productId: e.target.value,
                                      unitMode: nextMode,
                                      unitCostSupplier: String(unitCost),
                                    }
                                  : l
                              )
                            );
                          }}
                          className="w-full h-9 px-2.5 rounded-lg border border-[#E4E4E7] bg-white text-xs"
                        >
                          {products.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} ({p.sku})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                          Unit
                        </label>
                        <select
                          value={hasBulk ? line.unitMode : 'base'}
                          disabled={!hasBulk}
                          onChange={(e) => {
                            const nextMode = e.target.value as 'base' | 'bulk';
                            setPoLines((prev) =>
                              prev.map((l) =>
                                l.id === line.id ? { ...l, unitMode: nextMode } : l
                              )
                            );
                          }}
                          className="w-full h-9 px-2 rounded-lg border border-[#E4E4E7] bg-white text-xs disabled:bg-zinc-100"
                        >
                          <option value="base">
                            {prod?.baseUnitLabel || prod?.unit || 'Unit'}
                          </option>
                          {hasBulk && (
                            <option value="bulk">
                              {prod?.bulkUnitLabel || 'Carton'} ({packSize})
                            </option>
                          )}
                        </select>
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                          Qty
                        </label>
                        <input
                          type="number"
                          min="1"
                          value={line.orderedQty}
                          onChange={(e) =>
                            setPoLines((prev) =>
                              prev.map((l) =>
                                l.id === line.id ? { ...l, orderedQty: e.target.value } : l
                              )
                            )
                          }
                          className="w-full h-9 px-2.5 rounded-lg border border-[#E4E4E7] bg-white text-xs font-mono"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                          Cost ({poCurrency})
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={line.unitCostSupplier}
                          onChange={(e) =>
                            setPoLines((prev) =>
                              prev.map((l) =>
                                l.id === line.id ? { ...l, unitCostSupplier: e.target.value } : l
                              )
                            )
                          }
                          className="w-full h-9 px-2.5 rounded-lg border border-[#E4E4E7] bg-white text-xs font-mono"
                        />
                      </div>
                      <div className="sm:col-span-1 flex justify-end">
                        <button
                          type="button"
                          disabled={poLines.length <= 1}
                          onClick={() => setPoLines((prev) => prev.filter((l) => l.id !== line.id))}
                          className="h-9 w-9 rounded-lg border border-[#E4E4E7] bg-white hover:text-[#E11D48] text-zinc-400 flex items-center justify-center disabled:opacity-30 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="sm:col-span-12 text-right font-mono text-[11px] text-zinc-500">
                        Line Total:{' '}
                        <strong className="text-[#09090B]">
                          {formatMoney(lineTotal, poCurrency)}
                        </strong>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Delivery / Shipping Notes (Optional)
                </label>
                <input
                  type="text"
                  value={poNotes}
                  onChange={(e) => setPoNotes(e.target.value)}
                  placeholder="e.g. Deliver before 2pm, include packing list"
                  className="w-full h-10 px-3 rounded-lg border border-[#E4E4E7] text-sm"
                />
              </div>

              <div className="pt-4 border-t border-[#E4E4E7] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <div className="text-xs text-zinc-500">Order Total ({poCurrency})</div>
                  <div className="font-mono text-xl font-bold text-[#09090B]">
                    {formatMoney(poSubtotalSupplier, poCurrency)}
                  </div>
                  {poCurrency !== activeCurrencyCode && (
                    <div className="font-mono text-[11px] text-[#2563EB]">
                      Est. Local Equivalent: {formatAmount(poSubtotalLocal)}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleSavePurchaseOrder('draft')}
                    className="px-4 py-2.5 rounded-xl border border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] text-sm font-semibold text-[#09090B] cursor-pointer"
                  >
                    Save as Draft
                  </button>
                  <button
                    type="button"
                    data-testid="save-po-sent-btn"
                    onClick={() => handleSavePurchaseOrder('sent')}
                    className="px-5 py-2.5 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white text-sm font-semibold cursor-pointer"
                  >
                    Save &amp; Mark Sent
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
