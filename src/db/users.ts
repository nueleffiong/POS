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
  invoiceLineItems,
  paymentLegs,
  registeredBankAccounts,
  merchantSettlementAccounts,
  customers,
  loyaltyCampaigns,
  giftCards,
  aiAutopilotInsights,
  salesAgents,
  agentLeadLogs,
  agentCommissions,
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
      invoiceLineItemsList,
      legsList,
      registeredVaultAccountsList,
      settlementAccountsList,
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
      db.select().from(invoiceLineItems).orderBy(desc(invoiceLineItems.createdAt)),
      db.select().from(paymentLegs),
      db.select().from(registeredBankAccounts).orderBy(desc(registeredBankAccounts.createdAt)),
      db.select().from(merchantSettlementAccounts).orderBy(desc(merchantSettlementAccounts.createdAt)),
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
      invoiceLineItems: invoiceLineItemsList,
      paymentLegs: legsList,
      registeredBankAccounts: registeredVaultAccountsList,
      settlementAccounts: settlementAccountsList,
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
  lineItems?: Array<{
    itemName: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
    serialOrImeiNumber?: string;
  }>;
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

    if (Array.isArray(input.lineItems) && input.lineItems.length > 0) {
      for (const li of input.lineItems) {
        await db.insert(invoiceLineItems).values({
          invoiceId: invoice.id,
          itemName: li.itemName || 'POS Item',
          quantity: String(li.quantity ?? 1),
          unitPrice: String(li.unitPrice ?? 0),
          lineTotal: String(li.lineTotal ?? 0),
          serialOrImeiNumber: li.serialOrImeiNumber || null,
        });
      }
    }

    return {
      invoice,
      paymentLeg: legResult[0],
    };
  } catch (error) {
    console.error('Database query failed in createInvoiceWithPaymentLeg:', error);
    throw new Error('Failed to record invoice and payment leg.', { cause: error });
  }
}

/**
 * MULTI-VERTICAL ORGANIZATION & BRANCH MANAGEMENT CRUD
 */
