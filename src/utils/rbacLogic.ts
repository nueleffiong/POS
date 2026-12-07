import { StaffRole, AppRoute, ActiveModule, ShiftSession } from '../types/paysync';

export type RbacPermission =
  | 'pos_checkout'
  | 'view_catalog'
  | 'open_cash_drawer'
  | 'view_pnl'
  | 'view_net_margins'
  | 'view_cost_prices'
  | 'configure_payment_gateways'
  | 'manage_staff_roles'
  | 'view_all_cashier_shifts'
  | 'supervisor_void_discount_override'
  | 'manage_branch_inventory'
  | 'manage_global_settings'
  | 'access_ai_copilot_cfo'
  | 'manage_hr_payroll';

export interface RoleConfig {
  role: StaffRole;
  title: string;
  badge: string;
  badgeBg: string;
  badgeText: string;
  description: string;
  summary: string;
  permissions: RbacPermission[];
}

export const ROLE_CONFIGURATIONS: Record<StaffRole, RoleConfig> = {
  cashier: {
    role: 'cashier',
    title: 'Floor Staff / Cashier',
    badge: 'Cashier',
    badgeBg: 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400',
    badgeText: 'text-emerald-400',
    description: 'Floor checkout, POS barcode scanning, till drawer balancing.',
    summary: 'Restricted strictly to active POS till transactions. Zero access to cost prices, business P&L, or payment gateways.',
    permissions: ['pos_checkout', 'view_catalog', 'open_cash_drawer'],
  },
  supervisor: {
    role: 'supervisor',
    title: 'Shift Supervisor / Assistant Manager',
    badge: 'Supervisor',
    badgeBg: 'bg-indigo-500/10 border-indigo-500/20 text-indigo-400',
    badgeText: 'text-indigo-400',
    description: 'Branch shift supervision, 4-digit PIN supervisor overrides (voids/discounts), till reconciliation.',
    summary: 'Branch floor control, shift audit approvals, inventory adjustments, and supervisor overrides.',
    permissions: [
      'pos_checkout',
      'view_catalog',
      'open_cash_drawer',
      'supervisor_void_discount_override',
      'manage_branch_inventory',
      'view_all_cashier_shifts',
      'manage_staff_roles',
    ],
  },
  manager: {
    role: 'manager',
    title: 'Branch Manager',
    badge: 'Branch Manager',
    badgeBg: 'bg-blue-500/10 border-blue-500/20 text-blue-400',
    badgeText: 'text-blue-400',
    description: 'Branch oversight, local stock replenishment, staff scheduling, supervisor overrides.',
    summary: 'Full operational control over local branch inventory, staff shifts, and branch reconciliation.',
    permissions: [
      'pos_checkout',
      'view_catalog',
      'open_cash_drawer',
      'supervisor_void_discount_override',
      'manage_branch_inventory',
      'view_all_cashier_shifts',
      'manage_staff_roles',
    ],
  },
  stock_manager: {
    role: 'stock_manager',
    title: 'Inventory & Warehouse Specialist',
    badge: 'Stock Manager',
    badgeBg: 'bg-amber-500/10 border-amber-500/20 text-amber-400',
    badgeText: 'text-amber-400',
    description: 'GRN intake, inter-branch stock transfers, reorder levels and vendor stock management.',
    summary: 'Specialized warehouse and branch inventory management with supplier invoice intake.',
    permissions: ['view_catalog', 'manage_branch_inventory'],
  },
  hr_payroll: {
    role: 'hr_payroll',
    title: 'People Operations Coordinator',
    badge: 'People Ops',
    badgeBg: 'bg-[#2563EB]/10 border-[#2563EB]/25 text-[#2563EB]',
    badgeText: 'text-[#2563EB]',
    description: 'Staff onboarding roster, branch assignments, and shift schedule coordination (salary & payroll runs are Owner/Admin only).',
    summary: 'Branch directory and shift visibility. Salary figures, compensation edits, and payroll runs remain restricted strictly to Owner and Admin.',
    permissions: [
      'view_all_cashier_shifts',
      'manage_staff_roles',
    ],
  },
  owner: {
    role: 'owner',
    title: 'Business Owner / Merchant Admin',
    badge: 'Merchant Owner',
    badgeBg: 'bg-purple-500/10 border-purple-500/20 text-purple-300',
    badgeText: 'text-purple-300',
    description: 'Global multi-branch visibility, consolidated P&L, payment gateways, and executive AI CFO.',
    summary: 'Unrestricted merchant authority across all store branches, payment accounts, staff roles, and margins.',
    permissions: [
      'pos_checkout',
      'view_catalog',
      'open_cash_drawer',
      'view_pnl',
      'view_net_margins',
      'view_cost_prices',
      'configure_payment_gateways',
      'manage_staff_roles',
      'view_all_cashier_shifts',
      'supervisor_void_discount_override',
      'manage_branch_inventory',
      'manage_global_settings',
      'access_ai_copilot_cfo',
      'manage_hr_payroll',
    ],
  },
  sales_agent: {
    role: 'sales_agent',
    title: 'Field Sales & Referral Partner',
    badge: 'Sales Agent',
    badgeBg: 'bg-emerald-500/10 border-emerald-500/20 text-emerald-300',
    badgeText: 'text-emerald-300',
    description: 'Field store scouting, live merchant demos, and partner commission tracking.',
    summary: 'Partner Portal access to log field store leads, view converted merchants, and track weekly Friday Naira payouts.',
    permissions: ['view_catalog'],
  },
  paysyncos_internal_admin: {
    role: 'paysyncos_internal_admin',
    title: 'MbiteOS Admin',
    badge: 'MbiteOS Admin',
    badgeBg: 'bg-blue-500/10 border-blue-500/20 text-blue-600',
    badgeText: 'text-blue-600',
    description: 'Platform-wide tenant oversight, global SaaS billing, and sales agent Friday batch payouts.',
    summary: 'Exclusive internal MbiteOS platform operations and partner commission settlement.',
    permissions: [
      'pos_checkout',
      'view_catalog',
      'open_cash_drawer',
      'view_pnl',
      'view_net_margins',
      'view_cost_prices',
      'configure_payment_gateways',
      'manage_staff_roles',
      'view_all_cashier_shifts',
      'supervisor_void_discount_override',
      'manage_branch_inventory',
      'manage_global_settings',
      'access_ai_copilot_cfo',
      'manage_hr_payroll',
    ],
  },
};

