import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MBITE_OS_NAME,
  computeWorkspaceTelemetryKpis,
  filterQuickJumpMatches,
  getMbiteOsBreadcrumb,
  getMbiteOsSidebarSections,
  getStockBadgeState,
} from './mbiteOsBrand';
import type { Order, Product } from '../types/paysync';

test('MbiteOS sidebar navigation groups into 4 sections and enforces Cashier RBAC', () => {
  assert.equal(MBITE_OS_NAME, 'MbiteOS');

  const ownerSections = getMbiteOsSidebarSections({ role: 'owner', isLiteTier: false });
  assert.equal(ownerSections.length, 4);
  assert.deepEqual(
    ownerSections.map((s) => s.title),
    ['POINT OF SALE', 'INVENTORY & CATALOG', 'FINANCE & LEDGER', 'WORKSPACE']
  );

  const ownerLabels = ownerSections.flatMap((s) => s.items.map((i) => i.label));
  assert.equal(ownerLabels.includes('Sales & Shifts'), false);
  assert.equal(ownerLabels.includes('Transfer Reconciliation'), false);
  assert.ok(ownerLabels.includes('Bank Reconciliation'));
  assert.ok(ownerLabels.includes('Suppliers & Restock'));
  assert.ok(ownerLabels.includes('Business & Branches'));
  assert.ok(ownerLabels.includes('Sales & Reports'));
  assert.ok(ownerLabels.includes('Hardware & Receipts'));

  const financeSection = ownerSections.find((s) => s.id === 'finance_ledger');
  assert.deepEqual(
    financeSection?.items.map((i) => i.label),
    [
      'Invoices & Quotes',
      'Sales & Reports',
      'Bookkeeping & Expenses',
      'Bank Reconciliation',
    ]
  );

  const inventorySection = ownerSections.find((s) => s.id === 'inventory_catalog');
  assert.equal(
    inventorySection?.items.find((i) => i.label === 'Suppliers & Restock')?.id,
    'suppliers_restock'
  );
  const workspaceSection = ownerSections.find((s) => s.id === 'workspace');
  assert.equal(workspaceSection?.items[0]?.label, 'Business & Branches');
  assert.equal(workspaceSection?.items[0]?.id, 'branches_hub');

  const cashierSections = getMbiteOsSidebarSections({ role: 'cashier', isLiteTier: false });
  const cashierModuleIds = cashierSections.flatMap((s) => s.items.map((i) => i.id));
  assert.ok(cashierModuleIds.includes('cashier'));
  assert.equal(cashierModuleIds.includes('team_roles'), false);
  assert.equal(cashierModuleIds.includes('bookkeeping'), false);
});

test('Breadcrumb resolver maps active modules and held-cart route cleanly', () => {
  assert.deepEqual(getMbiteOsBreadcrumb('cashier', '/app/pos'), {
    section: 'Point of Sale',
    page: 'POS Register Terminal',
  });
  assert.deepEqual(getMbiteOsBreadcrumb('cashier', '/app/pos/queue'), {
    section: 'Point of Sale',
    page: 'Held Carts Queue',
  });
  assert.deepEqual(getMbiteOsBreadcrumb('inventory'), {
    section: 'Inventory & Catalog',
    page: 'Products & Stock',
  });
  assert.deepEqual(getMbiteOsBreadcrumb('suppliers_restock'), {
    section: 'Inventory & Catalog',
    page: 'Suppliers & Restock',
  });
  assert.deepEqual(getMbiteOsBreadcrumb('branches_hub'), {
    section: 'Workspace',
    page: 'Business & Branches',
  });
  assert.deepEqual(getMbiteOsBreadcrumb('invoices_hub'), {
    section: 'Finance & Ledger',
    page: 'Invoices & Quotes',
  });
  assert.deepEqual(getMbiteOsBreadcrumb('team_roles'), {
    section: 'Workspace',
    page: 'Staff & RBAC Roles',
  });
});

