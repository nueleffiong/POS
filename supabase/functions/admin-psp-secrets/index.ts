// Supabase Edge Function: admin-psp-secrets
// Security-first Super Admin PSP configuration & Write-Only Encrypted Vault Rotation.
// NEVER returns raw secret values in responses or logs.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const ALLOWED_SECRET_KEYS = [
  'PAYSTACK_SECRET_KEY',
  'MONNIFY_SECRET_KEY',
  'MONNIFY_API_KEY',
  'PIN_PEPPER',
] as const;

type AllowedSecretKey = (typeof ALLOWED_SECRET_KEYS)[number];

const ALLOWED_PROVIDERS = ['sandbox', 'paystack', 'monnify'] as const;
type ActiveProvider = (typeof ALLOWED_PROVIDERS)[number];

const ALLOWED_MONNIFY_URLS = [
  'https://sandbox.monnify.com',
  'https://api.monnify.com',
] as const;

const AUDIT_ACTION_BY_KEY: Record<AllowedSecretKey, string> = {
  PAYSTACK_SECRET_KEY: 'ROTATE_PAYSTACK_SECRET',
  MONNIFY_SECRET_KEY: 'ROTATE_MONNIFY_SECRET',
  MONNIFY_API_KEY: 'ROTATE_MONNIFY_API_KEY',
  PIN_PEPPER: 'ROTATE_PIN_PEPPER',
};

function buildCorsHeaders(req: Request): Record<string, string> {
  const configuredOrigin = Deno.env.get('ALLOWED_APP_ORIGIN')?.trim();
  const requestOrigin = req.headers.get('origin') || '';
  const allowOrigin =
    configuredOrigin && requestOrigin === configuredOrigin
      ? configuredOrigin
      : configuredOrigin || requestOrigin || '';

  const headers: Record<string, string> = {
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Cache-Control': 'no-store',
    Vary: 'Origin',
  };
  if (allowOrigin) {
    headers['Access-Control-Allow-Origin'] = allowOrigin;
  }
  return headers;
}

function jsonResponse(
  body: Record<string, unknown>,
  status: number,
  corsHeaders: Record<string, string>
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
    },
  });
}

async function resolveSecretConfiguredState(
  serviceClient: ReturnType<typeof createClient>,
  keyName: AllowedSecretKey
): Promise<{ configured: boolean; source: 'vault' | 'env' | 'none' }> {
  const { data: vaultVal, error: vaultErr } = await serviceClient.rpc(
    'private_get_psp_secret',
    { p_name: keyName }
  );

  if (!vaultErr && typeof vaultVal === 'string' && vaultVal.trim().length > 0) {
    return { configured: true, source: 'vault' };
  }

  const envVal = Deno.env.get(keyName);
  if (envVal && envVal.trim().length > 0) {
    return { configured: true, source: 'env' };
  }

  return { configured: false, source: 'none' };
}