/**
 * Checks if a specific staff role has permission to execute an action
 */
export function hasPermission(role: StaffRole, permission: RbacPermission): boolean {
  const config = ROLE_CONFIGURATIONS[role];
  if (!config) return false;
  return config.permissions.includes(permission);
}

/**
 * Route protection check
 */
export function canAccessRoute(
  role: StaffRole,
  route: AppRoute
): { allowed: boolean; redirectTo: AppRoute; reason?: string } {
  // Public/Auth routes are universally accessible
  if (
    [
      '/',
      '/register',
      '/onboarding',
      '/app/login',
      '/app/signup',
      '/app/forgot-password',
      '/app/billing',
      '/app/dashboard/settings/billing',
    ].includes(route)
  ) {
    return { allowed: true, redirectTo: route };
  }

  // Sales Agent Portal Isolation: /app/agent/* strictly requires sales_agent or paysyncos_internal_admin
  if (
    route === '/app/agent' ||
    route === '/app/agent/dashboard' ||
    route === '/app/agent/leads' ||
    route === '/app/agent/earnings'
  ) {
    if (role === 'sales_agent' || role === 'paysyncos_internal_admin') {
      return { allowed: true, redirectTo: route };
    }
    return {
      allowed: false,
      redirectTo: '/app/dashboard',
      reason:
        '403 Forbidden — Access Restricted: The Sales Agent Portal is strictly isolated to authenticated Sales Agents and MbiteOS Admins.',
    };
  }

  // Super Admin Isolation: /app/admin and /app/dashboard/admin/agents strictly require paysyncos_internal_admin
  if (
    route === '/app/admin' ||
    route === '/app/admin/merchants' ||
    route === '/app/admin/pricing-manager' ||
    route === '/app/dashboard/admin/agents'
  ) {
    if (role === 'paysyncos_internal_admin') {
      return { allowed: true, redirectTo: route };
    }
    return {
      allowed: false,
      redirectTo: '/app/dashboard',
      reason: '404 Not Found — Restricted to MbiteOS Admins.',
    };
  }

  // POS & own Sales/Shift History route is open to cashier, supervisor, manager, owner, paysyncos_internal_admin
  if (route === '/app/pos' || route === '/pos/sales-shifts') {
    return { allowed: true, redirectTo: route };
  }

  // General dashboard requires non-cashier roles
  if (route === '/app/dashboard') {
    if (role === 'cashier') {
      return {
        allowed: false,
        redirectTo: '/app/pos',
        reason: 'Floor cashiers are restricted to POS checkout only.',
      };
    }
    return { allowed: true, redirectTo: '/app/dashboard' };
  }

  // Gateway and Hardware settings require Owner privileges
  if (
    route === '/app/dashboard/settings/hardware-payments' ||
    route === '/app/dashboard/settings/regional-setup'
  ) {
    if (role === 'owner' || role === 'paysyncos_internal_admin') {
      return { allowed: true, redirectTo: route };
    }
    return {
      allowed: false,
      redirectTo: '/app/pos',
      reason: 'Payment rail configurations and hardware credentials require Owner privileges.',
    };
  }

  // Live Bank Alert Ledger Stream requires Owner, Branch Manager, or Supervisor
  if (route === '/app/dashboard/ledger-stream') {
    if (
      role === 'owner' ||
      role === 'manager' ||
      role === 'supervisor' ||
      role === 'paysyncos_internal_admin'
    ) {
      return { allowed: true, redirectTo: route };
    }
    return {
      allowed: false,
      redirectTo: '/app/pos',
      reason: 'Floor cashiers are restricted from global ledger stream. Use active POS live drawer.',
    };
  }

  // B2B Invoices & Quotes and Bank Reconciliation require Store Owner or Manager
  if (route === '/finance/reconciliation' || route === '/finance/invoices') {
    if (
      role === 'owner' ||
      role === 'manager' ||
      role === 'paysyncos_internal_admin'
    ) {
      return { allowed: true, redirectTo: route };
    }
    return {
      allowed: false,
      redirectTo: '/app/pos',
      reason:
        route === '/finance/invoices'
          ? 'Invoices & Quotes requires Store Owner or Manager privileges.'
          : 'Bank & Sales Reconciliation requires Store Owner or Manager privileges.',
    };
  }

  // Merchant Settlement Bank Accounts, Branches, Business Profile, Inventory, Suppliers & Restock, Shifts, Campaigns, AI Sentinel & Hardware Hub
  if (
    route === '/app/dashboard/branches' ||
    route === '/workspace/branches' ||
    route === '/app/dashboard/settings/business-profile' ||
    route === '/app/dashboard/settings/branches' ||
    route === '/app/dashboard/inventory' ||
    route === '/inventory/suppliers' ||
    route === '/app/dashboard/settings/bank-accounts' ||
    route === '/app/dashboard/settings/terminals' ||
    route === '/app/dashboard/settings/hardware' ||
    route === '/app/dashboard/shifts' ||
    route === '/app/dashboard/campaigns' ||
    route === '/app/dashboard/ai-sentinel'
  ) {
    if (
      role === 'owner' ||
      role === 'manager' ||
      role === 'paysyncos_internal_admin' ||
      ((route === '/app/dashboard/shifts' ||
        route === '/app/dashboard/inventory' ||
        route === '/inventory/suppliers' ||
        route === '/app/dashboard/settings/hardware') &&
        (role === 'supervisor' || role === 'stock_manager'))
    ) {
      return { allowed: true, redirectTo: route };
    }
    return {
      allowed: false,
      redirectTo: '/app/pos',
      reason: 'Branch management, bank registries, shift assignments, loyalty campaigns, and AI Autopilot require Branch Manager or Owner privileges.',
    };
  }

  // HR & Payroll requires strictly Owner or MbiteOS Admin role
  if (route === '/workspace/hr-payroll') {
    if (role === 'owner' || role === 'paysyncos_internal_admin') {
      return { allowed: true, redirectTo: route };
    }
    return {
      allowed: false,
      redirectTo: '/app/pos',
      reason: 'HR & Payroll access is strictly restricted to Owner and Admin roles.',
    };
  }

  // Team Roles & Staff Management require Owner or Branch Manager
  if (route === '/app/dashboard/settings/team-roles') {
    if (
      role === 'owner' ||
      role === 'manager' ||
      role === 'supervisor' ||
      role === 'paysyncos_internal_admin'
    ) {
      return { allowed: true, redirectTo: route };
    }
    return {
      allowed: false,
      redirectTo: '/app/pos',
      reason: 'Cashier role cannot access staff role assignment and shift audit controls.',
    };
  }

  return { allowed: true, redirectTo: route };
}

