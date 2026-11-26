import crypto from 'crypto';
import {
  ALLOWED_MONNIFY_BASE_URLS,
  MONNIFY_LIVE_BASE_URL,
  MONNIFY_SANDBOX_BASE_URL,
  PSP_SECRET_KEY_ALLOWLIST,
  PSP_SECRET_METADATA,
  buildLiveWebhookEndpointUrl,
  isAllowedMonnifyBaseUrl,
  isAllowedPspProvider,
  isAllowedSecretKeyName,
  validateProviderConfigInput,
  validateSecretRotationInput,
  type AdminPspVaultHealthResponse,
  type AdminSecurityAuditLogEntry,
  type MonnifyBaseUrl,
  type PlatformPspConfigSnapshot,
  type PspActiveProvider,
  type PspSecretHealthRecord,
  type PspSecretKeyName,
} from '../utils/mbitePspVaultLogic.ts';
import { verifyWebhookHmacSha512 } from './mbiteEscrowWebhookEngine.ts';

/**
 * Server-Side Zero-Read Encrypted PSP Secret Vault & Super Admin Auth Service.
 *
 * Security Invariants:
 * 1. Secrets stored in memory are encrypted with AES-256-GCM (per-entry random IV + auth tag).
 * 2. Plaintext secrets are NEVER returned by any getter exposed to HTTP API responses or audit logs.
 * 3. Reads follow strict Vault -> process.env fallback order strictly inside server-side webhook/PIN helpers.
 * 4. Super Admin mutations require a verified server-issued Bearer token backed by process.env.SUPER_ADMIN_PASSCODE
 *    or a first-run scrypt-hashed passphrase claim (locked once claimed).
 */

interface EncryptedVaultEntry {
  ivHex: string;
  tagHex: string;
  ciphertextHex: string;
  last4: string;
  rotatedAt: string;
}

interface AdminSessionRecord {
  tokenHash: string;
  actorId: string;
  actorEmail: string;
  role: 'super_admin' | 'merchant';
  expiresAtMs: number;
}

interface ClaimedPasscodeRecord {
  saltHex: string;
  derivedKeyHex: string;
  claimedByEmail: string;
  claimedAt: string;
}

const AUDIT_ACTION_FOR_KEY: Record<PspSecretKeyName, AdminSecurityAuditLogEntry['action']> = {
  PAYSTACK_SECRET_KEY: 'ROTATE_PAYSTACK_SECRET',
  MONNIFY_SECRET_KEY: 'ROTATE_MONNIFY_SECRET',
  MONNIFY_API_KEY: 'ROTATE_MONNIFY_API_KEY',
  PIN_PEPPER: 'ROTATE_PIN_PEPPER',
};

const SESSION_TTL_MS = 4 * 60 * 60 * 1000; // 4 hours

export class MbitePspSecretVaultService {
  private readonly masterKey: Buffer;
  private readonly encryptedSecrets = new Map<PspSecretKeyName, EncryptedVaultEntry>();
  private readonly sessionsByTokenHash = new Map<string, AdminSessionRecord>();
  private claimedPasscode: ClaimedPasscodeRecord | null = null;
  private config: PlatformPspConfigSnapshot;
  private auditLogs: AdminSecurityAuditLogEntry[] = [];
  private readonly envLookup: (key: string) => string | undefined;

  constructor(options?: { envLookup?: (key: string) => string | undefined }) {
    this.masterKey = crypto.randomBytes(32);
    this.envLookup = options?.envLookup || ((key) => process.env[key]);

    this.config = {
      activeProvider: 'sandbox',
      paystackPublicKey: 'pk_test_mbite_escrow_vault_demo',
      monnifyContractCode: '4934121693',
      monnifyBaseUrl: MONNIFY_SANDBOX_BASE_URL,
      updatedAt: '2026-11-22T18:30:00.000Z',
      updatedByLabel: 'superadmin@mbite.store',
    };

    // Seed clean initial audit history (non-secret operational entries only)
    this.auditLogs = [
      {
        id: 'sec-aud-002',
        actorId: 'usr-super-admin-01',
        actorLabel: 'superadmin@mbite.store',
        action: 'SWITCH_ACTIVE_PSP',
        targetRail: 'Sandbox Simulator',
        metadata: {
          active_provider: 'sandbox',
          monnify_environment: 'Sandbox',
        },
        createdAt: '2026-11-22T18:30:00.000Z',
      },
      {
        id: 'sec-aud-001',
        actorId: 'usr-super-admin-01',
        actorLabel: 'superadmin@mbite.store',
        action: 'UPDATE_PSP_CONFIG',
        targetRail: 'Platform Vault',
        metadata: {
          active_provider: 'sandbox',
          vault_isolation: true,
        },
        createdAt: '2026-11-21T11:15:00.000Z',
      },
    ];
  }

