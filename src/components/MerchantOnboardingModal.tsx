import React, { useState } from 'react';
import { usePaySync } from '../context/PaySyncContext';
import { X, CheckCircle, Store, MapPin, Smartphone, ArrowRight, ShieldCheck } from 'lucide-react';
import { speakAlert } from '../utils/speech';

export const MerchantOnboardingModal: React.FC = () => {
  const {
    onboardingModalOpen,
    setOnboardingModalOpen,
    addTenant,
    setActiveModule,
    capturedReferralCode,
    setCapturedReferralCode,
    formatAmount,
  } = usePaySync();

  const [formData, setFormData] = useState({
    businessName: '',
    ownerName: '',
    ownerPhone: '',
    state: 'Lagos',
    location: '',
    subscriptionTier: 'Growth' as 'Starter' | 'Growth' | 'Enterprise',
    hardwareProvider: 'both' as 'moniepoint' | 'opay' | 'both',
    terminalsCount: 2,
  });

  const [submitted, setSubmitted] = useState(false);

  if (!onboardingModalOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.businessName || !formData.ownerName) return;

    addTenant({
      businessName: formData.businessName,
      ownerName: formData.ownerName,
      ownerPhone: formData.ownerPhone || '0803-123-4567',
      state: formData.state,
      location: formData.location || `${formData.state}, Nigeria`,
      subscriptionTier: formData.subscriptionTier,
      terminalsCount: formData.terminalsCount,
      moniepointBound: formData.hardwareProvider === 'moniepoint' || formData.hardwareProvider === 'both',
      opayBound: formData.hardwareProvider === 'opay' || formData.hardwareProvider === 'both',
    });

    setSubmitted(true);
    speakAlert(`Welcome to MbiteOS, ${formData.businessName}. Your terminal cloud switch is ready.`);

    setTimeout(() => {
      setOnboardingModalOpen(false);
      setSubmitted(false);
      setActiveModule('cashier');
    }, 1500);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs">
      <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden border border-slate-200 animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-blue-700 to-indigo-800 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center">
              <Store className="w-4 h-4 text-white" />
            </div>
            <div>
              <h3 className="font-bold text-base">Start 14-Day MbiteOS Trial</h3>
              <p className="text-xs text-blue-200">No credit card or setup fee required</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setOnboardingModalOpen(false)}
            className="text-white/70 hover:text-white p-1 rounded-md transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {submitted ? (
          <div className="p-8 text-center space-y-4">
            <div className="w-14 h-14 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto animate-bounce">
              <CheckCircle className="w-8 h-8" />
            </div>
            <h4 className="text-lg font-bold text-slate-900">Store Provisioned Successfully!</h4>
            <p className="text-xs text-slate-600 max-w-xs mx-auto">
              Terminal cloud webhooks, automated bookkeeping ledger, and transfer listener shields are now active.
              Redirecting to Cashier Counter...
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
            {/* Store Information */}
            <div className="space-y-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Registered Business / Store Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g., Prime Choice Supermarket & Pharmacy"
                  value={formData.businessName}
                  onChange={(e) => setFormData({ ...formData, businessName: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Proprietor / Manager Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g., Emeka Okafor"
                    value={formData.ownerName}
                    onChange={(e) => setFormData({ ...formData, ownerName: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">WhatsApp Alert Phone *</label>
                  <input
                    type="tel"
                    required
                    placeholder="0802-123-4567"
                    value={formData.ownerPhone}
                    onChange={(e) => setFormData({ ...formData, ownerPhone: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">State</label>
                  <select
                    value={formData.state}
                    onChange={(e) => setFormData({ ...formData, state: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none bg-white"
                  >
                    <option value="Lagos">Lagos State</option>
                    <option value="Abuja">Abuja (FCT)</option>
                    <option value="Rivers">Rivers (Port Harcourt)</option>
                    <option value="Kano">Kano State</option>
                    <option value="Oyo">Oyo (Ibadan)</option>
                    <option value="Anambra">Anambra (Onitsha)</option>
                    <option value="Delta">Delta (Warri/Asaba)</option>
                    <option value="Edo">Edo (Benin City)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Plaza / Area Location</label>
                  <input
                    type="text"
                    placeholder="e.g., Lekki Phase 1, Lagos"
                    value={formData.location}
                    onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Hardware & Provider Setup */}
            <div className="pt-2 border-t border-slate-200 space-y-3">
              <label className="block font-semibold text-slate-700">POS Hardware in Use</label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'moniepoint', label: 'Moniepoint POS', badge: 'Blue Switch' },
                  { id: 'opay', label: 'OPay POS', badge: 'Green Switch' },
                  { id: 'both', label: 'Both / Multi-rail', badge: 'Recommended' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFormData({ ...formData, hardwareProvider: opt.id as any })}
                    className={`p-2.5 rounded-lg border text-left transition ${
                      formData.hardwareProvider === opt.id
                        ? 'border-blue-600 bg-blue-50 text-blue-900 font-semibold'
                        : 'border-slate-200 hover:border-slate-300 text-slate-700'
                    }`}
                  >
                    <div className="text-xs">{opt.label}</div>
                    <div className="text-[10px] text-slate-500">{opt.badge}</div>
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Number of Counters</label>
                  <input
                    type="number"
                    min="1"
                    max="50"
                    value={formData.terminalsCount}
                    onChange={(e) => setFormData({ ...formData, terminalsCount: parseInt(e.target.value) || 1 })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Target Subscription Plan</label>
                  <select
                    value={formData.subscriptionTier}
                    onChange={(e) => setFormData({ ...formData, subscriptionTier: e.target.value as any })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none bg-white font-medium"
                  >
                    <option value="Starter">Starter ({formatAmount(7500)}/mo)</option>
                    <option value="Growth">Growth ({formatAmount(20000)}/mo) - Popular</option>
                    <option value="Enterprise">Enterprise ({formatAmount(45000)}/mo)</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Referral / Agent Code (Auto-Applied if Referred)
                </label>
                <input
                  type="text"
                  value={capturedReferralCode}
                  onChange={(e) => setCapturedReferralCode(e.target.value.toUpperCase())}
                  placeholder="e.g., AGENT-LEKKI-04"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono font-bold uppercase focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>
            </div>

            {/* Value Callout */}
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 flex items-start gap-2.5 text-slate-600">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <p className="text-[11px] leading-relaxed">
                <span className="font-semibold text-slate-900">Anti-Fake Alert Guarantee:</span> MbiteOS locks receipt
                printing until the money hits your Moniepoint/OPay account. No more cashier phone calls.
              </p>
            </div>

            {/* Actions */}
            <div className="pt-2 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setOnboardingModalOpen(false)}
                className="px-4 py-2 border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-100 font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex items-center gap-1.5 px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold shadow-md hover:shadow-lg transition cursor-pointer"
              >
                <span>Launch My Store</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