/**
 * Active Module protection check
 */
export function canAccessModule(
  role: StaffRole,
  module: ActiveModule
): { allowed: boolean; fallbackModule: ActiveModule; reason?: string } {
  if (
    module === 'landing' ||
    module === 'onboarding' ||
    module === 'cashier' ||
    module === 'shifts_hub' ||
    module === 'billing' ||
    module === 'public_storefront'
  ) {
    return { allowed: true, fallbackModule: module };
  }

  // Sales Agent Portal Isolation: Strictly restricted to sales_agent and paysyncos_internal_admin
  if (module === 'agent_portal') {
    if (role === 'sales_agent' || role === 'paysyncos_internal_admin') {
      return { allowed: true, fallbackModule: module };
    }
    return {
      allowed: false,
      fallbackModule: 'owner',
      reason:
        '403 Forbidden — Access Restricted: The Sales Agent Portal is strictly isolated to authenticated Sales Agents and MbiteOS Admins.',
    };
  }

  // Super Admin Isolation: Only paysyncos_internal_admin can access superadmin, admin_agents, or admin
  if (module === 'superadmin' || module === 'admin_agents' || module === 'admin') {
    if (role === 'paysyncos_internal_admin') {
      return { allowed: true, fallbackModule: module };
    }
    return {
      allowed: false,
      fallbackModule: 'owner',
      reason: '404 Not Found — Super Admin tools and agent payout approvals are isolated to MbiteOS administrators.',
    };
  }

  // Sales Agents are strictly isolated to agent_portal, landing, cashier (demo)
  if (role === 'sales_agent') {
    return {
      allowed: false,
      fallbackModule: 'agent_portal',
      reason: 'Sales Agent role is restricted to Field Partner Portal.',
    };
  }

  // Cashiers are restricted strictly to Cashier POS
  if (role === 'cashier') {
    return {
      allowed: false,
      fallbackModule: 'cashier',
      reason: 'Cashiers have restricted access to active POS checkout only.',
    };
  }

  // Supervisors and Branch Managers
  if (role === 'supervisor' || role === 'manager') {
    if (
      module === 'inventory' ||
      module === 'suppliers_restock' ||
      module === 'storefront_settings' ||
      module === 'team_roles' ||
      module === 'copilot' ||
      module === 'branches_hub' ||
      module === 'business_profile' ||
      module === 'business_wizard' ||
      module === 'hardware_hub' ||
      ((module === 'bank_accounts' ||
        module === 'bank_reconciliation' ||
        module === 'invoices_hub' ||
        module === 'campaigns_hub' ||
        module === 'ai_sentinel') &&
        role === 'manager')
    ) {
      return { allowed: true, fallbackModule: module };
    }
    return {
      allowed: false,
      fallbackModule: 'cashier',
      reason: 'Global financial statements and SaaS settings require Owner privileges.',
    };
  }

  if (role === 'stock_manager') {
    if (
      module === 'inventory' ||
      module === 'suppliers_restock' ||
      module === 'hardware_hub'
    ) {
      return { allowed: true, fallbackModule: module };
    }
    return {
      allowed: false,
      fallbackModule: 'inventory',
      reason: 'Inventory managers have access restricted to catalog, restocks and transfers.',
    };
  }

  // HR & Payroll is restricted strictly to Owner and MbiteOS Admin roles
  if (module === 'hr_payroll') {
    if (role === 'owner' || role === 'paysyncos_internal_admin') {
      return { allowed: true, fallbackModule: module };
    }
    return {
      allowed: false,
      fallbackModule: role === 'hr_payroll' ? 'team_roles' : 'owner',
      reason: 'HR & Payroll is strictly restricted to Owner and Admin roles.',
    };
  }

  if (role === 'hr_payroll') {
    if (module === 'team_roles' || module === 'branches_hub') {
      return { allowed: true, fallbackModule: module };
    }
    return {
      allowed: false,
      fallbackModule: 'team_roles',
      reason: 'HR & Payroll salary runs are restricted to Owner and Admin roles.',
    };
  }

  // Standard Owner has access to all merchant modules (excluding Super Admin and Sales Agent Portal)
  return { allowed: true, fallbackModule: module };
}

