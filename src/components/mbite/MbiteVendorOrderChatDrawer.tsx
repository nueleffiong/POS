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
      className="fixed inset-0 z-50 bg-[#0E1015]/60 backdrop-blur-xs flex items-center justify-end"
    >
      <div className="bg-white dark:bg-[#151823] w-full max-w-xl h-full sm:h-[92vh] sm:my-auto sm:mr-4 sm:rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] shadow-2xl flex flex-col overflow-hidden">
        {/* Top Header */}
        <div className="px-5 py-4 bg-lifi-routing-wash border-b border-[#E5E7EB] dark:border-[#262938] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#EEF0FF] dark:bg-[#4635F5]/15 border border-[#C7D2FE] dark:border-[#4635F5]/30 flex items-center justify-center text-[#4635F5] dark:text-[#818CF8] shrink-0">
              <MessageSquare className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-mono text-sm font-extrabold text-[#0E1015] dark:text-white tracking-tight tabular-nums">
                  #{order.orderRef}
                </h2>
                <span className="text-[#4B5563] dark:text-slate-500" aria-hidden="true">
                  ·
                </span>
                <span className="text-xs font-bold text-[#4635F5] dark:text-[#818CF8]">{statusInfo.label}</span>
              </div>
              <p className="text-[11px] text-[#4B5563] dark:text-slate-400 truncate">
                {order.buyerName} · <span className="font-mono">{order.buyerPhone}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onOpenBuyerPortal(order.orderRef)}
              className="px-3.5 py-1.5 rounded-full bg-white dark:bg-[#151823] hover:bg-[#F8F9FC] dark:hover:bg-[#1B1F2E] border border-[#E5E7EB] dark:border-[#262938] text-[#0E1015] dark:text-white text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5 text-[#10B981]" />
              <span>Buyer Portal</span>
            </button>
            <button
              type="button"
              aria-label="Close order chat"
              onClick={onClose}
              className="p-1.5 rounded-full text-[#4B5563] dark:text-slate-300 hover:bg-white/70 dark:hover:bg-[#1B1F2E] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Order Context & Dispatch Tracking Strip */}
        <div className="px-5 py-3.5 bg-[#F8F9FC] dark:bg-[#0E1015] border-b border-[#E5E7EB] dark:border-[#262938] space-y-2.5 text-xs shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-[#0E1015] dark:text-slate-200 font-semibold truncate max-w-[70%]">
              {order.items.map((i) => `${i.product.name} (x${i.quantity})`).join(', ')}
            </div>
            <div className="font-mono font-extrabold text-[#0E1015] dark:text-white tabular-nums">
              {formatCurrency(order.totalAmount, currency)}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#4B5563] dark:text-slate-400">
            <span className="truncate">Delivery: {order.deliveryAddress}</span>
            {order.trackingWaybill && (
              <span className="inline-flex items-center gap-1 font-mono font-semibold text-[#0E1015] dark:text-slate-200">
                <Truck className="w-3 h-3 text-[#4635F5] dark:text-[#818CF8]" />
                <span>Waybill: {order.trackingWaybill}</span>
              </span>
            )}
            {order.escrowProtected && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#EEF0FF] dark:bg-[#4635F5]/15 border border-[#C7D2FE] dark:border-[#4635F5]/30 font-mono text-[10px] font-bold text-[#4635F5] dark:text-[#818CF8]">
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
              className="p-2.5 rounded-[14px] bg-white dark:bg-[#151823] border border-[#E5E7EB] dark:border-[#262938] grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
            >
              <input
                type="text"
                aria-label="Courier or Rider Name"
                value={courierDraft}
                onChange={(e) => setCourierDraft(e.target.value)}
                placeholder="Courier / Rider Name"
                className="sm:col-span-4 px-2.5 py-1.5 rounded-lg border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] text-[11px] text-[#0E1015] dark:text-white"
              />
              <input
                type="text"
                aria-label="Tracking Waybill Number"
                value={waybillDraft}
                onChange={(e) => setWaybillDraft(e.target.value)}
                placeholder="Waybill # (e.g. GIGL-89402)"
                className="sm:col-span-4 px-2.5 py-1.5 rounded-lg border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] font-mono text-[11px] text-[#0E1015] dark:text-white uppercase"
              />
              <input
                type="text"
                aria-label="Dispatch Receipt Reference"
                value={receiptDraft}
                onChange={(e) => setReceiptDraft(e.target.value)}
                placeholder="Receipt Ref (Optional)"
                className="sm:col-span-2 px-2.5 py-1.5 rounded-lg border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] font-mono text-[11px] text-[#0E1015] dark:text-white uppercase"
              />
              <button
                type="submit"
                disabled={!waybillDraft.trim()}
                className="sm:col-span-2 px-3 py-1.5 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] disabled:opacity-40 text-white text-[11px] font-bold cursor-pointer whitespace-nowrap"
              >
                Log Waybill
              </button>
            </form>
          )}

          {(order.escrowStatus === 'disputed' || order.escrowStatus === 'escrow_frozen') && (
            <div className="p-2.5 rounded-xl bg-[#FFF1F2] dark:bg-[#E11D48]/15 border border-[#FECDD3] dark:border-[#E11D48]/30 text-[#E11D48] text-[11px] space-y-1">
              <div className="flex items-center gap-1.5 font-extrabold">
                <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                <span>Dispute Open (escrow_frozen): {order.escrowDisputeReason || 'Inspection requested'}</span>
              </div>
              {order.escrowDisputeEvidence && (
                <p className="text-[#9F1239] dark:text-rose-200 leading-relaxed">{order.escrowDisputeEvidence}</p>
              )}
              {order.escrowDisputeAttachmentName && (
                <p className="font-mono text-[10px] text-[#9F1239] dark:text-rose-300">
                  Evidence Attachment: {order.escrowDisputeAttachmentName}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Order-Locked Chat Thread */}
        <div
          aria-label="Vendor Order-Locked Chat Messages"
          className="flex-1 overflow-y-auto p-5 space-y-3 bg-[#F8F9FC] dark:bg-[#0E1015]"
        >
          {messages.length === 0 ? (
            <div className="py-12 text-center text-xs text-[#4B5563] dark:text-slate-400 max-w-sm mx-auto leading-relaxed">
              No messages yet for <span className="font-mono font-bold text-[#0E1015] dark:text-white">#{order.orderRef}</span>.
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
                    className={`max-w-[85%] rounded-[18px] px-3.5 py-2.5 text-xs border ${
                      isSystem
                        ? 'bg-[#EEF0FF] dark:bg-[#4635F5]/10 border-[#C7D2FE] dark:border-[#4635F5]/30 text-[#4B5563] dark:text-slate-300 text-center w-full'
                        : isVendor
                        ? 'bg-[#4635F5] border-[#4635F5] text-white'
                        : 'bg-white dark:bg-[#151823] border-[#E5E7EB] dark:border-[#262938] text-[#0E1015] dark:text-white'
                    }`}
                  >
                    <div
                      className={`flex items-center gap-2 text-[10px] font-mono mb-1 ${
                        isVendor ? 'text-indigo-200' : 'text-[#4B5563] dark:text-slate-400'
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
          className="p-4 bg-white dark:bg-[#151823] border-t border-[#E5E7EB] dark:border-[#262938] flex items-center gap-2.5 shrink-0"
        >
          <input
            type="text"
            aria-label="Reply to customer about this order"
            value={replyDraft}
            onChange={(e) => setReplyDraft(e.target.value)}
            placeholder={`Reply to ${order.buyerName} on #${order.orderRef}...`}
            className="flex-1 px-4 py-2.5 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] text-xs text-[#0E1015] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#4635F5]"
          />
          <button
            type="submit"
            disabled={!replyDraft.trim()}
            className="px-5 py-2.5 rounded-full bg-[#10B981] hover:bg-[#059669] disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Send Reply</span>
          </button>
        </form>
      </div>
    </div>
  );
};
