import {
  deriveCanonicalBusinessIdFromEmail,
  deriveDeterministicUuid,
  hashDeterministicAuthSecret,
  isUuidString,
  normalizeAuthEmail,
  normalizeAuthPhone,
  verifyPasswordSalted,
} from '../utils/authPersistenceLogic.ts';
import { verifySaltedSecret } from '../utils/securityHardeningLogic.ts';
import {
  MASTER_SUPER_ADMIN_EMAIL,
  MASTER_SUPER_ADMIN_INITIAL_PASSWORD_HASH,
} from '../utils/superAdminCommandLogic.ts';
import { resolveServerSupabaseEnv } from '../utils/supabase/server.ts';

export const ALLOWED_SYNC_TABLES = [
  'businesses',
  'products',
  'stock_ledger',
  'sales',
  'audit_logs',
  'escrow_deals',
] as const;

export type AllowedSyncTable = (typeof ALLOWED_SYNC_TABLES)[number];

export interface SupabaseAppUserRow {
  id: string;
  business_id: string;
  branch_id: string | null;
  full_name: string;
  email: string;
  phone: string | null;
  role: string;
  password_hash: string;
  pin_hash: string | null;
  status: string | null;
  created_at?: string | null;
}

export interface SanitizedAppUser {
  id: string;
  business_id: string;
  branch_id: string;
  full_name: string;
  email: string;
  phone: string;
  role: string;
  status: 'ACTIVE' | 'SUSPENDED';
  created_at: string;
  has_password: boolean;
  has_pin: boolean;
}

export interface SupabaseBusinessRow {
  id: string;
  name: string;
  owner_email: string;
  currency?: string | null;
  country?: string | null;
  created_at?: string | null;
}

export function sanitizeAppUserForClient(row: SupabaseAppUserRow): SanitizedAppUser {
  return {
    id: String(row.id),
    business_id: String(row.business_id || 'biz_default'),
    branch_id: String(row.branch_id || 'main'),
    full_name: String(row.full_name || ''),
    email: normalizeAuthEmail(row.email),
    phone: String(row.phone || ''),
    role: String(row.role || 'OWNER'),
    status: String(row.status || 'ACTIVE').toUpperCase() === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE',
    created_at: String(row.created_at || new Date().toISOString()),
    has_password: Boolean(row.password_hash),
    has_pin: Boolean(row.pin_hash),
  };
}

