import React, { useState } from 'react';
import {
  MBITE_DISPUTE_REASONS,
  StandaloneMbiteOrder,
  StandaloneMbiteVendor,
  getMbiteOrderTrackingBadge,
} from '../../utils/standaloneMbiteLogic';
import { formatCurrency } from '../../utils/currency';
import {
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  Lock,
  MessageSquare,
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
}) => {
  const [chatDraft, setChatDraft] = useState('');
  const [isDisputeModalOpen, setIsDisputeModalOpen] = useState(false);
  const [disputeReason, setDisputeReason] = useState<string>(MBITE_DISPUTE_REASONS[0]);
  const [disputeEvidence, setDisputeEvidence] = useState('');
  const [disputeAttachmentName, setDisputeAttachmentName] = useState<string | undefined>(undefined);
  const [disputeFormError, setDisputeFormError] = useState<string | null>(null);
  const [fallbackLookup, setFallbackLookup] = useState('');

  if (!order) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex flex-col items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-2xl border border-[#E2E8F0] p-7 space-y-5 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-slate-100 border border-[#E2E8F0] flex items-center justify-center text-slate-700 shrink-0">
              <Search className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base font-extrabold text-slate-900">Order Reference Not Found</h1>
              <p className="font-mono text-xs text-slate-500">
                Requested ID: #{requestedOrderId || 'UNKNOWN'}
              </p>
            </div>
          </div>

          <p className="text-xs text-slate-600 leading-relaxed">
            We could not locate that Mbite order in this browser session. Enter a valid Order
            Number (such as <span className="font-mono font-bold text-slate-800">MB-89402</span>)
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
              className="flex-1 px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white font-mono text-xs text-slate-900 uppercase"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-extrabold cursor-pointer"
            >
              Find
            </button>
          </form>

          <button
            type="button"
            onClick={() => onNavigateToStore('zara-luxe-lagos')}
            className="w-full py-2.5 px-4 rounded-lg border border-[#E2E8F0] bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Mbite Storefront</span>
          </button>
        </div>
      </div>
    );
  }

  const storeName = vendor?.storeName || order.vendorSlug;
  const currency = order.currency || vendor?.currency || 'NGN';
  const statusInfo = getMbiteOrderTrackingBadge(order);
  const isEscrowActive =
    Boolean(order.escrowProtected) &&
    (order.paymentStatus === 'escrow_held' || order.paymentStatus === 'escrow_funded') &&
    order.escrowStatus !== 'released' &&
    order.escrowStatus !== 'disputed' &&
    order.escrowStatus !== 'escrow_frozen' &&
    order.escrowStatus !== 'refunded';
  const isDisputed = statusInfo.statusKey === 'disputed';
  const isDelivered = statusInfo.statusKey === 'delivered';
  const isRefunded = statusInfo.statusKey === 'refunded';

  const statusBadgeClasses =
    statusInfo.statusKey === 'delivered'
      ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
      : statusInfo.statusKey === 'refunded'
      ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
      : statusInfo.statusKey === 'disputed'
      ? 'bg-rose-500/20 border-rose-400/50 text-rose-200'
      : statusInfo.statusKey === 'dispatched'
      ? 'bg-sky-500/20 border-sky-400/40 text-sky-200'
      : statusInfo.statusKey === 'escrow_secured'
      ? 'bg-amber-500/20 border-amber-400/45 text-amber-200'
      : 'bg-amber-500/20 border-amber-400/40 text-amber-200';

  const StatusIcon =
    statusInfo.statusKey === 'delivered'
      ? CheckCircle2
      : statusInfo.statusKey === 'disputed'
      ? ShieldAlert
      : statusInfo.statusKey === 'dispatched'
      ? Truck
      : Lock;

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
  const stepDispatchedDone =
    statusInfo.statusKey === 'dispatched' || statusInfo.statusKey === 'delivered';
  const stepDeliveredDone = statusInfo.statusKey === 'delivered';

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 pb-16">
      {/* Top Tracking Header */}
      <header className="bg-[#0F172A] text-white border-b border-slate-800 px-4 sm:px-6 py-4">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => onNavigateToStore(order.vendorSlug)}
              className="w-9 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 flex items-center justify-center text-slate-200 cursor-pointer shrink-0"
              aria-label="Return to storefront"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 text-sm sm:text-base font-extrabold text-white truncate">
                  <Store className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="truncate">{storeName}</span>
                </span>
                <span className="text-slate-500" aria-hidden="true">
                  /
                </span>
                <h1 className="font-mono text-sm sm:text-base font-extrabold text-emerald-300 tracking-tight tabular-nums">
                  #{order.orderRef}
                </h1>
                <span
                  data-testid="order-live-status-badge"
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded border font-mono text-[11px] font-bold ${statusBadgeClasses}`}
                >
                  <StatusIcon className="w-3.5 h-3.5" />
                  <span>{statusInfo.label}</span>
                </span>
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Mbite Order Tracking &amp; Escrow Resolution Portal · Buyer:{' '}
                <span className="text-slate-200 font-semibold">{order.buyerName}</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {order.whatsappUrl && (
              <a
                href={order.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open WhatsApp Order Chat</span>
              </a>
            )}
            <button
              type="button"
              onClick={() => onNavigateToStore(order.vendorSlug)}
              className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              Back to Storefront
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Grid */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 7 Columns: Live Timeline + Itemized Receipt + Order-Locked Chat */}
        <div className="lg:col-span-7 space-y-6">
          {/* Live Status & Shipment Milestone Card */}
          <section
            aria-label="Live Shipment Status"
            className="bg-white rounded-xl border border-[#E2E8F0] p-5 sm:p-6 space-y-5"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500 font-bold">
                  Live Fulfillment &amp; Vault State
                </div>
                <h2 className="text-lg font-extrabold text-slate-900 mt-0.5">
                  {statusInfo.label}
                </h2>
                <p className="text-xs text-slate-600 mt-1">{statusInfo.description}</p>
              </div>
              {(order.trackingWaybill || order.dispatchReceiptRef) && (
                <div className="px-3 py-2 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-right space-y-0.5">
                  <span className="text-[10px] font-mono uppercase text-slate-500 block">
                    {order.courierName || 'Courier Waybill'}
                  </span>
                  {order.trackingWaybill && (
                    <span className="font-mono text-xs font-bold text-slate-900 tabular-nums block">
                      {order.trackingWaybill}
                    </span>
                  )}
                  {order.dispatchReceiptRef && (
                    <span className="font-mono text-[10px] text-slate-500 block">
                      Receipt: {order.dispatchReceiptRef}
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* 3-Step Horizontal Milestone Tracker */}
            <div className="grid grid-cols-3 gap-3 pt-2 border-t border-[#E2E8F0]">
              <div className="space-y-1.5">
                <div
                  className={`h-1.5 rounded-full ${
                    isDisputed ? 'bg-amber-400' : stepEscrowDone ? 'bg-emerald-600' : 'bg-slate-200'
                  }`}
                />
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                  <Lock className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>{order.escrowProtected ? 'Escrow Secured' : 'Order Logged'}</span>
                </div>
                <p className="text-[11px] text-slate-500">
                  {new Date(order.createdAt).toLocaleDateString()}
                </p>
              </div>

              <div className="space-y-1.5">
                <div
                  className={`h-1.5 rounded-full ${
                    isDisputed
                      ? 'bg-rose-500'
                      : stepDispatchedDone
                      ? 'bg-emerald-600'
                      : 'bg-slate-200'
                  }`}
                />
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                  <Truck
                    className={`w-3.5 h-3.5 shrink-0 ${
                      stepDispatchedDone ? 'text-emerald-600' : 'text-slate-400'
                    }`}
                  />
                  <span>{isDisputed ? 'Dispute Frozen' : 'Dispatched'}</span>
                </div>
                <p className="text-[11px] text-slate-500">
                  {order.dispatchedAt || (stepDispatchedDone ? 'In transit' : 'Awaiting dispatch')}
                </p>
              </div>

              <div className="space-y-1.5">
                <div
                  className={`h-1.5 rounded-full ${
                    stepDeliveredDone ? 'bg-emerald-600' : 'bg-slate-200'
                  }`}
                />
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                  <PackageCheck
                    className={`w-3.5 h-3.5 shrink-0 ${
                      stepDeliveredDone ? 'text-emerald-600' : 'text-slate-400'
                    }`}
                  />
                  <span>Delivered</span>
                </div>
                <p className="text-[11px] text-slate-500">
                  {order.escrowReleasedAt || (stepDeliveredDone ? 'Settled' : 'Pending confirmation')}
                </p>
              </div>
            </div>

            {/* Order Items & Breakdown */}
            <div className="pt-4 border-t border-[#E2E8F0] space-y-3">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                Order Items &amp; Payment Breakdown
              </h3>
              <div className="divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-lg bg-[#F8FAFC]">
                {order.items.map((item, idx) => (
                  <div
                    key={`${item.product.id}-${idx}`}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={item.product.imageUrl}
                        alt={item.product.name}
                        referrerPolicy="no-referrer"
                        className="w-10 h-10 rounded-lg object-cover border border-[#E2E8F0] bg-white shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 truncate">{item.product.name}</div>
                        <div className="font-mono text-[11px] text-slate-500">
                          Qty: {item.quantity} · SKU: {item.product.sku}
                        </div>
                      </div>
                    </div>
                    <div className="font-mono font-bold text-slate-900 tabular-nums shrink-0">
                      {formatCurrency(item.product.price * item.quantity, currency)}
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-1">
                <div className="p-3 rounded-lg border border-[#E2E8F0] bg-white space-y-1">
                  <div className="font-bold text-slate-500 text-[11px] uppercase">
                    Delivery Destination
                  </div>
                  <div className="font-semibold text-slate-900">{order.deliveryAddress}</div>
                  <div className="font-mono text-[11px] text-slate-500">
                    {order.deliveryZoneName || 'Standard Delivery'} · {order.buyerPhone}
                  </div>
                </div>

                <div className="p-3 rounded-lg border border-[#E2E8F0] bg-white space-y-1">
                  <div className="font-bold text-slate-500 text-[11px] uppercase">
                    Payment &amp; Escrow Summary
                  </div>
                  <div className="flex items-center justify-between text-slate-600">
                    <span>Method</span>
                    <span className="font-semibold text-slate-900">
                      {order.paymentMethod || 'Direct Bank Transfer'}
                    </span>
                  </div>
                  {order.escrowProtected && (
                    <div className="flex items-center justify-between text-indigo-700 font-semibold">
                      <span>Mbite Escrow Fee (1%)</span>
                      <span className="font-mono tabular-nums">
                        {formatCurrency(order.escrowFee || 0, currency)}
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between pt-1 border-t border-[#E2E8F0] font-extrabold text-slate-900">
                    <span>Total Order Value</span>
                    <span className="font-mono text-sm tabular-nums">
                      {formatCurrency(order.totalAmount, currency)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Order-Locked Chat Box */}
          <section
            aria-label="Order-Locked Buyer and Vendor Chat"
            className="bg-white rounded-xl border border-[#E2E8F0] overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <MessageSquare className="w-4 h-4 text-emerald-600 shrink-0" />
                <div>
                  <h2 className="text-sm font-extrabold text-slate-900">
                    Order-Locked Chat Thread
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    End-to-end record between buyer &amp; {storeName} locked to{' '}
                    <span className="font-mono font-bold text-slate-700">#{order.orderRef}</span>
                  </p>
                </div>
              </div>
              <span className="font-mono text-[10px] font-bold uppercase text-slate-500">
                {messages.length} {messages.length === 1 ? 'Message' : 'Messages'}
              </span>
            </div>

            <div className="p-5 space-y-3 bg-[#F8FAFC] max-h-80 overflow-y-auto">
              {messages.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500">
                  No messages yet for #{order.orderRef}. Ask the vendor for courier updates or
                  share delivery instructions below.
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
                        className={`max-w-[85%] rounded-xl px-3.5 py-2.5 text-xs border ${
                          isSystem
                            ? 'bg-slate-100 border-[#E2E8F0] text-slate-700 text-center w-full'
                            : isBuyer
                            ? 'bg-[#0F172A] border-[#0F172A] text-white'
                            : 'bg-white border-[#E2E8F0] text-slate-800'
                        }`}
                      >
                        <div
                          className={`flex items-center gap-2 text-[10px] font-mono mb-1 ${
                            isBuyer ? 'text-emerald-300' : 'text-slate-500'
                          }`}
                        >
                          <span className="font-bold uppercase">{msg.senderName}</span>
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
              className="p-4 bg-white border-t border-[#E2E8F0] flex items-center gap-2.5"
            >
              <input
                type="text"
                aria-label="Message vendor about this order"
                value={chatDraft}
                onChange={(e) => setChatDraft(e.target.value)}
                placeholder={`Message ${storeName} about #${order.orderRef}...`}
                className="flex-1 px-3.5 py-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white text-xs text-slate-900"
              />
              <button
                type="submit"
                disabled={!chatDraft.trim()}
                className="px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Send Message</span>
              </button>
            </form>
          </section>
        </div>

        {/* Right 5 Columns: Escrow Actions Card + Verified Vendor Trust Info */}
        <div className="lg:col-span-5 space-y-6">
          <section
            aria-label="Mbite Escrow Actions"
            className="bg-white rounded-xl border border-[#E2E8F0] p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-700 shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm font-extrabold text-slate-900">
                  Mbite Escrow Buyer Protection
                </h2>
                <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                  {order.escrowProtected
                    ? 'Your payment is protected in Mbite’s neutral settlement vault until you confirm delivery.'
                    : 'Direct WhatsApp transfer checkout without Escrow Vault hold.'}
                </p>
              </div>
            </div>

            {isEscrowActive && (
              <div className="space-y-3 pt-2 border-t border-[#E2E8F0]">
                <div className="p-3.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600 font-semibold">Protected Vault Balance</span>
                    <span className="font-mono font-extrabold text-slate-900 text-sm tabular-nums">
                      {formatCurrency(order.totalAmount, currency)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between font-mono text-[10px] text-slate-500">
                    <span>Smart Vault ID: {order.vaultId || `VLT-${order.orderRef}`}</span>
                    <span>
                      Status:{' '}
                      {order.paymentStatus === 'escrow_funded' || order.escrowStatus === 'escrow_funded'
                        ? 'escrow_funded'
                        : 'escrow_held'}
                    </span>
                  </div>
                  {(order.transferReceiptRef || order.escrowProofAttachmentName) && (
                    <div className="pt-1.5 border-t border-[#E2E8F0] font-mono text-[10px] text-indigo-800 space-y-0.5">
                      {order.transferReceiptRef && (
                        <div>Payment Ref: {order.transferReceiptRef}</div>
                      )}
                      {order.escrowProofAttachmentName && (
                        <div>Proof Uploaded: {order.escrowProofAttachmentName}</div>
                      )}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => onConfirmDeliveryRelease(order.id)}
                  className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer transition"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Confirm Delivery &amp; Release Funds</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsDisputeModalOpen(true)}
                  className="w-full py-2.5 px-4 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-800 text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer transition"
                >
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span>Open Dispute / Report Issue</span>
                </button>
              </div>
            )}

            {isDelivered && (
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1.5 text-xs">
                <div className="flex items-center justify-between gap-2 font-extrabold text-emerald-900">
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>Settled / Completed</span>
                  </span>
                  <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-emerald-100 border border-emerald-300 text-emerald-900">
                    RELEASED
                  </span>
                </div>
                <p className="text-emerald-800 leading-relaxed">
                  {order.escrowProtected
                    ? `Smart Vault released held principal to ${storeName}${
                        order.escrowReleasedAt ? ` on ${order.escrowReleasedAt}` : ''
                      }.`
                    : 'Payment verified and order marked Settled / Completed.'}
                </p>
              </div>
            )}

            {isRefunded && (
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 space-y-1.5 text-xs">
                <div className="flex items-center justify-between gap-2 font-extrabold text-amber-950">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-amber-700" />
                    <span>Refunded to Buyer (From Smart Vault)</span>
                  </span>
                  <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-amber-100 border border-amber-300 text-amber-900 uppercase">
                    refunded
                  </span>
                </div>
                <p className="text-amber-900 leading-relaxed">
                  Mbite Super Admin Arbitration Desk ruled in favor of the buyer and refunded the held principal from the Escrow Smart Vault.
                </p>
              </div>
            )}

            {isDisputed && (
              <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-1.5 font-extrabold text-rose-900">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4 text-rose-600" />
                    <span>Dispute Opened — Escrow Payout Frozen</span>
                  </span>
                  <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-rose-100 border border-rose-300 text-rose-900">
                    escrow_frozen
                  </span>
                </div>
                <div className="text-rose-800 space-y-1">
                  <div>
                    <span className="font-bold">Reason:</span>{' '}
                    {order.escrowDisputeReason || 'Delivery inspection requested'}
                  </div>
                  {order.escrowDisputeEvidence && (
                    <div>
                      <span className="font-bold">Evidence Notes:</span>{' '}
                      {order.escrowDisputeEvidence}
                    </div>
                  )}
                  {order.escrowDisputeAttachmentName && (
                    <div className="font-mono text-[11px]">
                      Attachment: {order.escrowDisputeAttachmentName}
                    </div>
                  )}
                  {order.escrowDisputedAt && (
                    <div className="font-mono text-[11px] text-rose-700">
                      Logged: {order.escrowDisputedAt} · Formal Support Ticket Opened
                    </div>
                  )}
                </div>
              </div>
            )}

            {!order.escrowProtected && !isDelivered && !isDisputed && !isRefunded && (
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 space-y-2 text-xs">
                <div className="font-extrabold text-amber-900">
                  Pending WhatsApp Transfer Verification
                </div>
                <p className="text-amber-800 leading-relaxed">
                  Send your transfer receipt directly to {storeName} on WhatsApp so the merchant
                  can confirm payment and dispatch your items.
                </p>
              </div>
            )}
          </section>

          {/* Verified Vendor Settlement Details Card */}
          {vendor && (
            <section
              aria-label="Verified Storefront Details"
              className="bg-white rounded-xl border border-[#E2E8F0] p-5 space-y-3 text-xs"
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900">{vendor.storeName}</span>
                <span className="font-mono text-[10px] font-bold text-emerald-700 uppercase">
                  {vendor.kycStatus === 'verified' ? 'KYC Verified Vendor' : 'Pending KYC'}
                </span>
              </div>
              <div className="p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] space-y-1 font-mono text-[11px] text-slate-700">
                <div>
                  Bank: <strong className="text-slate-900">{vendor.bankDetails.bankName}</strong>
                </div>
                <div>
                  Account:{' '}
                  <strong className="text-slate-900">{vendor.bankDetails.accountNumber}</strong>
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
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-2xl max-w-lg w-full overflow-hidden">
            <div className="px-5 py-4 bg-[#0F172A] text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <ShieldAlert className="w-5 h-5 text-rose-400" />
                <div>
                  <span className="font-mono text-[10px] uppercase text-rose-300 font-bold block">
                    Escrow Dispute Resolution · #{order.orderRef}
                  </span>
                  <h3 className="text-sm font-extrabold">Open Dispute / Report Issue</h3>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close dispute modal"
                onClick={() => setIsDisputeModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleDisputeSubmit} className="p-5 space-y-4 text-xs">
              <p className="text-slate-600 leading-relaxed">
                Opening a dispute immediately freezes{' '}
                <span className="font-mono font-bold text-slate-900">
                  {formatCurrency(order.totalAmount, currency)}
                </span>{' '}
                in Mbite’s Escrow Vault while our Trust &amp; Safety team investigates your claim.
              </p>

              <div>
                <label htmlFor="mbite-dispute-reason" className="block font-bold text-slate-800 mb-1.5">
                  Dispute Reason *
                </label>
                <select
                  id="mbite-dispute-reason"
                  value={disputeReason}
                  onChange={(e) => setDisputeReason(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white text-slate-900 font-semibold"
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
                  className="block font-bold text-slate-800 mb-1.5"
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
                  placeholder="Describe what happened and reference any courier waybill, unboxing video, or WhatsApp chat details..."
                  className="w-full px-3 py-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white text-slate-900"
                />
              </div>

              <div>
                <label
                  htmlFor="mbite-dispute-file"
                  className="block font-bold text-slate-800 mb-1.5"
                >
                  Attach Evidence Photo / Receipt (Optional)
                </label>
                <label
                  htmlFor="mbite-dispute-file"
                  className="flex items-center justify-between px-3.5 py-2.5 rounded-lg border border-dashed border-slate-300 bg-[#F8FAFC] hover:bg-slate-100 cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2 text-slate-700 font-medium truncate">
                    <Upload className="w-4 h-4 text-slate-500 shrink-0" />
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
                  <span className="font-mono text-[10px] font-bold text-slate-500 uppercase shrink-0 ml-2">
                    Browse
                  </span>
                </label>
              </div>

              {disputeFormError && (
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800">
                  {disputeFormError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setIsDisputeModalOpen(false)}
                  className="px-4 py-2.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-slate-50 text-slate-700 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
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
