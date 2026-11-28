import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BUSINESS_TYPE_OPTIONS,
  DEFAULT_BUSINESS_ID,
  buildBusinessDomainEmail,
  computeSupplierPaymentSettlement,
  computeSuppliersRestockSummary,
  getActiveBusinessTypeRules,
  scopeByBusinessId,
} from './businessIsolationLogic';
import type { Branch, Product, PurchaseOrderGRN, Supplier } from '../types/paysync';

test('scopeByBusinessId strictly isolates records per business without cross-contamination', () => {
  const branches: Branch[] = [
    { id: 'ikeja', businessId: 'biz-ekomega', name: 'Ikeja Main' } as Branch,
    { id: 'vi-solar', businessId: 'biz-sungrid', name: 'VI Solar Hub' } as Branch,
    { id: 'legacy-br', name: 'Legacy Default Branch' } as Branch,
  ];

  const supermarketBranches = scopeByBusinessId(branches, DEFAULT_BUSINESS_ID);
  assert.deepEqual(
    supermarketBranches.map((b) => b.id),
    ['ikeja', 'legacy-br']
  );

  const solarBranches = scopeByBusinessId(branches, 'biz-sungrid');
  assert.deepEqual(
    solarBranches.map((b) => b.id),
    ['vi-solar']
  );
});

test('getActiveBusinessTypeRules returns only plain-English active rules with zero jargon or standby items', () => {
  const forbiddenTerms = ['CRUD', 'Table:', 'JSONB', 'STANDBY', 'organizations.business_type', 'inventory_items', 'paysyncos.africa'];
  for (const option of BUSINESS_TYPE_OPTIONS) {
    const rules = getActiveBusinessTypeRules(option.id);
    assert.ok(rules.length >= 2, `Expected at least 2 active rules for ${option.id}`);
    for (const rule of rules) {
      const combined = `${rule.title} ${rule.detail}`;
      for (const forbidden of forbiddenTerms) {
        assert.equal(
          combined.includes(forbidden),
          false,
          `Found forbidden term "${forbidden}" in ${option.id} rule: ${combined}`
        );
      }
    }
  }
});

test('computeSuppliersRestockSummary accurately calculates KPI cards, overdue payables, and branch low-stock items', () => {
  const now = new Date('2026-04-15T12:00:00Z').getTime();
  const suppliers: Supplier[] = [
    {
      id: 'sup-1',
      businessId: 'biz-ekomega',
      name: 'Dufil Prima Foods Depot',
      contactPerson: 'Rasheed Sanusi',
      phone: '0803-441-9921',
      email: 'orders@dufilsales.ng',
      category: 'Provisions & Noodles',
      outstandingBalance: 145000,
      overdueBalance: 45000,
      totalSupplied: 500000,
    },
    {
      id: 'sup-2',
      businessId: 'biz-ekomega',
      name: 'Nigerian Breweries Depot',
      contactPerson: 'Chioma Onyeka',
      phone: '0802-883-1104',
      email: 'supply@nbldepot.ng',
      category: 'Beverages',
      outstandingBalance: 0,
      totalSupplied: 300000,
    },
  ];

  const purchaseOrders: PurchaseOrderGRN[] = [
    {
      id: 'grn-1',
      businessId: 'biz-ekomega',
      grnNumber: 'GRN-2026-1021',
      supplierId: 'sup-1',
      supplierName: 'Dufil Prima Foods Depot',
      branchId: 'ikeja',
      branchName: 'Ikeja Supermarket (Main)',
      date: new Date('2026-04-10T10:00:00Z').getTime(),
      dueDate: '2026-04-01',
      totalCost: 488000,
      amountPaid: 343000,
      paymentStatus: 'partial',
      items: [],
    },
    {
      id: 'grn-2',
      businessId: 'biz-ekomega',
      grnNumber: 'GRN-2026-0990',
      supplierId: 'sup-2',
      supplierName: 'Nigerian Breweries Depot',
      branchId: 'ikeja',
      date: new Date('2026-03-18T10:00:00Z').getTime(),
      totalCost: 200000,
      amountPaid: 200000,
      paymentStatus: 'paid',
      items: [],
    },
  ];

  const products: Product[] = [
    {
      id: 'p-low',
      businessId: 'biz-ekomega',
      name: 'Indomie Super Pack Carton',
      sku: 'IND-40',
      stock: 10,
      reorderLevel: 6,
      branchStock: { ikeja: 3, alaba: 4, uyo: 3 },
      supplierName: 'Dufil Prima Foods Depot',
    } as unknown as Product,
    {
      id: 'p-ok',
      businessId: 'biz-ekomega',
      name: 'Maltina Can Pack',
      sku: 'MLT-24',
      stock: 50,
      reorderLevel: 8,
      branchStock: { ikeja: 22, alaba: 18, uyo: 10 },
      supplierName: 'Nigerian Breweries Depot',
    } as unknown as Product,
  ];

  const summary = computeSuppliersRestockSummary({
    suppliers,
    purchaseOrders,
    products,
    activeBranchId: 'ikeja',
    now,
  });

  assert.equal(summary.activeSuppliersCount, 2);
  assert.equal(summary.restocksThisMonthCount, 1);
  assert.equal(summary.restocksThisMonthValue, 488000);
  assert.equal(summary.totalOwedToSuppliers, 145000);
  assert.equal(summary.hasOverduePayables, true);
  assert.equal(summary.lowStockItems.length, 1);
  assert.equal(summary.lowStockItems[0].product.id, 'p-low');
  assert.equal(summary.lowStockItems[0].branchStock, 3);
  assert.equal(summary.supplierTotalSuppliedMap['sup-1'], 988000);
});

test('computeSupplierPaymentSettlement reduces payable balance cleanly and caps overpayment', () => {
  const supplier: Supplier = {
    id: 'sup-1',
    name: 'Dufil Prima Foods Depot',
    contactPerson: 'Rasheed Sanusi',
    phone: '0803-441-9921',
    email: 'orders@dufilsales.ng',
    category: 'Provisions',
    outstandingBalance: 145000,
    overdueBalance: 60000,
  };

  const partial = computeSupplierPaymentSettlement(supplier, 50000);
  assert.equal(partial.settledAmount, 50000);
  assert.equal(partial.nextOutstandingBalance, 95000);
  assert.equal(partial.nextOverdueBalance, 10000);

  const full = computeSupplierPaymentSettlement(supplier, 200000);
  assert.equal(full.settledAmount, 145000);
  assert.equal(full.nextOutstandingBalance, 0);
  assert.equal(full.nextOverdueBalance, 0);
});

test('buildBusinessDomainEmail creates realistic business-domain emails without legacy platform domain', () => {
  const email = buildBusinessDomainEmail('Babatunde Adeleke', 'ekomega.ng');
  assert.equal(email, 'babatunde.adeleke@ekomega.ng');
  assert.equal(email.includes('paysyncos.africa'), false);
});
