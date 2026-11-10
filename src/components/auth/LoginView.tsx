import React, { useState } from 'react';
import { usePaySync } from '../../context/PaySyncContext';
import {
  ShieldCheck,
  Lock,
  Mail,
  ArrowRight,
  Eye,
  EyeOff,
  Store,
  UserCheck,
  ArrowLeft,
  Sparkles,
} from 'lucide-react';

export const LoginView: React.FC = () => {
  const { login, loginWithDemoAccount, loginWithGooglePopup, navigateTo } = usePaySync();
  const [emailOrPhone, setEmailOrPhone] = useState('accounts@ekomegasupermarket.ng');
  const [password, setPassword] = useState('password123');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailOrPhone.trim()) {
      setError('Please enter your business email or phone number');
      return;
    }
    if (!password) {
      setError('Please enter your password');
      return;
    }

    const success = login({ emailOrPhone, password });
    if (!success) {
      setError('Invalid login credentials. Try one of the 1-click demo accounts below.');
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      {/* Return to Public Portal link */}
      <div className="sm:mx-auto sm:w-full sm:max-w-md px-4 mb-4">
        <button
          type="button"
          onClick={() => navigateTo('/')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-blue-600 transition cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to PaySync Public Portal</span>
        </button>
      </div>

      <div className="sm:mx-auto sm:w-full sm:max-w-md px-4">
        <div className="flex items-center justify-center gap-2 mb-2">
          <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-md shadow-blue-500/20">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <span className="text-2xl font-black tracking-tight text-slate-900">
            Pay<span className="text-blue-600">Sync</span> <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">POS</span>
          </span>
        </div>
        <h2 className="text-center text-xl font-bold tracking-tight text-slate-900">
          Sign In to PaySync App Portal
        </h2>
        <p className="mt-1 text-center text-xs text-slate-500">
          Secure access for store owners, supervisors, and checkout cashiers.
        </p>
      </div>

      <div className="mt-6 sm:mx-auto sm:w-full sm:max-w-md px-4">
        {/* 1-Click Quick Demo Access Bar */}
        <div className="mb-4 bg-gradient-to-r from-blue-50 via-indigo-50 to-emerald-50 rounded-2xl p-3.5 border border-blue-200/80 shadow-xs">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 mb-2">
            <Sparkles className="w-4 h-4 text-blue-600" />
            <span>1-Click Demo Accounts (Instant Test):</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => loginWithDemoAccount('owner')}
              className="p-2 bg-white hover:bg-blue-600 hover:text-white rounded-xl border border-blue-200 text-slate-800 text-[11px] font-bold text-center transition shadow-2xs group cursor-pointer"
            >
              <div className="text-[10px] text-blue-600 group-hover:text-blue-100 font-semibold">Store Owner</div>
              <div className="truncate">Chief Emeka</div>
            </button>
            <button
              type="button"
              onClick={() => loginWithDemoAccount('supervisor')}
              className="p-2 bg-white hover:bg-indigo-600 hover:text-white rounded-xl border border-indigo-200 text-slate-800 text-[11px] font-bold text-center transition shadow-2xs group cursor-pointer"
            >
              <div className="text-[10px] text-indigo-600 group-hover:text-indigo-100 font-semibold">Supervisor</div>
              <div className="truncate">Babatunde</div>
            </button>
            <button
              type="button"
              onClick={() => loginWithDemoAccount('cashier')}
              className="p-2 bg-white hover:bg-emerald-600 hover:text-white rounded-xl border border-emerald-200 text-slate-800 text-[11px] font-bold text-center transition shadow-2xs group cursor-pointer"
            >
              <div className="text-[10px] text-emerald-600 group-hover:text-emerald-100 font-semibold">Cashier</div>
              <div className="truncate">Blessing</div>
            </button>
          </div>
        </div>

        {/* Main Login Card */}
        <div className="bg-white py-8 px-6 shadow-xl shadow-slate-200/50 rounded-2xl border border-slate-200 sm:px-8">
          <form className="space-y-4" onSubmit={handleSubmit}>
            {error && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-semibold">
                {error}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Email Address or Phone Number
              </label>
              <div className="mt-1 relative rounded-xl shadow-2xs">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                  <Mail className="w-4 h-4" />
                </div>
                <input
                  type="text"
                  value={emailOrPhone}
                  onChange={(e) => setEmailOrPhone(e.target.value)}
                  placeholder="e.g. accounts@supermarket.ng or 080..."
                  className="block w-full pl-9 pr-3 py-2.5 text-xs rounded-xl border border-slate-300 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-slate-50/50"
                  required
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label className="block text-xs font-semibold text-slate-700">
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => navigateTo('/app/forgot-password')}
                  className="text-[11px] font-semibold text-blue-600 hover:text-blue-800 cursor-pointer"
                >
                  Forgot password?
                </button>
              </div>
              <div className="mt-1 relative rounded-xl shadow-2xs">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="block w-full pl-9 pr-10 py-2.5 text-xs rounded-xl border border-slate-300 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-slate-50/50"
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

            <div className="flex items-center justify-between pt-1">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <span className="text-xs text-slate-600">Remember this terminal</span>
              </label>
            </div>

            <div className="pt-2 space-y-2.5">
              <button
                type="submit"
                className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl shadow-md bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs transition cursor-pointer"
              >
                <span>Sign In to App Dashboard</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => {
                  loginWithGooglePopup();
                }}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-[#E2E8F0] bg-white hover:bg-slate-50 text-slate-800 font-bold text-xs transition cursor-pointer shadow-2xs"
              >
                <span className="w-4 h-4 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center font-black text-[10px] border border-blue-200">
                  G
                </span>
                <span>Continue with Google Sign-In</span>
              </button>
            </div>
          </form>

          <div className="mt-6 pt-6 border-t border-slate-200 text-center space-y-3">
            <p className="text-xs text-slate-600">
              New merchant store?{' '}
              <button
                type="button"
                onClick={() => navigateTo('/app/signup')}
                className="font-bold text-blue-600 hover:text-blue-800 cursor-pointer"
              >
                Register & Start 14-Day Free Trial
              </button>
            </p>

            <div className="p-2.5 bg-slate-50 rounded-xl text-[11px] text-slate-500 flex items-center justify-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>Direct Bank Switch & NIBSS 256-bit AES encryption</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
