import { Order, PaymentMethod } from '../types/paysync';

export type OfflineSyncStatus = 'pending_sync' | 'syncing' | 'synced' | 'conflict_flagged';

export interface OfflineSyncTransactionItem {
  id: string;
  receiptNumber: string;
  offlineReference: string;
  nibssSessionId: string;
  branchId: string;
  branchName: string;
  cashierName: string;
  totalAmount: number;
  vatAmount: number;
  posFee: number;
  netSettlement: number;
  paymentMethod: PaymentMethod | 'split';
  targetAccount: 'Moniepoint MFB' | 'OPay Merchant' | 'Cash Drawer' | 'General Safe';
  createdAt: number;
  syncedAt?: number;
  status: OfflineSyncStatus;
  retryCount: number;
  contentHash: string;
  itemsSummary: string;
  itemsCount: number;
  orderData: Order;
  failureReason?: string;
}

export interface OfflineSyncMetrics {
  pendingCount: number;
  conflictCount: number;
  syncedCount: number;
  totalQueueCount: number;
  totalPendingValue: number;
  totalPendingVat: number;
  totalSyncedValue: number;
  oldestPendingAgeMinutes: number;
  syncHealthStatus: 'ALL_SYNCED' | 'QUEUE_BACKLOG' | 'OFFLINE_BUFFERING' | 'SYNC_ATTENTION';
  estimatedFlushSeconds: number;
  syncCompletionPercent: number;
}

/**
 * Generates a deterministic SHA-256 style local-first content hash
 * used to guarantee idempotency when replaying transactions to NIBSS / General Ledger.
 */
export function generateLocalContentHash(
  receiptNumber: string,
  amount: number,
  timestamp: number
): string {
  const raw = `${receiptNumber}:${Math.round(amount)}:${timestamp}`;
  let h1 = 0xdeadbeef ^ raw.length;
  let h2 = 0x41c6ce57 ^ raw.length;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const hex1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const hex2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `sha256_lf_${hex1}${hex2}e4b89c1a`;
}

/**
 * Generates a 30-digit NIBSS NIP Session ID for local-first transaction tracking.
 */
export function generatePendingNibssSessionId(timestamp: number, suffix: string = '849201'): string {
  const dateObj = new Date(timestamp);
  const yy = String(dateObj.getUTCFullYear()).slice(-2);
  const mm = String(dateObj.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dateObj.getUTCDate()).padStart(2, '0');
  const hh = String(dateObj.getUTCHours()).padStart(2, '0');
  const min = String(dateObj.getUTCMinutes()).padStart(2, '0');
  const ss = String(dateObj.getUTCSeconds()).padStart(2, '0');
  const cleanSuffix = suffix.replace(/\D/g, '').padStart(12, '0').slice(0, 12);
  return `000013${yy}${mm}${dd}${hh}${min}${ss}${cleanSuffix}`;
}

/**
 * Maps payment method to double-entry settlement account.
 */
export function resolveTargetAccount(
  paymentMethod: PaymentMethod | 'split'
): 'Moniepoint MFB' | 'OPay Merchant' | 'Cash Drawer' | 'General Safe' {
  if (paymentMethod === 'opay_pos') return 'OPay Merchant';
  if (paymentMethod === 'cash') return 'Cash Drawer';
  return 'Moniepoint MFB';
}

/**
 * Converts a POS Order into a rich OfflineSyncTransactionItem for the Bookkeeping queue.
 */
