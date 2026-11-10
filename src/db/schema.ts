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
  countryCode: varchar('country_code', { length: 3 }).default('NGA').notNull(),
  subscriptionTier: text('subscription_tier').default('Enterprise').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

// 2. branches
export const branches = pgTable('branches', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id')
    .references(() => organizations.id, { onDelete: 'cascade' })
    .notNull(),
  branchName: text('branch_name').notNull(),
  locationAddress: text('location_address').notNull(),
  whatsappAlertNumber: text('whatsapp_alert_number').notNull(),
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

// 4. shift_sessions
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

// 5. products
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

// 8. virtual_accounts
export const virtualAccounts = pgTable('virtual_accounts', {
  id: uuid('id').defaultRandom().primaryKey(),
  businessId: uuid('business_id')
    .references(() => organizations.id, { onDelete: 'cascade' })
    .notNull(),
  branchId: uuid('branch_id')
    .references(() => branches.id, { onDelete: 'cascade' })
    .notNull(),
  terminalId: uuid('terminal_id').unique(),
  provider: text('provider').notNull(), // 'moniepoint', 'paystack', 'opay', 'squad'
  accountNumber: text('account_number').notNull().unique(),
  accountName: text('account_name'),
  isActive: boolean('is_active').default(true).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

// 9. incoming_transfers (The Live Alert Ledger with Double-Claim Protection)
export const incomingTransfers = pgTable(
  'incoming_transfers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .references(() => branches.id, { onDelete: 'cascade' })
      .notNull(),
    terminalId: uuid('terminal_id'),
    sessionId: varchar('session_id', { length: 50 }).notNull().unique(), // Strict double-claim protection
    amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
    senderName: text('sender_name').notNull(),
    senderBank: text('sender_bank').notNull(),
    destinationAccount: text('destination_account')
      .references(() => virtualAccounts.accountNumber, { onDelete: 'cascade' })
      .notNull(),
    status: text('status').default('unclaimed').notNull(),
    claimedByCashierId: uuid('claimed_by_cashier_id').references(() => users.id, { onDelete: 'set null' }),
    claimedAt: timestamp('claimed_at', { withTimezone: true }),
    rawPayload: jsonb('raw_payload'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check(
      'incoming_transfers_status_check',
      sql`${table.status} IN ('unclaimed', 'processing', 'claimed', 'flagged')`
    ),
  ]
);

// Relations
export const organizationsRelations = relations(organizations, ({ many }) => ({
  branches: many(branches),
  virtualAccounts: many(virtualAccounts),
}));

export const branchesRelations = relations(branches, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [branches.orgId],
    references: [organizations.id],
  }),
  roles: many(usersRoles),
  shifts: many(shiftSessions),
  products: many(products),
  invoices: many(invoices),
  virtualAccounts: many(virtualAccounts),
  transfers: many(incomingTransfers),
}));

export const usersRelations = relations(users, ({ many }) => ({
  roles: many(usersRoles),
  shifts: many(shiftSessions),
  invoices: many(invoices),
  claimedTransfers: many(incomingTransfers),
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
}));

export const paymentLegsRelations = relations(paymentLegs, ({ one }) => ({
  invoice: one(invoices, {
    fields: [paymentLegs.invoiceId],
    references: [invoices.id],
  }),
}));

export const virtualAccountsRelations = relations(virtualAccounts, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [virtualAccounts.businessId],
    references: [organizations.id],
  }),
  branch: one(branches, {
    fields: [virtualAccounts.branchId],
    references: [branches.id],
  }),
  transfers: many(incomingTransfers),
}));

export const incomingTransfersRelations = relations(incomingTransfers, ({ one }) => ({
  branch: one(branches, {
    fields: [incomingTransfers.branchId],
    references: [branches.id],
  }),
  virtualAccount: one(virtualAccounts, {
    fields: [incomingTransfers.destinationAccount],
    references: [virtualAccounts.accountNumber],
  }),
  claimedByCashier: one(users, {
    fields: [incomingTransfers.claimedByCashierId],
    references: [users.id],
  }),
}));