  // --------------------------------------------------------------------------
  // AES-256-GCM Zero-Read Internal Vault Primitives (Server-Side Only)
  // --------------------------------------------------------------------------

  private encryptSecret(plaintext: string): Omit<EncryptedVaultEntry, 'last4' | 'rotatedAt'> {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.masterKey, iv);
    const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return {
      ivHex: iv.toString('hex'),
      tagHex: tag.toString('hex'),
      ciphertextHex: encrypted.toString('hex'),
    };
  }

  private decryptSecret(entry: EncryptedVaultEntry): string {
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      this.masterKey,
      Buffer.from(entry.ivHex, 'hex')
    );
    decipher.setAuthTag(Buffer.from(entry.tagHex, 'hex'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(entry.ciphertextHex, 'hex')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  }

  /**
   * Internal server-only secret lookup (Encrypted Vault -> process.env fallback).
   * NEVER expose the return value of this function to any API response or log line.
   */
  public resolveServerSecret(keyName: PspSecretKeyName): {
    value: string | null;
    source: 'vault' | 'env' | 'none';
  } {
    if (!isAllowedSecretKeyName(keyName)) {
      return { value: null, source: 'none' };
    }
    const vaultEntry = this.encryptedSecrets.get(keyName);
    if (vaultEntry) {
      return { value: this.decryptSecret(vaultEntry), source: 'vault' };
    }
    const envVal = this.envLookup(keyName);
    if (envVal && envVal.trim().length > 0) {
      return { value: envVal.trim(), source: 'env' };
    }
    return { value: null, source: 'none' };
  }

  // --------------------------------------------------------------------------
  // Server-Side Super Admin Authentication (Passcode / First-Run scrypt Claim)
  // --------------------------------------------------------------------------

  private hashToken(rawToken: string): string {
    return crypto.createHash('sha256').update(rawToken, 'utf8').digest('hex');
  }

  private constantTimeStringEquals(a: string, b: string): boolean {
    const bufA = Buffer.from(a, 'utf8');
    const bufB = Buffer.from(b, 'utf8');
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  }

  public getAuthStatus(): {
    envPasscodeConfigured: boolean;
    requiresFirstRunClaim: boolean;
    claimedByEmail: string | null;
  } {
    const envPasscode = this.envLookup('SUPER_ADMIN_PASSCODE');
    const envConfigured = Boolean(envPasscode && envPasscode.trim().length > 0);
    return {
      envPasscodeConfigured: envConfigured,
      requiresFirstRunClaim: !envConfigured && !this.claimedPasscode,
      claimedByEmail: this.claimedPasscode?.claimedByEmail || null,
    };
  }

  public unlockOrClaimSuperAdminSession(params: {
    passcode: string;
    actorEmail?: string;
    role?: 'super_admin' | 'merchant';
  }): {
    ok: boolean;
    statusCode: number;
    error?: string;
    token?: string;
    expiresAt?: string;
    actorEmail?: string;
    claimed?: boolean;
  } {
    const cleanPasscode = String(params.passcode || '').trim();
    const actorEmail =
      String(params.actorEmail || 'superadmin@mbite.store')
        .trim()
        .slice(0, 120) || 'superadmin@mbite.store';

    if (params.role && params.role !== 'super_admin') {
      return {
        ok: false,
        statusCode: 403,
        error: 'Forbidden: Only Super Admin accounts can unlock the Encrypted Secret Vault.',
      };
    }

    if (cleanPasscode.length < 6) {
      return {
        ok: false,
        statusCode: 400,
        error: 'Vault passphrase must be at least 6 characters.',
      };
    }

    const envPasscode = this.envLookup('SUPER_ADMIN_PASSCODE')?.trim();
    let newlyClaimed = false;

    if (envPasscode && envPasscode.length > 0) {
      // Configured environment passcode always overrides any claimed hash
      if (!this.constantTimeStringEquals(cleanPasscode, envPasscode)) {
        return {
          ok: false,
          statusCode: 401,
          error: 'Invalid Super Admin Vault passphrase.',
        };
      }
    } else if (!this.claimedPasscode) {
      // One-time first-run claim: hash with scrypt + 16-byte random salt and lock claim route
      const salt = crypto.randomBytes(16);
      const derived = crypto.scryptSync(cleanPasscode, salt, 64);
      this.claimedPasscode = {
        saltHex: salt.toString('hex'),
        derivedKeyHex: derived.toString('hex'),
        claimedByEmail: actorEmail,
        claimedAt: new Date().toISOString(),
      };
      newlyClaimed = true;
    } else {
      const salt = Buffer.from(this.claimedPasscode.saltHex, 'hex');
      const expected = Buffer.from(this.claimedPasscode.derivedKeyHex, 'hex');
      const candidate = crypto.scryptSync(cleanPasscode, salt, 64);
      if (
        candidate.length !== expected.length ||
        !crypto.timingSafeEqual(candidate, expected)
      ) {
        return {
          ok: false,
          statusCode: 401,
          error: 'Invalid Super Admin Vault passphrase.',
        };
      }
    }

    const rawToken = `mb_va_${crypto.randomBytes(32).toString('hex')}`;
    const expiresAtMs = Date.now() + SESSION_TTL_MS;
    this.sessionsByTokenHash.set(this.hashToken(rawToken), {
      tokenHash: this.hashToken(rawToken),
      actorId: `usr-sa-${crypto.createHash('sha256').update(actorEmail).digest('hex').slice(0, 10)}`,
      actorEmail,
      role: 'super_admin',
      expiresAtMs,
    });

    return {
      ok: true,
      statusCode: 200,
      token: rawToken,
      expiresAt: new Date(expiresAtMs).toISOString(),
      actorEmail,
      claimed: newlyClaimed,
    };
  }

  /**
   * Issues a non-super-admin bearer token strictly for RBAC negative testing (403 checks).
   */
  public issueNonAdminSessionForTest(actorEmail: string): string {
    const rawToken = `mb_mr_${crypto.randomBytes(24).toString('hex')}`;
    this.sessionsByTokenHash.set(this.hashToken(rawToken), {
      tokenHash: this.hashToken(rawToken),
      actorId: 'usr-merchant-01',
      actorEmail,
      role: 'merchant',
      expiresAtMs: Date.now() + SESSION_TTL_MS,
    });
    return rawToken;
  }

  public verifySuperAdminBearerHeader(authHeader: string | undefined): {
    ok: boolean;
    statusCode: number;
    error?: string;
    session?: AdminSessionRecord;
  } {
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return {
        ok: false,
        statusCode: 401,
        error: 'Unauthorized: Missing Super Admin Bearer token.',
      };
    }
    const rawToken = authHeader.slice('Bearer '.length).trim();
    if (!rawToken) {
      return {
        ok: false,
        statusCode: 401,
        error: 'Unauthorized: Empty Bearer token.',
      };
    }
    const record = this.sessionsByTokenHash.get(this.hashToken(rawToken));
    if (!record || record.expiresAtMs < Date.now()) {
      if (record) this.sessionsByTokenHash.delete(record.tokenHash);
      return {
        ok: false,
        statusCode: 401,
        error: 'Unauthorized: Vault session expired or invalid.',
      };
    }
    if (record.role !== 'super_admin') {
      return {
        ok: false,
        statusCode: 403,
        error: 'Forbidden: Super Admin privileges are required to access the Secret Vault.',
      };
    }
    return { ok: true, statusCode: 200, session: record };
  }

  // --------------------------------------------------------------------------
  // Sanitized Health Read, Write-Only Rotation & Active Provider Switching
  // --------------------------------------------------------------------------

  public getHealthSnapshot(): AdminPspVaultHealthResponse {
    const secrets = {} as Record<PspSecretKeyName, PspSecretHealthRecord>;

    for (const keyName of PSP_SECRET_KEY_ALLOWLIST) {
      const meta = PSP_SECRET_METADATA[keyName];
      const vaultEntry = this.encryptedSecrets.get(keyName);
      const envVal = this.envLookup(keyName)?.trim();

      if (vaultEntry) {
        secrets[keyName] = {
          keyName,
          label: meta.label,
          targetRail: meta.targetRail,
          description: meta.description,
          configured: true,
          source: 'vault',
          last4: vaultEntry.last4,
          rotatedAt: vaultEntry.rotatedAt,
        };
      } else if (envVal && envVal.length > 0) {
        secrets[keyName] = {
          keyName,
          label: meta.label,
          targetRail: meta.targetRail,
          description: meta.description,
          configured: true,
          source: 'env',
          last4: envVal.slice(-4),
          rotatedAt: null,
        };
      } else {
        secrets[keyName] = {
          keyName,
          label: meta.label,
          targetRail: meta.targetRail,
          description: meta.description,
          configured: false,
          source: 'none',
          last4: null,
          rotatedAt: null,
        };
      }
    }

    const projectRef = this.envLookup('SUPABASE_PROJECT_REF');

    return {
      ok: true,
      config: { ...this.config },
      secrets,
      auditLogs: this.auditLogs.slice(0, 10).map((entry) => ({
        ...entry,
        metadata: { ...entry.metadata },
      })),
      webhookUrl: buildLiveWebhookEndpointUrl(projectRef),
    };
  }

  public rotateSecret(params: {
    keyName: string;
    secretValue: string;
    actorId: string;
    actorLabel: string;
  }): { ok: boolean; statusCode: number; error?: string; snapshot?: AdminPspVaultHealthResponse } {
    const validation = validateSecretRotationInput({
      keyName: params.keyName,
      secretValue: params.secretValue,
    });
    if (!validation.valid || !isAllowedSecretKeyName(params.keyName)) {
      return {
        ok: false,
        statusCode: 400,
        error: validation.error || 'Invalid secret rotation payload.',
      };
    }

    const trimmedSecret = params.secretValue.trim();
    const last4 = trimmedSecret.slice(-4);
    const nowIso = new Date().toISOString();
    const encrypted = this.encryptSecret(trimmedSecret);

    this.encryptedSecrets.set(params.keyName, {
      ...encrypted,
      last4,
      rotatedAt: nowIso,
    });

    this.config = {
      ...this.config,
      updatedAt: nowIso,
      updatedByLabel: params.actorLabel,
    };

    const meta = PSP_SECRET_METADATA[params.keyName];
    // Immutable append-only audit entry — strictly excludes plaintext secret
    this.auditLogs.unshift({
      id: `sec-aud-${Date.now()}-${crypto.randomInt(100, 999)}`,
      actorId: params.actorId,
      actorLabel: params.actorLabel,
      action: AUDIT_ACTION_FOR_KEY[params.keyName],
      targetRail: meta.targetRail,
      metadata: {
        key_name: params.keyName,
        last4,
        storage: 'encrypted_vault',
      },
      createdAt: nowIso,
    });

    return {
      ok: true,
      statusCode: 200,
      snapshot: this.getHealthSnapshot(),
    };
  }

  public updateProviderConfig(params: {
    activeProvider: string;
    paystackPublicKey?: string;
    monnifyContractCode?: string;
    monnifyBaseUrl?: string;
    actorId: string;
    actorLabel: string;
  }): { ok: boolean; statusCode: number; error?: string; snapshot?: AdminPspVaultHealthResponse } {
    const validation = validateProviderConfigInput(params);
    if (!validation.valid || !isAllowedPspProvider(params.activeProvider)) {
      return {
        ok: false,
        statusCode: 400,
        error: validation.error || 'Invalid provider configuration.',
      };
    }

    const baseUrlRaw = (params.monnifyBaseUrl || this.config.monnifyBaseUrl).trim();
    if (!isAllowedMonnifyBaseUrl(baseUrlRaw)) {
      return {
        ok: false,
        statusCode: 400,
        error: `Monnify base URL must be one of: ${ALLOWED_MONNIFY_BASE_URLS.join(', ')}`,
      };
    }

    const previousProvider = this.config.activeProvider;
    const nowIso = new Date().toISOString();

    this.config = {
      activeProvider: params.activeProvider,
      paystackPublicKey:
        params.paystackPublicKey !== undefined
          ? params.paystackPublicKey.trim().slice(0, 128)
          : this.config.paystackPublicKey,
      monnifyContractCode:
        params.monnifyContractCode !== undefined
          ? params.monnifyContractCode.trim().slice(0, 64)
          : this.config.monnifyContractCode,
      monnifyBaseUrl: baseUrlRaw as MonnifyBaseUrl,
      updatedAt: nowIso,
      updatedByLabel: params.actorLabel,
    };

    const action: AdminSecurityAuditLogEntry['action'] =
      previousProvider !== params.activeProvider ? 'SWITCH_ACTIVE_PSP' : 'UPDATE_PSP_CONFIG';
    const targetRail =
      params.activeProvider === 'paystack'
        ? 'Paystack DVA'
        : params.activeProvider === 'monnify'
        ? 'Monnify Reserved'
        : 'Sandbox Simulator';

    this.auditLogs.unshift({
      id: `sec-aud-${Date.now()}-${crypto.randomInt(100, 999)}`,
      actorId: params.actorId,
      actorLabel: params.actorLabel,
      action,
      targetRail,
      metadata: {
        active_provider: params.activeProvider,
        previous_provider: previousProvider,
        monnify_environment: baseUrlRaw === MONNIFY_LIVE_BASE_URL ? 'Live' : 'Sandbox',
      },
      createdAt: nowIso,
    });

    return {
      ok: true,
      statusCode: 200,
      snapshot: this.getHealthSnapshot(),
    };
  }

  public getPublicActiveProviderSummary(): {
    activeProvider: PspActiveProvider;
    paystackPublicKey: string;
    monnifyContractCode: string;
    monnifyEnvironment: 'Live' | 'Sandbox';
  } {
    return {
      activeProvider: this.config.activeProvider,
      paystackPublicKey: this.config.paystackPublicKey,
      monnifyContractCode: this.config.monnifyContractCode,
      monnifyEnvironment:
        this.config.monnifyBaseUrl === MONNIFY_LIVE_BASE_URL ? 'Live' : 'Sandbox',
    };
  }

  // --------------------------------------------------------------------------
  // Dual-Provider Webhook Signature Verifier (Paystack + Monnify + Sandbox)
  // --------------------------------------------------------------------------

  public verifyIncomingWebhookSignature(params: {
    rawBody: Buffer | string;
    headers: Record<string, string | string[] | undefined>;
    sandboxSecretFallback: string;
  }): {
    ok: boolean;
    statusCode: number;
    provider: 'paystack' | 'monnify' | 'sandbox' | null;
    error?: string;
  } {
    const getHeader = (name: string): string | undefined => {
      const val = params.headers[name] ?? params.headers[name.toLowerCase()];
      return Array.isArray(val) ? val[0] : val;
    };

    const paystackSig = getHeader('x-paystack-signature');
    const monnifySig = getHeader('monnify-signature');
    const sandboxSig =
      getHeader('x-mbite-signature') ||
      getHeader('x-psp-signature') ||
      getHeader('x-moniepoint-signature');

    if (paystackSig) {
      const secret = this.resolveServerSecret('PAYSTACK_SECRET_KEY').value;
      if (!secret) {
        return {
          ok: false,
          statusCode: 401,
          provider: 'paystack',
          error: 'Unauthorized: PAYSTACK_SECRET_KEY is not configured in Vault.',
        };
      }
      const valid = verifyWebhookHmacSha512({
        rawBody: params.rawBody,
        signatureHeader: paystackSig,
        secret,
      });
      return valid
        ? { ok: true, statusCode: 200, provider: 'paystack' }
        : {
            ok: false,
            statusCode: 401,
            provider: 'paystack',
            error: 'Unauthorized: Invalid Paystack HMAC-SHA512 signature.',
          };
    }

    if (monnifySig) {
      const secret = this.resolveServerSecret('MONNIFY_SECRET_KEY').value;
      if (!secret) {
        return {
          ok: false,
          statusCode: 401,
          provider: 'monnify',
          error: 'Unauthorized: MONNIFY_SECRET_KEY is not configured in Vault.',
        };
      }
      const valid = verifyWebhookHmacSha512({
        rawBody: params.rawBody,
        signatureHeader: monnifySig,
        secret,
      });
      return valid
        ? { ok: true, statusCode: 200, provider: 'monnify' }
        : {
            ok: false,
            statusCode: 401,
            provider: 'monnify',
            error: 'Unauthorized: Invalid Monnify HMAC-SHA512 signature.',
          };
    }

    if (sandboxSig) {
      const valid = verifyWebhookHmacSha512({
        rawBody: params.rawBody,
        signatureHeader: sandboxSig,
        secret: params.sandboxSecretFallback,
      });
      return valid
        ? { ok: true, statusCode: 200, provider: 'sandbox' }
        : {
            ok: false,
            statusCode: 401,
            provider: 'sandbox',
            error: 'Unauthorized: Invalid Sandbox HMAC-SHA512 signature.',
          };
    }

    return {
      ok: false,
      statusCode: 401,
      provider: null,
      error: 'Unauthorized: Missing x-paystack-signature, monnify-signature, or sandbox signature header.',
    };
  }
}

export const mbitePspVault = new MbitePspSecretVaultService();
