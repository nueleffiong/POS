import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  mergeCatalogAndInventoryLeftJoin,
  normalizeSalesReceiptRecord,
  resolveInventoryDocId,
  type CatalogItemRecord,
  type InventoryDocRecord,
} from './realtimeCatalogLogic.ts';

function makeCatalogItem(overrides: Partial<CatalogItemRecord>): CatalogItemRecord {
  return {
    id: 'prod-1',
    businessId: 'biz-1',
    branchId: 'branch-a',
    inventoryScopeId: 'biz-1',
    sku: 'SKU-001',
    barcode: '6150000000011',
    name: 'Milo 500g',
    category: 'Beverages',
    costPrice: 1200,
    retailPrice: 1500,
    sellingPrice: 1500,
    price: 1500,
    basePrice: 1500,
    wholesalePrice: 1400,
    stockQty: 0,
    lowStockThreshold: 5,
    isActive: true,
    cartonSize: 1,
    taxRate: 7.5,
    updatedAt: 1000,
    ...overrides,
  };
}

describe('realtimeCatalogLogic', () => {
  it('left-joins catalog SKUs with zero-stock defaults when inventory docs do not exist', () => {
    const catalog: CatalogItemRecord[] = [
      makeCatalogItem({ id: 'p-1', name: 'Zebra Drink', sku: 'Z-1' }),
      makeCatalogItem({ id: 'p-2', name: 'Apple Juice', sku: 'A-1', stockQty: 0 }),
      makeCatalogItem({ id: 'p-3', name: 'Archived Tea', isActive: false }),
    ];

    const inventory: InventoryDocRecord[] = [
      {
        id: resolveInventoryDocId('biz-1', 'branch-a', 'p-1', 'shared_pool'),
        businessId: 'biz-1',
        branchId: 'branch-a',
        productId: 'p-1',
        inventoryScopeId: 'biz-1',
        stockQty: 42,
        updatedAt: 2000,
      },
    ];

    const merged = mergeCatalogAndInventoryLeftJoin(catalog, inventory, {
      businessId: 'biz-1',
      branchId: 'branch-a',
      inventoryMode: 'shared_pool',
    });

    assert.equal(merged.length, 2);
    assert.equal(merged[0].id, 'p-2');
    assert.equal(merged[0].stockQty, 0);
    assert.equal(merged[1].id, 'p-1');
    assert.equal(merged[1].stockQty, 42);
  });

  it('scopes stock quantities strictly per branch in branch_strict mode', () => {
    const catalog = [makeCatalogItem({ id: 'p-1', name: 'Paracetamol 500mg' })];
    const inventory: InventoryDocRecord[] = [
      {
        id: resolveInventoryDocId('biz-1', 'branch-a', 'p-1', 'branch_strict'),
        businessId: 'biz-1',
        branchId: 'branch-a',
        productId: 'p-1',
        inventoryScopeId: 'biz-1_branch-a',
        stockQty: 18,
        updatedAt: 2000,
      },
      {
        id: resolveInventoryDocId('biz-1', 'branch-b', 'p-1', 'branch_strict'),
        businessId: 'biz-1',
        branchId: 'branch-b',
        productId: 'p-1',
        inventoryScopeId: 'biz-1_branch-b',
        stockQty: 5,
        updatedAt: 2500,
      },
    ];

    const branchA = mergeCatalogAndInventoryLeftJoin(catalog, inventory, {
      businessId: 'biz-1',
      branchId: 'branch-a',
      inventoryMode: 'branch_strict',
    });
    const branchC = mergeCatalogAndInventoryLeftJoin(catalog, inventory, {
      businessId: 'biz-1',
      branchId: 'branch-c',
      inventoryMode: 'branch_strict',
    });

    assert.equal(branchA[0].stockQty, 18);
    assert.equal(branchC[0].stockQty, 0);
  });

  it('normalizes sales receipt docs safely when serverTimestamp is null/pending', () => {
    const normalized = normalizeSalesReceiptRecord('rec-900', {
      receiptId: 'rec-900',
      businessId: 'biz-1',
      branchId: 'main',
      grandTotal: 4500,
      paymentMethod: 'cash',
      status: 'completed',
      clientCreatedAt: 1730000000123,
      createdAt: null,
      items: [
        {
          productId: 'p-1',
          sku: 'SKU-1',
          name: 'Milo',
          quantity: 3,
          unitPrice: 1500,
          lineTotal: 4500,
        },
      ],
    });

    assert.equal(normalized.receiptId, 'rec-900');
    assert.equal(normalized.clientCreatedAt, 1730000000123);
    assert.equal(normalized.createdAtMs, 1730000000123);
    assert.equal(normalized.items.length, 1);
    assert.equal(normalized.items[0].lineTotal, 4500);
  });
});
