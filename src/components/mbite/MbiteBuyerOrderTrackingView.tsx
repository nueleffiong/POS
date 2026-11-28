import React, { useEffect, useState } from 'react';
import {
  MBITE_DISPUTE_REASONS,
  StandaloneMbiteOrder,
  StandaloneMbiteVendor,
  convertMbiteAmount,
  getMbiteOrderTrackingBadge,
} from '../../utils/standaloneMbiteLogic';
import { formatCurrency } from '../../utils/currency';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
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

interface MbiteBuyerOrderTrackingViewProps {
  order: StandaloneMbiteOrder | null;
  vendor: StandaloneMbiteVendor | null;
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
  const [liveServerOrder, setLiveServerOrder] = useState<any | null>(null);
  const [liveServerDispatch, setLiveServerDispatch] = useState<any | null>(null);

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
      <div className="min-h-screen bg-spatial-dots-16 text-[#09090B] flex flex-col items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-2xl border border-[#E4E4E7] p-7 space-y-5 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] flex items-center justify-center text-[#09090B] shrink-0">
              <Search className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-[#09090B]">
                Order Reference Not Found
              </h1>
              <p className="font-mono text-xs text-zinc-500">
                Requested ID: #{requestedOrderId || 'UNKNOWN'}
              </p>
            </div>
          </div>

          <p className="text-xs text-zinc-600 leading-relaxed">
            We could not locate that Mbite order in this browser session. Enter a valid Order
            Reference (such as <span className="font-mono font-semibold text-[#09090B]">MB-89402</span>)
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
              placeholder="e.g. MB-89402"
              className="flex-1 px-3 py-2 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] focus:bg-white focus:outline-none focus:border-[#09090B] font-mono text-xs text-[#09090B] uppercase"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold cursor-pointer tactile-btn-shadow"
            >
              Find
            </button>
          </form>

          <button
            type="button"
            onClick={() => onNavigateToStore('zara-luxe-lagos')}
            className="w-full py-2.5 px-4 rounded-lg border border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] text-[#09090B] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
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
    ? 'text-[#2563EB]'
    : order.escrowProtected
    ? 'text-[#10B981]'
    : 'text-zinc-600';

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

  return (
    <div className="min-h-screen bg-spatial-dots-16 text-[#09090B] pb-20">
      {/* Floating Glass Spatial Capsule Header */}
      <div className="sticky top-3 z-30 px-4 sm:px-6 pt-3">
        <header className="max-w-6xl mx-auto rounded-full bg-white/85 backdrop-blur-md border border-[#E4E4E7] px-4 sm:px-5 py-2.5 shadow-sm flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => onNavigateToStore(order.vendorSlug)}
              className="w-8 h-8 rounded-full border border-[#E4E4E7] bg-[#F7F7F5] hover:bg-zinc-200/70 flex items-center justify-center text-[#09090B] cursor-pointer shrink-0 transition-colors"
              aria-label="Return to storefront"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>

            <div className="flex items-center gap-2.5 min-w-0">
              <span className="text-sm font-bold tracking-tight text-[#09090B] truncate whitespace-nowrap">
                {storeName}
              </span>
              <span className="text-zinc-300 shrink-0" aria-hidden="true">
                /
              </span>
              <h1 className="font-mono text-xs sm:text-sm font-semibold text-[#09090B] tabular-nums whitespace-nowrap shrink-0">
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
                className="px-3.5 py-1.5 rounded-full border border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] text-[#09090B] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5 text-[#10B981]" />
                <span className="hidden sm:inline">WhatsApp Order</span>
                <span className="sm:hidden">WhatsApp</span>
              </a>
            )}
            <button
              type="button"
              onClick={() => onNavigateToStore(order.vendorSlug)}
              className="px-3.5 py-1.5 rounded-full bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors tactile-btn-shadow"
            >
              Back to Store
            </button>
          </div>
        </header>
      </div>

