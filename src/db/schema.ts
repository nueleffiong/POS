import { relations, sql } from 'drizzle-orm';
import {
  boolean,
  check,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

// Core Firebase-linked Users table (UUID PK so users_roles, shift_sessions, and invoices FKs reference UUID)
export const users = pgTable('users', {
  id: uuid('id').defaultRandom().primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  fullName: text('full_name'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

// 1. organizations
export const organizations = pgTable('organizations', {
  id: uuid('id').defaultRandom().primaryKey(),
  businessName: text('business_name').notNull(),
  baseCurrency: varchar('base_currency', { length: 3 }).default('NGN').notNull(),
  countryCode: varchar('country_code', { length: 3 }).default('NGA').notNull(),
  exchangeRates: jsonb('exchange_rates'),
  businessType: text('business_type').default('supermarket').notNull(),
  subscriptionTier: text('subscription_tier').default('enterprise').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

// 1b. exchange_rates (Global Multi-Currency Reference Table)
export const exchangeRates = pgTable('exchange_rates', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').references(() => organizations.id, { onDelete: 'cascade' }),
  baseCurrency: varchar('base_currency', { length: 3 }).default('NGN').notNull(),
  targetCurrency: varchar('target_currency', { length: 4 }).notNull(),
  rateInBasePerUnitTarget: numeric('rate_in_base_per_unit_target', {
    precision: 16,
    scale: 6,
  }).notNull(),
  source: text('source').default('live_market').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

// 2. branches
export const branches = pgTable('branches', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id')
    .references(() => organizations.id, { onDelete: 'cascade' })
    .notNull(),
  branchName: text('branch_name').notNull(),
  locationAddress: text('location_address').notNull(),
  managerName: text('manager_name').default('Unassigned Manager').notNull(),
  managerPhone: text('manager_phone').default('+234 800 000 0000').notNull(),
  managerEmail: text('manager_email').default('manager@paysyncos.africa').notNull(),
  whatsappAlertNumber: text('whatsapp_alert_number').notNull(),
  isActive: boolean('is_active').default(true).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

// 3. users_roles
export const usersRoles = pgTable(
  'users_roles',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    branchId: uuid('branch_id')
      .references(() => branches.id, { onDelete: 'cascade' })
      .notNull(),
    role: text('role').notNull(),
    supervisorPinHash: text('supervisor_pin_hash'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check(
      'users_roles_role_check',
      sql`${table.role} IN ('cashier', 'branch_manager', 'owner')`
    ),
  ]
);

// 4. registered_bank_accounts (The Vault)
export const registeredBankAccounts = pgTable('registered_bank_accounts', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id')
    .references(() => organizations.id, { onDelete: 'cascade' })
    .notNull(),
  branchId: uuid('branch_id')
    .references(() => branches.id, { onDelete: 'cascade' })
    .notNull(),
  bankName: text('bank_name').notNull(),
  accountNumber: varchar('account_number', { length: 10 }).notNull(),
  accountName: text('account_name').notNull(),
  isActive: boolean('is_active').default(true).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

// 5. shift_sessions
export const shiftSessions = pgTable(
  'shift_sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    cashierId: uuid('cashier_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    branchId: uuid('branch_id')
      .references(() => branches.id, { onDelete: 'cascade' })
      .notNull(),
    assignedBankAccountId: uuid('assigned_bank_account_id').references(
      () => registeredBankAccounts.id,
      { onDelete: 'set null' }
    ),
    terminalIdentifier: text('terminal_identifier'),
    clockInTime: timestamp('clock_in_time', { withTimezone: true }).defaultNow().notNull(),
    startingFloat: numeric('starting_float', { precision: 14, scale: 2 }).default('0').notNull(),
    closingCashCounted: numeric('closing_cash_counted', { precision: 14, scale: 2 }),
    status: text('status').default('active').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check('shift_sessions_status_check', sql`${table.status} IN ('active', 'closed')`),
  ]
);

// 5. products (legacy compatibility)
export const products = pgTable('products', {
  id: uuid('id').defaultRandom().primaryKey(),
  branchId: uuid('branch_id')
    .references(() => branches.id, { onDelete: 'cascade' })
    .notNull(),
  skuBarcode: text('sku_barcode').notNull(),
  productName: text('product_name').notNull(),
  category: text('category').notNull(),
  costPrice: numeric('cost_price', { precision: 14, scale: 2 }).notNull(),
  sellingPrice: numeric('selling_price', { precision: 14, scale: 2 }).notNull(),
  inStockQuantity: numeric('in_stock_quantity', { precision: 14, scale: 2 }).default('0').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

// 5b. product_categories (Multi-Vertical Category Registry)
export const productCategories = pgTable('product_categories', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id')
    .references(() => organizations.id, { onDelete: 'cascade' })
    .notNull(),
  categoryName: text('category_name').notNull(),
  businessType: text('business_type').default('supermarket').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

// 5c. brand_types (Multi-Vertical Brand Registry)
export const brandTypes = pgTable('brand_types', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id')
    .references(() => organizations.id, { onDelete: 'cascade' })
    .notNull(),
  brandName: text('brand_name').notNull(),
  businessType: text('business_type').default('supermarket').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

// 5d. inventory_items (Multi-Vertical Branch SKUs)
export const inventoryItems = pgTable('inventory_items', {
  id: uuid('id').defaultRandom().primaryKey(),
  branchId: uuid('branch_id')
    .references(() => branches.id, { onDelete: 'cascade' })
    .notNull(),
  brandId: uuid('brand_id').references(() => brandTypes.id, { onDelete: 'set null' }),
  categoryId: uuid('category_id').references(() => productCategories.id, { onDelete: 'set null' }),
  skuCode: text('sku_code').notNull().unique(),
  itemName: text('item_name').notNull(),
  category: text('category').notNull(),
  brand: text('brand').default('Generic').notNull(),
  costPrice: numeric('cost_price', { precision: 14, scale: 2 }).notNull(),
  sellingPrice: numeric('selling_price', { precision: 14, scale: 2 }).notNull(),
  stockQuantity: numeric('stock_quantity', { precision: 14, scale: 2 }).default('0').notNull(),
  businessType: text('business_type').default('supermarket').notNull(),
  batchNumber: text('batch_number'),
  expiryDate: text('expiry_date'),
  imageUrl: text('image_url'),
  requiresSerialTracking: boolean('requires_serial_tracking').default(false).notNull(),
  variantMetadata: jsonb('variant_metadata'),
  variantMeta: text('variant_meta'),
  totalUnitsSold: numeric('total_units_sold', { precision: 14, scale: 2 }).default('0').notNull(),
  totalRevenueGenerated: numeric('total_revenue_generated', { precision: 14, scale: 2 }).default('0').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

// 6. invoices
export const invoices = pgTable(
  'invoices',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .references(() => branches.id, { onDelete: 'cascade' })
      .notNull(),
    invoiceNumber: text('invoice_number').notNull().unique(),
    cashierId: uuid('cashier_id')
      .references(() => users.id, { onDelete: 'restrict' })
      .notNull(),
    totalGrossAmount: numeric('total_gross_amount', { precision: 14, scale: 2 }).notNull(),
    orderType: text('order_type').default('retail').notNull(),
    status: text('status').default('pending').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check(
      'invoices_order_type_check',
      sql`${table.orderType} IN ('retail', 'dine_in', 'takeaway')`
    ),
    check('invoices_status_check', sql`${table.status} IN ('pending', 'paid', 'voided')`),
  ]
);

// 6b. invoice_line_items (Binds Scanned Gadget IMEI/Serial Numbers to Customer Receipts)
export const invoiceLineItems = pgTable('invoice_line_items', {
  id: uuid('id').defaultRandom().primaryKey(),
  invoiceId: uuid('invoice_id')
    .references(() => invoices.id, { onDelete: 'cascade' })
    .notNull(),
  inventoryItemId: uuid('inventory_item_id').references(() => inventoryItems.id, {
    onDelete: 'set null',
  }),
  itemName: text('item_name').notNull(),
  quantity: numeric('quantity', { precision: 14, scale: 2 }).default('1').notNull(),
  unitPrice: numeric('unit_price', { precision: 14, scale: 2 }).notNull(),
  lineTotal: numeric('line_total', { precision: 14, scale: 2 }).notNull(),
  serialOrImeiNumber: text('serial_or_imei_number'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

// 7. payment_legs
export const paymentLegs = pgTable(
  'payment_legs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    invoiceId: uuid('invoice_id')
      .references(() => invoices.id, { onDelete: 'cascade' })
      .notNull(),
    paymentMethod: text('payment_method').notNull(),
    provider: text('provider').notNull(),
    grossAmount: numeric('gross_amount', { precision: 14, scale: 2 }).notNull(),
    referenceOrRrn: text('reference_or_rrn').notNull().unique(),
    status: text('status').default('pending').notNull(),
    verifiedAt: timestamp('verified_at', { withTimezone: true }),
  },
  (table) => [
    check(
      'payment_legs_method_check',
      sql`${table.paymentMethod} IN ('cash', 'bank_transfer', 'momo')`
    ),
    check(
      'payment_legs_status_check',
      sql`${table.status} IN ('pending', 'verified', 'failed')`
    ),
  ]
);

// 8. merchant_settlement_accounts
export const merchantSettlementAccounts = pgTable('merchant_settlement_accounts', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id')
    .references(() => organizations.id, { onDelete: 'cascade' })
    .notNull(),
  branchId: uuid('branch_id')
    .references(() => branches.id, { onDelete: 'cascade' })
    .notNull(),
  bankName: text('bank_name').notNull(),
  accountNumber: varchar('account_number', { length: 10 }).notNull(),
  accountName: text('account_name').notNull(),
  isPrimary: boolean('is_primary').default(true).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

// 9. customers
export const customers = pgTable('customers', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id')
    .references(() => organizations.id, { onDelete: 'cascade' })
    .notNull(),
  fullName: text('full_name').notNull(),
  phoneNumber: text('phone_number').notNull().unique(),
  email: text('email'),
  loyaltyPointsBalance: numeric('loyalty_points_balance', { precision: 14, scale: 2 })
    .default('0')
    .notNull(),
  totalSpend: numeric('total_spend', { precision: 14, scale: 2 }).default('0').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

// 10. loyalty_campaigns
export const loyaltyCampaigns = pgTable(
  'loyalty_campaigns',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    orgId: uuid('org_id')
      .references(() => organizations.id, { onDelete: 'cascade' })
      .notNull(),
    campaignName: text('campaign_name').notNull(),
    campaignType: text('campaign_type').notNull(),
    budgetAllocated: numeric('budget_allocated', { precision: 14, scale: 2 }).notNull(),
    budgetSpent: numeric('budget_spent', { precision: 14, scale: 2 }).default('0').notNull(),
    rewardValue: numeric('reward_value', { precision: 14, scale: 2 }).notNull(),
    status: text('status').default('active').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check(
      'loyalty_campaigns_type_check',
      sql`${table.campaignType} IN ('points_multiplier', 'discount_tier', 'gift_card')`
    ),
    check(
      'loyalty_campaigns_status_check',
      sql`${table.status} IN ('active', 'paused', 'exhausted')`
    ),
  ]
);

// 11. gift_cards
export const giftCards = pgTable('gift_cards', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id')
    .references(() => organizations.id, { onDelete: 'cascade' })
    .notNull(),
  code: text('code').notNull().unique(),
  initialValue: numeric('initial_value', { precision: 14, scale: 2 }).notNull(),
  currentBalance: numeric('current_balance', { precision: 14, scale: 2 }).notNull(),
  isRedeemed: boolean('is_redeemed').default(false).notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

// 12. ai_autopilot_insights
export const aiAutopilotInsights = pgTable(
  'ai_autopilot_insights',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    orgId: uuid('org_id')
      .references(() => organizations.id, { onDelete: 'cascade' })
      .notNull(),
    insightType: text('insight_type').notNull(),
    severity: text('severity').default('info').notNull(),
    message: text('message').notNull(),
    isRead: boolean('is_read').default(false).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check(
      'ai_autopilot_insights_severity_check',
      sql`${table.severity} IN ('info', 'warning', 'action_required')`
    ),
  ]
);

// Legacy table definitions retained solely for non-interactive drizzle-kit schema diffing
export const virtualAccounts = pgTable('virtual_accounts', {
  id: uuid('id').defaultRandom().primaryKey(),
  businessId: uuid('business_id')
    .references(() => organizations.id, { onDelete: 'cascade' })
    .notNull(),
  branchId: uuid('branch_id')
    .references(() => branches.id, { onDelete: 'cascade' })
    .notNull(),
  terminalId: uuid('terminal_id').unique(),
  provider: text('provider').notNull(),
  accountNumber: text('account_number').notNull().unique(),
  accountName: text('account_name'),
  isActive: boolean('is_active').default(true).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const incomingTransfers = pgTable('incoming_transfers', {
  id: uuid('id').defaultRandom().primaryKey(),
  branchId: uuid('branch_id')
    .references(() => branches.id, { onDelete: 'cascade' })
    .notNull(),
  terminalId: uuid('terminal_id'),
  sessionId: varchar('session_id', { length: 50 }).notNull().unique(),
  amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
  senderName: text('sender_name').notNull(),
  senderBank: text('sender_bank').notNull(),
  destinationAccount: text('destination_account').notNull(),
  status: text('status').default('unclaimed').notNull(),
  claimedByCashierId: uuid('claimed_by_cashier_id').references(() => users.id, { onDelete: 'set null' }),
  claimedAt: timestamp('claimed_at', { withTimezone: true }),
  rawPayload: jsonb('raw_payload'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

// Relations
export const organizationsRelations = relations(organizations, ({ many }) => ({
  branches: many(branches),
  settlementAccounts: many(merchantSettlementAccounts),
  registeredBankAccounts: many(registeredBankAccounts),
  productCategories: many(productCategories),
  brandTypes: many(brandTypes),
  customers: many(customers),
  loyaltyCampaigns: many(loyaltyCampaigns),
  giftCards: many(giftCards),
  aiAutopilotInsights: many(aiAutopilotInsights),
}));

export const branchesRelations = relations(branches, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [branches.orgId],
    references: [organizations.id],
  }),
  roles: many(usersRoles),
  shifts: many(shiftSessions),
  products: many(products),
  inventoryItems: many(inventoryItems),
  invoices: many(invoices),
  settlementAccounts: many(merchantSettlementAccounts),
}));

export const usersRelations = relations(users, ({ many }) => ({
  roles: many(usersRoles),
  shifts: many(shiftSessions),
  invoices: many(invoices),
}));

export const invoicesRelations = relations(invoices, ({ one, many }) => ({
  branch: one(branches, {
    fields: [invoices.branchId],
    references: [branches.id],
  }),
  cashier: one(users, {
    fields: [invoices.cashierId],
    references: [users.id],
  }),
  paymentLegs: many(paymentLegs),
  lineItems: many(invoiceLineItems),
}));

export const invoiceLineItemsRelations = relations(invoiceLineItems, ({ one }) => ({
  invoice: one(invoices, {
    fields: [invoiceLineItems.invoiceId],
    references: [invoices.id],
  }),
  inventoryItem: one(inventoryItems, {
    fields: [invoiceLineItems.inventoryItemId],
    references: [inventoryItems.id],
  }),
}));

export const paymentLegsRelations = relations(paymentLegs, ({ one }) => ({
  invoice: one(invoices, {
    fields: [paymentLegs.invoiceId],
    references: [invoices.id],
  }),
}));

// 13. sales_agents (Sales Agent & Referral Partner Portal)
export const salesAgents = pgTable(
  'sales_agents',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    fullName: text('full_name').notNull(),
    phoneNumber: text('phone_number').notNull().unique(),
    email: text('email'),
    referralCode: varchar('referral_code', { length: 20 }).notNull().unique(),
    tier: text('tier').default('scout').notNull(),
    bankName: text('bank_name'),
    accountNumber: varchar('account_number', { length: 10 }),
    accountName: text('account_name'),
    isActive: boolean('is_active').default(true).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check(
      'sales_agents_tier_check',
      sql`${table.tier} IN ('scout', 'closer', 'channel_partner')`
    ),
  ]
);

// 14. agent_lead_logs (Field Scouting & Demos)
export const agentLeadLogs = pgTable(
  'agent_lead_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    agentId: uuid('agent_id')
      .references(() => salesAgents.id, { onDelete: 'cascade' })
      .notNull(),
    storeName: text('store_name').notNull(),
    businessType: text('business_type').notNull(),
    contactPerson: text('contact_person').notNull(),
    phoneNumber: text('phone_number').notNull(),
    address: text('address').notNull(),
    demoStatus: text('demo_status').default('visited').notNull(),
    notes: text('notes'),
    storePhotoUrl: text('store_photo_url'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check(
      'agent_lead_logs_demo_status_check',
      sql`${table.demoStatus} IN ('visited', 'demo_completed', 'csv_collected', 'converted_paid', 'rejected')`
    ),
  ]
);

// 15. agent_commissions (Ledger & Payout Tracking)
export const agentCommissions = pgTable(
  'agent_commissions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    agentId: uuid('agent_id')
      .references(() => salesAgents.id, { onDelete: 'cascade' })
      .notNull(),
    orgId: uuid('org_id').references(() => organizations.id, { onDelete: 'set null' }),
    subscriptionTier: text('subscription_tier').notNull(),
    revenueType: text('revenue_type').notNull(),
    grossAmount: numeric('gross_amount', { precision: 12, scale: 2 }).notNull(),
    commissionPercentage: numeric('commission_percentage', { precision: 5, scale: 2 }).notNull(),
    commissionEarned: numeric('commission_earned', { precision: 12, scale: 2 }).notNull(),
    payoutStatus: text('payout_status').default('pending_7day_hold').notNull(),
    paidAt: timestamp('paid_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check(
      'agent_commissions_revenue_type_check',
      sql`${table.revenueType} IN ('month_1_saas', 'month_2_renewal', 'csv_setup_fee', 'hardware_kit')`
    ),
    check(
      'agent_commissions_payout_status_check',
      sql`${table.payoutStatus} IN ('pending_7day_hold', 'approved_ready', 'paid_out', 'clawback')`
    ),
  ]
);

export const salesAgentsRelations = relations(salesAgents, ({ one, many }) => ({
  user: one(users, {
    fields: [salesAgents.userId],
    references: [users.id],
  }),
  leadLogs: many(agentLeadLogs),
  commissions: many(agentCommissions),
}));

export const agentLeadLogsRelations = relations(agentLeadLogs, ({ one }) => ({
  agent: one(salesAgents, {
    fields: [agentLeadLogs.agentId],
    references: [salesAgents.id],
  }),
}));

export const agentCommissionsRelations = relations(agentCommissions, ({ one }) => ({
  agent: one(salesAgents, {
    fields: [agentCommissions.agentId],
    references: [salesAgents.id],
  }),
  organization: one(organizations, {
    fields: [agentCommissions.orgId],
    references: [organizations.id],
  }),
}));