/**
 * Filter visible navigation items based on user role
 */
export function getPermittedModulesForRole(role: StaffRole): ActiveModule[] {
  if (role === 'sales_agent') {
    return ['agent_portal', 'landing'];
  }
  if (role === 'cashier') {
    return ['cashier', 'landing'];
  }
  if (role === 'supervisor') {
    return ['cashier', 'shifts_hub', 'branches_hub', 'business_profile', 'inventory', 'suppliers_restock', 'hardware_hub', 'team_roles', 'copilot', 'landing'];
  }
  if (role === 'manager') {
    return [
      'cashier',
      'branches_hub',
      'business_profile',
      'inventory',
      'suppliers_restock',
      'shifts_hub',
      'invoices_hub',
      'bank_accounts',
      'bank_reconciliation',
      'campaigns_hub',
      'ai_sentinel',
      'hardware_hub',
      'business_wizard',
      'team_roles',
      'copilot',
      'landing',
    ];
  }
  if (role === 'stock_manager') {
    return ['inventory', 'suppliers_restock', 'hardware_hub', 'cashier', 'landing'];
  }
  if (role === 'hr_payroll') {
    return ['team_roles', 'shifts_hub', 'branches_hub', 'cashier', 'landing'];
  }
  if (role === 'paysyncos_internal_admin') {
    return [
      'cashier',
      'branches_hub',
      'business_profile',
      'inventory',
      'suppliers_restock',
      'shifts_hub',
      'invoices_hub',
      'bank_accounts',
      'bank_reconciliation',
      'campaigns_hub',
      'ai_sentinel',
      'hardware_hub',
      'business_wizard',
      'bookkeeping',
      'owner',
      'team_roles',
      'hr_payroll',
      'billing',
      'agent_portal',
      'admin_agents',
      'superadmin',
      'copilot',
      'landing',
    ];
  }
  // Standard Merchant Owner (Super Admin & Sales Agent Portal completely hidden)
  return [
    'cashier',
    'branches_hub',
    'business_profile',
    'inventory',
    'suppliers_restock',
    'shifts_hub',
    'invoices_hub',
    'bank_accounts',
    'bank_reconciliation',
    'campaigns_hub',
    'ai_sentinel',
    'hardware_hub',
    'business_wizard',
    'bookkeeping',
    'owner',
    'regional_setup',
    'team_roles',
    'hr_payroll',
    'billing',
    'copilot',
    'landing',
  ];
}

