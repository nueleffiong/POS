// Supabase Edge Function: virtual-account-webhook
// Dual-Provider (Paystack + Monnify) HMAC-SHA512 raw-body webhook verifier with
// NIBSS idempotency ledger, Vault-backed PIN_PEPPER hashing, and escrow wallet crediting.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

async function computeHmacSha512Hex(rawBody: string, secret: string): Promise<string> {
  const encoder = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-512' },
    false,
    ['sign']
  );
  const sigBuffer = await crypto.subtle.sign('HMAC', cryptoKey, encoder.encode(rawBody));
  return Array.from(new Uint8Array(sigBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function timingSafeHexEquals(aHex: string, bHex: string): boolean {
  const cleanA = aHex.trim().replace(/^sha512=/i, '').toLowerCase();
  const cleanB = bHex.trim().replace(/^sha512=/i, '').toLowerCase();
  if (!/^[a-f0-9]+$/.test(cleanA) || !/^[a-f0-9]+$/.test(cleanB) || cleanA.length !== cleanB.length) {
    return false;
  }
  const len = cleanA.length / 2;
  let diff = 0;
  for (let i = 0; i < len; i++) {
    const byteA = parseInt(cleanA.slice(i * 2, i * 2 + 2), 16);
    const byteB = parseInt(cleanB.slice(i * 2, i * 2 + 2), 16);
    diff |= byteA ^ byteB;
  }
  return diff === 0;
}

function generateCryptoDeliveryPin(): string {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  const pin = 1000 + (arr[0] % 9000);
  return String(pin);
}

async function hashDeliveryPinSha256(
  orderId: string,
  plainPin: string,
  pepper: string
): Promise<string> {
  const bytes = new TextEncoder().encode(`${orderId}:${plainPin}:${pepper}`);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function resolveVaultOrEnvSecret(
  serviceClient: ReturnType<typeof createClient>,
  keyName: 'PAYSTACK_SECRET_KEY' | 'MONNIFY_SECRET_KEY' | 'PIN_PEPPER'
): Promise<string | null> {
  const { data: vaultVal, error } = await serviceClient.rpc('private_get_psp_secret', {
    p_name: keyName,
  });
  if (!error && typeof vaultVal === 'string' && vaultVal.trim().length > 0) {
    return vaultVal.trim();
  }
  const envVal = Deno.env.get(keyName);
  return envVal && envVal.trim().length > 0 ? envVal.trim() : null;
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ ok: false, error: 'Method not allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const supabaseServiceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !supabaseServiceRoleKey) {
    return new Response(JSON.stringify({ ok: false, error: 'Server Vault not configured' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const serviceClient = createClient(supabaseUrl, supabaseServiceRoleKey);

  // 1. Read exact raw request body BEFORE JSON parsing
  const rawBody = await req.text();
  if (!rawBody) {
    return new Response(JSON.stringify({ ok: false, error: 'Empty webhook payload' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // 2. Detect provider via canonical signature header
  const paystackSig = req.headers.get('x-paystack-signature');
  const monnifySig = req.headers.get('monnify-signature');

  let provider: 'paystack' | 'monnify' | null = null;
  let incomingSignature = '';

  if (paystackSig) {
    provider = 'paystack';
    incomingSignature = paystackSig;
  } else if (monnifySig) {
    provider = 'monnify';
    incomingSignature = monnifySig;
  } else {
    return new Response(
      JSON.stringify({ ok: false, error: 'Unauthorized: Missing PSP signature header' }),
      { status: 401, headers: { 'Content-Type': 'application/json' } }
    );
  }

  // 3. Fetch provider signing secret (Vault -> Deno.env fallback) & verify HMAC-SHA512
  const secretKeyName =
    provider === 'paystack' ? 'PAYSTACK_SECRET_KEY' : 'MONNIFY_SECRET_KEY';
  const providerSecret = await resolveVaultOrEnvSecret(serviceClient, secretKeyName);

  if (!providerSecret) {
    return new Response(
      JSON.stringify({ ok: false, error: `Unauthorized: ${secretKeyName} not configured` }),
      { status: 401, headers: { 'Content-Type': 'application/json' } }
    );
  }

  const expectedHex = await computeHmacSha512Hex(rawBody, providerSecret);
  if (!timingSafeHexEquals(incomingSignature, expectedHex)) {
    return new Response(
      JSON.stringify({ ok: false, error: 'Unauthorized: Invalid HMAC-SHA512 signature' }),
      { status: 401, headers: { 'Content-Type': 'application/json' } }
    );
  }

  // 4. Parse verified webhook event
  let payload: Record<string, any>;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return new Response(JSON.stringify({ ok: false, error: 'Invalid JSON payload' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // Normalize Paystack & Monnify transfer events
  let nibssSessionId = '';
  let virtualAccountNumber = '';
  let amountKobo = 0;

  if (provider === 'paystack') {
    const data = payload?.data || {};
    nibssSessionId = String(
      data?.reference || data?.id || payload?.nibss_session_id || ''
    ).trim();
    virtualAccountNumber = String(
      data?.authorization?.receiver_bank_account_number ||
        data?.metadata?.virtual_account_number ||
        payload?.virtual_account_number ||
        ''
    ).trim();
    amountKobo = Number(data?.amount || payload?.amount_kobo || 0);
  } else {
    const eventData = payload?.eventData || payload || {};
    nibssSessionId = String(
      eventData?.transactionReference ||
        eventData?.paymentReference ||
        payload?.nibss_session_id ||
        ''
    ).trim();
    virtualAccountNumber = String(
      eventData?.destinationAccountInformation?.accountNumber ||
        eventData?.accountDetails?.accountNumber ||
        payload?.virtual_account_number ||
        ''
    ).trim();
    const rawNgn = Number(eventData?.amountPaid || 0);
    amountKobo =
      rawNgn > 0 ? Math.round(rawNgn * 100) : Number(payload?.amount_kobo || 0);
  }

  if (!nibssSessionId || !virtualAccountNumber || amountKobo <= 0) {
    return new Response(
      JSON.stringify({ ok: false, error: 'Missing required payment settlement fields' }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    );
  }

  // 5. Enforce NIBSS session idempotency via payment_webhook_ledger
  const { data: existingLedger } = await serviceClient
    .from('payment_webhook_ledger')
    .select('nibss_session_id, order_id')
    .eq('nibss_session_id', nibssSessionId)
    .maybeSingle();

  if (existingLedger) {
    return new Response(
      JSON.stringify({ ok: true, idempotent_replay: true, order_id: existingLedger.order_id }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }

  // 6. Look up matching pending order by virtual_account_number
  const { data: order, error: orderErr } = await serviceClient
    .from('orders')
    .select('id, vendor_id, status')
    .eq('virtual_account_number', virtualAccountNumber)
    .single();

  if (orderErr || !order) {
    return new Response(
      JSON.stringify({ ok: false, error: 'No matching order for virtual account' }),
      { status: 404, headers: { 'Content-Type': 'application/json' } }
    );
  }

  // 7. Fetch PIN_PEPPER from Vault/Env and hash freshly generated 4-digit delivery PIN
  const pinPepper = await resolveVaultOrEnvSecret(serviceClient, 'PIN_PEPPER');
  if (!pinPepper) {
    return new Response(
      JSON.stringify({ ok: false, error: 'PIN_PEPPER not configured in Vault or environment' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }

  const plainPin = generateCryptoDeliveryPin();
  const deliveryPinHash = await hashDeliveryPinSha256(order.id, plainPin, pinPepper);

  // 8. Record idempotency ledger entry, mark order escrow_funded, and credit locked_escrow_balance
  const { error: ledgerErr } = await serviceClient.from('payment_webhook_ledger').insert({
    nibss_session_id: nibssSessionId,
    order_id: order.id,
    provider,
    amount_kobo: amountKobo,
  });

  if (ledgerErr) {
    // Unique constraint race -> safe idempotent replay
    return new Response(JSON.stringify({ ok: true, idempotent_replay: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  await serviceClient
    .from('orders')
    .update({
      status: 'escrow_funded',
      delivery_pin_hash: deliveryPinHash,
      delivery_pin_attempts: 0,
      delivery_pin_locked: false,
    })
    .eq('id', order.id);

  // Credit merchant_wallets.locked_escrow_balance
  const { data: wallet } = await serviceClient
    .from('merchant_wallets')
    .select('locked_escrow_balance')
    .eq('vendor_id', order.vendor_id)
    .maybeSingle();

  const nextLocked = Number(wallet?.locked_escrow_balance || 0) + amountKobo;
  await serviceClient.from('merchant_wallets').upsert({
    vendor_id: order.vendor_id,
    locked_escrow_balance: nextLocked,
    updated_at: new Date().toISOString(),
  });

  return new Response(
    JSON.stringify({
      ok: true,
      provider,
      order_id: order.id,
      status: 'escrow_funded',
      nibss_session_id: nibssSessionId,
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  );
});
