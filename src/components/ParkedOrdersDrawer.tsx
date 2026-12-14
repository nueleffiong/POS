import React, { useState, useEffect } from 'react';
import { usePaySync } from '../context/PaySyncContext';
import {
  generateDefaultQueueTag,
  formatHeldCartTimestamp,
} from '../utils/currency';
import { formatMoney } from '../utils/formatMoney';
import {
  Clock,
  PauseCircle,
  Play,
  Trash2,
  X,
  ShoppingBag,
  Tag,
  Lock,
  AlertCircle,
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
    activeBusiness,
    selectedPosCustomer,
    parkCurrentCart,
  } = usePaySync();

  const [queueTag, setQueueTag] = useState<string>('');
  const [notes, setNotes] = useState<string>('');

  const currencyCode = activeBusiness?.currencyCode || 'USD';
  const isQsrVertical =
    activeBusiness?.businessType === 'qsr_eatery' ||
    (activeBusiness?.businessType as string) === 'qsr_restaurant';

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

  const presetTags = isQsrVertical
    ? [
        'Table 4 - Dine-In',
        'Counter Pickup - Waiting',
        'Customer #3 - Adding Drinks',
        'Takeaway Order - Hold',
      ]
    : [
        'Customer #3 - Front Counter',
        'Aisle 2 - Grabbing Extra Item',
        'Checking Specs / Price',
        'Customer Fetching Card',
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
      className="fixed inset-0 z-50 bg-[#09090B]/60 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="hold-cart-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] max-w-md w-full p-5 shadow-2xl space-y-4">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#E4E4E7] dark:border-[#27272A]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E4E4E7] dark:border-[#27272A] text-[#09090B] dark:text-[#FAFAFA] flex items-center justify-center shrink-0">
              <PauseCircle className="w-4 h-4" />
            </div>
            <div>
              <h3
                id="hold-cart-modal-title"
                className="text-sm font-bold text-[#09090B] dark:text-[#FAFAFA]"
              >
                Hold Current Cart
              </h3>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Save basket and clear register for the next customer
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Hold Cart Modal"
            className="p-1.5 rounded-lg text-zinc-400 hover:text-[#09090B] dark:hover:text-white hover:bg-[#F7F7F5] dark:hover:bg-[#18181B] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Active Cart Summary */}
        <div className="p-3 rounded-xl bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-between text-xs">
          <div>
            <div className="font-semibold text-[#09090B] dark:text-[#FAFAFA]">
              Active Basket ({totalUnits} {totalUnits === 1 ? 'item' : 'items'})
            </div>
            <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Recall anytime from Held Carts
            </div>
          </div>
          <div className="text-right">
            <div className="text-[10px] font-mono uppercase text-zinc-400">Cart Total</div>
            <div className="text-sm font-bold font-mono text-[#09090B] dark:text-[#FAFAFA] tabular-nums">
              {formatMoney(cartTotal, currencyCode)}
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
          <div>
            <label
              htmlFor="queue-identifier-input"
              className="block font-semibold text-[#09090B] dark:text-zinc-200 mb-1"
            >
              Cart Label (Customer Name, Phone, or Reference) *
            </label>
            <div className="relative">
              <Tag className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="queue-identifier-input"
                type="text"
                required
                autoFocus
                value={queueTag}
                onChange={(e) => setQueueTag(e.target.value)}
                placeholder={
                  isQsrVertical
                    ? 'e.g. Table 4 or Customer #3'
                    : 'e.g. Customer #3 - Front Counter'
                }
                className="w-full pl-8 pr-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#09090B] font-semibold text-[#09090B] dark:text-[#FAFAFA] placeholder:text-zinc-400 focus:ring-2 focus:ring-[#2563EB]/25 focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            {/* Quick Tag Presets */}
            <div className="mt-2">
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block mb-1.5">
                Quick labels:
              </span>
              <div className="flex flex-wrap gap-1.5">
                {presetTags.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setQueueTag(preset)}
                    className="px-2.5 py-1 rounded-lg bg-[#F7F7F5] dark:bg-[#18181B] hover:border-[#2563EB] hover:text-[#2563EB] border border-[#E4E4E7] dark:border-[#27272A] text-[11px] font-medium text-zinc-700 dark:text-zinc-300 transition cursor-pointer"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label
              htmlFor="park-order-notes"
              className="block font-semibold text-[#09090B] dark:text-zinc-200 mb-1"
            >
              Hold Note (Optional)
            </label>
            <input
              id="park-order-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Stepped out to get cash or adding another item"
              className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] text-[#09090B] dark:text-[#FAFAFA] placeholder:text-zinc-400 focus:ring-2 focus:ring-[#2563EB]/25 focus:border-[#2563EB] focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E4E4E7] dark:border-[#27272A]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] hover:bg-[#F7F7F5] dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              data-testid="confirm-hold-cart-btn"
              className="px-4 py-2 rounded-xl bg-[#09090B] dark:bg-[#FAFAFA] hover:opacity-90 text-white dark:text-[#09090B] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition"
            >
              <PauseCircle className="w-4 h-4" />
              <span>Hold Cart</span>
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
    activeBusiness,
    activeBusinessRules,
    activeBranch,
    currentRoute,
    navigateTo,
  } = usePaySync();

  const [discardingOrderId, setDiscardingOrderId] = useState<string | null>(null);
  const [managerPin, setManagerPin] = useState<string>('');
  const [pinError, setPinError] = useState<string | null>(null);

  if (!isQueueDrawerOpen) return null;

  const currencyCode = activeBusiness?.currencyCode || 'USD';
  const taxLabel = activeBusiness?.taxLabel || 'Tax';
  const isQsrVertical =
    activeBusiness?.businessType === 'qsr_eatery' ||
    (activeBusiness?.businessType as string) === 'qsr_restaurant';
  const requireManagerPinToDiscard = Boolean(
    activeBusinessRules?.posGuardrails?.pinRequiredFor?.voidSale
  );

  const handleCloseDrawer = () => {
    setIsQueueDrawerOpen(false);
    setDiscardingOrderId(null);
    setManagerPin('');
    setPinError(null);
    if (currentRoute === '/app/pos/queue') {
      navigateTo('/app/pos', 'cashier');
    }
  };

  const handleDiscardClick = async (orderId: string) => {
    if (!requireManagerPinToDiscard) {
      await discardParkedOrder(orderId);
      setDiscardingOrderId(null);
      setManagerPin('');
      setPinError(null);
      return;
    }
    setDiscardingOrderId(orderId);
    setManagerPin('');
    setPinError(null);
  };

  const handleConfirmDiscardWithPin = async (e: React.FormEvent, orderId: string) => {
    e.preventDefault();
    const res = await discardParkedOrder(orderId, managerPin);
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
      data-testid="held-carts-drawer"
      className="fixed inset-0 z-50 bg-[#09090B]/60 backdrop-blur-[2px] flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="held-carts-drawer-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleCloseDrawer();
      }}
    >
      <div className="bg-[#F7F7F5] dark:bg-[#09090B] w-full max-w-md h-full border-l border-[#E4E4E7] dark:border-[#27272A] shadow-2xl flex flex-col justify-between overflow-hidden">
        {/* Drawer Top Header */}
        <div className="px-5 py-4 bg-white dark:bg-[#111113] border-b border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E4E4E7] dark:border-[#27272A] text-[#09090B] dark:text-[#FAFAFA] flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2
                  id="held-carts-drawer-title"
                  className="text-sm font-bold text-[#09090B] dark:text-[#FAFAFA] truncate"
                >
                  Held Carts
                </h2>
                <span className="font-mono text-xs font-semibold text-[#2563EB] tabular-nums shrink-0">
                  Active ({parkedOrders.length})
                </span>
              </div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                {activeBranch?.name} · 1-click recall to register
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCloseDrawer}
            aria-label="Close Held Carts Drawer"
            className="p-1.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] text-zinc-500 hover:text-[#09090B] dark:hover:text-white cursor-pointer shrink-0 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Held Carts List Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {parkedOrders.length === 0 ? (
            <div className="bg-white dark:bg-[#111113] rounded-xl border border-[#E4E4E7] dark:border-[#27272A] p-8 text-center space-y-2.5 my-6">
              <div className="w-11 h-11 rounded-xl bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E4E4E7] dark:border-[#27272A] text-zinc-400 flex items-center justify-center mx-auto">
                <ShoppingBag className="w-5 h-5" />
              </div>
              <h3 className="text-sm font-bold text-[#09090B] dark:text-[#FAFAFA]">
                No Held Carts
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-xs mx-auto leading-relaxed">
                When a customer steps away or adds extra items, hold their cart from the register so you can serve the next person in line.
              </p>
            </div>
          ) : (
            parkedOrders.map((order) => {
              const isDiscardingThis = discardingOrderId === order.id;
              const itemsSubtotal =
                Number.isFinite(order.subtotal) && order.subtotal > 0
                  ? order.subtotal
                  : order.items.reduce(
                      (sum, item) => sum + item.product.price * item.quantity,
                      0
                    );
              const taxAmount = Number.isFinite(order.vatAmount) ? order.vatAmount : 0;
              const totalAmount = Number.isFinite(order.totalAmount)
                ? order.totalAmount
                : itemsSubtotal + taxAmount;

              return (
                <div
                  key={order.id}
                  data-testid={`held-cart-card-${order.id}`}
                  className="bg-white dark:bg-[#111113] rounded-xl border border-[#E4E4E7] dark:border-[#27272A] p-4 space-y-3"
                >
                  {/* Top Row: HELD CART badge, Label, Relative Timestamp */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#2563EB]/[0.08] border border-[#2563EB]/25 text-[#2563EB] text-[10px] font-mono font-bold uppercase tracking-wide">
                          HELD CART
                        </span>
                        {isQsrVertical && order.orderType !== 'retail' && (
                          <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 capitalize">
                            {order.orderType.replace('_', '-')}
                          </span>
                        )}
                      </div>
                      <h4 className="text-sm font-bold text-[#09090B] dark:text-[#FAFAFA] break-words">
                        {order.queueTag}
                      </h4>
                      <div className="flex items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                        <span className="font-mono tabular-nums">
                          {formatHeldCartTimestamp(order.parkedAt)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {order.itemCount} {order.itemCount === 1 ? 'item' : 'items'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Line Items Preview + Reconciled Subtotal / Tax / Total */}
                  <div className="pt-2.5 border-t border-[#E4E4E7] dark:border-[#27272A] space-y-1.5 text-xs">
                    {order.items.slice(0, 4).map((item, idx) => (
                      <div
                        key={`${item.product.id}-${idx}`}
                        className="flex items-center justify-between gap-2 text-zinc-700 dark:text-zinc-300"
                      >
                        <span className="truncate">
                          <span className="font-mono text-zinc-500 dark:text-zinc-400">
                            {item.quantity}x
                          </span>{' '}
                          {item.product.name}
                        </span>
                        <span className="font-mono font-medium text-[#09090B] dark:text-[#FAFAFA] shrink-0 tabular-nums">
                          {formatMoney(item.product.price * item.quantity, currencyCode)}
                        </span>
                      </div>
                    ))}
                    {order.items.length > 4 && (
                      <div className="text-[11px] font-mono text-zinc-400">
                        + {order.items.length - 4} more item(s)
                      </div>
                    )}
                    {order.notes && (
                      <div className="pt-1 text-[11px] text-zinc-500 dark:text-zinc-400 italic">
                        Note: &ldquo;{order.notes}&rdquo;
                      </div>
                    )}

                    {/* Reconciled Subtotal + Tax + Total Summary */}
                    <div className="pt-2 mt-2 border-t border-[#E4E4E7] dark:border-[#27272A] space-y-1 text-[11px]">
                      <div className="flex items-center justify-between text-zinc-500 dark:text-zinc-400">
                        <span>Subtotal</span>
                        <span className="font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                          {formatMoney(itemsSubtotal, currencyCode)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-zinc-500 dark:text-zinc-400">
                        <span>{taxLabel}</span>
                        <span className="font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                          {formatMoney(taxAmount, currencyCode)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between pt-1 text-xs font-bold text-[#09090B] dark:text-[#FAFAFA]">
                        <span>Total</span>
                        <span className="font-mono text-sm tabular-nums">
                          {formatMoney(totalAmount, currencyCode)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Optional Manager PIN Confirmation Box (ONLY when pinRequiredFor.voidSale is enabled) */}
                  {isDiscardingThis && requireManagerPinToDiscard ? (
                    <form
                      onSubmit={(e) => handleConfirmDiscardWithPin(e, order.id)}
                      className="p-3 rounded-xl bg-[#E11D48]/[0.06] border border-[#E11D48]/30 space-y-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#E11D48] flex items-center gap-1.5">
                          <Lock className="w-3.5 h-3.5 shrink-0" />
                          <span>Manager PIN required to discard</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setDiscardingOrderId(null);
                            setPinError(null);
                          }}
                          className="text-[11px] font-medium text-zinc-500 hover:text-[#09090B] dark:hover:text-white cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>

                      {pinError && (
                        <div className="text-[11px] font-medium text-[#E11D48] flex items-center gap-1">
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
                          placeholder="4-digit PIN"
                          aria-label="Manager Confirmation PIN"
                          className="flex-1 px-2.5 py-1.5 rounded-lg border border-[#E11D48]/40 bg-white dark:bg-[#09090B] font-mono text-xs font-bold text-[#09090B] dark:text-[#FAFAFA] tracking-widest focus:outline-none focus:ring-2 focus:ring-[#E11D48]/30"
                        />
                        <button
                          type="submit"
                          className="px-3 py-1.5 rounded-lg bg-[#E11D48] hover:opacity-90 text-white font-semibold text-xs cursor-pointer shrink-0"
                        >
                          Confirm Discard
                        </button>
                      </div>
                    </form>
                  ) : (
                    /* Clean Actions: Prominent Obsidian Recall to Register + Subtle Crimson Outline Discard */
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        data-testid={`recall-held-cart-${order.id}`}
                        onClick={() => recallParkedOrder(order.id)}
                        className="flex-1 py-2 px-3 rounded-xl bg-[#09090B] dark:bg-[#FAFAFA] hover:opacity-90 text-white dark:text-[#09090B] font-semibold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Recall to Register</span>
                      </button>

                      <button
                        type="button"
                        data-testid={`discard-held-cart-${order.id}`}
                        onClick={() => handleDiscardClick(order.id)}
                        className="py-2 px-3.5 rounded-xl border border-[#E11D48]/35 bg-transparent hover:bg-[#E11D48]/[0.08] text-[#E11D48] font-semibold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Discard</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Plain-English Drawer Footer */}
        <div className="px-4 py-3 bg-white dark:bg-[#111113] border-t border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-between gap-2 text-xs shrink-0">
          <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
            Saved on this device · Ready offline
          </span>
          <button
            type="button"
            onClick={handleCloseDrawer}
            className="px-3.5 py-1.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] hover:bg-zinc-200/70 dark:hover:bg-zinc-800 text-[#09090B] dark:text-[#FAFAFA] font-semibold text-xs cursor-pointer transition shrink-0"
          >
            Back to Register
          </button>
        </div>
      </div>
    </div>
  );
};
