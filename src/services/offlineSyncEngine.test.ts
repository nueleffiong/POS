import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  generateClientTxId,
  formatShortSyncToken,
  depleteLocalInventoryAndBom,
  getChronologicalFifoBatch,
  buildOfflineOutboxRecordFromOrder,
  formatOfflineLedgerBackupExport,
  LocalInventoryVaultRecord,
} from './offlineSyncEngine';
import { Order } from '../types/paysync';

describe('Offline-First IndexedDB Vault & Outbox Queue Engine', () => {
  it('generates deterministic client_tx_id and compact short sync token', () => {
    const txId = generateClientTxId('ikeja', 'shift-01', 1730000123456, 'A9F21');
    assert.equal(txId, 'tx_local_ikeja_shift-01_1730000123456_A9F21');

    const shortToken = formatShortSyncToken(txId);
    assert.equal(shortToken, 'TXL-23456-A9F21');
  });

  it('depletes local inventory optimistically and flags negative stock (< 0) without blocking checkout', () => {
    const initialInventory: LocalInventoryVaultRecord[] = [
      {
        id: 'prod-1',
        sku_code: 'PHM-AUG-625',
        barcode: '6151100021',
        branch_id: 'ikeja',
        item_name: 'Augmentin 625mg Duo Tabs',
        category: 'Pharmacy',
        selling_price: 18500,
        cost_price: 14200,
        stock_quantity: 1,
        expiry_date: '2027-06-30',
        updated_at_iso: '2026-11-10T10:00:00.000Z',
      },
      {
        id: 'prod-qsr',
        sku_code: 'QSR-JLF-01',
        barcode: '6159900011',
        branch_id: 'ikeja',
        item_name: 'Smoky Party Jollof & Quarter Chicken',
        category: 'QSR',
        selling_price: 6500,
        cost_price: 3800,
        stock_quantity: 10,
        expiry_date: '2026-12-31',
        recipe_components: [
          {
            ingredientSku: 'ING-CHK-QTR',
            ingredientName: 'Grilled Quarter Chicken',
            quantityRequiredPerUnit: 1,
            unit: 'pc',
          },
        ],
        updated_at_iso: '2026-11-10T10:00:00.000Z',
      },
      {
        id: 'ing-1',
        sku_code: 'ING-CHK-QTR',
        barcode: '6159900099',
        branch_id: 'ikeja',
        item_name: 'Grilled Quarter Chicken',
        category: 'Raw Ingredients',
        selling_price: 3000,
        cost_price: 1800,
        stock_quantity: 1,
        expiry_date: '2026-12-31',
        updated_at_iso: '2026-11-10T10:00:00.000Z',
      },
    ];

    // Sell 2 units of Augmentin (stock 1 -> -1) and 2 units of Jollof Combo (depletes ING-CHK-QTR 1 -> -1)
    const { updatedInventory, conflicts } = depleteLocalInventoryAndBom(initialInventory, [
      { skuCode: 'PHM-AUG-625', quantity: 2 },
      { skuCode: 'QSR-JLF-01', quantity: 2 },
    ]);

    const augAfter = updatedInventory.find((i) => i.sku_code === 'PHM-AUG-625');
    const chkAfter = updatedInventory.find((i) => i.sku_code === 'ING-CHK-QTR');

    assert.equal(augAfter?.stock_quantity, -1);
    assert.equal(chkAfter?.stock_quantity, -1);
    assert.equal(conflicts.length, 2);
    assert.ok(
      conflicts[0].message.includes('Offline Stock Reconciliation Variance on SKU PHM-AUG-625')
    );
  });

  it('orders pending outbox transactions in strict chronological FIFO order', () => {
    const sampleOrder: Order = {
      id: 'ord-1',
      receiptNumber: 'REC-9001',
      items: [],
      subtotal: 15000,
      vatAmount: 1125,
      totalAmount: 16125,
      isVatApplied: true,
      paymentMethod: 'moniepoint_pos',
      status: 'paid',
      createdAt: 1730000005000,
      cashierName: 'Blessing Okon',
      terminalId: 'Moniepoint Terminal #1',
      posFee: 80,
      netSettlement: 16045,
      cogsAmount: 11000,
      grossProfit: 5125,
    };

    const recLate = buildOfflineOutboxRecordFromOrder(
      { ...sampleOrder, id: 'ord-late', receiptNumber: 'REC-9002', createdAt: 1730000099000 },
      { branchId: 'ikeja', branchName: 'Ikeja Flagship', shiftId: 'sh-1', cashierId: 'stf-1' }
    ).record;

    const recEarly = buildOfflineOutboxRecordFromOrder(
      { ...sampleOrder, id: 'ord-early', receiptNumber: 'REC-9001', createdAt: 1730000001000 },
      { branchId: 'ikeja', branchName: 'Ikeja Flagship', shiftId: 'sh-1', cashierId: 'stf-1' }
    ).record;

    const fifo = getChronologicalFifoBatch([recLate, recEarly]);
    assert.equal(fifo.length, 2);
    assert.equal(fifo[0].invoice_payload.receipt_number, 'REC-9001');
    assert.equal(fifo[1].invoice_payload.receipt_number, 'REC-9002');
  });

  it('exports valid JSON and CSV offline shift backups', () => {
    const sampleOrder: Order = {
      id: 'ord-exp-1',
      receiptNumber: 'REC-7721',
      items: [],
      subtotal: 20000,
      vatAmount: 1500,
      totalAmount: 21500,
      isVatApplied: true,
      paymentMethod: 'cash',
      status: 'paid',
      createdAt: 1730000001000,
      cashierName: 'Blessing Okon',
      terminalId: 'Moniepoint Terminal #1',
      posFee: 0,
      netSettlement: 21500,
      cogsAmount: 15000,
      grossProfit: 6500,
    };

    const { record } = buildOfflineOutboxRecordFromOrder(sampleOrder, {
      branchId: 'ikeja',
      branchName: 'Ikeja Flagship',
      shiftId: 'sh-1',
      cashierId: 'stf-1',
    });

    const jsonBackup = formatOfflineLedgerBackupExport([record], null, 'json');
    assert.ok(jsonBackup.filename.endsWith('.json'));
    assert.ok(jsonBackup.content.includes('REC-7721'));

    const csvBackup = formatOfflineLedgerBackupExport([record], null, 'csv');
    assert.ok(csvBackup.filename.endsWith('.csv'));
    assert.ok(csvBackup.content.includes('Client_TX_ID'));
    assert.ok(csvBackup.content.includes('REC-7721'));
  });
});
