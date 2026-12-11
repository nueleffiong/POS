import crypto from 'crypto';
import {
  extractSecretLast4,
  validateCryptoAddress,
  type MbiteCheckoutCollectionMode,
  type MbiteEscrowFeeSplitMode,
} from '../utils/mbiteDualCheckoutLogic.ts';

/**
 * Encrypted Server-Side Vault for Merchant Direct Checkout Credentials.
 *
 * Security Invariants:
 * - Secret keys (Paystack Secret Key, Monnify Secret Key, Flutterwave Secret Key, Stripe Secret Key)
 *   are AES-256-GCM encrypted in server memory with a random per-entry IV & authTag.
 * - HTTP GET / POST endpoints NEVER return plaintext secret keys—only masked last-4 metadata.
 */

export type MerchantSecretFieldName =
  | 'paystackSecretKey'
  | 'monnifySecretKey'
  | 'flutterwaveSecretKey'
  | 'stripeSecretKey';

interface EncryptedMerchantSecret {
  ivHex: string;
  tagHex: string;
  ciphertextHex: string;
  last4: string;
  rotatedAt: string;
}

export interface MerchantGatewaySecretMetadata {
  hasSecretKey: boolean;
  secretLast4?: string;
  secretUpdatedAt?: string;
}

export interface MerchantGatewayPublicSnapshot {
  storeSlug: string;
  storeCheckoutMode: MbiteCheckoutCollectionMode;
  escrowFeeSplitMode: MbiteEscrowFeeSplitMode;
  paystack: {
    enabled: boolean;
    publicKey: string;
  } & MerchantGatewaySecretMetadata;
  monnify: {
    enabled: boolean;
    apiKey: string;
    contractCode: string;
  } & MerchantGatewaySecretMetadata;
  flutterwave: {
    enabled: boolean;
    publicKey: string;
  } & MerchantGatewaySecretMetadata;
  stripe: {
    enabled: boolean;
    publishableKey: string;
  } & MerchantGatewaySecretMetadata;
  crypto_direct: {
    enabled: boolean;
    usdtTrc20Address: string;
    usdcBaseAddress: string;
  };
  updatedAt: string;
}

export interface MerchantGatewayUpdateInput {
  storeCheckoutMode?: MbiteCheckoutCollectionMode;
  escrowFeeSplitMode?: MbiteEscrowFeeSplitMode;
  paystack?: {
    enabled?: boolean;
    publicKey?: string;
    secretKey?: string; // write-only, never echoed
  };
  monnify?: {
    enabled?: boolean;
    apiKey?: string;
    contractCode?: string;
    secretKey?: string; // write-only, never echoed
  };
  flutterwave?: {
    enabled?: boolean;
    publicKey?: string;
    secretKey?: string; // write-only, never echoed
  };
  stripe?: {
    enabled?: boolean;
    publishableKey?: string;
    secretKey?: string; // write-only, never echoed
  };
  crypto_direct?: {
    enabled?: boolean;
    usdtTrc20Address?: string;
    usdcBaseAddress?: string;
  };
}

export class MbiteMerchantGatewayVaultService {
  private readonly masterKey: Buffer;
  private readonly encryptedSecretsByStore = new Map<
    string,
    Partial<Record<MerchantSecretFieldName, EncryptedMerchantSecret>>
  >();
  private readonly publicProfilesByStore = new Map<string, MerchantGatewayPublicSnapshot>();

  constructor() {
    this.masterKey = crypto.randomBytes(32);
  }

  private sanitizeStoreSlug(rawSlug: string): string {
    return (rawSlug || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '');
  }

