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
  Briefcase,
  ShieldAlert,
  UserCheck,
  KeyRound,
  Building2,
  Cloud,
  CloudOff,
} from 'lucide-react';
import {
  buildLockoutKey,
  clearAuthLockout,
  formatLockoutRemaining,
  getAuthLockoutStatus,
  recordFailedAuthAttempt,
} from '../../utils/securityHardeningLogic';
import { formatCloudSyncBadgeState } from '../../services/inventoryRepository';

interface LoginViewProps {
  mode?: 'merchant' | 'admin';
}

export const LoginView: React.FC<LoginViewProps> = ({ mode }) => {
  const {
    currentRoute,
    login,
    loginWithStaffPin,
    loginAsInternalSuperAdmin,
    loginAsSalesAgent,
    loginWithGooglePopup,
    branches,
    navigateTo,
    cloudSyncState,
  } = usePaySync();

  const isSuperAdminPortal = mode === 'admin' || currentRoute === '/admin/login';

  const [portalTab, setPortalTab] = useState<'merchant' | 'staff' | 'agent'>('merchant');
  const [staffAuthMode, setStaffAuthMode] = useState<'password' | 'pin'>('password');
  const [selectedPinBranchId, setSelectedPinBranchId] = useState<string>('all');
  const [emailOrPhone, setEmailOrPhone] = useState('');
  const [storeCode, setStoreCode] = useState('');
  const [password, setPassword] = useState('');
  const [staffPin, setStaffPin] = useState('');
  const [destination, setDestination] = useState<'dashboard' | 'pos'>('dashboard');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lockNowMs, setLockNowMs] = useState<number>(() => Date.now());

  const activeLockScopeKey = buildLockoutKey(
    'login_form',
    `${isSuperAdminPortal ? 'admin' : portalTab}:${emailOrPhone.trim().toLowerCase() || 'global'}`
  );
  const lockoutStatus = getAuthLockoutStatus(activeLockScopeKey, lockNowMs);

  useEffect(() => {
    if (!lockoutStatus.locked) return;
    const timer = window.setInterval(() => {
      setLockNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [lockoutStatus.locked]);

  useEffect(() => {
    setError(null);
    setEmailOrPhone('');
    setStoreCode('');
    setPassword('');
    setStaffPin('');
    setIsSubmitting(false);
  }, [isSuperAdminPortal, portalTab]);

  useEffect(() => {
    setError(null);
    setPassword('');
    setStaffPin('');
    setIsSubmitting(false);
  }, [staffAuthMode]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setError(null);

    const normalizedIdentifier = emailOrPhone.trim();
    if (!normalizedIdentifier) {
      setError(
        portalTab === 'staff' && staffAuthMode === 'pin'
          ? 'Please enter your staff email, phone number, or Staff ID.'
          : 'Please enter your email address or credential.'
      );
      return;
    }

    const currentLock = getAuthLockoutStatus(activeLockScopeKey, Date.now());
    if (currentLock.locked) {
      setLockNowMs(Date.now());
      setError(
        `Too many failed attempts. Sign-in temporarily locked for ${formatLockoutRemaining(
          currentLock.remainingMs
        )}.`
      );
      return;
    }

    if (!isSuperAdminPortal && portalTab === 'staff' && staffAuthMode === 'pin') {
      if (!/^\d{4}$/.test(staffPin.trim())) {
        setError('Please enter your 4-digit Terminal PIN.');
        return;
      }
      setIsSubmitting(true);
      try {
        const pinRes = await loginWithStaffPin({
          branchId: selectedPinBranchId,
          storeCode: storeCode.trim() || undefined,
          identifier: normalizedIdentifier,
          pin: staffPin.trim(),
        });
        if (!pinRes.ok) {
          const failState = recordFailedAuthAttempt(activeLockScopeKey, Date.now());
          setLockNowMs(Date.now());
          setError(
            failState.locked
              ? `Too many failed attempts. Locked for ${formatLockoutRemaining(failState.remainingMs)}.`
              : `${pinRes.error || 'Could not sign in with Terminal PIN.'} (${failState.remainingAttempts} attempt${failState.remainingAttempts === 1 ? '' : 's'} left)`
          );
        } else {
          clearAuthLockout(activeLockScopeKey);
        }
      } catch {
        setError('Unable to verify Terminal PIN right now. Please try again.');
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (!password) {
      setError('Please enter your password.');
      return;
    }

    setIsSubmitting(true);
    try {
      if (isSuperAdminPortal) {
        const result = await loginAsInternalSuperAdmin(normalizedIdentifier, password);
        if (!result.success) {
          const failState = recordFailedAuthAttempt(activeLockScopeKey, Date.now());
          setLockNowMs(Date.now());
          setError(
            failState.locked
              ? `Too many failed attempts. Portal locked for ${formatLockoutRemaining(failState.remainingMs)}.`
              : result.error ||
                  'Access Restricted: Team Portal login is limited to authorized Team HQ accounts.'
          );
        } else {
          clearAuthLockout(activeLockScopeKey);
        }
        return;
      }

      if (portalTab === 'agent') {
        const res = await loginAsSalesAgent(normalizedIdentifier, password);
        if (!res.ok) {
          const failState = recordFailedAuthAttempt(activeLockScopeKey, Date.now());
          setLockNowMs(Date.now());
          setError(
            failState.locked
              ? `Too many failed attempts. Locked for ${formatLockoutRemaining(failState.remainingMs)}.`
              : res.error || 'No account found with this email or referral code.'
          );
        } else {
          clearAuthLockout(activeLockScopeKey);
        }
        return;
      }

      const res = await login({
        emailOrPhone: normalizedIdentifier,
        password,
        storeCode: portalTab === 'staff' ? storeCode.trim() || undefined : undefined,
        destination: portalTab === 'staff' ? 'dashboard' : destination,
        allowPinFallback: portalTab === 'staff',
      });
      if (!res.ok) {
        const failState = recordFailedAuthAttempt(activeLockScopeKey, Date.now());
        setLockNowMs(Date.now());
        setError(
          failState.locked
            ? `Too many failed attempts. Sign-in locked for ${formatLockoutRemaining(failState.remainingMs)}.`
            : `${res.error || 'Invalid login credentials.'} (${failState.remainingAttempts} attempt${failState.remainingAttempts === 1 ? '' : 's'} left)`
        );
      } else {
        clearAuthLockout(activeLockScopeKey);
      }
    } catch {
      setError('Unable to verify credentials right now. Please check your details and try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F7F5] bg-spatial-dots-16 flex flex-col items-center overflow-y-auto px-4 pt-8 pb-16 sm:px-6 sm:pt-12 sm:pb-20">
      <div className="my-auto w-full max-w-[460px]">
        {/* Return to Public Portal link */}
        <div className="mb-5 flex items-center justify-between gap-3">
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
              className="inline-flex items-center gap-1 text-[11px] font-mono text-zinc-500 hover:text-[#09090B] cursor-pointer"
            >
              <Lock className="w-3 h-3" />
              <span>Team Portal</span>
            </button>
          )}
        </div>

        <div className="text-center">
          <div className="flex items-center justify-center mb-3.5">
            <MbiteOsLogo size="md" badge={isSuperAdminPortal ? 'TEAM HQ' : 'OS 2.6'} />
          </div>

          <h1 className="text-center text-xl font-bold tracking-[-0.03em] text-[#09090B]">
            {isSuperAdminPortal
              ? 'MbiteOS Internal Super Admin Sign-In'
              : 'Sign In to Your MbiteOS Workspace'}
          </h1>
          <p className="mt-1.5 text-center text-xs text-zinc-500 leading-relaxed max-w-sm mx-auto">
            {isSuperAdminPortal
              ? 'Restricted to your primary owner account and authorized internal MbiteOS team members.'
              : 'Access your branch dashboard, cashier POS terminal, staff workspace, or field sales portal.'}
          </p>
        </div>

        <div className="mt-6">
          {/* Mode Switcher when on Workspace Login */}
          {!isSuperAdminPortal && (
            <div
              role="tablist"
              aria-label="Workspace Login Role"
              className="mb-4 bg-white rounded-full border border-[#E4E4E7] p-1 grid grid-cols-3 gap-1 shadow-xs"
            >
              <button
                type="button"
                role="tab"
                aria-selected={portalTab === 'merchant'}
                data-testid="login-tab-merchant"
                onClick={() => setPortalTab('merchant')}
                className={`py-2 px-2.5 rounded-full text-[11px] font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  portalTab === 'merchant'
                    ? 'bg-[#09090B] text-white tactile-btn-shadow'
                    : 'text-zinc-600 hover:text-[#09090B]'
                }`}
              >
                <Store className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Owner / Merchant</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={portalTab === 'staff'}
                data-testid="login-tab-staff"
                onClick={() => setPortalTab('staff')}
                className={`py-2 px-2.5 rounded-full text-[11px] font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  portalTab === 'staff'
                    ? 'bg-[#09090B] text-white tactile-btn-shadow'
                    : 'text-zinc-600 hover:text-[#09090B]'
                }`}
              >
                <UserCheck className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Cashier / Staff</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={portalTab === 'agent'}
                data-testid="login-tab-agent"
                onClick={() => setPortalTab('agent')}
                className={`py-2 px-2.5 rounded-full text-[11px] font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  portalTab === 'agent'
                    ? 'bg-[#09090B] text-white tactile-btn-shadow'
                    : 'text-zinc-600 hover:text-[#09090B]'
                }`}
              >
                <Briefcase className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Field Agent</span>
              </button>
            </div>
          )}

          {isSuperAdminPortal && (
            <div className="mb-4 bg-[#09090B] text-white rounded-2xl p-3.5 border border-zinc-800 flex items-center justify-between gap-3">
              <div className="text-xs">
                <div className="font-mono text-[10px] uppercase text-[#10B981] font-bold">
                  Master &amp; Team HQ Access Control
                </div>
                <div className="text-zinc-300 text-[11px] mt-0.5">
                  Cloud-synced for <code className="font-mono text-white">superadmin@mbiteos.com</code>{' '}
                  and any internal team member added in Team &amp; Admin Access.
                </div>
              </div>
            </div>
          )}

          {/* Main Login Card */}
          <div className="bg-white py-7 px-5 sm:px-8 rounded-2xl border border-[#E4E4E7] spatial-card shadow-xs">
            {/* Cashier / Staff Credential Mode Selector */}
            {!isSuperAdminPortal && portalTab === 'staff' && (
              <div className="mb-4 p-1 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] grid grid-cols-2 gap-1">
                <button
                  type="button"
                  data-testid="staff-mode-password-btn"
                  onClick={() => setStaffAuthMode('password')}
                  className={`py-2 px-2.5 rounded-lg text-[11px] font-semibold transition cursor-pointer flex items-center justify-center gap-1.5 ${
                    staffAuthMode === 'password'
                      ? 'bg-white text-[#09090B] border border-[#E4E4E7] shadow-xs'
                      : 'text-zinc-500 hover:text-[#09090B]'
                  }`}
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>Email + Password</span>
                </button>
                <button
                  type="button"
                  data-testid="staff-mode-pin-btn"
                  onClick={() => setStaffAuthMode('pin')}
                  className={`py-2 px-2.5 rounded-lg text-[11px] font-semibold transition cursor-pointer flex items-center justify-center gap-1.5 ${
                    staffAuthMode === 'pin'
                      ? 'bg-white text-[#09090B] border border-[#E4E4E7] shadow-xs'
                      : 'text-zinc-500 hover:text-[#09090B]'
                  }`}
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Quick Counter PIN</span>
                </button>
              </div>
            )}

            <form className="space-y-4" onSubmit={handleSubmit}>
              {(error || lockoutStatus.locked) && (
                <div
                  role="alert"
                  data-testid="login-error-alert"
                  className="p-3 rounded-xl bg-[#E11D48]/[0.08] border border-[#E11D48]/30 text-xs text-[#E11D48] font-semibold flex items-start gap-2"
                >
                  <ShieldAlert className="w-4 h-4 text-[#E11D48] shrink-0 mt-0.5" />
                  <span>
                    {lockoutStatus.locked
                      ? `Too many failed attempts. Sign-in locked for ${formatLockoutRemaining(
                          lockoutStatus.remainingMs
                        )}.`
                      : error}
                  </span>
                </div>
              )}

              {/* Branch selector for Quick Counter PIN Sign-In */}
              {!isSuperAdminPortal && portalTab === 'staff' && staffAuthMode === 'pin' && (
                <div>
                  <label
                    htmlFor="staff-pin-branch-select"
                    className="block text-xs font-bold text-zinc-700"
                  >
                    Counter Branch
                  </label>
                  <div className="mt-1 relative rounded-xl">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-zinc-400">
                      <Building2 className="w-4 h-4" />
                    </div>
                    <select
                      id="staff-pin-branch-select"
                      data-testid="staff-pin-branch-select"
                      value={selectedPinBranchId}
                      onChange={(e) => setSelectedPinBranchId(e.target.value)}
                      className="block w-full pl-9 pr-3 py-2.5 text-xs rounded-xl border border-[#E4E4E7] focus:ring-2 focus:ring-[#2563EB] focus:border-[#2563EB] bg-[#F7F7F5] font-medium text-[#09090B]"
                    >
                      <option value="all">All Branches (Auto-Match Staff Branch)</option>
                      {branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {/* Optional Store Code for Cross-Device Staff Sign-In */}
              {!isSuperAdminPortal && portalTab === 'staff' && (
                <div>
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="login-store-code-input"
                      className="block text-xs font-bold text-zinc-700"
                    >
                      Store Code <span className="font-normal text-zinc-400">(Optional)</span>
                    </label>
                    <span className="text-[10px] font-mono text-zinc-400">Cross-device lookup</span>
                  </div>
                  <div className="mt-1 relative rounded-xl">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-zinc-400">
                      <Store className="w-4 h-4" />
                    </div>
                    <input
                      id="login-store-code-input"
                      data-testid="login-store-code-input"
                      type="text"
                      value={storeCode}
                      onChange={(e) => setStoreCode(e.target.value.toUpperCase())}
                      placeholder="e.g. MB-STORE-1234"
                      className="block w-full pl-9 pr-3 py-2 text-xs font-mono uppercase rounded-xl border border-[#E4E4E7] focus:ring-2 focus:ring-[#2563EB] focus:border-[#2563EB] bg-[#F7F7F5] text-[#09090B]"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-zinc-700">
                  {isSuperAdminPortal
                    ? 'Master Super Admin or Team HQ Email *'
                    : portalTab === 'agent'
                    ? 'Agent Email Address or Referral Code *'
                    : portalTab === 'staff' && staffAuthMode === 'pin'
                    ? 'Staff Email, Phone, or Staff ID *'
                    : portalTab === 'staff'
                    ? 'Assigned Staff Email Address *'
                    : 'Email Address *'}
                </label>
                <div className="mt-1 relative rounded-xl">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-zinc-400">
                    <Mail className="w-4 h-4" />
                  </div>
                  <input
                    type="text"
                    data-testid="login-identifier-input"
                    aria-label="Login Email or Credential"
                    value={emailOrPhone}
                    onChange={(e) => setEmailOrPhone(e.target.value)}
                    placeholder={
                      isSuperAdminPortal
                        ? 'superadmin@mbiteos.com or team@yourcompany.com'
                        : portalTab === 'agent'
                        ? 'Enter agent email or referral code'
                        : portalTab === 'staff' && staffAuthMode === 'pin'
                        ? 'cashier@store.com or stf-...'
                        : 'staff@company.com'
                    }
                    className="block w-full pl-9 pr-3 py-2.5 text-xs rounded-xl border border-[#E4E4E7] focus:ring-2 focus:ring-[#2563EB] focus:border-[#2563EB] bg-[#F7F7F5] font-medium text-[#09090B]"
                    required
                  />
                </div>
              </div>

              {/* Either 4-Digit Terminal PIN or Password Input */}
              {!isSuperAdminPortal && portalTab === 'staff' && staffAuthMode === 'pin' ? (
                <div>
                  <label
                    htmlFor="staff-pin-input"
                    className="block text-xs font-bold text-zinc-700"
                  >
                    4-Digit Terminal PIN *
                  </label>
                  <div className="mt-1 relative rounded-xl">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-zinc-400">
                      <KeyRound className="w-4 h-4" />
                    </div>
                    <input
                      id="staff-pin-input"
                      data-testid="staff-pin-input"
                      type={showPassword ? 'text' : 'password'}
                      inputMode="numeric"
                      maxLength={4}
                      value={staffPin}
                      onChange={(e) => setStaffPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      placeholder="••••"
                      className="block w-full pl-9 pr-10 py-2.5 text-sm font-mono font-bold tracking-widest rounded-xl border border-[#E4E4E7] focus:ring-2 focus:ring-[#2563EB] focus:border-[#2563EB] bg-[#F7F7F5] text-[#09090B]"
                      required
                    />
                    <button
                      type="button"
                      aria-label={showPassword ? 'Hide PIN' : 'Show PIN'}
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute inset-y-0 right-0 pr-3 flex items-center text-zinc-400 hover:text-zinc-600 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              ) : (
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label className="block text-xs font-bold text-zinc-700">Password *</label>
                    <button
                      type="button"
                      data-testid="login-forgot-password-btn"
                      onClick={() =>
                        navigateTo(
                          isSuperAdminPortal ? '/app/forgot-password?from=admin' : '/app/forgot-password'
                        )
                      }
                      className="text-[11px] font-semibold text-[#2563EB] hover:text-blue-800 cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="mt-1 relative rounded-xl">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-zinc-400">
                      <Lock className="w-4 h-4" />
                    </div>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      data-testid="login-password-input"
                      aria-label="Login Password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="block w-full pl-9 pr-10 py-2.5 text-xs rounded-xl border border-[#E4E4E7] focus:ring-2 focus:ring-[#2563EB] focus:border-[#2563EB] bg-[#F7F7F5] text-[#09090B]"
                      required
                    />
                    <button
                      type="button"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute inset-y-0 right-0 pr-3 flex items-center text-zinc-400 hover:text-zinc-600 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              )}

              {!isSuperAdminPortal && portalTab === 'merchant' && (
                <div>
                  <label className="block text-xs font-bold text-zinc-700 mb-1.5">
                    Default Workspace After Sign-In
                  </label>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      data-testid="login-dest-dashboard-btn"
                      onClick={() => setDestination('dashboard')}
                      className={`py-2.5 px-3 rounded-xl border text-xs font-bold transition cursor-pointer ${
                        destination === 'dashboard'
                          ? 'bg-[#2563EB]/[0.08] border-[#2563EB] text-[#1D4ED8]'
                          : 'bg-[#F7F7F5] border-[#E4E4E7] text-zinc-600 hover:text-[#09090B]'
                      }`}
                    >
                      Branch Dashboard
                    </button>
                    <button
                      type="button"
                      data-testid="login-dest-pos-btn"
                      onClick={() => setDestination('pos')}
                      className={`py-2.5 px-3 rounded-xl border text-xs font-bold transition cursor-pointer ${
                        destination === 'pos'
                          ? 'bg-[#10B981]/[0.1] border-[#10B981] text-[#047857]'
                          : 'bg-[#F7F7F5] border-[#E4E4E7] text-zinc-600 hover:text-[#09090B]'
                      }`}
                    >
                      POS Counter
                    </button>
                  </div>
                </div>
              )}

              {!isSuperAdminPortal && portalTab === 'staff' && (
                <div className="rounded-xl border border-[#E4E4E7] bg-[#F7F7F5] px-3 py-2 text-[11px] text-zinc-600">
                  Cashiers route directly to the <strong>POS Checkout Terminal</strong>; Branch Managers
                  and HR Staff route to their permitted workspace automatically.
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
                data-testid="login-submit-btn"
                disabled={isSubmitting}
                className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-full bg-[#09090B] hover:bg-zinc-800 disabled:opacity-60 disabled:cursor-not-allowed text-white font-semibold text-xs transition tactile-btn-shadow cursor-pointer"
              >
                <span>
                  {isSubmitting
                    ? 'Verifying credentials...'
                    : isSuperAdminPortal
                    ? 'Authenticate & Open Super Admin HQ'
                    : portalTab === 'staff' && staffAuthMode === 'pin'
                    ? 'Unlock Terminal with PIN'
                    : portalTab === 'staff'
                    ? 'Sign In to Assigned Workspace'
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
                  Register &amp; Start 30-Day Free Trial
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

            {(() => {
              const badge = formatCloudSyncBadgeState(cloudSyncState);
              const isConfigured =
                cloudSyncState.provider !== 'indexeddb_local' &&
                cloudSyncState.connectionStatus !== 'local_cache_only';
              const isOffline =
                !cloudSyncState.isOnline || cloudSyncState.connectionStatus === 'offline';
              return (
                <div
                  data-testid="login-cloud-status-pill"
                  className={`inline-flex items-center justify-center gap-2 px-3 py-1 rounded-full border text-[11px] font-semibold ${
                    !isConfigured
                      ? 'border-[#E4E4E7] bg-[#F7F7F5] text-zinc-600'
                      : isOffline
                      ? 'bg-amber-50 border-amber-200 text-amber-800'
                      : 'bg-[#10B981]/10 border-[#10B981]/30 text-emerald-800'
                  }`}
                >
                  {isConfigured && (
                    <span className="relative flex h-2 w-2 shrink-0 items-center justify-center">
                      <span
                        className={`absolute inline-flex h-full w-full rounded-full opacity-55 motion-safe:animate-ping [animation-duration:2.8s] ${
                          isOffline ? 'bg-amber-500' : 'bg-[#10B981]'
                        }`}
                      />
                      <span
                        className={`relative inline-flex h-1.5 w-1.5 rounded-full motion-safe:animate-pulse [animation-duration:2.8s] ${
                          isOffline ? 'bg-amber-500' : 'bg-[#10B981]'
                        }`}
                      />
                    </span>
                  )}
                  {!isConfigured ? (
                    <CloudOff className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                  ) : isOffline ? (
                    <CloudOff className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  ) : (
                    <Cloud className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
                  )}
                  <span>
                    {!isConfigured
                      ? 'Local Device Mode — Connect Cloud DB in Settings to sync across devices'
                      : badge.label}
                  </span>
                </div>
              );
            })()}
          </div>
        </div>
      </div>
    </div>
  </div>
  );
};
