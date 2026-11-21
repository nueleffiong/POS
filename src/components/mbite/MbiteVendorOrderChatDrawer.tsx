import React, { useState, useEffect, useRef } from 'react';
import {
  StandaloneMbiteOrder,
  StandaloneMbiteVendor,
  getMbiteOrderTrackingBadge,
} from '../../utils/standaloneMbiteLogic';
import { formatCurrency } from '../../utils/currency';
import {
  ExternalLink,
  Lock,
  MessageSquare,
  Send,
  ShieldAlert,
  Truck,
  X,
} from 'lucide-react';

interface MbiteVendorOrderChatDrawerProps {
  order: StandaloneMbiteOrder | null;
  vendor: StandaloneMbiteVendor;
  onClose: () => void;
  onSendVendorReply: (orderId: string, body: string) => void;
  onLogDispatchTelemetry?: (params: {
    orderId: string;
    courierName: string;
    trackingWaybill: string;
    dispatchReceiptRef?: string;
  }) => void;
  onOpenBuyerPortal: (orderRef: string) => void;
}

export const MbiteVendorOrderChatDrawer: React.FC<MbiteVendorOrderChatDrawerProps> = ({
  order,
  vendor,
  onClose,
  onSendVendorReply,
  onLogDispatchTelemetry,
  onOpenBuyerPortal,
}) => {
  const [replyDraft, setReplyDraft] = useState('');
  const [courierDraft, setCourierDraft] = useState('');
  const [waybillDraft, setWaybillDraft] = useState('');
  const [receiptDraft, setReceiptDraft] = useState('');
  const threadEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setReplyDraft('');
    setCourierDraft(order?.courierName || 'GIG Logistics Express');
    setWaybillDraft(order?.trackingWaybill || '');
    setReceiptDraft(order?.dispatchReceiptRef || '');
  }, [order?.id, order?.courierName, order?.trackingWaybill, order?.dispatchReceiptRef]);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [order?.orderMessages?.length]);

  if (!order) return null;

  const currency = order.currency || vendor.currency || 'NGN';
  const statusInfo = getMbiteOrderTrackingBadge(order);
  const messages = order.orderMessages || [];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyDraft.trim()) return;
    onSendVendorReply(order.id, replyDraft);
    setReplyDraft('');
  };

  const handleDispatchLogSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!waybillDraft.trim() || !onLogDispatchTelemetry) return;
    onLogDispatchTelemetry({
      orderId: order.id,
      courierName: courierDraft.trim() || 'Express Rider',
      trackingWaybill: waybillDraft.trim(),
      dispatchReceiptRef: receiptDraft.trim() || undefined,
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Order-Locked Chat for #${order.orderRef}`}
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-end"
    >
      <div className="bg-white w-full max-w-xl h-full sm:h-[92vh] sm:my-auto sm:mr-4 sm:rounded-2xl border border-[#E2E8F0] shadow-2xl flex flex-col overflow-hidden">
        {/* Top Header */}
        <div className="px-5 py-4 bg-[#0F172A] text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-emerald-600/20 border border-emerald-500/40 flex items-center justify-center text-emerald-300 shrink-0">
              <MessageSquare className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-mono text-sm font-extrabold text-white tracking-tight tabular-nums">
                  #{order.orderRef}
                </h2>
                <span className="text-slate-500" aria-hidden="true">
                  ·
                </span>
                <span className="text-xs font-bold text-amber-300">{statusInfo.label}</span>
              </div>
              <p className="text-[11px] text-slate-300 truncate">
                {order.buyerName} · <span className="font-mono">{order.buyerPhone}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onOpenBuyerPortal(order.orderRef)}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5 text-emerald-400" />
              <span>Buyer Portal</span>
            </button>
            <button
              type="button"
              aria-label="Close order chat"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Order Context & Dispatch Telemetry Strip */}
        <div className="px-5 py-3.5 bg-[#F8FAFC] border-b border-[#E2E8F0] space-y-2.5 text-xs shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-slate-700 font-semibold truncate max-w-[70%]">
              {order.items.map((i) => `${i.product.name} (x${i.quantity})`).join(', ')}
            </div>
            <div className="font-mono font-extrabold text-slate-900 tabular-nums">
              {formatCurrency(order.totalAmount, currency)}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
            <span className="truncate">Delivery: {order.deliveryAddress}</span>
            {order.trackingWaybill && (
              <span className="inline-flex items-center gap-1 font-mono font-semibold text-slate-700">
                <Truck className="w-3 h-3 text-slate-500" />
                <span>Waybill: {order.trackingWaybill}</span>
              </span>
            )}
            {order.escrowProtected && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 border border-amber-300 font-mono text-[10px] font-bold text-amber-800">
                <Lock className="w-3 h-3" />
                <span>
                  {order.paymentStatus === 'escrow_held'
                    ? 'Secured in Escrow'
                    : order.escrowStatus === 'released'
                    ? 'Settled / Completed'
                    : order.escrowStatus === 'refunded'
                    ? 'Refunded'
                    : 'escrow_frozen'}
                </span>
              </span>
            )}
          </div>

          {onLogDispatchTelemetry && (
            <form
              onSubmit={handleDispatchLogSubmit}
              className="p-2.5 rounded-lg bg-white border border-[#E2E8F0] grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
            >
              <input
                type="text"
                aria-label="Courier or Rider Name"
                value={courierDraft}
                onChange={(e) => setCourierDraft(e.target.value)}
                placeholder="Courier / Rider Name"
                className="sm:col-span-4 px-2.5 py-1.5 rounded border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white text-[11px] text-slate-900"
              />
              <input
                type="text"
                aria-label="Tracking Waybill Number"
                value={waybillDraft}
                onChange={(e) => setWaybillDraft(e.target.value)}
                placeholder="Waybill # (e.g. GIGL-89402)"
                className="sm:col-span-4 px-2.5 py-1.5 rounded border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white font-mono text-[11px] text-slate-900 uppercase"
              />
              <input
                type="text"
                aria-label="Dispatch Receipt Reference"
                value={receiptDraft}
                onChange={(e) => setReceiptDraft(e.target.value)}
                placeholder="Receipt Ref (Optional)"
                className="sm:col-span-2 px-2.5 py-1.5 rounded border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white font-mono text-[11px] text-slate-900 uppercase"
              />
              <button
                type="submit"
                disabled={!waybillDraft.trim()}
                className="sm:col-span-2 px-2.5 py-1.5 rounded bg-[#0F172A] hover:bg-slate-800 disabled:opacity-40 text-white text-[11px] font-bold cursor-pointer whitespace-nowrap"
              >
                Log Waybill
              </button>
            </form>
          )}

          {(order.escrowStatus === 'disputed' || order.escrowStatus === 'escrow_frozen') && (
            <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-900 text-[11px] space-y-1">
              <div className="flex items-center gap-1.5 font-extrabold">
                <ShieldAlert className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                <span>Dispute Open (escrow_frozen): {order.escrowDisputeReason || 'Inspection requested'}</span>
              </div>
              {order.escrowDisputeEvidence && (
                <p className="text-rose-800 leading-relaxed">{order.escrowDisputeEvidence}</p>
              )}
              {order.escrowDisputeAttachmentName && (
                <p className="font-mono text-[10px] text-rose-700">
                  Evidence Attachment: {order.escrowDisputeAttachmentName}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Order-Locked Chat Thread */}
        <div
          aria-label="Vendor Order-Locked Chat Messages"
          className="flex-1 overflow-y-auto p-5 space-y-3 bg-[#F8FAFC]"
        >
          {messages.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">
              No messages yet for <span className="font-mono font-bold text-slate-700">#{order.orderRef}</span>.
              Send a message below to coordinate delivery, share a rider phone number, or confirm payment directly inside the buyer’s tracking portal.
            </div>
          ) : (
            messages.map((msg) => {
              const isVendor = msg.senderRole === 'vendor';
              const isSystem = msg.senderRole === 'system';
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    isSystem ? 'items-center' : isVendor ? 'items-end' : 'items-start'
                  }`}
                >
                  <div
                    className={`max-w-[85%] rounded-xl px-3.5 py-2.5 text-xs border ${
                      isSystem
                        ? 'bg-slate-100 border-[#E2E8F0] text-slate-700 text-center w-full'
                        : isVendor
                        ? 'bg-[#0F172A] border-[#0F172A] text-white'
                        : 'bg-white border-[#E2E8F0] text-slate-900'
                    }`}
                  >
                    <div
                      className={`flex items-center gap-2 text-[10px] font-mono mb-1 ${
                        isVendor ? 'text-emerald-300' : 'text-slate-500'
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
          <div ref={threadEndRef} />
        </div>

        {/* Vendor Reply Composer */}
        <form
          onSubmit={handleSubmit}
          className="p-4 bg-white border-t border-[#E2E8F0] flex items-center gap-2.5 shrink-0"
        >
          <input
            type="text"
            aria-label="Reply to customer about this order"
            value={replyDraft}
            onChange={(e) => setReplyDraft(e.target.value)}
            placeholder={`Reply to ${order.buyerName} on #${order.orderRef}...`}
            className="flex-1 px-3.5 py-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white text-xs text-slate-900"
          />
          <button
            type="submit"
            disabled={!replyDraft.trim()}
            className="px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Send Reply</span>
          </button>
        </form>
      </div>
    </div>
  );
};
