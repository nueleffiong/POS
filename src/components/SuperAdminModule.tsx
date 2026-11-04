import React, { useState } from 'react';
import { usePaySync } from '../context/PaySyncContext';
import { TenantMerchant, BankRailHealth, WebhookTechnicalLog } from '../types/paysync';
import { formatNaira } from '../utils/reconciliation';
import { speakAlert } from '../utils/speech';
import {
  aggregateTenantsByNigerianState,
  calculateWebhookHealthMetrics,
} from '../utils/enterpriseScaleLogic';
import {
  ShieldAlert,
  Server,
  Zap,
  Radio,
  Building,
  Users,
  DollarSign,
  TrendingUp,
  Activity,
  CheckCircle,
  AlertTriangle,
  RotateCcw,
  Plus,
  ArrowUpRight,
  Sliders,
  X,
  ExternalLink,
  Cpu,
  Database,
  Lock,
  CloudRain,
  Layers,
  Globe,
  Gauge,
  Send,
} from 'lucide-react';

export const SuperAdminModule: React.FC = () => {
  const {
    tenants,
    currentTenant,
    setCurrentTenant,
    addTenant,
    updateTenantStatus,
    extendTenantSubscription,
    bankRails,
    overrideBankRail,
    webhookLogs,
    simulateIncomingWebhook,
    setActiveModule,
    asyncWebhookQueue,
    ingestAsyncWebhook,
    nationwideBankAlert,
    broadcastNationwideBankAlert,
    dismissNationwideBankAlert,
    activeBranchTopic,
  } = usePaySync();

  // Active Sub-Tab
  const [activeTab, setActiveTab] = useState<'tenants' | 'webhooks' | 'rails' | 'billing' | 'scale_engine'>('tenants');

  // Search & Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [tierFilter, setTierFilter] = useState('All');

  // Module 10: Enterprise Scale Engine Local States
  const [customBankInput, setCustomBankInput] = useState('GTBank');
  const [customIssueInput, setCustomIssueInput] = useState('NIBSS Inward Transfer Congestion');
  const [testWebhookLatency, setTestWebhookLatency] = useState<number | null>(null);
  const [schemaTab, setSchemaTab] = useState<'tables' | 'indexes' | 'rls'>('tables');

  const webhookHealth = calculateWebhookHealthMetrics(webhookLogs, asyncWebhookQueue.length);
  const stateAggregations = aggregateTenantsByNigerianState(tenants);

  // Provision Tenant Modal
  const [provisionModalOpen, setProvisionModalOpen] = useState(false);
  const [upgradeModalTenant, setUpgradeModalTenant] = useState<TenantMerchant | null>(null);

  const [newStoreForm, setNewStoreForm] = useState({
    businessName: '',
    ownerName: '',
    ownerPhone: '',
    location: '',
    state: 'Lagos',
    subscriptionTier: 'Growth' as TenantMerchant['subscriptionTier'],
    terminalsCount: 2,
  });

  const filteredTenants = tenants.filter((t) => {
    const matchesSearch =
      t.businessName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.ownerName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.location.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesTier = tierFilter === 'All' || t.subscriptionTier === tierFilter;
    return matchesSearch && matchesTier;
  });

  // Aggregated Platform SaaS KPIs
  const totalStores = 342 + (tenants.length - 4);
  const totalMrr = 6840000 + (tenants.length - 4) * 20000;
  const platformGmv = 148200000 + tenants.reduce((s, t) => s + t.monthlyGmv, 0);

  const handleSaveNewTenant = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStoreForm.businessName) return;

    addTenant({
      businessName: newStoreForm.businessName,
      ownerName: newStoreForm.ownerName,
      ownerPhone: newStoreForm.ownerPhone,
      location: newStoreForm.location || `${newStoreForm.state}, Nigeria`,
      state: newStoreForm.state,
      subscriptionTier: newStoreForm.subscriptionTier,
      terminalsCount: newStoreForm.terminalsCount,
    });

    setProvisionModalOpen(false);
    speakAlert(`New tenant ${newStoreForm.businessName} provisioned on PaySync platform.`);
  };

  const handleImpersonate = (tenant: TenantMerchant) => {
    setCurrentTenant(tenant);
    speakAlert(`Impersonating ${tenant.businessName}. Switched to Cashier workspace.`);
    setActiveModule('cashier');
  };

  const handleToggleRailStatus = (rail: BankRailHealth) => {
    const nextStatus =
      rail.status === 'optimal' || rail.status === 'instant' || rail.status === 'fast'
        ? 'delay'
        : rail.status === 'delay' || rail.status === 'degraded'
        ? 'failure'
        : 'instant';
    overrideBankRail(rail.id, {
      status: nextStatus as any,
      uptime: nextStatus === 'instant' ? 99.8 : nextStatus === 'delay' ? 84.5 : 0.0,
      successRate: nextStatus === 'instant' ? 99.8 : nextStatus === 'delay' ? 84.5 : 0.0,
    });
    speakAlert(`Bank rail ${rail.bankName || rail.rail} switched to ${nextStatus}.`);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Super Admin Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-900 text-white p-6 rounded-2xl border border-slate-800 shadow-xl">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-mono font-bold uppercase tracking-wider border border-amber-500/30">
              SaaS HQ Operational Matrix
            </span>
            <span className="text-xs text-slate-400">Environment: Production (Lagos DC-1)</span>
          </div>
          <h1 className="text-2xl font-black tracking-tight text-white">PaySync Super Admin HQ</h1>
          <p className="text-xs text-slate-300 max-w-xl">
            Central orchestration console for multi-tenant merchant supermarkets, physical ECR hardware fleets, and
            interbank NIBSS switch health.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {/* Dispatch Webhook Button */}
          <button
            type="button"
            onClick={() => simulateIncomingWebhook()}
            className="flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition shadow-md cursor-pointer"
          >
            <Zap className="w-4 h-4 text-emerald-200" />
            <span>Broadcast NIBSS Webhook</span>
          </button>

          {/* Provision Store Button */}
          <button
            type="button"
            onClick={() => setProvisionModalOpen(true)}
            className="flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold transition shadow-md cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Provision Merchant Store</span>
          </button>
        </div>
      </div>

      {/* Platform SaaS KPIs Grid */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        {/* Total Stores */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Active Store Merchants</div>
          <div className="text-2xl font-black text-slate-900 tabular-nums mt-1">{totalStores}</div>
          <div className="text-[10px] text-emerald-600 font-semibold mt-0.5">+18 onboarded this month</div>
        </div>

        {/* SaaS MRR */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Platform SaaS MRR</div>
          <div className="text-2xl font-black text-blue-700 tabular-nums mt-1">{formatNaira(totalMrr)}</div>
          <div className="text-[10px] text-slate-400 mt-0.5">Recurring software license fees</div>
        </div>

        {/* Processed GMV */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Total Processed GMV</div>
          <div className="text-2xl font-black text-slate-900 tabular-nums mt-1">{formatNaira(platformGmv)}</div>
          <div className="text-[10px] text-slate-400 mt-0.5">Across Moniepoint & OPay rails</div>
        </div>

        {/* Webhook Delivery Rate */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Webhook Success Rate</div>
          <div className="text-2xl font-black text-emerald-600 tabular-nums mt-1">99.94%</div>
          <div className="text-[10px] text-emerald-700 font-semibold mt-0.5">Avg latency: 138ms</div>
        </div>

        {/* Fleet Terminals */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Connected Terminals</div>
          <div className="text-2xl font-black text-slate-900 tabular-nums mt-1">820</div>
          <div className="text-[10px] text-slate-400 mt-0.5">Moniepoint (512) · OPay (308)</div>
        </div>
      </div>

      {/* Navigation Sub-Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
        <button
          type="button"
          onClick={() => setActiveTab('tenants')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-2 ${
            activeTab === 'tenants' ? 'bg-blue-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Building className="w-4 h-4" />
          <span>Tenant Merchants ({tenants.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('webhooks')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-2 ${
            activeTab === 'webhooks' ? 'bg-blue-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Activity className="w-4 h-4" />
          <span>Technical Webhook Stream ({webhookLogs.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('rails')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-2 ${
            activeTab === 'rails' ? 'bg-blue-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Sliders className="w-4 h-4" />
          <span>Payment Rails & Killswitches ({bankRails.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('scale_engine')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-2 ${
            activeTab === 'scale_engine'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'bg-white text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Cpu className="w-4 h-4 text-emerald-500" />
          <span>Enterprise Scale Engine & RLS</span>
        </button>
      </div>

      {/* TAB 1: TENANT MERCHANTS TABLE */}
      {activeTab === 'tenants' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden space-y-4">
          {/* Filters Bar */}
          <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search merchant name, owner or location..."
                className="px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs min-w-[240px]"
              />

              <div className="flex items-center gap-1.5">
                <span className="text-slate-500">Plan:</span>
                <select
                  value={tierFilter}
                  onChange={(e) => setTierFilter(e.target.value)}
                  className="px-2.5 py-1 bg-white border border-slate-300 rounded-md text-xs font-medium"
                >
                  <option value="All">All Plans</option>
                  <option value="Starter">Starter (₦7,500)</option>
                  <option value="Growth">Growth (₦20,000)</option>
                  <option value="Enterprise">Enterprise (₦45,000)</option>
                </select>
              </div>
            </div>

            <div className="text-xs text-slate-500">
              Showing <strong className="text-slate-900">{filteredTenants.length}</strong> stores
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-600 uppercase font-semibold text-[10px] tracking-wider border-b border-slate-200">
                  <th className="py-3 px-4">Store / Business Name</th>
                  <th className="py-3 px-4">Proprietor Contact</th>
                  <th className="py-3 px-4">Location</th>
                  <th className="py-3 px-4 text-center">Plan Tier</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-center">Hardware Terminals</th>
                  <th className="py-3 px-4 text-right">Monthly GMV (₦)</th>
                  <th className="py-3 px-4 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredTenants.map((tenant) => (
                  <tr key={tenant.id} className="hover:bg-slate-50 transition">
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900 flex items-center gap-1.5">
                        {tenant.businessName}
                        {currentTenant.id === tenant.id && (
                          <span className="px-1.5 py-0.2 rounded bg-blue-100 text-blue-800 text-[9px] font-bold">
                            CURRENT
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-400">Joined {tenant.joinedDate}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-800">{tenant.ownerName}</div>
                      <div className="text-[10px] text-slate-500 font-mono">{tenant.ownerPhone}</div>
                    </td>
                    <td className="py-3 px-4 text-slate-600">{tenant.location}</td>
                    <td className="py-3 px-4 text-center">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          tenant.subscriptionTier === 'Enterprise'
                            ? 'bg-purple-100 text-purple-800'
                            : tenant.subscriptionTier === 'Growth'
                            ? 'bg-blue-100 text-blue-800'
                            : 'bg-slate-100 text-slate-800'
                        }`}
                      >
                        {tenant.subscriptionTier}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          tenant.status === 'Active'
                            ? 'bg-emerald-100 text-emerald-800'
                            : tenant.status === 'Trial'
                            ? 'bg-blue-100 text-blue-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {tenant.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center font-bold text-slate-800">
                      {tenant.terminalsCount} Terminals
                    </td>
                    <td className="py-3 px-4 text-right font-black text-slate-900 tabular-nums">
                      {formatNaira(tenant.monthlyGmv)}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleImpersonate(tenant)}
                          className="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 text-white rounded text-[11px] font-bold transition flex items-center gap-1 cursor-pointer"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>Impersonate</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setUpgradeModalTenant(tenant)}
                          className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-[11px] font-medium border border-slate-300"
                        >
                          Upgrade
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: TECHNICAL WEBHOOK STREAM */}
      {activeTab === 'webhooks' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 bg-slate-900 text-white flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Radio className="w-4 h-4 text-emerald-400 animate-pulse" />
              <h3 className="font-bold text-xs uppercase tracking-wider">
                Cryptographic Webhook Stream & Signature Verification
              </h3>
            </div>
            <button
              type="button"
              onClick={() => simulateIncomingWebhook()}
              className="px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-xs font-bold transition cursor-pointer"
            >
              Trigger Test Webhook
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-600 uppercase font-semibold text-[10px] tracking-wider border-b border-slate-200">
                  <th className="py-3 px-4">Timestamp</th>
                  <th className="py-3 px-4">Tenant Store</th>
                  <th className="py-3 px-4">Provider Gateway</th>
                  <th className="py-3 px-4">NIBSS Session ID</th>
                  <th className="py-3 px-4 text-right">Amount (₦)</th>
                  <th className="py-3 px-4 text-center">Latency</th>
                  <th className="py-3 px-4 text-center">HTTP Status</th>
                  <th className="py-3 px-4 text-center">HMAC Signature</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {webhookLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50 font-mono text-[11px]">
                    <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                      {new Date(log.timestamp).toLocaleTimeString('en-NG')}
                    </td>
                    <td className="py-3 px-4 font-sans font-bold text-slate-900">{log.tenantName}</td>
                    <td className="py-3 px-4 font-sans text-slate-700">{log.provider}</td>
                    <td className="py-3 px-4 text-slate-600 max-w-xs truncate">{log.sessionId}</td>
                    <td className="py-3 px-4 text-right font-bold text-slate-900 tabular-nums">
                      {formatNaira(log.amount)}
                    </td>
                    <td className="py-3 px-4 text-center text-slate-600">{log.latencyMs}ms</td>
                    <td className="py-3 px-4 text-center">
                      <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                        {log.httpStatus} OK
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-bold text-[10px] border border-blue-200">
                        VALID HMAC-SHA256 ✓
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: PAYMENT RAILS HEALTH & KILLSWITCHES */}
      {activeTab === 'rails' && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="border-b border-slate-200 pb-3">
            <h3 className="font-bold text-sm text-slate-900">Interbank Switch Rails & Manual Killswitches</h3>
            <p className="text-xs text-slate-500">
              Simulate or override individual bank switch downtime. PaySync dynamically reroutes traffic to optimal rails.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {bankRails.map((rail) => (
              <div
                key={rail.id}
                className="bg-slate-50 p-4 rounded-xl border border-slate-200 flex flex-col justify-between space-y-3"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <h4 className="font-bold text-sm text-slate-900">{rail.bankName || rail.rail}</h4>
                    <p className="text-[11px] text-slate-500 font-mono">
                      Channel: {(rail.channel || 'nip_transfer').toUpperCase()}
                    </p>
                  </div>

                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                      rail.status === 'optimal' || rail.status === 'instant' || rail.status === 'fast'
                        ? 'bg-emerald-100 text-emerald-800'
                        : rail.status === 'degraded' || rail.status === 'delay'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    {rail.status}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs py-2 border-y border-slate-200 text-slate-600">
                  <div>
                    <span className="text-slate-400 block text-[10px]">Success Rate:</span>
                    <span className="font-bold text-slate-900 tabular-nums">
                      {rail.successRate ?? rail.uptime}%
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">Average Latency:</span>
                    <span className="font-bold text-slate-900 tabular-nums">
                      {rail.averageLatencySeconds ?? rail.latencySeconds}s
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <span className="text-[10px] text-slate-500">
                    Last ping: {new Date(rail.lastUpdated || Date.now()).toLocaleTimeString()}
                  </span>

                  <button
                    type="button"
                    onClick={() => handleToggleRailStatus(rail)}
                    className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold transition flex items-center gap-1 cursor-pointer"
                  >
                    <Sliders className="w-3.5 h-3.5 text-amber-400" />
                    <span>Cycle Rail Status</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: ENTERPRISE SCALING & WEBHOOK ENGINE (MODULE 10) */}
      {activeTab === 'scale_engine' && (
        <div className="space-y-6">
          {/* 1. LIVE GLOBAL WEBHOOK HEALTH GAUGE */}
          <div className="bg-slate-900 text-white rounded-2xl p-6 border border-slate-800 shadow-xl relative overflow-hidden">
            <div className="absolute top-0 right-0 w-96 h-96 bg-blue-600/10 rounded-full blur-3xl pointer-events-none" />

            <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-slate-800">
              <div className="flex items-center gap-3">
                <div className="p-3 bg-emerald-500/20 text-emerald-400 rounded-xl border border-emerald-500/30">
                  <Gauge className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-extrabold text-base text-white">Live Global Webhook Ingestion Engine</h3>
                    <span className="text-[10px] font-bold uppercase tracking-wider bg-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded border border-emerald-500/30">
                      Sub-50ms SLA Active
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">
                    High-throughput asynchronous queue worker processing Monnify (NIBSS) & OPay webhooks across 10,000+ stores
                  </p>
                </div>
              </div>

              {/* Fast Test Ingestion Trigger */}
              <button
                type="button"
                onClick={() => {
                  const testSession = `NIP-SCALE-${Date.now()}`;
                  const testAmt = 42500;
                  const res = ingestAsyncWebhook(
                    '/api/v1/webhooks/monnify',
                    {
                      session_id: testSession,
                      rrn: `RRN-${Math.floor(100000 + Math.random() * 900000)}`,
                      amount: testAmt,
                      sender_name: 'Enterprise Stress Tester',
                      sender_bank: 'Moniepoint MFB',
                      channel: 'nip_transfer',
                    },
                    { 'monnify-signature': 'sig-test-valid' }
                  );
                  setTestWebhookLatency(res.latencyMs);
                  speakAlert(`Async webhook ingested in ${res.latencyMs} milliseconds.`);
                }}
                className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold transition shadow-md cursor-pointer"
              >
                <Zap className="w-4 h-4 text-amber-300 fill-amber-300" />
                <span>Dispatch High-Throughput Test Webhook</span>
              </button>
            </div>

            {/* Health Metrics Gauges */}
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4 pt-6">
              <div className="bg-slate-950/80 p-4 rounded-xl border border-slate-800">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Webhooks Ingested Today</div>
                <div className="text-2xl font-black text-white tabular-nums mt-1">
                  {webhookHealth.totalProcessedToday.toLocaleString()}
                </div>
                <div className="text-[10px] text-emerald-400 font-semibold mt-0.5">Peak 184 requests/sec</div>
              </div>

              <div className="bg-slate-950/80 p-4 rounded-xl border border-slate-800">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Average Ingestion Latency</div>
                <div className="text-2xl font-black text-emerald-400 tabular-nums mt-1">
                  {testWebhookLatency ? `${testWebhookLatency}ms` : `${webhookHealth.avgLatencyMs}ms`}
                </div>
                <div className="text-[10px] text-emerald-300 font-semibold mt-0.5">Under 50ms gateway limit</div>
              </div>

              <div className="bg-slate-950/80 p-4 rounded-xl border border-slate-800">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Delivery Success Rate</div>
                <div className="text-2xl font-black text-blue-400 tabular-nums mt-1">
                  {webhookHealth.successRate}%
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5">0 gateway timeout drops</div>
              </div>

              <div className="bg-slate-950/80 p-4 rounded-xl border border-slate-800">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Replays Blocked (Idempotent)</div>
                <div className="text-2xl font-black text-amber-400 tabular-nums mt-1">
                  {webhookHealth.replaysBlocked}
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5">Unique session_id_or_rrn lock</div>
              </div>

              <div className="bg-slate-950/80 p-4 rounded-xl border border-slate-800">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Async Queue Worker</div>
                <div className="text-2xl font-black text-purple-400 tabular-nums mt-1">
                  {asyncWebhookQueue.length} <span className="text-xs font-normal text-slate-400">enqueued</span>
                </div>
                <div className="text-[10px] text-purple-300 font-semibold mt-0.5">
                  Scoped: {activeBranchTopic}
                </div>
              </div>
            </div>

            {testWebhookLatency && (
              <div className="mt-4 p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-xs flex items-center justify-between text-emerald-300">
                <span>
                  ⚡ <strong>Benchmark Success:</strong> Test webhook received fast 200 OK response in{' '}
                  <strong className="underline">{testWebhookLatency}ms</strong>. Payload enqueued and background worker dispatched real-time alert to{' '}
                  <code>{activeBranchTopic}</code>.
                </span>
                <button
                  type="button"
                  onClick={() => setTestWebhookLatency(null)}
                  className="text-slate-400 hover:text-white text-xs cursor-pointer"
                >
                  Clear
                </button>
              </div>
            )}
          </div>

          {/* 2. ACTIVE TENANTS COUNTER ACROSS NIGERIAN STATES */}
          <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-blue-50 text-blue-600 rounded-xl">
                  <Globe className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm text-slate-900">
                    Active Tenants Counter Across Nigerian States
                  </h3>
                  <p className="text-xs text-slate-500">
                    Real-time retail storefront footprint across Lagos, Port Harcourt, Abuja, Uyo, and Kano
                  </p>
                </div>
              </div>
              <span className="text-xs font-bold text-slate-700 bg-slate-100 px-3 py-1 rounded-full">
                Total Multi-Store Fleet: {totalStores} Merchants
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              {stateAggregations.map((item) => (
                <div
                  key={item.state}
                  className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 hover:bg-white hover:border-blue-400 hover:shadow-md transition-all"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-slate-900">{item.canonicalCity}</span>
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: item.color }}
                      title={`${item.state} State`}
                    />
                  </div>
                  <div className="mt-3">
                    <div className="text-2xl font-black text-slate-900 tabular-nums">{item.tenantCount}</div>
                    <div className="text-[10px] text-slate-500 font-medium">Active Retail Stores</div>
                  </div>
                  <div className="mt-3 pt-3 border-t border-slate-200/80 text-[11px] space-y-1">
                    <div className="flex justify-between text-slate-600">
                      <span>Terminals:</span>
                      <strong className="text-slate-900">{item.totalTerminals}</strong>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>Monthly GMV:</span>
                      <strong className="text-blue-700">{formatNaira(item.totalMonthlyGmv)}</strong>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 3. GLOBAL NETWORK WEATHER OVERRIDE CONTROLS */}
          <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-amber-50 text-amber-600 rounded-xl">
                  <CloudRain className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-extrabold text-sm text-slate-900">
                      Global Network Weather Override Controls
                    </h3>
                    {nationwideBankAlert?.active ? (
                      <span className="text-[10px] font-bold uppercase tracking-wider bg-rose-100 text-rose-700 px-2 py-0.5 rounded-full animate-pulse border border-rose-300">
                        Broadcasting Live to 10,000+ Stores
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full border border-emerald-300">
                        All Interbank Switches Normal
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500">
                    Instantly broadcast emergency bank switch advisories (e.g. GTBank / UBA NIBSS downtime) across all cashier screens nationwide
                  </p>
                </div>
              </div>

              {nationwideBankAlert?.active && (
                <button
                  type="button"
                  onClick={dismissNationwideBankAlert}
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition cursor-pointer"
                >
                  Dismiss / Clear Nationwide Advisory
                </button>
              )}
            </div>

            {/* Quick Preset Buttons */}
            <div>
              <div className="text-xs font-bold text-slate-700 mb-2">Instant Broadcast Presets:</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <button
                  type="button"
                  onClick={() =>
                    broadcastNationwideBankAlert({
                      bankName: 'GTBank',
                      issue: 'NIBSS Inward Transfer Congestion',
                      impact: 'Instant NIP alerts experiencing 25-40 min latency',
                      severity: 'warning',
                      recommendedAction: 'Direct customers to Moniepoint POS or OPay Card payment.',
                    })
                  }
                  className="p-3 text-left rounded-xl border border-amber-300 bg-amber-50/70 hover:bg-amber-100/80 transition cursor-pointer"
                >
                  <div className="font-bold text-xs text-amber-900 flex items-center justify-between">
                    <span>GTBank NIBSS Congestion</span>
                    <Send className="w-3.5 h-3.5 text-amber-600" />
                  </div>
                  <p className="text-[11px] text-amber-800 mt-1">25-40 min delay on inward NIP transfers</p>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    broadcastNationwideBankAlert({
                      bankName: 'UBA',
                      issue: 'Core Banking Switch Throttling',
                      impact: 'USSD and Mobile App transfers failing intermittently',
                      severity: 'critical',
                      recommendedAction: 'Ask for physical debit card insert on OPay POS.',
                    })
                  }
                  className="p-3 text-left rounded-xl border border-rose-300 bg-rose-50/70 hover:bg-rose-100/80 transition cursor-pointer"
                >
                  <div className="font-bold text-xs text-rose-900 flex items-center justify-between">
                    <span>UBA Switch Maintenance</span>
                    <Send className="w-3.5 h-3.5 text-rose-600" />
                  </div>
                  <p className="text-[11px] text-rose-800 mt-1">USSD and mobile transfers intermittent</p>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    broadcastNationwideBankAlert({
                      bankName: 'Zenith Bank',
                      issue: 'Scheduled Cloud Migration',
                      impact: 'Transfer confirmations delayed by 15-20 mins',
                      severity: 'warning',
                      recommendedAction: 'Verify via Moniepoint virtual terminal receipt before release.',
                    })
                  }
                  className="p-3 text-left rounded-xl border border-blue-300 bg-blue-50/70 hover:bg-blue-100/80 transition cursor-pointer"
                >
                  <div className="font-bold text-xs text-blue-900 flex items-center justify-between">
                    <span>Zenith Bank Cloud Migration</span>
                    <Send className="w-3.5 h-3.5 text-blue-600" />
                  </div>
                  <p className="text-[11px] text-blue-800 mt-1">Confirmations delayed by 15-20 mins</p>
                </button>
              </div>
            </div>

            {/* Custom Override Form */}
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
              <div className="text-xs font-bold text-slate-800">Custom Bank Advisory Broadcaster</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Bank Name</label>
                  <input
                    type="text"
                    value={customBankInput}
                    onChange={(e) => setCustomBankInput(e.target.value)}
                    placeholder="e.g. Access Bank"
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Issue / Advisory Message</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={customIssueInput}
                      onChange={(e) => setCustomIssueInput(e.target.value)}
                      placeholder="e.g. Interbank latency detected on NIBSS switch"
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!customBankInput) return;
                        broadcastNationwideBankAlert({
                          bankName: customBankInput,
                          issue: customIssueInput,
                          impact: 'Customers may experience delays on inward transfers',
                          severity: 'warning',
                          recommendedAction: 'Advise customer to pay via POS card swipe.',
                        });
                      }}
                      className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold transition shrink-0 cursor-pointer"
                    >
                      Broadcast Live
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 4. ENTERPRISE POSTGRESQL / SUPABASE MULTI-TENANT SCHEMA & RLS INSPECTOR */}
          <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl">
                  <Database className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm text-slate-900">
                    Multi-Tenant PostgreSQL Architecture & Supabase RLS Inspector
                  </h3>
                  <p className="text-xs text-slate-500">
                    Mandatory merchant_id and branch_id partitioning, composite B-tree indexes, and strict row-level security
                  </p>
                </div>
              </div>

              {/* Sub tabs */}
              <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-lg text-xs">
                <button
                  type="button"
                  onClick={() => setSchemaTab('tables')}
                  className={`px-3 py-1 rounded-md font-bold transition ${
                    schemaTab === 'tables' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Tables & FKs
                </button>
                <button
                  type="button"
                  onClick={() => setSchemaTab('indexes')}
                  className={`px-3 py-1 rounded-md font-bold transition ${
                    schemaTab === 'indexes' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Composite Indexes
                </button>
                <button
                  type="button"
                  onClick={() => setSchemaTab('rls')}
                  className={`px-3 py-1 rounded-md font-bold transition ${
                    schemaTab === 'rls' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Supabase RLS Policies
                </button>
              </div>
            </div>

            {/* TAB CONTENT: TABLES */}
            {schemaTab === 'tables' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-mono">
                <div className="p-4 bg-slate-900 text-slate-200 rounded-xl space-y-2 border border-slate-800">
                  <div className="font-bold text-amber-300 flex items-center justify-between">
                    <span>TABLE: invoices</span>
                    <span className="text-[10px] bg-amber-400/20 text-amber-300 px-1.5 py-0.5 rounded font-sans">Sales Partition</span>
                  </div>
                  <div className="space-y-1 text-[11px] text-slate-300">
                    <div>id: UUID PRIMARY KEY (gen_random_uuid())</div>
                    <div className="text-blue-300">merchant_id: UUID REFERENCES merchants(id)</div>
                    <div className="text-emerald-300">branch_id: UUID REFERENCES branches(id)</div>
                    <div>invoice_number: TEXT UNIQUE NOT NULL</div>
                    <div>total_amount: NUMERIC(12,2) NOT NULL</div>
                    <div>session_id_or_rrn: TEXT</div>
                    <div>status: draft | pending_payment | paid | voided</div>
                    <div>is_offline_sale: BOOLEAN DEFAULT false</div>
                  </div>
                </div>

                <div className="p-4 bg-slate-900 text-slate-200 rounded-xl space-y-2 border border-slate-800">
                  <div className="font-bold text-emerald-300 flex items-center justify-between">
                    <span>TABLE: webhook_events (Async Queue)</span>
                    <span className="text-[10px] bg-emerald-400/20 text-emerald-300 px-1.5 py-0.5 rounded font-sans">Idempotency Lock</span>
                  </div>
                  <div className="space-y-1 text-[11px] text-slate-300">
                    <div>id: UUID PRIMARY KEY</div>
                    <div className="text-blue-300">merchant_id: UUID REFERENCES merchants(id)</div>
                    <div>provider: monnify | opay | nibss</div>
                    <div className="text-purple-300">session_id_or_rrn: TEXT NOT NULL</div>
                    <div>status: queued | processing | processed | replay_ignored</div>
                    <div>latency_ms: INT DEFAULT 25</div>
                    <div className="text-amber-400 font-bold">CONSTRAINT uq_session_rrn UNIQUE(session_id_or_rrn)</div>
                  </div>
                </div>

                <div className="p-4 bg-slate-900 text-slate-200 rounded-xl space-y-2 border border-slate-800">
                  <div className="font-bold text-blue-300 flex items-center justify-between">
                    <span>TABLE: inventory</span>
                    <span className="text-[10px] bg-blue-400/20 text-blue-300 px-1.5 py-0.5 rounded font-sans">Branch Stock</span>
                  </div>
                  <div className="space-y-1 text-[11px] text-slate-300">
                    <div>id: UUID PRIMARY KEY</div>
                    <div className="text-blue-300">merchant_id: UUID REFERENCES merchants(id)</div>
                    <div className="text-emerald-300">branch_id: UUID REFERENCES branches(id)</div>
                    <div>sku: TEXT NOT NULL</div>
                    <div>barcode: TEXT</div>
                    <div>cost_price: NUMERIC(12,2)</div>
                    <div>selling_price: NUMERIC(12,2)</div>
                    <div>stock_quantity: INT NOT NULL</div>
                    <div className="text-amber-400 font-bold">CONSTRAINT uq_branch_sku UNIQUE(branch_id, sku)</div>
                  </div>
                </div>

                <div className="p-4 bg-slate-900 text-slate-200 rounded-xl space-y-2 border border-slate-800">
                  <div className="font-bold text-purple-300 flex items-center justify-between">
                    <span>TABLE: audit_logs & security</span>
                    <span className="text-[10px] bg-purple-400/20 text-purple-300 px-1.5 py-0.5 rounded font-sans">Tamper-Proof</span>
                  </div>
                  <div className="space-y-1 text-[11px] text-slate-300">
                    <div>id: UUID PRIMARY KEY</div>
                    <div className="text-blue-300">merchant_id: UUID REFERENCES merchants(id)</div>
                    <div className="text-emerald-300">branch_id: UUID REFERENCES branches(id)</div>
                    <div>action_type: cart_void | price_override | pin_reset</div>
                    <div>authorized_by: TEXT (Supervisor Name)</div>
                    <div>cashier_name: TEXT</div>
                    <div>timestamp: TIMESTAMPTZ DEFAULT now()</div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB CONTENT: COMPOSITE INDEXES */}
            {schemaTab === 'indexes' && (
              <div className="space-y-3 text-xs">
                <div className="p-4 bg-slate-900 text-slate-200 rounded-xl font-mono text-[11px] space-y-2">
                  <div className="text-emerald-400 font-bold">-- High-Performance Composite B-Trees for 10M+ Rows</div>
                  <div className="text-slate-300">
                    CREATE INDEX idx_invoices_branch_status ON invoices(merchant_id, branch_id, status);
                  </div>
                  <div className="text-slate-400 italic">-- Sub-5ms cashier lookup for pending transfer matches</div>
                  <div className="text-slate-300 pt-2">
                    CREATE INDEX idx_webhook_events_session ON webhook_events(merchant_id, session_id_or_rrn);
                  </div>
                  <div className="text-slate-400 italic">-- Instant idempotency verification prevents duplicate credit</div>
                  <div className="text-slate-300 pt-2">
                    CREATE INDEX idx_inventory_branch_sku ON inventory(merchant_id, branch_id, sku);
                  </div>
                  <div className="text-slate-400 italic">-- Barcode scanner lookup in &lt;10ms under heavy branch concurrency</div>
                  <div className="text-slate-300 pt-2">
                    CREATE INDEX idx_audit_logs_branch_timestamp ON audit_logs(merchant_id, branch_id, timestamp DESC);
                  </div>
                  <div className="text-slate-400 italic">-- Fast security forensics without table scan locks</div>
                </div>
              </div>
            )}

            {/* TAB CONTENT: RLS POLICIES */}
            {schemaTab === 'rls' && (
              <div className="space-y-3 text-xs">
                <div className="p-4 bg-slate-900 text-slate-200 rounded-xl font-mono text-[11px] space-y-2">
                  <div className="text-purple-400 font-bold">-- Supabase Row-Level Security (Branch Isolation Engine)</div>
                  <div className="text-slate-400 italic">-- Cashiers & Supervisors can ONLY view their assigned branch data</div>
                  <pre className="text-slate-200 whitespace-pre-wrap">{`ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;

CREATE POLICY branch_isolation_invoices ON invoices
  FOR ALL
  USING (
    auth.jwt() ->> 'role' = 'super_admin'
    OR (
      merchant_id::text = (auth.jwt() ->> 'merchant_id')
      AND branch_id::text = (auth.jwt() ->> 'branch_id')
    )
  );`}</pre>
                  <div className="text-slate-400 italic pt-2">-- Super Admin bypasses branch filters for global platform analytics</div>
                  <pre className="text-slate-200 whitespace-pre-wrap">{`CREATE POLICY superadmin_global_scan ON webhook_events
  FOR ALL
  USING (auth.jwt() ->> 'role' = 'super_admin');`}</pre>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* PROVISION STORE MODAL */}
      {provisionModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden border border-slate-200">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <h3 className="font-bold text-sm">Provision Merchant Store Account</h3>
              <button
                type="button"
                onClick={() => setProvisionModalOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveNewTenant} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Store / Business Name *</label>
                <input
                  type="text"
                  required
                  value={newStoreForm.businessName}
                  onChange={(e) => setNewStoreForm({ ...newStoreForm, businessName: e.target.value })}
                  placeholder="e.g. De-Choice Supermarket Ltd"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Proprietor Name</label>
                  <input
                    type="text"
                    required
                    value={newStoreForm.ownerName}
                    onChange={(e) => setNewStoreForm({ ...newStoreForm, ownerName: e.target.value })}
                    placeholder="Chief K. Adeleke"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">WhatsApp Phone</label>
                  <input
                    type="text"
                    required
                    value={newStoreForm.ownerPhone}
                    onChange={(e) => setNewStoreForm({ ...newStoreForm, ownerPhone: e.target.value })}
                    placeholder="0802-334-5566"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Plan Tier</label>
                  <select
                    value={newStoreForm.subscriptionTier}
                    onChange={(e) => setNewStoreForm({ ...newStoreForm, subscriptionTier: e.target.value as any })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white font-medium"
                  >
                    <option value="Starter">Starter (₦7,500/mo)</option>
                    <option value="Growth">Growth (₦20,000/mo)</option>
                    <option value="Enterprise">Enterprise (₦45,000/mo)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Terminals Bound</label>
                  <input
                    type="number"
                    min="1"
                    value={newStoreForm.terminalsCount}
                    onChange={(e) => setNewStoreForm({ ...newStoreForm, terminalsCount: parseInt(e.target.value) || 1 })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Address / Location</label>
                <input
                  type="text"
                  value={newStoreForm.location}
                  onChange={(e) => setNewStoreForm({ ...newStoreForm, location: e.target.value })}
                  placeholder="e.g. Alaba International, Lagos"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                />
              </div>

              <div className="pt-3 flex justify-end gap-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setProvisionModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold shadow-xs transition"
                >
                  Provision Store
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* UPGRADE TIER MODAL */}
      {upgradeModalTenant && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl max-w-sm w-full overflow-hidden border border-slate-200">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
              <h3 className="font-bold text-sm">Upgrade Subscription Plan</h3>
              <button
                type="button"
                onClick={() => setUpgradeModalTenant(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div>
                <span className="font-semibold text-slate-700">Store:</span>{' '}
                <strong className="text-slate-900">{upgradeModalTenant.businessName}</strong>
              </div>

              <div className="space-y-2">
                {[
                  { tier: 'Starter', price: '₦7,500/mo', desc: '1 Terminal' },
                  { tier: 'Growth', price: '₦20,000/mo', desc: 'Up to 4 Terminals & WhatsApp' },
                  { tier: 'Enterprise', price: '₦45,000/mo', desc: 'Unlimited Terminals & Branches' },
                ].map((p) => (
                  <button
                    key={p.tier}
                    type="button"
                    onClick={() => {
                      extendTenantSubscription(upgradeModalTenant.id, p.tier as any);
                      setUpgradeModalTenant(null);
                      speakAlert(`Tenant upgraded to ${p.tier} plan.`);
                    }}
                    className={`w-full p-3 rounded-xl border text-left flex items-center justify-between transition hover:border-blue-500 ${
                      upgradeModalTenant.subscriptionTier === p.tier
                        ? 'border-blue-600 bg-blue-50/70 text-blue-900 font-bold'
                        : 'border-slate-200'
                    }`}
                  >
                    <div>
                      <div className="font-bold">{p.tier}</div>
                      <div className="text-[10px] text-slate-500">{p.desc}</div>
                    </div>
                    <div className="font-bold tabular-nums">{p.price}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