/**
 * Mask sensitive cost prices for floor cashiers
 */
export function maskCostPriceForRole(role: StaffRole, costPrice: number): number | null {
  if (role === 'cashier') {
    return null;
  }
  return costPrice;
}

/**
 * Mask gross profit margins for floor cashiers
 */
export function maskMarginForRole(role: StaffRole, margin: number): number | null {
  if (role === 'cashier') {
    return null;
  }
  return margin;
}

/**
 * Starting cash drawer float validator
 */
export function validateStartingFloat(amount: number): { isValid: boolean; error?: string } {
  if (isNaN(amount) || amount === null || amount === undefined) {
    return { isValid: false, error: 'Please enter a valid starting cash float.' };
  }
  if (amount < 0) {
    return { isValid: false, error: 'Starting cash float cannot be negative.' };
  }
  if (amount > 500000) {
    return { isValid: false, error: 'Starting cash float exceeds maximum single drawer limit of ₦500,000.' };
  }
  return { isValid: true };
}

/**
 * Physical counted cash validator
 */
export function validatePhysicalCashCount(amount: number): { isValid: boolean; error?: string } {
  if (isNaN(amount) || amount === null || amount === undefined) {
    return { isValid: false, error: 'Please enter a valid physical cash count.' };
  }
  if (amount < 0) {
    return { isValid: false, error: 'Physical cash counted cannot be negative.' };
  }
  return { isValid: true };
}

