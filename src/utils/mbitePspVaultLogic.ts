/**
 * Shared isomorphic types & pure helpers for Mbite Super Admin PSP Webhook Rails
 * & Zero-Read Encrypted Secret Vault (/app/admin/vault).
 *
 * Security invariant: This module NEVER stores, accepts defaults for, or logs any
 * secret key material.
 */

export type PspActiveProvider = 'sandbox' | 'paystack' | 'monnify';

export const PSP_ACTIVE_PROVIDERS: readonly PspActiveProvider[] = [
  'sandbox',
  'paystack',
  'monnify',
] as const;

export type PspSecretKeyName =
  | 'PAYSTACK_SECRET_KEY'
  | 'MONNIFY_SECRET_KEY'
  | 'MONNIFY_API_KEY'
  | 'PIN_PEPPER';

export const PSP_SECRET_KEY_ALLOWLIST: readonly PspSecretKeyName[] = [
  'PAYSTACK_SECRET_KEY',
  'MONNIFY_SECRET_KEY',
  'MONNIFY_API_KEY',
  'PIN_PEPPER',
] as const;

export const MONNIFY_SANDBOX_BASE_URL = 'https://sandbox.monnify.com';
export const MONNIFY_LIVE_BASE_URL = 'https://api.monnify.com';

export const ALLOWED_MONNIFY_BASE_URLS = [
  MONNIFY_SANDBOX_BASE_URL,
  MONNIFY_LIVE_BASE_URL,
] as const;

export type MonnifyBaseUrl = (typeof ALLOWED_MONNIFY_BASE_URLS)[number];

export interface PspSecretHealthRecord {
  keyName: PspSecretKeyName;
  label: string;
  targetRail: string;
  description: string;
  configured: boolean;
  source: 'vault' | 'env' | 'none';
  last4: string | null;
  rotatedAt: string | null;
}

export interface PlatformPspConfigSnapshot {
  activeProvider: PspActiveProvider;
  paystackPublicKey: string;
  monnifyContractCode: string;
  monnifyBaseUrl: MonnifyBaseUrl;
  updatedAt: string;
  updatedByLabel?: string;
}

export interface AdminSecurityAuditLogEntry {
  id: string;
  actorId: string;
  actorLabel: string;
  action:
    | 'ROTATE_PAYSTACK_SECRET'
    | 'ROTATE_MONNIFY_SECRET'
    | 'ROTATE_MONNIFY_API_KEY'
    | 'ROTATE_PIN_PEPPER'
    | 'SWITCH_ACTIVE_PSP'
    | 'UPDATE_PSP_CONFIG';
  targetRail: string;
  metadata: Record<string, string | boolean | null>;
  createdAt: string;
}

export interface AdminPspVaultHealthResponse {
  ok: boolean;
  config: PlatformPspConfigSnapshot;
  secrets: Record<PspSecretKeyName, PspSecretHealthRecord>;
  auditLogs: AdminSecurityAuditLogEntry[];
  webhookUrl: string;
}

export const PSP_SECRET_METADATA: Record<
  PspSecretKeyName,
  { label: string; targetRail: string; description: string; placeholder: string }
> = {
  PAYSTACK_SECRET_KEY: {
    label: 'Paystack Secret Key',
    targetRail: 'Paystack DVA',
    description: 'Signs Paystack API calls & verifies x-paystack-signature HMAC-SHA512 webhooks.',
    placeholder: 'sk_live_••••••••••••••••••••••••',
  },
  MONNIFY_SECRET_KEY: {
    label: 'Monnify Secret Key',
    targetRail: 'Monnify Reserved',
    description: 'Verifies monnify-signature HMAC-SHA512 webhook payloads & authenticates token exchange.',
    placeholder: 'MK_PROD_SECRET_••••••••••••••••',
  },
  MONNIFY_API_KEY: {
    label: 'Monnify API Key',
    targetRail: 'Monnify Reserved',
    description: 'Provisions single-use Monnify Reserved Virtual Accounts at buyer checkout.',
    placeholder: 'MK_PROD_•••••••••••••••••••••••',
  },
  PIN_PEPPER: {
    label: 'Delivery PIN Pepper (32-Byte)',
    targetRail: 'Delivery PIN Vault',
    description: 'Server-side cryptographic pepper mixed into salted SHA-256 4-digit delivery PIN hashes.',
    placeholder: '64-character hex cryptographic pepper',
  },
};

