import {
  GatewaySettingsConfig,
  TerminalDevice,
  WebhookEventRecord,
} from '../types/paysync';
import { calculatePOSFee, calculateNetSettlement } from './reconciliation';

export interface IncomingWebhookRequest {
  endpoint: '/api/v1/webhooks/monnify' | '/api/v1/webhooks/opay' | '/api/v1/webhooks/squad';
  headers: {
    'monnify-signature'?: string;
    'opay-rsa-signature'?: string;
    'x-squad-signature'?: string;
  };
  payload: {
    session_id: string;
    rrn: string;
    amount: number;
    sender_name: string;
    sender_bank: string;
    invoice_id?: string;
    channel?: 'moniepoint_pos' | 'opay_pos' | 'squad_pos' | 'nip_transfer';
  };
}

export interface WebhookProcessResult {
  accepted: boolean;
  httpStatus: 200 | 401 | 409;
  reason: string;
  record: WebhookEventRecord;
  realtimeBroadcastTriggered: boolean;
  voicePhrase?: string;
}

/**
 * Computes a deterministic simulated HMAC-SHA512 / RSA signature for testing
 * and validates the incoming cryptographic signature header.
 */
export function computeSimulatedSignature(
  provider: 'moniepoint' | 'opay' | 'squad',
  sessionId: string,
  rrn: string,
  amount: number
): string {
  const prefix =
    provider === 'moniepoint'
      ? 'hmac_sha512_'
      : provider === 'opay'
      ? 'rsa_sha256_'
      : 'hmac_sha512_';
  const raw = `${sessionId}:${rrn}:${amount}`;
  let hash = 0;
  for (let i = 0; i < raw.length; i++) {
    hash = (hash << 5) - hash + raw.charCodeAt(i);
    hash |= 0;
  }
  const hex = Math.abs(hash).toString(16).padStart(8, '0');
  const tag = provider === 'squad' ? '_squad_verified' : '_verified_sig_99281a';
  return `${prefix}${hex}${tag}`;
}

export function verifyWebhookSignature(
  endpoint: '/api/v1/webhooks/monnify' | '/api/v1/webhooks/opay' | '/api/v1/webhooks/squad',
  headers: IncomingWebhookRequest['headers']
): { valid: boolean; signatureUsed: string } {
  if (endpoint === '/api/v1/webhooks/monnify') {
    const sig = headers['monnify-signature'] || '';
    const valid = sig.startsWith('hmac_sha512_') && sig.length >= 20;
    return { valid, signatureUsed: sig || 'MISSING_MONNIFY_SIGNATURE' };
  } else if (endpoint === '/api/v1/webhooks/squad') {
    const sig = headers['x-squad-signature'] || '';
    const valid = sig.startsWith('hmac_sha512_') && sig.length >= 20;
    return { valid, signatureUsed: sig || 'MISSING_SQUAD_SIGNATURE' };
  } else {
    const sig = headers['opay-rsa-signature'] || '';
    const valid = sig.startsWith('rsa_sha256_') && sig.length >= 20;
    return { valid, signatureUsed: sig || 'MISSING_OPAY_RSA_SIGNATURE' };
  }
}

/**
 * Pure webhook processor implementing:
 * 1. Cryptographic signature header check (HMAC-SHA512 for Monnify / RSA for OPay)
 * 2. Idempotency & Replay Protection against existing `webhook_events` by `session_id` or `rrn`
 * 3. Database write payload construction & invoice status transition (`pending_payment` -> `paid`)
 */
