import fs from 'fs';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import * as dotenv from 'dotenv';
import { Server as SocketIOServer } from 'socket.io';
import type { AuthRequest } from './src/middleware/auth.ts';
import {
  computeWebhookHmacSha512,
  mbiteEscrowEngine,
} from './src/services/mbiteEscrowWebhookEngine.ts';
import { mbitePspVault } from './src/services/mbitePspSecretVault.ts';
import { MbiteMerchantGatewayVaultService } from './src/services/mbiteMerchantGatewayVault.ts';
import { resolveNigerianNubanAccount } from './src/services/mbiteNubanResolverService.ts';
import { NIGERIAN_CBN_BANKS } from './src/utils/mbiteNubanPayoutLogic.ts';
import { getServerSupabaseEnvStatus, resolveServerSupabaseEnv } from './src/utils/supabase/server.ts';
import { supabaseSessionRefreshMiddleware } from './src/utils/supabase/middleware.ts';
import { isValidSupabaseApiUrl } from './src/lib/supabase.ts';
import {
  ALLOWED_SYNC_TABLES,
  authenticateCloudAppUser,
  authenticateCloudStaffPin,
  queryAppUsersByIdentifier,
  sanitizeAppUserForClient,
  sanitizeRowForSupabaseTable,
  seedMasterSuperAdminInSupabase,
  supaServiceRest,
  upsertAppUserInSupabase,
  type AllowedSyncTable,
  type SupabaseAppUserRow,
} from './src/services/serverCloudProxy.ts';
import { normalizeAuthEmail, verifyPasswordSalted } from './src/utils/authPersistenceLogic.ts';
import {
  getOrCreateUser,
  getPaySyncCoreSnapshot,
  createShiftSessionRecord,
  closeShiftSessionRecord,
  createInvoiceWithPaymentLeg,
  getRegisteredBankAccountsRecord,
  createRegisteredBankAccountRecord,
  toggleRegisteredBankAccountActiveRecord,
  deleteRegisteredBankAccountRecord,
  getMerchantSettlementAccountsRecord,
  createMerchantSettlementAccountRecord,
  setPrimaryMerchantSettlementAccountRecord,
  deleteMerchantSettlementAccountRecord,
  createOrGetCustomerRecord,
  updateCustomerLoyaltyCheckoutRecord,
  createLoyaltyCampaignRecord,
  updateLoyaltyCampaignStatusRecord,
  createGiftCardRecord,
  redeemGiftCardRecord,
  createAIAutopilotInsightRecord,
  markAIAutopilotInsightReadRecord,
  updateOrganizationBusinessTypeRecord,
  createBranchRecord,
  updateBranchRecord,
  deleteBranchRecord,
  createProductCategoryRecord,
  createBrandTypeRecord,
  bulkUpsertInventoryItemsRecord,
  getSalesAgentPortalSnapshot,
  createOrUpdateSalesAgentRecord,
  updateSalesAgentBankDetailsRecord,
  createAgentLeadLogRecord,
  createAgentCommissionRecord,
  markAgentCommissionsPaidRecord,
  purgeAllDatabaseTablesRecord,
} from './src/db/users.ts';

dotenv.config({ path: '.env.local' });
dotenv.config();