      {/* Main Spatial Content Grid */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 7 Columns: Status Timeline + Gift Note + Receipt + Audit Trail + Chat */}
        <div className="lg:col-span-7 space-y-6">
          {/* Spatial Status Timeline & Receipt Card */}
          <section
            aria-label="Live Shipment Status"
            className="bg-white rounded-2xl border border-[#E4E4E7] p-6 space-y-6 shadow-xs"
          >
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
              <div className="space-y-1.5 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-zinc-500">
                  <span>Order {order.orderRef}</span>
                  <span aria-hidden="true">·</span>
                  <span className={`font-bold ${statusTextColor}`}>{liveBadgeText}</span>
                </div>
                <h2 className="text-xl font-bold tracking-tight text-[#09090B]">
                  {isDelivered
                    ? 'Delivered & Escrow Released'
                    : isInTransit
                    ? 'Rider In Transit with Package'
                    : isDisputed
                    ? 'Escrow Frozen — Dispute Under Review'
                    : 'Escrow Funded via Instant Transfer'}
                </h2>
                <p className="text-xs text-zinc-500 leading-relaxed">
                  {statusInfo.description}
                </p>
              </div>

              {effectiveNibssRef && (
                <div className="px-3.5 py-2.5 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] sm:text-right space-y-0.5 shrink-0">
                  <span className="font-mono text-[10px] text-[#10B981] font-bold uppercase block">
                    VERIFIED SETTLEMENT SESSION
                  </span>
                  <span
                    data-testid="order-nibss-session-ref"
                    className="font-mono text-[11px] font-bold text-[#09090B] tabular-nums block"
                  >
                    {effectiveNibssRef}
                  </span>
                  {order.virtualAccountNumber && (
                    <span className="font-mono text-[10px] text-zinc-500 block">
                      VA: {order.virtualAccountNumber}
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Cobalt Diaspora Gift Card Banner if Gift Order */}
            {order.isGift && (
              <div
                data-testid="order-gift-card-summary"
                className="p-4 rounded-xl border border-[#2563EB]/30 bg-[#2563EB]/[0.04] space-y-2 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-bold text-[#09090B]">
                    <Gift className="w-4 h-4 text-[#2563EB]" />
                    <span>Diaspora Gift Delivery</span>
                  </span>
                  <span className="font-mono text-[10px] font-bold uppercase text-[#2563EB]">
                    PIN ROUTING: {order.pinRouting === 'payer' ? 'PAYER (SURPRISE)' : 'RECIPIENT'}
                  </span>
                </div>
                {order.giftNote && (
                  <p className="italic text-[#09090B] bg-white px-3 py-2 rounded-lg border border-[#2563EB]/20">
                    &ldquo;{order.giftNote}&rdquo;
                  </p>
                )}
                <div className="font-mono text-[10px] text-zinc-600 flex flex-wrap gap-x-4 gap-y-1">
                  <span>From: {order.payerName || order.buyerName}</span>
                  <span>To: {order.recipientName || order.buyerName}</span>
                </div>
              </div>
            )}

            {/* Step-by-Step Fulfillment Progress Bar (Zero Amber/Gold) */}
            <div className="grid grid-cols-3 gap-4 pt-5 border-t border-[#E4E4E7]">
              <div className="space-y-2">
                <div
                  className={`h-1.5 rounded-full transition-colors ${
                    isDisputed ? 'bg-[#E11D48]' : stepEscrowDone ? 'bg-[#10B981]' : 'bg-zinc-200'
                  }`}
                />
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#09090B]">
                  <Lock className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
                  <span className="truncate">Escrow Funded</span>
                </div>
                <p className="font-mono text-[11px] text-zinc-500 tabular-nums">
                  {new Date(order.createdAt).toLocaleDateString()}
                </p>
              </div>

              <div className="space-y-2">
                <div
                  className={`h-1.5 rounded-full transition-colors ${
                    isDisputed
                      ? 'bg-[#E11D48]'
                      : stepDispatchedDone
                      ? 'bg-[#2563EB]'
                      : 'bg-zinc-200'
                  }`}
                />
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#09090B]">
                  <Truck
                    className={`w-3.5 h-3.5 shrink-0 ${
                      stepDispatchedDone ? 'text-[#2563EB]' : 'text-zinc-400'
                    }`}
                  />
                  <span className="truncate">
                    {isDisputed ? 'Dispute Frozen' : 'In Transit'}
                  </span>
                </div>
                <p className="font-mono text-[11px] text-zinc-500 truncate">
                  {liveServerDispatch?.pickedUpAt ||
                    order.riderDispatch?.pickedUpAt ||
                    order.dispatchedAt ||
                    (stepDispatchedDone ? 'Picked up by rider' : 'Awaiting rider')}
                </p>
              </div>

              <div className="space-y-2">
                <div
                  className={`h-1.5 rounded-full transition-colors ${
                    stepDeliveredDone ? 'bg-[#10B981]' : 'bg-zinc-200'
                  }`}
                />
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#09090B]">
                  <PackageCheck
                    className={`w-3.5 h-3.5 shrink-0 ${
                      stepDeliveredDone ? 'text-[#10B981]' : 'text-zinc-400'
                    }`}
                  />
                  <span className="truncate">PIN Released</span>
                </div>
                <p className="font-mono text-[11px] text-zinc-500 truncate">
                  {liveServerDispatch?.deliveredAt ||
                    order.escrowReleasedAt ||
                    (stepDeliveredDone ? 'Settled' : 'Awaiting PIN')}
                </p>
              </div>
            </div>

            {/* Itemized Receipt & Breakdown */}
            <div className="pt-5 border-t border-[#E4E4E7] space-y-3">
              <h3 className="text-xs font-bold text-[#09090B]">
                Order Items &amp; Settlement Breakdown
              </h3>
              <div className="divide-y divide-[#E4E4E7] border border-[#E4E4E7] rounded-xl bg-[#F7F7F5]/60">
                {order.items.map((item, idx) => (
                  <div
                    key={`${item.product.id}-${idx}`}
                    className="px-4 py-3 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-12 rounded-lg border border-[#E4E4E7] bg-white overflow-hidden shrink-0 flex items-center justify-center">
                        {item.product.imageUrl ? (
                          <img
                            src={item.product.imageUrl}
                            alt={item.product.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Package className="w-4 h-4 text-zinc-400" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="font-semibold text-[#09090B] truncate">
                          {item.product.name}
                        </div>
                        <div className="font-mono text-[11px] text-zinc-500">
                          {item.product.sku} · Qty {item.quantity}
                        </div>
                      </div>
                    </div>
                    <div className="font-mono font-semibold text-[#09090B] tabular-nums shrink-0">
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
                <div className="p-3.5 rounded-xl border border-[#E4E4E7] bg-white space-y-1">
                  <div className="font-mono text-[10px] text-zinc-500 uppercase">
                    Delivery Destination
                  </div>
                  <div className="font-semibold text-[#09090B]">
                    {order.isGift && order.recipientAddress
                      ? order.recipientAddress
                      : order.deliveryAddress}
                  </div>
                  <div className="font-mono text-[11px] text-zinc-500">
                    {order.isGift && order.recipientName
                      ? `${order.recipientName} · ${order.recipientPhone}`
                      : `${order.deliveryZoneName || 'Standard Delivery'} · ${order.buyerPhone}`}
                  </div>
                </div>

                <div className="p-3.5 rounded-xl border border-[#E4E4E7] bg-white space-y-1.5">
                  <div className="font-mono text-[10px] text-zinc-500 uppercase">
                    Payment &amp; Escrow Summary
                  </div>
                  <div className="flex items-center justify-between text-zinc-600">
                    <span>Rail</span>
                    <span className="font-semibold text-[#09090B]">
                      {order.virtualAccountBank || order.paymentMethod || 'Instant Bank Transfer'}
                    </span>
                  </div>
                  {order.escrowProtected && (
                    <div className="flex items-center justify-between text-[#2563EB] font-semibold">
                      <span>Escrow Vault Fee (1%)</span>
                      <span className="font-mono tabular-nums">
                        {formatCurrency(order.escrowFee || 0, currency)}
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between pt-1.5 border-t border-[#E4E4E7] font-bold text-[#09090B]">
                    <span>Total Order Value</span>
                    <span className="font-mono text-sm tabular-nums">
                      {formatCurrency(order.totalAmount, currency)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Live Fulfillment Audit Trail (Monospace Timestamped Log) */}
          <section
            aria-label="Live Fulfillment Audit Trail"
            data-testid="live-fulfillment-audit-trail"
            className="bg-white rounded-2xl border border-[#E4E4E7] p-6 space-y-4 shadow-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#2563EB]" />
                <h2 className="text-sm font-bold tracking-tight text-[#09090B]">
                  Live Fulfillment Audit Trail
                </h2>
              </div>
              <span className="font-mono text-[10px] uppercase text-zinc-500">
                IMMUTABLE LEDGER
              </span>
            </div>

            <div className="space-y-2.5">
              {effectiveAuditTrail.length === 0 ? (
                <div className="p-3.5 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] font-mono text-[11px] text-zinc-500">
                  {new Date(order.createdAt).toISOString().replace('T', ' ').slice(0, 19)} ·
                  ORDER_INITIALIZED · {order.orderRef}
                </div>
              ) : (
                effectiveAuditTrail.map((entry: any) => {
                  const dotClass =
                    entry.tone === 'mint'
                      ? 'bg-[#10B981]'
                      : entry.tone === 'cobalt'
                      ? 'bg-[#2563EB]'
                      : entry.tone === 'crimson'
                      ? 'bg-[#E11D48]'
                      : 'bg-[#09090B]';
                  return (
                    <div
                      key={entry.id}
                      className="p-3 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] flex items-start gap-3"
                    >
                      <span className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${dotClass}`} />
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px]">
                          <span className="font-bold text-[#09090B] uppercase">
                            {entry.event}
                          </span>
                          <span className="text-zinc-500 tabular-nums">{entry.timestamp}</span>
                        </div>
                        <p className="text-xs text-zinc-700 leading-relaxed">{entry.detail}</p>
                        <div className="font-mono text-[10px] text-zinc-500">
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
            className="bg-white rounded-2xl border border-[#E4E4E7] overflow-hidden shadow-xs"
          >
            <div className="px-6 py-4 border-b border-[#E4E4E7] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <MessageSquare className="w-4 h-4 text-[#09090B] shrink-0" />
                <div className="min-w-0">
                  <h2 className="text-sm font-bold tracking-tight text-[#09090B]">
                    Order-Locked Chat Thread
                  </h2>
                  <p className="text-[11px] text-zinc-500 truncate">
                    Encrypted record between you &amp; {storeName} ·{' '}
                    <span className="font-mono font-semibold text-[#09090B]">{order.orderRef}</span>
                  </p>
                </div>
              </div>
              <span className="font-mono text-[11px] text-zinc-500 shrink-0 tabular-nums">
                {messages.length} {messages.length === 1 ? 'msg' : 'msgs'}
              </span>
            </div>

            <div className="p-5 space-y-3 bg-[#F7F7F5] max-h-80 overflow-y-auto">
              {messages.length === 0 ? (
                <div className="py-8 text-center text-xs text-zinc-500">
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
                            ? 'bg-white border-[#E4E4E7] text-zinc-600 text-center w-full'
                            : isBuyer
                            ? 'bg-[#09090B] border-[#09090B] text-white'
                            : 'bg-white border-[#E4E4E7] text-[#09090B]'
                        }`}
                      >
                        <div
                          className={`flex items-center gap-2 text-[10px] font-mono mb-1 ${
                            isBuyer ? 'text-zinc-400' : 'text-zinc-500'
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
              className="p-4 bg-white border-t border-[#E4E4E7] flex items-center gap-2.5"
            >
              <input
                type="text"
                aria-label="Message vendor about this order"
                value={chatDraft}
                onChange={(e) => setChatDraft(e.target.value)}
                placeholder={`Message ${storeName} about ${order.orderRef}...`}
                className="flex-1 px-3.5 py-2.5 rounded-xl border border-[#E4E4E7] bg-[#F7F7F5] focus:bg-white focus:outline-none focus:border-[#09090B] text-xs text-[#09090B]"
              />
              <button
                type="submit"
                disabled={!chatDraft.trim()}
                className="px-4 py-2.5 rounded-xl bg-[#09090B] hover:bg-zinc-800 disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors tactile-btn-shadow"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Send</span>
              </button>
            </form>
          </section>
        </div>

        {/* Right 5 Columns: High-Contrast Obsidian 4-Digit Delivery PIN Card + Escrow Vault Actions */}
        <div className="lg:col-span-5 space-y-6">
          {/* High-Contrast Obsidian 4-Digit Delivery PIN Card */}
          {order.escrowProtected && effectivePin && (
            <section
              aria-label="4-Digit Delivery PIN"
              data-testid="buyer-delivery-pin-card"
              className="bg-[#09090B] text-white rounded-2xl border border-zinc-800 p-6 space-y-4 shadow-sm"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-[#10B981]" />
                  <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                    4-DIGIT DELIVERY PIN
                  </span>
                </div>
                <button
                  type="button"
                  data-testid="toggle-reveal-pin-btn"
                  onClick={() => setIsPinRevealed((prev) => !prev)}
                  className="px-2.5 py-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 font-mono text-[10px] font-bold text-white inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  {isPinRevealed ? (
                    <>
                      <EyeOff className="w-3 h-3 text-zinc-400" />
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

              <div className="py-4 px-3 rounded-xl bg-zinc-950 border border-zinc-800 text-center">
                <div
                  data-testid="buyer-pin-value"
                  className="font-mono text-4xl font-extrabold tracking-[0.45em] pl-[0.45em] text-white tabular-nums select-all"
                >
                  {isPinRevealed ? effectivePin : '••••'}
                </div>
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between font-mono text-[10px] text-zinc-400">
                  <span>ROUTED TO</span>
                  <span className="text-zinc-200 font-semibold truncate max-w-[230px]">
                    {effectivePinDeliveredTo}
                  </span>
                </div>
                <p className="text-[11px] text-zinc-300 leading-relaxed bg-zinc-900/90 border border-zinc-800 rounded-xl p-3">
                  Only give this 4-digit PIN to the bike rider <strong>AFTER</strong> inspecting
                  your package. Entering this PIN releases escrow immediately.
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
                  className="w-full py-2.5 px-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 font-mono text-[11px] font-semibold text-zinc-200 inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Truck className="w-3.5 h-3.5 text-[#2563EB]" />
                  <span>Preview Rider Drop-Off Link (/dispatch/{effectiveDispatchToken})</span>
                </button>
              )}
            </section>
          )}

          {/* Mbite Escrow Vault & Manual Fallback Controls */}
          <section
            aria-label="Mbite Escrow Actions"
            className="bg-white rounded-2xl border border-[#E4E4E7] p-6 space-y-5 shadow-xs"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl border border-[#2563EB]/25 bg-[#2563EB]/[0.05] flex items-center justify-center text-[#2563EB] shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold tracking-tight text-[#09090B]">
                  Mbite Escrow Vault
                </h2>
                <p className="text-xs text-zinc-500 mt-0.5 leading-relaxed">
                  {order.escrowProtected
                    ? 'Funds stay safely locked in Mbite’s central settlement vault until delivery PIN verification or manual release.'
                    : 'Direct WhatsApp transfer checkout without Escrow Vault hold.'}
                </p>
              </div>
            </div>

            {isEscrowActive && (
              <div className="space-y-4 pt-4 border-t border-[#E4E4E7]">
                <div className="p-4 rounded-xl border border-[#2563EB]/30 bg-[#2563EB]/[0.03] space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-zinc-600 font-medium">Locked Principal</span>
                    <span className="font-mono font-bold text-[#09090B] text-base tabular-nums">
                      {formatCurrency(order.totalAmount, currency)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between font-mono text-[11px] text-zinc-500">
                    <span>Vault ID: {order.vaultId || `VLT-${order.orderRef}`}</span>
                    <span className="text-[#10B981] font-semibold">
                      {isInTransit ? '[ IN_TRANSIT ]' : '[ ESCROW_FUNDED ]'}
                    </span>
                  </div>
                  {effectiveNibssRef && (
                    <div className="pt-2 border-t border-[#2563EB]/15 font-mono text-[10px] text-zinc-600">
                      Settlement Ref: {effectiveNibssRef}
                    </div>
                  )}
                </div>

                <div className="space-y-2.5">
                  <button
                    type="button"
                    data-testid="confirm-delivery-manually-btn"
                    onClick={() => onConfirmDeliveryRelease(order.id)}
                    className="w-full py-3 px-4 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors tactile-btn-shadow"
                  >
                    <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
                    <span>Confirm Delivery Manually</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsDisputeModalOpen(true)}
                    className="w-full py-2.5 px-4 rounded-xl border border-[#E4E4E7] bg-white hover:bg-[#E11D48]/[0.05] hover:border-[#E11D48]/30 hover:text-[#E11D48] text-zinc-700 text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    <span>⚠ Open Dispute</span>
                  </button>
                </div>
              </div>
            )}

            {isDelivered && (
              <div className="p-4 rounded-xl border border-[#10B981]/30 bg-[#10B981]/[0.05] space-y-1.5 text-xs">
                <div className="flex items-center justify-between gap-2 font-bold text-[#09090B]">
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
                    <span>Delivered &amp; Released</span>
                  </span>
                  <span className="font-mono text-[10px] font-semibold text-[#10B981]">
                    [ SETTLED ]
                  </span>
                </div>
                <p className="text-zinc-600 leading-relaxed">
                  {order.escrowProtected
                    ? `Escrow Vault released held principal to ${storeName}${
                        liveServerDispatch?.deliveredAt || order.escrowReleasedAt
                          ? ` on ${liveServerDispatch?.deliveredAt || order.escrowReleasedAt}`
                          : ''
                      }.`
                    : 'Payment verified and order marked delivered.'}
                </p>
              </div>
            )}

            {isRefunded && (
              <div className="p-4 rounded-xl border border-[#2563EB]/30 bg-[#2563EB]/[0.04] space-y-1.5 text-xs">
                <div className="flex items-center justify-between gap-2 font-bold text-[#09090B]">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-[#2563EB]" />
                    <span>Refunded from Escrow Vault</span>
                  </span>
                  <span className="font-mono text-[10px] font-semibold text-[#2563EB]">
                    [ REFUNDED ]
                  </span>
                </div>
                <p className="text-zinc-700 leading-relaxed">
                  Mbite Arbitration ruled in favor of the buyer and refunded the held principal
                  from the Escrow Vault.
                </p>
              </div>
            )}

            {isDisputed && (
              <div className="p-4 rounded-xl border border-[#E11D48]/30 bg-[#E11D48]/[0.05] space-y-2 text-xs">
                <div className="flex items-center justify-between gap-1.5 font-bold text-[#09090B]">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4 text-[#E11D48]" />
                    <span>Dispute Open — Vault Frozen</span>
                  </span>
                  <span className="font-mono text-[10px] font-semibold text-[#E11D48]">
                    [ FROZEN ]
                  </span>
                </div>
                <div className="text-zinc-800 space-y-1">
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
              <div className="p-4 rounded-xl border border-[#E4E4E7] bg-[#F7F7F5] space-y-1.5 text-xs">
                <div className="font-bold text-[#09090B]">
                  Pending WhatsApp Transfer Verification
                </div>
                <p className="text-zinc-600 leading-relaxed">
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
              className="bg-white rounded-2xl border border-[#E4E4E7] p-6 space-y-3 text-xs shadow-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-[#09090B] inline-flex items-center gap-1.5">
                  <Store className="w-3.5 h-3.5 text-zinc-500" />
                  <span>{vendor.storeName}</span>
                </span>
                <span className="font-mono text-[10px] font-semibold text-[#10B981]">
                  {vendor.kycStatus === 'verified' ? '[ KYC VERIFIED ]' : '[ PENDING KYC ]'}
                </span>
              </div>
              <div className="p-3.5 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] space-y-1 font-mono text-[11px] text-zinc-600">
                <div>
                  Bank: <strong className="text-[#09090B]">{vendor.bankDetails.bankName}</strong>
                </div>
                <div>
                  Account:{' '}
                  <strong className="text-[#09090B]">{vendor.bankDetails.accountNumber}</strong>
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
          className="fixed inset-0 z-50 bg-[#09090B]/50 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl border border-[#E4E4E7] shadow-2xl max-w-lg w-full overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E4E4E7] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <ShieldAlert className="w-4 h-4 text-[#E11D48]" />
                <div>
                  <span className="font-mono text-[10px] text-[#E11D48] font-semibold block">
                    Escrow Dispute Resolution · {order.orderRef}
                  </span>
                  <h3 className="text-sm font-bold text-[#09090B]">Open Dispute</h3>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close dispute modal"
                onClick={() => setIsDisputeModalOpen(false)}
                className="w-8 h-8 rounded-full border border-[#E4E4E7] bg-[#F7F7F5] hover:bg-zinc-200/70 text-zinc-600 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleDisputeSubmit} className="p-6 space-y-4 text-xs">
              <p className="text-zinc-600 leading-relaxed">
                Opening a dispute immediately freezes{' '}
                <span className="font-mono font-semibold text-[#09090B]">
                  {formatCurrency(order.totalAmount, currency)}
                </span>{' '}
                in Mbite&apos;s Central Escrow Vault while our Trust &amp; Safety team reviews your
                claim.
              </p>

              <div>
                <label
                  htmlFor="mbite-dispute-reason"
                  className="block font-semibold text-[#09090B] mb-1.5"
                >
                  Dispute Reason *
                </label>
                <select
                  id="mbite-dispute-reason"
                  value={disputeReason}
                  onChange={(e) => setDisputeReason(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] focus:bg-white focus:outline-none focus:border-[#09090B] text-[#09090B] font-medium"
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
                  className="block font-semibold text-[#09090B] mb-1.5"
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
                  className="w-full px-3 py-2.5 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] focus:bg-white focus:outline-none focus:border-[#09090B] text-[#09090B]"
                />
              </div>

              <div>
                <label
                  htmlFor="mbite-dispute-file"
                  className="block font-semibold text-[#09090B] mb-1.5"
                >
                  Attach Evidence Photo / Receipt (Optional)
                </label>
                <label
                  htmlFor="mbite-dispute-file"
                  className="flex items-center justify-between px-3.5 py-2.5 rounded-lg border border-dashed border-zinc-300 bg-[#F7F7F5] hover:bg-zinc-100 cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2 text-zinc-700 font-medium truncate">
                    <Upload className="w-4 h-4 text-zinc-500 shrink-0" />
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
                  <span className="font-mono text-[10px] font-semibold text-zinc-500 uppercase shrink-0 ml-2">
                    Browse
                  </span>
                </label>
              </div>

              {disputeFormError && (
                <div className="p-2.5 rounded-lg bg-[#E11D48]/10 border border-[#E11D48]/30 text-[#E11D48]">
                  {disputeFormError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#E4E4E7]">
                <button
                  type="button"
                  onClick={() => setIsDisputeModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] text-zinc-700 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2.5 rounded-xl bg-[#E11D48] hover:bg-rose-700 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer tactile-btn-shadow"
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
