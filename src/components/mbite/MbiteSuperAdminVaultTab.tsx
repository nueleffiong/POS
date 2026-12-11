import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Copy,
  KeyRound,
  Landmark,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Terminal,
  Unlock,
  Webhook,
  X,
} from 'lucide-react';
import {
  MONNIFY_LIVE_BASE_URL,
  MONNIFY_SANDBOX_BASE_URL,
  PSP_SECRET_KEY_ALLOWLIST,
  PSP_SECRET_METADATA,
  formatMaskedFingerprint,
  formatVaultTimestamp,
  getProviderDisplayLabel,
  type AdminPspVaultHealthResponse,
  type MonnifyBaseUrl,
  type PspActiveProvider,
  type PspSecretKeyName,
} from '../../utils/mbitePspVaultLogic';
import type { PlatformEscrowAccountsConfig } from '../../utils/escrow';

interface MbiteSuperAdminVaultTabProps {
  platformEscrowAccounts: PlatformEscrowAccountsConfig;
  onOpenConfigureCustodyAccounts: () => void;
  onToast: (message: string) => void;
}

interface AuthStatusResponse {
  ok: boolean;
  envPasscodeConfigured: boolean;
  requiresFirstRunClaim: boolean;
  claimedByEmail: string | null;
}

function generateCrypto32ByteHexPepper(): string {
  const bytes = new Uint8Array(32);
  window.crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export const MbiteSuperAdminVaultTab: React.FC<MbiteSuperAdminVaultTabProps> = ({
  platformEscrowAccounts,
  onOpenConfigureCustodyAccounts,
  onToast,
}) => {
  // Strictly in-memory Super Admin Vault Bearer token (NEVER persisted to localStorage/sessionStorage)
  const [vaultToken, setVaultToken] = useState<string | null>(null);
  const [vaultActorEmail, setVaultActorEmail] = useState<string>('superadmin@mbite.store');

  // Lock/Claim gate state
  const [authStatus, setAuthStatus] = useState<AuthStatusResponse | null>(null);
  const [passcodeInput, setPasscodeInput] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Vault health & non-secret config snapshot
  const [snapshot, setSnapshot] = useState<AdminPspVaultHealthResponse | null>(null);
  const [loadingHealth, setLoadingHealth] = useState(false);
  const [healthError, setHealthError] = useState<string | null>(null);

  // Provider configuration form state (strictly non-secret fields only)
  const [draftProvider, setDraftProvider] = useState<PspActiveProvider>('sandbox');
  const [draftPaystackPublicKey, setDraftPaystackPublicKey] = useState('');
  const [draftMonnifyContractCode, setDraftMonnifyContractCode] = useState('');
  const [draftMonnifyBaseUrl, setDraftMonnifyBaseUrl] =
    useState<MonnifyBaseUrl>(MONNIFY_SANDBOX_BASE_URL);
  const [savingProvider, setSavingProvider] = useState(false);
  const [copiedWebhook, setCopiedWebhook] = useState(false);

  // Write-only Secret Rotation Modal state (cleared immediately on submit/close)
  const [rotatingKey, setRotatingKey] = useState<PspSecretKeyName | null>(null);
  const [rotationSecretValue, setRotationSecretValue] = useState('');
  const [rotationConfirmed, setRotationConfirmed] = useState(false);
  const [rotatingBusy, setRotatingBusy] = useState(false);
  const [rotationError, setRotationError] = useState<string | null>(null);

  const loadAuthStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/psp-secrets/auth-status', {
        cache: 'no-store',
      });
      const data = (await res.json()) as AuthStatusResponse;
      if (data.ok) {
        setAuthStatus(data);
        if (data.claimedByEmail) {
          setVaultActorEmail(data.claimedByEmail);
        }
      }
    } catch {
      setAuthError('Unable to check Encrypted Vault lock status.');
    }
  }, []);

  useEffect(() => {
    loadAuthStatus();
  }, [loadAuthStatus]);

  const fetchVaultHealth = useCallback(
    async (bearerToken: string) => {
      setLoadingHealth(true);
      setHealthError(null);
      try {
        const res = await fetch('/api/admin/psp-secrets', {
          method: 'GET',
          cache: 'no-store',
          headers: {
            Authorization: `Bearer ${bearerToken}`,
          },
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          if (res.status === 401 || res.status === 403) {
            setVaultToken(null);
            setSnapshot(null);
          }
          setHealthError(data.error || 'Unable to load Encrypted Vault health.');
          return;
        }
        const typed = data as AdminPspVaultHealthResponse;
        setSnapshot(typed);
        setDraftProvider(typed.config.activeProvider);
        setDraftPaystackPublicKey(typed.config.paystackPublicKey || '');
        setDraftMonnifyContractCode(typed.config.monnifyContractCode || '');
        setDraftMonnifyBaseUrl(typed.config.monnifyBaseUrl || MONNIFY_SANDBOX_BASE_URL);
      } catch {
        setHealthError('Network error while contacting the Encrypted Secret Vault.');
      } finally {
        setLoadingHealth(false);
      }
    },
    []
  );

  const handleUnlockVaultSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    const trimmedPass = passcodeInput.trim();
    if (trimmedPass.length < 6) {
      setAuthError('Enter a Vault passphrase of at least 6 characters.');
      return;
    }

    setAuthBusy(true);
    try {
      const res = await fetch('/api/admin/psp-secrets/unlock', {
        method: 'POST',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          passcode: trimmedPass,
          actorEmail: vaultActorEmail.trim() || 'superadmin@mbite.store',
          role: 'super_admin',
        }),
      });
      const data = await res.json();
      // Immediately clear passphrase from input memory
      setPasscodeInput('');

      if (!res.ok || !data.ok || !data.token) {
        setAuthError(data.error || 'Super Admin Vault authentication failed.');
        return;
      }

      setVaultToken(data.token);
      if (data.actorEmail) setVaultActorEmail(data.actorEmail);
      await loadAuthStatus();
      await fetchVaultHealth(data.token);
      onToast(
        data.claimed
          ? 'Super Admin Vault passphrase claimed and encrypted session unlocked.'
          : 'Encrypted Secret Vault unlocked for this Super Admin session.'
      );
    } catch {
      setPasscodeInput('');
      setAuthError('Failed to reach Vault authentication service.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLockVault = () => {
    setVaultToken(null);
    setSnapshot(null);
    setRotatingKey(null);
    setRotationSecretValue('');
    setRotationConfirmed(false);
    onToast('Encrypted Secret Vault session locked and cleared from memory.');
  };

  const handleSaveProviderConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vaultToken) return;
    setSavingProvider(true);
    setHealthError(null);
    try {
      const res = await fetch('/api/admin/psp-secrets', {
        method: 'POST',
        cache: 'no-store',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${vaultToken}`,
        },
        body: JSON.stringify({
          action: 'update_provider',
          active_provider: draftProvider,
          paystack_public_key: draftPaystackPublicKey.trim(),
          monnify_contract_code: draftMonnifyContractCode.trim(),
          monnify_base_url: draftMonnifyBaseUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setHealthError(data.error || 'Failed to save PSP configuration.');
        return;
      }
      const typed = data as AdminPspVaultHealthResponse;
      setSnapshot(typed);
      setDraftProvider(typed.config.activeProvider);
      setDraftPaystackPublicKey(typed.config.paystackPublicKey || '');
      setDraftMonnifyContractCode(typed.config.monnifyContractCode || '');
      setDraftMonnifyBaseUrl(typed.config.monnifyBaseUrl || MONNIFY_SANDBOX_BASE_URL);
      onToast(`Active Virtual Account Rail switched to ${getProviderDisplayLabel(typed.config.activeProvider)}.`);
    } catch {
      setHealthError('Network error while saving PSP provider settings.');
    } finally {
      setSavingProvider(false);
    }
  };

  const handleOpenRotateModal = (keyName: PspSecretKeyName) => {
    setRotatingKey(keyName);
    setRotationSecretValue('');
    setRotationConfirmed(false);
    setRotationError(null);
  };

  const handleCloseRotateModal = () => {
    setRotatingKey(null);
    setRotationSecretValue('');
    setRotationConfirmed(false);
    setRotationError(null);
  };

  const handleRotateSecretSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vaultToken || !rotatingKey) return;
    if (!rotationConfirmed) {
      setRotationError('Confirm the live webhook impact checkbox before rotating.');
      return;
    }

    const secretToSubmit = rotationSecretValue.trim();
    if (secretToSubmit.length < 8) {
      setRotationError('Secret value must be at least 8 characters long.');
      return;
    }

    // Immediately clear raw secret input from React state before awaiting network completion
    setRotationSecretValue('');
    setRotatingBusy(true);
    setRotationError(null);

    try {
      const res = await fetch('/api/admin/psp-secrets', {
        method: 'POST',
        cache: 'no-store',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${vaultToken}`,
        },
        body: JSON.stringify({
          action: 'rotate_secret',
          key_name: rotatingKey,
          secret_value: secretToSubmit,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setRotationError(data.error || 'Failed to rotate secret in Encrypted Vault.');
        return;
      }

      const typed = data as AdminPspVaultHealthResponse;
      const rotatedKeyName = rotatingKey;
      setSnapshot(typed);
      handleCloseRotateModal();
      onToast(`${rotatedKeyName} securely rotated in Encrypted Vault (write-only).`);
    } catch {
      setRotationError('Network error while communicating with Encrypted Vault.');
    } finally {
      setRotatingBusy(false);
    }
  };

  const handleCopyWebhookUrl = () => {
    const url = snapshot?.webhookUrl || '';
    if (!url) return;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedWebhook(true);
    setTimeout(() => setCopiedWebhook(false), 2000);
  };

  const configuredSecretsCount = snapshot
    ? PSP_SECRET_KEY_ALLOWLIST.filter((k) => snapshot.secrets[k]?.configured).length
    : 0;

  return (
    <section aria-label="PSP Webhook Rails and Encrypted Secret Vault" className="space-y-6">
      {/* Top Hero Header Card + Platform Custody Summary */}
      <div className="bg-lifi-routing-wash dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] p-5 sm:p-6 shadow-[0_4px_20px_rgba(14,16,21,0.04)] space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-[#0E1015] dark:bg-white text-white dark:text-[#0E1015]">
                //escrow_vault · Zero-Read Encrypted
              </span>
              <span
                data-testid="vault-session-status-badge"
                className={`font-mono text-[10px] font-bold uppercase px-2.5 py-1 rounded-full border inline-flex items-center gap-1.5 ${
                  vaultToken
                    ? 'bg-[#ECFDF5] dark:bg-[#10B981]/15 text-[#059669] dark:text-[#10B981] border-[#A7F3D0] dark:border-[#10B981]/30'
                    : 'bg-[#EEF0FF] dark:bg-[#4635F5]/15 text-[#4635F5] dark:text-[#818CF8] border-[#C7D2FE] dark:border-[#4635F5]/30'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    vaultToken ? 'bg-[#10B981]' : 'bg-[#4635F5]'
                  }`}
                />
                {vaultToken ? 'VAULT SESSION ACTIVE' : 'VAULT LOCKED'}
              </span>
            </div>
            <h2 className="text-xl font-extrabold tracking-[-0.02em] text-[#0E1015] dark:text-white">
              PSP &amp; Webhook Rails — Platform Vault Accounts
            </h2>
            <p className="text-xs text-[#4B5563] dark:text-slate-400 max-w-2xl leading-relaxed">
              Switch live Dynamic Virtual Account providers, copy verified HMAC-SHA512 webhook
              endpoints, and rotate server-side secret keys via write-only encrypted storage.
              Plaintext keys are never returned to the browser.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onOpenConfigureCustodyAccounts}
              className="px-4 py-2 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#0E1015] hover:bg-[#F8F9FC] text-[#0E1015] dark:text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors"
            >
              <Landmark className="w-3.5 h-3.5 text-[#4635F5] dark:text-[#818CF8]" />
              <span>Custody Bank &amp; USDT Accounts</span>
            </button>

            {vaultToken && (
              <>
                <button
                  type="button"
                  onClick={() => fetchVaultHealth(vaultToken)}
                  disabled={loadingHealth}
                  className="px-3.5 py-2 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#0E1015] hover:bg-[#F8F9FC] text-[#0E1015] dark:text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingHealth ? 'animate-spin' : ''}`} />
                  <span>Refresh Health</span>
                </button>
                <button
                  type="button"
                  data-testid="lock-vault-btn"
                  onClick={handleLockVault}
                  className="px-4 py-2 rounded-full bg-[#0E1015] dark:bg-white hover:opacity-90 text-white dark:text-[#0E1015] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5 text-[#10B981]" />
                  <span>Lock Vault</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Active Platform Custody Strip (Non-Sensitive Settlement Details) */}
        <div className="pt-4 border-t border-[#E5E7EB] dark:border-[#262938] flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 font-mono text-[11px] text-[#4B5563] dark:text-slate-400">
            <span className="font-bold text-[#0E1015] dark:text-white uppercase text-[10px]">
              CENTRAL CUSTODY RAILS:
            </span>
            {platformEscrowAccounts.bankAccounts[0] && (
              <span>
                {platformEscrowAccounts.bankAccounts[0].bankName} •{' '}
                <strong className="text-[#0E1015] dark:text-white">
                  {platformEscrowAccounts.bankAccounts[0].accountNumber}
                </strong>
              </span>
            )}
            <span>MoMo: {platformEscrowAccounts.mobileMoney.number}</span>
            <span>TRC20: {platformEscrowAccounts.crypto.trc20Address.slice(0, 12)}…</span>
          </div>
          {snapshot && (
            <span className="font-mono text-[10px] font-bold uppercase text-[#10B981]">
              {configuredSecretsCount}/{PSP_SECRET_KEY_ALLOWLIST.length} SECRETS CONFIGURED
            </span>
          )}
        </div>
      </div>

      {/* Vault Unlock / First-Run Passphrase Claim Gate */}
      {!vaultToken ? (
        <div
          data-testid="vault-unlock-gate"
          className="bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] p-6 sm:p-8 shadow-[0_4px_20px_rgba(14,16,21,0.04)] max-w-2xl"
        >
          <div className="flex items-start gap-4">
            <div className="w-11 h-11 rounded-2xl bg-[#EEF0FF] dark:bg-[#4635F5]/20 text-[#4635F5] dark:text-[#818CF8] flex items-center justify-center shrink-0">
              <KeyRound className="w-5 h-5" />
            </div>
            <div className="space-y-1.5 flex-1">
              <div className="font-mono text-[10px] font-bold uppercase text-[#4635F5] dark:text-[#818CF8]">
                {authStatus?.requiresFirstRunClaim
                  ? 'FIRST-RUN SUPER ADMIN VAULT CLAIM'
                  : 'SUPER ADMIN STEP-UP VERIFICATION'}
              </div>
              <h3 className="text-lg font-extrabold tracking-[-0.02em] text-[#0E1015] dark:text-white">
                {authStatus?.requiresFirstRunClaim
                  ? 'Claim Encrypted Secret Vault Passphrase'
                  : 'Unlock Encrypted Secret Vault'}
              </h3>
              <p className="text-xs text-[#4B5563] dark:text-slate-400 leading-relaxed">
                {authStatus?.requiresFirstRunClaim
                  ? 'Set your initial Super Admin Vault passphrase. It is hashed server-side with scrypt and locks first-run claiming immediately. Your session token stays strictly in browser memory.'
                  : 'Verify your Super Admin Vault passphrase to inspect secret health status, switch active virtual account rails, or rotate write-only PSP credentials.'}
              </p>
            </div>
          </div>

          <form onSubmit={handleUnlockVaultSubmit} className="mt-6 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label
                  htmlFor="vault-admin-email"
                  className="block font-mono text-[10px] font-bold uppercase text-[#4B5563] dark:text-slate-400"
                >
                  Super Admin Actor Email
                </label>
                <input
                  id="vault-admin-email"
                  type="email"
                  required
                  value={vaultActorEmail}
                  onChange={(e) => setVaultActorEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:border-[#4635F5] font-mono text-xs text-[#0E1015] dark:text-white"
                />
              </div>
              <div className="space-y-1.5">
                <label
                  htmlFor="vault-passphrase-input"
                  className="block font-mono text-[10px] font-bold uppercase text-[#4B5563] dark:text-slate-400"
                >
                  {authStatus?.requiresFirstRunClaim
                    ? 'Choose Vault Passphrase (min 6 chars) *'
                    : 'Vault Passphrase *'}
                </label>
                <input
                  id="vault-passphrase-input"
                  data-testid="vault-passphrase-input"
                  type="password"
                  required
                  minLength={6}
                  autoComplete="new-password"
                  placeholder="••••••••••••"
                  value={passcodeInput}
                  onChange={(e) => setPasscodeInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:border-[#4635F5] font-mono text-xs text-[#0E1015] dark:text-white"
                />
              </div>
            </div>

            {authError && (
              <div
                role="alert"
                className="p-3 rounded-xl border border-[#E11D48]/30 bg-[#FFF1F2] dark:bg-[#E11D48]/10 text-xs font-semibold text-[#E11D48] flex items-center gap-2"
              >
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>{authError}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <span className="font-mono text-[10px] text-[#4B5563] dark:text-slate-400">
                SERVICE_ROLE ISOLATED · ZERO LOCALSTORAGE TOKENS
              </span>
              <button
                type="submit"
                data-testid="unlock-vault-submit-btn"
                disabled={authBusy}
                className="px-5 py-2.5 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer shadow-[0_4px_14px_rgba(70,53,245,0.22)]"
              >
                <Unlock className="w-3.5 h-3.5" />
                <span>
                  {authBusy
                    ? 'Verifying...'
                    : authStatus?.requiresFirstRunClaim
                    ? 'Claim & Unlock Encrypted Vault'
                    : 'Unlock Encrypted Vault'}
                </span>
              </button>
            </div>
          </form>
        </div>
      ) : (
        /* Unlocked Bento Grid: 1. Active Rail Switcher, 2. Write-Only Secret Vault, 3. Security Audit Trail */
        <div className="space-y-6">
          {healthError && (
            <div
              role="alert"
              className="p-3.5 rounded-xl border border-[#E11D48]/30 bg-[#FFF1F2] dark:bg-[#E11D48]/10 text-xs font-semibold text-[#E11D48] flex items-center gap-2"
            >
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>{healthError}</span>
            </div>
          )}

          {/* CARD 1: Active Payment Rail & Mode Switcher + Live Webhook Endpoint */}
          <div
            data-testid="active-psp-rail-card"
            className="bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] p-6 shadow-[0_4px_20px_rgba(14,16,21,0.04)] space-y-6"
          >
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
              <div>
                <div className="font-mono text-[10px] font-bold uppercase text-[#4635F5] dark:text-[#818CF8]">
                  01 // ACTIVE VIRTUAL ACCOUNT ROUTING
                </div>
                <h3 className="text-base font-extrabold tracking-[-0.02em] text-[#0E1015] dark:text-white mt-0.5">
                  Active Payment Rail &amp; Mode Switcher
                </h3>
                <p className="text-xs text-[#4B5563] dark:text-slate-400 mt-0.5">
                  Route live storefront escrow checkouts through Paystack DVA, Monnify Reserved
                  Accounts, or the built-in Sandbox Simulator.
                </p>
              </div>
              <span
                data-testid="active-psp-badge"
                className="font-mono text-[10px] font-bold uppercase px-3 py-1 rounded-full bg-[#EEF0FF] dark:bg-[#4635F5]/15 text-[#4635F5] dark:text-[#818CF8] border border-[#C7D2FE] dark:border-[#4635F5]/30 shrink-0"
              >
                ACTIVE: {snapshot ? getProviderDisplayLabel(snapshot.config.activeProvider) : 'Loading...'}
              </span>
            </div>

            <form onSubmit={handleSaveProviderConfig} className="space-y-5">
              {/* Segmented Routing Mode Switcher */}
              <div
                role="radiogroup"
                aria-label="Active Virtual Account Provider"
                className="grid grid-cols-1 md:grid-cols-3 gap-2.5 p-1.5 rounded-[20px] bg-[#F8F9FC] dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938]"
              >
                {(
                  [
                    {
                      id: 'sandbox' as const,
                      title: 'Sandbox Simulator',
                      tag: 'DEV / QA',
                      desc: 'Instant HMAC-SHA512 simulated bank transfer credits with zero live funds.',
                    },
                    {
                      id: 'paystack' as const,
                      title: 'Paystack Dedicated Virtual Accounts',
                      tag: 'X-PAYSTACK-SIGNATURE',
                      desc: 'Single-use Paystack DVA accounts verified via HMAC-SHA512 webhooks.',
                    },
                    {
                      id: 'monnify' as const,
                      title: 'Monnify Reserved Accounts',
                      tag: 'MONNIFY-SIGNATURE',
                      desc: 'Reserved bank virtual accounts with live instant bank reconciliation.',
                    },
                  ] as const
                ).map((opt) => {
                  const selected = draftProvider === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      data-testid={`psp-provider-option-${opt.id}`}
                      onClick={() => setDraftProvider(opt.id)}
                      className={`p-3.5 rounded-[16px] text-left transition-all cursor-pointer border ${
                        selected
                          ? 'bg-[#4635F5] text-white border-[#4635F5] shadow-[0_4px_14px_rgba(70,53,245,0.22)]'
                          : 'bg-white dark:bg-[#151823] text-[#0E1015] dark:text-white border-[#E5E7EB] dark:border-[#262938] hover:border-[#4635F5]/50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`font-mono text-[10px] font-bold uppercase ${
                            selected ? 'text-white/90' : 'text-[#4635F5] dark:text-[#818CF8]'
                          }`}
                        >
                          {opt.tag}
                        </span>
                        <span
                          className={`w-2 h-2 rounded-full ${
                            selected ? 'bg-[#10B981]' : 'bg-[#E5E7EB] dark:bg-[#262938]'
                          }`}
                        />
                      </div>
                      <div className="text-xs font-extrabold tracking-tight mt-1.5">
                        {opt.title}
                      </div>
                      <p
                        className={`text-[11px] mt-1 leading-snug ${
                          selected ? 'text-white/80' : 'text-[#4B5563] dark:text-slate-400'
                        }`}
                      >
                        {opt.desc}
                      </p>
                    </button>
                  );
                })}
              </div>

              {/* Non-Secret Provider Parameters */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="paystack-public-key-input"
                    className="block font-mono text-[10px] font-bold uppercase text-[#4B5563] dark:text-slate-400"
                  >
                    Paystack Public Key (Non-Secret)
                  </label>
                  <input
                    id="paystack-public-key-input"
                    data-testid="paystack-public-key-input"
                    type="text"
                    placeholder="pk_live_••••••••••••••••"
                    value={draftPaystackPublicKey}
                    onChange={(e) => setDraftPaystackPublicKey(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:border-[#4635F5] font-mono text-xs text-[#0E1015] dark:text-white"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="monnify-contract-code-input"
                    className="block font-mono text-[10px] font-bold uppercase text-[#4B5563] dark:text-slate-400"
                  >
                    Monnify Contract Code
                  </label>
                  <input
                    id="monnify-contract-code-input"
                    data-testid="monnify-contract-code-input"
                    type="text"
                    placeholder="e.g. 4934121693"
                    value={draftMonnifyContractCode}
                    onChange={(e) => setDraftMonnifyContractCode(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:border-[#4635F5] font-mono text-xs text-[#0E1015] dark:text-white"
                  />
                </div>

                <div className="space-y-1.5">
                  <span className="block font-mono text-[10px] font-bold uppercase text-[#4B5563] dark:text-slate-400">
                    Monnify Environment
                  </span>
                  <div
                    role="group"
                    aria-label="Monnify Environment"
                    className="grid grid-cols-2 gap-1.5 p-1 rounded-full bg-[#F8F9FC] dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938]"
                  >
                    {(
                      [
                        { label: 'Sandbox', url: MONNIFY_SANDBOX_BASE_URL },
                        { label: 'Live', url: MONNIFY_LIVE_BASE_URL },
                      ] as const
                    ).map((env) => {
                      const active = draftMonnifyBaseUrl === env.url;
                      return (
                        <button
                          key={env.label}
                          type="button"
                          data-testid={`monnify-env-${env.label.toLowerCase()}`}
                          onClick={() => setDraftMonnifyBaseUrl(env.url)}
                          className={`py-1.5 rounded-full font-mono text-[11px] font-bold cursor-pointer transition-all ${
                            active
                              ? 'bg-[#4635F5] text-white'
                              : 'text-[#4B5563] dark:text-slate-400 hover:text-[#0E1015] dark:hover:text-white'
                          }`}
                        >
                          {env.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <span className="font-mono text-[10px] text-[#4B5563] dark:text-slate-400">
                  MONNIFY BASE URL: {draftMonnifyBaseUrl}
                </span>
                <button
                  type="submit"
                  data-testid="save-psp-provider-btn"
                  disabled={savingProvider}
                  className="px-5 py-2.5 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer shadow-[0_4px_14px_rgba(70,53,245,0.22)]"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>
                    {savingProvider ? 'Saving Rail Config...' : 'Save Payment Rail Configuration'}
                  </span>
                </button>
              </div>
            </form>

            {/* Live Webhook Endpoint URL Box + Paystack / Monnify Paste Instructions */}
            <div className="pt-5 border-t border-[#E5E7EB] dark:border-[#262938] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-2">
                  <Webhook className="w-4 h-4 text-[#4635F5] dark:text-[#818CF8]" />
                  <span className="text-xs font-bold text-[#0E1015] dark:text-white">
                    Live Dual-Provider Webhook Endpoint URL
                  </span>
                </div>
                <span className="font-mono text-[10px] font-bold uppercase text-[#10B981]">
                  RAW-BODY HMAC-SHA512 VERIFIED
                </span>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 p-3 rounded-2xl bg-[#0E1015] text-white border border-[#262938]">
                <code
                  data-testid="live-webhook-endpoint-url"
                  className="font-mono text-[11px] sm:text-xs text-[#10B981] break-all flex-1"
                >
                  {snapshot?.webhookUrl ||
                    'https://mbite-prod-vault.supabase.co/functions/v1/virtual-account-webhook'}
                </code>
                <button
                  type="button"
                  data-testid="copy-webhook-url-btn"
                  onClick={handleCopyWebhookUrl}
                  className="px-4 py-2 rounded-full bg-white hover:bg-[#F8F9FC] text-[#0E1015] font-mono text-[11px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 transition-colors"
                >
                  {copiedWebhook ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#10B981]" />
                      <span>Copied URL</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy URL</span>
                    </>
                  )}
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px]">
                <div className="p-3.5 rounded-[16px] border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] space-y-1">
                  <div className="font-mono text-[10px] font-bold uppercase text-[#0E1015] dark:text-white">
                    PAYSTACK DASHBOARD SETUP
                  </div>
                  <p className="text-[#4B5563] dark:text-slate-400 leading-relaxed">
                    Go to <strong>Settings → API Keys &amp; Webhooks</strong> and paste the URL
                    above into <strong>Live Webhook URL</strong>. Incoming payloads are verified
                    against <code className="font-mono text-[#4635F5] dark:text-[#818CF8]">x-paystack-signature</code>.
                  </p>
                </div>
                <div className="p-3.5 rounded-[16px] border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] space-y-1">
                  <div className="font-mono text-[10px] font-bold uppercase text-[#0E1015] dark:text-white">
                    MONNIFY DASHBOARD SETUP
                  </div>
                  <p className="text-[#4B5563] dark:text-slate-400 leading-relaxed">
                    Go to <strong>Developer → Webhook URLs</strong> and register the endpoint for{' '}
                    <strong>Transaction Completion</strong>. Payloads are verified against{' '}
                    <code className="font-mono text-[#4635F5] dark:text-[#818CF8]">monnify-signature</code>.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* CARD 2: Encrypted Secret Vault (Write-Only) */}
          <div
            data-testid="encrypted-secret-vault-card"
            className="bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] shadow-[0_4px_20px_rgba(14,16,21,0.04)] overflow-hidden"
          >
            <div className="px-6 py-5 border-b border-[#E5E7EB] dark:border-[#262938] flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-mono text-[10px] font-bold uppercase text-[#4635F5] dark:text-[#818CF8]">
                  02 // WRITE-ONLY SECRET MANAGEMENT
                </div>
                <h3 className="text-base font-extrabold tracking-[-0.02em] text-[#0E1015] dark:text-white mt-0.5">
                  Encrypted Secret Vault (Zero-Read)
                </h3>
                <p className="text-xs text-[#4B5563] dark:text-slate-400 mt-0.5">
                  Keys are written directly into service-role encrypted vault storage. Plaintext
                  values are never returned to the browser or logged in audit metadata.
                </p>
              </div>
              <span className="font-mono text-[10px] font-bold uppercase px-3 py-1 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] text-[#0E1015] dark:text-white">
                ALLOWLISTED KEYS: 4
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-[#F8F9FC] dark:bg-[#0E1015] border-b border-[#E5E7EB] dark:border-[#262938] font-mono text-[10px] text-[#4B5563] dark:text-slate-400 uppercase">
                    <th className="py-3 px-6">Secret Key</th>
                    <th className="py-3 px-4">Target Rail</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Fingerprint &amp; Last Rotated</th>
                    <th className="py-3 px-6 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#262938]">
                  {PSP_SECRET_KEY_ALLOWLIST.map((keyName) => {
                    const meta = PSP_SECRET_METADATA[keyName];
                    const health = snapshot?.secrets[keyName];
                    const configured = Boolean(health?.configured);
                    return (
                      <tr
                        key={keyName}
                        data-testid={`vault-secret-row-${keyName}`}
                        className="hover:bg-[#F8F9FC] dark:hover:bg-[#0E1015]/60 transition-colors"
                      >
                        <td className="py-4 px-6">
                          <div className="font-mono text-xs font-bold text-[#0E1015] dark:text-white">
                            {keyName}
                          </div>
                          <div className="text-[11px] text-[#4B5563] dark:text-slate-400 mt-0.5 max-w-md">
                            {meta.description}
                          </div>
                        </td>
                        <td className="py-4 px-4 whitespace-nowrap">
                          <span className="font-mono text-[10px] font-semibold uppercase px-2.5 py-1 rounded-full bg-[#F8F9FC] dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938] text-[#4B5563] dark:text-slate-300">
                            {meta.targetRail}
                          </span>
                        </td>
                        <td className="py-4 px-4 whitespace-nowrap">
                          <span
                            data-testid={`vault-secret-status-${keyName}`}
                            className={`font-mono text-[10px] font-bold uppercase px-2.5 py-1 rounded-full border inline-flex items-center gap-1.5 ${
                              configured
                                ? 'bg-[#ECFDF5] dark:bg-[#10B981]/15 text-[#059669] dark:text-[#10B981] border-[#A7F3D0] dark:border-[#10B981]/30'
                                : 'bg-[#FFF1F2] dark:bg-[#E11D48]/15 text-[#E11D48] border-[#FECDD3] dark:border-[#E11D48]/30'
                            }`}
                          >
                            <span>{configured ? '● CONFIGURED' : '● MISSING'}</span>
                            {configured && health?.source && (
                              <span className="text-[9px] opacity-80">
                                [{health.source.toUpperCase()}]
                              </span>
                            )}
                          </span>
                        </td>
                        <td className="py-4 px-4 whitespace-nowrap">
                          <div
                            data-testid={`vault-secret-fingerprint-${keyName}`}
                            className="font-mono text-xs font-bold text-[#0E1015] dark:text-white tabular-nums"
                          >
                            {formatMaskedFingerprint(health?.last4)}
                          </div>
                          <div className="font-mono text-[10px] text-[#4B5563] dark:text-slate-400 mt-0.5 tabular-nums">
                            Last rotated: {formatVaultTimestamp(health?.rotatedAt)}
                          </div>
                        </td>
                        <td className="py-4 px-6 text-right whitespace-nowrap">
                          <button
                            type="button"
                            data-testid={`rotate-key-btn-${keyName}`}
                            onClick={() => handleOpenRotateModal(keyName)}
                            className="px-4 py-2 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                            <span>Rotate Key</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* CARD 3: Immutable Security Audit Trail */}
          <div
            data-testid="security-audit-trail-card"
            className="bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] shadow-[0_4px_20px_rgba(14,16,21,0.04)] overflow-hidden"
          >
            <div className="px-6 py-5 border-b border-[#E5E7EB] dark:border-[#262938] flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-mono text-[10px] font-bold uppercase text-[#4635F5] dark:text-[#818CF8]">
                  03 // IMMUTABLE APPEND-ONLY LEDGER
                </div>
                <h3 className="text-base font-extrabold tracking-[-0.02em] text-[#0E1015] dark:text-white mt-0.5">
                  Security Audit Trail
                </h3>
                <p className="text-xs text-[#4B5563] dark:text-slate-400 mt-0.5">
                  Most recent 10 Super Admin vault mutations and payment rail switches. Audit
                  records never contain plaintext secrets and cannot be modified or deleted.
                </p>
              </div>
              <span className="font-mono text-[10px] font-bold uppercase text-[#4B5563] dark:text-slate-400 inline-flex items-center gap-1.5">
                <Terminal className="w-3.5 h-3.5 text-[#0E1015] dark:text-white" />
                <span>LATEST 10 EVENTS</span>
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-[#F8F9FC] dark:bg-[#0E1015] border-b border-[#E5E7EB] dark:border-[#262938] font-mono text-[10px] text-[#4B5563] dark:text-slate-400 uppercase">
                    <th className="py-2.5 px-6">Timestamp</th>
                    <th className="py-2.5 px-4">Admin Actor</th>
                    <th className="py-2.5 px-4">Action</th>
                    <th className="py-2.5 px-4">Target Rail</th>
                    <th className="py-2.5 px-6 text-right">Sanitized Metadata</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#262938] font-mono text-[11px]">
                  {(snapshot?.auditLogs || []).length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-[#4B5563] dark:text-slate-400">
                        No security audit events recorded yet.
                      </td>
                    </tr>
                  ) : (
                    (snapshot?.auditLogs || []).slice(0, 10).map((entry) => {
                      const isSecretRotation = entry.action.startsWith('ROTATE_');
                      return (
                        <tr
                          key={entry.id}
                          data-testid="audit-log-row"
                          className="hover:bg-[#F8F9FC] dark:hover:bg-[#0E1015]/70"
                        >
                          <td className="py-3 px-6 text-[#4B5563] dark:text-slate-400 whitespace-nowrap tabular-nums">
                            {formatVaultTimestamp(entry.createdAt)}
                          </td>
                          <td className="py-3 px-4 text-[#0E1015] dark:text-white font-semibold whitespace-nowrap">
                            {entry.actorLabel}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span
                              className={`px-2.5 py-0.5 rounded-full border text-[10px] font-bold uppercase ${
                                isSecretRotation
                                  ? 'bg-[#ECFDF5] dark:bg-[#10B981]/15 text-[#059669] dark:text-[#10B981] border-[#A7F3D0] dark:border-[#10B981]/30'
                                  : 'bg-[#EEF0FF] dark:bg-[#4635F5]/15 text-[#4635F5] dark:text-[#818CF8] border-[#C7D2FE] dark:border-[#4635F5]/30'
                              }`}
                            >
                              {entry.action}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-[#4B5563] dark:text-slate-300 whitespace-nowrap">
                            {entry.targetRail}
                          </td>
                          <td className="py-3 px-6 text-right text-[#4B5563] dark:text-slate-400 whitespace-nowrap">
                            {entry.metadata?.last4
                              ? `fingerprint: ••••${entry.metadata.last4}`
                              : entry.metadata?.active_provider
                              ? `rail: ${entry.metadata.active_provider}`
                              : 'verified'}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Write-Only Rotate Secret Modal */}
      {rotatingKey && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Rotate ${rotatingKey}`}
          data-testid="rotate-secret-modal"
          className="fixed inset-0 z-50 bg-[#0E1015]/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleRotateSecretSubmit}
            className="w-full max-w-lg bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] shadow-2xl overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[#E5E7EB] dark:border-[#262938] bg-lifi-routing-wash dark:bg-[#0E1015] flex items-center justify-between gap-3">
              <div>
                <span className="font-mono text-[10px] font-bold uppercase text-[#4635F5] dark:text-[#818CF8]">
                  WRITE-ONLY ENCRYPTED ROTATION
                </span>
                <h4 className="text-base font-extrabold tracking-[-0.02em] text-[#0E1015] dark:text-white">
                  Rotate {rotatingKey}
                </h4>
              </div>
              <button
                type="button"
                aria-label="Close rotation modal"
                onClick={handleCloseRotateModal}
                className="w-8 h-8 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] hover:bg-[#F8F9FC] flex items-center justify-center text-[#4B5563] dark:text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <p className="text-xs text-[#4B5563] dark:text-slate-400 leading-relaxed">
                {PSP_SECRET_METADATA[rotatingKey].description} Once submitted, the input is
                immediately cleared and only the final 4 characters are retained for fingerprint
                auditing.
              </p>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="rotate-secret-password-input"
                    className="block font-mono text-[10px] font-bold uppercase text-[#4B5563] dark:text-slate-400"
                  >
                    New Secret Value *
                  </label>
                  {rotatingKey === 'PIN_PEPPER' && (
                    <button
                      type="button"
                      data-testid="generate-32byte-pepper-btn"
                      onClick={() => {
                        setRotationSecretValue(generateCrypto32ByteHexPepper());
                        setRotationError(null);
                      }}
                      className="px-3 py-1 rounded-full border border-[#C7D2FE] dark:border-[#4635F5]/40 bg-[#EEF0FF] dark:bg-[#4635F5]/15 hover:bg-[#E0E4FF] text-[#4635F5] dark:text-[#818CF8] font-mono text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>Generate Cryptographic 32-Byte Pepper</span>
                    </button>
                  )}
                </div>
                <input
                  id="rotate-secret-password-input"
                  data-testid="rotate-secret-password-input"
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  spellCheck={false}
                  placeholder={PSP_SECRET_METADATA[rotatingKey].placeholder}
                  value={rotationSecretValue}
                  onChange={(e) => setRotationSecretValue(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:border-[#4635F5] font-mono text-xs text-[#0E1015] dark:text-white"
                />
                {rotationSecretValue.length > 0 && (
                  <div className="font-mono text-[10px] text-[#10B981]">
                    Length: {rotationSecretValue.trim().length} chars · Fingerprint preview:{' '}
                    {formatMaskedFingerprint(rotationSecretValue.trim())}
                  </div>
                )}
              </div>

              <label className="flex items-start gap-2.5 p-3.5 rounded-xl border border-[#FECDD3] dark:border-[#E11D48]/30 bg-[#FFF1F2] dark:bg-[#E11D48]/10 cursor-pointer">
                <input
                  type="checkbox"
                  data-testid="rotate-secret-confirm-checkbox"
                  checked={rotationConfirmed}
                  onChange={(e) => setRotationConfirmed(e.target.checked)}
                  className="mt-0.5 rounded border-[#E5E7EB] text-[#4635F5] focus:ring-[#4635F5]"
                />
                <span className="text-xs font-semibold text-[#0E1015] dark:text-white leading-snug">
                  I confirm rotating this key will immediately affect live webhook verification
                </span>
              </label>

              {rotationError && (
                <div
                  role="alert"
                  className="p-2.5 rounded-xl border border-[#E11D48]/30 bg-[#E11D48]/10 text-[11px] font-semibold text-[#E11D48]"
                >
                  {rotationError}
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={handleCloseRotateModal}
                className="px-4 py-2 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] hover:bg-[#F8F9FC] text-xs font-semibold text-[#4B5563] dark:text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                data-testid="confirm-rotate-secret-submit-btn"
                disabled={
                  rotatingBusy || !rotationConfirmed || rotationSecretValue.trim().length < 8
                }
                className="px-5 py-2 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] disabled:opacity-40 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>{rotatingBusy ? 'Encrypting & Rotating...' : `Rotate ${rotatingKey}`}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
};
