import React, { useMemo, useState } from 'react';
import { usePaySync } from '../context/PaySyncContext';
import { canAccessModule } from '../utils/rbacLogic';
import {
  IDLE_LOCK_OPTIONS,
  IdleLockTimeoutSetting,
  SecurityAuditCategory,
} from '../utils/securityHardeningLogic';
import {
  Clock,
  Download,
  Lock,
  Search,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';

const CATEGORY_LABELS: Record<SecurityAuditCategory, string> = {
  pin_override: 'PIN Override',
  void_sale: 'Void / Cancel',
  price_override: 'Price Override',
  discount_override: 'Discount Override',
  stock_adjustment: 'Stock Adjustment',
  failed_pin_attempt: 'Failed PIN',
  auth_failed: 'Auth Failed',
  auth_login: 'Auth Login',
  shift_closed: 'Shift Closed',
  terminal_locked: 'Terminal Locked',
  terminal_unlocked: 'Terminal Unlocked',
  staff_pin_reset: 'PIN Rotated',
  rbac_blocked: 'Access Blocked',
};

function getCategoryBadgeClass(cat: SecurityAuditCategory): string {
  switch (cat) {
    case 'failed_pin_attempt':
    case 'rbac_blocked':
    case 'void_sale':
      return 'bg-[#E11D48]/10 text-[#E11D48] border-[#E11D48]/25';
    case 'terminal_unlocked':
    case 'staff_pin_reset':
      return 'bg-[#10B981]/10 text-[#059669] border-[#10B981]/25';
    case 'terminal_locked':
      return 'bg-zinc-100 text-zinc-800 border-zinc-300';
    default:
      return 'bg-[#2563EB]/10 text-[#2563EB] border-[#2563EB]/25';
  }
}

export const SecurityAuditTrailScreen: React.FC = () => {
  const {
    currentUser,
    navigateTo,
    securityAuditEvents,
    activeBusinessRules,
    updateBusinessRules,
    formatAmount,
    recordPosAuditEvent,
  } = usePaySync();

  const [categoryFilter, setCategoryFilter] = useState<'all' | SecurityAuditCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const access = canAccessModule(currentUser?.role || 'cashier', 'security_audit');
  if (!access.allowed) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16">
        <div
          data-testid="security-audit-access-denied"
          className="bg-white border border-[#E11D48]/30 rounded-2xl p-8 text-center space-y-4 spatial-card"
        >
          <div className="w-14 h-14 rounded-2xl bg-[#E11D48]/10 text-[#E11D48] flex items-center justify-center mx-auto">
            <ShieldAlert className="w-7 h-7" />
          </div>
          <h2 className="text-xl font-bold text-[#09090B]">
            Access Denied — Restricted Security Audit
          </h2>
          <p className="text-xs text-zinc-600 max-w-md mx-auto leading-relaxed">
            {access.reason ||
              'Security & POS Audit Trail controls are restricted to Store Owners, Branch Managers, and Supervisors.'}
          </p>
          <button
            type="button"
            onClick={() => navigateTo('/app/pos', 'cashier')}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold cursor-pointer"
          >
            <span>← Return to POS Register</span>
          </button>
        </div>
      </div>
    );
  }

  const currentIdleTimeout: IdleLockTimeoutSetting =
    activeBusinessRules?.posGuardrails?.posIdleLockTimeout || '15m';

  const handleIdleTimeoutChange = (nextSetting: IdleLockTimeoutSetting) => {
    updateBusinessRules({
      posGuardrails: {
        ...activeBusinessRules.posGuardrails,
        posIdleLockTimeout: nextSetting,
      },
    });
    const optionLabel =
      IDLE_LOCK_OPTIONS.find((opt) => opt.value === nextSetting)?.label || nextSetting;
    recordPosAuditEvent({
      category: 'pin_override',
      actorName: currentUser?.name || 'Owner',
      actorRole: currentUser?.role || 'owner',
      authorizedBy: currentUser?.name || 'Owner',
      details: `Updated POS Idle Auto-Lock timeout to ${optionLabel}.`,
    });
    setSavedNotice(`POS Idle Auto-Lock updated to ${optionLabel}.`);
    setTimeout(() => setSavedNotice(null), 3500);
  };

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return securityAuditEvents.filter((evt) => {
      if (categoryFilter !== 'all' && evt.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        evt.actorName.toLowerCase().includes(q) ||
        (evt.authorizedBy || '').toLowerCase().includes(q) ||
        evt.branchName.toLowerCase().includes(q) ||
        evt.details.toLowerCase().includes(q) ||
        CATEGORY_LABELS[evt.category].toLowerCase().includes(q)
      );
    });
  }, [securityAuditEvents, categoryFilter, searchQuery]);

  const kpis = useMemo(() => {
    return {
      total: securityAuditEvents.length,
      failedPins: securityAuditEvents.filter((e) => e.category === 'failed_pin_attempt').length,
      locks: securityAuditEvents.filter(
        (e) => e.category === 'terminal_locked' || e.category === 'terminal_unlocked'
      ).length,
      overrides: securityAuditEvents.filter(
        (e) =>
          e.category === 'pin_override' ||
          e.category === 'discount_override' ||
          e.category === 'void_sale'
      ).length,
    };
  }, [securityAuditEvents]);

  const handleExportCsv = () => {
    const headers = [
      'Timestamp',
      'Category',
      'Branch',
      'Actor',
      'Role',
      'Authorized By',
      'Amount',
      'Details',
    ];
    const escapeCell = (val: unknown) => {
      const s = String(val ?? '');
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const rows = filteredEvents.map((e) => [
      new Date(e.timestamp).toISOString(),
      CATEGORY_LABELS[e.category] || e.category,
      e.branchName,
      e.actorName,
      e.actorRole,
      e.authorizedBy || '',
      e.amount !== undefined ? e.amount : '',
      e.details,
    ]);
    const csv = [headers, ...rows].map((r) => r.map(escapeCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mbiteos-security-audit-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div data-testid="security-audit-screen" className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Header Banner */}
      <div className="bg-white border border-[#E4E4E7] rounded-2xl p-6 spatial-card flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-mono text-[10px] font-bold uppercase bg-[#2563EB]/[0.08] text-[#2563EB] border border-[#2563EB]/25">
              <ShieldCheck className="w-3.5 h-3.5" />
              SECURITY &amp; POS AUDIT TRAIL
            </span>
          </div>
          <h1 className="text-2xl font-extrabold text-[#09090B] tracking-tight">
            Security Controls &amp; POS Audit Log
          </h1>
          <p className="text-xs sm:text-sm text-zinc-600 mt-1 max-w-2xl">
            Configure POS idle auto-lock guardrails and inspect every PIN override, voided cart, failed PIN attempt, and register lock event across branches.
          </p>
        </div>

        <button
          type="button"
          data-testid="security-audit-export-csv-btn"
          onClick={handleExportCsv}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold transition cursor-pointer tactile-btn-shadow shrink-0"
        >
          <Download className="w-3.5 h-3.5 text-[#10B981]" />
          <span>Export Audit CSV</span>
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-[#E4E4E7] rounded-xl p-4">
          <div className="font-mono text-[10px] font-bold uppercase text-zinc-500">
            Recorded Events
          </div>
          <div className="font-mono text-2xl font-extrabold text-[#09090B] mt-1 tabular-nums">
            {kpis.total}
          </div>
        </div>
        <div className="bg-white border border-[#E4E4E7] rounded-xl p-4">
          <div className="font-mono text-[10px] font-bold uppercase text-zinc-500">
            PIN Overrides &amp; Voids
          </div>
          <div className="font-mono text-2xl font-extrabold text-[#2563EB] mt-1 tabular-nums">
            {kpis.overrides}
          </div>
        </div>
        <div className="bg-white border border-[#E4E4E7] rounded-xl p-4">
          <div className="font-mono text-[10px] font-bold uppercase text-zinc-500">
            Register Lock Events
          </div>
          <div className="font-mono text-2xl font-extrabold text-[#10B981] mt-1 tabular-nums">
            {kpis.locks}
          </div>
        </div>
        <div className="bg-white border border-[#E4E4E7] rounded-xl p-4">
          <div className="font-mono text-[10px] font-bold uppercase text-zinc-500">
            Failed PIN Attempts
          </div>
          <div className="font-mono text-2xl font-extrabold text-[#E11D48] mt-1 tabular-nums">
            {kpis.failedPins}
          </div>
        </div>
      </div>

      {/* Card 1: POS Terminal Idle Auto-Lock Policy */}
      <section className="bg-white border border-[#E4E4E7] rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#2563EB]/10 text-[#2563EB] flex items-center justify-center shrink-0">
              <Lock className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#09090B]">
                POS Terminal Idle Auto-Lock Policy
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                Automatically locks open checkout tills after inactivity while preserving held cart items. Cashiers can also click <strong>Lock</strong> anytime.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Clock className="w-3.5 h-3.5 text-zinc-400" />
            <select
              aria-label="POS idle auto-lock timeout"
              data-testid="security-idle-lock-select"
              value={currentIdleTimeout}
              onChange={(e) => handleIdleTimeoutChange(e.target.value as IdleLockTimeoutSetting)}
              className="px-3 py-2 rounded-xl border border-[#E4E4E7] bg-[#F7F7F5] text-xs font-semibold text-[#09090B] focus:outline-none focus:border-[#2563EB]"
            >
              {IDLE_LOCK_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {savedNotice && (
          <div className="px-3 py-2 rounded-xl bg-[#10B981]/10 border border-[#10B981]/25 text-xs font-semibold text-[#059669]">
            {savedNotice}
          </div>
        )}
      </section>

      {/* Card 2: Filterable Audit Trail Table */}
      <section className="bg-white border border-[#E4E4E7] rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E4E4E7] flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#F7F7F5]/60">
          <div className="relative flex-1 max-w-md">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search actor, authorizer, branch, or details..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#E4E4E7] bg-white text-xs text-[#09090B] focus:outline-none focus:border-[#2563EB]"
            />
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="audit-cat-filter" className="text-xs font-semibold text-zinc-500">
              Event Type:
            </label>
            <select
              id="audit-cat-filter"
              value={categoryFilter}
              onChange={(e) =>
                setCategoryFilter(e.target.value as 'all' | SecurityAuditCategory)
              }
              className="px-3 py-2 rounded-xl border border-[#E4E4E7] bg-white text-xs font-semibold text-[#09090B] focus:outline-none focus:border-[#2563EB]"
            >
              <option value="all">All Security Events ({securityAuditEvents.length})</option>
              {(Object.keys(CATEGORY_LABELS) as SecurityAuditCategory[]).map((cat) => (
                <option key={cat} value={cat}>
                  {CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredEvents.length === 0 ? (
          <div className="py-12 text-center text-xs text-zinc-500">
            No security or POS audit events match your current filters yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#E4E4E7] bg-[#F7F7F5] font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                  <th className="py-3 px-4">Timestamp</th>
                  <th className="py-3 px-3">Event</th>
                  <th className="py-3 px-3">Branch</th>
                  <th className="py-3 px-3">Actor</th>
                  <th className="py-3 px-3">Authorized By</th>
                  <th className="py-3 px-3">Details</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E4E7]">
                {filteredEvents.map((evt) => (
                  <tr key={evt.id} className="hover:bg-[#F7F7F5]/60">
                    <td className="py-3 px-4 font-mono text-[11px] text-zinc-600 whitespace-nowrap">
                      {new Date(evt.timestamp).toLocaleString()}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-md border font-mono text-[10px] font-bold ${getCategoryBadgeClass(
                          evt.category
                        )}`}
                      >
                        {CATEGORY_LABELS[evt.category] || evt.category}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-medium text-[#09090B] whitespace-nowrap">
                      {evt.branchName}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="font-semibold text-[#09090B]">{evt.actorName}</div>
                      <div className="font-mono text-[10px] uppercase text-zinc-500">
                        {evt.actorRole}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-zinc-700 whitespace-nowrap">
                      {evt.authorizedBy || '—'}
                    </td>
                    <td className="py-3 px-3 text-zinc-700 max-w-md">{evt.details}</td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-[#09090B] whitespace-nowrap">
                      {evt.amount !== undefined ? formatAmount(evt.amount) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
