import React, { useState } from 'react';
import { usePaySync } from '../context/PaySyncContext';
import { VirtualAccount } from '../types/paysync';
import {
  CreditCard,
  Building2,
  Cpu,
  Radio,
  CheckCircle2,
  Plus,
  RefreshCw,
  Search,
  ExternalLink,
  Zap,
  Sliders,
  ChevronRight,
  ShieldCheck,
  Smartphone,
  Unlink,
  Link2,
} from 'lucide-react';

export const VirtualAccountTerminalHub: React.FC = () => {
  const {
    terminals,
    virtualAccounts,
    bindVirtualAccountToTerminal,
    branches,
    activeBranchId,
    setActiveBranchId,
  } = usePaySync();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTerminal, setSelectedTerminal] = useState<any | null>(null);
  const [selectedAccountId, setSelectedAccountId] = useState<string>('');
  const [isBindingModalOpen, setIsBindingModalOpen] = useState(false);
  const [filterProvider, setFilterProvider] = useState<string>('all');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Group accounts
  const unassignedAccounts = virtualAccounts.filter((va) => !va.terminalId);

  // Filter terminals
  const filteredTerminals = terminals.filter((term) => {
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      const match =
        term.name.toLowerCase().includes(q) ||
        term.serialNumber.toLowerCase().includes(q) ||
        term.assignedCounter.toLowerCase().includes(q) ||
        term.provider.toLowerCase().includes(q);
      if (!match) return false;
    }
    return true;
  });

  const handleOpenBindModal = (term: any) => {
    setSelectedTerminal(term);
    // Find currently bound account if any
    const bound = virtualAccounts.find((va) => va.terminalId === term.id || va.terminalName === term.name);
    setSelectedAccountId(bound ? bound.id : unassignedAccounts[0]?.id || '');
    setIsBindingModalOpen(true);
  };

  const handleSaveBinding = async () => {
    if (!selectedTerminal) return;
    setIsSubmitting(true);
    try {
      if (selectedAccountId === 'UNBIND') {
        // Find currently bound account
        const bound = virtualAccounts.find(
          (va) => va.terminalId === selectedTerminal.id || va.terminalName === selectedTerminal.name
        );
        if (bound) {
          await bindVirtualAccountToTerminal(bound.id, null);
        }
      } else if (selectedAccountId) {
        await bindVirtualAccountToTerminal(selectedAccountId, selectedTerminal.id);
      }
      setIsBindingModalOpen(false);
      setSelectedTerminal(null);
    } catch (e) {
      console.error(e);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 pb-20">
      {/* Top Header */}
      <div className="bg-white border-b border-[#E2E8F0] px-6 py-4 sticky top-14 z-30 shadow-xs">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
              <span>Settings & Infrastructure</span>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
              <span className="text-blue-600 font-bold">Virtual Account & Terminal Hub</span>
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-mono font-bold ml-2">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                AUTO-ROUTING ACTIVE
              </span>
            </div>
            <h1 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-3">
              Terminal Desk & Virtual Account Self-Service Hub
            </h1>
            <p className="text-xs text-slate-500 mt-1 max-w-2xl">
              Bind unique merchant virtual accounts (Moniepoint, OPay, Squad, Paystack) directly to physical cashier checkout desks.
              Incoming bank transfers are automatically piped to that desk's real-time checkout till.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="bg-slate-100 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold flex items-center gap-2 text-slate-700">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>Pool Available: <strong>{unassignedAccounts.length}</strong> Unbound Accounts</span>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-6 py-6 space-y-6">
        {/* Search & Provider Filters */}
        <div className="bg-white p-4 rounded-xl border border-[#E2E8F0] shadow-xs flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="relative flex-1 w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search counter desk name, terminal serial number, or provider..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-xs font-medium border border-[#E2E8F0] rounded-lg bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="flex items-center gap-2 text-xs font-semibold">
            <span className="text-slate-500">Filter:</span>
            <select
              value={filterProvider}
              onChange={(e) => setFilterProvider(e.target.value)}
              className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-1.5 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">All Terminal Hardware</option>
              <option value="Moniepoint">Moniepoint POS</option>
              <option value="OPay">OPay SmartPOS</option>
              <option value="Squad GTCO">Squad GTCO</option>
            </select>
          </div>
        </div>

        {/* Card Grid Layout for Physical Desks / Terminals */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredTerminals.map((term) => {
            const boundAccount = virtualAccounts.find(
              (va) => va.terminalId === term.id || va.terminalName === term.name
            );

            return (
              <div
                key={term.id}
                className="bg-white rounded-xl border border-[#E2E8F0] shadow-xs hover:border-blue-400 transition-all p-5 flex flex-col justify-between space-y-4"
              >
                <div>
                  {/* Top Status & Provider Badge */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
                        <Smartphone className="w-4 h-4" />
                      </div>
                      <div>
                        <h3 className="font-bold text-sm text-slate-900">{term.name}</h3>
                        <p className="text-[11px] text-slate-500">{term.assignedCounter}</p>
                      </div>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                        term.status === 'online'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          term.status === 'online' ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'
                        }`}
                      />
                      {term.status.toUpperCase()}
                    </span>
                  </div>

                  {/* Bound Virtual Account Panel */}
                  <div className="mt-4 p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-2">
                    <div className="flex items-center justify-between text-[10px] uppercase font-bold tracking-wider text-slate-500">
                      <span>Bound Settlement Account</span>
                      <span className="font-mono text-blue-600">
                        {boundAccount ? boundAccount.provider.toUpperCase() : 'NO ACCOUNT'}
                      </span>
                    </div>

                    {boundAccount ? (
                      <div>
                        <div className="font-mono text-base font-black text-slate-900 tracking-tight flex items-center gap-2">
                          <span>{boundAccount.accountNumber}</span>
                          <span className="text-[10px] font-sans font-bold px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-800">
                            Active
                          </span>
                        </div>
                        <div className="text-[11px] font-medium text-slate-600 mt-0.5">
                          {boundAccount.accountName}
                        </div>
                        <div className="text-[10px] font-mono text-emerald-600 font-semibold mt-1 flex items-center gap-1">
                          <Radio className="w-3 h-3 text-emerald-500 animate-pulse" />
                          <span>WS Listener: terminal:{term.id}</span>
                        </div>
                      </div>
                    ) : (
                      <div className="py-2 text-center text-slate-400">
                        <Unlink className="w-5 h-5 mx-auto text-slate-300 mb-1" />
                        <p className="text-xs font-semibold text-slate-600">No Dedicated Virtual Account</p>
                        <p className="text-[10px] text-slate-400">
                          Cashier at this desk cannot receive dedicated instant transfer alerts.
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Terminal Specs */}
                  <div className="mt-3 text-[11px] text-slate-500 grid grid-cols-2 gap-2 pt-2 border-t border-slate-100">
                    <div>
                      <span className="text-slate-400">Serial No: </span>
                      <strong className="font-mono text-slate-700">{term.serialNumber}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400">Assigned: </span>
                      <strong className="text-slate-700">{term.assignedCashier}</strong>
                    </div>
                  </div>
                </div>

                {/* Footer Action Button */}
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => handleOpenBindModal(term)}
                    className="w-full py-2 px-3 rounded-lg bg-white hover:bg-slate-50 text-slate-800 border border-[#E2E8F0] text-xs font-bold transition flex items-center justify-center gap-1.5 shadow-xs cursor-pointer hover:border-slate-400"
                  >
                    <Link2 className="w-3.5 h-3.5 text-blue-600" />
                    <span>{boundAccount ? 'Change / Rebind Account' : 'Bind Virtual Account'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Interactive Account Binding Modal */}
      {isBindingModalOpen && selectedTerminal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-[#E2E8F0] rounded-2xl max-w-lg w-full p-6 text-slate-900 shadow-2xl space-y-4">
            <div className="flex items-center gap-3 border-b border-[#E2E8F0] pb-3">
              <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center font-bold">
                <Link2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-base text-slate-900">
                  Bind Virtual Account to Desk
                </h3>
                <p className="text-xs text-slate-500">
                  Routing for <strong>{selectedTerminal.name}</strong> ({selectedTerminal.assignedCounter})
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <label className="text-xs font-bold text-slate-700 block">
                Select Virtual Settlement Account from Merchant Pool:
              </label>

              <select
                value={selectedAccountId}
                onChange={(e) => setSelectedAccountId(e.target.value)}
                className="w-full text-xs font-mono font-medium p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">-- Choose Account --</option>
                <option value="UNBIND" className="text-rose-600 font-bold">
                  ✖ [Unbind Any Existing Account]
                </option>
                {virtualAccounts.map((va) => {
                  const isCurrent = va.terminalId === selectedTerminal.id;
                  const isOther = Boolean(va.terminalId && va.terminalId !== selectedTerminal.id);
                  return (
                    <option key={va.id} value={va.id} disabled={isOther}>
                      {va.accountNumber} • {va.provider.toUpperCase()} • {va.accountName}{' '}
                      {isCurrent ? '(CURRENTLY BOUND)' : isOther ? `(Bound to Desk)` : '(AVAILABLE)'}
                    </option>
                  );
                })}
              </select>

              <div className="p-3 bg-blue-50 rounded-xl border border-blue-200 text-xs text-blue-800 space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-blue-600" />
                  <span>Real-Time WebSocket Routing Guarantee</span>
                </div>
                <p className="text-[11px] text-blue-700">
                  When a customer transfers funds to this dedicated account, the cashier at this checkout till
                  receives an immediate audio confirmation and one-click receipt print prompt.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => setIsBindingModalOpen(false)}
                className="px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveBinding}
                disabled={isSubmitting}
                className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {isSubmitting ? 'Saving Binding...' : 'Activate Binding'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
