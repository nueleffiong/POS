import { ActiveModule, BusinessWorkspaceMode, Order, Product, StaffRole } from '../types/paysync';
import { canAccessModule } from './rbacLogic';

export const MBITE_OS_NAME = 'MbiteOS';
export const MBITE_OS_VERSION_BADGE = 'OS 2.6';
export const MBITE_OS_RETAIL_BADGE = 'RETAIL OS';

export interface MbiteOsNavItem {
  id: ActiveModule;
  label: string;
  route: string;
  section: 'point_of_sale' | 'inventory_catalog' | 'finance_ledger' | 'workspace';
  actionHint?: 'open_held_carts';
  requiresPro?: boolean;
}

export interface MbiteOsSidebarSection {
  id: 'point_of_sale' | 'inventory_catalog' | 'finance_ledger' | 'workspace';
  title: string;
  items: MbiteOsNavItem[];
}

export const MBITE_OS_SIDEBAR_SECTIONS: MbiteOsSidebarSection[] = [
  {
    id: 'point_of_sale',
    title: 'POINT OF SALE',
    items: [
      {
        id: 'cashier',
        label: 'POS Register Terminal',
        route: '/app/pos',
        section: 'point_of_sale',
      },
      {
        id: 'cashier',
        label: 'Held Carts',
        route: '/app/pos/queue',
        section: 'point_of_sale',
        actionHint: 'open_held_carts',
      },
    ],
  },
  {
    id: 'inventory_catalog',
    title: 'INVENTORY & CATALOG',
    items: [
      {
        id: 'inventory',
        label: 'Products & Stock',
        route: '/app/dashboard/inventory',
        section: 'inventory_catalog',
      },
      {
        id: 'suppliers_restock',
        label: 'Suppliers & Restock',
        route: '/inventory/suppliers',
        section: 'inventory_catalog',
      },
      {
        id: 'storefront_settings',
        label: 'Mbite Storefront Sync',
        route: '/app/dashboard/mbite',
        section: 'inventory_catalog',
      },
    ],
  },
  {
    id: 'finance_ledger',
    title: 'FINANCE & LEDGER',
    items: [
      {
        id: 'invoices_hub',
        label: 'Invoices & Quotes',
        route: '/finance/invoices',
        section: 'finance_ledger',
      },
      {
        id: 'owner',
        label: 'Sales & Reports',
        route: '/app/dashboard',
        section: 'finance_ledger',
      },
      {
        id: 'bookkeeping',
        label: 'Bookkeeping & Expenses',
        route: '/app/dashboard',
        section: 'finance_ledger',
      },
    ],
  },
  {
    id: 'workspace',
    title: 'WORKSPACE',
    items: [
      {
        id: 'branches_hub',
        label: 'Business & Branches',
        route: '/workspace/branches',
        section: 'workspace',
      },
      {
        id: 'campaigns_hub',
        label: 'Customers CRM',
        route: '/app/dashboard/campaigns',
        section: 'workspace',
      },
      {
        id: 'team_roles',
        label: 'Staff & RBAC Roles',
        route: '/app/dashboard/settings/team-roles',
        section: 'workspace',
      },
      {
        id: 'hr_payroll',
        label: 'HR & Payroll',
        route: '/workspace/hr-payroll',
        section: 'workspace',
        requiresPro: true,
      },
      {
        id: 'hardware_hub',
        label: 'Hardware & Receipts',
        route: '/app/dashboard/settings/hardware',
        section: 'workspace',
      },
      {
        id: 'security_audit',
        label: 'Security & Audit',
        route: '/workspace/security',
        section: 'workspace',
      },
    ],
  },
];

export interface MbiteOsSecondaryNavItem {
  id: ActiveModule;
  label: string;
  route: string;
  requiresPro?: boolean;
}