export async function sanitizeRowForSupabaseTable(
  table: AllowedSyncTable,
  raw: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const nowIso = new Date().toISOString();

  if (table === 'businesses') {
    const id = String(raw.id || raw.business_id || 'biz_default').trim();
    const ownerEmail = normalizeAuthEmail(
      String(raw.owner_email || raw.ownerEmail || raw.primaryEmail || `${id}@mbiteos.local`)
    );
    return {
      id,
      name: String(raw.name || raw.businessName || 'My Store').slice(0, 160),
      owner_email: ownerEmail || `${id}@mbiteos.local`,
      currency: String(raw.currency || raw.currency_code || raw.currencyCode || 'NGN').slice(0, 12),
      country: String(raw.country || raw.country_code || raw.countryCode || 'NG').slice(0, 12),
      created_at: String(raw.created_at || raw.createdAt || nowIso),
    };
  }

  if (table === 'products') {
    const id = String(raw.id || '').trim();
    const sku = String(raw.sku || id || 'SKU-ITEM').trim();
    const barcodeRaw = String(raw.barcode ?? sku ?? '').trim();
    const out: Record<string, unknown> = {
      id: id || sku,
      business_id: String(raw.business_id || raw.businessId || 'biz_default').trim(),
      branch_id: String(raw.branch_id || raw.branchId || 'main').trim(),
      sku,
      barcode: barcodeRaw || null,
      name: String(raw.name || 'Product').slice(0, 200),
      category: String(raw.category || 'General').slice(0, 120),
      cost_price: Number(raw.cost_price ?? raw.costPrice) || 0,
      retail_price: Number(raw.retail_price ?? raw.retailPrice ?? raw.sellingPrice ?? raw.price) || 0,
      wholesale_price:
        Number(raw.wholesale_price ?? raw.wholesalePrice ?? raw.retail_price ?? raw.retailPrice) || 0,
      stock_qty: Math.round(Number(raw.stock_qty ?? raw.stockQty ?? raw.stock) || 0),
      carton_size: Math.max(1, Math.round(Number(raw.carton_size ?? raw.cartonSize) || 1)),
      serials: Array.isArray(raw.serials) ? raw.serials : [],
      updated_at: String(raw.updated_at || raw.updatedAt || nowIso),
    };
    if (raw.owner_email || raw.ownerEmail) {
      out.owner_email = normalizeAuthEmail(String(raw.owner_email || raw.ownerEmail));
    }
    return out;
  }

  if (table === 'stock_ledger') {
    const rawId = String(raw.id || '').trim();
    const uuid = await deriveDeterministicUuid(
      rawId || `stock_ledger:${raw.business_id || raw.businessId}:${raw.product_id || raw.productId}:${raw.created_at || nowIso}`
    );
    return {
      id: uuid,
      business_id: String(raw.business_id || raw.businessId || 'biz_default').trim(),
      branch_id: String(raw.branch_id || raw.branchId || 'main').trim(),
      product_id: String(raw.product_id || raw.productId || '').trim(),
      delta_qty: Math.round(Number(raw.delta_qty ?? raw.deltaQty) || 0),
      before_qty: Math.round(Number(raw.before_qty ?? raw.beforeQty) || 0),
      after_qty: Math.round(Number(raw.after_qty ?? raw.afterQty) || 0),
      reason: String(raw.reason || 'Adjustment').slice(0, 240),
      reference_id: String(raw.reference_id || raw.referenceId || rawId || '').slice(0, 120) || null,
      created_at: String(raw.created_at || raw.createdAt || nowIso),
    };
  }

  if (table === 'sales') {
    return {
      id: String(raw.id || `sale_${Date.now()}`).trim(),
      business_id: String(raw.business_id || raw.businessId || 'biz_default').trim(),
      branch_id: String(raw.branch_id || raw.branchId || 'main').trim(),
      cashier_email: raw.cashier_email || raw.cashierEmail ? normalizeAuthEmail(String(raw.cashier_email || raw.cashierEmail)) : null,
      total_amount: Number(raw.total_amount ?? raw.totalAmount) || 0,
      payment_method: String(raw.payment_method ?? raw.paymentMethod ?? 'cash').slice(0, 64),
      items: Array.isArray(raw.items) ? raw.items : [],
      created_at: String(raw.created_at || raw.createdAt || nowIso),
    };
  }

  if (table === 'audit_logs') {
    const rawId = String(raw.id || '').trim();
    const uuid = await deriveDeterministicUuid(
      rawId || `audit:${raw.business_id || raw.businessId}:${raw.action || raw.category}:${raw.created_at || nowIso}`
    );
    return {
      id: uuid,
      business_id: String(raw.business_id || raw.businessId || 'biz_default').trim(),
      branch_id: String(raw.branch_id || raw.branchId || 'main').trim(),
      actor_email: normalizeAuthEmail(String(raw.actor_email || raw.actorEmail || raw.actor_name || raw.actorName || 'system@mbiteos.local')),
      actor_role: String(raw.actor_role || raw.actorRole || 'STAFF').slice(0, 64),
      action: String(raw.action || raw.category || 'audit_event').slice(0, 160),
      details:
        raw.details && typeof raw.details === 'object'
          ? raw.details
          : { summary: String(raw.details || '') },
      created_at: String(raw.created_at || raw.createdAt || nowIso),
    };
  }

  // escrow_deals
  return {
    id: String(raw.id || raw.deal_id || raw.dealId || `deal_${Date.now()}`).trim(),
    business_id: raw.business_id || raw.businessId ? String(raw.business_id || raw.businessId) : null,
    vertical: String(raw.vertical || 'retail').slice(0, 64),
    title: String(raw.title || raw.order_ref || raw.orderRef || 'Escrow Order').slice(0, 200),
    amount: Number(raw.amount ?? raw.gross_amount ?? raw.grossAmount) || 0,
    currency: String(raw.currency || 'NGN').slice(0, 12),
    status: String(raw.status || 'escrow_funded').slice(0, 64),
    buyer_email: raw.buyer_email || raw.buyerEmail ? normalizeAuthEmail(String(raw.buyer_email || raw.buyerEmail)) : null,
    seller_email: raw.seller_email || raw.sellerEmail ? normalizeAuthEmail(String(raw.seller_email || raw.sellerEmail)) : null,
    delivery_pin_hash: raw.delivery_pin_hash || raw.deliveryPinHash ? String(raw.delivery_pin_hash || raw.deliveryPinHash) : null,
    created_at: String(raw.created_at || raw.createdAt || nowIso),
  };
}