// Ensure non-empty Supabase credentials from .env are not masked by empty .env.local entries,
// and replace stale non-Supabase VITE_SUPABASE_URL values (e.g. *.vercel.app) before Vite middleware boots.
(() => {
  const parsedMerged: Record<string, string> = {};
  for (const fileName of ['.env', '.env.local']) {
    try {
      if (fs.existsSync(fileName)) {
        const parsed = dotenv.parse(fs.readFileSync(fileName));
        for (const [k, v] of Object.entries(parsed)) {
          if (String(v || '').trim()) {
            parsedMerged[k] = String(v).trim();
          }
        }
      }
    } catch {
      // ignore missing/unreadable env file
    }
  }
  const supaKeys = [
    'SUPABASE_URL',
    'SUPABASE_PUBLISHABLE_KEY',
    'SUPABASE_SECRET_KEY',
    'SUPABASE_JWKS_URL',
    'NEXT_PUBLIC_SUPABASE_URL',
    'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
    'VITE_SUPABASE_URL',
    'VITE_SUPABASE_ANON_KEY',
  ];
  for (const key of supaKeys) {
    const fileVal = parsedMerged[key] || '';
    const currentVal = String(process.env[key] || '').trim();
    const needsUrlFix = key.endsWith('_URL') && currentVal && !isValidSupabaseApiUrl(currentVal);
    if ((!currentVal || needsUrlFix) && fileVal) {
      if (!key.endsWith('_URL') || isValidSupabaseApiUrl(fileVal)) {
        process.env[key] = fileVal;
      }
    }
  }
  if (!isValidSupabaseApiUrl(process.env.VITE_SUPABASE_URL || '')) {
    const validFallback =
      [
        process.env.NEXT_PUBLIC_SUPABASE_URL,
        process.env.SUPABASE_URL,
        parsedMerged.VITE_SUPABASE_URL,
        parsedMerged.NEXT_PUBLIC_SUPABASE_URL,
        parsedMerged.SUPABASE_URL,
      ].filter((u): u is string => Boolean(u)).find((u) => isValidSupabaseApiUrl(u)) || '';
    if (validFallback) {
      process.env.VITE_SUPABASE_URL = validFallback;
    }
  }
})();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  app.use(supabaseSessionRefreshMiddleware);
  const server = http.createServer(app);
  const io = new SocketIOServer(server, {
    cors: { origin: '*' },
  });

  const PORT = Number(process.env.PORT) || 3000;

  // Bind live Vault PIN_PEPPER resolver into the 4-digit delivery PIN engine
  mbiteEscrowEngine.setPinPepperResolver(
    () => mbitePspVault.resolveServerSecret('PIN_PEPPER').value
  );

  app.get('/api/health', (_req, res) => {
    res.status(200).json({
      ok: true,
      status: 'healthy',
      supabase: getServerSupabaseEnvStatus(),
    });
  });

  app.use(
    express.json({
      limit: '15mb',
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: Buffer }).rawBody = Buffer.from(buf);
      },
    })
  );

  // ============================================================================
  // SUPABASE CLOUD AUTH & RLS-SAFE SERVER PROXY (/api/cloud/*)
  // Uses SUPABASE_SECRET_KEY strictly server-side (never returned to browser).
  // ============================================================================
  app.post('/api/cloud/auth/login', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const { identifier, password, allowPinFallback } = req.body || {};
      const result = await authenticateCloudAppUser({
        identifier: String(identifier || ''),
        password: String(password || ''),
        allowPinFallback: allowPinFallback !== false,
      });
      if (!result.ok) {
        return res.status(result.errorCode === 'INCORRECT_PASSWORD' ? 401 : 404).json(result);
      }
      return res.status(200).json(result);
    } catch (err: any) {
      return res.status(500).json({
        ok: false,
        errorCode: 'USER_NOT_FOUND',
        error: err?.message || 'Cloud login failed',
      });
    }
  });

  app.post('/api/cloud/auth/pin-login', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const { identifier, pin, branchId } = req.body || {};
      const result = await authenticateCloudStaffPin({
        identifier: String(identifier || ''),
        pin: String(pin || ''),
        branchId: branchId ? String(branchId) : undefined,
      });
      if (!result.ok) {
        return res.status(result.errorCode === 'INCORRECT_PASSWORD' ? 401 : 404).json(result);
      }
      return res.status(200).json(result);
    } catch (err: any) {
      return res.status(500).json({
        ok: false,
        errorCode: 'USER_NOT_FOUND',
        error: err?.message || 'Cloud PIN login failed',
      });
    }
  });

  app.post('/api/cloud/auth/upsert-user', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const { user, business } = req.body || {};
      if (!user || !user.email) {
        return res.status(400).json({ ok: false, error: 'user.email is required' });
      }
      const userRes = await upsertAppUserInSupabase(user);
      let businessOk = true;
      let businessError: string | undefined;
      if (business && business.id) {
        const sanitizedBiz = await sanitizeRowForSupabaseTable('businesses', business);
        const bizWrite = await supaServiceRest('/rest/v1/businesses', {
          method: 'POST',
          prefer: 'resolution=merge-duplicates,return=representation',
          body: JSON.stringify(sanitizedBiz),
        });
        businessOk = bizWrite.ok;
        businessError = bizWrite.errorText;
      }
      return res.status(userRes.ok ? 200 : 400).json({
        ok: userRes.ok,
        syncedToCloud: userRes.ok && businessOk,
        user: userRes.user,
        error: userRes.error || businessError,
      });
    } catch (err: any) {
      return res.status(500).json({ ok: false, syncedToCloud: false, error: err?.message || 'Upsert failed' });
    }
  });

  app.post('/api/cloud/auth/check-exists', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const normalized = normalizeAuthEmail(String(req.body?.email || ''));
      if (!normalized || !normalized.includes('@')) {
        return res.status(200).json({ ok: true, exists: false });
      }
      const rows = await queryAppUsersByIdentifier(normalized);
      return res.status(200).json({
        ok: true,
        exists: rows.length > 0,
        user: rows[0] ? sanitizeAppUserForClient(rows[0]) : null,
      });
    } catch {
      return res.status(200).json({ ok: false, exists: false });
    }
  });

  app.post('/api/cloud/auth/reset-password', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const { email, newPasswordHash } = req.body || {};
      const normalized = normalizeAuthEmail(String(email || ''));
      if (!normalized || !newPasswordHash) {
        return res.status(400).json({ ok: false, error: 'email and newPasswordHash are required' });
      }
      const existing = await queryAppUsersByIdentifier(normalized);
      if (existing.length === 0) {
        return res.status(404).json({ ok: false, error: 'No account found with this email.' });
      }
      const updated = await upsertAppUserInSupabase({
        id: existing[0].id,
        email: existing[0].email,
        full_name: existing[0].full_name,
        business_id: existing[0].business_id,
        branch_id: existing[0].branch_id || 'main',
        role: existing[0].role,
        password_hash: String(newPasswordHash),
        status: existing[0].status || 'ACTIVE',
      });
      return res.status(updated.ok ? 200 : 500).json({
        ok: updated.ok,
        user: updated.user,
        error: updated.error,
      });
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || 'Password reset failed' });
    }
  });

  app.get('/api/cloud/auth/admins', async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      await seedMasterSuperAdminInSupabase();
      const rowsRes = await supaServiceRest(
        '/rest/v1/app_users?role=in.(MASTER_SUPER_ADMIN,SUPER_ADMIN,OPERATIONS_DISPUTES,MERCHANT_ONBOARDING,FINANCE_TREASURY)&limit=100'
      );
      const admins =
        rowsRes.ok && Array.isArray(rowsRes.data)
          ? (rowsRes.data as SupabaseAppUserRow[]).map(sanitizeAppUserForClient)
          : [];
      return res.status(200).json({ ok: true, admins });
    } catch {
      return res.status(200).json({ ok: false, admins: [] });
    }
  });

  app.post('/api/cloud/auth/admins/seed', async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const master = await seedMasterSuperAdminInSupabase();
      return res.status(200).json({ ok: Boolean(master), master });
    } catch {
      return res.status(200).json({ ok: false, master: null });
    }
  });

  app.post('/api/cloud/auth/admin-login', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const normalized = normalizeAuthEmail(String(req.body?.email || ''));
      const password = String(req.body?.password || '');
      if (!normalized || !password) {
        return res.status(400).json({ ok: false, error: 'Email and password are required.' });
      }
      await seedMasterSuperAdminInSupabase();
      const rows = await queryAppUsersByIdentifier(normalized);
      const adminRow = rows.find((r) => {
        const upper = String(r.role || '').toUpperCase();
        return (
          upper === 'MASTER_SUPER_ADMIN' ||
          upper === 'SUPER_ADMIN' ||
          upper === 'OPERATIONS_DISPUTES' ||
          upper === 'MERCHANT_ONBOARDING' ||
          upper === 'FINANCE_TREASURY'
        );
      });
      if (!adminRow) {
        return res.status(404).json({ ok: false, notFoundInCloud: true });
      }
      if (String(adminRow.status || 'ACTIVE').toUpperCase() === 'SUSPENDED') {
        return res.status(403).json({
          ok: false,
          error: 'Account suspended. Contact the Master Super Admin.',
        });
      }
      const valid = await verifyPasswordSalted(password, adminRow.password_hash);
      if (!valid) {
        return res.status(401).json({
          ok: false,
          error:
            'Incorrect Team HQ password. Check your password or use Forgot password? with Master Recovery.',
        });
      }
      return res.status(200).json({
        ok: true,
        admin: sanitizeAppUserForClient(adminRow),
      });
    } catch {
      return res.status(500).json({ ok: false, error: 'Team HQ verification failed.' });
    }
  });

  app.get('/api/cloud/auth/staff', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const businessId = String(req.query.businessId || '').trim();
      if (!businessId) {
        return res.status(200).json({ ok: true, staff: [], business: null });
      }
      const [staffRes, bizRes] = await Promise.all([
        supaServiceRest(
          `/rest/v1/app_users?business_id=eq.${encodeURIComponent(businessId)}&limit=200`
        ),
        supaServiceRest(
          `/rest/v1/businesses?id=eq.${encodeURIComponent(businessId)}&limit=1`
        ),
      ]);
      const staff =
        staffRes.ok && Array.isArray(staffRes.data)
          ? (staffRes.data as SupabaseAppUserRow[]).map(sanitizeAppUserForClient)
          : [];
      const business =
        bizRes.ok && Array.isArray(bizRes.data) && bizRes.data[0] ? bizRes.data[0] : null;
      return res.status(200).json({ ok: true, staff, business });
    } catch {
      return res.status(200).json({ ok: false, staff: [], business: null });
    }
  });

  app.post('/api/cloud/sync/upsert', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const table = String(req.body?.table || '') as AllowedSyncTable;
      if (!ALLOWED_SYNC_TABLES.includes(table)) {
        return res.status(400).json({ ok: false, error: `Unsupported table: ${table}` });
      }
      const rawInput = Array.isArray(req.body?.rows)
        ? req.body.rows
        : req.body?.row
        ? [req.body.row]
        : [];
      if (rawInput.length === 0) {
        return res.status(200).json({ ok: true, count: 0 });
      }
      const sanitizedRows = await Promise.all(
        rawInput.map((r: Record<string, unknown>) => sanitizeRowForSupabaseTable(table, r || {}))
      );
      const writeRes = await supaServiceRest(`/rest/v1/${table}`, {
        method: 'POST',
        prefer: 'resolution=merge-duplicates',
        body: JSON.stringify(sanitizedRows.length === 1 ? sanitizedRows[0] : sanitizedRows),
      });
      if (!writeRes.ok) {
        return res.status(writeRes.status || 400).json({
          ok: false,
          error: writeRes.errorText || `Sync failed (${writeRes.status})`,
        });
      }
      return res.status(200).json({ ok: true, count: sanitizedRows.length });
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || 'Cloud sync failed' });
    }
  });

  app.get('/api/cloud/sync/pull', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const table = String(req.query.table || '') as AllowedSyncTable;
      if (!ALLOWED_SYNC_TABLES.includes(table)) {
        return res.status(400).json({ ok: false, error: `Unsupported table: ${table}`, rows: [] });
      }
      const businessId = String(req.query.businessId || '').trim();
      const limit = Math.min(500, Math.max(1, Number(req.query.limit) || 250));
      const filter = businessId
        ? table === 'businesses'
          ? `id=eq.${encodeURIComponent(businessId)}&`
          : `business_id=eq.${encodeURIComponent(businessId)}&`
        : '';
      const readRes = await supaServiceRest(`/rest/v1/${table}?${filter}limit=${limit}`);
      if (!readRes.ok || !Array.isArray(readRes.data)) {
        return res.status(200).json({ ok: false, rows: [], error: readRes.errorText });
      }
      return res.status(200).json({ ok: true, rows: readRes.data });
    } catch {
      return res.status(200).json({ ok: false, rows: [] });
    }
  });

  app.post('/api/cloud/businesses/authorized', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const { getAuthorizedBusinessesFromSupabase } = await import('./src/services/serverCloudProxy.ts');
      const result = await getAuthorizedBusinessesFromSupabase({
        userEmail: req.body?.userEmail,
        assignedBusinessId: req.body?.assignedBusinessId,
        isStaffLocked: Boolean(req.body?.isStaffLocked),
      });
      return res.status(result.ok ? 200 : 400).json(result);
    } catch (err: any) {
      return res.status(500).json({ ok: false, businesses: [], error: err?.message || 'Authorized business lookup failed' });
    }
  });

  app.post('/api/cloud/sales/record', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const { recordPosSaleInSupabase } = await import('./src/services/serverCloudProxy.ts');
      const result = await recordPosSaleInSupabase(req.body || {});
      return res.status(result.ok ? 200 : 400).json(result);
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || 'Atomic sale record failed' });
    }
  });

  // Real-Time Socket.io Connection & Subscriptions
  io.on('connection', (socket) => {
    socket.join('ledger:global');

    socket.on('subscribe:branch', (branchId: string) => {
      socket.join(`branch:${branchId}`);
    });
  });

  // 1. Firebase Auth User Synchronization to PostgreSQL
  app.post(
    '/api/auth/sync',
    async (req, res, next) => {
      try {
        const { requireAuth } = await import('./src/middleware/auth.ts');
        return requireAuth(req as AuthRequest, res, next);
      } catch (err) {
        return next(err);
      }
    },
    async (req: AuthRequest, res) => {
      try {
        const uid = req.user?.uid;
        const email = req.user?.email || 'merchant@paysyncos.africa';
        const name = String(req.user?.app_metadata?.full_name || req.user?.email?.split('@')[0] || 'Merchant');
        if (!uid) {
          return res.status(400).json({ error: 'Invalid user UID in token' });
        }
        const dbUser = await getOrCreateUser(uid, email, name);
        res.json({ user: dbUser });
      } catch (error: any) {
        console.error('Failed to sync authenticated user:', error);
        res.status(500).json({ error: error.message || 'Failed to sync user' });
      }
    }
  );

  // 2. Fetch Core PaySyncOS Database Snapshot
  app.get('/api/core-snapshot', async (_req, res) => {
    try {
      const snapshot = await getPaySyncCoreSnapshot();
      res.json(snapshot);
    } catch (error: any) {
      console.error('Failed to load core snapshot:', error);
      res.status(500).json({ error: error.message || 'Failed to load core snapshot' });
    }
  });

  // 3. Start Cashier Shift Session (Mandatory Float + Bank Vault Account + Physical Terminal Binding)
  app.post('/api/shifts/start', async (req, res) => {
    try {
      const { cashierId, branchId, startingFloat, assignedBankAccountId, terminalIdentifier } = req.body;
      const record = await createShiftSessionRecord({
        cashierId: cashierId || '33333333-3333-4333-8333-333333333303',
        branchId: branchId || '22222222-2222-4222-8222-222222222201',
        startingFloat: String(startingFloat ?? '10000'),
        assignedBankAccountId: assignedBankAccountId || null,
        terminalIdentifier: terminalIdentifier || 'Moniepoint Terminal #1',
      });
      io.to('ledger:global').emit('shift:started', record);
      res.json({ shift: record });
    } catch (error: any) {
      console.error('Failed to start shift session:', error);
      res.status(500).json({ error: error.message || 'Failed to start shift session' });
    }
  });

  // 4. Close Cashier Shift Session (Physical Cash Count Reconciliation)
  app.post('/api/shifts/close', async (req, res) => {
    try {
      const { shiftId, closingCashCounted } = req.body;
      const record = await closeShiftSessionRecord({
        shiftId: shiftId || '55555555-5555-4555-8555-555555555501',
        closingCashCounted: String(closingCashCounted ?? '0'),
      });
      io.to('ledger:global').emit('shift:closed', record);
      res.json({ shift: record });
    } catch (error: any) {
      console.error('Failed to close shift session:', error);
      res.status(500).json({ error: error.message || 'Failed to close shift session' });
    }
  });

  // 5. Record POS Invoice & Verified Payment Leg + Line Items (with Serial/IMEI binding)
  app.post('/api/invoices', async (req, res) => {
    try {
      const {
        branchId,
        invoiceNumber,
        cashierId,
        totalGrossAmount,
        orderType,
        paymentMethod,
        provider,
        referenceOrRrn,
        verified,
        lineItems,
      } = req.body;

      const normalizedOrderType: 'retail' | 'dine_in' | 'takeaway' =
        orderType === 'dine_in' || orderType === 'takeaway' ? orderType : 'retail';

      const normalizedMethod: 'cash' | 'bank_transfer' | 'momo' =
        paymentMethod === 'cash'
          ? 'cash'
          : paymentMethod === 'momo' ||
              String(paymentMethod).includes('momo') ||
              String(paymentMethod).includes('mpesa') ||
              String(paymentMethod).includes('airtel') ||
              String(paymentMethod).includes('telecel')
            ? 'momo'
            : 'bank_transfer';

      const created = await createInvoiceWithPaymentLeg({
        branchId: branchId || '22222222-2222-4222-8222-222222222201',
        invoiceNumber: invoiceNumber || `INV-PS-${Date.now().toString().slice(-6)}`,
        cashierId: cashierId || '33333333-3333-4333-8333-333333333303',
        totalGrossAmount: String(totalGrossAmount ?? '0'),
        orderType: normalizedOrderType,
        paymentMethod: normalizedMethod,
        provider: provider || 'Moniepoint Terminal #1',
        referenceOrRrn: referenceOrRrn || `REF-${Date.now()}`,
        verified: verified !== false,
        lineItems,
      });

      res.json(created);
    } catch (error: any) {
      console.error('Failed to create invoice:', error);
      res.status(500).json({ error: error.message || 'Failed to create invoice' });
    }
  });

  // 6. REGISTERED BANK ACCOUNTS (THE VAULT) ENDPOINTS
  app.get('/api/registered-bank-accounts', async (req, res) => {
    try {
      const branchId = req.query.branchId as string | undefined;
      const accounts = await getRegisteredBankAccountsRecord(branchId);
      res.json({ success: true, accounts });
    } catch (error: any) {
      console.error('Error fetching registered bank accounts:', error);
      res.status(500).json({ error: error.message || 'Failed to fetch registered bank accounts' });
    }
  });

  app.post('/api/registered-bank-accounts', async (req, res) => {
    try {
      const { orgId, branchId, bankName, accountNumber, accountName, isActive } = req.body;
      if (!bankName || !accountNumber || !accountName) {
        return res.status(400).json({ error: 'Bank name, account number, and account name are required' });
      }
      const created = await createRegisteredBankAccountRecord({
        orgId,
        branchId,
        bankName,
        accountNumber,
        accountName,
        isActive,
      });
      io.to('ledger:global').emit('registered-bank-account:created', created);
      res.json({ success: true, account: created });
    } catch (error: any) {
      console.error('Error creating registered bank account:', error);
      res.status(500).json({ error: error.message || 'Failed to create registered bank account' });
    }
  });

  app.patch('/api/registered-bank-accounts/:id/active', async (req, res) => {
    try {
      const { id } = req.params;
      const { isActive } = req.body;
      const updated = await toggleRegisteredBankAccountActiveRecord(id, Boolean(isActive));
      io.to('ledger:global').emit('registered-bank-account:updated', updated);
      res.json({ success: true, account: updated });
    } catch (error: any) {
      console.error('Error toggling registered bank account:', error);
      res.status(500).json({ error: error.message || 'Failed to update account status' });
    }
  });

  app.delete('/api/registered-bank-accounts/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const deleted = await deleteRegisteredBankAccountRecord(id);
      io.to('ledger:global').emit('registered-bank-account:deleted', { id });
      res.json({ success: true, account: deleted });
    } catch (error: any) {
      console.error('Error deleting registered bank account:', error);
      res.status(500).json({ error: error.message || 'Failed to delete registered bank account' });
    }
  });

  // 7. CUSTOMERS & LOYALTY POINTS ENDPOINTS
  app.post('/api/customers', async (req, res) => {
    try {
      const { orgId, fullName, phoneNumber, email } = req.body;
      if (!fullName || !phoneNumber) {
        return res.status(400).json({ error: 'Full name and phone number are required' });
      }
      const customer = await createOrGetCustomerRecord({
        orgId,
        fullName,
        phoneNumber,
        email,
      });
      res.json({ success: true, customer });
    } catch (error: any) {
      console.error('Error creating customer:', error);
      res.status(500).json({ error: error.message || 'Failed to register customer' });
    }
  });

  app.post('/api/customers/checkout-loyalty', async (req, res) => {
    try {
      const { customerId, phoneNumber, pointsEarned, pointsRedeemed, amountSpent, campaignId, discountGranted } = req.body;
      const updatedCustomer = await updateCustomerLoyaltyCheckoutRecord({
        customerId,
        phoneNumber,
        pointsEarned: Number(pointsEarned || 0),
        pointsRedeemed: Number(pointsRedeemed || 0),
        amountSpent: Number(amountSpent || 0),
        campaignId,
        discountGranted: Number(discountGranted || 0),
      });
      res.json({ success: true, customer: updatedCustomer });
    } catch (error: any) {
      console.error('Error updating customer loyalty on checkout:', error);
      res.status(500).json({ error: error.message || 'Failed to update loyalty balance' });
    }
  });

  // 8. LOYALTY CAMPAIGNS & GIFT CARDS ENDPOINTS
  app.post('/api/campaigns', async (req, res) => {
    try {
      const { orgId, campaignName, campaignType, budgetAllocated, rewardValue } = req.body;
      if (!campaignName || !campaignType) {
        return res.status(400).json({ error: 'Campaign name and type are required' });
      }
      const campaign = await createLoyaltyCampaignRecord({
        orgId,
        campaignName,
        campaignType,
        budgetAllocated: Number(budgetAllocated || 50000),
        rewardValue: Number(rewardValue || 10),
      });
      res.json({ success: true, campaign });
    } catch (error: any) {
      console.error('Error creating campaign:', error);
      res.status(500).json({ error: error.message || 'Failed to create campaign' });
    }
  });

  app.patch('/api/campaigns/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const { status, additionalBudget } = req.body;
      const campaign = await updateLoyaltyCampaignStatusRecord({
        campaignId: id,
        status,
        additionalBudget: additionalBudget ? Number(additionalBudget) : undefined,
      });
      res.json({ success: true, campaign });
    } catch (error: any) {
      console.error('Error updating campaign:', error);
      res.status(500).json({ error: error.message || 'Failed to update campaign' });
    }
  });

  app.post('/api/gift-cards', async (req, res) => {
    try {
      const { orgId, code, initialValue, expiresAt } = req.body;
      if (!code || !initialValue) {
        return res.status(400).json({ error: 'Gift card code and initial value are required' });
      }
      const giftCard = await createGiftCardRecord({
        orgId,
        code,
        initialValue: Number(initialValue),
        expiresAt,
      });
      res.json({ success: true, giftCard });
    } catch (error: any) {
      console.error('Error creating gift card:', error);
      res.status(500).json({ error: error.message || 'Failed to create gift card' });
    }
  });

  app.post('/api/gift-cards/redeem', async (req, res) => {
    try {
      const { code, amountToDeduct } = req.body;
      if (!code) {
        return res.status(400).json({ error: 'Gift card code is required' });
      }
      const result = await redeemGiftCardRecord({
        code,
        amountToDeduct: Number(amountToDeduct || 0),
      });
      res.json({ success: true, ...result });
    } catch (error: any) {
      console.error('Error redeeming gift card:', error);
      res.status(400).json({ error: error.message || 'Failed to redeem gift card' });
    }
  });

  // 9. AI AUTOPILOT WATCHTOWER INSIGHTS ENDPOINTS
  app.post('/api/ai-sentinel/insights', async (req, res) => {
    try {
      const { orgId, insightType, severity, message } = req.body;
      const insight = await createAIAutopilotInsightRecord({
        orgId,
        insightType: insightType || 'campaign_budget',
        severity: severity || 'info',
        message: message || 'AI Autopilot diagnostic scan complete.',
      });
      res.json({ success: true, insight });
    } catch (error: any) {
      console.error('Error creating AI insight:', error);
      res.status(500).json({ error: error.message || 'Failed to create AI insight' });
    }
  });

  app.patch('/api/ai-sentinel/insights/:id/read', async (req, res) => {
    try {
      const { id } = req.params;
      const insight = await markAIAutopilotInsightReadRecord(id);
      res.json({ success: true, insight });
    } catch (error: any) {
      console.error('Error marking AI insight read:', error);
      res.status(500).json({ error: error.message || 'Failed to mark AI insight read' });
    }
  });

  // 10. MULTI-VERTICAL ORGANIZATION, BRANCH MANAGEMENT & CSV INVENTORY ENDPOINTS
  app.patch('/api/organizations/business-type', async (req, res) => {
    try {
      const { orgId, businessType, businessName } = req.body;
      const updated = await updateOrganizationBusinessTypeRecord({
        orgId,
        businessType: businessType || 'supermarket',
        businessName,
      });
      res.json({ success: true, organization: updated });
    } catch (error: any) {
      console.error('Error updating business type:', error);
      res.status(500).json({ error: error.message || 'Failed to update business vertical' });
    }
  });

  app.post('/api/branches', async (req, res) => {
    try {
      const { orgId, branchName, locationAddress, managerName, managerPhone, managerEmail, isActive } = req.body;
      if (!branchName || !locationAddress || !managerName || !managerPhone) {
        return res.status(400).json({
          error: 'Branch name, location address, manager name, and manager phone are required',
        });
      }
      const created = await createBranchRecord({
        orgId,
        branchName,
        locationAddress,
        managerName,
        managerPhone,
        managerEmail,
        isActive,
      });
      res.json({ success: true, branch: created });
    } catch (error: any) {
      console.error('Error creating branch:', error);
      res.status(500).json({ error: error.message || 'Failed to create branch' });
    }
  });

  app.patch('/api/branches/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const { branchName, locationAddress, managerName, managerPhone, managerEmail, isActive } = req.body;
      const updated = await updateBranchRecord(id, {
        branchName,
        locationAddress,
        managerName,
        managerPhone,
        managerEmail,
        isActive,
      });
      res.json({ success: true, branch: updated });
    } catch (error: any) {
      console.error('Error updating branch:', error);
      res.status(500).json({ error: error.message || 'Failed to update branch' });
    }
  });

  app.delete('/api/branches/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const deleted = await deleteBranchRecord(id);
      res.json({ success: true, branch: deleted });
    } catch (error: any) {
      console.error('Error deleting branch:', error);
      res.status(500).json({ error: error.message || 'Failed to delete branch' });
    }
  });

  app.post('/api/inventory/categories', async (req, res) => {
    try {
      const { orgId, categoryName, businessType } = req.body;
      if (!categoryName) {
        return res.status(400).json({ error: 'Category name is required' });
      }
      const created = await createProductCategoryRecord({
        orgId,
        categoryName,
        businessType,
      });
      res.json({ success: true, category: created });
    } catch (error: any) {
      console.error('Error creating category:', error);
      res.status(500).json({ error: error.message || 'Failed to create category' });
    }
  });

  app.post('/api/inventory/brands', async (req, res) => {
    try {
      const { orgId, brandName, businessType } = req.body;
      if (!brandName) {
        return res.status(400).json({ error: 'Brand name is required' });
      }
      const created = await createBrandTypeRecord({
        orgId,
        brandName,
        businessType,
      });
      res.json({ success: true, brand: created });
    } catch (error: any) {
      console.error('Error creating brand:', error);
      res.status(500).json({ error: error.message || 'Failed to create brand' });
    }
  });

  app.post('/api/inventory/bulk-import', async (req, res) => {
    try {
      const { orgId, branchId, businessType, items } = req.body;
      if (!Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ error: 'Items array is required for bulk import' });
      }
      const imported = await bulkUpsertInventoryItemsRecord({
        orgId,
        branchId,
        businessType,
        items,
      });
      res.json({ success: true, count: imported.length, items: imported });
    } catch (error: any) {
      console.error('Error bulk importing inventory:', error);
      res.status(500).json({ error: error.message || 'Failed to bulk import inventory' });
    }
  });

  app.get('/api/settlement-accounts', async (req, res) => {
    try {
      const branchId = req.query.branchId as string | undefined;
      const accounts = await getMerchantSettlementAccountsRecord(branchId);
      res.json({ success: true, accounts });
    } catch (error: any) {
      console.error('Error fetching settlement accounts:', error);
      res.status(500).json({ error: error.message || 'Failed to fetch accounts' });
    }
  });

  app.post('/api/settlement-accounts', async (req, res) => {
    try {
      const { orgId, branchId, bankName, accountNumber, accountName, isPrimary } = req.body;
      if (!bankName || !accountNumber || !accountName) {
        return res.status(400).json({ error: 'Bank name, account number, and account name are required' });
      }

      const created = await createMerchantSettlementAccountRecord({
        orgId: orgId || '11111111-1111-4111-8111-111111111111',
        branchId: branchId || '22222222-2222-4222-8222-222222222201',
        bankName,
        accountNumber,
        accountName,
        isPrimary,
      });

      io.to(`branch:${branchId}`).emit('settlement-account:created', created);
      io.to('ledger:global').emit('settlement-account:created', created);
      res.json({ success: true, account: created });
    } catch (error: any) {
      console.error('Error creating settlement account:', error);
      res.status(500).json({ error: error.message || 'Failed to create settlement account' });
    }
  });

  app.patch('/api/settlement-accounts/:id/primary', async (req, res) => {
    try {
      const { id } = req.params;
      const { branchId } = req.body;
      const updated = await setPrimaryMerchantSettlementAccountRecord(id, branchId || '22222222-2222-4222-8222-222222222201');
      io.to('ledger:global').emit('settlement-account:updated', updated);
      res.json({ success: true, account: updated });
    } catch (error: any) {
      console.error('Error updating primary settlement account:', error);
      res.status(500).json({ error: error.message || 'Failed to update primary account' });
    }
  });

  app.delete('/api/settlement-accounts/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const deleted = await deleteMerchantSettlementAccountRecord(id);
      io.to('ledger:global').emit('settlement-account:deleted', { id });
      res.json({ success: true, account: deleted });
    } catch (error: any) {
      console.error('Error deleting settlement account:', error);
      res.status(500).json({ error: error.message || 'Failed to delete account' });
    }
  });

  // Lightweight Connectivity Heartbeat Ping for Dual-Layer Offline Detection
  app.get('/api/ping', (_req, res) => {
    res.json({ ok: true, timestamp: Date.now(), service: 'PaySyncOS_Cloud_Vault' });
  });

  // Idempotent FIFO Outbox Replay Endpoint
  const processedClientTxIds = new Set<string>();
  app.post('/api/offline-sync/replay', async (req, res) => {
    try {
      const { client_tx_id, sync_token_short, invoice_payload, line_items_payload } = req.body || {};
      if (!client_tx_id) {
        return res.status(400).json({ error: 'client_tx_id is required for idempotent replay' });
      }

      if (processedClientTxIds.has(client_tx_id)) {
        return res.json({
          success: true,
          idempotentDuplicate: true,
          client_tx_id,
          sync_token_short,
          status: 'synced',
        });
      }

      processedClientTxIds.add(client_tx_id);

      if (invoice_payload) {
        try {
          await createInvoiceWithPaymentLeg({
            branchId: invoice_payload.branch_id || '22222222-2222-4222-8222-222222222201',
            cashierId: invoice_payload.cashier_id || '33333333-3333-4333-8333-333333333303',
            invoiceNumber: invoice_payload.receipt_number || `SYNC-${Date.now()}`,
            totalGrossAmount: String(invoice_payload.total_amount || 0),
            orderType: 'retail',
            paymentMethod: invoice_payload.payment_method === 'cash' ? 'cash' : 'bank_transfer',
            provider: invoice_payload.assigned_bank_name || 'Offline Vault Sync',
            referenceOrRrn: client_tx_id,
            verified: true,
            lineItems: Array.isArray(line_items_payload)
              ? line_items_payload.map((li: any) => ({
                  itemName: String(li.item_name || 'POS Item'),
                  quantity: Number(li.quantity || 1),
                  unitPrice: Number(li.unit_price || 0),
                  lineTotal: Number(li.line_total || 0),
                  serialOrImeiNumber: li.serial_or_imei_number,
                }))
              : [],
          });
        } catch {
          // Non-blocking DB write
        }
      }

      res.json({
        success: true,
        idempotentDuplicate: false,
        client_tx_id,
        sync_token_short,
        status: 'synced',
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message || 'Offline replay failed' });
    }
  });

  // Sales Agent & Referral Partner Portal API Endpoints
  app.get('/api/agents/snapshot', async (_req, res) => {
    try {
      const snapshot = await getSalesAgentPortalSnapshot();
      res.json({ success: true, ...snapshot });
    } catch (error: any) {
      res.status(500).json({ error: error.message || 'Failed to load sales agents snapshot' });
    }
  });

  app.post('/api/agents', async (req, res) => {
    try {
      const agent = await createOrUpdateSalesAgentRecord(req.body || {});
      io.to('ledger:global').emit('agent:updated', agent);
      res.json({ success: true, agent });
    } catch (error: any) {
      res.status(500).json({ error: error.message || 'Failed to save sales agent' });
    }
  });

  app.patch('/api/agents/:id/bank', async (req, res) => {
    try {
      const updated = await updateSalesAgentBankDetailsRecord({
        agentId: req.params.id,
        bankName: req.body?.bankName || '',
        accountNumber: req.body?.accountNumber || '',
        accountName: req.body?.accountName || '',
        tier: req.body?.tier,
      });
      res.json({ success: true, agent: updated });
    } catch (error: any) {
      res.status(500).json({ error: error.message || 'Failed to update agent bank details' });
    }
  });

  app.post('/api/agents/leads', async (req, res) => {
    try {
      const lead = await createAgentLeadLogRecord(req.body || {});
      io.to('ledger:global').emit('agent:lead_logged', lead);
      res.json({ success: true, lead });
    } catch (error: any) {
      res.status(500).json({ error: error.message || 'Failed to log field lead' });
    }
  });

  app.post('/api/agents/commissions', async (req, res) => {
    try {
      const commission = await createAgentCommissionRecord(req.body || {});
      io.to('ledger:global').emit('agent:commission_created', commission);
      res.json({ success: true, commission });
    } catch (error: any) {
      res.status(500).json({ error: error.message || 'Failed to record agent commission' });
    }
  });

  app.post('/api/agents/commissions/payout-batch', async (req, res) => {
    try {
      const updated = await markAgentCommissionsPaidRecord(req.body?.commissionIds);
      io.to('ledger:global').emit('agent:payout_processed', updated);
      res.json({ success: true, updated });
    } catch (error: any) {
      res.status(500).json({ error: error.message || 'Failed to process batch payout' });
    }
  });

  // ============================================================================
  // MBITE DYNAMIC VIRTUAL ACCOUNT ESCROW, 4-DIGIT PIN & NO-APP RIDER DISPATCH API
  // ============================================================================

  // Register a dynamic virtual account checkout order on the server ledger
  app.post('/api/mbite/orders', (req, res) => {
    try {
      const body = req.body || {};
      if (!body.orderRef || !body.virtualAccountNumber) {
        return res.status(400).json({
          ok: false,
          error: 'orderRef and virtualAccountNumber are required.',
        });
      }
      const cleanVendorSlug = String(body.vendorSlug || '').trim();
      if (!cleanVendorSlug) {
        return res.status(400).json({
          ok: false,
          error: 'vendorSlug is required to register an order.',
        });
      }
      const order = mbiteEscrowEngine.registerOrder({
        id: body.id,
        orderRef: String(body.orderRef),
        vendorSlug: cleanVendorSlug,
        storeName: String(body.storeName || 'Mbite Merchant'),
        buyerName: String(body.buyerName || 'Mbite Buyer'),
        buyerPhone: String(body.buyerPhone || ''),
        deliveryAddress: String(body.deliveryAddress || ''),
        settlementCurrency: body.settlementCurrency || 'NGN',
        displayAmount: Number(body.displayAmount || 0),
        totalPayableKobo: Number(body.totalPayableKobo || 100),
        escrowPrincipalKobo: Number(body.escrowPrincipalKobo || body.totalPayableKobo || 100),
        escrowFeeKobo: Number(body.escrowFeeKobo || 0),
        virtualAccountNumber: String(body.virtualAccountNumber),
        virtualAccountBank: String(body.virtualAccountBank || 'Moniepoint Microfinance Bank'),
        virtualAccountExpiresAt: String(
          body.virtualAccountExpiresAt || new Date(Date.now() + 30 * 60 * 1000).toISOString()
        ),
        isGift: Boolean(body.isGift),
        payerName: body.payerName,
        payerContact: body.payerContact,
        recipientName: body.recipientName,
        recipientPhone: body.recipientPhone,
        recipientAddress: body.recipientAddress,
        giftNote: body.giftNote,
        pinRouting: body.pinRouting === 'payer' ? 'payer' : 'recipient',
      });
      return res.json({ ok: true, order });
    } catch (error: any) {
      return res.status(500).json({ ok: false, error: error.message || 'Failed to register order' });
    }
  });

  // ============================================================================
  // MERCHANT DIRECT CHECKOUT GATEWAY VAULT (WRITE-ONLY SECRETS, NON-SECRET SNAPSHOTS)
  // ============================================================================
  const merchantGatewayVault = new MbiteMerchantGatewayVaultService();

  app.get('/api/mbite/merchant-gateways/:storeSlug', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const snapshot = merchantGatewayVault.getPublicSnapshot(req.params.storeSlug);
    return res.status(200).json({ ok: true, config: snapshot });
  });

  app.post('/api/mbite/merchant-gateways/:storeSlug', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const result = merchantGatewayVault.upsertMerchantGatewayConfig(
      req.params.storeSlug,
      req.body || {}
    );
    if (!result.ok) {
      return res.status(result.statusCode).json({
        ok: false,
        error: result.error,
      });
    }
    return res.status(200).json({ ok: true, config: result.snapshot });
  });

  app.post('/api/mbite/webhooks/direct/:storeSlug/:gateway', (req, res) => {
    const cleanGateway = String(req.params.gateway || '').toLowerCase();
    const allowed = new Set(['paystack', 'monnify', 'flutterwave', 'stripe']);
    if (!allowed.has(cleanGateway)) {
      return res.status(400).json({ ok: false, error: 'Unsupported direct gateway webhook.' });
    }
    const body = req.body || {};
    return res.status(200).json({
      ok: true,
      mode: 'direct_settlement',
      escrowProtected: false,
      storeSlug: req.params.storeSlug,
      gateway: cleanGateway,
      reference: String(
        body.reference || body.data?.reference || body.eventData?.transactionReference || 'DIRECT-TX'
      ),
      receivedAt: new Date().toISOString(),
    });
  });

  // ============================================================================
  // NIGERIAN NUBAN ACCOUNT RESOLVER & CBN BANK DIRECTORY FOR SELLER PAYOUTS
  // ============================================================================
  app.get('/api/mbite/payouts/banks', (_req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=300');
    return res.status(200).json({
      ok: true,
      banks: NIGERIAN_CBN_BANKS,
    });
  });

  app.post('/api/mbite/payouts/resolve-nuban', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const body = req.body || {};
      const accountNumber = String(body.accountNumber || '').replace(/\D/g, '').slice(0, 10);
      const bankCode = String(body.bankCode || body.bankName || '').trim();
      const providerPreference =
        body.providerPreference === 'paystack' ||
        body.providerPreference === 'monnify' ||
        body.providerPreference === 'flutterwave'
          ? body.providerPreference
          : undefined;

      const resolved = await resolveNigerianNubanAccount({
        accountNumber,
        bankCode,
        providerPreference,
        resolveSecret: (keyName) => mbitePspVault.resolveServerSecret(keyName).value,
      });

      if (!resolved.ok) {
        return res.status(400).json(resolved);
      }

      return res.status(200).json(resolved);
    } catch (error: any) {
      return res.status(500).json({
        ok: false,
        error: error?.message || 'Unable to verify NUBAN account at this time.',
      });
    }
  });

  // ============================================================================
  // SUPER ADMIN PSP WEBHOOK RAILS & ZERO-READ ENCRYPTED SECRET VAULT API
  // ============================================================================

  // Public non-secret active PSP provider summary for storefront checkout routing
  app.get('/api/mbite/psp-config/public', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    return res.json({
      ok: true,
      ...mbitePspVault.getPublicActiveProviderSummary(),
    });
  });

  // Non-sensitive Vault lock/claim status (never returns any secrets or hashes)
  app.get('/api/admin/psp-secrets/auth-status', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    return res.json({
      ok: true,
      ...mbitePspVault.getAuthStatus(),
    });
  });

  // Unlock or one-time first-run claim for Super Admin Encrypted Secret Vault
  app.post('/api/admin/psp-secrets/unlock', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = req.body || {};
    const result = mbitePspVault.unlockOrClaimSuperAdminSession({
      passcode: String(body.passcode || ''),
      actorEmail: body.actorEmail ? String(body.actorEmail) : undefined,
      role: body.role === 'merchant' ? 'merchant' : 'super_admin',
    });

    if (!result.ok) {
      return res.status(result.statusCode).json({
        ok: false,
        error: result.error,
      });
    }

    return res.status(200).json({
      ok: true,
      token: result.token,
      expiresAt: result.expiresAt,
      actorEmail: result.actorEmail,
      claimed: result.claimed,
    });
  });

  // GET: Authenticated Super Admin Secret Health Check (NEVER returns raw secret values)
  app.get('/api/admin/psp-secrets', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const authCheck = mbitePspVault.verifySuperAdminBearerHeader(req.headers.authorization);
    if (!authCheck.ok) {
      return res.status(authCheck.statusCode).json({
        ok: false,
        error: authCheck.error,
      });
    }
    return res.status(200).json(mbitePspVault.getHealthSnapshot());
  });

  // POST: Authenticated Super Admin Write-Only Secret Rotation & Active Provider Switching
  app.post('/api/admin/psp-secrets', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const authCheck = mbitePspVault.verifySuperAdminBearerHeader(req.headers.authorization);
    if (!authCheck.ok || !authCheck.session) {
      return res.status(authCheck.statusCode).json({
        ok: false,
        error: authCheck.error,
      });
    }

    const body = req.body || {};
    const action = String(body.action || '');

    if (action === 'rotate_secret') {
      const result = mbitePspVault.rotateSecret({
        keyName: String(body.key_name || ''),
        secretValue: String(body.secret_value || ''),
        actorId: authCheck.session.actorId,
        actorLabel: authCheck.session.actorEmail,
      });
      if (!result.ok || !result.snapshot) {
        return res.status(result.statusCode).json({
          ok: false,
          error: result.error,
        });
      }
      return res.status(200).json(result.snapshot);
    }

    if (action === 'update_provider') {
      const result = mbitePspVault.updateProviderConfig({
        activeProvider: String(body.active_provider || ''),
        paystackPublicKey:
          body.paystack_public_key !== undefined
            ? String(body.paystack_public_key)
            : undefined,
        monnifyContractCode:
          body.monnify_contract_code !== undefined
            ? String(body.monnify_contract_code)
            : undefined,
        monnifyBaseUrl:
          body.monnify_base_url !== undefined ? String(body.monnify_base_url) : undefined,
        actorId: authCheck.session.actorId,
        actorLabel: authCheck.session.actorEmail,
      });
      if (!result.ok || !result.snapshot) {
        return res.status(result.statusCode).json({
          ok: false,
          error: result.error,
        });
      }
      io.to('ledger:global').emit(
        'mbite:psp_provider_updated',
        mbitePspVault.getPublicActiveProviderSummary()
      );
      return res.status(200).json(result.snapshot);
    }

    return res.status(400).json({
      ok: false,
      error: 'Unsupported action. Expected rotate_secret or update_provider.',
    });
  });

  const authorizeSuperAdminRequest = async (
    authHeader?: string
  ): Promise<{ ok: true; actorEmail: string } | { ok: false; statusCode: number; error: string }> => {
    const vaultAuth = mbitePspVault.verifySuperAdminBearerHeader(authHeader);
    if (vaultAuth.ok && vaultAuth.session) {
      return { ok: true, actorEmail: vaultAuth.session.actorEmail };
    }

    if (authHeader && authHeader.startsWith('Bearer ')) {
      const rawToken = authHeader.slice(7).trim();
      if (rawToken) {
        try {
          const supaEnv = resolveServerSupabaseEnv();
          if (supaEnv.supabaseUrl && supaEnv.publishableKey) {
            const { createClient: createSupaClient } = await import('@supabase/supabase-js');
            const supaClient = createSupaClient(supaEnv.supabaseUrl, supaEnv.publishableKey, {
              auth: { persistSession: false, autoRefreshToken: false },
            });
            const { data } = await supaClient.auth.getUser(rawToken);
            const email = (data?.user?.email || '').toLowerCase();
            if (
              email.endsWith('@mbiteos.com') ||
              email.endsWith('@paysyncos.com') ||
              email.endsWith('@mbite.store')
            ) {
              return { ok: true, actorEmail: email };
            }
          }
        } catch {
          // fall through to 401/403 response
        }
      }
    }

    return {
      ok: false,
      statusCode: vaultAuth.statusCode || 401,
      error: vaultAuth.error || 'Super Admin authorization required.',
    };
  };

  // POST: Super Admin Clean Production Wipe ("CLEAR" confirmation required)
  app.post('/api/admin/purge-sandbox-data', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const auth = await authorizeSuperAdminRequest(req.headers.authorization);
    if (!auth.ok) {
      return res.status(auth.statusCode).json({
        ok: false,
        error: auth.error,
      });
    }

    const confirmation = String(req.body?.confirmation || '').trim();
    if (confirmation !== 'CLEAR') {
      return res.status(400).json({
        ok: false,
        error: 'Confirmation phrase "CLEAR" is required to purge sandbox data.',
      });
    }

    mbiteEscrowEngine.purgeAllSandboxData();
    merchantGatewayVault.purgeAll();
    processedClientTxIds.clear();
    const dbResult = await purgeAllDatabaseTablesRecord();
    const purgedAt = new Date().toISOString();

    io.to('ledger:global').emit('mbite:sandbox_purged', {
      purgedAt,
      actorEmail: auth.actorEmail,
    });

    return res.status(200).json({
      ok: true,
      purgedAt,
      clearedDatabaseTables: dbResult.clearedTables,
      skippedReason: dbResult.skippedReason,
    });
  });

  // POST: Super Admin Optional Sandbox Sample Seeder (never invoked automatically on startup)
  app.post('/api/admin/seed-sandbox-data', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const auth = await authorizeSuperAdminRequest(req.headers.authorization);
    if (!auth.ok) {
      return res.status(auth.statusCode).json({
        ok: false,
        error: auth.error,
      });
    }

    mbiteEscrowEngine.seedSandboxDemoData();
    const seededAt = new Date().toISOString();

    io.to('ledger:global').emit('mbite:sandbox_seeded', {
      seededAt,
      actorEmail: auth.actorEmail,
    });

    return res.status(200).json({
      ok: true,
      seededAt,
    });
  });

  // Production-grade Dual-Provider Virtual Account NIBSS Webhook
  // Supports Paystack (x-paystack-signature), Monnify (monnify-signature), and Sandbox (x-mbite-signature)
  app.post('/api/webhooks/virtual-account', (req, res) => {
    const reqWithRaw = req as express.Request & { rawBody?: Buffer };
    const rawBody = reqWithRaw.rawBody || Buffer.from(JSON.stringify(req.body || {}), 'utf8');

    const sigCheck = mbitePspVault.verifyIncomingWebhookSignature({
      rawBody,
      headers: req.headers,
      sandboxSecretFallback: mbiteEscrowEngine.getWebhookSecret(),
    });

    if (!sigCheck.ok || !sigCheck.provider) {
      return res.status(sigCheck.statusCode).json({
        ok: false,
        code: 'INVALID_WEBHOOK_SIGNATURE',
        error: sigCheck.error || 'Webhook HMAC-SHA512 signature verification failed.',
      });
    }

    // Normalize Paystack, Monnify, or Sandbox payload structure
    const body = req.body || {};
    let normalizedPayload = body;
    if (sigCheck.provider === 'paystack' && body.data) {
      normalizedPayload = {
        event: body.event || 'charge.success',
        provider: 'Paystack',
        nibss_session_id: String(body.data.reference || body.data.id || body.nibss_session_id || ''),
        virtual_account_number: String(
          body.data.authorization?.receiver_bank_account_number ||
            body.data.metadata?.virtual_account_number ||
            body.virtual_account_number ||
            ''
        ),
        amount_kobo: Number(body.data.amount || body.amount_kobo || 0),
        order_ref: body.data.metadata?.order_ref || body.order_ref,
      };
    } else if (sigCheck.provider === 'monnify' && body.eventData) {
      const amountNgn = Number(body.eventData.amountPaid || 0);
      normalizedPayload = {
        event: body.eventType || 'SUCCESSFUL_TRANSACTION',
        provider: 'Monnify',
        nibss_session_id: String(
          body.eventData.transactionReference ||
            body.eventData.paymentReference ||
            body.nibss_session_id ||
            ''
        ),
        virtual_account_number: String(
          body.eventData.destinationAccountInformation?.accountNumber ||
            body.eventData.accountDetails?.accountNumber ||
            body.virtual_account_number ||
            ''
        ),
        amount_kobo: amountNgn > 0 ? Math.round(amountNgn * 100) : Number(body.amount_kobo || 0),
        order_ref: body.eventData.metaData?.order_ref || body.order_ref,
      };
    }

    const result = mbiteEscrowEngine.processVirtualAccountWebhook({
      rawBody,
      signatureHeader: undefined,
      preVerifiedSignature: true,
      payload: normalizedPayload,
    });

    if (!result.ok) {
      return res.status(result.statusCode).json({
        ok: false,
        code: result.code,
        error: result.error,
      });
    }

    if (!result.idempotentReplay && result.order) {
      io.to('ledger:global').emit('mbite:order_updated', {
        order: result.order,
        wallet: result.wallet,
      });
      if (result.wallet) {
        io.to('ledger:global').emit('mbite:wallet_updated', result.wallet);
      }
    }

    return res.status(200).json({
      ok: true,
      provider: sigCheck.provider,
      code: result.code,
      idempotent_replay: Boolean(result.idempotentReplay),
      order: result.order,
      wallet: result.wallet,
      plain_pin_routed_to: result.plainPinRoutedTo,
    });
  });

  // Sandbox / Demo Instant Bank Webhook Simulator (signs server-side with HMAC-SHA512; never exposes secret)
  app.post('/api/mbite/webhooks/simulate', (req, res) => {
    if (process.env.NODE_ENV === 'production' && process.env.MBITE_DEMO_MODE !== 'true') {
      return res.status(403).json({
        ok: false,
        error: 'Sandbox webhook simulator is disabled in production mode.',
      });
    }

    const body = req.body || {};
    const virtualAccountNumber = String(body.virtual_account_number || '').trim();
    const orderRef = body.order_ref ? String(body.order_ref).trim() : undefined;
    const provider = String(body.provider || 'Moniepoint').trim();
    const amountKobo = Number(body.amount_kobo || 0);
    const nibssSessionId =
      String(body.nibss_session_id || '').trim() ||
      `000013${new Date().toISOString().replace(/\D/g, '').slice(2, 14)}${Math.floor(
        100000 + Math.random() * 900000
      )}`;

    const webhookPayload = {
      event: 'virtual_account.credit',
      provider,
      nibss_session_id: nibssSessionId,
      virtual_account_number: virtualAccountNumber,
      order_ref: orderRef,
      amount_kobo: amountKobo,
      settled_at: new Date().toISOString(),
    };

    const rawBody = Buffer.from(JSON.stringify(webhookPayload), 'utf8');
    const serverSignature = computeWebhookHmacSha512(
      rawBody,
      mbiteEscrowEngine.getWebhookSecret()
    );

    const result = mbiteEscrowEngine.processVirtualAccountWebhook({
      rawBody,
      signatureHeader: serverSignature,
      payload: webhookPayload,
    });

    if (!result.ok) {
      return res.status(result.statusCode).json({
        ok: false,
        code: result.code,
        error: result.error,
      });
    }

    if (!result.idempotentReplay && result.order) {
      io.to('ledger:global').emit('mbite:order_updated', {
        order: result.order,
        wallet: result.wallet,
      });
      if (result.wallet) {
        io.to('ledger:global').emit('mbite:wallet_updated', result.wallet);
      }
    }

    return res.status(200).json({
      ok: true,
      code: result.code,
      idempotent_replay: Boolean(result.idempotentReplay),
      nibss_session_id: nibssSessionId,
      order: result.order,
      wallet: result.wallet,
      plain_pin_routed_to: result.plainPinRoutedTo,
    });
  });

  // Fetch live server escrow state for /order/[order_id]
  app.get('/api/mbite/orders/:orderRef', (req, res) => {
    const { order, dispatch } = mbiteEscrowEngine.getOrderByRefOrId(req.params.orderRef);
    if (!order) {
      return res.status(404).json({ ok: false, error: 'Order not found on server ledger.' });
    }
    return res.json({ ok: true, order, dispatch });
  });

  // Fetch live merchant escrow wallet snapshot
  app.get('/api/mbite/wallets/:vendorSlug', (req, res) => {
    const wallet = mbiteEscrowEngine.getWalletByVendor(req.params.vendorSlug);
    return res.json({ ok: true, wallet });
  });

  // Generate Tokenized No-App Local Bike Rider Web-Link (/dispatch/[token])
  app.post('/api/mbite/dispatches', (req, res) => {
    const { orderRefOrId, riderName, riderPhone } = req.body || {};
    if (!orderRefOrId || !riderName || !riderPhone) {
      return res.status(400).json({
        ok: false,
        error: 'orderRefOrId, riderName, and riderPhone are required.',
      });
    }
    const created = mbiteEscrowEngine.createRiderDispatch({
      orderRefOrId: String(orderRefOrId),
      riderName: String(riderName),
      riderPhone: String(riderPhone),
    });
    if (!created.ok || !created.dispatch || !created.order) {
      return res.status(400).json({ ok: false, error: created.error || 'Dispatch creation failed.' });
    }

    const dispatchUrl = `https://mbite.store/dispatch/${created.dispatch.dispatchToken}`;
    io.to('ledger:global').emit('mbite:order_updated', {
      order: created.order,
      dispatch: { ...created.dispatch, dispatchUrl },
    });

    return res.json({
      ok: true,
      dispatch: { ...created.dispatch, dispatchUrl },
      order: created.order,
    });
  });

  // Public Mobile Rider Dispatch Portal Payload (Zero Login Required; never exposes PIN or hash)
  app.get('/api/mbite/dispatches/:token', (req, res) => {
    const payload = mbiteEscrowEngine.getPublicRiderDispatch(req.params.token);
    if (!payload) {
      return res.status(404).json({ ok: false, error: 'Rider dispatch link not found or expired.' });
    }
    return res.json({ ok: true, dispatch: payload });
  });

  // Step 1 on /dispatch/[token]: Rider confirms package pickup -> in_transit
  app.post('/api/mbite/dispatches/:token/pickup', (req, res) => {
    const result = mbiteEscrowEngine.markDispatchPickedUp(req.params.token);
    if (!result.ok || !result.order || !result.dispatch) {
      return res.status(result.statusCode).json({ ok: false, error: result.error });
    }
    const publicDispatch = mbiteEscrowEngine.getPublicRiderDispatch(req.params.token);
    io.to('ledger:global').emit('mbite:order_updated', {
      order: result.order,
      dispatch: {
        ...result.dispatch,
        dispatchUrl: `https://mbite.store/dispatch/${result.dispatch.dispatchToken}`,
      },
    });
    return res.json({
      ok: true,
      dispatch: publicDispatch,
      order: result.order,
    });
  });

  // Step 2 on /dispatch/[token]: 4-Digit Delivery PIN Verification + GPS Capture + Atomic Escrow Release
  app.post('/api/mbite/dispatches/:token/verify-pin', (req, res) => {
    const { pin, lat, lng } = req.body || {};
    const cleanPin = String(pin || '').replace(/\D/g, '');
    if (cleanPin.length !== 4) {
      return res.status(400).json({
        ok: false,
        code: 'INVALID_PIN',
        error: 'Enter the exact 4-digit delivery PIN provided by the recipient.',
      });
    }

    const result = mbiteEscrowEngine.verifyRiderPinAndRelease({
      dispatchToken: req.params.token,
      plainPin: cleanPin,
      lat: typeof lat === 'number' ? lat : null,
      lng: typeof lng === 'number' ? lng : null,
    });

    const publicDispatch = mbiteEscrowEngine.getPublicRiderDispatch(req.params.token);

    if (result.order) {
      io.to('ledger:global').emit('mbite:order_updated', {
        order: result.order,
        dispatch: result.dispatch
          ? {
              ...result.dispatch,
              dispatchUrl: `https://mbite.store/dispatch/${result.dispatch.dispatchToken}`,
            }
          : undefined,
        wallet: result.wallet,
      });
    }
    if (result.ok && result.wallet) {
      io.to('ledger:global').emit('mbite:wallet_updated', result.wallet);
    }

    if (!result.ok) {
      return res.status(result.statusCode).json({
        ok: false,
        code: result.code,
        error: result.error,
        pin_attempts: result.pinAttempts,
        remaining_attempts: result.remainingAttempts,
        pin_locked: Boolean(result.pinLocked),
        dispatch: publicDispatch,
      });
    }

    return res.status(200).json({
      ok: true,
      code: result.code,
      released_amount_kobo: result.releasedAmountKobo,
      released_amount_ngn: Math.round((result.releasedAmountKobo || 0) / 100),
      dispatch: publicDispatch,
      wallet: result.wallet,
    });
  });

  // Vite middleware for development (dynamically imported after port 3000 binds immediately)
  let viteInstance: { middlewares: express.RequestHandler; close: () => Promise<void> } | null = null;
  let viteReadyPromise: Promise<{ middlewares: express.RequestHandler; close: () => Promise<void> }> | null = null;

  const ensureViteServer = () => {
    if (!viteReadyPromise) {
      viteReadyPromise = import('vite').then(({ createServer }) =>
        createServer({
          server: {
            middlewareMode: true,
            hmr: process.env.DISABLE_HMR === 'true' ? false : { server },
          },
          appType: 'spa',
        }).then((vite) => {
          viteInstance = vite;
          return vite;
        })
      );
    }
    return viteReadyPromise;
  };

  if (process.env.NODE_ENV !== 'production') {
    app.use(async (req, res, next) => {
      try {
        const vite = viteInstance || (await ensureViteServer());
        vite.middlewares(req, res, next);
      } catch (err) {
        next(err);
      }
    });
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`MbiteOS Full-Stack Server & Socket.io running on http://0.0.0.0:${PORT}`);
    if (process.env.NODE_ENV !== 'production') {
      ensureViteServer().catch((err) => {
        console.error('Failed to initialize Vite dev middleware:', err);
      });
    }
  });

  const shutdown = () => {
    if (viteInstance) {
      viteInstance.close().catch(() => {});
    }
    server.close(() => process.exit(0));
  };
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}

startServer().catch((err) => {
  console.error('Failed to start MbiteOS server:', err);
  process.exit(1);
});
