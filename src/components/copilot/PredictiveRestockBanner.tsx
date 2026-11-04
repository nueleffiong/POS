import React, { useState } from 'react';
import { usePaySync } from '../../context/PaySyncContext';
import {
  getPredictiveRestockAlerts,
  generateWhatsAppPurchaseOrder,
  PredictiveRestockAlert,
} from '../../utils/aiCopilotLogic';
import {
  AlertTriangle,
  Send,
  Copy,
  Check,
  Package,
  Calendar,
  Sparkles,
  X,
  Truck,
  ArrowRight,
} from 'lucide-react';
import { formatNaira } from '../../utils/reconciliation';

export const PredictiveRestockBanner: React.FC<{ limit?: number }> = ({ limit = 3 }) => {
  const { products, orders, currentTenant, currentUser, restockViaGRN } = usePaySync();
  const alerts = getPredictiveRestockAlerts(products, orders);

  const [selectedAlert, setSelectedAlert] = useState<PredictiveRestockAlert | null>(null);
  const [copied, setCopied] = useState(false);
  const [restockedSuccess, setRestockedSuccess] = useState(false);

  if (alerts.length === 0) return null;

  const displayAlerts = alerts.slice(0, limit);

  const handleCopyPo = (poText: string) => {
    navigator.clipboard?.writeText(poText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleRestockNow = (alert: PredictiveRestockAlert) => {
    restockViaGRN({
      supplierId: 'sup-direct',
      supplierName: alert.supplierName,
      totalCost: alert.estimatedCost,
      amountPaid: alert.estimatedCost,
      paymentStatus: 'paid',
      items: [
        {
          productId: alert.productId,
          productName: alert.productName,
          quantityReceived: alert.recommendedRestockQty,
          costPerUnit: Math.round(alert.estimatedCost / alert.recommendedRestockQty),
        },
      ],
    });
    setRestockedSuccess(true);
    setTimeout(() => {
      setRestockedSuccess(false);
      setSelectedAlert(null);
    }, 1500);
  };

  return (
    <>
      <div className="bg-gradient-to-r from-amber-500/10 via-orange-500/5 to-rose-500/10 border border-amber-300 rounded-2xl p-4 sm:p-5 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-500 text-white flex items-center justify-center shadow-xs">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-sm text-slate-900">
                  AGENT 2: Predictive Restock & Supplier Copilot
                </h3>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                  {alerts.length} Predicted Stockouts
                </span>
              </div>
              <p className="text-xs text-slate-600">
                AI analyzes sales velocity & peak weekend customer demand to forecast inventory depletion.
              </p>
            </div>
          </div>
        </div>

        {/* Alert Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
          {displayAlerts.map((alert) => (
            <div
              key={alert.productId}
              className={`p-3.5 rounded-xl border bg-white flex flex-col justify-between transition-all hover:shadow-xs ${
                alert.urgency === 'critical'
                  ? 'border-rose-300 ring-1 ring-rose-200'
                  : 'border-amber-200'
              }`}
            >
              <div className="space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-[10px] font-mono text-slate-400 uppercase font-semibold">
                    {alert.sku}
                  </span>
                  <span
                    className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider ${
                      alert.urgency === 'critical'
                        ? 'bg-rose-100 text-rose-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {alert.daysRemaining <= 1
                      ? 'Out by Tomorrow'
                      : `Out by ${alert.projectedDepletionDay}`}
                  </span>
                </div>

                <h4 className="font-bold text-xs text-slate-900 line-clamp-1">
                  {alert.productName}
                </h4>

                <div className="flex items-center justify-between text-xs pt-1">
                  <span className="text-slate-500">
                    Remaining:{' '}
                    <strong className="text-rose-600 font-mono tabular-nums font-bold">
                      {alert.currentStock} {alert.unit}
                    </strong>
                  </span>
                  <span className="text-[11px] text-slate-400">
                    Burn: ~{alert.dailyBurnRate}/day
                  </span>
                </div>
              </div>

              <div className="pt-3 mt-2 border-t border-slate-100 flex items-center justify-between">
                <span className="text-[10px] text-slate-500 truncate max-w-[120px]">
                  {alert.supplierName}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedAlert(alert)}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-[11px] rounded-lg border border-blue-200 transition cursor-pointer flex items-center gap-1"
                >
                  <span>Draft WhatsApp PO</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* DRAFT WHATSAPP PURCHASE ORDER MODAL */}
      {selectedAlert && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden animate-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="p-4 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Truck className="w-4 h-4 text-emerald-400" />
                <div>
                  <h3 className="text-xs font-bold tracking-tight">
                    Wholesale Purchase Order Generator
                  </h3>
                  <p className="text-[10px] text-slate-400">
                    Auto-generated from sales velocity data
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedAlert(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Content */}
            <div className="p-5 space-y-4 text-xs">
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 grid grid-cols-2 gap-2 text-[11px]">
                <div>
                  <span className="text-slate-400 block text-[10px]">Product to Restock:</span>
                  <span className="font-bold text-slate-800">{selectedAlert.productName}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">Target Supplier:</span>
                  <span className="font-bold text-slate-800">{selectedAlert.supplierName}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">Recommended Quantity:</span>
                  <span className="font-bold text-blue-700 font-mono">
                    {selectedAlert.recommendedRestockQty} {selectedAlert.unit}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">Estimated Order Cost:</span>
                  <span className="font-bold text-emerald-700 font-mono tabular-nums">
                    {formatNaira(selectedAlert.estimatedCost)}
                  </span>
                </div>
              </div>

              {/* Formatted WhatsApp Order Preview */}
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Ready-to-Send WhatsApp Order Note
                </label>
                <div className="p-3 bg-emerald-950 text-emerald-200 font-mono text-[11px] rounded-xl whitespace-pre-wrap leading-relaxed border border-emerald-800 max-h-48 overflow-y-auto">
                  {generateWhatsAppPurchaseOrder(
                    selectedAlert,
                    currentTenant.businessName,
                    currentUser?.name || 'Store Supervisor'
                  )}
                </div>
              </div>

              {/* Actions */}
              <div className="grid grid-cols-2 gap-2 pt-2">
                <button
                  type="button"
                  onClick={() =>
                    handleCopyPo(
                      generateWhatsAppPurchaseOrder(
                        selectedAlert,
                        currentTenant.businessName,
                        currentUser?.name || 'Store Supervisor'
                      )
                    )
                  }
                  className="py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs border border-slate-300 transition flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                  <span>{copied ? 'Copied to Clipboard!' : 'Copy WhatsApp Order'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleRestockNow(selectedAlert)}
                  className="py-2.5 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-md transition flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Package className="w-4 h-4" />
                  <span>
                    {restockedSuccess ? 'Restocked Successfully!' : 'Log Supplier Delivery'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