function getServiceConfig() {
  const env = resolveServerSupabaseEnv();
  const key = env.secretKey || env.publishableKey;
  if (!env.supabaseUrl || !key) {
    return null;
  }
  return {
    supabaseUrl: env.supabaseUrl,
    apiKey: key,
    hasSecretKey: Boolean(env.secretKey),
    publishableKey: env.publishableKey,
  };
}

export async function supaServiceRest(
  pathAndQuery: string,
  init: RequestInit & { prefer?: string } = {}
): Promise<{ ok: boolean; status: number; data: unknown; errorText?: string }> {
  const cfg = getServiceConfig();
  if (!cfg) {
    return { ok: false, status: 503, data: null, errorText: 'Supabase not configured on server' };
  }

  const headers: Record<string, string> = {
    apikey: cfg.apiKey,
    Authorization: `Bearer ${cfg.apiKey}`,
    'Content-Type': 'application/json',
    ...(init.prefer ? { Prefer: init.prefer } : {}),
    ...((init.headers as Record<string, string>) || {}),
  };

  const res = await fetch(`${cfg.supabaseUrl}${pathAndQuery}`, {
    ...init,
    headers,
  });

  const rawText = await res.text();
  let parsed: unknown = null;
  try {
    parsed = rawText ? JSON.parse(rawText) : null;
  } catch {
    parsed = rawText;
  }

  if (!res.ok) {
    const parsedMsg =
      parsed && typeof parsed === 'object' && 'message' in parsed
        ? String((parsed as { message?: unknown }).message || '')
        : '';
    const msg = parsedMsg || rawText || `HTTP ${res.status}`;
    return { ok: false, status: res.status, data: parsed, errorText: msg };
  }

  return { ok: true, status: res.status, data: parsed };
}

export async function queryAppUsersByIdentifier(identifier: string): Promise<SupabaseAppUserRow[]> {
  const cleanId = String(identifier || '').trim();
  const normalizedEmail = normalizeAuthEmail(cleanId);
  const cleanPhone = normalizeAuthPhone(cleanId);
  if (!cleanId) return [];

  if (normalizedEmail.includes('@')) {
    const res = await supaServiceRest(
      `/rest/v1/app_users?email=ilike.${encodeURIComponent(normalizedEmail)}&limit=10`
    );
    if (res.ok && Array.isArray(res.data)) {
      return res.data as SupabaseAppUserRow[];
    }
    return [];
  }

  if (isUuidString(cleanId)) {
    const res = await supaServiceRest(
      `/rest/v1/app_users?id=eq.${encodeURIComponent(cleanId.toLowerCase())}&limit=5`
    );
    if (res.ok && Array.isArray(res.data) && res.data.length > 0) {
      return res.data as SupabaseAppUserRow[];
    }
  }

  const orClauses = [
    `email.ilike.${encodeURIComponent(cleanId)}`,
    `full_name.ilike.${encodeURIComponent(cleanId)}`,
  ];
  if (cleanPhone.length >= 6) {
    orClauses.push(`phone.ilike.*${encodeURIComponent(cleanPhone.slice(-7))}*`);
  }
  const res = await supaServiceRest(
    `/rest/v1/app_users?or=(${orClauses.join(',')})&limit=25`
  );
  if (!res.ok || !Array.isArray(res.data)) return [];
  const rows = res.data as SupabaseAppUserRow[];
  return rows.filter((r) => {
    const emailMatch = normalizeAuthEmail(r.email) === normalizedEmail;
    const nameMatch = String(r.full_name || '').trim().toLowerCase() === cleanId.toLowerCase();
    const phoneMatch =
      cleanPhone.length >= 6 && normalizeAuthPhone(r.phone || '') === cleanPhone;
    const idMatch = String(r.id).toLowerCase() === cleanId.toLowerCase();
    return emailMatch || nameMatch || phoneMatch || idMatch;
  });
}

