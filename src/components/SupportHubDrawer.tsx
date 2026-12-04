import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Mail,
  MessageSquare,
  Search,
  Send,
  ShieldCheck,
  X,
  ArrowLeft,
} from 'lucide-react';
import { usePaySync } from '../context/PaySyncContext';
import {
  SUPPORT_TICKET_CATEGORIES,
  SupportDiagnosticContext,
  SupportTicket,
  SupportTicketCategory,
  SupportTicketPriority,
  buildWhatsAppSupportUrl,
  lookupTicketByCodeAndEmail,
} from '../utils/supportTicketingLogic';

interface SupportHubDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  mode: 'homepage' | 'in_app_merchant';
  initialTab?: 'open' | 'track';
}

function formatTimestampShort(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatWorkspaceModeLabel(mode?: string): string {
  if (mode === 'b2b_invoicing_only') return 'B2B Invoicing Only';
  if (mode === 'retail_pos_only') return 'Retail POS Only';
  return 'Full TradeOS';
}

export const SupportHubDrawer: React.FC<SupportHubDrawerProps> = ({
  isOpen,
  onClose,
  mode,
  initialTab = 'open',
}) => {
  const {
    supportChannelsConfig,
    supportTickets,
    submitSupportTicket,
    replyToSupportTicket,
    activeBusiness,
    activeBusinessId,
    branches,
    offlineQueue,
    subscription,
    platformBillingConfig,
    currentUser,
    workspaceMode,
  } = usePaySync();

  const isMerchantMode = mode === 'in_app_merchant';

  const [activeTab, setActiveTab] = useState<'open' | 'track'>(initialTab);
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [copiedTicketId, setCopiedTicketId] = useState(false);

  // Form fields (Tab A)
  const [requesterName, setRequesterName] = useState('');
  const [requesterEmail, setRequesterEmail] = useState('');
  const [requesterPhone, setRequesterPhone] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [category, setCategory] = useState<SupportTicketCategory>('Sales & Onboarding');
  const [priority, setPriority] = useState<SupportTicketPriority>('Normal');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [createdTicket, setCreatedTicket] = useState<SupportTicket | null>(null);

  // Lookup & Thread state (Tab B)
  const [lookupCode, setLookupCode] = useState('');
  const [lookupEmail, setLookupEmail] = useState('');
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [replyBody, setReplyBody] = useState('');

  // Reset / sync pre-fills when drawer opens
  useEffect(() => {
    if (!isOpen) return;
    setActiveTab(initialTab);
    setFormError(null);
    setLookupError(null);

    if (isMerchantMode) {
      setRequesterName(currentUser?.name || '');
      setRequesterEmail(currentUser?.email || '');
      setCompanyName(activeBusiness?.name || '');
      setCategory('POS & Offline Sync');
    } else {
      setCategory('Sales & Onboarding');
    }
  }, [isOpen, initialTab, isMerchantMode, currentUser?.name, currentUser?.email, activeBusiness?.name]);

  // Escape key close
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const diagnosticContext: SupportDiagnosticContext | undefined = useMemo(() => {
    if (!isMerchantMode || !activeBusiness) return undefined;
    const planName =
      platformBillingConfig.plans.find((p) => p.tierKey === subscription.tier)?.name ||
      subscription.tier;
    return {
      businessName: activeBusiness.name,
      planName,
      workspaceMode: workspaceMode || activeBusiness.workspaceMode || 'full_trade_os',
      countryCode: activeBusiness.countryCode || 'NG',
      branchCount: branches.length || 1,
      pendingSyncCount: offlineQueue.length,
    };
  }, [
    isMerchantMode,
    activeBusiness,
    platformBillingConfig.plans,
    subscription.tier,
    workspaceMode,
    branches.length,
    offlineQueue.length,
  ]);

  const merchantTickets = useMemo(() => {
    if (!isMerchantMode) return [];
    const bizNameLower = (activeBusiness?.name || '').toLowerCase();
    return supportTickets.filter(
      (t) =>
        t.businessId === activeBusinessId ||
        (bizNameLower && (t.companyName || '').toLowerCase() === bizNameLower)
    );
  }, [isMerchantMode, supportTickets, activeBusinessId, activeBusiness?.name]);

  const activeThreadTicket = useMemo(() => {
    if (!selectedTicketId) return null;
    return supportTickets.find((t) => t.id === selectedTicketId) || null;
  }, [selectedTicketId, supportTickets]);

  if (!isOpen) return null;

  const copyToClipboard = (value: string, type: 'email' | 'ticket') => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(value).catch(() => {});
    }
    if (type === 'email') {
      setCopiedEmail(true);
      setTimeout(() => setCopiedEmail(false), 1800);
    } else {
      setCopiedTicketId(true);
      setTimeout(() => setCopiedTicketId(false), 1800);
    }
  };

  const handleSubmitTicket = (e: React.FormEvent) => {
    e.preventDefault();
    if (!requesterName.trim() || !requesterEmail.trim() || !subject.trim() || !description.trim()) {
      setFormError('Please fill in your name, email address, subject, and message.');
      return;
    }

    const ticket = submitSupportTicket({
      source: isMerchantMode ? 'in_app_merchant' : 'homepage',
      businessId: isMerchantMode ? activeBusinessId : undefined,
      requesterName: requesterName.trim(),
      requesterEmail: requesterEmail.trim(),
      requesterPhone: requesterPhone.trim() || undefined,
      companyName: companyName.trim() || undefined,
      countryCode: isMerchantMode ? activeBusiness?.countryCode : undefined,
      category,
      priority,
      subject: subject.trim(),
      description: description.trim(),
      diagnosticContext,
    });

    setCreatedTicket(ticket);
    setFormError(null);
    setSubject('');
    setDescription('');
  };

  const handleLookupTicket = (e: React.FormEvent) => {
    e.preventDefault();
    const match = lookupTicketByCodeAndEmail(supportTickets, lookupCode, lookupEmail);
    if (!match) {
      setLookupError(
        'No ticket matched that Ticket ID and Email Address. Check both fields and try again.'
      );
      return;
    }
    setLookupError(null);
    setSelectedTicketId(match.id);
  };

  const handleSendReply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThreadTicket || !replyBody.trim()) return;
    replyToSupportTicket({
      ticketId: activeThreadTicket.id,
      senderRole: 'customer',
      senderName: currentUser?.name || activeThreadTicket.requesterName,
      body: replyBody.trim(),
    });
    setReplyBody('');
  };

  const whatsAppUrl = buildWhatsAppSupportUrl(
    supportChannelsConfig.whatsappSupportNumber,
    isMerchantMode && activeBusiness
      ? `Hi MbiteOS Support, I need help with ${activeBusiness.name}...`
      : 'Hi MbiteOS Support, I need help with...'
  );

  const isOperational = supportChannelsConfig.statusIndicator === 'All Systems Operational';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="MbiteOS Support Desk"
      data-testid="support-hub-drawer"
      className="fixed inset-0 z-50 bg-[#09090B]/50 backdrop-blur-[1px] flex justify-end"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-w-2xl w-full h-full flex flex-col bg-white dark:bg-[#111113] text-[#09090B] dark:text-[#FAFAFA] border-s border-[#E4E4E7] dark:border-[#27272A] shadow-2xl overflow-hidden">
        {/* FIXED HEADER */}
        <div className="shrink-0 px-5 sm:px-6 py-4 border-b border-[#E4E4E7] dark:border-[#27272A] flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-[#09090B] dark:text-[#FAFAFA]">
                <span
                  className={`w-2 h-2 rounded-full ${
                    isOperational ? 'bg-[#10B981]' : 'bg-[#2563EB]'
                  }`}
                  aria-hidden="true"
                />
                {supportChannelsConfig.statusIndicator}
              </span>
              <span aria-hidden="true" className="text-zinc-400">
                ·
              </span>
              <span className="font-mono text-[11px] text-zinc-600 dark:text-zinc-400">
                Typical reply: {supportChannelsConfig.responseSlaLabel}
              </span>
            </div>
            <h2 className="mt-1 text-lg font-bold tracking-tight text-[#09090B] dark:text-[#FAFAFA]">
              MbiteOS Support Desk
            </h2>
          </div>
          <button
            type="button"
            data-testid="close-support-drawer-btn"
            aria-label="Close support drawer"
            onClick={onClose}
            className="p-2 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] text-zinc-500 hover:text-[#09090B] dark:hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* DIRECT CHANNELS STRIP */}
        <div className="shrink-0 px-5 sm:px-6 py-3.5 border-b border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] grid grid-cols-1 sm:grid-cols-2 gap-3">
          {supportChannelsConfig.whatsappEnabled && (
            <a
              href={whatsAppUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="support-whatsapp-btn"
              className="flex items-center justify-between gap-3 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] px-3.5 py-2.5 hover:border-[#10B981] transition-colors"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <MessageSquare className="w-4 h-4 text-[#10B981] shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#09090B] dark:text-[#FAFAFA] truncate">
                    WhatsApp Priority Desk
                  </div>
                  <div className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                    {supportChannelsConfig.whatsappSupportNumber}
                  </div>
                </div>
              </div>
              <ExternalLink className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
            </a>
          )}

          <div
            className={`flex items-center justify-between gap-3 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] px-3.5 py-2.5 ${
              supportChannelsConfig.whatsappEnabled ? '' : 'sm:col-span-2'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Mail className="w-4 h-4 text-[#2563EB] shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#09090B] dark:text-[#FAFAFA]">
                  Email Support
                </div>
                <div className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                  {supportChannelsConfig.supportEmail}
                </div>
              </div>
            </div>
            <button
              type="button"
              data-testid="support-copy-email-btn"
              onClick={() => copyToClipboard(supportChannelsConfig.supportEmail, 'email')}
              className="inline-flex items-center gap-1 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] px-2.5 py-1 text-[11px] font-semibold text-[#09090B] dark:text-[#FAFAFA] hover:border-[#2563EB] shrink-0 cursor-pointer"
            >
              {copiedEmail ? (
                <>
                  <Check className="w-3 h-3 text-[#10B981]" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* DRAWER TABS */}
        <div className="shrink-0 px-5 sm:px-6 border-b border-[#E4E4E7] dark:border-[#27272A] flex items-center gap-2">
          <button
            type="button"
            data-testid="support-tab-open"
            onClick={() => {
              setActiveTab('open');
              setSelectedTicketId(null);
            }}
            className={`border-b-2 py-3 px-2 text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'open'
                ? 'border-[#09090B] dark:border-[#FAFAFA] text-[#09090B] dark:text-[#FAFAFA]'
                : 'border-transparent text-zinc-500 dark:text-zinc-400 hover:text-[#09090B] dark:hover:text-white'
            }`}
          >
            Open a Support Ticket
          </button>
          <button
            type="button"
            data-testid="support-tab-track"
            onClick={() => setActiveTab('track')}
            className={`border-b-2 py-3 px-2 text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'track'
                ? 'border-[#09090B] dark:border-[#FAFAFA] text-[#09090B] dark:text-[#FAFAFA]'
                : 'border-transparent text-zinc-500 dark:text-zinc-400 hover:text-[#09090B] dark:hover:text-white'
            }`}
          >
            {isMerchantMode
              ? `My Business Tickets (${merchantTickets.length})`
              : 'Track Existing Ticket'}
          </button>
        </div>

        {/* SCROLLABLE BODY */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5">
          {/* TAB A: OPEN A SUPPORT TICKET */}
          {activeTab === 'open' && (
            <>
              {createdTicket ? (
                <div
                  data-testid="ticket-confirmation-card"
                  className="rounded-xl border border-[#10B981]/40 bg-[#10B981]/[0.06] p-5 space-y-4"
                >
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="w-5 h-5 text-[#10B981] shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <h3 className="text-base font-bold text-[#09090B] dark:text-[#FAFAFA]">
                        Support Ticket Created
                      </h3>
                      <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                        We have logged your request and sent an acknowledgment to{' '}
                        <span className="font-semibold text-[#09090B] dark:text-white">
                          {createdTicket.requesterEmail}
                        </span>
                        . Keep your Ticket ID handy for fast follow-ups.
                      </p>
                    </div>
                  </div>

                  <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                        Your Ticket ID
                      </div>
                      <div
                        data-testid="created-ticket-code"
                        className="mt-0.5 font-mono text-xl font-extrabold text-[#09090B] dark:text-[#FAFAFA]"
                      >
                        {createdTicket.ticketCode}
                      </div>
                    </div>
                    <button
                      type="button"
                      data-testid="copy-ticket-id-btn"
                      onClick={() => copyToClipboard(createdTicket.ticketCode, 'ticket')}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] px-3.5 py-2 text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA] hover:border-[#2563EB] cursor-pointer"
                    >
                      {copiedTicketId ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#10B981]" />
                          <span>Ticket ID Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy Ticket ID</span>
                        </>
                      )}
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    <button
                      type="button"
                      data-testid="view-created-ticket-btn"
                      onClick={() => {
                        setLookupCode(createdTicket.ticketCode);
                        setLookupEmail(createdTicket.requesterEmail);
                        setSelectedTicketId(createdTicket.id);
                        setActiveTab('track');
                        setCreatedTicket(null);
                      }}
                      className="rounded-xl bg-[#09090B] dark:bg-[#FAFAFA] px-4 py-2.5 text-xs font-bold text-white dark:text-[#09090B] hover:opacity-90 cursor-pointer"
                    >
                      View / Track This Ticket
                    </button>
                    <button
                      type="button"
                      onClick={() => setCreatedTicket(null)}
                      className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] px-4 py-2.5 text-xs font-semibold text-zinc-600 dark:text-zinc-300 hover:text-[#09090B] dark:hover:text-white cursor-pointer"
                    >
                      Submit Another Request
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmitTicket} className="space-y-4">
                  {/* Auto-attached Workspace Diagnostics in Merchant Mode */}
                  {isMerchantMode && diagnosticContext && (
                    <div
                      data-testid="attached-workspace-diagnostics"
                      className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] p-3.5 space-y-2"
                    >
                      <div className="flex items-center gap-2 text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                        <ShieldCheck className="w-4 h-4 text-[#10B981]" />
                        <span>Attached Workspace Diagnostics</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-zinc-600 dark:text-zinc-400">
                        <span>
                          Business:{' '}
                          <strong className="text-[#09090B] dark:text-[#FAFAFA]">
                            {diagnosticContext.businessName}
                          </strong>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          Plan:{' '}
                          <strong className="text-[#09090B] dark:text-[#FAFAFA]">
                            {diagnosticContext.planName}
                          </strong>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          Mode:{' '}
                          <strong className="text-[#09090B] dark:text-[#FAFAFA]">
                            {formatWorkspaceModeLabel(diagnosticContext.workspaceMode)}
                          </strong>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">
                          Sync:{' '}
                          {diagnosticContext.pendingSyncCount === 0
                            ? 'Up to date'
                            : `${diagnosticContext.pendingSyncCount} pending`}
                        </span>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <label className="block">
                      <span className="block text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                        Full Name *
                      </span>
                      <input
                        type="text"
                        required
                        value={requesterName}
                        onChange={(e) => {
                          setRequesterName(e.target.value);
                          setFormError(null);
                        }}
                        placeholder="e.g. Chinedu Okonkwo"
                        className="mt-1 w-full rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-3 py-2 text-xs text-[#09090B] dark:text-[#FAFAFA] focus:border-[#2563EB] focus:outline-none"
                      />
                    </label>

                    <label className="block">
                      <span className="block text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                        Email Address *
                      </span>
                      <input
                        type="email"
                        required
                        value={requesterEmail}
                        onChange={(e) => {
                          setRequesterEmail(e.target.value);
                          setFormError(null);
                        }}
                        placeholder="you@business.com"
                        className="mt-1 w-full rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-3 py-2 text-xs text-[#09090B] dark:text-[#FAFAFA] focus:border-[#2563EB] focus:outline-none"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <label className="block">
                      <span className="block text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                        WhatsApp / Phone (Optional)
                      </span>
                      <input
                        type="tel"
                        value={requesterPhone}
                        onChange={(e) => setRequesterPhone(e.target.value)}
                        placeholder="+234 803 000 0000"
                        className="mt-1 w-full rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-3 py-2 text-xs text-[#09090B] dark:text-[#FAFAFA] focus:border-[#2563EB] focus:outline-none"
                      />
                    </label>

                    <label className="block">
                      <span className="block text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                        Business / Company Name (Optional)
                      </span>
                      <input
                        type="text"
                        value={companyName}
                        onChange={(e) => setCompanyName(e.target.value)}
                        placeholder="Your store or company name"
                        className="mt-1 w-full rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-3 py-2 text-xs text-[#09090B] dark:text-[#FAFAFA] focus:border-[#2563EB] focus:outline-none"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <label className="block">
                      <span className="block text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                        Topic / Category *
                      </span>
                      <select
                        value={category}
                        onChange={(e) => setCategory(e.target.value as SupportTicketCategory)}
                        className="mt-1 w-full rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-3 py-2 text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA] focus:border-[#2563EB] focus:outline-none"
                      >
                        {SUPPORT_TICKET_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="block">
                      <span className="block text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                        Priority
                      </span>
                      <select
                        value={priority}
                        onChange={(e) => setPriority(e.target.value as SupportTicketPriority)}
                        className="mt-1 w-full rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-3 py-2 text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA] focus:border-[#2563EB] focus:outline-none"
                      >
                        <option value="Normal">Normal</option>
                        <option value="High">High — Urgent Onboarding / Billing</option>
                      </select>
                    </label>
                  </div>

                  <label className="block">
                    <span className="block text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                      Subject *
                    </span>
                    <input
                      type="text"
                      required
                      value={subject}
                      onChange={(e) => {
                        setSubject(e.target.value);
                        setFormError(null);
                      }}
                      placeholder="Short summary of your question or issue"
                      className="mt-1 w-full rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-3 py-2 text-xs text-[#09090B] dark:text-[#FAFAFA] focus:border-[#2563EB] focus:outline-none"
                    />
                  </label>

                  <label className="block">
                    <span className="block text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                      How can we help? *
                    </span>
                    <textarea
                      rows={4}
                      required
                      value={description}
                      onChange={(e) => {
                        setDescription(e.target.value);
                        setFormError(null);
                      }}
                      placeholder="Share relevant details such as plan, payment reference, or branch workflow..."
                      className="mt-1 w-full rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-3 py-2 text-xs text-[#09090B] dark:text-[#FAFAFA] focus:border-[#2563EB] focus:outline-none"
                    />
                  </label>

                  {formError && (
                    <div className="rounded-lg border border-[#E11D48]/30 bg-[#E11D48]/10 px-3 py-2 text-xs text-[#E11D48]">
                      {formError}
                    </div>
                  )}

                  <button
                    type="submit"
                    data-testid="submit-support-ticket-btn"
                    className="w-full rounded-xl bg-[#09090B] dark:bg-[#FAFAFA] py-3 px-4 text-xs font-bold text-white dark:text-[#09090B] hover:opacity-90 transition-opacity cursor-pointer"
                  >
                    Submit Support Ticket
                  </button>
                </form>
              )}
            </>
          )}

          {/* TAB B: TRACK EXISTING TICKET / MY BUSINESS TICKETS */}
          {activeTab === 'track' && (
            <div className="space-y-5">
              {activeThreadTicket ? (
                <div data-testid="ticket-thread-view" className="space-y-4">
                  <button
                    type="button"
                    onClick={() => setSelectedTicketId(null)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>
                      {isMerchantMode ? 'Back to My Business Tickets' : 'Look up a different ticket'}
                    </span>
                  </button>

                  <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="font-mono text-xs font-bold text-[#09090B] dark:text-[#FAFAFA]">
                        {activeThreadTicket.ticketCode}
                      </span>
                      <span
                        className={`font-mono text-[11px] font-bold ${
                          activeThreadTicket.status === 'Resolved'
                            ? 'text-[#10B981]'
                            : activeThreadTicket.status === 'Waiting on Reply'
                            ? 'text-[#2563EB]'
                            : 'text-[#09090B] dark:text-[#FAFAFA]'
                        }`}
                      >
                        {activeThreadTicket.status}
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-[#09090B] dark:text-[#FAFAFA]">
                      {activeThreadTicket.subject}
                    </h3>
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      {activeThreadTicket.category} · Priority: {activeThreadTicket.priority} · Updated{' '}
                      {formatTimestampShort(activeThreadTicket.updatedAt)}
                    </div>
                  </div>

                  {/* Conversation Timeline */}
                  <div className="space-y-3">
                    {activeThreadTicket.messages.map((msg) => {
                      const isAdmin = msg.senderRole === 'admin';
                      return (
                        <div
                          key={msg.id}
                          className={`rounded-xl border p-3.5 text-xs space-y-1.5 ${
                            isAdmin
                              ? 'border-[#2563EB]/30 bg-[#2563EB]/[0.06]'
                              : 'border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-[#09090B] dark:text-[#FAFAFA]">
                              {msg.senderName}
                            </span>
                            <span className="font-mono text-[10px] text-zinc-500">
                              {formatTimestampShort(msg.createdAt)}
                            </span>
                          </div>
                          <p className="text-zinc-700 dark:text-zinc-300 leading-relaxed whitespace-pre-wrap">
                            {msg.body}
                          </p>
                        </div>
                      );
                    })}
                  </div>

                  {/* Reply Composer */}
                  <form onSubmit={handleSendReply} className="space-y-2.5 pt-2 border-t border-[#E4E4E7] dark:border-[#27272A]">
                    <label className="block">
                      <span className="block text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                        {activeThreadTicket.status === 'Resolved'
                          ? 'Send a follow-up to reopen this ticket'
                          : 'Reply to Support'}
                      </span>
                      <textarea
                        rows={3}
                        required
                        value={replyBody}
                        onChange={(e) => setReplyBody(e.target.value)}
                        placeholder="Write your reply..."
                        className="mt-1.5 w-full rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-3 py-2 text-xs text-[#09090B] dark:text-[#FAFAFA] focus:border-[#2563EB] focus:outline-none"
                      />
                    </label>
                    <button
                      type="submit"
                      data-testid="ticket-reply-submit-btn"
                      className="inline-flex items-center gap-2 rounded-xl bg-[#09090B] dark:bg-[#FAFAFA] px-4 py-2.5 text-xs font-bold text-white dark:text-[#09090B] hover:opacity-90 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>
                        {activeThreadTicket.status === 'Resolved'
                          ? 'Send Reply & Reopen Ticket'
                          : 'Send Reply'}
                      </span>
                    </button>
                  </form>
                </div>
              ) : (
                <div className="space-y-5">
                  {/* Merchant Auto-Scoped Tickets List */}
                  {isMerchantMode && (
                    <div className="space-y-2.5">
                      <div className="text-xs font-bold uppercase tracking-wider text-zinc-500">
                        Tickets for {activeBusiness?.name}
                      </div>
                      {merchantTickets.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-[#E4E4E7] dark:border-[#27272A] p-5 text-center text-xs text-zinc-500">
                          No support tickets submitted for this business yet.
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {merchantTickets.map((t) => (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() => setSelectedTicketId(t.id)}
                              className="w-full text-start rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-3.5 hover:border-[#2563EB] transition-colors cursor-pointer"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono text-xs font-bold text-[#09090B] dark:text-[#FAFAFA]">
                                  {t.ticketCode}
                                </span>
                                <span
                                  className={`font-mono text-[11px] font-semibold ${
                                    t.status === 'Resolved'
                                      ? 'text-[#10B981]'
                                      : t.status === 'Waiting on Reply'
                                      ? 'text-[#2563EB]'
                                      : 'text-zinc-600 dark:text-zinc-300'
                                  }`}
                                >
                                  {t.status}
                                </span>
                              </div>
                              <div className="mt-1 text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                                {t.subject}
                              </div>
                              <div className="mt-1 text-[11px] text-zinc-500">
                                {t.category} · {t.messages.length} message
                                {t.messages.length === 1 ? '' : 's'} · Updated{' '}
                                {formatTimestampShort(t.updatedAt)}
                              </div>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Secure Lookup Form (Required on Homepage, Optional on Merchant Portal) */}
                  <form
                    onSubmit={handleLookupTicket}
                    className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] p-4 space-y-3.5"
                  >
                    <div>
                      <h3 className="text-xs font-bold text-[#09090B] dark:text-[#FAFAFA]">
                        {isMerchantMode
                          ? 'Look up another ticket by ID'
                          : 'Look up your support ticket'}
                      </h3>
                      <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                        Enter both your Ticket ID and requester email address to view replies.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="block">
                        <span className="block text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                          Ticket ID *
                        </span>
                        <input
                          type="text"
                          required
                          data-testid="track-ticket-code-input"
                          value={lookupCode}
                          onChange={(e) => {
                            setLookupCode(e.target.value);
                            setLookupError(null);
                          }}
                          placeholder="MB-2026-4819"
                          className="mt-1 w-full rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] px-3 py-2 font-mono text-xs text-[#09090B] dark:text-[#FAFAFA] focus:border-[#2563EB] focus:outline-none"
                        />
                      </label>

                      <label className="block">
                        <span className="block text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                          Email Address *
                        </span>
                        <input
                          type="email"
                          required
                          data-testid="track-ticket-email-input"
                          value={lookupEmail}
                          onChange={(e) => {
                            setLookupEmail(e.target.value);
                            setLookupError(null);
                          }}
                          placeholder="you@business.com"
                          className="mt-1 w-full rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] px-3 py-2 text-xs text-[#09090B] dark:text-[#FAFAFA] focus:border-[#2563EB] focus:outline-none"
                        />
                      </label>
                    </div>

                    {lookupError && (
                      <div className="rounded-lg border border-[#E11D48]/30 bg-[#E11D48]/10 px-3 py-2 text-xs text-[#E11D48]">
                        {lookupError}
                      </div>
                    )}

                    <button
                      type="submit"
                      data-testid="track-ticket-submit-btn"
                      className="inline-flex items-center gap-2 rounded-xl bg-[#09090B] dark:bg-[#FAFAFA] px-4 py-2.5 text-xs font-bold text-white dark:text-[#09090B] hover:opacity-90 cursor-pointer"
                    >
                      <Search className="w-3.5 h-3.5" />
                      <span>Find Ticket</span>
                    </button>
                  </form>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