export const MBITE_OS_SECONDARY_ITEMS: MbiteOsSecondaryNavItem[] = [
  { id: 'ai_sentinel', label: 'AI Autopilot Watchtower', route: '/app/dashboard/ai-sentinel', requiresPro: true },
  { id: 'regional_setup', label: 'Regional Payment Rails', route: '/app/dashboard/settings/regional-setup' },
  { id: 'billing', label: 'Plan & Billing', route: '/app/dashboard/settings/billing' },
  { id: 'agent_portal', label: 'Sales Agent Portal', route: '/app/agent/dashboard' },
  { id: 'superadmin', label: 'Platform Super Admin', route: '/app/admin' },
];

export function getMbiteOsSidebarSections(params: {
  role: StaffRole | null | undefined;
  isLiteTier?: boolean;
  workspaceMode?: BusinessWorkspaceMode;
  hrPayrollEnabled?: boolean;
}): MbiteOsSidebarSection[] {
  const { role, isLiteTier = false, workspaceMode = 'pos_and_b2b', hrPayrollEnabled } = params;
  return MBITE_OS_SIDEBAR_SECTIONS.filter((section) => {
    if (workspaceMode === 'b2b_invoicing_only' && section.id === 'point_of_sale') {
      return false;
    }
    return true;
  })
    .map((section) => ({
      ...section,
      items: section.items.filter((item) => {
        if (workspaceMode === 'retail_pos_only' && item.id === 'invoices_hub') return false;
        if (item.id === 'hr_payroll' && typeof hrPayrollEnabled === 'boolean') {
          if (!hrPayrollEnabled) return false;
        } else if (isLiteTier && item.requiresPro) {
          return false;
        }
        if (!role) return item.id === 'cashier';
        return canAccessModule(role, item.id).allowed;
      }),
    }))
    .filter((section) => section.items.length > 0);
}

export function getMbiteOsBreadcrumb(activeModule: ActiveModule, currentRoute?: string): {
  section: string;
  page: string;
} {
  if (currentRoute === '/app/pos/queue') {
    return { section: 'Point of Sale', page: 'Held Carts Queue' };
  }
  switch (activeModule) {
    case 'cashier':
      return { section: 'Point of Sale', page: 'POS Register Terminal' };
    case 'shifts_hub':
      return { section: 'Point of Sale', page: 'Sales & Shifts' };
    case 'inventory':
      return { section: 'Inventory & Catalog', page: 'Products & Stock' };
    case 'suppliers_restock':
      return { section: 'Inventory & Catalog', page: 'Suppliers & Restock' };
    case 'branches_hub':
    case 'business_profile':
    case 'business_wizard':
      return { section: 'Workspace', page: 'Business & Branches' };
    case 'storefront_settings':
      return { section: 'Inventory & Catalog', page: 'Mbite Storefront Sync' };
    case 'invoices_hub':
      return { section: 'Finance & Ledger', page: 'Invoices & Quotes' };
    case 'bookkeeping':
      return { section: 'Finance & Ledger', page: 'Bookkeeping & Expenses' };
    case 'bank_accounts':
      return { section: 'Finance & Ledger', page: 'Bank Accounts & Vault' };
    case 'owner':
      return { section: 'Finance & Ledger', page: 'Sales & Reports' };
    case 'campaigns_hub':
      return { section: 'Workspace', page: 'Customers CRM & Loyalty' };
    case 'team_roles':
      return { section: 'Workspace', page: 'Staff & RBAC Roles' };
    case 'hr_payroll':
      return { section: 'Workspace', page: 'HR & Payroll' };
    case 'hardware_hub':
      return { section: 'Workspace', page: 'Hardware & Receipts' };
    case 'security_audit':
      return { section: 'Workspace', page: 'Security & Audit' };
    case 'regional_setup':
      return { section: 'Workspace', page: 'Regional Payment Rails' };
    case 'billing':
      return { section: 'Workspace', page: 'Plan & Billing' };
    case 'ai_sentinel':
      return { section: 'Intelligence', page: 'AI Autopilot Watchtower' };
    case 'copilot':
      return { section: 'Intelligence', page: 'MbiteOS AI Copilot' };
    case 'agent_portal':
      return { section: 'Partners', page: 'Sales Agent Portal' };
    case 'superadmin':
    case 'admin_agents':
      return { section: 'Platform Admin', page: 'MbiteOS Command Tower' };
    default:
      return { section: 'MbiteOS', page: 'Workspace' };
  }
}