export function orderToOfflineSyncItem(
  order: Order,
  branchId: string = 'ikeja',
  branchName: string = 'Ikeja Supermarket (Main)',
  status: OfflineSyncStatus = 'pending_sync'
): OfflineSyncTransactionItem {
  const createdAt = order.createdAt || Date.now();
  const offlineReference =
    order.offlineReference || `OFFLINE-SY-${String(createdAt).slice(-4)}`;
  const contentHash = generateLocalContentHash(
    order.receiptNumber,
    order.totalAmount,
    createdAt
  );
  const nibssSessionId =
    order.sessionId || generatePendingNibssSessionId(createdAt, order.id);

  const itemsSummary =
    order.items && order.items.length > 0
      ? order.items.map((i) => `${i.quantity}x ${i.product.name}`).join(', ')
      : 'Local POS Basket';

  const itemsCount =
    order.items && order.items.length > 0
      ? order.items.reduce((sum, i) => sum + i.quantity, 0)
      : 1;

  return {
    id: order.id,
    receiptNumber: order.receiptNumber,
    offlineReference,
    nibssSessionId,
    branchId,
    branchName,
    cashierName: order.cashierName || 'Blessing Okon',
    totalAmount: order.totalAmount,
    vatAmount: order.vatAmount || 0,
    posFee: order.posFee || 0,
    netSettlement: order.netSettlement || order.totalAmount - (order.posFee || 0),
    paymentMethod: order.paymentMethod,
    targetAccount: resolveTargetAccount(order.paymentMethod),
    createdAt,
    syncedAt: status === 'synced' ? createdAt + 12000 : undefined,
    status,
    retryCount: status === 'conflict_flagged' ? 2 : 0,
    contentHash,
    itemsSummary,
    itemsCount,
    orderData: order,
  };
}

/**
 * Computes real-time KPIs for the persistent Offline Sync Status Dashboard.
 */
export function computeOfflineSyncMetrics(
  queue: OfflineSyncTransactionItem[],
  isOffline: boolean,
  nowTimestamp: number = Date.now()
): OfflineSyncMetrics {
  const pendingItems = queue.filter(
    (item) => item.status === 'pending_sync' || item.status === 'syncing'
  );
  const conflictItems = queue.filter((item) => item.status === 'conflict_flagged');
  const syncedItems = queue.filter((item) => item.status === 'synced');

  const unsyncedItems = [...pendingItems, ...conflictItems];

  const totalPendingValue = unsyncedItems.reduce(
    (sum, item) => sum + Math.max(0, item.totalAmount),
    0
  );
  const totalPendingVat = unsyncedItems.reduce(
    (sum, item) => sum + Math.max(0, item.vatAmount),
    0
  );
  const totalSyncedValue = syncedItems.reduce(
    (sum, item) => sum + Math.max(0, item.totalAmount),
    0
  );

  let oldestPendingAgeMinutes = 0;
  if (unsyncedItems.length > 0) {
    const oldestCreatedAt = Math.min(...unsyncedItems.map((i) => i.createdAt));
    const diffMs = Math.max(0, nowTimestamp - oldestCreatedAt);
    oldestPendingAgeMinutes = Math.max(1, Math.round(diffMs / 60000));
  }

  let syncHealthStatus: OfflineSyncMetrics['syncHealthStatus'] = 'ALL_SYNCED';
  if (conflictItems.length > 0) {
    syncHealthStatus = 'SYNC_ATTENTION';
  } else if (isOffline) {
    syncHealthStatus = 'OFFLINE_BUFFERING';
  } else if (pendingItems.length > 0) {
    syncHealthStatus = 'QUEUE_BACKLOG';
  }

  const totalQueueCount = queue.length;
  const syncCompletionPercent =
    totalQueueCount > 0
      ? Math.round((syncedItems.length / totalQueueCount) * 100)
      : 100;

  const estimatedFlushSeconds = Number((unsyncedItems.length * 0.45).toFixed(1));

  return {
    pendingCount: pendingItems.length,
    conflictCount: conflictItems.length,
    syncedCount: syncedItems.length,
    totalQueueCount,
    totalPendingValue,
    totalPendingVat,
    totalSyncedValue,
    oldestPendingAgeMinutes,
    syncHealthStatus,
    estimatedFlushSeconds,
    syncCompletionPercent,
  };
}

/**
 * Reconciles pending local-first transactions with NIBSS / Cloud Ledger.
 */