test('Workspace Bento KPI Telemetry computes gross sales, cash vs transfer split, low stock, and offline queue', () => {
  const sampleOrders = [
    { id: '1', totalAmount: 20000, paymentMethod: 'cash', status: 'paid' },
    { id: '2', totalAmount: 80000, paymentMethod: 'bank_transfer', status: 'paid' },
    { id: '3', totalAmount: 15000, paymentMethod: 'cash', status: 'voided' },
  ] as unknown as Order[];

  const sampleProducts = [
    { id: 'p1', stock: 14, reorderLevel: 5 },
    { id: 'p2', stock: 2, reorderLevel: 5 },
    { id: 'p3', stock: 0, reorderLevel: 4 },
  ] as unknown as Product[];

  const kpis = computeWorkspaceTelemetryKpis({
    orders: sampleOrders,
    products: sampleProducts,
    pendingOfflineSyncCount: 3,
  });

  assert.equal(kpis.todaysGrossSales, 100000);
  assert.equal(kpis.cashSalesTotal, 20000);
  assert.equal(kpis.transferAndCardTotal, 80000);
  assert.equal(kpis.cashSharePct, 20);
  assert.equal(kpis.lowStockCount, 2);
  assert.equal(kpis.outOfStockCount, 1);
  assert.equal(kpis.pendingOfflineSyncCount, 3);
});

test('Stock badge classifier and Command-K quick jump match SKUs, barcodes, and modules', () => {
  assert.deepEqual(getStockBadgeState(14, 5), {
    label: '14 LEFT',
    tone: 'neutral',
    isLow: false,
  });
  assert.deepEqual(getStockBadgeState(2, 5), {
    label: 'LOW: 2',
    tone: 'crimson',
    isLow: true,
  });
  assert.deepEqual(getStockBadgeState(0, 5), {
    label: 'OUT: 0',
    tone: 'crimson',
    isLow: true,
  });

  const sampleProducts = [
    {
      id: 'p-rice',
      name: 'Mama Gold Parboiled Rice 50kg',
      sku: 'RICE-50KG',
      barcode: '6154000123456',
      category: 'Food & Grains',
      stock: 12,
      reorderLevel: 5,
    },
  ] as unknown as Product[];

  const barcodeHits = filterQuickJumpMatches({
    query: '6154000123456',
    products: sampleProducts,
    role: 'owner',
  });
  assert.equal(barcodeHits[0]?.type, 'product');
  assert.equal(barcodeHits[0]?.product?.sku, 'RICE-50KG');
});

test('Workspace Mode filter hides POS Register Terminal and Held Carts when workspaceMode === b2b_invoicing_only', () => {
  const b2bOnlySections = getMbiteOsSidebarSections({
    role: 'owner',
    isLiteTier: false,
    workspaceMode: 'b2b_invoicing_only',
  });
  const b2bOnlyLabels = b2bOnlySections.flatMap((s) => s.items.map((i) => i.label));
  assert.equal(b2bOnlyLabels.includes('POS Register Terminal'), false);
  assert.equal(b2bOnlyLabels.includes('Held Carts'), false);
  assert.ok(b2bOnlyLabels.includes('Invoices & Quotes'));
  assert.ok(b2bOnlyLabels.includes('Sales & Reports'));
  assert.ok(b2bOnlyLabels.includes('Business & Branches'));

  const retailPosSections = getMbiteOsSidebarSections({
    role: 'owner',
    isLiteTier: false,
    workspaceMode: 'retail_pos_only',
  });
  const retailPosLabels = retailPosSections.flatMap((s) => s.items.map((i) => i.label));
  assert.ok(retailPosLabels.includes('POS Register Terminal'));
  assert.ok(retailPosLabels.includes('Held Carts'));
  assert.equal(retailPosLabels.includes('Invoices & Quotes'), false);
});

test('HR & Payroll sidebar item obeys Super Admin hrPayrollEnabled flag and strict Owner/Admin RBAC', () => {
  const ownerEnabled = getMbiteOsSidebarSections({
    role: 'owner',
    isLiteTier: true,
    hrPayrollEnabled: true,
  });
  assert.ok(ownerEnabled.flatMap((s) => s.items).some((i) => i.id === 'hr_payroll'));

  const ownerDisabled = getMbiteOsSidebarSections({
    role: 'owner',
    isLiteTier: false,
    hrPayrollEnabled: false,
  });
  assert.equal(ownerDisabled.flatMap((s) => s.items).some((i) => i.id === 'hr_payroll'), false);

  const managerAttempt = getMbiteOsSidebarSections({
    role: 'manager',
    isLiteTier: false,
    hrPayrollEnabled: true,
  });
  assert.equal(managerAttempt.flatMap((s) => s.items).some((i) => i.id === 'hr_payroll'), false);
});