export interface WorkspaceTelemetryKpis {
  todaysGrossSales: number;
  cashSalesTotal: number;
  transferAndCardTotal: number;
  cashSharePct: number;
  lowStockCount: number;
  outOfStockCount: number;
  pendingOfflineSyncCount: number;
}

export function computeWorkspaceTelemetryKpis(params: {
  orders: Order[];
  products: Product[];
  pendingOfflineSyncCount: number;
}): WorkspaceTelemetryKpis {
  const { orders, products, pendingOfflineSyncCount } = params;
  const activeOrders = orders.filter((o) => o.status !== 'voided');
  const todaysGrossSales = activeOrders.reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0);
  const cashSalesTotal = activeOrders
    .filter((o) => o.paymentMethod === 'cash')
    .reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0);
  const transferAndCardTotal = Math.max(0, todaysGrossSales - cashSalesTotal);
  const cashSharePct =
    todaysGrossSales > 0 ? Math.round((cashSalesTotal / todaysGrossSales) * 100) : 0;

  let lowStockCount = 0;
  let outOfStockCount = 0;
  for (const prod of products) {
    const qty = Number(prod.stock || 0);
    const threshold = Math.max(1, Number(prod.reorderLevel || 5));
    if (qty <= 0) {
      outOfStockCount += 1;
      lowStockCount += 1;
    } else if (qty <= threshold) {
      lowStockCount += 1;
    }
  }

  return {
    todaysGrossSales,
    cashSalesTotal,
    transferAndCardTotal,
    cashSharePct,
    lowStockCount,
    outOfStockCount,
    pendingOfflineSyncCount: Math.max(0, Number(pendingOfflineSyncCount) || 0),
  };
}

export interface StockBadgeResult {
  label: string;
  tone: 'neutral' | 'crimson';
  isLow: boolean;
}

export function getStockBadgeState(stock: number, reorderLevel: number = 5): StockBadgeResult {
  const qty = Math.max(0, Math.floor(Number(stock) || 0));
  const threshold = Math.max(1, Math.floor(Number(reorderLevel) || 5));
  if (qty <= 0) {
    return { label: 'OUT: 0', tone: 'crimson', isLow: true };
  }
  if (qty <= threshold) {
    return { label: `LOW: ${qty}`, tone: 'crimson', isLow: true };
  }
  return { label: `${qty} LEFT`, tone: 'neutral', isLow: false };
}

export interface QuickJumpMatch {
  type: 'product' | 'module';
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  product?: Product;
  moduleId?: ActiveModule;
  route?: string;
}

export function filterQuickJumpMatches(params: {
  query: string;
  products: Product[];
  role: StaffRole | null | undefined;
}): QuickJumpMatch[] {
  const q = params.query.trim().toLowerCase();
  const sections = getMbiteOsSidebarSections({ role: params.role });
  const moduleMatches: QuickJumpMatch[] = [];

  for (const sec of sections) {
    for (const item of sec.items) {
      if (
        !q ||
        item.label.toLowerCase().includes(q) ||
        sec.title.toLowerCase().includes(q)
      ) {
        moduleMatches.push({
          type: 'module',
          id: `mod-${sec.id}-${item.label}`,
          title: item.label,
          subtitle: sec.title,
          badge: 'JUMP',
          moduleId: item.id,
          route: item.route,
        });
      }
    }
  }

  const productMatches: QuickJumpMatch[] = params.products
    .filter((p) => {
      if (!q) return false;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.barcode && p.barcode.toLowerCase().includes(q)) ||
        p.category.toLowerCase().includes(q)
      );
    })
    .slice(0, 6)
    .map((p) => ({
      type: 'product',
      id: `prod-${p.id}`,
      title: p.name,
      subtitle: `${p.sku}${p.barcode ? ` · ${p.barcode}` : ''} · ${p.category}`,
      badge: getStockBadgeState(p.stock, p.reorderLevel).label,
      product: p,
    }));

  return [...productMatches, ...moduleMatches.slice(0, 8)];
}