export function reconcileOfflineBatchWithNibss(
  queue: OfflineSyncTransactionItem[],
  syncTimestamp: number = Date.now()
): {
  updatedQueue: OfflineSyncTransactionItem[];
  newlySyncedItems: OfflineSyncTransactionItem[];
  syncedValue: number;
  syncedCount: number;
} {
  const newlySyncedItems: OfflineSyncTransactionItem[] = [];

  const updatedQueue = queue.map((item) => {
    if (item.status === 'pending_sync' || item.status === 'syncing' || item.status === 'conflict_flagged') {
      const syncedItem: OfflineSyncTransactionItem = {
        ...item,
        status: 'synced',
        syncedAt: syncTimestamp,
        failureReason: undefined,
      };
      newlySyncedItems.push(syncedItem);
      return syncedItem;
    }
    return item;
  });

  const syncedValue = newlySyncedItems.reduce((sum, i) => sum + i.totalAmount, 0);

  return {
    updatedQueue,
    newlySyncedItems,
    syncedValue,
    syncedCount: newlySyncedItems.length,
  };
}

const BASE_NOW = Date.now();

export function getPlainOfflineSyncStatusLabel(status: OfflineSyncStatus): string {
  switch (status) {
    case 'pending_sync':
      return 'Waiting to Sync';
    case 'conflict_flagged':
      return 'Sync Failed — Retry';
    case 'synced':
      return 'Synced';
    default:
      return 'Waiting to Sync';
  }
}

