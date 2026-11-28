import React, { useState } from 'react';
import { X, Truck, Plus, Trash2, CheckCircle2, Smartphone } from 'lucide-react';
import { Product, PurchaseOrderGRN, Supplier } from '../types/paysync';
import { normalizeManualGrnLines, shouldSuggestSerialTracking } from '../utils/mbiteUpgradesLogic';
import {
  convertGrnReceivedToBaseUnits,
  getEffectiveBaseUnitLabel,
  getEffectiveBulkConfig,
} from '../utils/wholesaleDistributionLogic';
import { usePaySync } from '../context/PaySyncContext';
import { getCurrencySymbol } from '../utils/formatMoney';

interface ManualGrnModalProps {
  isOpen: boolean;
  onClose: () => void;
  suppliers: Supplier[];
  products: Product[];
  onSubmitGrn: (grn: Omit<PurchaseOrderGRN, 'id' | 'grnNumber'>) => void;
}

interface GrnDraftLine {
  id: string;
  productId: string; // empty string = brand-new manual SKU
  sku: string;
  productName: string;
  category: string;
  quantityReceived: number;
  receiveUnitMode: 'base' | 'bulk';
  unitsPerBulk: number;
  baseUnitLabel: string;
  bulkUnitLabel: string;
  costPerUnit: number;
  sellingPrice: number;
  imeiSerialsText: string;
}

const createEmptyLine = (seed: number): GrnDraftLine => ({
  id: `line-${seed}`,
  productId: '',
  sku: '',
  productName: '',
  category: 'General Retail',
  quantityReceived: 1,
  receiveUnitMode: 'base',
  unitsPerBulk: 12,
  baseUnitLabel: 'Unit',
  bulkUnitLabel: 'Crate',
  costPerUnit: 0,
  sellingPrice: 0,
  imeiSerialsText: '',
});