export async function upsertAppUserInSupabase(params: {
  id?: string;
  email: string;
  full_name: string;
  phone?: string;
  business_id?: string;
  branch_id?: string;
  role?: string;
  password_hash?: string;
  pin_hash?: string | null;
  status?: string;
  created_at?: string;
}): Promise<{ ok: boolean; user?: SanitizedAppUser; error?: string }> {
  const normalizedEmail = normalizeAuthEmail(params.email);
  if (!normalizedEmail) {
    return { ok: false, error: 'Missing email' };
  }

  const existingRows = await queryAppUsersByIdentifier(normalizedEmail);
  const existing = existingRows[0] || null;
  const resolvedUuid = existing?.id
    ? existing.id
    : await deriveDeterministicUuid(
        params.id && isUuidString(params.id) ? params.id : `app_user:${normalizedEmail}`
      );

  const rowPayload: SupabaseAppUserRow = {
    id: resolvedUuid,
    business_id: String(
      params.business_id || existing?.business_id || deriveCanonicalBusinessIdFromEmail(normalizedEmail)
    ).trim(),
    branch_id: String(params.branch_id || existing?.branch_id || 'main').trim(),
    full_name: String(params.full_name || existing?.full_name || normalizedEmail.split('@')[0]).slice(0, 140),
    email: normalizedEmail,
    phone: params.phone !== undefined ? String(params.phone || '') : existing?.phone || '',
    role: String(params.role || existing?.role || 'OWNER').toUpperCase(),
    password_hash: String(params.password_hash || existing?.password_hash || ''),
    pin_hash:
      params.pin_hash !== undefined
        ? params.pin_hash || null
        : existing?.pin_hash ?? null,
    status: String(params.status || existing?.status || 'ACTIVE').toUpperCase(),
    created_at: existing?.created_at || params.created_at || new Date().toISOString(),
  };

  if (!rowPayload.password_hash && rowPayload.pin_hash) {
    rowPayload.password_hash = rowPayload.pin_hash;
  }

  const res = await supaServiceRest('/rest/v1/app_users', {
    method: 'POST',
    prefer: 'resolution=merge-duplicates,return=representation',
    body: JSON.stringify(rowPayload),
  });

  if (!res.ok) {
    return { ok: false, error: res.errorText || `HTTP ${res.status}` };
  }

  const saved = Array.isArray(res.data) && res.data[0] ? (res.data[0] as SupabaseAppUserRow) : rowPayload;
  return { ok: true, user: sanitizeAppUserForClient(saved) };
}

export async function authenticateCloudAppUser(params: {
  identifier: string;
  password: string;
  allowPinFallback?: boolean;
}): Promise<
  | {
      ok: true;
      user: SanitizedAppUser;
      business: SupabaseBusinessRow | null;
      staffList: SanitizedAppUser[];
    }
  | {
      ok: false;
      errorCode: 'INVALID_INPUT' | 'USER_NOT_FOUND' | 'INCORRECT_PASSWORD' | 'ACCOUNT_SUSPENDED';
      error: string;
    }
