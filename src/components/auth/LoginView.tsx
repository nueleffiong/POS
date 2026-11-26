import React, { useState, useEffect } from 'react';
import { usePaySync } from '../../context/PaySyncContext';
import { MbiteOsLogo } from '../MbiteOsLogo';
import {
  ShieldCheck,
  Lock,
  Mail,
  ArrowRight,
  Eye,
  EyeOff,
  Store,
  ArrowLeft,
  Sparkles,
  Briefcase,
  ShieldAlert,
} from 'lucide-react';

interface LoginViewProps {
  mode?: 'merchant' | 'admin';
}

export const LoginView: React.FC<LoginViewProps> = ({ mode }) => {
  const {
    currentRoute,
    login,
    loginAsInternalSuperAdmin,
    loginAsSalesAgent,
    loginWithDemoAccount,
    loginWithGooglePopup,
    navigateTo,
    salesAgents,
  } = usePaySync();

  const isSuperAdminPortal = mode === 'admin' || currentRoute === '/admin/login';

  const [portalTab, setPortalTab] = useState<'merchant' | 'agent'>('merchant');
  const [emailOrPhone, setEmailOrPhone] = useState(
    isSuperAdminPortal ? 'admin@mbiteos.com' : 'accounts@ekomegasupermarket.ng'
  );
  const [password, setPassword] = useState('password123');
  const [destination, setDestination] = useState<'dashboard' | 'pos'>('dashboard');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    if (isSuperAdminPortal) {
      setEmailOrPhone('admin@mbiteos.com');
    } else if (portalTab === 'agent') {
      setEmailOrPhone('AGENT-LEKKI-04');
    } else {
      setEmailOrPhone('accounts@ekomegasupermarket.ng');
    }
  }, [isSuperAdminPortal, portalTab]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!emailOrPhone.trim()) {
      setError('Please enter your email address or credential.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }

    if (isSuperAdminPortal) {
      const result = loginAsInternalSuperAdmin(emailOrPhone, password);
      if (!result.success) {
        setError(
          result.error ||
            'Access Restricted: Team Portal login is strictly limited to internal @mbiteos.com staff accounts.'
        );
      }
      return;
    }

    if (portalTab === 'agent') {
      const matched = loginAsSalesAgent(emailOrPhone, password);
      if (!matched) {
        setError(
          'Field Sales Agent not found. Enter a registered agent email or referral code (e.g. AGENT-LEKKI-04).'
        );
      }
      return;
    }

    const success = login({ emailOrPhone, password, destination });
    if (!success) {
      setError('Invalid login credentials. Try one of the 1-click demo accounts below.');
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F7F5] bg-spatial-dots-16 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      {/* Return to Public Portal link */}
      <div className="sm:mx-auto sm:w-full sm:max-w-md px-4 mb-4 flex items-center justify-between">
        <button
          type="button"
          onClick={() => navigateTo('/')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-500 hover:text-[#09090B] transition cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to MbiteOS</span>
        </button>

        {isSuperAdminPortal ? (
          <button
            type="button"
            onClick={() => navigateTo('/login')}
            className="text-xs font-semibold text-[#2563EB] hover:text-blue-800 cursor-pointer"
          >
            Merchant Login →
          </button>
        ) : (
          <button
            type="button"
            onClick={() => navigateTo('/admin/login')}
            className="inline-flex items-center gap-1 text-[11px] font-mono text-zinc-400 hover:text-[#09090B] cursor-pointer"
          >
            <Lock className="w-3 h-3" />
            <span>Team Portal</span>
          </button>
        )}
      </div>

      <div className="sm:mx-auto sm:w-full sm:max-w-md px-4 text-center">
        <div className="flex items-center justify-center mb-3">
          <MbiteOsLogo size="md" badge={isSuperAdminPortal ? 'TEAM HQ' : 'OS 2.6'} />
        </div>

        <h1 className="text-center text-xl font-bold tracking-[-0.03em] text-[#09090B]">
          {isSuperAdminPortal
            ? 'MbiteOS Internal Super Admin Sign-In'
            : 'Sign In to Your MbiteOS Workspace'}
        </h1>
        <p className="mt-1 text-center text-xs text-zinc-500">
          {isSuperAdminPortal
            ? 'Restricted strictly to internal MbiteOS staff emails and whitelisted admin IDs.'
            : 'Access your branch dashboard, POS checkout counter, or field sales partner portal.'}
        </p>
      </div>

      <div className="mt-6 sm:mx-auto sm:w-full sm:max-w-md px-4">
        {/* Mode Switcher when on Merchant / Agent Login */}
        {!isSuperAdminPortal && (
          <div className="mb-4 bg-white rounded-full border border-[#E4E4E7] p-1 grid grid-cols-2 gap-1">
            <button
              type="button"
              onClick={() => setPortalTab('merchant')}
              className={`py-2 px-3 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                portalTab === 'merchant'
                  ? 'bg-[#09090B] text-white tactile-btn-shadow'
                  : 'text-zinc-600 hover:text-[#09090B]'
              }`}
            >
              <Store className="w-3.5 h-3.5" />
              <span>Merchant & POS Staff</span>
            </button>
            <button
              type="button"
              onClick={() => setPortalTab('agent')}
              className={`py-2 px-3 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                portalTab === 'agent'
                  ? 'bg-[#09090B] text-white tactile-btn-shadow'
                  : 'text-zinc-600 hover:text-[#09090B]'
              }`}
            >
              <Briefcase className="w-3.5 h-3.5" />
              <span>Field Sales Agent</span>
            </button>
          </div>
        )}

        {/* Quick Demo Access Bar */}
        {!isSuperAdminPortal && portalTab === 'merchant' && (
          <div className="mb-4 bg-white rounded-2xl p-3.5 border border-[#E4E4E7] spatial-card">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#09090B] mb-2">
              <Sparkles className="w-3.5 h-3.5 text-[#2563EB]" />
              <span>1-Click Merchant & Staff Demo Sign-In</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => loginWithDemoAccount('owner')}
                className="p-2 bg-[#F7F7F5] hover:bg-[#09090B] hover:text-white rounded-xl border border-[#E4E4E7] text-[#09090B] text-[11px] font-semibold text-center transition group cursor-pointer"
              >
                <div className="font-mono text-[9px] uppercase text-[#2563EB] group-hover:text-blue-300 font-bold">
                  Store Owner
                </div>
                <div className="truncate mt-0.5">Chief Emeka</div>
              </button>
              <button
                type="button"
                onClick={() => loginWithDemoAccount('supervisor')}
                className="p-2 bg-[#F7F7F5] hover:bg-[#09090B] hover:text-white rounded-xl border border-[#E4E4E7] text-[#09090B] text-[11px] font-semibold text-center transition group cursor-pointer"
              >
                <div className="font-mono text-[9px] uppercase text-zinc-500 group-hover:text-zinc-300 font-bold">
                  Supervisor
                </div>
                <div className="truncate mt-0.5">Babatunde</div>
              </button>
              <button
                type="button"
                onClick={() => loginWithDemoAccount('cashier')}
                className="p-2 bg-[#F7F7F5] hover:bg-[#09090B] hover:text-white rounded-xl border border-[#E4E4E7] text-[#09090B] text-[11px] font-semibold text-center transition group cursor-pointer"
              >
                <div className="font-mono text-[9px] uppercase text-[#10B981] group-hover:text-emerald-300 font-bold">
                  Cashier POS
                </div>
                <div className="truncate mt-0.5">Blessing</div>
              </button>
            </div>
          </div>
        )}

        {!isSuperAdminPortal && portalTab === 'agent' && (
          <div className="mb-4 bg-white rounded-2xl p-3.5 border border-[#E4E4E7] spatial-card">
            <div className="text-xs font-bold text-[#09090B] mb-2">
              1-Click Field Sales Rep Credentials
            </div>
            <div className="grid grid-cols-3 gap-2">
              {salesAgents.slice(0, 3).map((ag) => (
                <button
                  key={ag.id}
                  type="button"
                  onClick={() => loginAsSalesAgent(ag.referralCode)}
                  className="p-2 bg-[#F7F7F5] hover:bg-[#09090B] hover:text-white rounded-xl border border-[#E4E4E7] text-[#09090B] text-[11px] font-semibold text-center transition group cursor-pointer"
                >
                  <div className="text-[10px] font-mono text-[#10B981] group-hover:text-emerald-300">
                    {ag.referralCode}
                  </div>
                  <div className="truncate">{ag.fullName.split(' ')[0]}</div>
                </button>
              ))}
            </div>
          </div>
        )}

        {isSuperAdminPortal && (
          <div className="mb-4 bg-[#09090B] text-white rounded-2xl p-3.5 border border-zinc-800 flex items-center justify-between gap-3">
            <div className="text-xs">
              <div className="font-mono text-[10px] uppercase text-[#10B981] font-bold">
                Internal Staff Whitelist Active
              </div>
              <div className="text-zinc-300 text-[11px] mt-0.5">
                Only <code className="font-mono text-white">@mbiteos.com</code> staff emails are permitted.
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setEmailOrPhone('admin@mbiteos.com');
                setPassword('password123');
              }}
              className="px-3 py-1.5 rounded-full bg-white hover:bg-zinc-200 text-[#09090B] text-[11px] font-semibold cursor-pointer shrink-0"
            >
              Autofill Staff Email
            </button>
          </div>
        )}

        {/* Main Login Card */}
        <div className="bg-white py-7 px-6 rounded-2xl border border-[#E4E4E7] spatial-card sm:px-8">
          <form className="space-y-4" onSubmit={handleSubmit}>
            {error && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-[#E11D48]/[0.08] border border-[#E11D48]/30 text-xs text-[#E11D48] font-semibold flex items-start gap-2"
              >
                <ShieldAlert className="w-4 h-4 text-[#E11D48] shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-zinc-700">
                {isSuperAdminPortal
                  ? 'Internal Team Email Address (@mbiteos.com) *'
                  : portalTab === 'agent'
                  ? 'Agent Email Address or Referral Code *'
                  : 'Email Address *'}
              </label>
              <div className="mt-1 relative rounded-xl">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-zinc-400">
                  <Mail className="w-4 h-4" />
                </div>
                <input
                  type="text"
                  aria-label="Login Email or Credential"
                  value={emailOrPhone}
                  onChange={(e) => setEmailOrPhone(e.target.value)}
                  placeholder={
                    isSuperAdminPortal
                      ? 'admin@mbiteos.com'
                      : portalTab === 'agent'
                      ? 'e.g. AGENT-LEKKI-04 or agent@email.com'
                      : 'e.g. accounts@supermarket.ng'
                  }
                  className="block w-full pl-9 pr-3 py-2.5 text-xs rounded-xl border border-[#E4E4E7] focus:ring-2 focus:ring-[#2563EB] focus:border-[#2563EB] bg-[#F7F7F5] font-medium"
                  required
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label className="block text-xs font-bold text-slate-700">Password *</label>
                {!isSuperAdminPortal && (
                  <button
                    type="button"
                    onClick={() => navigateTo('/app/forgot-password')}
                    className="text-[11px] font-semibold text-blue-600 hover:text-blue-800 cursor-pointer"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="mt-1 relative rounded-xl">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  type={showPassword ? 'text' : 'password'}
                  aria-label="Login Password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="block w-full pl-9 pr-10 py-2.5 text-xs rounded-xl border border-[#E2E8F0] focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-[#F8FAFC]"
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

            {!isSuperAdminPortal && portalTab === 'merchant' && (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Default Workspace After Sign-In
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setDestination('dashboard')}
                    className={`py-2 px-3 rounded-lg border text-xs font-bold transition cursor-pointer ${
                      destination === 'dashboard'
                        ? 'bg-blue-50 border-blue-500 text-blue-900'
                        : 'bg-[#F8FAFC] border-[#E2E8F0] text-slate-600'
                    }`}
                  >
                    Branch Dashboard
                  </button>
                  <button
                    type="button"
                    onClick={() => setDestination('pos')}
                    className={`py-2 px-3 rounded-lg border text-xs font-bold transition cursor-pointer ${
                      destination === 'pos'
                        ? 'bg-emerald-50 border-emerald-500 text-emerald-900'
                        : 'bg-[#F8FAFC] border-[#E2E8F0] text-slate-600'
                    }`}
                  >
                    POS Counter
                  </button>
                </div>
              </div>
            )}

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
                className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-full bg-[#09090B] hover:bg-zinc-800 text-white font-semibold text-xs transition tactile-btn-shadow cursor-pointer"
              >
                <span>
                  {isSuperAdminPortal
                    ? 'Authenticate & Open Super Admin HQ'
                    : portalTab === 'agent'
                    ? 'Sign In to Personal Agent Portal'
                    : destination === 'pos'
                    ? 'Sign In & Open POS Counter'
                    : 'Sign In to Branch Dashboard'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>

              {!isSuperAdminPortal && portalTab === 'merchant' && (
                <button
                  type="button"
                  onClick={() => {
                    loginWithGooglePopup();
                  }}
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-full border border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] text-[#09090B] font-semibold text-xs transition cursor-pointer"
                >
                  <span className="w-4 h-4 rounded-full bg-[#2563EB]/10 text-[#2563EB] flex items-center justify-center font-black text-[10px] border border-[#2563EB]/20">
                    G
                  </span>
                  <span>Continue with Google Sign-In</span>
                </button>
              )}
            </div>
          </form>

          <div className="mt-6 pt-5 border-t border-[#E4E4E7] text-center space-y-3">
            {!isSuperAdminPortal && (
              <p className="text-xs text-zinc-600">
                New merchant store?{' '}
                <button
                  type="button"
                  onClick={() => navigateTo('/register')}
                  className="font-bold text-[#2563EB] hover:text-blue-800 cursor-pointer"
                >
                  Register &amp; Start 14-Day Free Trial
                </button>
              </p>
            )}

            <div className="p-2.5 bg-[#F7F7F5] border border-[#E4E4E7] rounded-xl text-[11px] text-zinc-500 flex items-center justify-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#10B981]" />
              <span>
                {isSuperAdminPortal
                  ? 'Protected by MbiteOS Internal Role-Based Access Control'
                  : 'Isolated Branch Ledger & 256-Bit Shift Vault Security'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
