import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import * as dotenv from 'dotenv';
import { Server as SocketIOServer } from 'socket.io';
import { createServer as createViteServer } from 'vite';
import { requireAuth, AuthRequest } from './src/middleware/auth.ts';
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
} from './src/db/users.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const server = http.createServer(app);
  const io = new SocketIOServer(server, {
    cors: { origin: '*' },
  });

  const PORT = 3000;

  app.use(express.json());

  // Real-Time Socket.io Connection & Subscriptions
  io.on('connection', (socket) => {
    socket.join('ledger:global');

    socket.on('subscribe:branch', (branchId: string) => {
      socket.join(`branch:${branchId}`);
    });
  });

  // 1. Firebase Auth User Synchronization to PostgreSQL
  app.post('/api/auth/sync', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user?.uid;
      const email = req.user?.email || 'merchant@paysyncos.africa';
      const name = req.user?.name;
      if (!uid) {
        return res.status(400).json({ error: 'Invalid user UID in token' });
      }
      const dbUser = await getOrCreateUser(uid, email, name);
      res.json({ user: dbUser });
    } catch (error: any) {
      console.error('Failed to sync authenticated user:', error);
      res.status(500).json({ error: error.message || 'Failed to sync user' });
    }
  });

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

  // Vite middleware for development
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`PaySyncOS Full-Stack Server & Socket.io running on http://localhost:${PORT}`);
  });
}

startServer();