> {
  const cleanId = String(params.identifier || '').trim();
  const cleanPassword = String(params.password || '');
  const allowPinFallback = params.allowPinFallback !== false;

  if (!cleanId || !cleanPassword) {
    return {
      ok: false,
      errorCode: 'INVALID_INPUT',
      error: 'Please enter your email address and password.',
    };
  }

  let rows = await queryAppUsersByIdentifier(cleanId);

  // If not found in public.app_users yet, check Supabase Auth (email/password) and auto-hydrate app_users
  if (rows.length === 0 && cleanId.includes('@')) {
    const cfg = getServiceConfig();
    if (cfg && cfg.publishableKey) {
      try {
        const authRes = await fetch(`${cfg.supabaseUrl}/auth/v1/token?grant_type=password`, {
          method: 'POST',
          headers: {
            apikey: cfg.publishableKey,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            email: normalizeAuthEmail(cleanId),
            password: cleanPassword,
          }),
        });
        if (authRes.ok) {
          const authData = (await authRes.json()) as {
            user?: { id?: string; email?: string; phone?: string; user_metadata?: { full_name?: string } };
          };
          if (authData?.user?.email) {
            const normEmail = normalizeAuthEmail(authData.user.email);
            const deterministicHash = await hashDeterministicAuthSecret(cleanPassword);
            const bizId = deriveCanonicalBusinessIdFromEmail(normEmail);
            await upsertAppUserInSupabase({
              id: authData.user.id,
              email: normEmail,
              full_name: authData.user.user_metadata?.full_name || normEmail.split('@')[0],
              phone: authData.user.phone || '',
              business_id: bizId,
              branch_id: 'main',
              role: 'OWNER',
              password_hash: deterministicHash,
              status: 'ACTIVE',
            });
            rows = await queryAppUsersByIdentifier(normEmail);
          }
        }
      } catch {
        // Ignore auth fallback failure
      }
    }
  }

  if (rows.length === 0) {
    return {
      ok: false,
      errorCode: 'USER_NOT_FOUND',
      error:
        'No account found with this email or credential. Double-check your email or create a new account.',
    };
  }

  const activeRows = rows.filter((r) => String(r.status || 'ACTIVE').toUpperCase() !== 'SUSPENDED');
  if (activeRows.length === 0) {
    return {
      ok: false,
      errorCode: 'ACCOUNT_SUSPENDED',
      error: 'Account suspended. Contact your store owner or administrator.',
    };
  }

  let matched: SupabaseAppUserRow | null = null;
  for (const row of activeRows) {
    if (row.password_hash && (await verifyPasswordSalted(cleanPassword, row.password_hash))) {
      matched = row;
      break;
    }
    if (
      allowPinFallback &&
      row.pin_hash &&
      /^\d{4}$/.test(cleanPassword.trim()) &&
      (await verifySaltedSecret(cleanPassword.trim(), row.pin_hash))
    ) {
      matched = row;
      break;
    }
  }

  if (!matched) {
    return {
      ok: false,
      errorCode: 'INCORRECT_PASSWORD',
      error: 'Incorrect password. Please check your credentials and try again.',
    };
  }

  let business: SupabaseBusinessRow | null = null;
  let staffList: SanitizedAppUser[] = [];
  if (matched.business_id && matched.business_id !== 'hq') {
    const [bizRes, staffRes] = await Promise.all([
      supaServiceRest(
        `/rest/v1/businesses?id=eq.${encodeURIComponent(matched.business_id)}&limit=1`
      ),
      supaServiceRest(
        `/rest/v1/app_users?business_id=eq.${encodeURIComponent(matched.business_id)}&limit=100`
      ),
    ]);
    if (bizRes.ok && Array.isArray(bizRes.data) && bizRes.data[0]) {
      business = bizRes.data[0] as SupabaseBusinessRow;
    }
    if (staffRes.ok && Array.isArray(staffRes.data)) {
      staffList = (staffRes.data as SupabaseAppUserRow[]).map(sanitizeAppUserForClient);
    }
  }

  return {
    ok: true,
    user: sanitizeAppUserForClient(matched),
    business,
    staffList,
  };
}

export async function authenticateCloudStaffPin(params: {
  identifier: string;
  pin: string;
  branchId?: string;
}): Promise<
  | {
      ok: true;
      staff: SanitizedAppUser;
      business: SupabaseBusinessRow | null;
    }
  | {
      ok: false;
      errorCode: 'INVALID_INPUT' | 'USER_NOT_FOUND' | 'INCORRECT_PASSWORD' | 'ACCOUNT_SUSPENDED' | 'WRONG_BRANCH';
      error: string;
    }