  private encryptSecret(plaintext: string): EncryptedMerchantSecret {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.masterKey, iv);
    const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return {
      ivHex: iv.toString('hex'),
      tagHex: tag.toString('hex'),
      ciphertextHex: encrypted.toString('hex'),
      last4: extractSecretLast4(plaintext),
      rotatedAt: new Date().toISOString(),
    };
  }

  private getOrCreateDefaultProfile(storeSlug: string): MerchantGatewayPublicSnapshot {
    const cleanSlug = this.sanitizeStoreSlug(storeSlug);
    const existing = this.publicProfilesByStore.get(cleanSlug);
    if (existing) return existing;

    const initial: MerchantGatewayPublicSnapshot = {
      storeSlug: cleanSlug,
      storeCheckoutMode: 'buyer_choice',
      escrowFeeSplitMode: 'buyer',
      paystack: {
        enabled: cleanSlug === 'zara-luxe-lagos' || cleanSlug === 'kicks-abuja',
        publicKey:
          cleanSlug === 'zara-luxe-lagos' || cleanSlug === 'kicks-abuja'
            ? `pk_test_${cleanSlug.replace(/-/g, '_')}_paystack`
            : '',
        hasSecretKey: cleanSlug === 'zara-luxe-lagos' || cleanSlug === 'kicks-abuja',
        secretLast4:
          cleanSlug === 'zara-luxe-lagos' || cleanSlug === 'kicks-abuja' ? '8412' : undefined,
      },
      monnify: {
        enabled: cleanSlug === 'zara-luxe-lagos',
        apiKey: cleanSlug === 'zara-luxe-lagos' ? 'MK_TEST_ZARA_DIRECT_01' : '',
        contractCode: cleanSlug === 'zara-luxe-lagos' ? '4934121693' : '',
        hasSecretKey: cleanSlug === 'zara-luxe-lagos',
        secretLast4: cleanSlug === 'zara-luxe-lagos' ? '3319' : undefined,
      },
      flutterwave: {
        enabled: false,
        publicKey: '',
        hasSecretKey: false,
      },
      stripe: {
        enabled: cleanSlug === 'zara-luxe-lagos',
        publishableKey: cleanSlug === 'zara-luxe-lagos' ? 'pk_test_zara_luxe_stripe_intl' : '',
        hasSecretKey: cleanSlug === 'zara-luxe-lagos',
        secretLast4: cleanSlug === 'zara-luxe-lagos' ? '5520' : undefined,
      },
      crypto_direct: {
        enabled: cleanSlug === 'zara-luxe-lagos',
        usdtTrc20Address:
          cleanSlug === 'zara-luxe-lagos' ? 'TX9kLm7pQ4vR2sW8yN5cB1jF6hZ3dK8mR4' : '',
        usdcBaseAddress:
          cleanSlug === 'zara-luxe-lagos' ? '0x71C7656EC7ab88b098defB751B7401B5f6d8976F' : '',
      },
      updatedAt: new Date().toISOString(),
    };

    this.publicProfilesByStore.set(cleanSlug, initial);
    return initial;
  }

  public getPublicSnapshot(storeSlug: string): MerchantGatewayPublicSnapshot {
    const profile = this.getOrCreateDefaultProfile(storeSlug);
    return JSON.parse(JSON.stringify(profile)) as MerchantGatewayPublicSnapshot;
  }

  public upsertMerchantGatewayConfig(
    rawStoreSlug: string,
    input: MerchantGatewayUpdateInput
  ): { ok: true; snapshot: MerchantGatewayPublicSnapshot } | { ok: false; statusCode: number; error: string } {
    const cleanSlug = this.sanitizeStoreSlug(rawStoreSlug);
    if (!cleanSlug) {
      return { ok: false, statusCode: 400, error: 'Valid merchant storeSlug is required.' };
    }

    const current = this.getOrCreateDefaultProfile(cleanSlug);
    const storeSecrets = this.encryptedSecretsByStore.get(cleanSlug) || {};

    if (input.crypto_direct) {
      const trc20Check = validateCryptoAddress(
        'USDT_TRC20',
        input.crypto_direct.usdtTrc20Address || ''
      );
      if (!trc20Check.valid) {
        return { ok: false, statusCode: 400, error: trc20Check.error || 'Invalid TRC-20 address.' };
      }
      const baseCheck = validateCryptoAddress(
        'USDC_BASE',
        input.crypto_direct.usdcBaseAddress || ''
      );
      if (!baseCheck.valid) {
        return { ok: false, statusCode: 400, error: baseCheck.error || 'Invalid Base USDC address.' };
      }
    }

    const rotateField = (
      field: MerchantSecretFieldName,
      rawVal?: string
    ): MerchantGatewaySecretMetadata | null => {
      const trimmed = (rawVal || '').trim();
      if (!trimmed) return null;
      if (trimmed.length < 8) {
        throw new Error(`Secret value for ${field} must be at least 8 characters.`);
      }
      const enc = this.encryptSecret(trimmed);
      storeSecrets[field] = enc;
      this.encryptedSecretsByStore.set(cleanSlug, storeSecrets);
      return {
        hasSecretKey: true,
        secretLast4: enc.last4,
        secretUpdatedAt: enc.rotatedAt,
      };
    };

    try {
      const paystackMeta = rotateField('paystackSecretKey', input.paystack?.secretKey);
      const monnifyMeta = rotateField('monnifySecretKey', input.monnify?.secretKey);
      const flwMeta = rotateField('flutterwaveSecretKey', input.flutterwave?.secretKey);
      const stripeMeta = rotateField('stripeSecretKey', input.stripe?.secretKey);

      const allowedModes = new Set<MbiteCheckoutCollectionMode>([
        'direct_only',
        'escrow_only',
        'buyer_choice',
      ]);
      const allowedSplits = new Set<MbiteEscrowFeeSplitMode>([
        'buyer',
        'seller',
        'split_50_50',
      ]);

      const next: MerchantGatewayPublicSnapshot = {
        storeSlug: cleanSlug,
        storeCheckoutMode:
          input.storeCheckoutMode && allowedModes.has(input.storeCheckoutMode)
            ? input.storeCheckoutMode
            : current.storeCheckoutMode,
        escrowFeeSplitMode:
          input.escrowFeeSplitMode && allowedSplits.has(input.escrowFeeSplitMode)
            ? input.escrowFeeSplitMode
            : current.escrowFeeSplitMode,
        paystack: {
          enabled:
            input.paystack?.enabled !== undefined
              ? Boolean(input.paystack.enabled)
              : current.paystack.enabled,
          publicKey:
            input.paystack?.publicKey !== undefined
              ? String(input.paystack.publicKey).trim()
              : current.paystack.publicKey,
          hasSecretKey: paystackMeta ? true : current.paystack.hasSecretKey,
          secretLast4: paystackMeta?.secretLast4 || current.paystack.secretLast4,
          secretUpdatedAt: paystackMeta?.secretUpdatedAt || current.paystack.secretUpdatedAt,
        },
        monnify: {
          enabled:
            input.monnify?.enabled !== undefined
              ? Boolean(input.monnify.enabled)
              : current.monnify.enabled,
          apiKey:
            input.monnify?.apiKey !== undefined
              ? String(input.monnify.apiKey).trim()
              : current.monnify.apiKey,
          contractCode:
            input.monnify?.contractCode !== undefined
              ? String(input.monnify.contractCode).trim()
              : current.monnify.contractCode,
          hasSecretKey: monnifyMeta ? true : current.monnify.hasSecretKey,
          secretLast4: monnifyMeta?.secretLast4 || current.monnify.secretLast4,
          secretUpdatedAt: monnifyMeta?.secretUpdatedAt || current.monnify.secretUpdatedAt,
        },
        flutterwave: {
          enabled:
            input.flutterwave?.enabled !== undefined
              ? Boolean(input.flutterwave.enabled)
              : current.flutterwave.enabled,
          publicKey:
            input.flutterwave?.publicKey !== undefined
              ? String(input.flutterwave.publicKey).trim()
              : current.flutterwave.publicKey,
          hasSecretKey: flwMeta ? true : current.flutterwave.hasSecretKey,
          secretLast4: flwMeta?.secretLast4 || current.flutterwave.secretLast4,
          secretUpdatedAt: flwMeta?.secretUpdatedAt || current.flutterwave.secretUpdatedAt,
        },
        stripe: {
          enabled:
            input.stripe?.enabled !== undefined
              ? Boolean(input.stripe.enabled)
              : current.stripe.enabled,
          publishableKey:
            input.stripe?.publishableKey !== undefined
              ? String(input.stripe.publishableKey).trim()
              : current.stripe.publishableKey,
          hasSecretKey: stripeMeta ? true : current.stripe.hasSecretKey,
          secretLast4: stripeMeta?.secretLast4 || current.stripe.secretLast4,
          secretUpdatedAt: stripeMeta?.secretUpdatedAt || current.stripe.secretUpdatedAt,
        },
        crypto_direct: {
          enabled:
            input.crypto_direct?.enabled !== undefined
              ? Boolean(input.crypto_direct.enabled)
              : current.crypto_direct.enabled,
          usdtTrc20Address:
            input.crypto_direct?.usdtTrc20Address !== undefined
              ? String(input.crypto_direct.usdtTrc20Address).trim()
              : current.crypto_direct.usdtTrc20Address,
          usdcBaseAddress:
            input.crypto_direct?.usdcBaseAddress !== undefined
              ? String(input.crypto_direct.usdcBaseAddress).trim()
              : current.crypto_direct.usdcBaseAddress,
        },
        updatedAt: new Date().toISOString(),
      };

      this.publicProfilesByStore.set(cleanSlug, next);
      return { ok: true, snapshot: this.getPublicSnapshot(cleanSlug) };
    } catch (err) {
      return {
        ok: false,
        statusCode: 400,
        error: err instanceof Error ? err.message : 'Invalid merchant gateway configuration.',
      };
    }
  }
}
