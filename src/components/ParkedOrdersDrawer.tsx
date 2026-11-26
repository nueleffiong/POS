import React, { useState, useEffect } from 'react';
import { usePaySync } from '../context/PaySyncContext';
import { formatCurrency, generateDefaultQueueTag } from '../utils/currency';
import {
  Clock,
  PauseCircle,
  Play,
  Trash2,
  X,
  ShoppingBag,
  Tag,
  Lock,
  CheckCircle2,
  AlertCircle,
  User,
  Sparkles,
} from 'lucide-react';

interface ParkOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  redeemLoyaltyPoints?: boolean;
  giftCardCode?: string;
}

export const ParkOrderModal: React.FC<ParkOrderModalProps> = ({
  isOpen,
  onClose,
  redeemLoyaltyPoints,
  giftCardCode,
}) => {
  const {
    cart,
    cartTotal,
    activeCurrency,
    selectedPosCustomer,
    activeOrderType,
    parkCurrentCart,
  } = usePaySync();

  const [queueTag, setQueueTag] = useState<string>('');
  const [notes, setNotes] = useState<string>('');

  useEffect(() => {
    if (isOpen) {
      const defaultTag = selectedPosCustomer
        ? `${selectedPosCustomer.fullName} (${selectedPosCustomer.phoneNumber})`
        : generateDefaultQueueTag(Date.now());
      setQueueTag(defaultTag);
      setNotes('');
    }
  }, [isOpen, selectedPosCustomer]);

  if (!isOpen) return null;

  const totalUnits = cart.reduce((sum, item) => sum + item.quantity, 0);

  const presetTags = [
    'Customer #3 - Red Jacket',
    'Table 4 - Dine-In',
    'Aisle 2 - Grabbing Extra Item',
    'VIP Customer - Fetching Wallet',
  ];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parked = parkCurrentCart({
      queueTag: queueTag.trim() || generateDefaultQueueTag(Date.now()),
      notes: notes.trim() || undefined,
      redeemLoyaltyPoints,
      giftCardCode,
    });
    if (parked) {
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="park-order-modal-title"
    >
      <div className="bg-white rounded-xl border border-[#E2E8F0] max-w-md w-full p-5 shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#E2E8F0]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-[#2563EB]/10 border border-[#2563EB]/25 text-[#2563EB] flex items-center justify-center shrink-0">
              <PauseCircle className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded bg-[#2563EB]/10 text-[#2563EB] border border-[#2563EB]/25">
                POS MULTI-CUSTOMER QUEUE
              </span>
              <h3 id="park-order-modal-title" className="text-sm font-bold text-slate-900 mt-0.5">
                Park Order / Hold Cart in Queue
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Park Order Modal"
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Active Cart Summary */}
        <div className="p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-between text-xs">
          <div>
            <div className="font-bold text-slate-800">
              Active Basket ({totalUnits} {totalUnits === 1 ? 'item' : 'items'})
            </div>
            <div className="text-[11px] text-slate-500 capitalize">
              Mode: {activeOrderType.replace('_', '-')} • Clears screen for next customer
            </div>
          </div>
          <div className="text-right">
            <div className="text-[10px] font-mono uppercase text-slate-400">Cart Total</div>
            <div className="text-sm font-black font-mono text-slate-900 tabular-nums">
              {formatCurrency(cartTotal, activeCurrency)}
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
          <div>
            <label
              htmlFor="queue-identifier-input"
              className="block font-bold text-slate-700 mb-1"
            >
              Queue Identifier (Customer Name, Phone, or Table/Tag #) *
            </label>
            <div className="relative">
              <Tag className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="queue-identifier-input"
                type="text"
                required
                autoFocus
                value={queueTag}
                onChange={(e) => setQueueTag(e.target.value)}
                placeholder="e.g. Customer #3 - Red Jacket or Table 4"
                className="w-full pl-8 pr-3 py-2 rounded-lg border border-[#E4E4E7] bg-white font-semibold text-[#09090B] focus:ring-2 focus:ring-[#2563EB] focus:outline-none"
              />
            </div>

            {/* Quick Tag Presets */}
            <div className="mt-2">
              <span className="text-[10px] font-semibold text-zinc-400 block mb-1">
                Quick Cashier Tags:
              </span>
              <div className="flex flex-wrap gap-1.5">
                {presetTags.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setQueueTag(preset)}
                    className="px-2 py-1 rounded bg-[#F7F7F5] hover:bg-[#2563EB]/10 hover:text-[#2563EB] hover:border-[#2563EB]/30 border border-[#E4E4E7] text-[10px] font-semibold text-zinc-700 transition cursor-pointer"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="park-order-notes" className="block font-bold text-zinc-700 mb-1">
              Hold Note / Reason (Optional)
            </label>
            <input
              id="park-order-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Stepped out to get cash or checking size in aisle 3"
              className="w-full px-3 py-2 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] text-[#09090B] focus:ring-1 focus:ring-[#2563EB] focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E4E4E7]">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-full border border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] text-zinc-700 font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-full bg-[#09090B] hover:bg-zinc-800 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer tactile-btn-shadow transition"
            >
              <PauseCircle className="w-4 h-4" />
              <span>Confirm &amp; Park Order</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export const ParkedOrdersDrawer: React.FC = () => {
  const {
    parkedOrders,
    isQueueDrawerOpen,
    setIsQueueDrawerOpen,
    recallParkedOrder,
    discardParkedOrder,
    activeCurrency,
    activeBranch,
    currentRoute,
    navigateTo,
  } = usePaySync();

  const [discardingOrderId, setDiscardingOrderId] = useState<string | null>(null);
  const [managerPin, setManagerPin] = useState<string>('');
  const [pinError, setPinError] = useState<string | null>(null);

  if (!isQueueDrawerOpen) return null;

  const handleCloseDrawer = () => {
    setIsQueueDrawerOpen(false);
    setDiscardingOrderId(null);
    setManagerPin('');
    setPinError(null);
    if (currentRoute === '/app/pos/queue') {
      navigateTo('/app/pos', 'cashier');
    }
  };

  const formatParkedTime = (timestamp: number) => {
    const diffMins = Math.max(0, Math.floor((Date.now() - timestamp) / 60000));
    const timeStr = new Date(timestamp).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
    if (diffMins === 0) return `Just now (${timeStr})`;
    if (diffMins === 1) return `1 min ago (${timeStr})`;
    return `${diffMins} mins ago (${timeStr})`;
  };

  const handleConfirmDiscard = (e: React.FormEvent, orderId: string) => {
    e.preventDefault();
    const res = discardParkedOrder(orderId, managerPin);
    if (!res.success) {
      setPinError(res.error || 'Invalid Manager PIN');
      return;
    }
    setDiscardingOrderId(null);
    setManagerPin('');
    setPinError(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="parked-orders-drawer-title"
    >
      <div className="bg-white w-full max-w-md h-full border-l border-[#E2E8F0] shadow-2xl flex flex-col justify-between overflow-hidden animate-in slide-in-from-right duration-200">
        {/* Drawer Top Header */}
        <div className="p-4 bg-[#09090B] text-white border-b border-zinc-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#2563EB]/20 border border-[#2563EB]/40 text-blue-300 flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2
                  id="parked-orders-drawer-title"
                  className="text-sm font-bold text-white truncate"
                >
                  Parked Orders Queue
                </h2>
                <span className="px-2 py-0.5 rounded bg-[#2563EB] text-white font-mono text-[10px] font-bold shrink-0">
                  Active Queue ({parkedOrders.length})
                </span>
              </div>
              <p className="text-[11px] text-slate-400 truncate">
                {activeBranch.name} • 1-Click Recall to POS Register
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCloseDrawer}
            aria-label="Close Parked Orders Drawer"
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Queue List Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F8FAFC]">
          {parkedOrders.length === 0 ? (
            <div className="bg-white rounded-xl border border-[#E2E8F0] p-8 text-center space-y-2.5 my-6">
              <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                <ShoppingBag className="w-6 h-6" />
              </div>
              <h3 className="text-xs font-bold text-slate-800">No Parked Orders in Queue</h3>
              <p className="text-[11px] text-slate-500 max-w-xs mx-auto leading-relaxed">
                When a customer steps away or needs a price check, click{' '}
                <strong>"Park Order (Hold)"</strong> in the POS cart summary to hold their basket
                here while serving the next person in line.
              </p>
            </div>
          ) : (
            parkedOrders.map((order) => {
              const isDiscardingThis = discardingOrderId === order.id;

              return (
                <div
                  key={order.id}
                  className="bg-white rounded-xl border border-[#E2E8F0] p-4 shadow-2xs space-y-3 hover:border-slate-300 transition"
                >
                  {/* Top Row: Queue Tag & Formatted Total */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#2563EB]/10 border border-[#2563EB]/25 text-[#2563EB] text-[10px] font-mono font-bold uppercase">
                          <Tag className="w-3 h-3 text-[#2563EB]" />
                          <span>HELD TAB</span>
                        </span>
                        <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold">
                          {order.orderType.replace('_', '-')}
                        </span>
                      </div>
                      <h4 className="text-sm font-extrabold text-slate-900 mt-1 break-words">
                        {order.queueTag}
                      </h4>
                      <div className="flex items-center gap-2 text-[11px] text-slate-500 mt-0.5">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3 text-slate-400" />
                          <span>{formatParkedTime(order.parkedAt)}</span>
                        </span>
                        <span>•</span>
                        <span className="font-semibold text-slate-700">
                          {order.itemCount} {order.itemCount === 1 ? 'item' : 'items'}
                        </span>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="text-[10px] font-mono uppercase text-slate-400 block">
                        Total Amount
                      </span>
                      <span className="text-base font-black font-mono text-slate-900 tabular-nums">
                        {formatCurrency(order.totalAmount, activeCurrency)}
                      </span>
                    </div>
                  </div>

                  {/* Line Items Preview */}
                  <div className="p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] space-y-1 text-[11px]">
                    {order.items.slice(0, 3).map((item, idx) => (
                      <div
                        key={`${item.product.id}-${idx}`}
                        className="flex items-center justify-between gap-2 text-slate-700"
                      >
                        <span className="truncate font-medium">
                          {item.quantity}x {item.product.name}
                        </span>
                        <span className="font-mono font-semibold text-slate-900 shrink-0 tabular-nums">
                          {formatCurrency(item.product.price * item.quantity, activeCurrency)}
                        </span>
                      </div>
                    ))}
                    {order.items.length > 3 && (
                      <div className="text-[10px] font-mono text-slate-400 pt-0.5">
                        + {order.items.length - 3} more SKU(s) in basket...
                      </div>
                    )}
                    {order.notes && (
                      <div className="pt-1 mt-1 border-t border-[#E4E4E7] text-[10px] text-[#2563EB] italic">
                        Note: "{order.notes}"
                      </div>
                    )}
                  </div>

                  {/* Manager PIN Confirmation Box (when Discard Order is clicked) */}
                  {isDiscardingThis ? (
                    <form
                      onSubmit={(e) => handleConfirmDiscard(e, order.id)}
                      className="p-3 rounded-lg bg-rose-50 border border-rose-200 space-y-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-rose-900 flex items-center gap-1.5">
                          <Lock className="w-3.5 h-3.5 text-rose-600" />
                          <span>Manager PIN Required to Discard Held Order</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setDiscardingOrderId(null);
                            setPinError(null);
                          }}
                          className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>

                      {pinError && (
                        <div className="text-[11px] font-semibold text-rose-700 flex items-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>{pinError}</span>
                        </div>
                      )}

                      <div className="flex items-center gap-2">
                        <input
                          type="password"
                          maxLength={4}
                          required
                          autoFocus
                          value={managerPin}
                          onChange={(e) => {
                            setManagerPin(e.target.value);
                            setPinError(null);
                          }}
                          placeholder="Enter 4-Digit PIN (4829)"
                          aria-label="Manager Confirmation PIN"
                          className="flex-1 px-2.5 py-1.5 rounded border border-rose-300 bg-white font-mono text-xs font-bold text-slate-900 tracking-widest focus:outline-none focus:ring-2 focus:ring-rose-500"
                        />
                        <button
                          type="submit"
                          className="px-3 py-1.5 rounded bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs cursor-pointer shrink-0"
                        >
                          Confirm Discard
                        </button>
                      </div>
                    </form>
                  ) : (
                    /* Action Buttons: Recall Order & Discard Order */
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => recallParkedOrder(order.id)}
                        className="py-2 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer shadow-2xs"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Recall Order</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setDiscardingOrderId(order.id);
                          setManagerPin('');
                          setPinError(null);
                        }}
                        className="py-2 px-3 rounded-lg border border-rose-200 bg-rose-50/70 hover:bg-rose-100 text-rose-700 font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Discard Order</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Drawer Footer */}
        <div className="p-3.5 bg-white border-t border-[#E2E8F0] flex items-center justify-between text-[11px] text-slate-500 shrink-0">
          <span className="font-mono">
            Queue Synced: <strong>IndexedDB + Local State</strong>
          </span>
          <button
            type="button"
            onClick={handleCloseDrawer}
            className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs cursor-pointer"
          >
            Back to Register
          </button>
        </div>
      </div>
    </div>
  );
};
