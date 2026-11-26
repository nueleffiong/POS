import React, { useState } from 'react';
import {
  Gift,
  Award,
  Sparkles,
  Plus,
  ChevronRight,
  CheckCircle2,
  Pause,
  Play,
  Users,
  CreditCard,
  ArrowRight,
  Zap,
} from 'lucide-react';
import { usePaySync } from '../context/PaySyncContext';
import {
  evaluateCampaignBudgetHealth,
  generateGiftCardCode,
} from '../utils/autopilotAndRewardsLogic';

export const LoyaltyCampaignsScreen: React.FC = () => {
  const {
    loyaltyCampaigns,
    createLoyaltyCampaign,
    updateLoyaltyCampaignStatus,
    topUpLoyaltyCampaignBudget,
    giftCards,
    createGiftCard,
    customers,
    registerOrLookupCustomer,
    formatAmount,
    navigateTo,
  } = usePaySync();

  // Campaign Creation State
  const [campaignName, setCampaignName] = useState<string>('');
  const [campaignType, setCampaignType] = useState<'points_multiplier' | 'discount_tier' | 'gift_card'>('points_multiplier');
  const [budgetAllocated, setBudgetAllocated] = useState<string>('150000');
  const [rewardValue, setRewardValue] = useState<string>('2');

  // Gift Card Generator State
  const [giftCodeInput, setGiftCodeInput] = useState<string>(() => generateGiftCardCode('EKO'));
  const [giftValueInput, setGiftValueInput] = useState<string>('25000');

  // Customer Quick Enrollment State
  const [custName, setCustName] = useState<string>('');
  const [custPhone, setCustPhone] = useState<string>('');
  const [custEmail, setCustEmail] = useState<string>('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!campaignName.trim()) return;
    await createLoyaltyCampaign({
      campaignName: campaignName.trim(),
      campaignType,
      budgetAllocated: Math.max(5000, Number(budgetAllocated) || 50000),
      rewardValue: Math.max(1, Number(rewardValue) || 2),
    });
    setToastMessage(`Launched reward campaign: ${campaignName.trim()}`);
    setCampaignName('');
    setTimeout(() => setToastMessage(null), 4000);
  };

  const handleGenerateGiftCard = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = giftCodeInput.trim().toUpperCase() || generateGiftCardCode('EKO');
    const val = Math.max(1000, Number(giftValueInput) || 10000);
    await createGiftCard({
      code,
      initialValue: val,
    });
    setToastMessage(`Generated Gift Card ${code} with balance ${formatAmount(val)}`);
    setGiftCodeInput(generateGiftCardCode('EKO'));
    setTimeout(() => setToastMessage(null), 4000);
  };

  const handleEnrollCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!custName.trim() || !custPhone.trim()) return;
    await registerOrLookupCustomer({
      fullName: custName.trim(),
      phoneNumber: custPhone.trim(),
      email: custEmail.trim(),
    });
    setToastMessage(`Enrolled customer ${custName.trim()} (${custPhone.trim()}) into loyalty ledger.`);
    setCustName('');
    setCustPhone('');
    setCustEmail('');
    setTimeout(() => setToastMessage(null), 4000);
  };

  const totalBudgetAllocated = loyaltyCampaigns.reduce((s, c) => s + c.budgetAllocated, 0);
  const totalBudgetSpent = loyaltyCampaigns.reduce((s, c) => s + c.budgetSpent, 0);
  const activeGiftCardsBalance = giftCards
    .filter((g) => !g.isRedeemed)
    .reduce((s, g) => s + g.currentBalance, 0);

  const [inspectedCustomerId, setInspectedCustomerId] = useState<string | null>(null);
  const inspectedCustomer = customers.find((c) => c.id === inspectedCustomerId) || null;

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#F7F7F5] text-[#09090B] pb-24">
      {/* Header */}
      <div className="relative bg-white border-b border-[#E4E4E7] px-4 sm:px-6 py-4">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
              <span>Retention & Growth</span>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
              <span className="text-blue-600 font-bold">Loyalty & Gift Card Campaign Manager</span>
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-mono font-bold ml-2">
                POS CHECKOUT INTEGRATED
              </span>
            </div>
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">
              Loyalty Rewards, Discount Tiers & Branded Gift Cards
            </h1>
            <p className="text-xs text-slate-500 mt-1 max-w-2xl">
              Configure points-based reward multipliers, automated discount rules, and branded gift card vouchers with strict budget caps monitored by AI Autopilot.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => navigateTo('/app/dashboard/ai-sentinel', 'ai_sentinel')}
              className="px-3.5 py-2 bg-white hover:bg-[#F7F7F5] text-[#09090B] border border-[#E4E4E7] rounded-xl text-xs font-semibold transition cursor-pointer flex items-center gap-2"
            >
              <Sparkles className="w-4 h-4 text-[#2563EB]" />
              <span>AI Watchtower</span>
            </button>
            <button
              type="button"
              onClick={() => navigateTo('/app/pos', 'cashier')}
              className="px-3.5 py-2 bg-[#09090B] hover:bg-zinc-800 text-white rounded-xl text-xs font-semibold transition cursor-pointer flex items-center gap-2 tactile-btn-shadow"
            >
              <span>Open POS Register</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-6 py-6 space-y-6">
        {toastMessage && (
          <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between text-xs text-emerald-900 font-semibold">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{toastMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setToastMessage(null)}
              className="text-emerald-700 font-bold cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {/* Top KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white p-4 rounded-xl border border-[#E2E8F0]">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
              Active Campaigns Budget
            </span>
            <div className="text-lg font-mono font-black text-slate-900 mt-1 tabular-nums">
              {formatAmount(totalBudgetAllocated)}
            </div>
            <span className="text-[11px] font-mono text-slate-500">
              Utilized: {formatAmount(totalBudgetSpent)}
            </span>
          </div>

          <div className="bg-white p-4 rounded-xl border border-[#E2E8F0]">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
              Unredeemed Gift Card Float
            </span>
            <div className="text-lg font-mono font-black text-blue-600 mt-1 tabular-nums">
              {formatAmount(activeGiftCardsBalance)}
            </div>
            <span className="text-[11px] font-mono text-slate-500">
              {giftCards.filter((g) => !g.isRedeemed).length} Active Vouchers
            </span>
          </div>

          <div className="bg-white p-4 rounded-xl border border-[#E2E8F0]">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
              Enrolled Loyalty Members
            </span>
            <div className="text-lg font-mono font-black text-emerald-600 mt-1 tabular-nums">
              {customers.length} Customers
            </div>
            <span className="text-[11px] font-mono text-slate-500">
              Total Points Pool:{' '}
              {customers.reduce((s, c) => s + c.loyaltyPointsBalance, 0).toLocaleString()} pts
            </span>
          </div>

          <div className="bg-white p-4 rounded-xl border border-[#E2E8F0]">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
              Multichannel Receipt Triggers
            </span>
            <div className="text-lg font-mono font-black text-slate-900 mt-1">
              SMS • WhatsApp • Email
            </div>
            <span className="text-[11px] text-emerald-600 font-semibold">
              ● Instant Balance Push Active
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column (5 Cols): Create Campaign & Gift Card Generator */}
          <div className="lg:col-span-5 space-y-6">
            {/* Create Loyalty Campaign */}
            <div className="bg-white rounded-xl border border-[#E2E8F0] p-5 space-y-4">
              <div className="flex items-center gap-2.5 pb-3 border-b border-[#E2E8F0]">
                <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600">
                  <Award className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Create Loyalty Reward Campaign</h2>
                  <p className="text-[11px] text-slate-500">
                    Table: <code className="font-mono">loyalty_campaigns</code>
                  </p>
                </div>
              </div>

              <form onSubmit={handleCreateCampaign} className="space-y-3.5">
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Campaign Title
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Month-End Payday 3x Points Multiplier"
                    value={campaignName}
                    onChange={(e) => setCampaignName(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-semibold border border-[#E2E8F0] rounded-lg bg-[#F8FAFC] focus:bg-white"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-slate-700 block mb-1">
                      Campaign Type
                    </label>
                    <select
                      value={campaignType}
                      onChange={(e) => setCampaignType(e.target.value as any)}
                      className="w-full px-2.5 py-2 text-xs font-semibold border border-[#E2E8F0] rounded-lg bg-[#F8FAFC]"
                    >
                      <option value="points_multiplier">Points Multiplier (2x/3x)</option>
                      <option value="discount_tier">Discount Tier (%)</option>
                      <option value="gift_card">Gift Card Pool</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-700 block mb-1">
                      {campaignType === 'points_multiplier'
                        ? 'Points Multiplier (x)'
                        : campaignType === 'discount_tier'
                          ? 'Discount (%)'
                          : 'Voucher Value (₦)'}
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={rewardValue}
                      onChange={(e) => setRewardValue(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono font-bold border border-[#E2E8F0] rounded-lg bg-[#F8FAFC]"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Budget Allocated Cap (₦)
                  </label>
                  <input
                    type="number"
                    min={5000}
                    step={5000}
                    value={budgetAllocated}
                    onChange={(e) => setBudgetAllocated(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono font-bold border border-[#E2E8F0] rounded-lg bg-[#F8FAFC]"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition cursor-pointer flex items-center justify-center gap-2"
                >
                  <Plus className="w-4 h-4" />
                  <span>Launch Reward Campaign</span>
                </button>
              </form>
            </div>

            {/* Branded Gift Card Generator */}
            <div className="bg-white rounded-xl border border-[#E2E8F0] p-5 space-y-4">
              <div className="flex items-center gap-2.5 pb-3 border-b border-[#E2E8F0]">
                <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600">
                  <Gift className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Generate Branded Gift Card</h2>
                  <p className="text-[11px] text-slate-500">
                    Table: <code className="font-mono">gift_cards</code> • Instant POS redemption
                  </p>
                </div>
              </div>

              <form onSubmit={handleGenerateGiftCard} className="space-y-3.5">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-semibold text-slate-700">Voucher Code</label>
                    <button
                      type="button"
                      onClick={() => setGiftCodeInput(generateGiftCardCode('EKO'))}
                      className="text-[10px] font-mono font-bold text-blue-600 hover:underline cursor-pointer"
                    >
                      Auto-Generate Code
                    </button>
                  </div>
                  <input
                    type="text"
                    value={giftCodeInput}
                    onChange={(e) => setGiftCodeInput(e.target.value.toUpperCase())}
                    className="w-full px-3 py-2 text-xs font-mono font-bold tracking-wider border border-[#E2E8F0] rounded-lg bg-[#F8FAFC]"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Initial Card Value (₦)
                  </label>
                  <input
                    type="number"
                    min={1000}
                    step={1000}
                    value={giftValueInput}
                    onChange={(e) => setGiftValueInput(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono font-bold border border-[#E2E8F0] rounded-lg bg-[#F8FAFC]"
                  />
                  <div className="flex items-center gap-1.5 pt-1.5">
                    {[10000, 25000, 50000, 100000].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setGiftValueInput(String(amt))}
                        className="px-2 py-1 text-[10px] font-mono font-bold rounded border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-slate-100 text-slate-700 cursor-pointer"
                      >
                        ₦{amt.toLocaleString()}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer flex items-center justify-center gap-2"
                >
                  <CreditCard className="w-4 h-4 text-emerald-400" />
                  <span>Issue Gift Card Voucher</span>
                </button>
              </form>
            </div>
          </div>

          {/* Right Column (7 Cols): Active Campaigns, Gift Cards & Customer Loyalty Directory */}
          <div className="lg:col-span-7 space-y-6">
            {/* Active Campaigns List */}
            <div className="bg-white rounded-xl border border-[#E2E8F0] p-5 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Active Loyalty & Discount Campaigns</h2>
                  <p className="text-[11px] text-slate-500">
                    Real-time budget utilization & automated POS checkout triggers
                  </p>
                </div>
                <span className="text-xs font-mono font-bold text-slate-600 bg-[#F8FAFC] border border-[#E2E8F0] px-2.5 py-1 rounded">
                  {loyaltyCampaigns.length} Campaigns
                </span>
              </div>

              <div className="space-y-3">
                {loyaltyCampaigns.map((camp) => {
                  const health = evaluateCampaignBudgetHealth(camp);
                  return (
                    <div
                      key={camp.id}
                      className="p-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] space-y-3"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-sm text-slate-900">{camp.campaignName}</span>
                            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-white border border-[#E2E8F0] text-blue-700 uppercase">
                              {camp.campaignType.replace('_', ' ')}
                            </span>
                            <span
                              className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded uppercase ${
                                camp.status === 'active'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : camp.status === 'paused'
                                    ? 'bg-zinc-100 text-zinc-700'
                                    : 'bg-[#E11D48]/10 text-[#E11D48]'
                              }`}
                            >
                              {camp.status}
                            </span>
                          </div>
                          <div className="text-xs font-mono text-slate-600 mt-1">
                            Reward Rule:{' '}
                            <strong>
                              {camp.campaignType === 'points_multiplier'
                                ? `${camp.rewardValue}x Loyalty Points per ₦100`
                                : camp.campaignType === 'discount_tier'
                                  ? `${camp.rewardValue}% Instant Tier Rebate`
                                  : `${formatAmount(camp.rewardValue)} Gift Voucher`}
                            </strong>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => topUpLoyaltyCampaignBudget(camp.id, 50000)}
                            className="px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-[11px] font-mono font-bold cursor-pointer flex items-center gap-1"
                          >
                            <Zap className="w-3 h-3" />
                            <span>+₦50k Budget</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateLoyaltyCampaignStatus(
                                camp.id,
                                camp.status === 'active' ? 'paused' : 'active'
                              )
                            }
                            className="px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-bold cursor-pointer flex items-center gap-1"
                          >
                            {camp.status === 'active' ? (
                              <>
                                <Pause className="w-3 h-3" />
                                <span>Pause</span>
                              </>
                            ) : (
                              <>
                                <Play className="w-3 h-3" />
                                <span>Resume</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>

                      {/* Budget Utilization Bar */}
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px] font-mono">
                          <span className="text-slate-600">
                            Spent: <strong>{formatAmount(camp.budgetSpent)}</strong> /{' '}
                            {formatAmount(camp.budgetAllocated)}
                          </span>
                          <span
                            className={`font-bold ${
                              health.severity === 'action_required'
                                ? 'text-rose-600'
                                : health.severity === 'warning'
                                  ? 'text-[#2563EB]'
                                  : 'text-[#10B981]'
                            }`}
                          >
                            {health.utilizationPercent}% Utilized ({formatAmount(health.remainingBudget)} left)
                          </span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-zinc-200 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              health.severity === 'action_required'
                                ? 'bg-[#E11D48]'
                                : health.severity === 'warning'
                                  ? 'bg-[#2563EB]'
                                  : 'bg-[#10B981]'
                            }`}
                            style={{ width: `${Math.min(100, health.utilizationPercent)}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Active Gift Cards Grid */}
            <div className="bg-white rounded-xl border border-[#E2E8F0] p-5 space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-[#E2E8F0]">
                <h3 className="text-sm font-bold text-slate-900">Issued Gift Cards &amp; Vouchers</h3>
                <span className="text-[11px] font-mono text-slate-500">
                  Redeemable at Cashier POS Counter
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {giftCards.map((gc) => (
                  <div
                    key={gc.id}
                    className={`p-3.5 rounded-xl border ${
                      gc.isRedeemed
                        ? 'bg-slate-50 border-[#E2E8F0] opacity-65'
                        : 'bg-[#0A0F1D] text-white border-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] font-mono">
                      <span className={gc.isRedeemed ? 'text-slate-500' : 'text-emerald-400 font-bold'}>
                        {gc.isRedeemed ? 'REDEEMED' : 'ACTIVE VOUCHER'}
                      </span>
                      <span className={gc.isRedeemed ? 'text-slate-400' : 'text-slate-400'}>
                        Init: {formatAmount(gc.initialValue)}
                      </span>
                    </div>
                    <div className="font-mono font-black text-sm tracking-wider mt-1.5">
                      {gc.code}
                    </div>
                    <div className="text-xs font-mono mt-2 pt-2 border-t border-slate-800/40 flex items-center justify-between">
                      <span className={gc.isRedeemed ? 'text-slate-500' : 'text-slate-400'}>Balance:</span>
                      <strong className={gc.isRedeemed ? 'text-slate-700' : 'text-white'}>
                        {formatAmount(gc.currentBalance)}
                      </strong>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Customer Loyalty Directory */}
            <div className="bg-white rounded-xl border border-[#E2E8F0] p-5 space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-[#E2E8F0]">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-blue-600" />
                  <h3 className="text-sm font-bold text-slate-900">
                    Customer Loyalty Directory (<code className="font-mono text-xs">customers</code>)
                  </h3>
                </div>
                <span className="text-[11px] font-mono text-slate-500">
                  1 pt = ₦10 POS Discount
                </span>
              </div>

              <form onSubmit={handleEnrollCustomer} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <input
                  type="text"
                  placeholder="Full Name"
                  value={custName}
                  onChange={(e) => setCustName(e.target.value)}
                  className="px-2.5 py-1.5 text-xs border border-[#E2E8F0] rounded-lg bg-[#F8FAFC]"
                />
                <input
                  type="text"
                  placeholder="Phone (e.g. 08031234567)"
                  value={custPhone}
                  onChange={(e) => setCustPhone(e.target.value)}
                  className="px-2.5 py-1.5 text-xs font-mono border border-[#E2E8F0] rounded-lg bg-[#F8FAFC]"
                />
                <input
                  type="email"
                  placeholder="Email (optional)"
                  value={custEmail}
                  onChange={(e) => setCustEmail(e.target.value)}
                  className="px-2.5 py-1.5 text-xs border border-[#E2E8F0] rounded-lg bg-[#F8FAFC]"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
                >
                  + Enroll Customer
                </button>
              </form>

              <div className="divide-y divide-[#E4E4E7] border border-[#E4E4E7] rounded-xl overflow-hidden">
                {customers.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setInspectedCustomerId(c.id)}
                    className="w-full text-left p-3.5 bg-white hover:bg-[#F7F7F5] flex items-center justify-between text-xs transition cursor-pointer"
                  >
                    <div>
                      <div className="font-bold text-[#09090B]">{c.fullName}</div>
                      <div className="font-mono text-[11px] text-zinc-500">
                        {c.phoneNumber} {c.email ? `· ${c.email}` : ''}
                      </div>
                    </div>
                    <div className="text-right font-mono">
                      <div className="font-bold text-[#10B981]">
                        {c.loyaltyPointsBalance.toLocaleString()} pts (₦
                        {(c.loyaltyPointsBalance * 10).toLocaleString()} value)
                      </div>
                      <div className="text-[11px] text-zinc-500">
                        Lifetime Spend: {formatAmount(c.totalSpend)}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right-Hand Slide-Over Drawer: Customer CRM Profile & History */}
      {inspectedCustomer && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Customer profile for ${inspectedCustomer.fullName}`}
          data-testid="crm-customer-drawer"
          className="fixed inset-0 z-50 bg-[#09090B]/45 backdrop-blur-[2px] flex justify-end"
          onClick={(e) => {
            if (e.target === e.currentTarget) setInspectedCustomerId(null);
          }}
        >
          <aside className="w-full max-w-md h-full bg-white border-l border-[#E4E4E7] shadow-2xl flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E4E4E7] flex items-center justify-between">
              <div>
                <span className="font-mono text-[10px] font-bold uppercase text-zinc-500">
                  CUSTOMER CRM PROFILE
                </span>
                <h3 className="text-base font-bold text-[#09090B] tracking-tight">
                  {inspectedCustomer.fullName}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close customer profile drawer"
                onClick={() => setInspectedCustomerId(null)}
                className="px-2 py-1 rounded-lg border border-[#E4E4E7] text-xs text-zinc-500 hover:text-[#09090B] cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="p-6 flex-1 overflow-y-auto space-y-5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7]">
                  <div className="font-mono text-[10px] uppercase text-zinc-500">LOYALTY POINTS</div>
                  <div className="font-mono text-lg font-extrabold text-[#10B981] mt-1 tabular-nums">
                    {inspectedCustomer.loyaltyPointsBalance.toLocaleString()} pts
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7]">
                  <div className="font-mono text-[10px] uppercase text-zinc-500">LIFETIME SPEND</div>
                  <div className="font-mono text-lg font-extrabold text-[#09090B] mt-1 tabular-nums">
                    {formatAmount(inspectedCustomer.totalSpend)}
                  </div>
                </div>
              </div>
              <div className="p-4 rounded-xl border border-[#E4E4E7] space-y-2 font-mono">
                <div className="flex justify-between">
                  <span className="text-zinc-500">PHONE</span>
                  <span className="font-semibold text-[#09090B]">{inspectedCustomer.phoneNumber}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500">EMAIL</span>
                  <span className="font-semibold text-[#09090B]">
                    {inspectedCustomer.email || 'Not provided'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500">REDEEMABLE VALUE</span>
                  <span className="font-semibold text-[#2563EB]">
                    ₦{(inspectedCustomer.loyaltyPointsBalance * 10).toLocaleString()}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setInspectedCustomerId(null);
                  navigateTo('/app/pos', 'cashier');
                }}
                className="w-full py-2.5 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white font-semibold cursor-pointer tactile-btn-shadow"
              >
                Ring Sale for Customer in POS →
              </button>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
};
