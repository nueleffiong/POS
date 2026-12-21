import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyStockDeltaToBranchMap,
  applyStockTransferMaps,
  computeFirestoreSyncPillState,
  normalizeOrderFromFirestoreDoc,
  normalizeProductFromFirestoreDoc,
  resolveProductStockForBranch,
  sortByClientCreatedAtDesc,
  stripUndefinedDeep,
} from './cloudSyncModelLogic';

describe('cloudSyncModelLogic', () => {
  it('computes branch-scoped and all-branches consolidated stock from stockByBranch map', () => {
    const prod = {
      id: 'prod-1',
      branchId: 'ikeja',
      stock: 0,
      stockByBranch: { ikeja: 12, alaba: 8, uyo: 5 },
    };

    assert.equal(resolveProductStockForBranch(prod, 'ikeja'), 12);
    assert.equal(resolveProductStockForBranch(prod, 'alaba'), 8);
    assert.equal(resolveProductStockForBranch(prod, 'all'), 25);
    assert.equal(resolveProductStockForBranch(prod, 'abuja'), 0);
  });

  it('applies atomic sale decrements and GRN increments cleanly per branch', () => {
    const afterSale = applyStockDeltaToBranchMap({
      existingMap: { ikeja: 10, alaba: 4 },
      branchId: 'ikeja',
      delta: -3,
    });
    assert.deepEqual(afterSale.nextStockByBranch, { ikeja: 7, alaba: 4 });
    assert.equal(afterSale.nextTotalStock, 11);

    const afterGrn = applyStockDeltaToBranchMap({
      existingMap: afterSale.nextStockByBranch,
      branchId: 'alaba',
      delta: 16,
    });
    assert.deepEqual(afterGrn.nextStockByBranch, { ikeja: 7, alaba: 20 });
    assert.equal(afterGrn.nextTotalStock, 27);
  });

  it('transfers stock atomically between source and destination branches', () => {
    const transferred = applyStockTransferMaps({
      existingMap: { ikeja: 20, alaba: 3 },
      fromBranchId: 'ikeja',
      toBranchId: 'alaba',
      quantity: 7,
    });
    assert.deepEqual(transferred.nextStockByBranch, { ikeja: 13, alaba: 10 });
    assert.equal(transferred.nextTotalStock, 23);
  });

  it('sorts documents descending by clientCreatedAt even when serverTimestamp is pending', () => {
    const sorted = sortByClientCreatedAtDesc([
      { id: 'old', clientCreatedAt: 1000, createdAt: null },
      { id: 'newest', clientCreatedAt: 3000, createdAt: null },
      { id: 'middle', clientCreatedAt: 2000, createdAt: null },
    ]);
    assert.deepEqual(
      sorted.map((item) => item.id),
      ['newest', 'middle', 'old']
    );
  });

  it('strips undefined keys recursively without touching nested arrays or Date/plain values', () => {
    const cleaned = stripUndefinedDeep({
      id: 'inv-1',
      notes: undefined,
      nested: { a: 1, b: undefined },
      items: [{ sku: 'SKU-1', extra: undefined }],
    });
    assert.deepEqual(cleaned, {
      id: 'inv-1',
      nested: { a: 1 },
      items: [{ sku: 'SKU-1' }],
    });
  });

  it('computes Firestore live sync pill state with zero queued counts', () => {
    const live = computeFirestoreSyncPillState({
      hasConfig: true,
      isOnline: true,
      hasPendingWrites: false,
    });
    assert.equal(live.label, 'ONLINE · FIRESTORE LIVE');
    assert.equal(live.pendingCount, 0);

    const syncing = computeFirestoreSyncPillState({
      hasConfig: true,
      isOnline: true,
      hasPendingWrites: true,
    });
    assert.equal(syncing.label, 'SYNCING TO CLOUD...');

    const offline = computeFirestoreSyncPillState({
      hasConfig: true,
      isOnline: false,
    });
    assert.equal(offline.label, 'OFFLINE · RECONNECTING');
  });

  it('normalizes Firestore product and compact sale payloads cleanly', () => {
    const prod = normalizeProductFromFirestoreDoc(
      'p1',
      {
        name: 'Peak Milk 400g',
        sku: 'PK-400',
        sellingPrice: 4500,
        stockByBranch: { ikeja: 14, alaba: 6 },
      },
      'biz_abc',
      'all'
    );
    assert.equal(prod.stock, 20);
    assert.equal(prod.sellingPrice, 4500);

    const order = normalizeOrderFromFirestoreDoc(
      'ord-1',
      {
        receiptNumber: 'REC-101',
        branchId: 'ikeja',
        grandTotal: 9000,
        paymentMethod: 'cash',
        clientCreatedAt: 1734500000000,
        items: [{ productId: 'p1', sku: 'PK-400', name: 'Peak Milk 400g', quantity: 2, unitPrice: 4500 }],
      },
      'biz_abc'
    );
    assert.equal(order.totalAmount, 9000);
    assert.equal(order.items[0].product.name, 'Peak Milk 400g');
    assert.equal(order.isOffline, false);
  });
});
