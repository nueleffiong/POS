import {
  deleteDoc,
  doc,
  runTransaction,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  getFirebaseDb,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import {
  firestorePaths,
  getBusinessSubdocRef,
  isActiveRealBusinessId,
  sanitizePathId,
} from './firestorePaths';
import {
  applyStockDeltaToBranchMap,
  applyStockTransferMaps,
  extractStockByBranchMap,
  stripUndefinedDeep,
} from '../utils/cloudSyncModelLogic';
import { ParkedOrder } from '../utils/currency';
import type {
  B2BInvoice,
  BankAccount,
  Branch,
  BusinessEntity,
  CashierShift,
  CreditDebitNote,
  CustomerDebt,
  CustomerProfile,
  GiftCard,
  LedgerEntry,
  LoyaltyCampaign,
  OperatingExpense,
  Order,
  POSTerminal,
  PayrollRun,
  Product,
  PurchaseOrder,
  PurchaseOrderGRN,
  QuoteDocument,
  RecurringSchedule,
  SignedWaybillRecord,
  StaffAdvanceOrDeduction,
  StaffCompensationProfile,
  StaffMember,
  StockAdjustment,
  StockTransfer,
  Supplier,
} from '../types/paysync';

export interface MutationResult {
  ok: boolean;
  id?: string;
  skipped?: boolean;
  error?: string;
}

function getReadyFirestoreContext(businessId: string) {
  const fsDb = getFirebaseDb();
  const uid = auth.currentUser?.uid || null;
  if (!fsDb || !uid || !isActiveRealBusinessId(businessId)) {
    return null;
  }
  return { fsDb, uid, businessId: sanitizePathId(businessId, 'biz') };
}

export async function upsertBusinessProfileDirect(
  business: BusinessEntity
): Promise<MutationResult> {
  const ctx = getReadyFirestoreContext(business.id);
  if (!ctx) return { ok: false, skipped: true };
  const path = firestorePaths.business(ctx.businessId);
  try {
    const payload = stripUndefinedDeep({
      ...business,
      id: ctx.businessId,
      ownerId: business.ownerUid || ctx.uid,
      ownerUid: business.ownerUid || ctx.uid,
      updatedAt: new Date().toISOString(),
    });
    await setDoc(doc(ctx.fsDb, 'businesses', ctx.businessId), payload, { merge: true });
    return { ok: true, id: ctx.businessId };
  } catch (err) {
    const info = handleFirestoreError(err, OperationType.WRITE, path);
    return { ok: false, error: info.error };
  }
}

export async function upsertBranchDirect(
  businessId: string,
  branch: Branch
): Promise<MutationResult> {
  const ctx = getReadyFirestoreContext(businessId);
  if (!ctx) return { ok: false, skipped: true };
  const docId = sanitizePathId(branch.id);
  const path = firestorePaths.branchDoc(ctx.businessId, docId);
  try {
    const payload = stripUndefinedDeep({
      ...branch,
      id: docId,
      businessId: ctx.businessId,
      business_id: ctx.businessId,
      ownerUid: ctx.uid,
      clientCreatedAt: (branch as { clientCreatedAt?: number }).clientCreatedAt || Date.now(),
      updatedAt: new Date().toISOString(),
    });
    await setDoc(getBusinessSubdocRef(ctx.fsDb, ctx.businessId, 'branches', docId), payload, {
      merge: true,
    });
    return { ok: true, id: docId };
  } catch (err) {
    const info = handleFirestoreError(err, OperationType.WRITE, path);
    return { ok: false, error: info.error };
  }
}

export async function deleteBranchDirect(
  businessId: string,
  branchId: string
): Promise<MutationResult> {
  const ctx = getReadyFirestoreContext(businessId);
  if (!ctx) return { ok: false, skipped: true };
  const docId = sanitizePathId(branchId);
  const path = firestorePaths.branchDoc(ctx.businessId, docId);
  try {
    await deleteDoc(getBusinessSubdocRef(ctx.fsDb, ctx.businessId, 'branches', docId));
    return { ok: true, id: docId };
  } catch (err) {
    const info = handleFirestoreError(err, OperationType.DELETE, path);
    return { ok: false, error: info.error };
  }
}

export async function upsertProductDirect(
  businessId: string,
  branchId: string,
  product: Product
): Promise<MutationResult> {
  const ctx = getReadyFirestoreContext(businessId);
  if (!ctx) return { ok: false, skipped: true };
  const docId = sanitizePathId(product.id);
  const targetBranch = sanitizePathId(product.branchId || branchId || 'main', 'main');
  const path = firestorePaths.productDoc(ctx.businessId, docId);

  const existingMap = extractStockByBranchMap(product as unknown as Record<string, unknown>);
  if (Object.keys(existingMap).length === 0 && targetBranch !== 'all') {
    existingMap[targetBranch] = Number(product.stock ?? 0) || 0;
  }
  const totalStock =
    Object.keys(existingMap).length > 0
      ? Object.values(existingMap).reduce((s, n) => s + (Number(n) || 0), 0)
      : Number(product.stock ?? 0) || 0;

  try {
    const nowMs = Date.now();
    const payload = stripUndefinedDeep({
      ...product,
      id: docId,
      businessId: ctx.businessId,
      business_id: ctx.businessId,
      branchId: targetBranch,
      branch_id: targetBranch,
      ownerUid: ctx.uid,
      stock: totalStock,
      stockQty: totalStock,
      stockByBranch: existingMap,
      branchStock: {
        ikeja: existingMap.ikeja ?? 0,
        alaba: existingMap.alaba ?? 0,
        uyo: existingMap.uyo ?? 0,
        ...existingMap,
      },
      clientCreatedAt: (product as { clientCreatedAt?: number }).clientCreatedAt || nowMs,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await setDoc(getBusinessSubdocRef(ctx.fsDb, ctx.businessId, 'products', docId), payload, {
      merge: true,
    });
    return { ok: true, id: docId };
  } catch (err) {
    const info = handleFirestoreError(err, OperationType.WRITE, path);
    return { ok: false, error: info.error };
  }
}

export async function upsertProductsBatchDirect(
  businessId: string,
  branchId: string,
  products: Product[]
): Promise<MutationResult> {
  const ctx = getReadyFirestoreContext(businessId);
  if (!ctx) return { ok: false, skipped: true };
  if (products.length === 0) return { ok: true };
  const path = firestorePaths.products(ctx.businessId);
  try {
    const CHUNK = 350;
    for (let i = 0; i < products.length; i += CHUNK) {
      const slice = products.slice(i, i + CHUNK);
      const batch = writeBatch(ctx.fsDb);
      for (const product of slice) {
        const docId = sanitizePathId(product.id);
        const targetBranch = sanitizePathId(product.branchId || branchId || 'main', 'main');
        const stockMap = extractStockByBranchMap(product as unknown as Record<string, unknown>);
        if (Object.keys(stockMap).length === 0 && targetBranch !== 'all') {
          stockMap[targetBranch] = Number(product.stock ?? 0) || 0;
        }
        const totalStock =
          Object.keys(stockMap).length > 0
            ? Object.values(stockMap).reduce((s, n) => s + (Number(n) || 0), 0)
            : Number(product.stock ?? 0) || 0;

        batch.set(
          getBusinessSubdocRef(ctx.fsDb, ctx.businessId, 'products', docId),
          stripUndefinedDeep({
            ...product,
            id: docId,
            businessId: ctx.businessId,
            business_id: ctx.businessId,
            branchId: targetBranch,
            ownerUid: ctx.uid,
            stock: totalStock,
            stockQty: totalStock,
            stockByBranch: stockMap,
            clientCreatedAt: (product as { clientCreatedAt?: number }).clientCreatedAt || Date.now(),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
          { merge: true }
        );
      }
      await batch.commit();
    }
    return { ok: true };
  } catch (err) {
    const info = handleFirestoreError(err, OperationType.WRITE, path);
    return { ok: false, error: info.error };
  }
}

export async function deleteProductDirect(
  businessId: string,
  productId: string
): Promise<MutationResult> {
  const ctx = getReadyFirestoreContext(businessId);
  if (!ctx) return { ok: false, skipped: true };
  const docId = sanitizePathId(productId);
  const path = firestorePaths.productDoc(ctx.businessId, docId);
  try {
    await deleteDoc(getBusinessSubdocRef(ctx.fsDb, ctx.businessId, 'products', docId));
    return { ok: true, id: docId };
  } catch (err) {
    const info = handleFirestoreError(err, OperationType.DELETE, path);
    return { ok: false, error: info.error };
  }
}

export async function commitPosSaleTransaction(params: {
  businessId: string;
  branchId: string;
  order: Order;
  ledgerEntries?: LedgerEntry[];
  customerDebt?: CustomerDebt | null;
  convertedQuoteId?: string | null;
  allowNegativeStock?: boolean;
}): Promise<MutationResult> {
  const ctx = getReadyFirestoreContext(params.businessId);
  if (!ctx) return { ok: false, skipped: true };
  const saleId = sanitizePathId(params.order.id || `ord_${Date.now()}`);
  const cleanBranchId = sanitizePathId(params.branchId || params.order.branchId || 'main', 'main');
  const path = firestorePaths.saleDoc(ctx.businessId, saleId);

  try {
    await runTransaction(ctx.fsDb, async (tx) => {
      const saleRef = getBusinessSubdocRef(ctx.fsDb, ctx.businessId, 'sales', saleId);

      const lineDeductions = new Map<
        string,
        { product: Product; qty: number }
      >();
      for (const item of params.order.items) {
        const prodId = sanitizePathId(item.product?.id || '');
        if (!prodId || prodId.startsWith('giftcard')) continue;
        const qty = Math.max(0, Number(item.baseUnitsDeducted ?? item.quantity) || 0);
        if (qty <= 0) continue;
        const existing = lineDeductions.get(prodId);
        lineDeductions.set(prodId, {
          product: item.product,
          qty: (existing?.qty || 0) + qty,
        });
      }

      // 1. All Reads FIRST
      const prodSnapshots = await Promise.all(
        Array.from(lineDeductions.entries()).map(async ([prodId, meta]) => {
          const prodRef = getBusinessSubdocRef(ctx.fsDb, ctx.businessId, 'products', prodId);
          const snap = await tx.get(prodRef);
          return { prodId, prodRef, snap, meta };
        })
      );

      let customerRef = null as ReturnType<typeof getBusinessSubdocRef> | null;
      let customerSnapData: Record<string, unknown> | null = null;
      if (
        params.order.storeCreditApplied &&
        params.order.storeCreditApplied > 0 &&
        params.order.customerId
      ) {
        customerRef = getBusinessSubdocRef(
          ctx.fsDb,
          ctx.businessId,
          'customers',
          sanitizePathId(params.order.customerId)
        );
        const custSnap = await tx.get(customerRef);
        customerSnapData = custSnap.exists() ? (custSnap.data() as Record<string, unknown>) : null;
      }

      // 2. Write Sale Receipt Document
      const clientCreatedAt = Number(params.order.createdAt) || Date.now();
      const saleDocPayload = stripUndefinedDeep({
        ...params.order,
        id: saleId,
        receiptId: saleId,
        businessId: ctx.businessId,
        branchId: cleanBranchId,
        ownerUid: ctx.uid,
        grandTotal: Number(params.order.totalAmount) || 0,
        isOffline: false,
        clientCreatedAt,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      tx.set(saleRef, saleDocPayload, { merge: true });

      // 3. Atomically decrement branch-scoped product stock
      for (const { prodId, prodRef, snap, meta } of prodSnapshots) {
        const currentData = snap.exists()
          ? (snap.data() as Record<string, unknown>)
          : (meta.product as unknown as Record<string, unknown>);
        const currentMap = extractStockByBranchMap(currentData);
        const fallbackStock = Number(
          currentData.stock ?? currentData.stockQty ?? meta.product.stock ?? 0
        );
        const deltaResult = applyStockDeltaToBranchMap({
          existingMap: currentMap,
          branchId: cleanBranchId,
          delta: -meta.qty,
          fallbackTotalStock: fallbackStock,
          allowNegative: params.allowNegativeStock !== false,
        });

        tx.set(
          prodRef,
          stripUndefinedDeep({
            id: prodId,
            businessId: ctx.businessId,
            branchId: String(currentData.branchId || cleanBranchId),
            sku: String(currentData.sku || meta.product.sku || prodId),
            name: String(currentData.name || meta.product.name || 'Product'),
            sellingPrice: Number(currentData.sellingPrice ?? meta.product.sellingPrice ?? 0) || 0,
            costPrice: Number(currentData.costPrice ?? meta.product.costPrice ?? 0) || 0,
            stock: deltaResult.nextTotalStock,
            stockQty: deltaResult.nextTotalStock,
            stockByBranch: deltaResult.nextStockByBranch,
            branchStock: {
              ikeja: deltaResult.nextStockByBranch.ikeja ?? 0,
              alaba: deltaResult.nextStockByBranch.alaba ?? 0,
              uyo: deltaResult.nextStockByBranch.uyo ?? 0,
              ...deltaResult.nextStockByBranch,
            },
            updatedAt: serverTimestamp(),
          }),
          { merge: true }
        );
      }

      // 4. Optional Customer Store Credit Deduction
      if (customerRef && customerSnapData && params.order.storeCreditApplied) {
        const prevCredit = Number(customerSnapData.storeCreditBalance ?? 0) || 0;
        const nextCredit = Math.max(
          0,
          Math.round((prevCredit - params.order.storeCreditApplied) * 100) / 100
        );
        tx.set(
          customerRef,
          { storeCreditBalance: nextCredit, updatedAt: serverTimestamp() },
          { merge: true }
        );
      }

      // 5. Append Ledger Entries
      if (params.ledgerEntries && params.ledgerEntries.length > 0) {
        for (const led of params.ledgerEntries) {
          const ledId = sanitizePathId(led.id);
          tx.set(
            getBusinessSubdocRef(ctx.fsDb, ctx.businessId, 'ledger', ledId),
            stripUndefinedDeep({
              ...led,
              id: ledId,
              businessId: ctx.businessId,
              branchId: cleanBranchId,
              clientCreatedAt: Number(led.date) || clientCreatedAt,
              createdAt: serverTimestamp(),
            }),
            { merge: true }
          );
        }
      }

      // 6. Optional Customer Debt Record
      if (params.customerDebt) {
        const debtId = sanitizePathId(params.customerDebt.id);
        tx.set(
          getBusinessSubdocRef(ctx.fsDb, ctx.businessId, 'customerDebts', debtId),
          stripUndefinedDeep({
            ...params.customerDebt,
            id: debtId,
            businessId: ctx.businessId,
            branchId: cleanBranchId,
            clientCreatedAt,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
          { merge: true }
        );
      }

      // 7. Optional Mark Converted Quote
      if (params.convertedQuoteId) {
        const quoteRef = getBusinessSubdocRef(
          ctx.fsDb,
          ctx.businessId,
          'quotes',
          sanitizePathId(params.convertedQuoteId)
        );
        tx.set(
          quoteRef,
          {
            status: 'converted',
            convertedOrderId: saleId,
            convertedReceiptNumber: params.order.receiptNumber,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      }
    });

    return { ok: true, id: saleId };
  } catch (err) {
    const info = handleFirestoreError(err, OperationType.WRITE, path);
    return { ok: false, id: saleId, error: info.error };
  }
}

export async function voidOrRefundSaleTransaction(params: {
  businessId: string;
  order: Order;
  mode: 'voided' | 'refunded';
  reason: string;
  actor: string;
}): Promise<MutationResult> {
  const ctx = getReadyFirestoreContext(params.businessId);
  if (!ctx) return { ok: false, skipped: true };
  const saleId = sanitizePathId(params.order.id);
  const targetBranchId = sanitizePathId(params.order.branchId || 'main', 'main');
  const path = firestorePaths.saleDoc(ctx.businessId, saleId);

  try {
    await runTransaction(ctx.fsDb, async (tx) => {
      const saleRef = getBusinessSubdocRef(ctx.fsDb, ctx.businessId, 'sales', saleId);

      const lineRestores = new Map<string, { product: Product; qty: number }>();
      for (const item of params.order.items) {
        const prodId = sanitizePathId(item.product?.id || '');
        if (!prodId || prodId.startsWith('giftcard')) continue;
        const qty = Math.max(0, Number(item.baseUnitsDeducted ?? item.quantity) || 0);
        if (qty <= 0) continue;
        const prev = lineRestores.get(prodId);
        lineRestores.set(prodId, {
          product: item.product,
          qty: (prev?.qty || 0) + qty,
        });
      }

      const prodSnapshots = await Promise.all(
        Array.from(lineRestores.entries()).map(async ([prodId, meta]) => {
          const prodRef = getBusinessSubdocRef(ctx.fsDb, ctx.businessId, 'products', prodId);
          const snap = await tx.get(prodRef);
          return { prodId, prodRef, snap, meta };
        })
      );

      tx.set(
        saleRef,
        stripUndefinedDeep({
          id: saleId,
          businessId: ctx.businessId,
          status: 'voided',
          refundStatus: params.mode,
          voidReason: params.reason,
          voidedBy: params.actor,
          voidedAt: Date.now(),
          updatedAt: serverTimestamp(),
        }),
        { merge: true }
      );

      for (const { prodId, prodRef, snap, meta } of prodSnapshots) {
        if (!snap.exists()) continue;
        const currentData = snap.data() as Record<string, unknown>;
        const currentMap = extractStockByBranchMap(currentData);
        const fallbackStock = Number(currentData.stock ?? currentData.stockQty ?? 0);
        const restored = applyStockDeltaToBranchMap({
          existingMap: currentMap,
          branchId: targetBranchId,
          delta: meta.qty,
          fallbackTotalStock: fallbackStock,
          allowNegative: false,
        });
        tx.set(
          prodRef,
          {
            id: prodId,
            stock: restored.nextTotalStock,
            stockQty: restored.nextTotalStock,
            stockByBranch: restored.nextStockByBranch,
            branchStock: {
              ikeja: restored.nextStockByBranch.ikeja ?? 0,
              alaba: restored.nextStockByBranch.alaba ?? 0,
              uyo: restored.nextStockByBranch.uyo ?? 0,
              ...restored.nextStockByBranch,
            },
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      }
    });
    return { ok: true, id: saleId };
  } catch (err) {
    const info = handleFirestoreError(err, OperationType.WRITE, path);
    return { ok: false, id: saleId, error: info.error };
  }
}

export async function parkHeldCartDirect(
  businessId: string,
  parkedOrder: ParkedOrder
): Promise<MutationResult> {
  const ctx = getReadyFirestoreContext(businessId);
  if (!ctx) return { ok: false, skipped: true };
  const docId = sanitizePathId(parkedOrder.id);
  const path = firestorePaths.heldCartDoc(ctx.businessId, docId);
  try {
    await setDoc(
      getBusinessSubdocRef(ctx.fsDb, ctx.businessId, 'heldCarts', docId),
      stripUndefinedDeep({
        ...parkedOrder,
        id: docId,
        businessId: ctx.businessId,
        branchId: sanitizePathId(parkedOrder.branchId || 'main', 'main'),
        clientCreatedAt: Number(parkedOrder.parkedAt) || Date.now(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
      { merge: true }
    );
    return { ok: true, id: docId };
  } catch (err) {
    const info = handleFirestoreError(err, OperationType.WRITE, path);
    return { ok: false, error: info.error };
  }
}

export async function deleteHeldCartDirect(
  businessId: string,
  cartId: string
): Promise<MutationResult> {
  const ctx = getReadyFirestoreContext(businessId);
  if (!ctx) return { ok: false, skipped: true };
  const docId = sanitizePathId(cartId);
  const path = firestorePaths.heldCartDoc(ctx.businessId, docId);
  try {
    await deleteDoc(getBusinessSubdocRef(ctx.fsDb, ctx.businessId, 'heldCarts', docId));
    return { ok: true, id: docId };
  } catch (err) {
    const info = handleFirestoreError(err, OperationType.DELETE, path);
    return { ok: false, error: info.error };
  }
}

export async function upsertSupplierDirect(
  businessId: string,
  supplier: Supplier
): Promise<MutationResult> {
  const ctx = getReadyFirestoreContext(businessId);
  if (!ctx) return { ok: false, skipped: true };
  const docId = sanitizePathId(supplier.id);
  const path = firestorePaths.supplierDoc(ctx.businessId, docId);
  try {
    await setDoc(
      getBusinessSubdocRef(ctx.fsDb, ctx.businessId, 'suppliers', docId),
      stripUndefinedDeep({
        ...supplier,
        id: docId,
        businessId: ctx.businessId,
        clientCreatedAt: (supplier as { clientCreatedAt?: number }).clientCreatedAt || Date.now(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
      { merge: true }
    );
    return { ok: true, id: docId };
  } catch (err) {
    const info = handleFirestoreError(err, OperationType.WRITE, path);
    return { ok: false, error: info.error };
  }
}

export async function commitRestockGrnBatch(params: {
  businessId: string;
  branchId: string;
  grn: PurchaseOrderGRN;
  affectedProducts: Product[];
  supplierUpdate?: Supplier;
  linkedPo?: PurchaseOrder | null;
  expenses?: OperatingExpense[];
  ledgerEntries?: LedgerEntry[];
}): Promise<MutationResult> {
  const ctx = getReadyFirestoreContext(params.businessId);
  if (!ctx) return { ok: false, skipped: true };
  const grnId = sanitizePathId(params.grn.id);
  const cleanBranchId = sanitizePathId(params.branchId || params.grn.branchId || 'main', 'main');
  const path = firestorePaths.restockDoc(ctx.businessId, grnId);

  try {
    const batch = writeBatch(ctx.fsDb);
    const nowMs = Number(params.grn.dateReceived || params.grn.date) || Date.now();

    batch.set(
      getBusinessSubdocRef(ctx.fsDb, ctx.businessId, 'restocks', grnId),
      stripUndefinedDeep({
        ...params.grn,
        id: grnId,
        businessId: ctx.businessId,
        branchId: cleanBranchId,
        ownerUid: ctx.uid,
        clientCreatedAt: nowMs,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
      { merge: true }
    );

    for (const prod of params.affectedProducts) {
      const prodId = sanitizePathId(prod.id);
      const stockMap = extractStockByBranchMap(prod as unknown as Record<string, unknown>);
      if (Object.keys(stockMap).length === 0) {
        stockMap[cleanBranchId] = Number(prod.stock ?? 0) || 0;
      }
      const totalStock = Object.values(stockMap).reduce((s, n) => s + (Number(n) || 0), 0);

      batch.set(
        getBusinessSubdocRef(ctx.fsDb, ctx.businessId, 'products', prodId),
        stripUndefinedDeep({
          ...prod,
          id: prodId,
          businessId: ctx.businessId,
          branchId: prod.branchId || cleanBranchId,
          stock: totalStock,
          stockQty: totalStock,
          stockByBranch: stockMap,
          branchStock: {
            ikeja: stockMap.ikeja ?? 0,
            alaba: stockMap.alaba ?? 0,
            uyo: stockMap.uyo ?? 0,
            ...stockMap,
          },
          clientCreatedAt: (prod as { clientCreatedAt?: number }).clientCreatedAt || nowMs,
          updatedAt: serverTimestamp(),
        }),
        { merge: true }
      );
    }

    if (params.supplierUpdate) {
      const supId = sanitizePathId(params.supplierUpdate.id);
      batch.set(
        getBusinessSubdocRef(ctx.fsDb, ctx.businessId, 'suppliers', supId),
        stripUndefinedDeep({
          ...params.supplierUpdate,
          id: supId,
          businessId: ctx.businessId,
          updatedAt: serverTimestamp(),
        }),
        { merge: true }
      );
    }

    if (params.linkedPo) {
      const poId = sanitizePathId(params.linkedPo.id);
      batch.set(
        getBusinessSubdocRef(ctx.fsDb, ctx.businessId, 'purchaseOrders', poId),
        stripUndefinedDeep({
          ...params.linkedPo,
          id: poId,
          businessId: ctx.businessId,
          updatedAt: serverTimestamp(),
        }),
        { merge: true }
      );
    }

    if (params.expenses) {
      for (const exp of params.expenses) {
        const expId = sanitizePathId(exp.id);
        batch.set(
          getBusinessSubdocRef(ctx.fsDb, ctx.businessId, 'expenses', expId),
          stripUndefinedDeep({
            ...exp,
            id: expId,
            businessId: ctx.businessId,
            branchId: cleanBranchId,
            clientCreatedAt: Number(exp.date) || nowMs,
            createdAt: serverTimestamp(),
          }),
          { merge: true }
        );
      }
    }

    if (params.ledgerEntries) {
      for (const led of params.ledgerEntries) {
        const ledId = sanitizePathId(led.id);
        batch.set(
          getBusinessSubdocRef(ctx.fsDb, ctx.businessId, 'ledger', ledId),
          stripUndefinedDeep({
            ...led,
            id: ledId,
            businessId: ctx.businessId,
            branchId: cleanBranchId,
            clientCreatedAt: Number(led.date) || nowMs,
            createdAt: serverTimestamp(),
          }),
          { merge: true }
        );
      }
    }

    await batch.commit();
    return { ok: true, id: grnId };
  } catch (err) {
    const info = handleFirestoreError(err, OperationType.WRITE, path);
    return { ok: false, error: info.error };
  }
}

export async function upsertPurchaseOrderDirect(
  businessId: string,
  po: PurchaseOrder
): Promise<MutationResult> {
  const ctx = getReadyFirestoreContext(businessId);
  if (!ctx) return { ok: false, skipped: true };
  const docId = sanitizePathId(po.id);
  const path = firestorePaths.purchaseOrderDoc(ctx.businessId, docId);
  try {
    await setDoc(
      getBusinessSubdocRef(ctx.fsDb, ctx.businessId, 'purchaseOrders', docId),
      stripUndefinedDeep({
        ...po,
        id: docId,
        businessId: ctx.businessId,
        clientCreatedAt: Date.parse(po.createdAt || '') || Date.now(),
        createdAt: po.createdAt || new Date().toISOString(),
        updatedAt: serverTimestamp(),
      }),
      { merge: true }
    );
    return { ok: true, id: docId };
  } catch (err) {
    const info = handleFirestoreError(err, OperationType.WRITE, path);
    return { ok: false, error: info.error };
  }
}

export async function commitStockTransferTransaction(params: {
  businessId: string;
  transfer: StockTransfer;
  fallbackProduct?: Product;
}): Promise<MutationResult> {
  const ctx = getReadyFirestoreContext(params.businessId);
  if (!ctx) return { ok: false, skipped: true };
  const trfId = sanitizePathId(params.transfer.id);
  const prodId = sanitizePathId(params.transfer.productId);
  const path = firestorePaths.transferDoc(ctx.businessId, trfId);

  try {
    await runTransaction(ctx.fsDb, async (tx) => {
      const prodRef = getBusinessSubdocRef(ctx.fsDb, ctx.businessId, 'products', prodId);
      const trfRef = getBusinessSubdocRef(ctx.fsDb, ctx.businessId, 'transfers', trfId);
      const prodSnap = await tx.get(prodRef);

      const currentData = prodSnap.exists()
        ? (prodSnap.data() as Record<string, unknown>)
        : ((params.fallbackProduct || {}) as Record<string, unknown>);
      const existingMap = extractStockByBranchMap(currentData);
      const fallbackTotal = Number(
        currentData.stock ?? currentData.stockQty ?? params.fallbackProduct?.stock ?? 0
      );

      const moved = applyStockTransferMaps({
        existingMap,
        fromBranchId: params.transfer.fromBranchId,
        toBranchId: params.transfer.toBranchId,
        quantity: params.transfer.quantity,
        fallbackTotalStock: fallbackTotal,
      });

      tx.set(
        trfRef,
        stripUndefinedDeep({
          ...params.transfer,
          id: trfId,
          businessId: ctx.businessId,
          ownerUid: ctx.uid,
          clientCreatedAt: Number(params.transfer.timestamp) || Date.now(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
        { merge: true }
      );

      if (prodSnap.exists() || params.fallbackProduct) {
        tx.set(
          prodRef,
          stripUndefinedDeep({
            id: prodId,
            businessId: ctx.businessId,
            stock: moved.nextTotalStock,
            stockQty: moved.nextTotalStock,
            stockByBranch: moved.nextStockByBranch,
            branchStock: {
              ikeja: moved.nextStockByBranch.ikeja ?? 0,
              alaba: moved.nextStockByBranch.alaba ?? 0,
              uyo: moved.nextStockByBranch.uyo ?? 0,
              ...moved.nextStockByBranch,
            },
            updatedAt: serverTimestamp(),
          }),
          { merge: true }
        );
      }
    });
    return { ok: true, id: trfId };
  } catch (err) {
    const info = handleFirestoreError(err, OperationType.WRITE, path);
    return { ok: false, error: info.error };
  }
}

export async function commitStockAdjustmentTransaction(params: {
  businessId: string;
  branchId: string;
  adjustment: StockAdjustment;
  productSnapshot?: Product;
  skipSaleableStockChange?: boolean;
}): Promise<MutationResult> {
  const ctx = getReadyFirestoreContext(params.businessId);
  if (!ctx) return { ok: false, skipped: true };
  const adjId = sanitizePathId(params.adjustment.id);
  const prodId = sanitizePathId(params.adjustment.productId);
  const cleanBranchId = sanitizePathId(params.branchId || 'main', 'main');
  const path = firestorePaths.stockAdjustmentDoc(ctx.businessId, adjId);

  try {
    await runTransaction(ctx.fsDb, async (tx) => {
      const prodRef = getBusinessSubdocRef(ctx.fsDb, ctx.businessId, 'products', prodId);
      const adjRef = getBusinessSubdocRef(ctx.fsDb, ctx.businessId, 'stockAdjustments', adjId);
      const prodSnap = await tx.get(prodRef);

      tx.set(
        adjRef,
        stripUndefinedDeep({
          ...params.adjustment,
          id: adjId,
          businessId: ctx.businessId,
          branchId: cleanBranchId,
          ownerUid: ctx.uid,
          clientCreatedAt: Number(params.adjustment.timestamp) || Date.now(),
          createdAt: serverTimestamp(),
        }),
        { merge: true }
      );

      if (prodSnap.exists() || params.productSnapshot) {
        const currentData = prodSnap.exists()
          ? (prodSnap.data() as Record<string, unknown>)
          : ((params.productSnapshot || {}) as Record<string, unknown>);
        if (params.skipSaleableStockChange && params.productSnapshot) {
          tx.set(
            prodRef,
            stripUndefinedDeep({
              id: prodId,
              damagedStockQty: params.productSnapshot.damagedStockQty,
              updatedAt: serverTimestamp(),
            }),
            { merge: true }
          );
        } else {
          const currentMap = extractStockByBranchMap(currentData);
          const fallbackTotal = Number(
            currentData.stock ?? currentData.stockQty ?? params.productSnapshot?.stock ?? 0
          );
          const adjusted = applyStockDeltaToBranchMap({
            existingMap: currentMap,
            branchId: cleanBranchId,
            delta: params.adjustment.quantityAdjusted,
            fallbackTotalStock: fallbackTotal,
            allowNegative: false,
          });
          tx.set(
            prodRef,
            stripUndefinedDeep({
              id: prodId,
              businessId: ctx.businessId,
              stock: adjusted.nextTotalStock,
              stockQty: adjusted.nextTotalStock,
              stockByBranch: adjusted.nextStockByBranch,
              branchStock: {
                ikeja: adjusted.nextStockByBranch.ikeja ?? 0,
                alaba: adjusted.nextStockByBranch.alaba ?? 0,
                uyo: adjusted.nextStockByBranch.uyo ?? 0,
                ...adjusted.nextStockByBranch,
              },
              damagedStockQty: params.productSnapshot?.damagedStockQty ?? currentData.damagedStockQty,
              updatedAt: serverTimestamp(),
            }),
            { merge: true }
          );
        }
      }
    });
    return { ok: true, id: adjId };
  } catch (err) {
    const info = handleFirestoreError(err, OperationType.WRITE, path);
    return { ok: false, error: info.error };
  }
}

export async function upsertInvoiceDirect(
  businessId: string,
  invoice: B2BInvoice
): Promise<MutationResult> {
  const ctx = getReadyFirestoreContext(businessId);
  if (!ctx) return { ok: false, skipped: true };
  const docId = sanitizePathId(invoice.id);
  const path = firestorePaths.invoiceDoc(ctx.businessId, docId);
  try {
    await setDoc(
      getBusinessSubdocRef(ctx.fsDb, ctx.businessId, 'invoices', docId),
      stripUndefinedDeep({
        ...invoice,
        id: docId,
        businessId: ctx.businessId,
        branchId: sanitizePathId(invoice.branchId || 'main', 'main'),
        ownerUid: ctx.uid,
        clientCreatedAt:
          (invoice as { clientCreatedAt?: number }).clientCreatedAt ||
          Date.parse(invoice.issueDate || '') ||
          Date.now(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
      { merge: true }
    );
    return { ok: true, id: docId };
  } catch (err) {
    const info = handleFirestoreError(err, OperationType.WRITE, path);
    return { ok: false, error: info.error };
  }
}

export async function markInvoicePaidTransaction(params: {
  businessId: string;
  updatedInvoice: B2BInvoice;
  ledgerEntry?: LedgerEntry | null;
}): Promise<MutationResult> {
  const ctx = getReadyFirestoreContext(params.businessId);
  if (!ctx) return { ok: false, skipped: true };
  const invId = sanitizePathId(params.updatedInvoice.id);
  const path = firestorePaths.invoiceDoc(ctx.businessId, invId);

  try {
    await runTransaction(ctx.fsDb, async (tx) => {
      const invRef = getBusinessSubdocRef(ctx.fsDb, ctx.businessId, 'invoices', invId);
      tx.set(
        invRef,
        stripUndefinedDeep({
          ...params.updatedInvoice,
          id: invId,
          businessId: ctx.businessId,
          branchId: sanitizePathId(params.updatedInvoice.branchId || 'main', 'main'),
          updatedAt: serverTimestamp(),
        }),
        { merge: true }
      );
      if (params.ledgerEntry) {
        const ledId = sanitizePathId(params.ledgerEntry.id);
        tx.set(
          getBusinessSubdocRef(ctx.fsDb, ctx.businessId, 'ledger', ledId),
          stripUndefinedDeep({
            ...params.ledgerEntry,
            id: ledId,
            businessId: ctx.businessId,
            branchId: sanitizePathId(params.updatedInvoice.branchId || 'main', 'main'),
            clientCreatedAt: Number(params.ledgerEntry.date) || Date.now(),
            createdAt: serverTimestamp(),
          }),
          { merge: true }
        );
      }
    });
    return { ok: true, id: invId };
  } catch (err) {
    const info = handleFirestoreError(err, OperationType.WRITE, path);
    return { ok: false, error: info.error };
  }
}

export async function upsertQuoteDirect(
  businessId: string,
  quote: QuoteDocument
): Promise<MutationResult> {
  const ctx = getReadyFirestoreContext(businessId);
  if (!ctx) return { ok: false, skipped: true };
  const docId = sanitizePathId(quote.id);
  const path = firestorePaths.quoteDoc(ctx.businessId, docId);
  try {
    await setDoc(
      getBusinessSubdocRef(ctx.fsDb, ctx.businessId, 'quotes', docId),
      stripUndefinedDeep({
        ...quote,
        id: docId,
        businessId: ctx.businessId,
        clientCreatedAt: Number(quote.createdAt) || Date.now(),
        updatedAt: serverTimestamp(),
      }),
      { merge: true }
    );
    return { ok: true, id: docId };
  } catch (err) {
    const info = handleFirestoreError(err, OperationType.WRITE, path);
    return { ok: false, error: info.error };
  }
}

export async function upsertCreditDebitNoteDirect(
  businessId: string,
  note: CreditDebitNote
): Promise<MutationResult> {
  const ctx = getReadyFirestoreContext(businessId);
  if (!ctx) return { ok: false, skipped: true };
  const docId = sanitizePathId(note.id);
  const path = firestorePaths.creditDebitNoteDoc(ctx.businessId, docId);
  try {
    await setDoc(
      getBusinessSubdocRef(ctx.fsDb, ctx.businessId, 'creditDebitNotes', docId),
      stripUndefinedDeep({
        ...note,
        id: docId,
        businessId: ctx.businessId,
        clientCreatedAt: Date.parse(note.createdAt || '') || Date.now(),
        updatedAt: serverTimestamp(),
      }),
      { merge: true }
    );
    return { ok: true, id: docId };
  } catch (err) {
    const info = handleFirestoreError(err, OperationType.WRITE, path);
    return { ok: false, error: info.error };
  }
}

export async function upsertRecurringScheduleDirect(
  businessId: string,
  schedule: RecurringSchedule
): Promise<MutationResult> {
  const ctx = getReadyFirestoreContext(businessId);
  if (!ctx) return { ok: false, skipped: true };
  const docId = sanitizePathId(schedule.id);
  const path = firestorePaths.recurringScheduleDoc(ctx.businessId, docId);
  try {
    await setDoc(
      getBusinessSubdocRef(ctx.fsDb, ctx.businessId, 'recurringSchedules', docId),
      stripUndefinedDeep({
        ...schedule,
        id: docId,
        businessId: ctx.businessId,
        clientCreatedAt: Date.now(),
        updatedAt: serverTimestamp(),
      }),
      { merge: true }
    );
    return { ok: true, id: docId };
  } catch (err) {
    const info = handleFirestoreError(err, OperationType.WRITE, path);
    return { ok: false, error: info.error };
  }
}

export async function upsertSignedWaybillDirect(
  businessId: string,
  waybill: SignedWaybillRecord
): Promise<MutationResult> {
  const ctx = getReadyFirestoreContext(businessId);
  if (!ctx) return { ok: false, skipped: true };
  const docId = sanitizePathId(waybill.id);
  const path = firestorePaths.signedWaybillDoc(ctx.businessId, docId);
  try {
    await setDoc(
      getBusinessSubdocRef(ctx.fsDb, ctx.businessId, 'signedWaybills', docId),
      stripUndefinedDeep({
        ...waybill,
        id: docId,
        businessId: ctx.businessId,
        clientCreatedAt: Date.parse(waybill.deliveredAt || '') || Date.now(),
        updatedAt: serverTimestamp(),
      }),
      { merge: true }
    );
    return { ok: true, id: docId };
  } catch (err) {
    const info = handleFirestoreError(err, OperationType.WRITE, path);
    return { ok: false, error: info.error };
  }
}

export async function recordExpenseDirect(
  businessId: string,
  branchId: string,
  expense: OperatingExpense,
  ledgerEntry?: LedgerEntry | null
): Promise<MutationResult> {
  const ctx = getReadyFirestoreContext(businessId);
  if (!ctx) return { ok: false, skipped: true };
  const expId = sanitizePathId(expense.id);
  const cleanBranchId = sanitizePathId(branchId || 'main', 'main');
  const path = firestorePaths.expenseDoc(ctx.businessId, expId);

  try {
    const batch = writeBatch(ctx.fsDb);
    const nowMs = Number(expense.date) || Date.now();
    batch.set(
      getBusinessSubdocRef(ctx.fsDb, ctx.businessId, 'expenses', expId),
      stripUndefinedDeep({
        ...expense,
        id: expId,
        businessId: ctx.businessId,
        branchId: cleanBranchId,
        ownerUid: ctx.uid,
        clientCreatedAt: nowMs,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
      { merge: true }
    );
    if (ledgerEntry) {
      const ledId = sanitizePathId(ledgerEntry.id);
      batch.set(
        getBusinessSubdocRef(ctx.fsDb, ctx.businessId, 'ledger', ledId),
        stripUndefinedDeep({
          ...ledgerEntry,
          id: ledId,
          businessId: ctx.businessId,
          branchId: cleanBranchId,
          clientCreatedAt: Number(ledgerEntry.date) || nowMs,
          createdAt: serverTimestamp(),
        }),
        { merge: true }
      );
    }
    await batch.commit();
    return { ok: true, id: expId };
  } catch (err) {
    const info = handleFirestoreError(err, OperationType.WRITE, path);
    return { ok: false, error: info.error };
  }
}

export async function recordLedgerEntryDirect(
  businessId: string,
  branchId: string,
  entry: LedgerEntry
): Promise<MutationResult> {
  const ctx = getReadyFirestoreContext(businessId);
  if (!ctx) return { ok: false, skipped: true };
  const docId = sanitizePathId(entry.id);
  const path = firestorePaths.ledgerDoc(ctx.businessId, docId);
  try {
    await setDoc(
      getBusinessSubdocRef(ctx.fsDb, ctx.businessId, 'ledger', docId),
      stripUndefinedDeep({
        ...entry,
        id: docId,
        businessId: ctx.businessId,
        branchId: sanitizePathId(branchId || 'main', 'main'),
        clientCreatedAt: Number(entry.date) || Date.now(),
        createdAt: serverTimestamp(),
      }),
      { merge: true }
    );
    return { ok: true, id: docId };
  } catch (err) {
    const info = handleFirestoreError(err, OperationType.WRITE, path);
    return { ok: false, error: info.error };
  }
}

export async function upsertCustomerDebtDirect(
  businessId: string,
  debt: CustomerDebt
): Promise<MutationResult> {
  const ctx = getReadyFirestoreContext(businessId);
  if (!ctx) return { ok: false, skipped: true };
  const docId = sanitizePathId(debt.id);
  const path = firestorePaths.customerDebtDoc(ctx.businessId, docId);
  try {
    await setDoc(
      getBusinessSubdocRef(ctx.fsDb, ctx.businessId, 'customerDebts', docId),
      stripUndefinedDeep({
        ...debt,
        id: docId,
        businessId: ctx.businessId,
        clientCreatedAt: Date.parse(debt.dateIssued || '') || Date.now(),
        updatedAt: serverTimestamp(),
      }),
      { merge: true }
    );
    return { ok: true, id: docId };
  } catch (err) {
    const info = handleFirestoreError(err, OperationType.WRITE, path);
    return { ok: false, error: info.error };
  }
}

export async function upsertCustomerDirect(
  businessId: string,
  customer: CustomerProfile
): Promise<MutationResult> {
  const ctx = getReadyFirestoreContext(businessId);
  if (!ctx) return { ok: false, skipped: true };
  const docId = sanitizePathId(customer.id);
  const path = firestorePaths.customerDoc(ctx.businessId, docId);
  try {
    await setDoc(
      getBusinessSubdocRef(ctx.fsDb, ctx.businessId, 'customers', docId),
      stripUndefinedDeep({
        ...customer,
        id: docId,
        businessId: ctx.businessId,
        clientCreatedAt: Number(customer.createdAt) || Date.now(),
        updatedAt: serverTimestamp(),
      }),
      { merge: true }
    );
    return { ok: true, id: docId };
  } catch (err) {
    const info = handleFirestoreError(err, OperationType.WRITE, path);
    return { ok: false, error: info.error };
  }
}

export async function upsertStaffDirect(
  businessId: string,
  staff: StaffMember
): Promise<MutationResult> {
  const ctx = getReadyFirestoreContext(businessId);
  if (!ctx) return { ok: false, skipped: true };
  const docId = sanitizePathId(staff.id);
  const path = firestorePaths.staffDoc(ctx.businessId, docId);
  try {
    await setDoc(
      getBusinessSubdocRef(ctx.fsDb, ctx.businessId, 'staff', docId),
      stripUndefinedDeep({
        ...staff,
        id: docId,
        businessId: ctx.businessId,
        branchId: sanitizePathId(staff.branchId || 'main', 'main'),
        pin: '',
        overridePin: undefined,
        clientCreatedAt: Date.now(),
        updatedAt: serverTimestamp(),
      }),
      { merge: true }
    );
    return { ok: true, id: docId };
  } catch (err) {
    const info = handleFirestoreError(err, OperationType.WRITE, path);
    return { ok: false, error: info.error };
  }
}

export async function deleteStaffDirect(
  businessId: string,
  staffId: string
): Promise<MutationResult> {
  const ctx = getReadyFirestoreContext(businessId);
  if (!ctx) return { ok: false, skipped: true };
  const docId = sanitizePathId(staffId);
  const path = firestorePaths.staffDoc(ctx.businessId, docId);
  try {
    await deleteDoc(getBusinessSubdocRef(ctx.fsDb, ctx.businessId, 'staff', docId));
    return { ok: true, id: docId };
  } catch (err) {
    const info = handleFirestoreError(err, OperationType.DELETE, path);
    return { ok: false, error: info.error };
  }
}

export async function upsertShiftDirect(
  businessId: string,
  shift: CashierShift
): Promise<MutationResult> {
  const ctx = getReadyFirestoreContext(businessId);
  if (!ctx) return { ok: false, skipped: true };
  const docId = sanitizePathId(shift.id);
  const path = firestorePaths.shiftDoc(ctx.businessId, docId);
  try {
    await setDoc(
      getBusinessSubdocRef(ctx.fsDb, ctx.businessId, 'shifts', docId),
      stripUndefinedDeep({
        ...shift,
        id: docId,
        businessId: ctx.businessId,
        branchId: sanitizePathId(shift.branchId || 'main', 'main'),
        clientCreatedAt: Number(shift.openedAt) || Date.now(),
        updatedAt: serverTimestamp(),
      }),
      { merge: true }
    );
    return { ok: true, id: docId };
  } catch (err) {
    const info = handleFirestoreError(err, OperationType.WRITE, path);
    return { ok: false, error: info.error };
  }
}

export async function upsertPayrollCompProfileDirect(
  businessId: string,
  profile: StaffCompensationProfile
): Promise<MutationResult> {
  const ctx = getReadyFirestoreContext(businessId);
  if (!ctx) return { ok: false, skipped: true };
  const docId = sanitizePathId(`comp_${profile.staffId}`);
  const path = firestorePaths.payrollDoc(ctx.businessId, docId);
  try {
    await setDoc(
      getBusinessSubdocRef(ctx.fsDb, ctx.businessId, 'payroll', docId),
      stripUndefinedDeep({
        ...profile,
        id: docId,
        recordType: 'comp_profile',
        businessId: ctx.businessId,
        clientCreatedAt: Number(profile.updatedAt) || Date.now(),
        updatedAt: serverTimestamp(),
      }),
      { merge: true }
    );
    return { ok: true, id: docId };
  } catch (err) {
    const info = handleFirestoreError(err, OperationType.WRITE, path);
    return { ok: false, error: info.error };
  }
}

export async function upsertPayrollAdvanceDirect(
  businessId: string,
  advance: StaffAdvanceOrDeduction
): Promise<MutationResult> {
  const ctx = getReadyFirestoreContext(businessId);
  if (!ctx) return { ok: false, skipped: true };
  const docId = sanitizePathId(advance.id);
  const path = firestorePaths.payrollDoc(ctx.businessId, docId);
  try {
    await setDoc(
      getBusinessSubdocRef(ctx.fsDb, ctx.businessId, 'payroll', docId),
      stripUndefinedDeep({
        ...advance,
        id: docId,
        recordType: 'advance',
        businessId: ctx.businessId,
        clientCreatedAt: Number(advance.createdAt) || Date.now(),
        updatedAt: serverTimestamp(),
      }),
      { merge: true }
    );
    return { ok: true, id: docId };
  } catch (err) {
    const info = handleFirestoreError(err, OperationType.WRITE, path);
    return { ok: false, error: info.error };
  }
}

export async function deletePayrollRecordDirect(
  businessId: string,
  payrollDocId: string
): Promise<MutationResult> {
  const ctx = getReadyFirestoreContext(businessId);
  if (!ctx) return { ok: false, skipped: true };
  const docId = sanitizePathId(payrollDocId);
  const path = firestorePaths.payrollDoc(ctx.businessId, docId);
  try {
    await deleteDoc(getBusinessSubdocRef(ctx.fsDb, ctx.businessId, 'payroll', docId));
    return { ok: true, id: docId };
  } catch (err) {
    const info = handleFirestoreError(err, OperationType.DELETE, path);
    return { ok: false, error: info.error };
  }
}

export async function upsertPayrollRunDirect(
  businessId: string,
  run: PayrollRun
): Promise<MutationResult> {
  const ctx = getReadyFirestoreContext(businessId);
  if (!ctx) return { ok: false, skipped: true };
  const docId = sanitizePathId(run.id);
  const path = firestorePaths.payrollDoc(ctx.businessId, docId);
  try {
    await setDoc(
      getBusinessSubdocRef(ctx.fsDb, ctx.businessId, 'payroll', docId),
      stripUndefinedDeep({
        ...run,
        id: docId,
        recordType: 'run',
        businessId: ctx.businessId,
        clientCreatedAt: Number(run.createdAt) || Date.now(),
        updatedAt: serverTimestamp(),
      }),
      { merge: true }
    );
    return { ok: true, id: docId };
  } catch (err) {
    const info = handleFirestoreError(err, OperationType.WRITE, path);
    return { ok: false, error: info.error };
  }
}

export async function upsertBankAccountDirect(
  businessId: string,
  account: BankAccount
): Promise<MutationResult> {
  const ctx = getReadyFirestoreContext(businessId);
  if (!ctx) return { ok: false, skipped: true };
  const docId = sanitizePathId(account.id);
  const path = firestorePaths.bankAccountDoc(ctx.businessId, docId);
  try {
    await setDoc(
      getBusinessSubdocRef(ctx.fsDb, ctx.businessId, 'bankAccounts', docId),
      stripUndefinedDeep({
        ...account,
        id: docId,
        businessId: ctx.businessId,
        clientCreatedAt: Date.now(),
        updatedAt: serverTimestamp(),
      }),
      { merge: true }
    );
    return { ok: true, id: docId };
  } catch (err) {
    const info = handleFirestoreError(err, OperationType.WRITE, path);
    return { ok: false, error: info.error };
  }
}

export async function deleteBankAccountDirect(
  businessId: string,
  accountId: string
): Promise<MutationResult> {
  const ctx = getReadyFirestoreContext(businessId);
  if (!ctx) return { ok: false, skipped: true };
  const docId = sanitizePathId(accountId);
  const path = firestorePaths.bankAccountDoc(ctx.businessId, docId);
  try {
    await deleteDoc(getBusinessSubdocRef(ctx.fsDb, ctx.businessId, 'bankAccounts', docId));
    return { ok: true, id: docId };
  } catch (err) {
    const info = handleFirestoreError(err, OperationType.DELETE, path);
    return { ok: false, error: info.error };
  }
}

export async function upsertPosTerminalDirect(
  businessId: string,
  terminal: POSTerminal
): Promise<MutationResult> {
  const ctx = getReadyFirestoreContext(businessId);
  if (!ctx) return { ok: false, skipped: true };
  const docId = sanitizePathId(terminal.id);
  const path = firestorePaths.posTerminalDoc(ctx.businessId, docId);
  try {
    await setDoc(
      getBusinessSubdocRef(ctx.fsDb, ctx.businessId, 'posTerminals', docId),
      stripUndefinedDeep({
        ...terminal,
        id: docId,
        businessId: ctx.businessId,
        clientCreatedAt: Date.now(),
        updatedAt: serverTimestamp(),
      }),
      { merge: true }
    );
    return { ok: true, id: docId };
  } catch (err) {
    const info = handleFirestoreError(err, OperationType.WRITE, path);
    return { ok: false, error: info.error };
  }
}

export async function deletePosTerminalDirect(
  businessId: string,
  terminalId: string
): Promise<MutationResult> {
  const ctx = getReadyFirestoreContext(businessId);
  if (!ctx) return { ok: false, skipped: true };
  const docId = sanitizePathId(terminalId);
  const path = firestorePaths.posTerminalDoc(ctx.businessId, docId);
  try {
    await deleteDoc(getBusinessSubdocRef(ctx.fsDb, ctx.businessId, 'posTerminals', docId));
    return { ok: true, id: docId };
  } catch (err) {
    const info = handleFirestoreError(err, OperationType.DELETE, path);
    return { ok: false, error: info.error };
  }
}

export async function upsertCampaignDirect(
  businessId: string,
  campaign: LoyaltyCampaign
): Promise<MutationResult> {
  const ctx = getReadyFirestoreContext(businessId);
  if (!ctx) return { ok: false, skipped: true };
  const docId = sanitizePathId(campaign.id);
  const path = firestorePaths.campaignDoc(ctx.businessId, docId);
  try {
    await setDoc(
      getBusinessSubdocRef(ctx.fsDb, ctx.businessId, 'campaigns', docId),
      stripUndefinedDeep({
        ...campaign,
        id: docId,
        businessId: ctx.businessId,
        clientCreatedAt: Date.now(),
        updatedAt: serverTimestamp(),
      }),
      { merge: true }
    );
    return { ok: true, id: docId };
  } catch (err) {
    const info = handleFirestoreError(err, OperationType.WRITE, path);
    return { ok: false, error: info.error };
  }
}

export async function upsertGiftCardDirect(
  businessId: string,
  card: GiftCard
): Promise<MutationResult> {
  const ctx = getReadyFirestoreContext(businessId);
  if (!ctx) return { ok: false, skipped: true };
  const docId = sanitizePathId(card.id);
  const path = firestorePaths.giftCardDoc(ctx.businessId, docId);
  try {
    await setDoc(
      getBusinessSubdocRef(ctx.fsDb, ctx.businessId, 'giftCards', docId),
      stripUndefinedDeep({
        ...card,
        id: docId,
        businessId: ctx.businessId,
        clientCreatedAt: Number(card.issuedAt) || Date.now(),
        updatedAt: serverTimestamp(),
      }),
      { merge: true }
    );
    return { ok: true, id: docId };
  } catch (err) {
    const info = handleFirestoreError(err, OperationType.WRITE, path);
    return { ok: false, error: info.error };
  }
}