> {
  const cleanId = String(params.identifier || '').trim();
  const cleanPin = String(params.pin || '').trim();

  if (!cleanId || !/^\d{4}$/.test(cleanPin)) {
    return {
      ok: false,
      errorCode: 'INVALID_INPUT',
      error: 'Enter your staff email (or Staff ID) and 4-digit Terminal PIN.',
    };
  }

  const rows = await queryAppUsersByIdentifier(cleanId);
  if (rows.length === 0) {
    return {
      ok: false,
      errorCode: 'USER_NOT_FOUND',
      error:
        'No staff member found with that email, phone, or name. Ask the store owner to save your profile and Terminal PIN.',
    };
  }

  const branchScoped =
    params.branchId && params.branchId !== 'all'
      ? rows.filter((r) => !r.branch_id || r.branch_id === params.branchId)
      : rows;
  if (branchScoped.length === 0) {
    return {
      ok: false,
      errorCode: 'WRONG_BRANCH',
      error:
        'This staff member belongs to a different branch. Select their assigned branch or choose "All Branches".',
    };
  }

  const activeRows = branchScoped.filter(
    (r) => String(r.status || 'ACTIVE').toUpperCase() !== 'SUSPENDED'
  );
  if (activeRows.length === 0) {
    return {
      ok: false,
      errorCode: 'ACCOUNT_SUSPENDED',
      error: 'Account suspended. Contact your store owner.',
    };
  }

  let matched: SupabaseAppUserRow | null = null;
  for (const row of activeRows) {
    if (row.pin_hash && (await verifySaltedSecret(cleanPin, row.pin_hash))) {
      matched = row;
      break;
    }
    if (row.password_hash && (await verifyPasswordSalted(cleanPin, row.password_hash))) {
      matched = row;
      break;
    }
  }

  if (!matched) {
    return {
      ok: false,
      errorCode: 'INCORRECT_PASSWORD',
      error: 'Incorrect 4-digit Terminal PIN. Ask your manager to verify your Terminal PIN.',
    };
  }

  let business: SupabaseBusinessRow | null = null;
  if (matched.business_id && matched.business_id !== 'hq') {
    const bizRes = await supaServiceRest(
      `/rest/v1/businesses?id=eq.${encodeURIComponent(matched.business_id)}&limit=1`
    );
    if (bizRes.ok && Array.isArray(bizRes.data) && bizRes.data[0]) {
      business = bizRes.data[0] as SupabaseBusinessRow;
    }
  }

  return {
    ok: true,
    staff: sanitizeAppUserForClient(matched),
    business,
  };
}

export async function seedMasterSuperAdminInSupabase(): Promise<SanitizedAppUser | null> {
  const existing = await queryAppUsersByIdentifier(MASTER_SUPER_ADMIN_EMAIL);
  if (existing.length > 0) {
    return sanitizeAppUserForClient(existing[0]);
  }
  const res = await upsertAppUserInSupabase({
    email: MASTER_SUPER_ADMIN_EMAIL,
    full_name: 'Master Super Admin',
    business_id: 'hq',
    branch_id: 'hq',
    role: 'MASTER_SUPER_ADMIN',
    password_hash: MASTER_SUPER_ADMIN_INITIAL_PASSWORD_HASH,
    status: 'ACTIVE',
  });
  return res.user || null;
}

export async function getAuthorizedBusinessesFromSupabase(params: {
  userEmail?: string;
  assignedBusinessId?: string;
  isStaffLocked?: boolean;
}): Promise<{ ok: boolean; businesses: SupabaseBusinessRow[]; error?: string }> {
  const cleanEmail = normalizeAuthEmail(params.userEmail || '');
  const assignedBiz = String(params.assignedBusinessId || '').trim();

  if (params.isStaffLocked && assignedBiz) {
    const res = await supaServiceRest(
      `/rest/v1/businesses?id=eq.${encodeURIComponent(assignedBiz)}&limit=1`
    );
    if (!res.ok) {
      return { ok: false, businesses: [], error: res.errorText };
    }
    return {
      ok: true,
      businesses: Array.isArray(res.data) ? (res.data as SupabaseBusinessRow[]) : [],
    };
  }

  if (!cleanEmail) {
    if (assignedBiz) {
      const res = await supaServiceRest(
        `/rest/v1/businesses?id=eq.${encodeURIComponent(assignedBiz)}&limit=1`
      );
      return {
        ok: res.ok,
        businesses: res.ok && Array.isArray(res.data) ? (res.data as SupabaseBusinessRow[]) : [],
        error: res.errorText,
      };
    }
    return { ok: true, businesses: [] };
  }

  // Primary: strict PostgreSQL RPC get_authorized_businesses(p_user_email)
  const rpcRes = await supaServiceRest('/rest/v1/rpc/get_authorized_businesses', {
    method: 'POST',
    body: JSON.stringify({ p_user_email: cleanEmail }),
  });
  if (rpcRes.ok && Array.isArray(rpcRes.data)) {
    return { ok: true, businesses: rpcRes.data as SupabaseBusinessRow[] };
  }

  // Fallback: strictly scoped owner_email query (NEVER queries all businesses)
  const ownerRes = await supaServiceRest(
    `/rest/v1/businesses?owner_email=ilike.${encodeURIComponent(cleanEmail)}&limit=25`
  );
  if (ownerRes.ok && Array.isArray(ownerRes.data)) {
    const list = [...(ownerRes.data as SupabaseBusinessRow[])];
    if (assignedBiz && !list.some((b) => b.id === assignedBiz)) {
      const assignedRes = await supaServiceRest(
        `/rest/v1/businesses?id=eq.${encodeURIComponent(assignedBiz)}&limit=1`
      );
      if (assignedRes.ok && Array.isArray(assignedRes.data)) {
        list.push(...(assignedRes.data as SupabaseBusinessRow[]));
      }
    }
    return { ok: true, businesses: list };
  }

  return { ok: false, businesses: [], error: ownerRes.errorText || rpcRes.errorText };
}

