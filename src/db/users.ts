import { db, pool } from './index.ts';
import {
  users,
  organizations,
  branches,
  usersRoles,
  shiftSessions,
  products,
  productCategories,
  brandTypes,
  inventoryItems,
  invoices,
  paymentLegs,
  registeredBankAccounts,
  merchantSettlementAccounts,
  virtualAccounts,
  incomingTransfers,
  customers,
  loyaltyCampaigns,
  giftCards,
  aiAutopilotInsights,
} from './schema.ts';
import { eq, desc } from 'drizzle-orm';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function toSafeOrgUUID(orgId?: string | null): string {
  if (orgId && UUID_REGEX.test(orgId)) return orgId;
  return '11111111-1111-4111-8111-111111111111';
}

export function toSafeBranchUUID(branchId?: string | null): string {
  if (branchId && UUID_REGEX.test(branchId)) return branchId;
  if (branchId === 'alaba' || branchId === 'lekki') {
    return '22222222-2222-4222-8222-222222222202';
  }
  if (branchId === 'uyo') {
    return '22222222-2222-4222-8222-222222222203';
  }
  return '22222222-2222-4222-8222-222222222201';
}

export function toSafeCashierUUID(cashierId?: string | null): string {
  if (cashierId && UUID_REGEX.test(cashierId)) return cashierId;
  if (cashierId === 'stf-2') return '33333333-3333-4333-8333-333333333302';
  if (cashierId === 'stf-3') return '33333333-3333-4333-8333-333333333301';
  return '33333333-3333-4333-8333-333333333303';
}

export async function getOrCreateUser(uid: string, email: string, fullName?: string) {
  try {
    const result = await db
      .insert(users)
      .values({
        uid,
        email,
        fullName: fullName || email.split('@')[0],
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
        },
      })
      .returning();

    return result[0];
  } catch (error) {
    console.error('Database query failed in getOrCreateUser:', error);
    throw new Error('Failed to synchronize user account.', { cause: error });
  }
}

