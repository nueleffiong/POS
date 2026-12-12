import React, { useEffect, useState } from 'react';
import {
  MBITE_DISPUTE_REASONS,
  StandaloneMbiteOrder,
  StandaloneMbiteVendor,
  convertMbiteAmount,
  getMbiteOrderTrackingBadge,
} from '../../utils/standaloneMbiteLogic';
import { formatCurrency } from '../../utils/currency';
import type { MbiteEscrowDeal } from '../../utils/mbiteDualCheckoutLogic';
import { formatVerifiedPayoutDestinationSummary } from '../../utils/mbiteNubanPayoutLogic';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileCheck2,
  Gift,
  KeyRound,
  Lock,
  MessageSquare,
  Package,
  PackageCheck,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Store,
  Truck,
  Upload,
  X,
} from 'lucide-react';
import { MbiteQrCodeBox } from './MbiteQrCodeBox';

interface MbiteBuyerOrderTrackingViewProps {
  order: StandaloneMbiteOrder | null;
  vendor: StandaloneMbiteVendor | null;
  escrowDeal?: MbiteEscrowDeal | null;
  requestedOrderId: string;
  onConfirmDeliveryRelease: (orderId: string) => void;
  onSubmitDispute: (params: {
    orderId: string;
    reason: string;
    evidence: string;
    attachmentName?: string;
  }) => void;
  onSendOrderChatMessage: (orderId: string, body: string, buyerName: string) => void;
  onLookupOrder: (orderRefInput: string) => void;
  onNavigateToStore: (slug: string) => void;
  onOpenRiderPortal?: (dispatchToken: string) => void;
}