export interface ServerPosSalePayload {
  p_sale_id: string;
  p_business_id: string;
  p_branch_id: string;
  p_cashier_email: string;
  p_total_amount: number;
  p_payment_method: string;
  p_items: Array<{ product_id: string; qty: number; unit_price: number }>;
}

export async function recordPosSaleInSupabase(payload: ServerPosSalePayload): Promise<{
  ok: boolean;
  idempotentDuplicate?: boolean;
  error?: string;
}> {
  if (!payload?.p_sale_id || !payload?.p_business_id) {
    return { ok: false, error: 'p_sale_id and p_business_id are required.' };
  }

  // Primary: atomic PostgreSQL RPC record_pos_sale
  const rpcRes = await supaServiceRest('/rest/v1/rpc/record_pos_sale', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (rpcRes.ok) {
    const data = rpcRes.data as { idempotent_duplicate?: boolean } | null;
    return { ok: true, idempotentDuplicate: Boolean(data?.idempotent_duplicate) };
  }

  // Fallback for databases without the RPC deployed yet: idempotent check + sale insert + stock deduction
  const existingCheck = await supaServiceRest(
    `/rest/v1/sales?id=eq.${encodeURIComponent(payload.p_sale_id)}&select=id&limit=1`
  );
  if (existingCheck.ok && Array.isArray(existingCheck.data) && existingCheck.data.length > 0) {
    return { ok: true, idempotentDuplicate: true };
  }

  const sanitizedSale = await sanitizeRowForSupabaseTable('sales', {
    id: payload.p_sale_id,
    business_id: payload.p_business_id,
    branch_id: payload.p_branch_id,
    cashier_email: payload.p_cashier_email,
    total_amount: payload.p_total_amount,
    payment_method: payload.p_payment_method,
    items: payload.p_items,
  });

  const saleInsert = await supaServiceRest('/rest/v1/sales', {
    method: 'POST',
    prefer: 'resolution=ignore-duplicates',
    body: JSON.stringify(sanitizedSale),
  });
  if (!saleInsert.ok) {
    return { ok: false, error: saleInsert.errorText || rpcRes.errorText || 'Failed to record sale' };
  }

  const items = Array.isArray(payload.p_items) ? payload.p_items : [];
  for (const item of items) {
    const qty = Math.max(0, Math.round(Number(item.qty) || 0));
    if (!item.product_id || qty <= 0) continue;
    const prodRes = await supaServiceRest(
      `/rest/v1/products?id=eq.${encodeURIComponent(item.product_id)}&business_id=eq.${encodeURIComponent(payload.p_business_id)}&limit=1`
    );
    if (prodRes.ok && Array.isArray(prodRes.data) && prodRes.data[0]) {
      const prod = prodRes.data[0] as { stock_qty?: number };
      const beforeQty = Number(prod.stock_qty) || 0;
      const afterQty = Math.max(0, beforeQty - qty);
      await supaServiceRest(
        `/rest/v1/products?id=eq.${encodeURIComponent(item.product_id)}&business_id=eq.${encodeURIComponent(payload.p_business_id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ stock_qty: afterQty, updated_at: new Date().toISOString() }),
        }
      );
      const ledgerRow = await sanitizeRowForSupabaseTable('stock_ledger', {
        id: `sale-led-${payload.p_sale_id}-${item.product_id}`,
        business_id: payload.p_business_id,
        branch_id: payload.p_branch_id,
        product_id: item.product_id,
        delta_qty: -qty,
        before_qty: beforeQty,
        after_qty: afterQty,
        reason: 'POS Sale',
        reference_id: payload.p_sale_id,
      });
      await supaServiceRest('/rest/v1/stock_ledger', {
        method: 'POST',
        prefer: 'resolution=ignore-duplicates',
        body: JSON.stringify(ledgerRow),
      });
    }
  }

  return { ok: true, idempotentDuplicate: false };
}