export function isAllowedSecretKeyName(value: string): value is PspSecretKeyName {
  return (PSP_SECRET_KEY_ALLOWLIST as readonly string[]).includes(value);
}

export function isAllowedPspProvider(value: string): value is PspActiveProvider {
  return (PSP_ACTIVE_PROVIDERS as readonly string[]).includes(value);
}

export function isAllowedMonnifyBaseUrl(value: string): value is MonnifyBaseUrl {
  return (ALLOWED_MONNIFY_BASE_URLS as readonly string[]).includes(value);
}

export function formatMaskedFingerprint(last4: string | null | undefined): string {
  if (!last4 || !last4.trim()) return 'NOT CONFIGURED';
  const clean = last4.trim().slice(-4);
  return `••••••••${clean}`;
}

export function formatVaultTimestamp(iso: string | null | undefined): string {
  if (!iso) return 'Never rotated';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso.slice(0, 16).replace('T', ' ');
  return parsed.toISOString().replace('T', ' ').slice(0, 16);
}

export function validateProviderConfigInput(input: {
  activeProvider: string;
  paystackPublicKey?: string;
  monnifyContractCode?: string;
  monnifyBaseUrl?: string;
}): { valid: boolean; error?: string } {
  if (!isAllowedPspProvider(input.activeProvider)) {
    return {
      valid: false,
      error: 'Active payment rail must be sandbox, paystack, or monnify.',
    };
  }
  const baseUrl = (input.monnifyBaseUrl || MONNIFY_SANDBOX_BASE_URL).trim();
  if (!isAllowedMonnifyBaseUrl(baseUrl)) {
    return {
      valid: false,
      error: 'Monnify environment URL must be an official Monnify Sandbox or Live endpoint.',
    };
  }
  if (input.paystackPublicKey && input.paystackPublicKey.trim().length > 128) {
    return { valid: false, error: 'Paystack Public Key exceeds maximum allowed length.' };
  }
  if (input.monnifyContractCode && input.monnifyContractCode.trim().length > 64) {
    return { valid: false, error: 'Monnify Contract Code exceeds maximum allowed length.' };
  }
  return { valid: true };
}

export function validateSecretRotationInput(input: {
  keyName: string;
  secretValue: string;
}): { valid: boolean; error?: string } {
  if (!isAllowedSecretKeyName(input.keyName)) {
    return {
      valid: false,
      error: 'Key name is not in the permitted encrypted vault allowlist.',
    };
  }
  const trimmed = (input.secretValue || '').trim();
  if (trimmed.length < 8) {
    return {
      valid: false,
      error: 'Secret value must be at least 8 characters long.',
    };
  }
  if (trimmed.length > 512) {
    return {
      valid: false,
      error: 'Secret value exceeds maximum permitted length (512 characters).',
    };
  }
  return { valid: true };
}

export function buildLiveWebhookEndpointUrl(projectRef?: string): string {
  const cleanRef = (projectRef || '').trim().replace(/[^a-zA-Z0-9_-]/g, '');
  const ref = cleanRef || 'mbite-prod-vault';
  return `https://${ref}.supabase.co/functions/v1/virtual-account-webhook`;
}

export function getProviderDisplayLabel(provider: PspActiveProvider): string {
  if (provider === 'paystack') return 'Paystack Dedicated Virtual Accounts';
  if (provider === 'monnify') return 'Monnify Reserved Accounts';
  return 'Sandbox Simulator';
}
