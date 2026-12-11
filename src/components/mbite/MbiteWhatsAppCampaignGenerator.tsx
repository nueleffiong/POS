import React, { useMemo, useState, useEffect } from 'react';
import {
  MbiteCampaignRecipientPayload,
  MbiteCampaignTemplateId,
  MbiteCustomerCrmProfile,
  MbiteCustomerSegment,
  MbiteMarketingCampaignLog,
  MBITE_CAMPAIGN_TEMPLATES,
  StandaloneMbiteCoupon,
  StandaloneMbiteVendor,
  generateMbiteWhatsAppCampaignPayloads,
} from '../../utils/standaloneMbiteLogic';
import {
  MessageCircle,
  Send,
  Users,
  ExternalLink,
  Copy,
  Check,
  X,
  Sparkles,
} from 'lucide-react';

interface MbiteWhatsAppCampaignGeneratorProps {
  vendor: StandaloneMbiteVendor;
  customers: MbiteCustomerCrmProfile[];
  availableCategories: string[];
  coupons: StandaloneMbiteCoupon[];
  initialTargetSegment?: 'all' | MbiteCustomerSegment;
  campaignLogs: MbiteMarketingCampaignLog[];
  onLogCampaign: (log: MbiteMarketingCampaignLog) => void;
  onNotify: (message: string) => void;
}