async function buildHealthPayload(serviceClient: ReturnType<typeof createClient>) {
  const { data: configRow, error: configError } = await serviceClient
    .from('platform_psp_config')
    .select(
      'active_provider, paystack_public_key, monnify_contract_code, monnify_base_url, paystack_secret_last4, paystack_secret_rotated_at, monnify_secret_last4, monnify_secret_rotated_at, monnify_api_key_last4, monnify_api_key_rotated_at, pin_pepper_last4, pin_pepper_rotated_at, updated_at'
    )
    .eq('id', 1)
    .single();

  if (configError) {
    throw new Error('Failed to load platform_psp_config');
  }

  const [paystackSecret, monnifySecret, monnifyApiKey, pinPepper] = await Promise.all([
    resolveSecretConfiguredState(serviceClient, 'PAYSTACK_SECRET_KEY'),
    resolveSecretConfiguredState(serviceClient, 'MONNIFY_SECRET_KEY'),
    resolveSecretConfiguredState(serviceClient, 'MONNIFY_API_KEY'),
    resolveSecretConfiguredState(serviceClient, 'PIN_PEPPER'),
  ]);

  const { data: auditLogs } = await serviceClient
    .from('admin_security_audit_logs')
    .select('id, actor_id, action, metadata, created_at')
    .order('created_at', { ascending: false })
    .limit(10);

  return {
    config: {
      active_provider: configRow.active_provider,
      paystack_public_key: configRow.paystack_public_key || '',
      monnify_contract_code: configRow.monnify_contract_code || '',
      monnify_base_url: configRow.monnify_base_url || 'https://sandbox.monnify.com',
      updated_at: configRow.updated_at,
    },
    secrets: {
      PAYSTACK_SECRET_KEY: {
        configured: paystackSecret.configured,
        source: paystackSecret.source,
        last4: configRow.paystack_secret_last4 || null,
        rotated_at: configRow.paystack_secret_rotated_at || null,
      },
      MONNIFY_SECRET_KEY: {
        configured: monnifySecret.configured,
        source: monnifySecret.source,
        last4: configRow.monnify_secret_last4 || null,
        rotated_at: configRow.monnify_secret_rotated_at || null,
      },
      MONNIFY_API_KEY: {
        configured: monnifyApiKey.configured,
        source: monnifyApiKey.source,
        last4: configRow.monnify_api_key_last4 || null,
        rotated_at: configRow.monnify_api_key_rotated_at || null,
      },
      PIN_PEPPER: {
        configured: pinPepper.configured,
        source: pinPepper.source,
        last4: configRow.pin_pepper_last4 || null,
        rotated_at: configRow.pin_pepper_rotated_at || null,
      },
    },
    audit_logs: auditLogs || [],
  };
}

