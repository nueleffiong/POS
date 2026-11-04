import React, { useState } from 'react';
import { usePaySync } from '../../context/PaySyncContext';
import {
  evaluateCustomerRetention,
  generateLoyaltyWhatsAppOffer,
} from '../../utils/aiCopilotLogic';
import { CustomerRetentionProfile } from '../../types/paysync';
import { formatNaira } from '../../utils/reconciliation';
import {
  HeartHandshake,
  MessageSquare,
  Send,
  Clock,
  CheckCircle2,
  Copy,
  Check,
  Sparkles,
  UserCheck,
  AlertTriangle,
  Calendar,
  Gift,
} from 'lucide-react';

export const CustomerRetentionTab: React.FC = () => {
  const { customerRetentionProfiles, sendCustomerRetentionOffer, currentTenant } = usePaySync();

  const [statusFilter, setStatusFilter] = useState<
    'all' | 'At Risk of Churn' | 'Due Soon' | 'Active Regular'
  >('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [storeBrandLabel, setStoreBrandLabel] = useState<string>('PaySync Supermarket');

  const retentionSummary = evaluateCustomerRetention(customerRetentionProfiles);

  const filteredProfiles = retentionSummary.profiles.filter((p) =>
    statusFilter === 'all' ? true : p.status === statusFilter
  );

  const handleCopyMessage = (profile: CustomerRetentionProfile, text: string) => {
    navigator.clipboard?.writeText(text)?.catch(() => {});
    setCopiedId(profile.id);
    setTimeout(() => setCopiedId(null), 2500);
  };

  const handleSendWhatsAppOffer = (profile: CustomerRetentionProfile, text: string) => {
    navigator.clipboard?.writeText(text)?.catch(() => {});
    sendCustomerRetentionOffer(profile.id);
  };

  return (
    <div className="space-y-6">
      {/* Top Hero Banner */}
      <div className="bg-linear-to-r from-indigo-950 via-blue-950 to-emerald-950 rounded-2xl p-5 text-white shadow-md border border-indigo-800/50">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-400 shrink-0">
              <HeartHandshake className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 uppercase tracking-wider">
                  Agent 4 • WhatsApp Loyalty Engine
                </span>
                <h2 className="text-base font-bold text-white">
                  Predictive Customer Retention & Buying-Cycle Copilot
                </h2>
              </div>
              <p className="text-xs text-slate-300 mt-1 max-w-2xl">
                Tracks recurring basket cycles (baby formula, provisions, pharmacy refills) linked to customer phone
                numbers and automates 5% WhatsApp win-back offers before shoppers churn.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 bg-white/10 border border-white/15 rounded-xl px-3 py-2 text-xs">
            <span className="text-slate-300">Greeting Store Name:</span>
            <select
              aria-label="Greeting Store Name"
              value={storeBrandLabel}
              onChange={(e) => setStoreBrandLabel(e.target.value)}
              className="font-bold text-emerald-300 bg-transparent focus:outline-none cursor-pointer"
            >
              <option value="PaySync Supermarket" className="text-slate-900">
                PaySync Supermarket
              </option>
              <option value={currentTenant.businessName} className="text-slate-900">
                {currentTenant.businessName}
              </option>
            </select>
          </div>
        </div>

        {/* 4 Retention KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-5">
          <div className="bg-rose-950/60 border border-rose-500/40 rounded-xl p-3.5">
            <div className="flex items-center justify-between text-xs text-rose-200">
              <span>At Risk of Churn</span>
              <AlertTriangle className="w-4 h-4 text-rose-400" />
            </div>
            <div className="text-xl font-black font-mono tabular-nums text-white mt-1">
              {retentionSummary.atRiskCount}{' '}
              <span className="text-xs font-normal text-rose-200">regulars</span>
            </div>
            <div className="text-[10px] text-rose-300 mt-0.5">
              Overdue beyond expected buying cycle
            </div>
          </div>

          <div className="bg-white/5 border border-white/10 rounded-xl p-3.5">
            <div className="flex items-center justify-between text-xs text-amber-200">
              <span>Due for Refill Soon</span>
              <Calendar className="w-4 h-4 text-amber-400" />
            </div>
            <div className="text-xl font-black font-mono tabular-nums text-white mt-1">
              {retentionSummary.dueSoonCount}{' '}
              <span className="text-xs font-normal text-slate-300">shoppers</span>
            </div>
            <div className="text-[10px] text-amber-300 mt-0.5">
              Within 48 hrs of next restock visit
            </div>
          </div>

          <div className="bg-white/5 border border-white/10 rounded-xl p-3.5">
            <div className="flex items-center justify-between text-xs text-emerald-200">
              <span>Active Loyal Regulars</span>
              <UserCheck className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="text-xl font-black font-mono tabular-nums text-white mt-1">
              {retentionSummary.activeRegularCount}{' '}
              <span className="text-xs font-normal text-slate-300">VIPs</span>
            </div>
            <div className="text-[10px] text-emerald-300 mt-0.5">
              On-schedule repeat store visits
            </div>
          </div>

          <div className="bg-white/5 border border-white/10 rounded-xl p-3.5">
            <div className="flex items-center justify-between text-xs text-indigo-200">
              <span>Recoverable Basket Value</span>
              <Gift className="w-4 h-4 text-indigo-400" />
            </div>
            <div className="text-xl font-black font-mono tabular-nums text-emerald-300 mt-1">
              {formatNaira(retentionSummary.potentialRecoveredRevenue)}
            </div>
            <div className="text-[10px] text-slate-300 mt-0.5">
              Avg per-visit spend of at-risk shoppers
            </div>
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white p-3.5 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: `All Tracked Shoppers (${retentionSummary.profiles.length})` },
              { id: 'At Risk of Churn', label: `⚠️ At Risk of Churn (${retentionSummary.atRiskCount})` },
              { id: 'Due Soon', label: `⏳ Due Soon (${retentionSummary.dueSoonCount})` },
              { id: 'Active Regular', label: `✅ Active Regulars (${retentionSummary.activeRegularCount})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg font-bold transition cursor-pointer ${
                statusFilter === tab.id
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <span className="text-slate-500 text-[11px]">
          Auto-generated 5% checkout discount code embedded in every WhatsApp template
        </span>
      </div>

      {/* Customer Retention Cards Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {filteredProfiles.map((profile) => {
          const messageText = generateLoyaltyWhatsAppOffer(profile, storeBrandLabel);
          const isCopied = copiedId === profile.id;
          const isSent = Boolean(profile.lastOfferSentAt);

          return (
            <div
              key={profile.id}
              className={`p-5 rounded-2xl bg-white border shadow-xs flex flex-col justify-between gap-4 transition ${
                profile.status === 'At Risk of Churn'
                  ? 'border-rose-300 ring-1 ring-rose-100'
                  : profile.status === 'Due Soon'
                  ? 'border-amber-200'
                  : 'border-slate-200'
              }`}
            >
              <div className="space-y-3">
                {/* Customer Header */}
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-slate-900">{profile.customerName}</h3>
                      <span className="text-[11px] font-mono text-slate-500">{profile.phone}</span>
                    </div>
                    <div className="text-xs text-slate-600 mt-0.5">
                      Recurring Item: <strong className="text-slate-900">{profile.favoriteProduct}</strong>{' '}
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-medium">
                        {profile.favoriteCategory}
                      </span>
                    </div>
                  </div>

                  <span
                    className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider shrink-0 ${
                      profile.status === 'At Risk of Churn'
                        ? 'bg-rose-100 text-rose-800 border border-rose-300'
                        : profile.status === 'Due Soon'
                        ? 'bg-amber-100 text-amber-800 border border-amber-300'
                        : 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                    }`}
                  >
                    {profile.status}
                  </span>
                </div>

                {/* Cycle Metrics Strip */}
                <div className="grid grid-cols-3 gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                  <div>
                    <div className="text-[10px] text-slate-500">Expected Cycle</div>
                    <div className="font-bold text-slate-900 font-mono">
                      Every {profile.expectedCycleDays} days
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500">Last Store Visit</div>
                    <div
                      className={`font-bold font-mono ${
                        profile.daysSinceLastVisit > profile.expectedCycleDays
                          ? 'text-rose-600'
                          : 'text-slate-900'
                      }`}
                    >
                      {profile.daysSinceLastVisit} days ago
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500">Lifetime Spend ({profile.visitsCount}x)</div>
                    <div className="font-bold text-emerald-700 font-mono tabular-nums">
                      {formatNaira(profile.lifetimeSpend)}
                    </div>
                  </div>
                </div>

                {/* Pre-Written Friendly WhatsApp Re-Engagement Message */}
                <div className="p-3.5 rounded-xl bg-[#ECFDF5] border border-emerald-200 space-y-1.5">
                  <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                    <span className="flex items-center gap-1">
                      <Sparkles className="w-3 h-3 text-emerald-600" />
                      AI Pre-Written WhatsApp Re-Engagement Template
                    </span>
                    <span className="font-mono text-emerald-700">{profile.discountPercent}% OFF VOUCHER</span>
                  </div>
                  <p className="text-xs text-slate-800 italic leading-relaxed">
                    &ldquo;{messageText}&rdquo;
                  </p>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => handleCopyMessage(profile, messageText)}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer"
                >
                  {isCopied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span className="text-emerald-700 font-bold">Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy Template</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => handleSendWhatsAppOffer(profile, messageText)}
                  className={`px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-xs ${
                    isSent
                      ? 'bg-emerald-700 text-white'
                      : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  }`}
                >
                  {isSent ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>WhatsApp Offer Sent ✓</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5" />
                      <span>Send WhatsApp Offer ({profile.discountPercent}% Off)</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