export const INITIAL_OFFLINE_SYNC_QUEUE: OfflineSyncTransactionItem[] = [
  {
    id: 'off-sync-101',
    receiptNumber: 'MBT-OFF-8841',
    offlineReference: 'MBT-OFF-8841',
    nibssSessionId: '000013261109115804000188410921',
    branchId: 'ikeja',
    branchName: 'Ikeja Supermarket (Main)',
    cashierName: 'Blessing Okon',
    totalAmount: 42462.5,
    vatAmount: 2962.5,
    posFee: 212.31,
    netSettlement: 42250.19,
    paymentMethod: 'bank_transfer',
    targetAccount: 'Moniepoint MFB',
    createdAt: BASE_NOW - 1000 * 60 * 14, // 14 mins ago
    status: 'pending_sync',
    retryCount: 0,
    contentHash: generateLocalContentHash('MBT-OFF-8841', 42462.5, BASE_NOW - 1000 * 60 * 14),
    itemsSummary: '2x Indomie Super Pack Carton, 2x Power Oil 3L',
    itemsCount: 4,
    orderData: {
      id: 'off-sync-101',
      receiptNumber: 'MBT-OFF-8841',
      items: [],
      subtotal: 39500,
      vatAmount: 2962.5,
      totalAmount: 42462.5,
      cogsAmount: 33200,
      grossProfit: 6300,
      posFee: 212.31,
      netSettlement: 42250.19,
      paymentMethod: 'bank_transfer',
      cashierName: 'Blessing Okon',
      terminalId: 'TER-IKEJA-01',
      sessionId: '000013261109115804000188410921',
      rrn: '261109884109',
      senderName: 'CHUKWUMA ADEBAYO',
      senderBank: 'GTBank Transfer',
      createdAt: BASE_NOW - 1000 * 60 * 14,
      status: 'paid',
      isVatApplied: true,
      isOffline: true,
      offlineReference: 'MBT-OFF-8841',
    },
  },
  {
    id: 'off-sync-102',
    receiptNumber: 'MBT-OFF-8842',
    offlineReference: 'MBT-OFF-8842',
    nibssSessionId: '000013261109120319000188420418',
    branchId: 'ikeja',
    branchName: 'Ikeja Supermarket (Main)',
    cashierName: 'Tunde Bakare',
    totalAmount: 19887.5,
    vatAmount: 1387.5,
    posFee: 99.44,
    netSettlement: 19788.06,
    paymentMethod: 'moniepoint_pos',
    targetAccount: 'Moniepoint MFB',
    createdAt: BASE_NOW - 1000 * 60 * 8, // 8 mins ago
    status: 'pending_sync',
    retryCount: 0,
    contentHash: generateLocalContentHash('MBT-OFF-8842', 19887.5, BASE_NOW - 1000 * 60 * 8),
    itemsSummary: '3x Peak Milk Refill 400g, 1x Golden Penny Semovita 10kg',
    itemsCount: 4,
    orderData: {
      id: 'off-sync-102',
      receiptNumber: 'MBT-OFF-8842',
      items: [],
      subtotal: 18500,
      vatAmount: 1387.5,
      totalAmount: 19887.5,
      cogsAmount: 15100,
      grossProfit: 3400,
      posFee: 99.44,
      netSettlement: 19788.06,
      paymentMethod: 'moniepoint_pos',
      cashierName: 'Tunde Bakare',
      terminalId: 'TER-IKEJA-02',
      sessionId: '000013261109120319000188420418',
      rrn: '261109884204',
      senderName: 'FUNKE AKINDELE',
      senderBank: 'Access Bank POS',
      createdAt: BASE_NOW - 1000 * 60 * 8,
      status: 'paid',
      isVatApplied: true,
      isOffline: true,
      offlineReference: 'MBT-OFF-8842',
    },
  },
  {
    id: 'off-sync-103',
    receiptNumber: 'MBT-OFF-8843',
    offlineReference: 'MBT-OFF-8843',
    nibssSessionId: '000013261109120645000188430772',
    branchId: 'lekki',
    branchName: 'Lekki Phase 1 Express',
    cashierName: 'Sadiq Abdullahi',
    totalAmount: 65575,
    vatAmount: 4575,
    posFee: 327.88,
    netSettlement: 65247.12,
    paymentMethod: 'opay_pos',
    targetAccount: 'OPay Merchant',
    createdAt: BASE_NOW - 1000 * 60 * 4, // 4 mins ago
    status: 'conflict_flagged',
    retryCount: 2,
    failureReason: 'Connection timed out — tap Retry to sync',
    contentHash: generateLocalContentHash('MBT-OFF-8843', 65575, BASE_NOW - 1000 * 60 * 4),
    itemsSummary: '4x Coca-Cola Crate (24 Bottles), 2x Kellogg Cornflakes',
    itemsCount: 6,
    orderData: {
      id: 'off-sync-103',
      receiptNumber: 'MBT-OFF-8843',
      items: [],
      subtotal: 61000,
      vatAmount: 4575,
      totalAmount: 65575,
      cogsAmount: 51200,
      grossProfit: 9800,
      posFee: 327.88,
      netSettlement: 65247.12,
      paymentMethod: 'opay_pos',
      cashierName: 'Sadiq Abdullahi',
      terminalId: 'TER-LEKKI-01',
      sessionId: '000013261109120645000188430772',
      rrn: '261109884307',
      senderName: 'BOLA TINUBU VENTURES',
      senderBank: 'Zenith Bank Transfer',
      createdAt: BASE_NOW - 1000 * 60 * 4,
      status: 'paid',
      isVatApplied: true,
      isOffline: true,
      offlineReference: 'MBT-OFF-8843',
    },
  },
  {
    id: 'off-sync-100',
    receiptNumber: 'MBT-OFF-8839',
    offlineReference: 'MBT-OFF-8839',
    nibssSessionId: '000013261109113012000188390114',
    branchId: 'ikeja',
    branchName: 'Ikeja Supermarket (Main)',
    cashierName: 'Blessing Okon',
    totalAmount: 15587.5,
    vatAmount: 1087.5,
    posFee: 0,
    netSettlement: 15587.5,
    paymentMethod: 'cash',
    targetAccount: 'Cash Drawer',
    createdAt: BASE_NOW - 1000 * 60 * 38,
    syncedAt: BASE_NOW - 1000 * 60 * 22,
    status: 'synced',
    retryCount: 0,
    contentHash: generateLocalContentHash('MBT-OFF-8839', 15587.5, BASE_NOW - 1000 * 60 * 38),
    itemsSummary: '1x Indomie Super Pack Carton (40 pcs)',
    itemsCount: 1,
    orderData: {
      id: 'off-sync-100',
      receiptNumber: 'MBT-OFF-8839',
      items: [],
      subtotal: 14500,
      vatAmount: 1087.5,
      totalAmount: 15587.5,
      cogsAmount: 12200,
      grossProfit: 2300,
      posFee: 0,
      netSettlement: 15587.5,
      paymentMethod: 'cash',
      cashierName: 'Blessing Okon',
      terminalId: 'TER-IKEJA-01',
      sessionId: '000013261109113012000188390114',
      rrn: '261109883901',
      createdAt: BASE_NOW - 1000 * 60 * 38,
      status: 'paid',
      isVatApplied: true,
      isOffline: true,
      offlineReference: 'MBT-OFF-8839',
    },
  },
];
