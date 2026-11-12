import React, { useState } from 'react';
import { usePaySync } from '../../context/PaySyncContext';
import {
  ShieldCheck,
  Building2,
  User,
  Phone,
  Mail,
  Lock,
  MapPin,
  ArrowRight,
  ArrowLeft,
  CheckCircle,
  Eye,
  EyeOff,
} from 'lucide-react';

export const SignupView: React.FC = () => {
  const { signup, navigateTo, capturedReferralCode, setCapturedReferralCode, salesAgents } = usePaySync();
  const [fullName, setFullName] = useState('');
  const [storeName, setStoreName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [branchLocation, setBranchLocation] = useState('Ikeja, Lagos');
  const [referralCodeInput, setReferralCodeInput] = useState(capturedReferralCode || '');
  const [showPassword, setShowPassword] = useState(false);
  const [termsAgreed, setTermsAgreed] = useState(true);
  const [error, setError] = useState<string | null>(null);

  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const urlRef = params.get('ref') || params.get('referral');
    if (urlRef && urlRef.trim()) {
      const normalized = urlRef.trim().toUpperCase();
      setReferralCodeInput(normalized);
      setCapturedReferralCode(normalized);
    } else if (capturedReferralCode) {
      setReferralCodeInput(capturedReferralCode);
    }
  }, [capturedReferralCode, setCapturedReferralCode]);

  const matchedAgent = salesAgents.find(
    (ag) => ag.referralCode.toUpperCase() === referralCodeInput.trim().toUpperCase()
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !storeName.trim() || !phone.trim() || !email.trim() || !password) {
      setError('Please fill out all required merchant details');
      return;
    }
    if (!termsAgreed) {
      setError('Please accept the PaySync service and NIBSS data switch terms');
      return;
    }

    if (referralCodeInput.trim()) {
      setCapturedReferralCode(referralCodeInput.trim().toUpperCase());
    }

    signup({
      fullName,
      storeName,
      phone,
      email,
      password,
      branchLocation,
    });
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col justify-center py-10 sm:px-6 lg:px-8">
      {/* Return to Public Portal link */}
      <div className="sm:mx-auto sm:w-full sm:max-w-lg px-4 mb-4">
        <button
          type="button"
          onClick={() => navigateTo('/')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-blue-600 transition cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to PaySync Public Portal</span>
        </button>
      </div>

      <div className="sm:mx-auto sm:w-full sm:max-w-lg px-4">
        <div className="flex items-center justify-center gap-2 mb-2">
          <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-md shadow-blue-500/20">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <span className="text-2xl font-black tracking-tight text-slate-900">
            Pay<span className="text-blue-600">Sync</span> <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">POS</span>
          </span>
        </div>
        <h2 className="text-center text-xl font-bold tracking-tight text-slate-900">
          Start Your 14-Day Free Merchant Trial
        </h2>
        <p className="mt-1 text-center text-xs text-slate-500">
          Join 850+ Nigerian supermarkets & pharmacies eliminating fake alerts.
        </p>
      </div>

      <div className="mt-6 sm:mx-auto sm:w-full sm:max-w-lg px-4">
        <div className="bg-white py-8 px-6 shadow-xl shadow-slate-200/50 rounded-2xl border border-slate-200 sm:px-8">
          <form className="space-y-4" onSubmit={handleSubmit}>
            {error && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-semibold">
                {error}
              </div>
            )}

            {/* Store & Proprietor Names */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Store / Business Name *
                </label>
                <div className="mt-1 relative rounded-xl shadow-2xs">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                    <Building2 className="w-4 h-4" />
                  </div>
                  <input
                    type="text"
                    value={storeName}
                    onChange={(e) => setStoreName(e.target.value)}
                    placeholder="e.g. Chukwu Wholesale Mart"
                    className="block w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-300 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-slate-50/50"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Proprietor / Full Name *
                </label>
                <div className="mt-1 relative rounded-xl shadow-2xs">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                    <User className="w-4 h-4" />
                  </div>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Emeka Okafor"
                    className="block w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-300 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-slate-50/50"
                    required
                  />
                </div>
              </div>
            </div>

            {/* Phone & Email */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  WhatsApp Alert Phone *
                </label>
                <div className="mt-1 relative rounded-xl shadow-2xs">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                    <Phone className="w-4 h-4" />
                  </div>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="e.g. 0803 123 4567"
                    className="block w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-300 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-slate-50/50"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Business Email Address *
                </label>
                <div className="mt-1 relative rounded-xl shadow-2xs">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                    <Mail className="w-4 h-4" />
                  </div>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="accounts@store.ng"
                    className="block w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-300 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-slate-50/50"
                    required
                  />
                </div>
              </div>
            </div>

            {/* Primary Branch Location */}
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Primary Branch Location
              </label>
              <div className="mt-1 relative rounded-xl shadow-2xs">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                  <MapPin className="w-4 h-4" />
                </div>
                <select
                  value={branchLocation}
                  onChange={(e) => setBranchLocation(e.target.value)}
                  className="block w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-300 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-slate-50/50"
                >
                  <option value="Ikeja, Lagos">Ikeja, Lagos (Supermarket Hub)</option>
                  <option value="Alaba, Lagos">Alaba International, Lagos (Wholesale Depot)</option>
                  <option value="Victoria Island, Lagos">Victoria Island, Lagos</option>
                  <option value="Port Harcourt, Rivers">Port Harcourt, Rivers State</option>
                  <option value="Abuja, FCT">Garki / Wuse 2, Abuja FCT</option>
                  <option value="Uyo, Akwa Ibom">Uyo, Akwa Ibom State</option>
                  <option value="Onitsha, Anambra">Main Market, Onitsha</option>
                  <option value="Kano Main, Kano">Sabon Gari, Kano</option>
                </select>
              </div>
            </div>

            {/* Password */}
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Account Master Password *
              </label>
              <div className="mt-1 relative rounded-xl shadow-2xs">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="block w-full pl-9 pr-10 py-2 text-xs rounded-xl border border-slate-300 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-slate-50/50"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Partner Referral / Agent Code (Auto-Filled from ?ref=CODE) */}
            <div className="p-3 rounded-xl bg-slate-50 border border-[#E2E8F0] space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-bold text-slate-700">
                  Referral / Agent Code (Optional)
                </label>
                {matchedAgent ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-mono font-bold">
                    <CheckCircle className="w-3 h-3 text-emerald-600" />
                    <span>Partner Verified: {matchedAgent.fullName}</span>
                  </span>
                ) : referralCodeInput.trim() ? (
                  <span className="text-[10px] font-mono font-semibold text-blue-600">
                    Code Applied
                  </span>
                ) : null}
              </div>
              <input
                type="text"
                aria-label="Referral / Agent Code"
                value={referralCodeInput}
                onChange={(e) => {
                  const val = e.target.value.toUpperCase();
                  setReferralCodeInput(val);
                  setCapturedReferralCode(val);
                }}
                placeholder="e.g. AGENT-LEKKI-04"
                className="block w-full px-3 py-2 text-xs font-mono font-bold uppercase tracking-wider rounded-lg border border-slate-300 bg-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
              <p className="text-[10px] text-slate-500">
                Auto-populated when you open a partner link (<code className="font-mono">?ref=AGENT-LEKKI-04</code>).
              </p>
            </div>

            {/* Terms checkbox */}
            <div className="pt-1">
              <label className="flex items-start gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={termsAgreed}
                  onChange={(e) => setTermsAgreed(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <span className="text-[11px] text-slate-600 leading-tight">
                  I agree to the PaySync POS merchant service terms, automated Monnify/OPay webhook settlement rules, and 14-day free trial conditions.
                </span>
              </label>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl shadow-md bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs transition cursor-pointer"
              >
                <span>Provision Merchant Store & Launch POS</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </form>

          {/* Quick Demo Pre-fill Button */}
          <div className="mt-4 pt-4 border-t border-slate-100 flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                setFullName('Chidi Obi');
                setStoreName('Chidi & Sons Wholesale Mart');
                setPhone('08023456789');
                setEmail('chidi@sonsmart.ng');
                setPassword('secureStore2026');
                setBranchLocation('Alaba, Lagos');
              }}
              className="text-[11px] font-semibold text-blue-600 hover:text-blue-800 underline cursor-pointer"
            >
              ⚡ Quick Fill Sample Merchant Details
            </button>
            <span className="text-[10px] text-emerald-600 font-bold bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
              Instant Provisioning
            </span>
          </div>

          <div className="mt-5 text-center">
            <p className="text-xs text-slate-600">
              Already have an active merchant account?{' '}
              <button
                type="button"
                onClick={() => navigateTo('/app/login')}
                className="font-bold text-blue-600 hover:text-blue-800 cursor-pointer"
              >
                Sign In
              </button>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