export const ManualGrnModal: React.FC<ManualGrnModalProps> = ({
  isOpen,
  onClose,
  suppliers,
  products,
  onSubmitGrn,
}) => {
  const { formatAmount, activeCurrencyCode } = usePaySync();
  const currencySymbol = getCurrencySymbol(activeCurrencyCode);
  const [supplierName, setSupplierName] = useState(suppliers[0]?.name || '');
  const [invoiceNumber, setInvoiceNumber] = useState(
    `INV-GRN-${Math.floor(1000 + Math.random() * 9000)}`
  );
  const [dateReceivedStr, setDateReceivedStr] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [paymentStatus, setPaymentStatus] = useState<'paid' | 'partial' | 'unpaid'>('paid');
  const [amountPaid, setAmountPaid] = useState<string>('');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<GrnDraftLine[]>(() => {
    const p0 = products[0];
    if (!p0) return [createEmptyLine(1)];
    const bulkCfg = getEffectiveBulkConfig(p0);
    return [
      {
        id: 'line-1',
        productId: p0.id,
        sku: p0.sku,
        productName: p0.name,
        category: p0.category,
        quantityReceived: 10,
        receiveUnitMode: 'base',
        unitsPerBulk: bulkCfg?.unitsPerBulk || p0.unitsPerBulk || 12,
        baseUnitLabel: getEffectiveBaseUnitLabel(p0),
        bulkUnitLabel: bulkCfg?.bulkUnitLabel || p0.bulkUnitLabel || 'Crate',
        costPerUnit: p0.costPrice,
        sellingPrice: p0.price,
        imeiSerialsText: '',
      },
    ];
  });
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const getLineBaseQty = (line: GrnDraftLine): number =>
    convertGrnReceivedToBaseUnits(
      line.quantityReceived,
      line.receiveUnitMode,
      line.unitsPerBulk
    );

  const totalCost = lines.reduce(
    (sum, line) => sum + getLineBaseQty(line) * Math.max(0, line.costPerUnit),
    0
  );

  const updateLine = (lineId: string, patch: Partial<GrnDraftLine>) => {
    setLines((prev) =>
      prev.map((l) => (l.id === lineId ? { ...l, ...patch } : l))
    );
  };

  const handleSelectExistingProduct = (lineId: string, selectedValue: string) => {
    const matched = products.find(
      (p) =>
        p.id === selectedValue ||
        p.sku.toLowerCase() === selectedValue.trim().toLowerCase()
    );
    if (matched) {
      const bulkCfg = getEffectiveBulkConfig(matched);
      updateLine(lineId, {
        productId: matched.id,
        sku: matched.sku,
        productName: matched.name,
        category: matched.category,
        costPerUnit: matched.costPrice,
        sellingPrice: matched.price,
        baseUnitLabel: getEffectiveBaseUnitLabel(matched),
        bulkUnitLabel: bulkCfg?.bulkUnitLabel || matched.bulkUnitLabel || 'Crate',
        unitsPerBulk: bulkCfg?.unitsPerBulk || matched.unitsPerBulk || 12,
        receiveUnitMode: 'base',
      });
    } else {
      updateLine(lineId, {
        productId: '',
        sku: selectedValue.toUpperCase(),
      });
    }
  };

  const handleAddLine = () => {
    setLines((prev) => [...prev, createEmptyLine(Date.now())]);
  };

  const handleRemoveLine = (lineId: string) => {
    if (lines.length <= 1) return;
    setLines((prev) => prev.filter((l) => l.id !== lineId));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanSupplier = supplierName.trim();
    if (!cleanSupplier) {
      setErrorMsg('Enter or select a Distributor / Supplier name.');
      return;
    }

    const normalized = normalizeManualGrnLines(
      lines.map((l) => ({
        productId: l.productId || undefined,
        sku: l.sku,
        productName: l.productName,
        category: l.category,
        quantityReceived: getLineBaseQty(l),
        costPerUnit: l.costPerUnit,
        sellingPrice: l.sellingPrice,
        imeiSerialsText: l.imeiSerialsText,
      }))
    );

    if (normalized.length === 0) {
      setErrorMsg('Add at least one valid SKU line with SKU Code, Product Name, and Quantity > 0.');
      return;
    }

    const existingSup = suppliers.find(
      (s) => s.name.trim().toLowerCase() === cleanSupplier.toLowerCase()
    );
    const computedTotal = normalized.reduce((s, item) => s + item.totalCost, 0);
    const paidNumber =
      paymentStatus === 'unpaid'
        ? 0
        : amountPaid.trim() === ''
        ? computedTotal
        : Math.max(0, Number(amountPaid) || 0);

    onSubmitGrn({
      supplierId: existingSup?.id || `sup-manual-${Date.now()}`,
      supplierName: cleanSupplier,
      invoiceNumber: invoiceNumber.trim() || undefined,
      items: normalized.map((item) => ({
        productId: item.productId,
        sku: item.sku,
        productName: item.productName,
        category: item.category,
        sellingPrice: item.sellingPrice,
        isNewSku: item.isNewSku,
        quantityReceived: item.quantityReceived,
        costPerUnit: item.costPerUnit,
        totalCost: item.totalCost,
        imeiSerials: item.imeiSerials,
      })),
      totalCost: computedTotal,
      amountPaid: paidNumber,
      paymentStatus,
      dateReceived: dateReceivedStr ? new Date(`${dateReceivedStr}T12:00:00`).getTime() : Date.now(),
      receivedBy: 'Blessing Okon (Store Manager)',
      notes: notes.trim() || undefined,
    });

    setErrorMsg(null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#09090B]/60 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Goods Received Note GRN Restock"
      data-testid="manual-grn-modal"
    >
      <div className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full max-h-[92vh] overflow-hidden border border-[#E4E4E7] flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 bg-white border-b border-[#E4E4E7] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#09090B] text-white flex items-center justify-center">
              <Truck className="w-4 h-4 text-[#10B981]" />
            </div>
            <div>
              <h3 className="font-bold text-sm tracking-tight text-[#09090B]">
                Goods Received Note (GRN Restock)
              </h3>
              <p className="font-mono text-[10px] uppercase text-zinc-500">
                MANUAL SUPPLIER · EXISTING OR BRAND-NEW SKUS · MULTI-LINE RESTOCK
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close GRN modal"
            onClick={onClose}
            className="w-8 h-8 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] hover:bg-zinc-200/70 text-[#09090B] flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto flex-1 space-y-5 text-xs bg-[#F7F7F5]/50">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-[#E11D48]/[0.06] border border-[#E11D48]/30 text-[#E11D48] font-medium">
              {errorMsg}
            </div>
          )}

          {/* Top Metadata: Free-text Supplier Combobox + Invoice + Date Received */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 bg-white p-4 rounded-xl border border-[#E4E4E7]">
            <div>
              <label
                htmlFor="grn-supplier-input"
                className="block font-semibold text-[#09090B] mb-1.5"
              >
                Distributor / Supplier *
              </label>
              <input
                id="grn-supplier-input"
                list="grn-suppliers-datalist"
                type="text"
                required
                value={supplierName}
                onChange={(e) => setSupplierName(e.target.value)}
                placeholder="Select or type any new distributor..."
                className="w-full px-3 py-2 bg-[#F7F7F5] border border-[#E4E4E7] rounded-xl text-xs text-[#09090B] focus:bg-white focus:border-[#2563EB] focus:outline-none"
              />
              <datalist id="grn-suppliers-datalist">
                {suppliers.map((s) => (
                  <option key={s.id} value={s.name} />
                ))}
              </datalist>
              <p className="text-[10px] text-zinc-500 mt-1">
                New names auto-save for future autocomplete.
              </p>
            </div>

            <div>
              <label
                htmlFor="grn-invoice-input"
                className="block font-semibold text-[#09090B] mb-1.5"
              >
                Invoice / Waybill Reference (Optional)
              </label>
              <input
                id="grn-invoice-input"
                type="text"
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                placeholder="e.g. WB-2026-4410"
                className="w-full px-3 py-2 bg-[#F7F7F5] border border-[#E4E4E7] rounded-xl text-xs font-mono uppercase text-[#09090B] focus:bg-white focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="grn-date-input"
                className="block font-semibold text-[#09090B] mb-1.5"
              >
                Date Received *
              </label>
              <input
                id="grn-date-input"
                type="date"
                required
                value={dateReceivedStr}
                onChange={(e) => setDateReceivedStr(e.target.value)}
                className="w-full px-3 py-2 bg-[#F7F7F5] border border-[#E4E4E7] rounded-xl text-xs font-mono text-[#09090B] focus:bg-white focus:border-[#2563EB] focus:outline-none"
              />
            </div>
          </div>

          {/* Multi-Line Items Received */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                  DELIVERY LINE ITEMS ({lines.length})
                </span>
                <p className="text-[11px] text-zinc-500">
                  Pick an existing catalog SKU or type a brand-new SKU Code + Product Name directly.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddLine}
                className="px-3 py-1.5 rounded-xl bg-white hover:bg-[#F7F7F5] border border-[#E4E4E7] text-[#09090B] font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-[#2563EB]" />
                <span>Add Line Item</span>
              </button>
            </div>

            <datalist id="grn-existing-skus">
              {products.map((p) => (
                <option key={p.id} value={p.sku}>
                  {p.name} (Stock: {p.stock})
                </option>
              ))}
            </datalist>

            <div className="space-y-3">
              {lines.map((line, index) => {
                const isGadget =
                  shouldSuggestSerialTracking(line.category) ||
                  line.imeiSerialsText.trim().length > 0;
                return (
                  <div
                    key={line.id}
                    className="p-4 rounded-xl bg-white border border-[#E4E4E7] space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E4E4E7]">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-[#F7F7F5] border border-[#E4E4E7] text-[#09090B]">
                          LINE #{index + 1}
                        </span>
                        <span
                          className={`font-mono text-[10px] font-bold px-2 py-0.5 rounded border ${
                            line.productId
                              ? 'bg-[#10B981]/[0.08] text-[#10B981] border-[#10B981]/25'
                              : 'bg-[#2563EB]/[0.08] text-[#2563EB] border-[#2563EB]/25'
                          }`}
                        >
                          {line.productId ? 'EXISTING SKU RESTOCK' : 'NEW SKU AUTO-CREATE'}
                        </span>
                      </div>
                      {lines.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveLine(line.id)}
                          aria-label={`Remove GRN line ${index + 1}`}
                          className="p-1 rounded-lg text-zinc-400 hover:text-[#E11D48] hover:bg-[#E11D48]/[0.08] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                      <div className="sm:col-span-4">
                        <label className="block font-semibold text-zinc-700 mb-1">
                          SKU Code (Lookup or New) *
                        </label>
                        <input
                          list="grn-existing-skus"
                          type="text"
                          required
                          value={line.sku}
                          onChange={(e) => handleSelectExistingProduct(line.id, e.target.value)}
                          placeholder="Type SKU or pick existing..."
                          className="w-full px-2.5 py-2 bg-[#F7F7F5] border border-[#E4E4E7] rounded-lg font-mono text-xs uppercase text-[#09090B] focus:bg-white focus:border-[#2563EB] focus:outline-none"
                        />
                      </div>

                      <div className="sm:col-span-5">
                        <label className="block font-semibold text-zinc-700 mb-1">
                          Product Name *
                        </label>
                        <input
                          type="text"
                          required
                          value={line.productName}
                          onChange={(e) =>
                            updateLine(line.id, { productName: e.target.value })
                          }
                          placeholder="e.g. Samsung Galaxy A55 5G 256GB"
                          className="w-full px-2.5 py-2 bg-[#F7F7F5] border border-[#E4E4E7] rounded-lg text-xs text-[#09090B] focus:bg-white focus:border-[#2563EB] focus:outline-none"
                        />
                      </div>

                      <div className="sm:col-span-3">
                        <label className="block font-semibold text-zinc-700 mb-1">
                          Category
                        </label>
                        <select
                          value={line.category}
                          onChange={(e) =>
                            updateLine(line.id, { category: e.target.value })
                          }
                          className="w-full px-2.5 py-2 bg-[#F7F7F5] border border-[#E4E4E7] rounded-lg text-xs text-[#09090B]"
                        >
                          <option value="General Retail">General Retail</option>
                          <option value="Phones">Phones</option>
                          <option value="Gadgets">Gadgets</option>
                          <option value="Electronics">Electronics</option>
                          <option value="Accessories">Accessories</option>
                          <option value="Pharmacy">Pharmacy</option>
                          <option value="Food & Grains">Food &amp; Grains</option>
                          <option value="Dairy & Beverages">Dairy &amp; Beverages</option>
                          <option value="Toiletries & Household">Toiletries &amp; Household</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                      <div>
                        <label className="block font-semibold text-zinc-700 mb-1">
                          Receive In
                        </label>
                        <div className="flex p-0.5 rounded-lg bg-[#F7F7F5] border border-[#E4E4E7]">
                          <button
                            type="button"
                            onClick={() => updateLine(line.id, { receiveUnitMode: 'base' })}
                            className={`flex-1 py-1.5 rounded-md text-[11px] font-semibold transition cursor-pointer ${
                              line.receiveUnitMode === 'base'
                                ? 'bg-[#09090B] text-white'
                                : 'text-zinc-600 hover:text-[#09090B]'
                            }`}
                          >
                            {line.baseUnitLabel}s
                          </button>
                          <button
                            type="button"
                            onClick={() => updateLine(line.id, { receiveUnitMode: 'bulk' })}
                            className={`flex-1 py-1.5 rounded-md text-[11px] font-semibold transition cursor-pointer ${
                              line.receiveUnitMode === 'bulk'
                                ? 'bg-[#2563EB] text-white'
                                : 'text-zinc-600 hover:text-[#09090B]'
                            }`}
                          >
                            {line.bulkUnitLabel} ({line.unitsPerBulk})
                          </button>
                        </div>
                      </div>

                      <div>
                        <label className="block font-semibold text-zinc-700 mb-1">
                          {line.receiveUnitMode === 'bulk'
                            ? `${line.bulkUnitLabel}s Received *`
                            : `${line.baseUnitLabel}s Received *`}
                        </label>
                        <input
                          type="number"
                          min="1"
                          required
                          value={line.quantityReceived}
                          onChange={(e) =>
                            updateLine(line.id, {
                              quantityReceived: Math.max(1, parseInt(e.target.value, 10) || 1),
                            })
                          }
                          className="w-full px-2.5 py-2 bg-[#F7F7F5] border border-[#E4E4E7] rounded-lg font-mono text-xs tabular-nums text-[#09090B]"
                        />
                        {line.receiveUnitMode === 'bulk' && (
                          <span className="text-[10px] font-mono font-bold text-[#2563EB] block mt-0.5">
                            = {getLineBaseQty(line)} {line.baseUnitLabel}s added to stock
                          </span>
                        )}
                      </div>

                      <div>
                        <label className="block font-semibold text-zinc-700 mb-1">
                          Unit Cost Price ({currencySymbol} / {line.baseUnitLabel}) *
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          required
                          value={line.costPerUnit}
                          onChange={(e) =>
                            updateLine(line.id, {
                              costPerUnit: Math.max(0, parseFloat(e.target.value) || 0),
                            })
                          }
                          className="w-full px-2.5 py-2 bg-[#F7F7F5] border border-[#E4E4E7] rounded-lg font-mono text-xs tabular-nums text-[#09090B]"
                        />
                      </div>

                      <div>
                        <label className="block font-semibold text-zinc-700 mb-1">
                          POS Selling Price ({currencySymbol})
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={line.sellingPrice}
                          onChange={(e) =>
                            updateLine(line.id, {
                              sellingPrice: Math.max(0, parseFloat(e.target.value) || 0),
                            })
                          }
                          placeholder="Auto +25% if 0"
                          className="w-full px-2.5 py-2 bg-[#F7F7F5] border border-[#E4E4E7] rounded-lg font-mono text-xs tabular-nums text-[#09090B]"
                        />
                      </div>
                    </div>

                    {/* Optional IMEI / Serial Numbers input (highlighted for gadgets) */}
                    <div>
                      <label className="flex items-center gap-1.5 font-semibold text-zinc-700 mb-1">
                        <Smartphone className="w-3.5 h-3.5 text-[#2563EB]" />
                        <span>
                          IMEI / Serial Numbers (Optional{isGadget ? ' — Recommended for Gadgets' : ''})
                        </span>
                      </label>
                      <input
                        type="text"
                        value={line.imeiSerialsText}
                        onChange={(e) =>
                          updateLine(line.id, { imeiSerialsText: e.target.value })
                        }
                        placeholder="Comma-separated e.g. 354829104829101|SN-001, 354829104829102|SN-002"
                        className="w-full px-2.5 py-2 bg-[#F7F7F5] border border-[#E4E4E7] rounded-lg font-mono text-[11px] text-[#09090B] focus:bg-white focus:border-[#2563EB] focus:outline-none"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Payment Summary */}
          <div className="p-4 rounded-xl bg-white border border-[#E4E4E7] space-y-3">
            <div className="flex items-center justify-between pb-2.5 border-b border-[#E4E4E7]">
              <span className="font-mono text-[11px] uppercase text-zinc-500">
                TOTAL GRN INVOICE COST
              </span>
              <span className="font-mono text-base font-extrabold text-[#09090B] tabular-nums">
                {formatAmount(totalCost)}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold text-zinc-700 mb-1">Payment Status</label>
                <select
                  value={paymentStatus}
                  onChange={(e) => setPaymentStatus(e.target.value as any)}
                  className="w-full px-3 py-2 bg-[#F7F7F5] border border-[#E4E4E7] rounded-xl text-xs font-medium text-[#09090B]"
                >
                  <option value="paid">Fully Paid</option>
                  <option value="partial">Partial Payment</option>
                  <option value="unpaid">Credit (Pay Later)</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-zinc-700 mb-1">
                  Amount Paid ({currencySymbol})
                </label>
                <input
                  type="number"
                  min="0"
                  value={amountPaid}
                  onChange={(e) => setAmountPaid(e.target.value)}
                  placeholder={String(totalCost)}
                  className="w-full px-3 py-2 bg-[#F7F7F5] border border-[#E4E4E7] rounded-xl font-mono text-xs tabular-nums text-[#09090B]"
                />
              </div>
              <div>
                <label className="block font-semibold text-zinc-700 mb-1">Delivery Notes</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional waybill note"
                  className="w-full px-3 py-2 bg-[#F7F7F5] border border-[#E4E4E7] rounded-xl text-xs text-[#09090B]"
                />
              </div>
            </div>
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] text-zinc-700 font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              data-testid="submit-manual-grn-btn"
              className="px-5 py-2.5 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer tactile-btn-shadow"
            >
              <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
              <span>Log GRN Restock &amp; Sync Catalog</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