/**
 * Expected Cash in drawer calculation: Starting Float + Cash Sales
 */
export function calculateShiftExpectedCash(startingFloat: number, cashSales: number): number {
  const safeFloat = Number(startingFloat) || 0;
  const safeCashSales = Number(cashSales) || 0;
  return safeFloat + safeCashSales;
}

/**
 * Cash drawer discrepancy calculator
 */
export function calculateShiftDiscrepancy(
  expectedCash: number,
  actualCounted: number
): {
  discrepancy: number;
  discrepancyType: 'balanced' | 'shortage' | 'excess';
  formattedVariance: string;
  isFlaggedAuditRequired: boolean;
} {
  const variance = actualCounted - expectedCash;
  const absVariance = Math.abs(variance);

  let discrepancyType: 'balanced' | 'shortage' | 'excess' = 'balanced';
  if (variance < -50) {
    discrepancyType = 'shortage';
  } else if (variance > 50) {
    discrepancyType = 'excess';
  }

  // If shortage or excess exceeds ₦2,000, mark as high-priority audit required
  const isFlaggedAuditRequired = absVariance >= 2000;

  const formattedVariance =
    variance === 0
      ? '₦0 (Balanced)'
      : variance > 0
      ? `+₦${absVariance.toLocaleString()} (Excess)`
      : `-₦${absVariance.toLocaleString()} (Shortage)`;

  return {
    discrepancy: variance,
    discrepancyType,
    formattedVariance,
    isFlaggedAuditRequired,
  };
}

/**
 * Generate a random 4-digit numeric supervisor override PIN
 */
export function generateSupervisorPin(): string {
  return Math.floor(1000 + Math.random() * 9000).toString();
}

/**
 * Validate that a PIN is exactly 4 numeric digits
 */
export function validatePinFormat(pin: string): boolean {
  return /^\d{4}$/.test(pin.trim());
}

/**
 * Verifies supervisor PIN against authorized staff list
 */
export function verifyStaffPin(
  pin: string,
  staffList: { id: string; name: string; role: StaffRole; pin: string; status: string }[]
): { isValid: boolean; staff?: { id: string; name: string; role: StaffRole }; error?: string } {
  if (!validatePinFormat(pin)) {
    return { isValid: false, error: 'PIN must be exactly 4 numeric digits.' };
  }

  const match = staffList.find(
    (s) =>
      s.pin === pin.trim() &&
      s.status === 'active' &&
      (s.role === 'supervisor' || s.role === 'manager' || s.role === 'owner')
  );

  if (!match) {
    return {
      isValid: false,
      error: 'Invalid PIN or unauthorized role. Only Supervisors, Managers, or Owners can authorize this action.',
    };
  }

  return {
    isValid: true,
    staff: { id: match.id, name: match.name, role: match.role },
  };
}

export interface Agent4ReconciliationPermissions {
  canView: boolean;
  canUploadAndInspect: boolean;
  canSignOffAndLock: boolean;
  canResolveMissingCredit: boolean;
}

/**
 * Agent 4: Bank & Sales Reconciliation RBAC Guardrails
 * - Store Owner (owner / paysyncos_internal_admin): Full access including Sign Off & Lock and Mark Missing Credit Resolved.
 * - Admin / Manager (manager): Can upload statements, inspect exceptions, and stage draft notes,
 *   but Sign Off & Lock and Mark Missing Credit Resolved are locked (Store Owner approval required).
 * - Cashier / Supervisor / Fulfillment / Dispatch: Completely hidden.
 */
export function getAgent4Permissions(
  role?: StaffRole | null
): Agent4ReconciliationPermissions {
  if (role === 'owner' || role === 'paysyncos_internal_admin') {
    return {
      canView: true,
      canUploadAndInspect: true,
      canSignOffAndLock: true,
      canResolveMissingCredit: true,
    };
  }
  if (role === 'manager') {
    return {
      canView: true,
      canUploadAndInspect: true,
      canSignOffAndLock: false,
      canResolveMissingCredit: false,
    };
  }
  return {
    canView: false,
    canUploadAndInspect: false,
    canSignOffAndLock: false,
    canResolveMissingCredit: false,
  };
}