export async function updateOrganizationBusinessTypeRecord(input: {
  orgId?: string;
  businessType: string;
  businessName?: string;
  subscriptionTier?: string;
}) {
  try {
    const safeOrgId = toSafeOrgUUID(input.orgId);
    const validTypes = [
      'supermarket',
      'pharmacy',
      'boutique',
      'phones_and_gadgets',
      'homeware',
      'qsr_eatery',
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
  managerEmail?: string;
  isActive?: boolean;
}) {
  try {
    const safeOrgId = toSafeOrgUUID(input.orgId);
    const isActive = input.isActive ?? true;
    const managerEmail = input.managerEmail?.trim() || 'manager@paysyncos.africa';
    const res = await pool.query(
      `INSERT INTO branches (org_id, branch_name, location_address, manager_name, manager_phone, manager_email, is_active, whatsapp_alert_number)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $5)
       RETURNING *`,
      [
        safeOrgId,
        input.branchName.trim(),
        input.locationAddress.trim(),
        input.managerName.trim(),
        input.managerPhone.trim(),
        managerEmail,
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
    managerEmail?: string;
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
        manager_email: input.managerEmail,
        is_active: input.isActive ?? true,
      };
    }
    const existing = existingRes.rows[0];
    const nextName = input.branchName?.trim() || existing.branch_name;
    const nextAddress = input.locationAddress?.trim() || existing.location_address;
    const nextManager = input.managerName?.trim() || existing.manager_name;
    const nextPhone = input.managerPhone?.trim() || existing.manager_phone;
    const nextEmail = input.managerEmail?.trim() || existing.manager_email || 'manager@paysyncos.africa';
    const nextActive = input.isActive !== undefined ? Boolean(input.isActive) : existing.is_active;

    const updated = await pool.query(
      `UPDATE branches
       SET branch_name = $1,
           location_address = $2,
           manager_name = $3,
           manager_phone = $4,
           manager_email = $5,
           is_active = $6,
           whatsapp_alert_number = $4
       WHERE id = $7
       RETURNING *`,
      [nextName, nextAddress, nextManager, nextPhone, nextEmail, nextActive, safeBranchId]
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
    batchNumber?: string;
    expiryDate?: string;
    requiresSerialTracking?: boolean;
    variantMeta?: string;
    imageUrl?: string;
    image_url?: string;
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
      const batch = item.batchNumber || null;
      const expiry = item.expiryDate || null;
      const serialTracked = Boolean(item.requiresSerialTracking);
      const meta = item.variantMeta || '';
      const imgUrl = item.imageUrl || item.image_url || null;

      const res = await pool.query(
        `INSERT INTO inventory_items (branch_id, sku_code, item_name, category, brand, cost_price, selling_price, stock_quantity, business_type, batch_number, expiry_date, requires_serial_tracking, variant_meta, image_url)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
         ON CONFLICT (sku_code) DO UPDATE SET
           branch_id = EXCLUDED.branch_id,
           item_name = EXCLUDED.item_name,
           category = EXCLUDED.category,
           brand = EXCLUDED.brand,
           cost_price = EXCLUDED.cost_price,
           selling_price = EXCLUDED.selling_price,
           stock_quantity = EXCLUDED.stock_quantity,
           business_type = EXCLUDED.business_type,
           batch_number = COALESCE(EXCLUDED.batch_number, inventory_items.batch_number),
           expiry_date = COALESCE(EXCLUDED.expiry_date, inventory_items.expiry_date),
           requires_serial_tracking = EXCLUDED.requires_serial_tracking,
           variant_meta = EXCLUDED.variant_meta,
           image_url = COALESCE(EXCLUDED.image_url, inventory_items.image_url)
         RETURNING *`,
        [safeBranchId, sku, name, cat, brand, cost, selling, qty, businessType, batch, expiry, serialTracked, meta, imgUrl]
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

/**
 * SALES AGENTS, FIELD LEAD LOGS & COMMISSIONS CRUD
 */
export async function getSalesAgentPortalSnapshot() {
  try {
    const [agentsRes, leadsRes, commsRes] = await Promise.all([
      db.select().from(salesAgents).orderBy(desc(salesAgents.createdAt)),
      db.select().from(agentLeadLogs).orderBy(desc(agentLeadLogs.createdAt)),
      db.select().from(agentCommissions).orderBy(desc(agentCommissions.createdAt)),
    ]);
    return {
      agents: agentsRes,
      leads: leadsRes,
      commissions: commsRes,
    };
  } catch (error) {
    console.error('Failed to load sales agent portal snapshot:', error);
    return { agents: [], leads: [], commissions: [] };
  }
}

export async function createOrUpdateSalesAgentRecord(input: {
  id?: string;
  fullName: string;
  phoneNumber: string;
  email?: string;
  referralCode: string;
  tier?: 'scout' | 'closer' | 'channel_partner';
  bankName?: string;
  accountNumber?: string;
  accountName?: string;
}) {
  const safeTier =
    input.tier === 'closer' || input.tier === 'channel_partner' ? input.tier : 'scout';
  const res = await pool.query(
    `INSERT INTO sales_agents (full_name, phone_number, email, referral_code, tier, bank_name, account_number, account_name, is_active)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, true)
     ON CONFLICT (referral_code) DO UPDATE SET
       full_name = EXCLUDED.full_name,
       phone_number = EXCLUDED.phone_number,
       email = COALESCE(EXCLUDED.email, sales_agents.email),
       tier = EXCLUDED.tier,
       bank_name = COALESCE(EXCLUDED.bank_name, sales_agents.bank_name),
       account_number = COALESCE(EXCLUDED.account_number, sales_agents.account_number),
       account_name = COALESCE(EXCLUDED.account_name, sales_agents.account_name)
     RETURNING *`,
    [
      input.fullName.trim(),
      input.phoneNumber.trim(),
      input.email?.trim() || null,
      input.referralCode.trim().toUpperCase().slice(0, 20),
      safeTier,
      input.bankName?.trim() || null,
      input.accountNumber?.trim().slice(0, 10) || null,
      input.accountName?.trim() || null,
    ]
  );
  return res.rows[0];
}

export async function updateSalesAgentBankDetailsRecord(input: {
  agentId: string;
  bankName: string;
  accountNumber: string;
  accountName: string;
  tier?: 'scout' | 'closer' | 'channel_partner';
}) {
  if (!UUID_REGEX.test(input.agentId)) {
    return null;
  }
  const res = await pool.query(
    `UPDATE sales_agents
     SET bank_name = $2,
         account_number = $3,
         account_name = $4,
         tier = COALESCE($5, tier)
     WHERE id = $1
     RETURNING *`,
    [
      input.agentId,
      input.bankName.trim(),
      input.accountNumber.trim().slice(0, 10),
      input.accountName.trim().toUpperCase(),
      input.tier || null,
    ]
  );
  return res.rows[0];
}

export async function createAgentLeadLogRecord(input: {
  agentId: string;
  storeName: string;
  businessType: string;
  contactPerson: string;
  phoneNumber: string;
  address: string;
  demoStatus: string;
  notes?: string;
  storePhotoUrl?: string;
}) {
  const safeAgentId = UUID_REGEX.test(input.agentId)
    ? input.agentId
    : '77777777-7777-4777-8777-777777777701';
  const validStatuses = ['visited', 'demo_completed', 'csv_collected', 'converted_paid', 'rejected'];
  const safeStatus = validStatuses.includes(input.demoStatus) ? input.demoStatus : 'visited';

  const res = await pool.query(
    `INSERT INTO agent_lead_logs (agent_id, store_name, business_type, contact_person, phone_number, address, demo_status, notes, store_photo_url)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING *`,
    [
      safeAgentId,
      input.storeName.trim(),
      input.businessType.trim(),
      input.contactPerson.trim(),
      input.phoneNumber.trim(),
      input.address.trim(),
      safeStatus,
      input.notes?.trim() || '',
      input.storePhotoUrl || '/icon.svg',
    ]
  );
  return res.rows[0];
}

export async function createAgentCommissionRecord(input: {
  agentId: string;
  orgId?: string;
  subscriptionTier: string;
  revenueType: 'month_1_saas' | 'month_2_renewal' | 'csv_setup_fee' | 'hardware_kit';
  grossAmount: number;
  commissionPercentage: number;
  commissionEarned: number;
  payoutStatus?: 'pending_7day_hold' | 'approved_ready' | 'paid_out' | 'clawback';
}) {
  const safeAgentId = UUID_REGEX.test(input.agentId)
    ? input.agentId
    : '77777777-7777-4777-8777-777777777701';
  const safeOrgId = toSafeOrgUUID(input.orgId);
  const safePayoutStatus = input.payoutStatus || 'pending_7day_hold';

  const res = await pool.query(
    `INSERT INTO agent_commissions (agent_id, org_id, subscription_tier, revenue_type, gross_amount, commission_percentage, commission_earned, payout_status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING *`,
    [
      safeAgentId,
      safeOrgId,
      input.subscriptionTier,
      input.revenueType,
      Number(input.grossAmount) || 0,
      Number(input.commissionPercentage) || 50,
      Number(input.commissionEarned) || 0,
      safePayoutStatus,
    ]
  );
  return res.rows[0];
}

export async function markAgentCommissionsPaidRecord(commissionIds?: string[]) {
  if (commissionIds && commissionIds.length > 0) {
    const validIds = commissionIds.filter((id) => UUID_REGEX.test(id));
    if (validIds.length > 0) {
      const res = await pool.query(
        `UPDATE agent_commissions
         SET payout_status = 'paid_out', paid_at = NOW()
         WHERE id = ANY($1::uuid[]) AND payout_status IN ('pending_7day_hold', 'approved_ready')
         RETURNING *`,
        [validIds]
      );
      return res.rows;
    }
  }
  const res = await pool.query(
    `UPDATE agent_commissions
     SET payout_status = 'paid_out', paid_at = NOW()
     WHERE payout_status IN ('pending_7day_hold', 'approved_ready')
     RETURNING *`
  );
  return res.rows;
}

const PURGEABLE_TABLES_ORDERED = [
  'incoming_transfers',
  'virtual_accounts',
  'agent_commissions',
  'agent_lead_logs',
  'sales_agents',
  'ai_autopilot_insights',
  'gift_cards',
  'loyalty_campaigns',
  'customers',
  'payment_legs',
  'invoice_line_items',
  'invoices',
  'inventory_items',
  'brand_types',
  'product_categories',
  'products',
  'shift_sessions',
  'registered_bank_accounts',
  'merchant_settlement_accounts',
  'users_roles',
  'users',
  'branches',
  'exchange_rates',
  'organizations',
] as const;

export async function purgeAllDatabaseTablesRecord(): Promise<{
  clearedTables: string[];
  skippedReason?: string;
}> {
  if (!process.env.SQL_HOST && !process.env.SQL_DB_NAME) {
    return { clearedTables: [], skippedReason: 'database_not_configured' };
  }

  const client = await pool.connect().catch(() => null);
  if (!client) {
    return { clearedTables: [], skippedReason: 'database_unreachable' };
  }

  const clearedTables: string[] = [];
  try {
    const existingRes = await client.query<{ table_name: string }>(
      `SELECT table_name
       FROM information_schema.tables
       WHERE table_schema = 'public' AND table_name = ANY($1::text[])`,
      [Array.from(PURGEABLE_TABLES_ORDERED)]
    );
    const existingSet = new Set(existingRes.rows.map((r) => r.table_name));

    await client.query('BEGIN');
    for (const tableName of PURGEABLE_TABLES_ORDERED) {
      if (existingSet.has(tableName)) {
        await client.query(`DELETE FROM "${tableName}"`);
        clearedTables.push(tableName);
      }
    }
    await client.query('COMMIT');
    return { clearedTables };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    console.warn('Non-fatal error purging database sandbox records:', error);
    return { clearedTables: [], skippedReason: 'database_purge_error' };
  } finally {
    client.release();
  }
}