Deno.serve(async (req: Request) => {
  const corsHeaders = buildCorsHeaders(req);

  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const supabaseServiceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

  if (!supabaseUrl || !supabaseAnonKey || !supabaseServiceRoleKey) {
    return jsonResponse({ ok: false, error: 'Server Vault environment not initialized.' }, 500, corsHeaders);
  }

  // 1. Authenticate caller JWT via Supabase Auth
  const authHeader = req.headers.get('Authorization') || '';
  if (!authHeader.startsWith('Bearer ')) {
    return jsonResponse({ ok: false, error: 'Unauthorized: Missing Bearer JWT.' }, 401, corsHeaders);
  }

  const userClient = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const serviceClient = createClient(supabaseUrl, supabaseServiceRoleKey);

  const {
    data: { user },
    error: authError,
  } = await userClient.auth.getUser();

  if (authError || !user) {
    return jsonResponse({ ok: false, error: 'Unauthorized: Invalid session token.' }, 401, corsHeaders);
  }

  // 2. Strictly verify caller profile has role === 'super_admin'
  const { data: profile, error: profileError } = await serviceClient
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single();

  if (profileError || !profile || profile.role !== 'super_admin') {
    return jsonResponse(
      { ok: false, error: 'Forbidden: Super Admin privileges required.' },
      403,
      corsHeaders
    );
  }

  try {
    // GET: Return sanitized config, boolean configured flags, last4 & audit logs (NEVER plaintext keys)
    if (req.method === 'GET') {
      const payload = await buildHealthPayload(serviceClient);
      return jsonResponse({ ok: true, ...payload }, 200, corsHeaders);
    }

    // POST: Write-Only Secret Rotation or Active Provider Update
    if (req.method === 'POST') {
      const body = await req.json();
      const action = String(body?.action || '');

      if (action === 'rotate_secret') {
        const keyName = String(body?.key_name || '') as AllowedSecretKey;
        const secretValue = String(body?.secret_value || '').trim();

        if (!ALLOWED_SECRET_KEYS.includes(keyName)) {
          return jsonResponse(
            { ok: false, error: 'Invalid secret key_name. Must match server allowlist.' },
            400,
            corsHeaders
          );
        }

        if (secretValue.length < 8 || secretValue.length > 512) {
          return jsonResponse(
            { ok: false, error: 'Secret value must be between 8 and 512 characters.' },
            400,
            corsHeaders
          );
        }

        // Write exclusively into Supabase Encrypted Vault via service_role RPC
        const { error: upsertErr } = await serviceClient.rpc('private_upsert_psp_secret', {
          p_name: keyName,
          p_secret: secretValue,
        });

        if (upsertErr) {
          return jsonResponse(
            { ok: false, error: 'Failed to store secret in encrypted vault.' },
            500,
            corsHeaders
          );
        }

        const last4 = secretValue.slice(-4);
        const nowIso = new Date().toISOString();

        const configPatch: Record<string, unknown> = {
          updated_by: user.id,
          updated_at: nowIso,
        };

        if (keyName === 'PAYSTACK_SECRET_KEY') {
          configPatch.paystack_secret_last4 = last4;
          configPatch.paystack_secret_rotated_at = nowIso;
        } else if (keyName === 'MONNIFY_SECRET_KEY') {
          configPatch.monnify_secret_last4 = last4;
          configPatch.monnify_secret_rotated_at = nowIso;
        } else if (keyName === 'MONNIFY_API_KEY') {
          configPatch.monnify_api_key_last4 = last4;
          configPatch.monnify_api_key_rotated_at = nowIso;
        } else if (keyName === 'PIN_PEPPER') {
          configPatch.pin_pepper_last4 = last4;
          configPatch.pin_pepper_rotated_at = nowIso;
        }

        await serviceClient.from('platform_psp_config').update(configPatch).eq('id', 1);

        // Append immutable audit record (NEVER include raw secret_value)
        await serviceClient.from('admin_security_audit_logs').insert({
          actor_id: user.id,
          action: AUDIT_ACTION_BY_KEY[keyName],
          metadata: {
            key_name: keyName,
            last4,
            target_rail: keyName.startsWith('PAYSTACK')
              ? 'Paystack DVA'
              : keyName.startsWith('MONNIFY')
              ? 'Monnify Reserved'
              : 'Delivery PIN Vault',
          },
        });

        const payload = await buildHealthPayload(serviceClient);
        return jsonResponse({ ok: true, rotated_key: keyName, ...payload }, 200, corsHeaders);
      }

      if (action === 'update_provider') {
        const activeProvider = String(body?.active_provider || '') as ActiveProvider;
        const paystackPublicKey = String(body?.paystack_public_key || '').trim().slice(0, 128);
        const monnifyContractCode = String(body?.monnify_contract_code || '').trim().slice(0, 64);
        const monnifyBaseUrl = String(
          body?.monnify_base_url || 'https://sandbox.monnify.com'
        ).trim();

        if (!ALLOWED_PROVIDERS.includes(activeProvider)) {
          return jsonResponse(
            { ok: false, error: 'Invalid active_provider. Must be sandbox, paystack, or monnify.' },
            400,
            corsHeaders
          );
        }

        if (
          !ALLOWED_MONNIFY_URLS.includes(
            monnifyBaseUrl as (typeof ALLOWED_MONNIFY_URLS)[number]
          )
        ) {
          return jsonResponse(
            { ok: false, error: 'Invalid monnify_base_url. Must be an official Monnify endpoint.' },
            400,
            corsHeaders
          );
        }

        const nowIso = new Date().toISOString();
        await serviceClient
          .from('platform_psp_config')
          .update({
            active_provider: activeProvider,
            paystack_public_key: paystackPublicKey || null,
            monnify_contract_code: monnifyContractCode || null,
            monnify_base_url: monnifyBaseUrl,
            updated_by: user.id,
            updated_at: nowIso,
          })
          .eq('id', 1);

        await serviceClient.from('admin_security_audit_logs').insert({
          actor_id: user.id,
          action: 'SWITCH_ACTIVE_PSP',
          metadata: {
            active_provider: activeProvider,
            monnify_environment:
              monnifyBaseUrl === 'https://api.monnify.com' ? 'Live' : 'Sandbox',
            target_rail:
              activeProvider === 'paystack'
                ? 'Paystack DVA'
                : activeProvider === 'monnify'
                ? 'Monnify Reserved'
                : 'Sandbox Simulator',
          },
        });

        const payload = await buildHealthPayload(serviceClient);
        return jsonResponse({ ok: true, ...payload }, 200, corsHeaders);
      }

      return jsonResponse({ ok: false, error: 'Unsupported action.' }, 400, corsHeaders);
    }

    return jsonResponse({ ok: false, error: 'Method not allowed.' }, 405, corsHeaders);
  } catch (err) {
    console.error('admin-psp-secrets failure:', err instanceof Error ? err.message : 'unknown');
    return jsonResponse({ ok: false, error: 'Internal vault operation error.' }, 500, corsHeaders);
  }
});