export const MbiteWhatsAppCampaignGenerator: React.FC<MbiteWhatsAppCampaignGeneratorProps> = ({
  vendor,
  customers,
  availableCategories,
  coupons,
  initialTargetSegment = 'all',
  campaignLogs,
  onLogCampaign,
  onNotify,
}) => {
  const [targetSegment, setTargetSegment] = useState<'all' | MbiteCustomerSegment>(
    initialTargetSegment
  );
  const [targetCategory, setTargetCategory] = useState<string>('All Categories');
  const [templateId, setTemplateId] = useState<MbiteCampaignTemplateId>('flash_sale');
  const [promoCode, setPromoCode] = useState<string>(
    coupons.find((c) => c.isActive)?.code || 'SAVE10'
  );
  const [customBody, setCustomBody] = useState<string>(MBITE_CAMPAIGN_TEMPLATES[0].defaultBody);
  const [dispatchModalPayloads, setDispatchModalPayloads] = useState<
    MbiteCampaignRecipientPayload[] | null
  >(null);
  const [dispatchedIds, setDispatchedIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    setTargetSegment(initialTargetSegment);
    if (initialTargetSegment === 'lapsed') {
      setTemplateId('we_missed_you');
      setCustomBody(MBITE_CAMPAIGN_TEMPLATES[1].defaultBody);
    }
  }, [initialTargetSegment]);

  const handleSelectTemplate = (id: MbiteCampaignTemplateId) => {
    setTemplateId(id);
    const tpl = MBITE_CAMPAIGN_TEMPLATES.find((t) => t.id === id);
    if (tpl) setCustomBody(tpl.defaultBody);
  };

  const matchedPayloads = useMemo(
    () =>
      generateMbiteWhatsAppCampaignPayloads({
        vendor,
        customers,
        targetSegment,
        targetCategory,
        templateId,
        customBody,
        promoCode,
      }),
    [vendor, customers, targetSegment, targetCategory, templateId, customBody, promoCode]
  );

  const handleLaunchCampaignModal = () => {
    if (matchedPayloads.length === 0) {
      onNotify('No customers match this segment & category filter yet.');
      return;
    }
    const tplLabel =
      MBITE_CAMPAIGN_TEMPLATES.find((t) => t.id === templateId)?.label || 'WhatsApp Campaign';
    onLogCampaign({
      id: `camp-${Date.now()}`,
      title: tplLabel,
      templateId,
      targetSegment,
      targetCategory,
      promoCode,
      recipientsCount: matchedPayloads.length,
      sentAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    });
    setDispatchedIds({});
    setDispatchModalPayloads(matchedPayloads);
    onNotify(
      `✓ Prepared "${tplLabel}" WhatsApp campaign for ${matchedPayloads.length} customer${
        matchedPayloads.length === 1 ? '' : 's'
      }`
    );
  };

  const handleCopyMessage = (customerId: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(customerId);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="bg-white dark:bg-[#151823] rounded-[20px] border border-[#E5E7EB] dark:border-[#262938] shadow-[0_1px_2px_rgba(14,16,21,0.03)] p-6 space-y-5 text-xs">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E5E7EB] dark:border-[#262938] pb-4">
        <div className="flex items-start gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#ECFDF5] dark:bg-[#10B981]/15 border border-[#A7F3D0] dark:border-[#10B981]/30 text-[#10B981] flex items-center justify-center shrink-0">
            <MessageCircle className="w-4 h-4" />
          </div>
          <div>
            <span className="font-mono text-[10px] font-bold uppercase text-[#10B981] block">
              //whatsapp_campaigns · AUTOMATED CRM RE-ENGAGEMENT
            </span>
            <h3 className="text-sm font-extrabold text-[#0E1015] dark:text-white">
              1-Click WhatsApp Broadcast Campaign Generator
            </h3>
            <p className="text-xs text-[#4B5563] dark:text-slate-400">
              Target customer segments or product categories with pre-built templates and URL-encoded WhatsApp messages.
            </p>
          </div>
        </div>

        <div className="px-3.5 py-1.5 rounded-full bg-[#F8F9FC] dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938] font-mono text-[11px] font-bold text-[#0E1015] dark:text-white inline-flex items-center gap-1.5 shrink-0">
          <Users className="w-3.5 h-3.5 text-[#10B981]" />
          <span>
            {matchedPayloads.length} Targeted Customer{matchedPayloads.length === 1 ? '' : 's'}
          </span>
        </div>
      </div>

      {/* Audience & Template Selectors */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div>
          <label
            htmlFor="mbite-campaign-segment"
            className="block font-bold text-[#0E1015] dark:text-slate-200 mb-1"
          >
            Customer Segment
          </label>
          <select
            id="mbite-campaign-segment"
            value={targetSegment}
            onChange={(e) => setTargetSegment(e.target.value as 'all' | MbiteCustomerSegment)}
            className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] font-semibold text-[#0E1015] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#4635F5]"
          >
            <option value="all">All CRM Customers ({customers.length})</option>
            <option value="active">
              Active Buyers (≤30d) ({customers.filter((c) => c.segment === 'active').length})
            </option>
            <option value="lapsed">
              Lapsed / At-Risk (&gt;30d) ({customers.filter((c) => c.segment === 'lapsed').length})
            </option>
          </select>
        </div>

        <div>
          <label
            htmlFor="mbite-campaign-category"
            className="block font-bold text-[#0E1015] dark:text-slate-200 mb-1"
          >
            Product Category Interest
          </label>
          <select
            id="mbite-campaign-category"
            value={targetCategory}
            onChange={(e) => setTargetCategory(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] font-semibold text-[#0E1015] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#4635F5]"
          >
            <option value="All Categories">All Categories</option>
            {availableCategories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="mbite-campaign-promo"
            className="block font-bold text-[#0E1015] dark:text-slate-200 mb-1"
          >
            Attached Promo Code
          </label>
          <input
            id="mbite-campaign-promo"
            type="text"
            value={promoCode}
            onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
            placeholder="SAVE10"
            className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] font-mono font-bold uppercase text-[#0E1015] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#4635F5]"
          />
        </div>
      </div>

      {/* Pre-Built Templates */}
      <div className="space-y-2">
        <div className="font-bold text-[#0E1015] dark:text-slate-200">Pre-Built Promotional Templates</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {MBITE_CAMPAIGN_TEMPLATES.map((tpl) => {
            const active = templateId === tpl.id;
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => handleSelectTemplate(tpl.id)}
                className={`p-3.5 rounded-[16px] border text-left cursor-pointer transition ${
                  active
                    ? 'border-[#4635F5] bg-[#EEF0FF]/70 dark:bg-[#4635F5]/15 ring-1 ring-[#4635F5]'
                    : 'border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] hover:bg-[#EEF0FF]/40 dark:hover:bg-[#1B1F2E]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="font-extrabold text-[#0E1015] dark:text-white">{tpl.label}</span>
                  {active && (
                    <span className="font-mono text-[10px] font-bold uppercase text-[#4635F5] dark:text-[#818CF8]">
                      SELECTED
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[#4B5563] dark:text-slate-400">{tpl.description}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Editable Message Payload */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="mbite-campaign-body" className="font-bold text-[#0E1015] dark:text-slate-200">
            Campaign Message Template
          </label>
          <span className="font-mono text-[10px] text-[#4B5563] dark:text-slate-400">
            Tokens: [Customer Name], [Store Name], [Store Link], [Category], [Promo Code]
          </span>
        </div>
        <textarea
          id="mbite-campaign-body"
          rows={3}
          value={customBody}
          onChange={(e) => setCustomBody(e.target.value)}
          className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] text-[#0E1015] dark:text-white leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#4635F5]"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="text-[11px] text-[#4B5563] dark:text-slate-400">
          {matchedPayloads.length > 0 ? (
            <span>
              Previewing for{' '}
              <strong className="text-[#0E1015] dark:text-white">{matchedPayloads[0].customer.customerName}</strong>:{' '}
              &ldquo;{matchedPayloads[0].messageText.slice(0, 90)}...&rdquo;
            </span>
          ) : (
            <span>No matching CRM buyers for the selected segment and category.</span>
          )}
        </div>

        <button
          type="button"
          onClick={handleLaunchCampaignModal}
          className="px-5 py-2.5 rounded-full bg-[#10B981] hover:bg-[#059669] text-white font-extrabold inline-flex items-center gap-2 cursor-pointer transition whitespace-nowrap shrink-0 shadow-xs"
        >
          <Send className="w-4 h-4" />
          <span>Send Targeted WhatsApp Campaign</span>
        </button>
      </div>

      {/* Campaign History */}
      {campaignLogs.length > 0 && (
        <div className="pt-4 border-t border-[#E5E7EB] dark:border-[#262938] space-y-2">
          <div className="font-bold text-[#0E1015] dark:text-slate-200">Recent Campaign Dispatches</div>
          <div className="divide-y divide-[#E5E7EB] dark:divide-[#262938] border border-[#E5E7EB] dark:border-[#262938] rounded-[16px] overflow-hidden">
            {campaignLogs.slice(0, 4).map((log) => (
              <div
                key={log.id}
                className="px-4 py-2.5 bg-[#F8F9FC] dark:bg-[#0E1015] flex flex-wrap items-center justify-between gap-2 text-[11px]"
              >
                <div className="flex items-center gap-2">
                  <Sparkles className="w-3.5 h-3.5 text-[#10B981]" />
                  <span className="font-bold text-[#0E1015] dark:text-white">{log.title}</span>
                  <span className="text-[#4B5563] dark:text-slate-400">
                    · Segment: {log.targetSegment} · Category: {log.targetCategory}
                  </span>
                </div>
                <div className="font-mono text-[#4B5563] dark:text-slate-400 tabular-nums">
                  {log.recipientsCount} recipient{log.recipientsCount === 1 ? '' : 's'} · {log.sentAt}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Targeted WhatsApp Campaign Dispatch Queue Modal */}
      {dispatchModalPayloads && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Targeted WhatsApp Campaign Dispatch Queue"
          className="fixed inset-0 z-50 bg-[#0E1015]/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] shadow-2xl max-w-2xl w-full overflow-hidden">
            <div className="px-5 py-4 bg-lifi-routing-wash border-b border-[#E5E7EB] dark:border-[#262938] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Send className="w-4 h-4 text-[#4635F5] dark:text-[#818CF8]" />
                <div>
                  <span className="font-mono text-[10px] uppercase text-[#4635F5] dark:text-[#818CF8] font-bold block">
                    //whatsapp_broadcast_queue
                  </span>
                  <h4 className="text-sm font-extrabold text-[#0E1015] dark:text-white">
                    {dispatchModalPayloads.length} Personalized Buyer Payloads Ready
                  </h4>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close campaign modal"
                onClick={() => setDispatchModalPayloads(null)}
                className="p-1.5 rounded-full text-[#4B5563] dark:text-slate-300 hover:bg-white/70 dark:hover:bg-[#1B1F2E] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3 max-h-[65vh] overflow-y-auto">
              {dispatchModalPayloads.map((item) => {
                const isSent = Boolean(dispatchedIds[item.customer.id]);
                const isCopied = copiedId === item.customer.id;
                return (
                  <div
                    key={item.customer.id}
                    className="p-4 rounded-[16px] border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-extrabold text-[#0E1015] dark:text-white">
                          {item.customer.customerName}
                        </span>
                        <span className="font-mono text-[11px] text-[#4B5563] dark:text-slate-400 ml-2">
                          {item.customer.phoneNumber}
                        </span>
                      </div>
                      <span className="font-mono text-[10px] uppercase font-bold text-[#4635F5] dark:text-[#818CF8]">
                        {item.customer.segment === 'lapsed' ? 'Lapsed (>30d)' : 'Active Buyer'}
                      </span>
                    </div>

                    <pre className="p-3 rounded-xl bg-white dark:bg-[#151823] border border-[#E5E7EB] dark:border-[#262938] font-mono text-[11px] text-[#0E1015] dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                      {item.messageText}
                    </pre>

                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopyMessage(item.customer.id, item.messageText)}
                        className="px-3.5 py-1.5 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] hover:bg-[#F8F9FC] text-[#0E1015] dark:text-white font-bold text-[11px] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        {isCopied ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-[#10B981]" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copy Payload</span>
                          </>
                        )}
                      </button>

                      <a
                        href={item.whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() =>
                          setDispatchedIds((prev) => ({ ...prev, [item.customer.id]: true }))
                        }
                        className={`px-4 py-1.5 rounded-full font-extrabold text-[11px] inline-flex items-center gap-1.5 cursor-pointer ${
                          isSent
                            ? 'bg-[#ECFDF5] dark:bg-[#10B981]/15 text-[#059669] dark:text-[#10B981] border border-[#A7F3D0]'
                            : 'bg-[#10B981] hover:bg-[#059669] text-white'
                        }`}
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>{isSent ? 'Opened in WhatsApp' : 'Send via WhatsApp (wa.me)'}</span>
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="px-5 py-3.5 border-t border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] flex justify-end">
              <button
                type="button"
                onClick={() => setDispatchModalPayloads(null)}
                className="px-5 py-2 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white font-bold text-xs cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
