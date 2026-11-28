import test from 'node:test';
import assert from 'node:assert/strict';
import { Product } from '../types/paysync';
import {
  computeInventorySummaryMetrics,
  filterInventoryProducts,
} from './inventorySummaryLogic';

const NOW_MS = Date.UTC(2026, 10, 28); // 2026-11-28

const SAMPLE_PRODUCTS: Product[] = [
  {
    id: 'p-1',
    name: 'Inverter 5kVA Hybrid',
    category: 'Solar & Energy',
    price: 950000,
    sellingPrice: 950000,
    costPrice: 780000,
    stock: 10,
    branchStock: { ikeja: 4, alaba: 6, uyo: 0 },
    reorderLevel: 5,
    sku: 'SOL-INV-5K',
    barcode: '6150001112223',
    expiryDate: '',
    unit: 'Unit',
    syncToStorefront: true,
    requiresSerialTracking: true,
    deviceUnits: [
      { id: 'u1', serialNumber: 'SN-5KVA-8891', imei: '358911002233445', status: 'available' },
    ],
  },
  {
    id: 'p-2',
    name: 'Augmentin 625mg',
    category: 'Antibiotics & Analgesics',
    price: 18500,
    sellingPrice: 18500,
    costPrice: 14200,
    stock: 20,
    branchStock: { ikeja: 20, alaba: 0, uyo: 0 },
    reorderLevel: 5,
    sku: 'PHM-AUG-625',
    barcode: '6150002223334',
    unit: 'Pack',
    expiryDate: '2026-12-12', // 14 days away (near-expiry)
    syncToStorefront: true,
  },
  {
    id: 'p-3',
    name: 'Expired Cough Syrup',
    category: 'Antibiotics & Analgesics',
    price: 2000,
    sellingPrice: 2000,
    costPrice: 1250,
    stock: 6,
    branchStock: { ikeja: 6, alaba: 0, uyo: 0 },
    reorderLevel: 2,
    sku: 'PHM-SYR-EXP',
    barcode: '6150003334445',
    unit: 'Bottle',
    expiryDate: '2025-05-10', // expired
    syncToStorefront: false,
  },
  {
    id: 'p-4',
    name: 'Out of Stock Cable',
    category: 'Electrical',
    price: 5000,
    sellingPrice: 5000,
    costPrice: 3500,
    stock: 0,
    branchStock: { ikeja: 0, alaba: 0, uyo: 0 },
    reorderLevel: 5,
    sku: 'ELC-CAB-01',
    barcode: '6150004445556',
    expiryDate: '',
    unit: 'Meter',
    syncToStorefront: true,
  },
];

test('computeInventorySummaryMetrics produces single-source-of-truth counts per branch', () => {
  const summary = computeInventorySummaryMetrics({
    products: SAMPLE_PRODUCTS,
    activeBranchId: 'ikeja',
    expiryThresholdDays: 60,
    nowMs: NOW_MS,
  });

  assert.equal(summary.totalSkus, 4);
  assert.equal(summary.totalUnitsInStock, 4 + 20 + 6 + 0);
  assert.equal(summary.lowStockCount, 1); // p-1 has 4 <= 5 at ikeja
  assert.equal(summary.outOfStockCount, 1); // p-4 has 0
  assert.equal(summary.nearExpiryCount, 1); // p-2 expires in 14d
  assert.equal(summary.expiredCount, 1); // p-3 expired
  assert.equal(summary.totalAlertsCount, 4);
  assert.equal(summary.syncedStorefrontCount, 3);
  assert.deepEqual(summary.alertSummarySegments, [
    '1 Out of Stock',
    '1 Low Stock',
    '1 Near-Expiry',
    '1 Expired',
  ]);
});

test('filterInventoryProducts matches IMEI/Serial search, category, and Near-Expiry status', () => {
  const byImei = filterInventoryProducts({
    products: SAMPLE_PRODUCTS,
    searchQuery: '358911002233445',
    selectedCategory: 'All',
    stockStatusFilter: 'all',
    activeBranchId: 'ikeja',
    expiryThresholdDays: 60,
    nowMs: NOW_MS,
  });
  assert.equal(byImei.length, 1);
  assert.equal(byImei[0].sku, 'SOL-INV-5K');

  const bySerial = filterInventoryProducts({
    products: SAMPLE_PRODUCTS,
    searchQuery: 'SN-5KVA-8891',
    selectedCategory: 'All',
    stockStatusFilter: 'all',
    activeBranchId: 'ikeja',
    expiryThresholdDays: 60,
    nowMs: NOW_MS,
  });
  assert.equal(bySerial.length, 1);
  assert.equal(bySerial[0].sku, 'SOL-INV-5K');

  const nearExpiry = filterInventoryProducts({
    products: SAMPLE_PRODUCTS,
    searchQuery: '',
    selectedCategory: 'All',
    stockStatusFilter: 'near_expiry',
    activeBranchId: 'ikeja',
    expiryThresholdDays: 60,
    nowMs: NOW_MS,
  });
  assert.equal(nearExpiry.length, 2); // p-2 near-expiry + p-3 expired active stock

  const lowStock = filterInventoryProducts({
    products: SAMPLE_PRODUCTS,
    searchQuery: '',
    selectedCategory: 'Solar & Energy',
    stockStatusFilter: 'low',
    activeBranchId: 'ikeja',
    expiryThresholdDays: 60,
    nowMs: NOW_MS,
  });
  assert.equal(lowStock.length, 1);
  assert.equal(lowStock[0].sku, 'SOL-INV-5K');
});
