import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  FileText,
  Lock,
  Mail,
  Phone,
  Shield,
  Tag,
  User,
  X,
} from 'lucide-react';
import { usePaySync } from '../../context/PaySyncContext';
import { getCountryByIso2 } from '../../data/globalLocaleRegistry';
import { extractReferralCodeFromUrl } from '../../utils/salesAgentLogic';
import { SearchableCountryPicker } from '../GlobalLocalePickers';

type LegalModalType = 'terms' | 'privacy' | null;

function evaluatePasswordStrength(pw: string): {
  level: 0 | 1 | 2 | 3;
  label: string;
  barColor: string;
  textColor: string;
} {
  if (!pw) {
    return { level: 0, label: '', barColor: 'bg-zinc-200 dark:bg-zinc-800', textColor: 'text-zinc-500' };
  }
  let score = 0;
  if (pw.length >= 8) score += 1;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1;
  if (/\d/.test(pw) || /[^A-Za-z0-9]/.test(pw)) score += 1;
  if (pw.length < 8) {
    return {
      level: 1,
      label: 'Too short (min 8 characters)',
      barColor: 'bg-[#E11D48]',
      textColor: 'text-[#E11D48]',
    };
  }
  if (score <= 1) {
    return {
      level: 1,
      label: 'Weak',
      barColor: 'bg-[#E11D48]',
      textColor: 'text-[#E11D48]',
    };
  }
  if (score === 2) {
    return {
      level: 2,
      label: 'Fair',
      barColor: 'bg-[#2563EB]',
      textColor: 'text-[#2563EB]',
    };
  }
  return {
    level: 3,
    label: 'Strong',
    barColor: 'bg-[#10B981]',
    textColor: 'text-[#10B981]',
  };
}