export const MbiteBuyerOrderTrackingView: React.FC<MbiteBuyerOrderTrackingViewProps> = ({
  order,
  vendor,
  escrowDeal,
  requestedOrderId,
  onConfirmDeliveryRelease,
  onSubmitDispute,
  onSendOrderChatMessage,
  onLookupOrder,
  onNavigateToStore,
  onOpenRiderPortal,
}) => {
  const [chatDraft, setChatDraft] = useState('');
  const [isDisputeModalOpen, setIsDisputeModalOpen] = useState(false);
  const [disputeReason, setDisputeReason] = useState<string>(MBITE_DISPUTE_REASONS[0]);
  const [disputeEvidence, setDisputeEvidence] = useState('');
  const [disputeAttachmentName, setDisputeAttachmentName] = useState<string | undefined>(undefined);
  const [disputeFormError, setDisputeFormError] = useState<string | null>(null);
  const [fallbackLookup, setFallbackLookup] = useState('');
  const [isPinRevealed, setIsPinRevealed] = useState(false);
  const [copiedVaultField, setCopiedVaultField] = useState<string | null>(null);
  const [liveServerOrder, setLiveServerOrder] = useState<any | null>(null);
  const [liveServerDispatch, setLiveServerDispatch] = useState<any | null>(null);

  const handleCopyVaultValue = (field: string, value: string) => {
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopiedVaultField(field);
    setTimeout(() => setCopiedVaultField((prev) => (prev === field ? null : prev)), 2000);
  };

  useEffect(() => {
    const refToFetch = order?.orderRef || requestedOrderId;
    if (!refToFetch) return;
    let cancelled = false;
    fetch(`/api/mbite/orders/${encodeURIComponent(refToFetch)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.ok && data.order) {
          setLiveServerOrder(data.order);
          setLiveServerDispatch(data.dispatch || null);
        }
      })
      .catch(() => {
        // Non-blocking sync
      });
    return () => {
      cancelled = true;
    };
  }, [order?.orderRef, requestedOrderId, order?.paymentStatus, order?.fulfillmentStatus]);

  if (!order) {
    return (
      <div className="min-h-screen bg-lifi-canvas text-[#0E1015] dark:text-[#FAFAFA] flex flex-col items-center justify-center p-4">
        <div className="max-w-md w-full bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] p-7 space-y-5 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#EEF0FF] dark:bg-[#4635F5]/15 border border-[#4635F5]/20 flex items-center justify-center text-[#4635F5] dark:text-[#818CF8] shrink-0">
              <Search className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-[#0E1015] dark:text-white">
                Order Reference Not Found
              </h1>
              <p className="font-mono text-xs text-[#4B5563] dark:text-slate-400">
                Requested ID: #{requestedOrderId || 'UNKNOWN'}
              </p>
            </div>
          </div>

          <p className="text-xs text-[#4B5563] dark:text-slate-400 leading-relaxed">
            We could not locate that Mbite order in this browser session. Enter a valid Order
            Reference (such as <span className="font-mono font-semibold text-[#0E1015] dark:text-white">MB-10001</span>)
            or return to the vendor storefront.
          </p>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (fallbackLookup.trim()) onLookupOrder(fallbackLookup);
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              aria-label="Enter Order Reference"
              value={fallbackLookup}
              onChange={(e) => setFallbackLookup(e.target.value)}
              placeholder="e.g. MB-10001"
              className="flex-1 px-3.5 py-2 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:border-[#4635F5] font-mono text-xs text-[#0E1015] dark:text-white uppercase"
            />
            <button
              type="submit"
              className="px-5 py-2 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white text-xs font-semibold cursor-pointer transition-colors"
            >
              Find
            </button>
          </form>

          <button
            type="button"
            onClick={() => onNavigateToStore('zara-luxe-lagos')}
            className="w-full py-2.5 px-4 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#0E1015] hover:border-[#4635F5] text-[#0E1015] dark:text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Storefront</span>
          </button>
        </div>
      </div>
    );
  }

  const storeName = vendor?.storeName || order.vendorSlug;
  const currency = order.settlementCurrency || order.currency || vendor?.currency || 'NGN';
  const statusInfo = getMbiteOrderTrackingBadge(order);

  const serverStatus = liveServerOrder?.status as string | undefined;
  const isDisputed = statusInfo.statusKey === 'disputed' || serverStatus === 'disputed';
  const isDelivered =
    statusInfo.statusKey === 'delivered' || serverStatus === 'delivered_released';
  const isRefunded = statusInfo.statusKey === 'refunded' || serverStatus === 'refunded';
  const isInTransit =
    !isDelivered &&
    !isDisputed &&
    !isRefunded &&
    (statusInfo.statusKey === 'dispatched' || serverStatus === 'in_transit');

  const isEscrowActive =
    Boolean(order.escrowProtected) && !isDelivered && !isDisputed && !isRefunded;

  const liveBadgeText = isDelivered
    ? '● DELIVERED & RELEASED'
    : isDisputed
    ? '● ESCROW FROZEN // DISPUTE'
    : isRefunded
    ? '● REFUNDED'
    : isInTransit
    ? '● IN_TRANSIT'
    : order.escrowProtected
    ? '● ESCROW_FUNDED'
    : '● PENDING TRANSFER';

  const statusTextColor = isDelivered
    ? 'text-[#10B981]'
    : isDisputed
    ? 'text-[#E11D48]'
    : isInTransit
    ? 'text-[#4635F5] dark:text-[#818CF8]'
    : order.escrowProtected
    ? 'text-[#10B981]'
    : 'text-[#4B5563] dark:text-slate-400';

  const effectivePin =
    liveServerOrder?.buyerNotifiedPin || order.deliveryPinDisplay || undefined;
  const effectiveNibssRef =
    liveServerOrder?.nibssSessionId || order.nibssSessionId || order.transferReceiptRef;
  const effectivePinDeliveredTo =
    liveServerOrder?.pinDeliveredTo ||
    order.pinDeliveredTo ||
    (order.isGift && order.pinRouting === 'payer'
      ? `${order.payerName || order.buyerName} (Gift Payer)`
      : `${order.recipientName || order.buyerName}${order.isGift ? ' (Gift Recipient)' : ''}`);
  const effectiveAuditTrail =
    (liveServerOrder?.auditTrail?.length ? liveServerOrder.auditTrail : order.auditTrail) || [];
  const effectiveDispatchToken =
    liveServerDispatch?.dispatchToken || order.riderDispatch?.dispatchToken;
  const isPinLocked = Boolean(liveServerOrder?.pinLocked || order.pinLocked);

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatDraft.trim()) return;
    onSendOrderChatMessage(order.id, chatDraft, order.buyerName || 'Buyer');
    setChatDraft('');
  };

  const handleDisputeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!disputeEvidence.trim()) {
      setDisputeFormError('Please provide details or evidence for Mbite Trust & Safety review.');
      return;
    }
    setDisputeFormError(null);
    onSubmitDispute({
      orderId: order.id,
      reason: disputeReason,
      evidence: disputeEvidence,
      attachmentName: disputeAttachmentName,
    });
    setIsDisputeModalOpen(false);
    setDisputeEvidence('');
    setDisputeAttachmentName(undefined);
  };

  const messages = order.orderMessages || [];
  const stepEscrowDone = true;
  const stepDispatchedDone = isInTransit || isDelivered;
  const stepDeliveredDone = isDelivered;

  const isDigitalUnlocked =
    Boolean(order.digitalVault?.unlockedDownloadUrl) ||
    isDelivered ||
    (!order.escrowProtected && order.paymentStatus === 'paid');

  return (
    <div className="min-h-screen bg-lifi-canvas text-[#0E1015] dark:text-[#FAFAFA] pb-20">
      {/* Floating Glass Spatial Capsule Header */}
      <div className="sticky top-3 z-30 px-4 sm:px-6 pt-3">
        <header className="max-w-6xl mx-auto rounded-full bg-white/95 dark:bg-[#151823]/95 backdrop-blur-md border border-[#E5E7EB] dark:border-[#262938] px-4 sm:px-5 py-2.5 shadow-xs flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => onNavigateToStore(order.vendorSlug)}
              className="w-8 h-8 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] hover:border-[#4635F5] flex items-center justify-center text-[#0E1015] dark:text-white cursor-pointer shrink-0 transition-colors"
              aria-label="Return to storefront"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>

            <div className="flex items-center gap-2.5 min-w-0">
              <span className="text-sm font-bold tracking-tight text-[#0E1015] dark:text-white truncate whitespace-nowrap">
                {storeName}
              </span>
              <span className="text-[#E5E7EB] dark:text-[#262938] shrink-0" aria-hidden="true">
                /
              </span>
              <h1 className="font-mono text-xs sm:text-sm font-semibold text-[#4635F5] dark:text-[#818CF8] tabular-nums whitespace-nowrap shrink-0">
                {order.orderRef}
              </h1>
              <span
                data-testid="order-live-status-badge"
                className={`hidden sm:inline-block font-mono text-[11px] font-bold uppercase tracking-tight whitespace-nowrap shrink-0 ${statusTextColor}`}
              >
                {liveBadgeText}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {order.whatsappUrl && (
              <a
                href={order.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3.5 py-1.5 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#0E1015] hover:border-[#4635F5] text-[#0E1015] dark:text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5 text-[#10B981]" />
                <span className="hidden sm:inline">WhatsApp Order</span>
                <span className="sm:hidden">WhatsApp</span>
              </a>
            )}
            <button
              type="button"
              onClick={() => onNavigateToStore(order.vendorSlug)}
              className="px-4 py-1.5 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors"
            >
              Back to Store
            </button>
          </div>
        </header>
      </div>

      {/* Main Spatial Content Grid */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 7 Columns: Status Timeline + Gift Note + Pre-Shipment + Digital Vault + Audit Trail + Chat */}
        <div className="lg:col-span-7 space-y-6">
          {/* Spatial Status Timeline & Receipt Card */}
          <section
            aria-label="Live Shipment Status"
            className="bg-lifi-routing-wash rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] p-6 space-y-6 shadow-xs"
          >
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
              <div className="space-y-1.5 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-[#4B5563] dark:text-slate-400">
                  <span>//buyer_portal · {order.orderRef}</span>
                  <span aria-hidden="true">·</span>
                  <span className={`font-bold ${statusTextColor}`}>{liveBadgeText}</span>
                </div>
                <h2 className="text-xl font-extrabold tracking-[-0.03em] text-[#0E1015] dark:text-white">
                  {isDelivered
                    ? 'Delivered & Escrow Released'
                    : isInTransit
                    ? 'Rider In Transit with Package'
                    : isDisputed
                    ? 'Escrow Frozen — Dispute Under Review'
                    : 'Escrow Funded via Instant Transfer'}
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                  {statusInfo.description}
                </p>
              </div>

              {effectiveNibssRef && (
                <div className="px-3.5 py-2.5 rounded-2xl bg-white dark:bg-[#151823] border border-[#E5E7EB] dark:border-[#262938] sm:text-right space-y-0.5 shrink-0">
                  <span className="font-mono text-[10px] text-[#10B981] font-bold uppercase block">
                    VERIFIED SETTLEMENT SESSION
                  </span>
                  <span
                    data-testid="order-nibss-session-ref"
                    className="font-mono text-[11px] font-bold text-[#0E1015] dark:text-white tabular-nums block"
                  >
                    {effectiveNibssRef}
                  </span>
                  {order.virtualAccountNumber && (
                    <span className="font-mono text-[10px] text-[#4B5563] dark:text-slate-400 block">
                      VA: {order.virtualAccountNumber}
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Indigo Diaspora Gift Card Banner if Gift Order */}
            {order.isGift && (
              <div
                data-testid="order-gift-card-summary"
                className="p-4 rounded-2xl border border-[#4635F5]/25 bg-[#EEF0FF]/70 dark:bg-[#4635F5]/10 space-y-2 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-bold text-[#0E1015] dark:text-white">
                    <Gift className="w-4 h-4 text-[#4635F5] dark:text-[#818CF8]" />
                    <span>Diaspora Gift Delivery</span>
                  </span>
                  <span className="font-mono text-[10px] font-bold uppercase text-[#4635F5] dark:text-[#818CF8]">
                    PIN ROUTING: {order.pinRouting === 'payer' ? 'PAYER (SURPRISE)' : 'RECIPIENT'}
                  </span>
                </div>
                {order.giftNote && (
                  <p className="italic text-[#0E1015] dark:text-white bg-white dark:bg-[#0E1015] px-3 py-2 rounded-xl border border-[#4635F5]/20">
                    &ldquo;{order.giftNote}&rdquo;
                  </p>
                )}
                <div className="font-mono text-[10px] text-[#4B5563] dark:text-slate-400 flex flex-wrap gap-x-4 gap-y-1">
                  <span>From: {order.payerName || order.buyerName}</span>
                  <span>To: {order.recipientName || order.buyerName}</span>
                </div>
              </div>
            )}

            {/* Step-by-Step Fulfillment Progress Bar */}
            <div className="grid grid-cols-3 gap-4 pt-5 border-t border-[#E5E7EB] dark:border-[#262938]">
              <div className="space-y-2">
                <div
                  className={`h-1.5 rounded-full transition-colors ${
                    isDisputed ? 'bg-[#E11D48]' : stepEscrowDone ? 'bg-[#10B981]' : 'bg-[#E5E7EB] dark:bg-[#262938]'
                  }`}
                />
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#0E1015] dark:text-white">
                  <Lock className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
                  <span className="truncate">Escrow Funded</span>
                </div>
                <p className="font-mono text-[11px] text-[#4B5563] dark:text-slate-400 tabular-nums">
                  {new Date(order.createdAt).toLocaleDateString()}
                </p>
              </div>

              <div className="space-y-2">
                <div
                  className={`h-1.5 rounded-full transition-colors ${
                    isDisputed
                      ? 'bg-[#E11D48]'
                      : stepDispatchedDone
                      ? 'bg-[#4635F5]'
                      : 'bg-[#E5E7EB] dark:bg-[#262938]'
                  }`}
                />
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#0E1015] dark:text-white">
                  <Truck
                    className={`w-3.5 h-3.5 shrink-0 ${
                      stepDispatchedDone ? 'text-[#4635F5] dark:text-[#818CF8]' : 'text-[#4B5563]'
                    }`}
                  />
                  <span className="truncate">
                    {isDisputed ? 'Dispute Frozen' : 'In Transit'}
                  </span>
                </div>
                <p className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                  {liveServerDispatch?.pickedUpAt ||
                    order.riderDispatch?.pickedUpAt ||
                    order.dispatchedAt ||
                    (stepDispatchedDone ? 'Picked up by rider' : 'Awaiting rider')}
                </p>
              </div>

              <div className="space-y-2">
                <div
                  className={`h-1.5 rounded-full transition-colors ${
                    stepDeliveredDone ? 'bg-[#10B981]' : 'bg-[#E5E7EB] dark:bg-[#262938]'
                  }`}
                />
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#0E1015] dark:text-white">
                  <PackageCheck
                    className={`w-3.5 h-3.5 shrink-0 ${
                      stepDeliveredDone ? 'text-[#10B981]' : 'text-[#4B5563] dark:text-slate-400'
                    }`}
                  />
                  <span className="truncate">PIN Released</span>
                </div>
                <p className="font-mono text-[11px] text-[#4B5563] dark:text-slate-400 truncate">
                  {liveServerDispatch?.deliveredAt ||
                    order.escrowReleasedAt ||
                    (stepDeliveredDone ? 'Settled' : 'Awaiting PIN')}
                </p>
              </div>
            </div>

            {/* Itemized Receipt & Breakdown */}
            <div className="pt-5 border-t border-[#E5E7EB] dark:border-[#262938] space-y-3">
              <h3 className="text-xs font-bold text-[#0E1015] dark:text-white">
                Order Items &amp; Settlement Breakdown
              </h3>
              <div className="divide-y divide-[#E5E7EB] dark:divide-[#262938] border border-[#E5E7EB] dark:border-[#262938] rounded-2xl bg-white/80 dark:bg-[#0E1015]/80 overflow-hidden">
                {order.items.map((item, idx) => (
                  <div
                    key={`${item.product.id}-${idx}`}
                    className="px-4 py-3 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-12 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#151823] overflow-hidden shrink-0 flex items-center justify-center">
                        {item.product.imageUrl ? (
                          <img
                            src={item.product.imageUrl}
                            alt={item.product.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Package className="w-4 h-4 text-slate-400" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="font-semibold text-[#0E1015] dark:text-white truncate">
                          {item.product.name}
                        </div>
                        <div className="font-mono text-[11px] text-[#4B5563] dark:text-slate-400">
                          {item.product.sku}
                          {item.variantLabel ? ` · ${item.variantLabel}` : ''} · Qty {item.quantity}
                        </div>
                      </div>
                    </div>
                    <div className="font-mono font-semibold text-[#0E1015] dark:text-white tabular-nums shrink-0">
                      {formatCurrency(
                        convertMbiteAmount({
                          amountInBase: item.product.price * item.quantity,
                          fromCurrency: vendor?.currency || 'NGN',
                          toCurrency: currency,
                        }),
                        currency
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-1">
                <div className="p-3.5 rounded-2xl border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] space-y-1">
                  <div className="font-mono text-[10px] text-[#4B5563] dark:text-slate-400 uppercase">
                    Delivery Destination
                  </div>
                  <div className="font-semibold text-[#0E1015] dark:text-white">
                    {order.isGift && order.recipientAddress
                      ? order.recipientAddress
                      : order.deliveryAddress}
                  </div>
                  <div className="font-mono text-[11px] text-[#4B5563] dark:text-slate-400">
                    {order.isGift && order.recipientName
                      ? `${order.recipientName} · ${order.recipientPhone}`
                      : `${order.deliveryZoneName || 'Standard Delivery'} · ${order.buyerPhone}`}
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] space-y-1.5">
                  <div className="font-mono text-[10px] text-[#4B5563] dark:text-slate-400 uppercase">
                    Payment &amp; Escrow Summary
                  </div>
                  <div className="flex items-center justify-between text-[#4B5563] dark:text-slate-400">
                    <span>Rail</span>
                    <span className="font-semibold text-[#0E1015] dark:text-white">
                      {order.virtualAccountBank || order.paymentMethod || 'Instant Bank Transfer'}
                    </span>
                  </div>
                  {order.escrowProtected && (
                    <div className="flex items-center justify-between text-[#4635F5] dark:text-[#818CF8] font-semibold">
                      <span>Escrow Vault Fee (1%)</span>
                      <span className="font-mono tabular-nums">
                        {formatCurrency(order.escrowFee || 0, currency)}
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between pt-1.5 border-t border-[#E5E7EB] dark:border-[#262938] font-bold text-[#0E1015] dark:text-white">
                    <span>Total Order Value</span>
                    <span className="font-mono text-sm tabular-nums">
                      {formatCurrency(order.totalAmount, currency)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Verified Pre-Shipment Proof Card */}
          {order.preShipmentProof && (
            <section
              aria-label="Verified Pre-Shipment Proof"
              data-testid="order-pre-shipment-proof"
              className="bg-white dark:bg-[#151823] rounded-[20px] border border-[#E5E7EB] dark:border-[#262938] p-6 space-y-4 shadow-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FileCheck2 className="w-4 h-4 text-[#10B981]" />
                  <h2 className="text-sm font-bold tracking-tight text-[#0E1015] dark:text-white">
                    Verified Pre-Shipment Dispatch Proof
                  </h2>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-[#ECFDF5] dark:bg-[#10B981]/15 border border-[#A7F3D0] dark:border-[#10B981]/30 font-mono text-[10px] font-bold text-[#059669] dark:text-[#10B981]">
                  SELLER VERIFIED
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-[#F8F9FC] dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938] space-y-1">
                  <div className="font-mono text-[10px] text-[#4B5563] dark:text-slate-400 uppercase">
                    Courier &amp; Waybill
                  </div>
                  <div className="font-semibold text-[#0E1015] dark:text-white">
                    {order.preShipmentProof.courierName}
                  </div>
                  <div className="font-mono text-[11px] text-[#4635F5] dark:text-[#818CF8] font-bold">
                    {order.preShipmentProof.waybillNumber}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#F8F9FC] dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938] space-y-1">
                  <div className="font-mono text-[10px] text-[#4B5563] dark:text-slate-400 uppercase">
                    Photo Evidence Files
                  </div>
                  <div className="font-mono text-[11px] text-[#0E1015] dark:text-white truncate">
                    Item: {order.preShipmentProof.itemPhotoName}
                  </div>
                  <div className="font-mono text-[11px] text-[#4B5563] dark:text-slate-400 truncate">
                    Sealed: {order.preShipmentProof.sealedPackagePhotoName}
                  </div>
                </div>
              </div>

              {order.preShipmentProof.imeiOrSerial && (
                <div className="p-3 rounded-xl bg-[#EEF0FF] dark:bg-[#4635F5]/15 border border-[#C7D2FE] dark:border-[#4635F5]/30 flex items-center justify-between gap-2 text-xs">
                  <span className="font-mono text-[11px] text-[#4635F5] dark:text-[#818CF8] font-semibold">
                    Hardware IMEI / Serial Lock:
                  </span>
                  <span className="font-mono text-xs font-bold text-[#0E1015] dark:text-white tabular-nums">
                    {order.preShipmentProof.imeiOrSerial}
                  </span>
                </div>
              )}
            </section>
          )}

          {/* Encrypted Digital Delivery Vault (Mode A Instant Key + Mode B Escrow Milestone) */}
          {order.digitalVault && (
            <section
              aria-label="Encrypted Digital Delivery Vault"
              data-testid="order-digital-vault"
              className="bg-white dark:bg-[#151823] rounded-[20px] border border-[#4635F5]/30 p-6 space-y-4 shadow-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Lock className="w-4 h-4 text-[#4635F5] dark:text-[#818CF8]" />
                  <h2 className="text-sm font-bold tracking-tight text-[#0E1015] dark:text-white">
                    Encrypted Digital Pre-Delivery Vault
                  </h2>
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-full font-mono text-[10px] font-bold uppercase ${
                    isDigitalUnlocked
                      ? 'bg-[#ECFDF5] dark:bg-[#10B981]/15 text-[#059669] dark:text-[#10B981] border border-[#A7F3D0] dark:border-[#10B981]/30'
                      : 'bg-[#EEF0FF] dark:bg-[#4635F5]/20 text-[#4635F5] dark:text-[#818CF8] border border-[#4635F5]/25'
                  }`}
                >
                  {isDigitalUnlocked ? 'UNLOCKED & VERIFIED' : 'ESCROW LOCKED'}
                </span>
              </div>

              <div className="p-3.5 rounded-2xl bg-[#F8F9FC] dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938] space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#0E1015] dark:text-white truncate">
                    {order.digitalVault.fileName}
                  </span>
                  <span className="font-mono text-[11px] text-[#4B5563] dark:text-slate-400 shrink-0">
                    {order.digitalVault.fileSizeLabel}
                  </span>
                </div>
                <div className="font-mono text-[10px] text-[#4B5563] dark:text-slate-400 break-all">
                  Integrity Hash: {order.digitalVault.fileHash}
                </div>
                <div className="font-mono text-[10px] text-[#4635F5] dark:text-[#818CF8] font-semibold">
                  Watermark Preview: {order.digitalVault.watermarkPreview}
                </div>
              </div>

              {isDigitalUnlocked ? (
                <div className="space-y-3">
                  {order.digitalVault.dispensedLicenseKey && (
                    <div className="p-3.5 rounded-2xl bg-[#ECFDF5] dark:bg-[#10B981]/15 border border-[#A7F3D0] dark:border-[#10B981]/30 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-mono text-[10px] uppercase font-bold text-[#059669] dark:text-[#10B981]">
                          Single-Use License Key Dispensed
                        </div>
                        <div className="font-mono text-sm font-extrabold text-[#0E1015] dark:text-white tracking-wide truncate">
                          {order.digitalVault.dispensedLicenseKey}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyVaultValue(
                            'license-key',
                            order.digitalVault?.dispensedLicenseKey || ''
                          )
                        }
                        className="px-3.5 py-1.5 rounded-full bg-white dark:bg-[#151823] border border-[#A7F3D0] dark:border-[#10B981]/40 font-mono text-[11px] font-bold text-[#059669] dark:text-[#10B981] inline-flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        {copiedVaultField === 'license-key' ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copy Key</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}

                  {order.digitalVault.unlockedDownloadUrl && (
                    <div className="p-3.5 rounded-2xl bg-[#0E1015] border border-[#262938] text-white flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-mono text-[10px] uppercase text-[#10B981] font-bold">
                          Signed Watermarked Download Link
                        </div>
                        <div className="font-mono text-[11px] text-slate-300 truncate max-w-xs sm:max-w-sm">
                          {order.digitalVault.unlockedDownloadUrl}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyVaultValue(
                            'download-url',
                            order.digitalVault?.unlockedDownloadUrl || ''
                          )
                        }
                        className="px-4 py-2 rounded-full bg-[#10B981] hover:bg-emerald-600 text-[#0E1015] font-mono text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                      >
                        {copiedVaultField === 'download-url' ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>Link Copied</span>
                          </>
                        ) : (
                          <>
                            <Download className="w-3.5 h-3.5" />
                            <span>Copy Signed Link</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-3.5 rounded-2xl bg-[#EEF0FF] dark:bg-[#4635F5]/15 border border-[#C7D2FE] dark:border-[#4635F5]/30 text-xs text-[#4B5563] dark:text-slate-300 leading-relaxed">
                  Deliverable hash and watermark preview are verified inside Mbite&apos;s Vault.
                  Full unredacted download unlocks automatically the moment you confirm milestone
                  sign-off or enter your 4-digit release PIN.
                </div>
              )}
            </section>
          )}

          {/* Split-Settlement Arbitration Ruling Summary */}
          {order.splitSettlement && (
            <section
              aria-label="Arbitration Split Settlement"
              data-testid="order-split-settlement"
              className="bg-white dark:bg-[#151823] rounded-[20px] border border-[#4635F5]/35 p-6 space-y-3 shadow-xs text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-[#0E1015] dark:text-white">
                  Mbite Arbitration Partial Split Settlement
                </span>
                <span className="font-mono text-[10px] font-bold text-[#4635F5] dark:text-[#818CF8]">
                  {order.splitSettlement.buyerRefundPercent}% BUYER · {100 - order.splitSettlement.buyerRefundPercent}% SELLER
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-2xl bg-[#EEF0FF] dark:bg-[#4635F5]/15 border border-[#C7D2FE] dark:border-[#4635F5]/30">
                  <div className="font-mono text-[10px] text-[#4B5563] dark:text-slate-400 uppercase">
                    Buyer Refund ({order.splitSettlement.buyerRefundPercent}%)
                  </div>
                  <div className="font-mono text-sm font-bold text-[#4635F5] dark:text-[#818CF8] tabular-nums mt-0.5">
                    {formatCurrency(order.splitSettlement.buyerRefundAmount, currency)}
                  </div>
                </div>
                <div className="p-3 rounded-2xl bg-[#ECFDF5] dark:bg-[#10B981]/15 border border-[#A7F3D0] dark:border-[#10B981]/30">
                  <div className="font-mono text-[10px] text-[#4B5563] dark:text-slate-400 uppercase">
                    Seller Payout ({100 - order.splitSettlement.buyerRefundPercent}%)
                  </div>
                  <div className="font-mono text-sm font-bold text-[#059669] dark:text-[#10B981] tabular-nums mt-0.5">
                    {formatCurrency(order.splitSettlement.sellerReleaseAmount, currency)}
                  </div>
                </div>
              </div>
              {order.splitSettlement.notes && (
                <p className="text-[#4B5563] dark:text-slate-400">
                  Arbitration Note: {order.splitSettlement.notes}
                </p>
              )}
            </section>
          )}

          {/* Live Fulfillment Audit Trail (Monospace Timestamped Log) */}
          <section
            aria-label="Live Fulfillment Audit Trail"
            data-testid="live-fulfillment-audit-trail"
            className="bg-white dark:bg-[#151823] rounded-[20px] border border-[#E5E7EB] dark:border-[#262938] p-6 space-y-4 shadow-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#4635F5] dark:text-[#818CF8]" />
                <h2 className="text-sm font-bold tracking-tight text-[#0E1015] dark:text-white">
                  Live Fulfillment Audit Trail
                </h2>
              </div>
              <span className="font-mono text-[10px] uppercase text-[#4B5563] dark:text-slate-400">
                IMMUTABLE LEDGER
              </span>
            </div>

            <div className="space-y-2.5">
              {effectiveAuditTrail.length === 0 ? (
                <div className="p-3.5 rounded-2xl bg-[#F8F9FC] dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938] font-mono text-[11px] text-[#4B5563] dark:text-slate-400">
                  {new Date(order.createdAt).toISOString().replace('T', ' ').slice(0, 19)} ·
                  ORDER_INITIALIZED · {order.orderRef}
                </div>
              ) : (
                effectiveAuditTrail.map((entry: any) => {
                  const dotClass =
                    entry.tone === 'mint'
                      ? 'bg-[#10B981]'
                      : entry.tone === 'cobalt'
                      ? 'bg-[#4635F5]'
                      : entry.tone === 'crimson'
                      ? 'bg-[#E11D48]'
                      : 'bg-[#0E1015] dark:bg-white';
                  return (
                    <div
                      key={entry.id}
                      className="p-3 rounded-2xl bg-[#F8F9FC] dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938] flex items-start gap-3"
                    >
                      <span className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${dotClass}`} />
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px]">
                          <span className="font-bold text-[#0E1015] dark:text-white uppercase">
                            {entry.event}
                          </span>
                          <span className="text-[#4B5563] dark:text-slate-400 tabular-nums">{entry.timestamp}</span>
                        </div>
                        <p className="text-xs text-[#4B5563] dark:text-slate-300 leading-relaxed">{entry.detail}</p>
                        <div className="font-mono text-[10px] text-[#4B5563] dark:text-slate-400">
                          Actor: {entry.actor}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          {/* Order-Locked Chat Thread */}
          <section
            aria-label="Order-Locked Buyer and Vendor Chat"
            className="bg-white dark:bg-[#151823] rounded-[20px] border border-[#E5E7EB] dark:border-[#262938] overflow-hidden shadow-xs"
          >
            <div className="px-6 py-4 border-b border-[#E5E7EB] dark:border-[#262938] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <MessageSquare className="w-4 h-4 text-[#4635F5] dark:text-[#818CF8] shrink-0" />
                <div className="min-w-0">
                  <h2 className="text-sm font-bold tracking-tight text-[#0E1015] dark:text-white">
                    Order-Locked Chat Thread
                  </h2>
                  <p className="text-[11px] text-[#4B5563] dark:text-slate-400 truncate">
                    Encrypted record between you &amp; {storeName} ·{' '}
                    <span className="font-mono font-semibold text-[#0E1015] dark:text-white">{order.orderRef}</span>
                  </p>
                </div>
              </div>
              <span className="font-mono text-[11px] text-[#4B5563] dark:text-slate-400 shrink-0 tabular-nums">
                {messages.length} {messages.length === 1 ? 'msg' : 'msgs'}
              </span>
            </div>

            <div className="p-5 space-y-3 bg-[#F8F9FC] dark:bg-[#0E1015] max-h-80 overflow-y-auto">
              {messages.length === 0 ? (
                <div className="py-8 text-center text-xs text-[#4B5563] dark:text-slate-400">
                  No messages yet for {order.orderRef}. Ask the vendor for courier updates or share
                  delivery instructions below.
                </div>
              ) : (
                messages.map((msg) => {
                  const isBuyer = msg.senderRole === 'buyer';
                  const isSystem = msg.senderRole === 'system';
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${
                        isSystem ? 'items-center' : isBuyer ? 'items-end' : 'items-start'
                      }`}
                    >
                      <div
                        className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-xs border ${
                          isSystem
                            ? 'bg-white dark:bg-[#151823] border-[#E5E7EB] dark:border-[#262938] text-[#4B5563] dark:text-slate-400 text-center w-full'
                            : isBuyer
                            ? 'bg-[#4635F5] border-[#4635F5] text-white'
                            : 'bg-white dark:bg-[#151823] border-[#E5E7EB] dark:border-[#262938] text-[#0E1015] dark:text-white'
                        }`}
                      >
                        <div
                          className={`flex items-center gap-2 text-[10px] font-mono mb-1 ${
                            isBuyer ? 'text-indigo-200' : 'text-[#4B5563] dark:text-slate-400'
                          }`}
                        >
                          <span className="font-semibold">{msg.senderName}</span>
                          <span aria-hidden="true">·</span>
                          <span>{msg.createdAt}</span>
                        </div>
                        <p className="leading-relaxed whitespace-pre-wrap">{msg.body}</p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <form
              onSubmit={handleChatSubmit}
              className="p-4 bg-white dark:bg-[#151823] border-t border-[#E5E7EB] dark:border-[#262938] flex items-center gap-2.5"
            >
              <input
                type="text"
                aria-label="Message vendor about this order"
                value={chatDraft}
                onChange={(e) => setChatDraft(e.target.value)}
                placeholder={`Message ${storeName} about ${order.orderRef}...`}
                className="flex-1 px-4 py-2.5 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:border-[#4635F5] text-xs text-[#0E1015] dark:text-white"
              />
              <button
                type="submit"
                disabled={!chatDraft.trim()}
                className="px-5 py-2.5 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Send</span>
              </button>
            </form>
          </section>
        </div>

        {/* Right 5 Columns: High-Contrast Obsidian 4-Digit Delivery PIN & Handover QR Card + Escrow Vault Actions */}
        <div className="lg:col-span-5 space-y-6">
          {/* High-Contrast Obsidian 4-Digit Delivery PIN & QR Handover Card */}
          {order.escrowProtected && effectivePin && (
            <section
              aria-label="4-Digit Delivery PIN"
              data-testid="buyer-delivery-pin-card"
              className="bg-[#0E1015] text-white rounded-[24px] border border-[#262938] p-6 space-y-4 shadow-sm"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-[#10B981]" />
                  <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    4-DIGIT DELIVERY PIN &amp; QR
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="px-2.5 py-0.5 rounded-full bg-[#4635F5]/20 border border-[#4635F5]/40 font-mono text-[10px] font-bold text-[#A5B4FC]">
                    {order.inspectionWindowHours || 48}H WINDOW
                  </span>
                  <button
                    type="button"
                    data-testid="toggle-reveal-pin-btn"
                    onClick={() => setIsPinRevealed((prev) => !prev)}
                    className="px-3 py-1 rounded-full bg-[#151823] hover:bg-[#1B1F2E] border border-[#262938] font-mono text-[10px] font-bold text-white inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    {isPinRevealed ? (
                      <>
                        <EyeOff className="w-3 h-3 text-slate-400" />
                        <span>Hide PIN</span>
                      </>
                    ) : (
                      <>
                        <Eye className="w-3 h-3 text-[#10B981]" />
                        <span>Reveal PIN</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-4">
                <div className="flex-1 w-full py-5 px-3 rounded-2xl bg-[#151823] border border-[#262938] text-center">
                  <div
                    data-testid="buyer-pin-value"
                    className="font-mono text-4xl font-extrabold tracking-[0.4em] pl-[0.4em] text-white tabular-nums select-all"
                  >
                    {isPinRevealed ? effectivePin : '••••'}
                  </div>
                </div>
                <MbiteQrCodeBox
                  payload={`MBITE-HANDOVER|${order.orderRef}|PIN:${effectivePin}`}
                  size={96}
                  label="Courier handover verification QR"
                />
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between font-mono text-[10px] text-slate-400">
                  <span>ROUTED TO</span>
                  <span className="text-slate-200 font-semibold truncate max-w-[230px]">
                    {effectivePinDeliveredTo}
                  </span>
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed bg-[#151823] border border-[#262938] rounded-xl p-3">
                  Only give this 4-digit PIN or let the courier scan this QR{' '}
                  <strong>AFTER</strong> inspecting your package. Entering it releases escrow
                  immediately.
                </p>
              </div>

              {isPinLocked && (
                <div className="p-3 rounded-xl bg-[#E11D48]/15 border border-[#E11D48]/40 text-[11px] font-semibold text-rose-200">
                  Rider keypad locked after 3 wrong PIN tries. Use &ldquo;Confirm Delivery
                  Manually&rdquo; below once you inspect the package.
                </div>
              )}

              {effectiveDispatchToken && onOpenRiderPortal && !isDelivered && (
                <button
                  type="button"
                  onClick={() => onOpenRiderPortal(effectiveDispatchToken)}
                  className="w-full py-2.5 px-4 rounded-full bg-[#151823] hover:bg-[#1B1F2E] border border-[#262938] font-mono text-[11px] font-semibold text-slate-200 inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Truck className="w-3.5 h-3.5 text-[#818CF8]" />
                  <span>Preview Rider Drop-Off Link (/dispatch/{effectiveDispatchToken})</span>
                </button>
              )}
            </section>
          )}

          {/* Mbite Escrow Vault & Manual Fallback Controls */}
          <section
            aria-label="Mbite Escrow Actions"
            className="bg-white dark:bg-[#151823] rounded-[20px] border border-[#E5E7EB] dark:border-[#262938] p-6 space-y-5 shadow-xs"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl border border-[#4635F5]/25 bg-[#EEF0FF] dark:bg-[#4635F5]/15 flex items-center justify-center text-[#4635F5] dark:text-[#818CF8] shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold tracking-tight text-[#0E1015] dark:text-white">
                  Mbite Escrow Vault
                </h2>
                <p className="text-xs text-[#4B5563] dark:text-slate-400 mt-0.5 leading-relaxed">
                  {order.escrowProtected
                    ? 'Funds stay safely locked in Mbite’s central settlement vault until delivery PIN verification or manual release.'
                    : 'Direct WhatsApp transfer checkout without Escrow Vault hold.'}
                </p>
              </div>
            </div>

            {isEscrowActive && (
              <div className="space-y-4 pt-4 border-t border-[#E5E7EB] dark:border-[#262938]">
                <div className="p-4 rounded-2xl border border-[#4635F5]/25 bg-lifi-routing-wash space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#4B5563] dark:text-slate-400 font-medium">Locked Principal</span>
                    <span className="font-mono font-bold text-[#0E1015] dark:text-white text-base tabular-nums">
                      {formatCurrency(order.totalAmount, currency)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between font-mono text-[11px] text-[#4B5563] dark:text-slate-400">
                    <span>Vault ID: {order.vaultId || `VLT-${order.orderRef}`}</span>
                    <span className="text-[#10B981] font-semibold">
                      {isInTransit ? '[ IN_TRANSIT ]' : '[ ESCROW_FUNDED ]'}
                    </span>
                  </div>
                  {effectiveNibssRef && (
                    <div className="pt-2 border-t border-[#4635F5]/15 font-mono text-[10px] text-[#4B5563] dark:text-slate-400">
                      Settlement Ref: {effectiveNibssRef}
                    </div>
                  )}
                </div>

                <div className="space-y-2.5">
                  <button
                    type="button"
                    data-testid="confirm-delivery-manually-btn"
                    onClick={() => onConfirmDeliveryRelease(order.id)}
                    className="w-full py-3 px-5 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
                    <span>Confirm Delivery Manually</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsDisputeModalOpen(true)}
                    className="w-full py-2.5 px-4 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#0E1015] hover:bg-[#E11D48]/[0.05] hover:border-[#E11D48]/30 hover:text-[#E11D48] text-[#4B5563] dark:text-slate-300 text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    <span>Open Dispute &amp; Freeze Escrow</span>
                  </button>
                </div>
              </div>
            )}

            {isDelivered && (
              <div
                data-testid="escrow-deal-room-settled-preview"
                className="p-4 rounded-2xl border border-[#A7F3D0] dark:border-[#10B981]/30 bg-[#ECFDF5]/60 dark:bg-[#10B981]/10 space-y-2.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2 font-bold text-[#0E1015] dark:text-white">
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
                    <span>Delivered &amp; Released</span>
                  </span>
                  <span className="font-mono text-[10px] font-semibold text-[#10B981]">
                    [ SETTLED_RELEASED ]
                  </span>
                </div>
                <p className="text-[#4B5563] dark:text-slate-400 leading-relaxed">
                  {order.escrowProtected
                    ? `Escrow Vault released held principal to ${storeName}${
                        liveServerDispatch?.deliveredAt || order.escrowReleasedAt
                          ? ` on ${liveServerDispatch?.deliveredAt || order.escrowReleasedAt}`
                          : ''
                      }.`
                    : 'Payment verified and order marked delivered.'}
                </p>
                {order.escrowProtected && (
                  <div className="pt-2 border-t border-[#10B981]/20 space-y-1 font-mono text-[11px]">
                    <div className="text-[10px] uppercase font-bold text-[#4B5563] dark:text-slate-400">
                      Settled Payout Destination
                    </div>
                    <div
                      data-testid="deal-room-payout-destination"
                      className="font-bold text-[#0E1015] dark:text-white break-words"
                    >
                      {escrowDeal?.payoutDestinationSummary ||
                        formatVerifiedPayoutDestinationSummary({
                          vendor,
                          currency,
                          collectionRail: escrowDeal?.collectionRail,
                        }).summary}
                    </div>
                    <div className="text-[10px] text-[#059669] dark:text-[#10B981] font-semibold">
                      Transfer Ref:{' '}
                      {escrowDeal?.payoutTransferRef ||
                        effectiveNibssRef ||
                        `NIBSS-SET-${order.orderRef}`}
                    </div>
                  </div>
                )}
              </div>
            )}

            {isRefunded && (
              <div className="p-4 rounded-2xl border border-[#C7D2FE] dark:border-[#4635F5]/30 bg-[#EEF0FF] dark:bg-[#4635F5]/10 space-y-1.5 text-xs">
                <div className="flex items-center justify-between gap-2 font-bold text-[#0E1015] dark:text-white">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-[#4635F5] dark:text-[#818CF8]" />
                    <span>Refunded from Escrow Vault</span>
                  </span>
                  <span className="font-mono text-[10px] font-semibold text-[#4635F5] dark:text-[#818CF8]">
                    [ REFUNDED ]
                  </span>
                </div>
                <p className="text-[#4B5563] dark:text-slate-300 leading-relaxed">
                  Mbite Arbitration ruled in favor of the buyer and refunded the held principal
                  from the Escrow Vault.
                </p>
              </div>
            )}

            {isDisputed && (
              <div className="p-4 rounded-2xl border border-[#FECDD3] dark:border-[#E11D48]/30 bg-[#FFF1F2] dark:bg-[#E11D48]/10 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-1.5 font-bold text-[#0E1015] dark:text-white">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4 text-[#E11D48]" />
                    <span>Dispute Open — Vault Frozen</span>
                  </span>
                  <span className="font-mono text-[10px] font-semibold text-[#E11D48]">
                    [ FROZEN ]
                  </span>
                </div>
                <div className="text-[#4B5563] dark:text-slate-300 space-y-1">
                  <div>
                    <span className="font-semibold">Reason:</span>{' '}
                    {order.escrowDisputeReason || 'Delivery inspection requested'}
                  </div>
                  {order.escrowDisputeEvidence && (
                    <div>
                      <span className="font-semibold">Evidence:</span>{' '}
                      {order.escrowDisputeEvidence}
                    </div>
                  )}
                  {order.escrowDisputeAttachmentName && (
                    <div className="font-mono text-[11px]">
                      Attachment: {order.escrowDisputeAttachmentName}
                    </div>
                  )}
                  {order.escrowDisputedAt && (
                    <div className="font-mono text-[11px] text-[#E11D48]">
                      Logged {order.escrowDisputedAt} · Support Ticket Active
                    </div>
                  )}
                </div>
              </div>
            )}

            {!order.escrowProtected && !isDelivered && !isDisputed && !isRefunded && (
              <div className="p-4 rounded-2xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] space-y-1.5 text-xs">
                <div className="font-bold text-[#0E1015] dark:text-white">
                  Pending WhatsApp Transfer Verification
                </div>
                <p className="text-[#4B5563] dark:text-slate-400 leading-relaxed">
                  Share your payment receipt directly with {storeName} on WhatsApp so the merchant
                  can confirm payment and dispatch your order.
                </p>
              </div>
            )}
          </section>

          {/* Verified Merchant Settlement Details */}
          {vendor && (
            <section
              aria-label="Verified Storefront Details"
              className="bg-white dark:bg-[#151823] rounded-[20px] border border-[#E5E7EB] dark:border-[#262938] p-6 space-y-3 text-xs shadow-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-[#0E1015] dark:text-white inline-flex items-center gap-1.5">
                  <Store className="w-3.5 h-3.5 text-[#4B5563] dark:text-slate-400" />
                  <span>{vendor.storeName}</span>
                </span>
                <span className="font-mono text-[10px] font-semibold text-[#10B981]">
                  {vendor.kycStatus === 'verified' ? '[ KYC VERIFIED ]' : '[ PENDING KYC ]'}
                </span>
              </div>
              <div className="p-3.5 rounded-2xl bg-[#F8F9FC] dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938] space-y-1 font-mono text-[11px] text-[#4B5563] dark:text-slate-400">
                <div>
                  Bank: <strong className="text-[#0E1015] dark:text-white">{vendor.bankDetails.bankName}</strong>
                </div>
                <div>
                  Account:{' '}
                  <strong className="text-[#0E1015] dark:text-white">{vendor.bankDetails.accountNumber}</strong>
                </div>
                <div>Name: {vendor.bankDetails.accountName}</div>
                <div>WhatsApp: {vendor.whatsappPhone}</div>
              </div>
            </section>
          )}
        </div>
      </main>

      {/* Open Dispute Modal */}
      {isDisputeModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Open Dispute / Report Issue"
          className="fixed inset-0 z-50 bg-[#0E1015]/45 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div className="bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] shadow-2xl max-w-lg w-full overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E5E7EB] dark:border-[#262938] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <ShieldAlert className="w-4 h-4 text-[#E11D48]" />
                <div>
                  <span className="font-mono text-[10px] text-[#E11D48] font-semibold block">
                    Escrow Dispute Resolution · {order.orderRef}
                  </span>
                  <h3 className="text-sm font-bold text-[#0E1015] dark:text-white">Open Dispute</h3>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close dispute modal"
                onClick={() => setIsDisputeModalOpen(false)}
                className="w-8 h-8 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] hover:border-[#4635F5] text-[#4B5563] dark:text-slate-400 flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleDisputeSubmit} className="p-6 space-y-4 text-xs">
              <p className="text-[#4B5563] dark:text-slate-400 leading-relaxed">
                Opening a dispute immediately freezes{' '}
                <span className="font-mono font-semibold text-[#0E1015] dark:text-white">
                  {formatCurrency(order.totalAmount, currency)}
                </span>{' '}
                in Mbite&apos;s Central Escrow Vault while our Trust &amp; Safety team reviews your
                claim.
              </p>

              <div>
                <label
                  htmlFor="mbite-dispute-reason"
                  className="block font-semibold text-[#0E1015] dark:text-white mb-1.5"
                >
                  Dispute Reason *
                </label>
                <select
                  id="mbite-dispute-reason"
                  value={disputeReason}
                  onChange={(e) => setDisputeReason(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:border-[#4635F5] text-[#0E1015] dark:text-white font-medium"
                >
                  {MBITE_DISPUTE_REASONS.map((reason) => (
                    <option key={reason} value={reason}>
                      {reason}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="mbite-dispute-evidence"
                  className="block font-semibold text-[#0E1015] dark:text-white mb-1.5"
                >
                  Evidence &amp; Detailed Explanation *
                </label>
                <textarea
                  id="mbite-dispute-evidence"
                  rows={3}
                  required
                  value={disputeEvidence}
                  onChange={(e) => {
                    setDisputeEvidence(e.target.value);
                    if (disputeFormError) setDisputeFormError(null);
                  }}
                  placeholder="Describe what happened and reference any courier waybill, unboxing video, or chat details..."
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:border-[#4635F5] text-[#0E1015] dark:text-white"
                />
              </div>

              <div>
                <label
                  htmlFor="mbite-dispute-file"
                  className="block font-semibold text-[#0E1015] dark:text-white mb-1.5"
                >
                  Attach Evidence Photo / Receipt (Optional)
                </label>
                <label
                  htmlFor="mbite-dispute-file"
                  className="flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-dashed border-[#C7D2FE] dark:border-[#4635F5]/40 bg-[#F8F9FC] dark:bg-[#0E1015] hover:bg-[#EEF0FF]/60 dark:hover:bg-[#1B1F2E] cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2 text-[#4B5563] dark:text-slate-300 font-medium truncate">
                    <Upload className="w-4 h-4 text-[#4635F5] dark:text-[#818CF8] shrink-0" />
                    <span className="truncate">
                      {disputeAttachmentName || 'Upload photo, screenshot, or waybill PDF'}
                    </span>
                  </span>
                  <input
                    id="mbite-dispute-file"
                    type="file"
                    accept="image/*,.pdf"
                    onChange={(e) => setDisputeAttachmentName(e.target.files?.[0]?.name)}
                    className="sr-only"
                  />
                  <span className="font-mono text-[10px] font-semibold text-[#4635F5] dark:text-[#818CF8] uppercase shrink-0 ml-2">
                    Browse
                  </span>
                </label>
              </div>

              {disputeFormError && (
                <div className="p-2.5 rounded-xl bg-[#FFF1F2] dark:bg-[#E11D48]/15 border border-[#FECDD3] dark:border-[#E11D48]/30 text-[#E11D48]">
                  {disputeFormError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#E5E7EB] dark:border-[#262938]">
                <button
                  type="button"
                  onClick={() => setIsDisputeModalOpen(false)}
                  className="px-4 py-2.5 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#0E1015] hover:border-[#4635F5] text-[#4B5563] dark:text-slate-300 font-semibold cursor-pointer transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-full bg-[#E11D48] hover:bg-rose-700 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>Submit Dispute &amp; Freeze Escrow</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