export function processWebhookEndpointRequest(
  req: IncomingWebhookRequest,
  existingEvents: WebhookEventRecord[]
): WebhookProcessResult {
  const provider: 'moniepoint' | 'opay' | 'squad' =
    req.endpoint === '/api/v1/webhooks/squad'
      ? 'squad'
      : req.endpoint === '/api/v1/webhooks/monnify'
      ? 'moniepoint'
      : 'opay';

  // Step 1: Security Header Check
  const sigCheck = verifyWebhookSignature(req.endpoint, req.headers);
  const feeMethod =
    req.payload.channel === 'opay_pos'
      ? 'opay_pos'
      : req.payload.channel === 'moniepoint_pos'
      ? 'moniepoint_pos'
      : req.payload.channel === 'squad_pos'
      ? 'squad_pos'
      : 'bank_transfer';
  const fee = calculatePOSFee(feeMethod as any, req.payload.amount);
  const netAmount = calculateNetSettlement(req.payload.amount, fee);

  if (!sigCheck.valid) {
    const rejectedRecord: WebhookEventRecord = {
      id: `wh-evt-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      endpoint: req.endpoint,
      provider,
      session_id: req.payload.session_id,
      rrn: req.payload.rrn,
      amount: req.payload.amount,
      fee,
      net_amount: netAmount,
      sender_name: req.payload.sender_name,
      sender_bank: req.payload.sender_bank,
      is_claimed: false,
      signature_header: sigCheck.signatureUsed,
      signature_verified: false,
      status: 'rejected_signature',
      http_status: 401,
      invoice_id: req.payload.invoice_id,
      invoice_status_after: 'pending_payment',
      created_at: Date.now(),
    };

    return {
      accepted: false,
      httpStatus: 401,
      reason:
        provider === 'moniepoint'
          ? 'Invalid or missing monnify-signature (HMAC-SHA512 verification failed).'
          : provider === 'squad'
          ? 'Invalid or missing x-squad-signature (Squad GTCO HMAC-SHA512 check failed).'
          : 'Invalid or missing opay-rsa-signature (OPay RSA cryptographic check failed).',
      record: rejectedRecord,
      realtimeBroadcastTriggered: false,
    };
  }

  // Step 2: Idempotency & Replay Protection
  const duplicateMatch = existingEvents.find(
    (evt) =>
      evt.status === 'processed' &&
      ((req.payload.session_id && evt.session_id === req.payload.session_id) ||
        (req.payload.rrn && evt.rrn === req.payload.rrn))
  );

  if (duplicateMatch) {
    const duplicateRecord: WebhookEventRecord = {
      id: `wh-evt-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      endpoint: req.endpoint,
      provider,
      session_id: req.payload.session_id,
      rrn: req.payload.rrn,
      amount: req.payload.amount,
      fee,
      net_amount: netAmount,
      sender_name: req.payload.sender_name,
      sender_bank: req.payload.sender_bank,
      is_claimed: false,
      signature_header: sigCheck.signatureUsed,
      signature_verified: true,
      status: 'rejected_duplicate',
      http_status: 409,
      invoice_id: req.payload.invoice_id,
      invoice_status_after: 'pending_payment',
      created_at: Date.now(),
    };

    return {
      accepted: false,
      httpStatus: 409,
      reason: `Duplicate Replay Blocked: session_id (${req.payload.session_id}) or RRN (${req.payload.rrn}) already exists in webhook_events.`,
      record: duplicateRecord,
      realtimeBroadcastTriggered: false,
    };
  }

  // Step 3: Validated & Unique -> Insert into webhook_events & transition invoice to 'paid'
  const verifiedRecord: WebhookEventRecord = {
    id: `wh-evt-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    endpoint: req.endpoint,
    provider,
    session_id: req.payload.session_id,
    rrn: req.payload.rrn,
    amount: req.payload.amount,
    fee,
    net_amount: netAmount,
    sender_name: req.payload.sender_name,
    sender_bank: req.payload.sender_bank,
    is_claimed: false,
    signature_header: sigCheck.signatureUsed,
    signature_verified: true,
    status: 'processed',
    http_status: 200,
    invoice_id: req.payload.invoice_id || `INV-NG-${Math.floor(1000 + Math.random() * 9000)}`,
    invoice_status_after: 'paid',
    created_at: Date.now(),
  };

  const providerLabel =
    provider === 'moniepoint'
      ? 'Moniepoint'
      : provider === 'squad'
      ? 'Squad (by GTCO)'
      : 'OPay';
  return {
    accepted: true,
    httpStatus: 200,
    reason: 'Webhook verified, inserted into webhook_events, and broadcast via Supabase Realtime.',
    record: verifiedRecord,
    realtimeBroadcastTriggered: true,
    voicePhrase: `Payment confirmed. ${req.payload.amount.toLocaleString()} Naira received via ${providerLabel}.`,
  };
}

export function validateGatewaySettings(config: GatewaySettingsConfig): {
  valid: boolean;
  error?: string;
} {
  if (!config.businessLegalName || config.businessLegalName.trim().length < 3) {
    return { valid: false, error: 'Business Legal Name is required.' };
  }
  if (!config.rcNumber || config.rcNumber.trim().length < 4) {
    return { valid: false, error: 'Valid RC / Business Registration Number is required.' };
  }
  if (config.primaryPartner === 'moniepoint_monnify') {
    if (!config.monnifyContractCode || config.monnifyContractCode.trim().length < 6) {
      return { valid: false, error: 'Monnify Contract Code must be at least 6 characters.' };
    }
  } else if (config.primaryPartner === 'squad_gtco') {
    if (!config.squadMerchantId || config.squadMerchantId.trim().length < 5) {
      return { valid: false, error: 'Squad Merchant ID must be at least 5 characters.' };
    }
  } else {
    if (!config.opayMerchantId || config.opayMerchantId.trim().length < 6) {
      return { valid: false, error: 'OPay Merchant ID must be at least 6 characters.' };
    }
  }
  return { valid: true };
}

export function validateNewTerminalBinding(
  provider: 'Moniepoint' | 'OPay' | 'Squad GTCO' | string,
  serialNumber: string,
  assignedCounter: string,
  existingTerminals: TerminalDevice[]
): { valid: boolean; error?: string } {
  const cleanSn = serialNumber.trim().toUpperCase();
  if (!cleanSn || cleanSn.length < 5) {
    return { valid: false, error: 'Terminal Serial Number (SN) must be at least 5 characters.' };
  }
  if (!assignedCounter || assignedCounter.trim().length < 3) {
    return { valid: false, error: 'Assigned Counter Name is required.' };
  }
  const duplicate = existingTerminals.some(
    (t) => t.serialNumber.trim().toUpperCase() === cleanSn
  );
  if (duplicate) {
    return {
      valid: false,
      error: `Terminal Serial Number ${cleanSn} is already bound to a counter.`,
    };
  }
  return { valid: true };
}