export async function getPaySyncCoreSnapshot() {
  try {
    const [
      orgsList,
      branchesList,
      rolesList,
      shiftsList,
      productsList,
      categoriesList,
      brandsList,
      inventoryItemsList,
      invoicesList,
      legsList,
      registeredVaultAccountsList,
      settlementAccountsList,
      accountsList,
      transfersList,
      customersList,
      campaignsList,
      giftCardsList,
      aiInsightsList,
    ] = await Promise.all([
      db.select().from(organizations),
      db.select().from(branches).orderBy(desc(branches.createdAt)),
      db.select().from(usersRoles),
      db.select().from(shiftSessions).orderBy(desc(shiftSessions.clockInTime)),
      db.select().from(products),
      db.select().from(productCategories).orderBy(desc(productCategories.createdAt)),
      db.select().from(brandTypes).orderBy(desc(brandTypes.createdAt)),
      db.select().from(inventoryItems).orderBy(desc(inventoryItems.createdAt)),
      db.select().from(invoices).orderBy(desc(invoices.createdAt)),
      db.select().from(paymentLegs),
      db.select().from(registeredBankAccounts).orderBy(desc(registeredBankAccounts.createdAt)),
      db.select().from(merchantSettlementAccounts).orderBy(desc(merchantSettlementAccounts.createdAt)),
      db.select().from(virtualAccounts).orderBy(desc(virtualAccounts.createdAt)),
      db.select().from(incomingTransfers).orderBy(desc(incomingTransfers.createdAt)),
      db.select().from(customers).orderBy(desc(customers.createdAt)),
      db.select().from(loyaltyCampaigns).orderBy(desc(loyaltyCampaigns.createdAt)),
      db.select().from(giftCards).orderBy(desc(giftCards.createdAt)),
      db.select().from(aiAutopilotInsights).orderBy(desc(aiAutopilotInsights.createdAt)),
    ]);

    return {
      organizations: orgsList,
      branches: branchesList,
      usersRoles: rolesList,
      shiftSessions: shiftsList,
      products: productsList,
      productCategories: categoriesList,
      brandTypes: brandsList,
      inventoryItems: inventoryItemsList,
      invoices: invoicesList,
      paymentLegs: legsList,
      registeredBankAccounts: registeredVaultAccountsList,
      settlementAccounts: settlementAccountsList,
      virtualAccounts: accountsList,
      incomingTransfers: transfersList,
      customers: customersList,
      loyaltyCampaigns: campaignsList,
      giftCards: giftCardsList,
      aiAutopilotInsights: aiInsightsList,
    };
  } catch (error) {
    console.error('Database query failed in getPaySyncCoreSnapshot:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

/**
 * REGISTERED BANK ACCOUNTS (THE VAULT) CRUD
 */
export async function getRegisteredBankAccountsRecord(branchId?: string) {
  try {
    if (branchId && branchId !== 'all') {
      const safeBranch = toSafeBranchUUID(branchId);
      return await db
        .select()
        .from(registeredBankAccounts)
        .where(eq(registeredBankAccounts.branchId, safeBranch))
        .orderBy(desc(registeredBankAccounts.isActive), desc(registeredBankAccounts.createdAt));
    }
    return await db
      .select()
      .from(registeredBankAccounts)
      .orderBy(desc(registeredBankAccounts.isActive), desc(registeredBankAccounts.createdAt));
  } catch (error) {
    console.error('Failed to get registered bank accounts:', error);
    return [];
  }
}

export async function createRegisteredBankAccountRecord(input: {
  orgId?: string;
  branchId?: string;
  bankName: string;
  accountNumber: string;
  accountName: string;
  isActive?: boolean;
}) {
  try {
    const safeOrgId = toSafeOrgUUID(input.orgId);
    const safeBranchId = toSafeBranchUUID(input.branchId);
    const isActive = input.isActive ?? true;

    const result = await pool.query(
      `INSERT INTO registered_bank_accounts (org_id, branch_id, bank_name, account_number, account_name, is_active)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [safeOrgId, safeBranchId, input.bankName, input.accountNumber.slice(0, 10), input.accountName, isActive]
    );
    return result.rows[0];
  } catch (error: any) {
    console.error('Failed to create registered bank account:', error);
    throw new Error('Failed to create registered bank account: ' + error.message, { cause: error });
  }
}

export async function toggleRegisteredBankAccountActiveRecord(id: string, isActive: boolean) {
  try {
    if (!UUID_REGEX.test(id)) {
      return { id, is_active: isActive };
    }
    const result = await pool.query(
      `UPDATE registered_bank_accounts SET is_active = $1 WHERE id = $2 RETURNING *`,
      [isActive, id]
    );
    return result.rows[0];
  } catch (error: any) {
    console.error('Failed to toggle registered bank account:', error);
    throw new Error('Failed to update registered bank account status.', { cause: error });
  }
}

export async function deleteRegisteredBankAccountRecord(id: string) {
  try {
    if (!UUID_REGEX.test(id)) {
      return { id };
    }
    await pool.query(
      `UPDATE shift_sessions SET assigned_bank_account_id = NULL WHERE assigned_bank_account_id = $1`,
      [id]
    );
    const result = await pool.query(
      `DELETE FROM registered_bank_accounts WHERE id = $1 RETURNING *`,
      [id]
    );
    return result.rows[0];
  } catch (error: any) {
    console.error('Failed to delete registered bank account:', error);
    throw new Error('Failed to delete registered bank account.', { cause: error });
  }
}

export async function getMerchantSettlementAccountsRecord(branchId?: string) {
  try {
    if (branchId && branchId !== 'all') {
      const safeBranch = toSafeBranchUUID(branchId);
      const rows = await db
        .select()
        .from(merchantSettlementAccounts)
        .where(eq(merchantSettlementAccounts.branchId, safeBranch))
        .orderBy(desc(merchantSettlementAccounts.isPrimary), desc(merchantSettlementAccounts.createdAt));
      return rows;
    }
    return await db
      .select()
      .from(merchantSettlementAccounts)
      .orderBy(desc(merchantSettlementAccounts.isPrimary), desc(merchantSettlementAccounts.createdAt));
  } catch (error) {
    console.error('Failed to get settlement accounts:', error);
    return [];
  }
}

export async function createMerchantSettlementAccountRecord(input: {
  orgId: string;
  branchId: string;
  bankName: string;
  accountNumber: string;
  accountName: string;
  isPrimary?: boolean;
}) {
  try {
    const safeOrgId = toSafeOrgUUID(input.orgId);
    const safeBranchId = toSafeBranchUUID(input.branchId);
    const isPrimary = input.isPrimary ?? true;
    if (isPrimary) {
      await pool.query(
        `UPDATE merchant_settlement_accounts SET is_primary = false WHERE branch_id = $1`,
        [safeBranchId]
      );
    }
    const result = await pool.query(
      `INSERT INTO merchant_settlement_accounts (org_id, branch_id, bank_name, account_number, account_name, is_primary)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [safeOrgId, safeBranchId, input.bankName, input.accountNumber.slice(0, 10), input.accountName, isPrimary]
    );
    return result.rows[0];
  } catch (error: any) {
    console.error('Failed to create settlement account:', error);
    throw new Error('Failed to create settlement account: ' + error.message, { cause: error });
  }
}

export async function setPrimaryMerchantSettlementAccountRecord(id: string, branchId: string) {
  try {
    const safeBranchId = toSafeBranchUUID(branchId);
    await pool.query(
      `UPDATE merchant_settlement_accounts SET is_primary = false WHERE branch_id = $1`,
      [safeBranchId]
    );
    if (!UUID_REGEX.test(id)) return { id, is_primary: true };
    const result = await pool.query(
      `UPDATE merchant_settlement_accounts SET is_primary = true WHERE id = $1 RETURNING *`,
      [id]
    );
    return result.rows[0];
  } catch (error: any) {
    console.error('Failed to set primary settlement account:', error);
    throw new Error('Failed to set primary settlement account.', { cause: error });
  }
}

export async function deleteMerchantSettlementAccountRecord(id: string) {
  try {
    if (!UUID_REGEX.test(id)) return { id };
    const result = await pool.query(
      `DELETE FROM merchant_settlement_accounts WHERE id = $1 RETURNING *`,
      [id]
    );
    return result.rows[0];
  } catch (error: any) {
    console.error('Failed to delete settlement account:', error);
    throw new Error('Failed to delete settlement account.', { cause: error });
  }
}

/**
 * SHIFT SESSIONS WITH BANK ACCOUNT & TERMINAL BINDING
 */
export async function createShiftSessionRecord(input: {
  cashierId: string;
  branchId: string;
  startingFloat: string;
  assignedBankAccountId?: string | null;
  terminalIdentifier?: string | null;
}) {
  try {
    const safeCashierId = toSafeCashierUUID(input.cashierId);
    const safeBranchId = toSafeBranchUUID(input.branchId);
    let safeAssignedBankId: string | null = null;

    if (input.assignedBankAccountId && UUID_REGEX.test(input.assignedBankAccountId)) {
      safeAssignedBankId = input.assignedBankAccountId;
    } else {
      const bankRows = await pool.query(
        `SELECT id FROM registered_bank_accounts WHERE is_active = true ORDER BY created_at ASC LIMIT 1`
      );
      if (bankRows.rows.length > 0) {
        safeAssignedBankId = bankRows.rows[0].id;
      }
    }

    const result = await db
      .insert(shiftSessions)
      .values({
        cashierId: safeCashierId,
        branchId: safeBranchId,
        assignedBankAccountId: safeAssignedBankId,
        terminalIdentifier: input.terminalIdentifier || 'Moniepoint Terminal #1',
        startingFloat: input.startingFloat,
        status: 'active',
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database query failed in createShiftSessionRecord:', error);
    throw new Error('Failed to start shift session.', { cause: error });
  }
}

export async function closeShiftSessionRecord(input: {
  shiftId: string;
  closingCashCounted: string;
}) {
  try {
    const safeShiftId = UUID_REGEX.test(input.shiftId)
      ? input.shiftId
      : '55555555-5555-4555-8555-555555555501';
    const result = await db
      .update(shiftSessions)
      .set({
        closingCashCounted: input.closingCashCounted,
        status: 'closed',
      })
      .where(eq(shiftSessions.id, safeShiftId))
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database query failed in closeShiftSessionRecord:', error);
    throw new Error('Failed to close shift session.', { cause: error });
  }
}

/**
 * CUSTOMERS & LOYALTY CHECKOUT LEDGER
 */
export async function createOrGetCustomerRecord(input: {
  orgId?: string;
  fullName: string;
  phoneNumber: string;
  email?: string;
}) {
  try {
    const safeOrgId = toSafeOrgUUID(input.orgId);
    const cleanPhone = input.phoneNumber.trim();
    const existing = await pool.query(
      `SELECT * FROM customers WHERE phone_number = $1 LIMIT 1`,
      [cleanPhone]
    );
    if (existing.rows.length > 0) {
      return existing.rows[0];
    }
    const inserted = await pool.query(
      `INSERT INTO customers (org_id, full_name, phone_number, email, loyalty_points_balance, total_spend)
       VALUES ($1, $2, $3, $4, 100, 0)
       RETURNING *`,
      [safeOrgId, input.fullName, cleanPhone, input.email || '']
    );
    return inserted.rows[0];
  } catch (error: any) {
    console.error('Failed to create/get customer:', error);
    throw new Error('Failed to register customer: ' + error.message, { cause: error });
  }
}

export async function updateCustomerLoyaltyCheckoutRecord(input: {
  customerId?: string;
  phoneNumber?: string;
  pointsEarned: number;
  pointsRedeemed: number;
  amountSpent: number;
  campaignId?: string;
  discountGranted?: number;
}) {
  try {
    let customerRow = null;
    if (input.customerId && UUID_REGEX.test(input.customerId)) {
      const res = await pool.query(
        `UPDATE customers
         SET loyalty_points_balance = GREATEST(0, loyalty_points_balance - $1 + $2),
             total_spend = total_spend + $3
         WHERE id = $4
         RETURNING *`,
        [input.pointsRedeemed, input.pointsEarned, input.amountSpent, input.customerId]
      );
      customerRow = res.rows[0];
    } else if (input.phoneNumber) {
      const res = await pool.query(
        `UPDATE customers
         SET loyalty_points_balance = GREATEST(0, loyalty_points_balance - $1 + $2),
             total_spend = total_spend + $3
         WHERE phone_number = $4
         RETURNING *`,
        [input.pointsRedeemed, input.pointsEarned, input.amountSpent, input.phoneNumber]
      );
      customerRow = res.rows[0];
    }

    if (input.campaignId && UUID_REGEX.test(input.campaignId) && (input.discountGranted || 0) > 0) {
      await pool.query(
        `UPDATE loyalty_campaigns
         SET budget_spent = LEAST(budget_allocated, budget_spent + $1),
             status = CASE WHEN (budget_spent + $1) >= budget_allocated THEN 'exhausted' ELSE status END
         WHERE id = $2`,
        [input.discountGranted, input.campaignId]
      );
    }

    return customerRow;
  } catch (error: any) {
    console.error('Failed to update customer loyalty checkout:', error);
    throw new Error('Failed to update loyalty ledger.', { cause: error });
  }
}

/**
 * LOYALTY CAMPAIGNS & GIFT CARDS
 */
export async function createLoyaltyCampaignRecord(input: {
  orgId?: string;
  campaignName: string;
  campaignType: 'points_multiplier' | 'discount_tier' | 'gift_card';
  budgetAllocated: number;
  rewardValue: number;
}) {
  try {
    const safeOrgId = toSafeOrgUUID(input.orgId);
    const result = await pool.query(
      `INSERT INTO loyalty_campaigns (org_id, campaign_name, campaign_type, budget_allocated, budget_spent, reward_value, status)
       VALUES ($1, $2, $3, $4, 0, $5, 'active')
       RETURNING *`,
      [safeOrgId, input.campaignName, input.campaignType, input.budgetAllocated, input.rewardValue]
    );
    return result.rows[0];
  } catch (error: any) {
    console.error('Failed to create loyalty campaign:', error);
    throw new Error('Failed to create loyalty campaign.', { cause: error });
  }
}

export async function updateLoyaltyCampaignStatusRecord(input: {
  campaignId: string;
  status?: 'active' | 'paused' | 'exhausted';
  additionalBudget?: number;
}) {
  try {
    if (!UUID_REGEX.test(input.campaignId)) {
      return { id: input.campaignId, status: input.status };
    }
    if (input.additionalBudget && input.additionalBudget > 0) {
      const result = await pool.query(
        `UPDATE loyalty_campaigns
         SET budget_allocated = budget_allocated + $1,
             status = 'active'
         WHERE id = $2
         RETURNING *`,
        [input.additionalBudget, input.campaignId]
      );
      return result.rows[0];
    }
    const result = await pool.query(
      `UPDATE loyalty_campaigns SET status = $1 WHERE id = $2 RETURNING *`,
      [input.status || 'active', input.campaignId]
    );
    return result.rows[0];
  } catch (error: any) {
    console.error('Failed to update loyalty campaign:', error);
    throw new Error('Failed to update loyalty campaign.', { cause: error });
  }
}

export async function createGiftCardRecord(input: {
  orgId?: string;
  code: string;
  initialValue: number;
  expiresAt?: string;
}) {
  try {
    const safeOrgId = toSafeOrgUUID(input.orgId);
    const expiresDate = input.expiresAt ? new Date(input.expiresAt) : new Date(Date.now() + 180 * 86400000);
    const result = await pool.query(
      `INSERT INTO gift_cards (org_id, code, initial_value, current_balance, is_redeemed, expires_at)
       VALUES ($1, $2, $3, $3, false, $4)
       RETURNING *`,
      [safeOrgId, input.code.toUpperCase().trim(), input.initialValue, expiresDate.toISOString()]
    );
    return result.rows[0];
  } catch (error: any) {
    console.error('Failed to create gift card:', error);
    throw new Error('Failed to generate gift card: ' + error.message, { cause: error });
  }
}

export async function redeemGiftCardRecord(input: {
  code: string;
  amountToDeduct: number;
}) {
  try {
    const cleanCode = input.code.toUpperCase().trim();
    const res = await pool.query(`SELECT * FROM gift_cards WHERE UPPER(code) = $1 LIMIT 1`, [cleanCode]);
    if (res.rows.length === 0) {
      throw new Error('Gift card code not found.');
    }
    const card = res.rows[0];
    const currentBal = Number(card.current_balance || 0);
    const applied = Math.min(currentBal, Number(input.amountToDeduct || 0));
    const remaining = Math.max(0, currentBal - applied);
    const isRedeemed = remaining <= 0;

    const updated = await pool.query(
      `UPDATE gift_cards
       SET current_balance = $1, is_redeemed = $2
       WHERE id = $3
       RETURNING *`,
      [remaining, isRedeemed, card.id]
    );
    return {
      giftCard: updated.rows[0],
      appliedAmount: applied,
      remainingBalance: remaining,
    };
  } catch (error: any) {
    console.error('Failed to redeem gift card:', error);
    throw new Error(error.message || 'Failed to redeem gift card.', { cause: error });
  }
}

/**
 * AI AUTOPILOT WATCHTOWER INSIGHTS
 */
export async function createAIAutopilotInsightRecord(input: {
  orgId?: string;
  insightType: string;
  severity: 'info' | 'warning' | 'action_required';
  message: string;
}) {
  try {
    const safeOrgId = toSafeOrgUUID(input.orgId);
    const result = await pool.query(
      `INSERT INTO ai_autopilot_insights (org_id, insight_type, severity, message, is_read)
       VALUES ($1, $2, $3, $4, false)
       RETURNING *`,
      [safeOrgId, input.insightType, input.severity, input.message]
    );
    return result.rows[0];
  } catch (error: any) {
    console.error('Failed to create AI autopilot insight:', error);
    throw new Error('Failed to create AI insight.', { cause: error });
  }
}

export async function markAIAutopilotInsightReadRecord(id: string) {
  try {
    if (!UUID_REGEX.test(id)) return { id, is_read: true };
    const result = await pool.query(
      `UPDATE ai_autopilot_insights SET is_read = true WHERE id = $1 RETURNING *`,
      [id]
    );
    return result.rows[0];
  } catch (error: any) {
    console.error('Failed to mark AI insight read:', error);
    throw new Error('Failed to mark AI insight read.', { cause: error });
  }
}

export async function createInvoiceWithPaymentLeg(input: {
  branchId: string;
  invoiceNumber: string;
  cashierId: string;
  totalGrossAmount: string;
  orderType: 'retail' | 'dine_in' | 'takeaway';
  paymentMethod: 'cash' | 'bank_transfer' | 'momo';
  provider: string;
  referenceOrRrn: string;
  verified: boolean;
}) {
  try {
    const safeBranchId = toSafeBranchUUID(input.branchId);
    const safeCashierId = toSafeCashierUUID(input.cashierId);
    const invResult = await db
      .insert(invoices)
      .values({
        branchId: safeBranchId,
        invoiceNumber: input.invoiceNumber,
        cashierId: safeCashierId,
        totalGrossAmount: input.totalGrossAmount,
        orderType: input.orderType,
        status: input.verified ? 'paid' : 'pending',
      })
      .returning();

    const invoice = invResult[0];

    const legResult = await db
      .insert(paymentLegs)
      .values({
        invoiceId: invoice.id,
        paymentMethod: input.paymentMethod,
        provider: input.provider,
        grossAmount: input.totalGrossAmount,
        referenceOrRrn: input.referenceOrRrn,
        status: input.verified ? 'verified' : 'pending',
        verifiedAt: input.verified ? new Date() : null,
      })
      .returning();

    return {
      invoice,
      paymentLeg: legResult[0],
    };
  } catch (error) {
    console.error('Database query failed in createInvoiceWithPaymentLeg:', error);
    throw new Error('Failed to record invoice and payment leg.', { cause: error });
  }
}

export async function claimIncomingTransferAtomic(input: {
  transferId: string;
  cashierId: string;
}) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const checkRes = await client.query(
      `SELECT * FROM incoming_transfers WHERE (id = $1 OR session_id = $1) FOR UPDATE`,
      [input.transferId]
    );

    if (checkRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return { success: false, error: 'Transfer record not found in ledger.' };
    }

    const item = checkRes.rows[0];

    if (item.status === 'claimed') {
      await client.query('ROLLBACK');
      return {
        success: false,
        error: 'DOUBLE_CLAIM_PREVENTED: This incoming bank transfer was already claimed by another counter.',
        claimedBy: item.claimed_by_cashier_id,
        claimedAt: item.claimed_at,
      };
    }

    if (item.status === 'flagged') {
      await client.query('ROLLBACK');
      return {
        success: false,
        error: 'SECURITY_ALERT: This transaction is flagged for supervisor audit and cannot be claimed.',
      };
    }

    const safeCashierId = toSafeCashierUUID(input.cashierId);
    const updateRes = await client.query(
      `UPDATE incoming_transfers 
       SET status = 'claimed', claimed_by_cashier_id = $1, claimed_at = NOW() 
       WHERE id = $2 
       RETURNING *`,
      [safeCashierId, item.id]
    );

    await client.query('COMMIT');
    return {
      success: true,
      transfer: updateRes.rows[0],
    };
  } catch (error: any) {
    await client.query('ROLLBACK');
    console.error('Atomic claim failed:', error);
    throw new Error('Atomic claim failed: ' + error.message, { cause: error });
  } finally {
    client.release();
  }
}

export async function flagIncomingTransferRecord(input: {
  transferId: string;
  status: 'flagged' | 'unclaimed';
  reason?: string;
}) {
  try {
    const rawPayloadUpdate = input.reason
      ? JSON.stringify({ flagged_reason: input.reason, flagged_at: new Date().toISOString() })
      : null;

    const query = rawPayloadUpdate
      ? `UPDATE incoming_transfers SET status = $1, raw_payload = coalesce(raw_payload, '{}'::jsonb) || $2::jsonb WHERE id = $3 RETURNING *`
      : `UPDATE incoming_transfers SET status = $1 WHERE id = $2 RETURNING *`;

    const params = rawPayloadUpdate
      ? [input.status, rawPayloadUpdate, input.transferId]
      : [input.status, input.transferId];

    const result = await pool.query(query, params);
    return result.rows[0];
  } catch (error: any) {
    console.error('Failed to flag incoming transfer:', error);
    throw new Error('Failed to update transfer status.', { cause: error });
  }
}

function toValidTerminalUUID(str: string | null | undefined): string | null {
  if (!str || str === 'UNBIND' || str === 'null') return null;
  if (UUID_REGEX.test(str)) return str.toLowerCase();

  if (str === 'term-1' || str.includes('8839201') || str.includes('Terminal #1')) {
    return '99999999-9999-9999-9999-999999999901';
  }
  if (str === 'term-2' || str.includes('991204') || str.includes('POS #2')) {
    return '99999999-9999-9999-9999-999999999902';
  }
  if (str === 'term-3' || str.includes('7721908') || str.includes('Terminal #3')) {
    return '99999999-9999-9999-9999-999999999903';
  }
  if (str === 'term-4' || str.includes('9912') || str.includes('POS #4')) {
    return '99999999-9999-9999-9999-999999999904';
  }
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  const hex = Math.abs(hash).toString(16).padStart(12, '0');
  return `99999999-9999-4000-8000-${hex.slice(0, 12)}`;
}

export async function bindVirtualAccountRecord(input: {
  virtualAccountId: string;
  terminalId: string | null;
}) {
  try {
    const safeTerminalId = toValidTerminalUUID(input.terminalId);
    const isIdUUID = UUID_REGEX.test(input.virtualAccountId);

    if (safeTerminalId) {
      await pool.query(
        `UPDATE virtual_accounts SET terminal_id = NULL WHERE terminal_id = $1`,
        [safeTerminalId]
      );
    }

    let result;
    if (isIdUUID) {
      result = await pool.query(
        `UPDATE virtual_accounts SET terminal_id = $1 WHERE id = $2 RETURNING *`,
        [safeTerminalId, input.virtualAccountId]
      );
    } else {
      result = await pool.query(
        `UPDATE virtual_accounts SET terminal_id = $1 WHERE account_number = $2 OR provider = $2 RETURNING *`,
        [safeTerminalId, input.virtualAccountId]
      );
      if (result.rows.length === 0) {
        result = await pool.query(
          `UPDATE virtual_accounts SET terminal_id = $1 WHERE terminal_id IS NULL LIMIT 1 RETURNING *`,
          [safeTerminalId]
        );
      }
    }

    if (result.rows.length === 0) {
      const allRows = await pool.query(`SELECT * FROM virtual_accounts LIMIT 1`);
      return allRows.rows[0];
    }
    return result.rows[0];
  } catch (error: any) {
    console.error('Failed to bind virtual account:', error);
    throw new Error('Failed to bind virtual account: ' + error.message, { cause: error });
  }
}

export async function createIncomingTransferRecord(input: {
  branchId: string;
  terminalId?: string | null;
  sessionId: string;
  amount: string;
  senderName: string;
  senderBank: string;
  destinationAccount: string;
  rawPayload?: any;
}) {
  try {
    const safeBranchId = toSafeBranchUUID(input.branchId);
    const result = await pool.query(
      `INSERT INTO incoming_transfers (branch_id, terminal_id, session_id, amount, sender_name, sender_bank, destination_account, status, raw_payload)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'unclaimed', $8::jsonb)
       ON CONFLICT (session_id) DO NOTHING
       RETURNING *`,
      [
        safeBranchId,
        input.terminalId || null,
        input.sessionId,
        input.amount,
        input.senderName,
        input.senderBank,
        input.destinationAccount,
        JSON.stringify(input.rawPayload || {}),
      ]
    );
    return result.rows[0];
  } catch (error: any) {
    console.error('Failed to record incoming transfer:', error);
    throw new Error('Failed to record incoming transfer.', { cause: error });
  }
}

/**
 * MULTI-VERTICAL ORGANIZATION & BRANCH MANAGEMENT CRUD
 */
export async function updateOrganizationBusinessTypeRecord(input: {
  orgId?: string;
  businessType: string;
  businessName?: string;
}) {
  try {
    const safeOrgId = toSafeOrgUUID(input.orgId);
    const validTypes = [
      'supermarket',
      'pharmacy',
      'boutique',
      'phones_and_gadgets',
      'homeware',
      'general_retail',
    ];
    const normalizedType = validTypes.includes(input.businessType)
      ? input.businessType
      : 'supermarket';

    if (input.businessName && input.businessName.trim()) {
      const res = await pool.query(
        `UPDATE organizations SET business_type = $1, business_name = $2 WHERE id = $3 RETURNING *`,
        [normalizedType, input.businessName.trim(), safeOrgId]
      );
      return res.rows[0];
    }

    const res = await pool.query(
      `UPDATE organizations SET business_type = $1 WHERE id = $2 RETURNING *`,
      [normalizedType, safeOrgId]
    );
    return res.rows[0];
  } catch (error: any) {
    console.error('Failed to update organization business type:', error);
    throw new Error('Failed to update business vertical.', { cause: error });
  }
}

export async function createBranchRecord(input: {
  orgId?: string;
  branchName: string;
  locationAddress: string;
  managerName: string;
  managerPhone: string;
  isActive?: boolean;
}) {
  try {
    const safeOrgId = toSafeOrgUUID(input.orgId);
    const isActive = input.isActive ?? true;
    const res = await pool.query(
      `INSERT INTO branches (org_id, branch_name, location_address, manager_name, manager_phone, is_active, whatsapp_alert_number)
       VALUES ($1, $2, $3, $4, $5, $6, $5)
       RETURNING *`,
      [
        safeOrgId,
        input.branchName.trim(),
        input.locationAddress.trim(),
        input.managerName.trim(),
        input.managerPhone.trim(),
        isActive,
      ]
    );
    return res.rows[0];
  } catch (error: any) {
    console.error('Failed to create branch:', error);
    throw new Error('Failed to create branch: ' + error.message, { cause: error });
  }
}

export async function updateBranchRecord(
  branchId: string,
  input: {
    branchName?: string;
    locationAddress?: string;
    managerName?: string;
    managerPhone?: string;
    isActive?: boolean;
  }
) {
  try {
    const safeBranchId = toSafeBranchUUID(branchId);
    const existingRes = await pool.query(`SELECT * FROM branches WHERE id = $1 LIMIT 1`, [safeBranchId]);
    if (existingRes.rows.length === 0) {
      return {
        id: branchId,
        branch_name: input.branchName,
        location_address: input.locationAddress,
        manager_name: input.managerName,
        manager_phone: input.managerPhone,
        is_active: input.isActive ?? true,
      };
    }
    const existing = existingRes.rows[0];
    const nextName = input.branchName?.trim() || existing.branch_name;
    const nextAddress = input.locationAddress?.trim() || existing.location_address;
    const nextManager = input.managerName?.trim() || existing.manager_name;
    const nextPhone = input.managerPhone?.trim() || existing.manager_phone;
    const nextActive = input.isActive !== undefined ? Boolean(input.isActive) : existing.is_active;

    const updated = await pool.query(
      `UPDATE branches
       SET branch_name = $1,
           location_address = $2,
           manager_name = $3,
           manager_phone = $4,
           is_active = $5,
           whatsapp_alert_number = $4
       WHERE id = $6
       RETURNING *`,
      [nextName, nextAddress, nextManager, nextPhone, nextActive, safeBranchId]
    );
    return updated.rows[0];
  } catch (error: any) {
    console.error('Failed to update branch:', error);
    throw new Error('Failed to update branch: ' + error.message, { cause: error });
  }
}

export async function deleteBranchRecord(branchId: string) {
  try {
    if (!UUID_REGEX.test(branchId)) {
      return { id: branchId };
    }
    const deleted = await pool.query(`DELETE FROM branches WHERE id = $1 RETURNING *`, [branchId]);
    return deleted.rows[0];
  } catch (error: any) {
    console.error('Failed to delete branch:', error);
    throw new Error('Failed to delete branch: ' + error.message, { cause: error });
  }
}

/**
 * MULTI-VERTICAL INVENTORY, CATEGORIES & BRANDS BULK CSV IMPORT
 */
export async function createProductCategoryRecord(input: {
  orgId?: string;
  categoryName: string;
  businessType?: string;
}) {
  try {
    const safeOrgId = toSafeOrgUUID(input.orgId);
    const res = await pool.query(
      `INSERT INTO product_categories (org_id, category_name, business_type)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [safeOrgId, input.categoryName.trim(), input.businessType || 'supermarket']
    );
    return res.rows[0];
  } catch (error: any) {
    console.error('Failed to create product category:', error);
    throw new Error('Failed to create category.', { cause: error });
  }
}

export async function createBrandTypeRecord(input: {
  orgId?: string;
  brandName: string;
  businessType?: string;
}) {
  try {
    const safeOrgId = toSafeOrgUUID(input.orgId);
    const res = await pool.query(
      `INSERT INTO brand_types (org_id, brand_name, business_type)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [safeOrgId, input.brandName.trim(), input.businessType || 'supermarket']
    );
    return res.rows[0];
  } catch (error: any) {
    console.error('Failed to create brand type:', error);
    throw new Error('Failed to create brand.', { cause: error });
  }
}

export async function bulkUpsertInventoryItemsRecord(input: {
  orgId?: string;
  branchId?: string;
  businessType?: string;
  items: Array<{
    skuCode: string;
    itemName: string;
    category: string;
    brand: string;
    costPrice: number;
    sellingPrice: number;
    stockQuantity: number;
    variantMeta?: string;
  }>;
}) {
  try {
    const safeOrgId = toSafeOrgUUID(input.orgId);
    const safeBranchId = toSafeBranchUUID(input.branchId);
    const businessType = input.businessType || 'supermarket';
    const insertedItems = [];

    for (const item of input.items) {
      const sku = (item.skuCode || `SKU-${Date.now()}-${Math.floor(Math.random() * 1000)}`).trim();
      const name = (item.itemName || 'Unnamed Item').trim();
      const cat = (item.category || 'General').trim();
      const brand = (item.brand || 'Generic').trim();
      const cost = Number(item.costPrice) || 0;
      const selling = Number(item.sellingPrice) || 0;
      const qty = Number(item.stockQuantity) || 0;
      const meta = item.variantMeta || '';

      const res = await pool.query(
        `INSERT INTO inventory_items (branch_id, sku_code, item_name, category, brand, cost_price, selling_price, stock_quantity, business_type, variant_meta)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         ON CONFLICT (sku_code) DO UPDATE SET
           item_name = EXCLUDED.item_name,
           category = EXCLUDED.category,
           brand = EXCLUDED.brand,
           cost_price = EXCLUDED.cost_price,
           selling_price = EXCLUDED.selling_price,
           stock_quantity = EXCLUDED.stock_quantity,
           business_type = EXCLUDED.business_type,
           variant_meta = EXCLUDED.variant_meta
         RETURNING *`,
        [safeBranchId, sku, name, cat, brand, cost, selling, qty, businessType, meta]
      );
      insertedItems.push(res.rows[0]);

      await pool.query(
        `INSERT INTO product_categories (org_id, category_name, business_type)
         SELECT $1, $2, $3
         WHERE NOT EXISTS (
           SELECT 1 FROM product_categories WHERE org_id = $1 AND LOWER(category_name) = LOWER($2)
         )`,
        [safeOrgId, cat, businessType]
      );

      await pool.query(
        `INSERT INTO brand_types (org_id, brand_name, business_type)
         SELECT $1, $2, $3
         WHERE NOT EXISTS (
           SELECT 1 FROM brand_types WHERE org_id = $1 AND LOWER(brand_name) = LOWER($2)
         )`,
        [safeOrgId, brand, businessType]
      );
    }

    return insertedItems;
  } catch (error: any) {
    console.error('Failed to bulk upsert inventory items:', error);
    throw new Error('Failed to import inventory items: ' + error.message, { cause: error });
  }
}