export const SignupView: React.FC = () => {
  const { signup, navigateTo, platformBillingConfig } = usePaySync();
  const trialDays = Math.max(1, platformBillingConfig?.trialPolicy?.trialDays || 30);

  // Only auto-expand & pre-fill referral code if ?ref= or ?referral= is actually present in the URL
  const urlReferralCode = useMemo(() => {
    if (typeof window === 'undefined') return '';
    return extractReferralCodeFromUrl(window.location.search) || '';
  }, []);

  const selectedPlanMeta = useMemo<{
    planName: string;
    billingCycle: 'monthly' | 'annual';
    currency: string;
  } | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const raw = window.sessionStorage.getItem('mbite_selected_plan');
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.planName === 'string') {
        return {
          planName: parsed.planName,
          billingCycle: parsed.billingCycle === 'annual' ? 'annual' : 'monthly',
          currency: typeof parsed.currency === 'string' ? parsed.currency : 'USD',
        };
      }
    } catch {
      // ignore malformed storage
    }
    return null;
  }, []);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [countryIso2, setCountryIso2] = useState('US');
  const [phoneLocal, setPhoneLocal] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [referralExpanded, setReferralExpanded] = useState(Boolean(urlReferralCode));
  const [referralCode, setReferralCode] = useState(urlReferralCode);

  const [agreeTerms, setAgreeTerms] = useState(false);
  const [legalModal, setLegalModal] = useState<LegalModalType>(null);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const selectedCountry = useMemo(() => getCountryByIso2(countryIso2), [countryIso2]);
  const passwordStrength = useMemo(() => evaluatePasswordStrength(password), [password]);

  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const phoneDigits = phoneLocal.replace(/\D/g, '');
  const phoneValid = phoneDigits.length >= 6;
  const nameValid = fullName.trim().length >= 2;
  const passwordValid = password.length >= 8;

  const isFormValid = nameValid && emailValid && phoneValid && passwordValid && agreeTerms;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setTouched({
      fullName: true,
      email: true,
      phone: true,
      password: true,
      terms: true,
    });
    setSubmitError(null);

    if (!nameValid) {
      setSubmitError('Please enter your full name.');
      return;
    }
    if (!emailValid) {
      setSubmitError('Please enter a valid work email address.');
      return;
    }
    if (!phoneValid) {
      setSubmitError('Please enter a valid phone or WhatsApp number.');
      return;
    }
    if (!passwordValid) {
      setSubmitError('Password must be at least 8 characters long.');
      return;
    }
    if (!agreeTerms) {
      setSubmitError('Please agree to the Terms of Service and Privacy Policy to continue.');
      return;
    }

    const formattedPhone = `${selectedCountry.dialCode} ${phoneLocal.trim()}`;

    setIsSubmitting(true);
    try {
      const res = await signup({
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        phone: formattedPhone,
        password,
        countryCode: selectedCountry.iso2,
        referralCode: referralCode.trim().toUpperCase() || undefined,
      });
      if (!res.ok) {
        setSubmitError(
          res.error || 'Unable to create your account. Please verify your details and try again.'
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      data-testid="production-signup-page"
      className="min-h-screen bg-[#F7F7F5] dark:bg-[#09090B] text-[#09090B] dark:text-zinc-100 flex flex-col items-center justify-center px-4 py-10"
    >
      <div className="w-full max-w-lg space-y-6">
        {/* Properly Spaced Top Bar */}
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => navigateTo('/', 'landing')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-600 dark:text-zinc-400 hover:text-[#09090B] dark:hover:text-white transition cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Home</span>
          </button>

          <button
            type="button"
            onClick={() => navigateTo('/', 'landing')}
            className="inline-flex items-center gap-2 cursor-pointer"
            aria-label="MbiteOS Home"
          >
            <span className="w-7 h-7 rounded-lg bg-[#09090B] dark:bg-white text-white dark:text-[#09090B] font-mono text-xs font-extrabold flex items-center justify-center tracking-tight">
              M.
            </span>
            <span className="text-sm font-bold tracking-tight text-[#09090B] dark:text-white">
              MbiteOS
            </span>
          </button>
        </div>

        {/* Centered Production Sign-Up Card */}
        <div className="bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] shadow-sm p-6 sm:p-8 space-y-6">
          <div className="space-y-1.5">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#09090B] dark:text-white">
              Create your MbiteOS account
            </h1>
            <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 leading-relaxed">
              Start your {trialDays}-day free trial. Configure your country, industry, and workspace in under 3 minutes.
            </p>
            {selectedPlanMeta && (
              <p
                data-testid="signup-selected-plan-note"
                className="text-xs font-medium text-[#2563EB] pt-0.5 font-mono"
              >
                Selected plan: {selectedPlanMeta.planName} ·{' '}
                {selectedPlanMeta.billingCycle === 'annual' ? 'Annual (Save 20%)' : 'Monthly'} (
                {selectedPlanMeta.currency}) — {trialDays}-day free trial
              </p>
            )}
          </div>

          {submitError && (
            <div
              data-testid="signup-error-banner"
              className="px-3.5 py-2.5 rounded-xl bg-[#E11D48]/10 border border-[#E11D48]/30 text-xs font-medium text-[#E11D48] flex items-center gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{submitError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Full Name */}
              <div className="space-y-1.5">
                <label
                  htmlFor="signup-fullname"
                  className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
                >
                  Full Name <span className="text-[#E11D48]">*</span>
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="signup-fullname"
                    data-testid="signup-fullname-input"
                    type="text"
                    required
                    autoComplete="name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    onBlur={() => setTouched((t) => ({ ...t, fullName: true }))}
                    placeholder="Your full name"
                    className={`w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#F7F7F5] dark:bg-zinc-900 border text-sm text-[#09090B] dark:text-white placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 transition ${
                      touched.fullName && !nameValid
                        ? 'border-[#E11D48]'
                        : 'border-[#E4E4E7] dark:border-[#27272A] focus:border-[#2563EB]'
                    }`}
                  />
                </div>
                {touched.fullName && !nameValid && (
                  <p className="text-[11px] text-[#E11D48]">Enter your full name.</p>
                )}
              </div>

              {/* Work Email */}
              <div className="space-y-1.5">
                <label
                  htmlFor="signup-email"
                  className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
                >
                  Work Email <span className="text-[#E11D48]">*</span>
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="signup-email"
                    data-testid="signup-email-input"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    onBlur={() => setTouched((t) => ({ ...t, email: true }))}
                    placeholder="name@company.com"
                    className={`w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#F7F7F5] dark:bg-zinc-900 border text-sm text-[#09090B] dark:text-white placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 transition ${
                      touched.email && !emailValid
                        ? 'border-[#E11D48]'
                        : 'border-[#E4E4E7] dark:border-[#27272A] focus:border-[#2563EB]'
                    }`}
                  />
                </div>
                {touched.email && !emailValid && (
                  <p className="text-[11px] text-[#E11D48]">Enter a valid email address.</p>
                )}
              </div>

              {/* Country Picker */}
              <div className="sm:col-span-2 space-y-1.5">
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Country <span className="text-[#E11D48]">*</span>
                </label>
                <SearchableCountryPicker
                  value={countryIso2}
                  onSelect={(c) => setCountryIso2(c.iso2)}
                  testId="signup-country-picker"
                  placeholder="Search country or dial code (e.g. United States, UK, Nigeria, UAE)..."
                />
              </div>

              {/* Phone / WhatsApp with Dial Code Prefix */}
              <div className="sm:col-span-2 space-y-1.5">
                <label
                  htmlFor="signup-phone"
                  className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
                >
                  Phone / WhatsApp <span className="text-[#E11D48]">*</span>
                </label>
                <div className="flex items-stretch gap-2">
                  <div
                    data-testid="signup-dial-code"
                    className="px-3 rounded-xl bg-[#F7F7F5] dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A] flex items-center gap-1.5 font-mono text-xs font-semibold text-[#09090B] dark:text-white shrink-0"
                  >
                    <span aria-hidden="true">{selectedCountry.flag}</span>
                    <span>{selectedCountry.dialCode}</span>
                  </div>
                  <div className="relative flex-1 min-w-0">
                    <Phone className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="signup-phone"
                      data-testid="signup-phone-input"
                      type="tel"
                      required
                      autoComplete="tel-national"
                      value={phoneLocal}
                      onChange={(e) => setPhoneLocal(e.target.value)}
                      onBlur={() => setTouched((t) => ({ ...t, phone: true }))}
                      placeholder="Phone or WhatsApp number"
                      className={`w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#F7F7F5] dark:bg-zinc-900 border text-sm font-mono text-[#09090B] dark:text-white placeholder:font-sans placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 transition ${
                        touched.phone && !phoneValid
                          ? 'border-[#E11D48]'
                          : 'border-[#E4E4E7] dark:border-[#27272A] focus:border-[#2563EB]'
                      }`}
                    />
                  </div>
                </div>
                {touched.phone && !phoneValid && (
                  <p className="text-[11px] text-[#E11D48]">Enter a valid phone number.</p>
                )}
              </div>

              {/* Password + Show/Hide + 3-Bar Strength Meter */}
              <div className="sm:col-span-2 space-y-1.5">
                <label
                  htmlFor="signup-password"
                  className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
                >
                  Password <span className="text-[#E11D48]">*</span>
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="signup-password"
                    data-testid="signup-password-input"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onBlur={() => setTouched((t) => ({ ...t, password: true }))}
                    placeholder="Minimum 8 characters"
                    className={`w-full pl-9 pr-10 py-2.5 rounded-xl bg-[#F7F7F5] dark:bg-zinc-900 border text-sm text-[#09090B] dark:text-white placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 transition ${
                      touched.password && !passwordValid
                        ? 'border-[#E11D48]'
                        : 'border-[#E4E4E7] dark:border-[#27272A] focus:border-[#2563EB]'
                    }`}
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-[#09090B] dark:hover:text-white cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                {/* 3-Bar Strength Indicator */}
                {password.length > 0 && (
                  <div className="space-y-1 pt-0.5" data-testid="signup-password-strength">
                    <div className="grid grid-cols-3 gap-1.5">
                      {[1, 2, 3].map((bar) => (
                        <div
                          key={bar}
                          className={`h-1 rounded-full transition-colors ${
                            passwordStrength.level >= bar
                              ? passwordStrength.barColor
                              : 'bg-zinc-200 dark:bg-zinc-800'
                          }`}
                        />
                      ))}
                    </div>
                    <div className={`text-[11px] font-medium ${passwordStrength.textColor}`}>
                      {passwordStrength.label}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Collapsed Optional Referral Code Toggle */}
            <div className="pt-1">
              <button
                type="button"
                data-testid="signup-referral-toggle"
                onClick={() => setReferralExpanded((o) => !o)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 dark:text-zinc-400 hover:text-[#2563EB] transition cursor-pointer"
              >
                <Tag className="w-3.5 h-3.5" />
                <span>Have a referral code?</span>
                {referralExpanded ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>

              {referralExpanded && (
                <div className="mt-2">
                  <input
                    type="text"
                    data-testid="signup-referral-input"
                    value={referralCode}
                    onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
                    placeholder="Enter referral code (optional)"
                    className="w-full px-3 py-2 rounded-xl bg-[#F7F7F5] dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A] font-mono text-xs text-[#09090B] dark:text-white placeholder:font-sans placeholder:text-zinc-400 focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
              )}
            </div>

            {/* Unchecked-by-Default Terms & Privacy Policy Consent */}
            <div className="pt-1">
              <label className="flex items-start gap-2.5 text-xs text-zinc-600 dark:text-zinc-400 cursor-pointer select-none">
                <input
                  type="checkbox"
                  data-testid="signup-terms-checkbox"
                  checked={agreeTerms}
                  onChange={(e) => setAgreeTerms(e.target.checked)}
                  className="mt-0.5 rounded border-zinc-300 dark:border-zinc-700 text-[#09090B] focus:ring-[#2563EB]"
                />
                <span className="leading-relaxed">
                  I agree to the{' '}
                  <button
                    type="button"
                    data-testid="open-terms-modal-btn"
                    onClick={(e) => {
                      e.preventDefault();
                      setLegalModal('terms');
                    }}
                    className="font-semibold text-[#09090B] dark:text-white underline underline-offset-2 hover:text-[#2563EB] cursor-pointer"
                  >
                    Terms of Service
                  </button>{' '}
                  and{' '}
                  <button
                    type="button"
                    data-testid="open-privacy-modal-btn"
                    onClick={(e) => {
                      e.preventDefault();
                      setLegalModal('privacy');
                    }}
                    className="font-semibold text-[#09090B] dark:text-white underline underline-offset-2 hover:text-[#2563EB] cursor-pointer"
                  >
                    Privacy Policy
                  </button>
                  .
                </span>
              </label>
            </div>

            {/* Primary Obsidian CTA */}
            <button
              type="submit"
              data-testid="signup-submit-btn"
              disabled={!isFormValid || isSubmitting}
              className="w-full py-3 px-4 rounded-xl bg-[#09090B] dark:bg-white text-white dark:text-[#09090B] text-sm font-bold flex items-center justify-center gap-2 hover:opacity-95 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
            >
              <span>{isSubmitting ? 'Creating Account...' : 'Create Account & Set Up Business'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="pt-4 border-t border-[#E4E4E7] dark:border-[#27272A] flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
            <span className="inline-flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 text-[#10B981]" />
              <span>{trialDays}-day free trial · No credit card required</span>
            </span>
            <button
              type="button"
              onClick={() => navigateTo('/app/login')}
              className="font-semibold text-[#2563EB] hover:underline cursor-pointer"
            >
              Already have an account? Sign in
            </button>
          </div>
        </div>
      </div>

      {/* Terms of Service & Privacy Policy Preview Modal */}
      {legalModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={legalModal === 'terms' ? 'Terms of Service' : 'Privacy Policy'}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setLegalModal(null);
          }}
        >
          <div
            data-testid={`legal-modal-${legalModal}`}
            className="max-w-lg w-full max-h-[85vh] flex flex-col overflow-hidden bg-white dark:bg-[#111113] text-[#09090B] dark:text-zinc-100 rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] shadow-2xl"
          >
            <div className="shrink-0 px-5 py-4 border-b border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {legalModal === 'terms' ? (
                  <FileText className="w-4 h-4 text-[#2563EB]" />
                ) : (
                  <Shield className="w-4 h-4 text-[#10B981]" />
                )}
                <h2 className="text-sm font-bold text-[#09090B] dark:text-white">
                  {legalModal === 'terms' ? 'MbiteOS Terms of Service' : 'MbiteOS Privacy Policy'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setLegalModal(null)}
                aria-label="Close legal preview"
                className="p-1.5 rounded-lg text-zinc-500 hover:text-[#09090B] dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3 text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
              {legalModal === 'terms' ? (
                <>
                  <p className="font-semibold text-[#09090B] dark:text-white">
                    1. Workspace Access &amp; Free Trial
                  </p>
                  <p>
                    Your MbiteOS account includes a {trialDays}-day free trial with full access to invoicing, inventory, point-of-sale, and bookkeeping tools. You remain the sole owner of all business records, customer lists, invoices, and financial ledgers entered into your workspace.
                  </p>
                  <p className="font-semibold text-[#09090B] dark:text-white">
                    2. Account Security &amp; Roles
                  </p>
                  <p>
                    Account owners are responsible for managing staff credentials, role permissions, and branch access controls within their organization.
                  </p>
                  <p className="font-semibold text-[#09090B] dark:text-white">
                    3. Compliance &amp; Billing
                  </p>
                  <p>
                    Tax rates, withholding rules, and invoice numbering configured inside MbiteOS are customizable per business and should be reviewed with your local tax advisor to ensure alignment with applicable regional regulations.
                  </p>
                </>
              ) : (
                <>
                  <p className="font-semibold text-[#09090B] dark:text-white">
                    1. Data Ownership &amp; Isolation
                  </p>
                  <p>
                    Each business workspace on MbiteOS is strictly isolated. Your inventory, customer records, receipts, invoices, and bank reconciliation data are never shared with or visible to other organizations.
                  </p>
                  <p className="font-semibold text-[#09090B] dark:text-white">
                    2. Information We Collect
                  </p>
                  <p>
                    We collect only the account details needed to provision your workspace (name, email, country, and phone number) along with the business records you choose to store in MbiteOS.
                  </p>
                  <p className="font-semibold text-[#09090B] dark:text-white">
                    3. Exports &amp; Deletion Rights
                  </p>
                  <p>
                    You may export your invoices, customer statements, product catalogs, and ledger reports at any time, or request complete deletion of your workspace data.
                  </p>
                </>
              )}
            </div>

            <div className="shrink-0 px-5 py-3 border-t border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-end gap-2 bg-[#F7F7F5] dark:bg-zinc-900">
              <button
                type="button"
                onClick={() => setLegalModal(null)}
                className="px-4 py-1.5 rounded-lg bg-[#09090B] dark:bg-white text-white dark:text-[#09090B] text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
