import { useEffect, useMemo, useState } from 'react';
import {
  limit,
  onSnapshot,
  query,
  where,
  type QueryConstraint,
} from 'firebase/firestore';
import {
  auth,
  getFirebaseDb,
  getFirebaseEnvDiagnostics,
  handleFirestoreError,
  onAuthStateChanged,
  OperationType,
} from '../lib/firebase';
import {
  type BusinessModuleSubcollection,
  firestorePaths,
  getBusinessSubcollectionRef,
  isActiveRealBusinessId,
  sanitizePathId,
} from '../services/firestorePaths';
import { ParkedOrder } from '../utils/currency';
import {
  computeFirestoreSyncPillState,
  type FirestoreSyncPillState,
  normalizeGrnFromFirestoreDoc,
  normalizeInvoiceFromFirestoreDoc,
  normalizeOrderFromFirestoreDoc,
  normalizeProductFromFirestoreDoc,
  resolveTimestampMs,
  sortByClientCreatedAtDesc,
} from '../utils/cloudSyncModelLogic';
import type {
  B2BInvoice,
  BankAccount,
  Branch,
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

function useFirebaseReadyUid(): { authReady: boolean; uid: string | null } {
  const [state, setState] = useState<{ authReady: boolean; uid: string | null }>(() => ({
    authReady: Boolean(auth.currentUser),
    uid: auth.currentUser?.uid ?? null,
  }));

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setState({ authReady: true, uid: user?.uid ?? null });
    });
    return unsub;
  }, []);

  return state;
}

interface SubcollectionListenerState<T> {
  rows: T[];
  hasPendingWrites: boolean;
  fromCache: boolean;
  isListening: boolean;
}

function useBusinessSubcollection<T>(params: {
  businessId: string;
  subcollection: BusinessModuleSubcollection;
  branchId?: string;
  branchFilterField?: string;
  maxResults?: number;
  includeMetadata?: boolean;
  mapDoc: (id: string, data: Record<string, unknown>, businessId: string) => T | null;
}): SubcollectionListenerState<T> {
  const { authReady, uid } = useFirebaseReadyUid();
  const [state, setState] = useState<SubcollectionListenerState<T>>({
    rows: [],
    hasPendingWrites: false,
    fromCache: false,
    isListening: false,
  });

  const cleanBizId = sanitizePathId(params.businessId || '', 'biz');
  const maxResults = params.maxResults ?? 250;

  useEffect(() => {
    const fsDb = getFirebaseDb();
    if (!authReady || !uid || !fsDb || !isActiveRealBusinessId(params.businessId)) {
      setState({
        rows: [],
        hasPendingWrites: false,
        fromCache: false,
        isListening: false,
      });
      return;
    }

    const colPath = firestorePaths[params.subcollection as keyof typeof firestorePaths]
      ? (firestorePaths[params.subcollection as keyof typeof firestorePaths] as (b: string) => string)(
          cleanBizId
        )
      : `businesses/${cleanBizId}/${params.subcollection}`;

    const constraints: QueryConstraint[] = [];
    if (params.branchFilterField && params.branchId && params.branchId !== 'all') {
      constraints.push(where(params.branchFilterField, '==', params.branchId));
    }
    constraints.push(limit(maxResults));

    const q = query(
      getBusinessSubcollectionRef(fsDb, cleanBizId, params.subcollection),
      ...constraints
    );

    const unsubscribe = onSnapshot(
      q,
      { includeMetadataChanges: Boolean(params.includeMetadata) },
      (snap) => {
        const mapped: T[] = [];
        for (const d of snap.docs) {
          const item = params.mapDoc(
            d.id,
            d.data({ serverTimestamps: 'estimate' }) as Record<string, unknown>,
            cleanBizId
          );
          if (item !== null) mapped.push(item);
        }
        setState({
          rows: mapped,
          hasPendingWrites: snap.metadata.hasPendingWrites,
          fromCache: snap.metadata.fromCache,
          isListening: true,
        });
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, colPath);
        setState((prev) => ({ ...prev, isListening: false }));
      }
    );

    return unsubscribe;
  }, [
    authReady,
    uid,
    params.businessId,
    cleanBizId,
    params.subcollection,
    params.branchFilterField,
    params.branchId,
    maxResults,
    params.includeMetadata,
  ]);

  return state;
}

export function useFirestoreSyncStatus(isOnline: boolean, activeBusinessId: string): FirestoreSyncPillState {
  const { authReady, uid } = useFirebaseReadyUid();
  const [meta, setMeta] = useState<{ hasPendingWrites: boolean; fromCache: boolean }>({
    hasPendingWrites: false,
    fromCache: false,
  });

  useEffect(() => {
    const fsDb = getFirebaseDb();
    if (!authReady || !uid || !fsDb || !isActiveRealBusinessId(activeBusinessId)) {
      setMeta({ hasPendingWrites: false, fromCache: false });
      return;
    }
    const cleanBizId = sanitizePathId(activeBusinessId, 'biz');
    const q = query(getBusinessSubcollectionRef(fsDb, cleanBizId, 'products'), limit(25));
    const unsub = onSnapshot(
      q,
      { includeMetadataChanges: true },
      (snap) => {
        setMeta({
          hasPendingWrites: snap.metadata.hasPendingWrites,
          fromCache: snap.metadata.fromCache,
        });
      },
      () => {
        // Handled by main module listeners
      }
    );
    return unsub;
  }, [authReady, uid, activeBusinessId]);

  const hasConfig = getFirebaseEnvDiagnostics().configured;
  return useMemo(
    () =>
      computeFirestoreSyncPillState({
        hasConfig,
        isOnline,
        hasPendingWrites: meta.hasPendingWrites,
        fromCache: meta.fromCache,
      }),
    [hasConfig, isOnline, meta.hasPendingWrites, meta.fromCache]
  );
}

export interface LiveModuleDataBundle {
  branches: Branch[];
  products: Product[];
  sales: Order[];
  heldCarts: ParkedOrder[];
  suppliers: Supplier[];
  restocks: PurchaseOrderGRN[];
  purchaseOrders: PurchaseOrder[];
  transfers: StockTransfer[];
  stockAdjustments: StockAdjustment[];
  invoices: B2BInvoice[];
  quotes: QuoteDocument[];
  creditDebitNotes: CreditDebitNote[];
  recurringSchedules: RecurringSchedule[];
  signedWaybills: SignedWaybillRecord[];
  expenses: OperatingExpense[];
  ledgerEntries: LedgerEntry[];
  customerDebts: CustomerDebt[];
  customers: CustomerProfile[];
  staff: StaffMember[];
  shifts: CashierShift[];
  hrCompProfiles: StaffCompensationProfile[];
  hrAdvances: StaffAdvanceOrDeduction[];
  payrollRuns: PayrollRun[];
  bankAccounts: BankAccount[];
  posTerminals: POSTerminal[];
  campaigns: LoyaltyCampaign[];
  giftCards: GiftCard[];
  hasPendingWrites: boolean;
  fromCache: boolean;
  isListening: boolean;
}

export function useLiveModuleData(
  businessId: string,
  branchId: string
): LiveModuleDataBundle {
  const branchesRes = useBusinessSubcollection<Branch>({
    businessId,
    subcollection: 'branches',
    maxResults: 100,
    mapDoc: (id, raw, bizId) => ({
      ...(raw as unknown as Branch),
      id: String(raw.id || id),
      businessId: String(raw.businessId || bizId),
      name: String(raw.name || 'Main Branch'),
      code: String(raw.code || 'HQ-01'),
      isActive: raw.isActive !== false,
    }),
  });

  const productsRes = useBusinessSubcollection<Product & { clientCreatedAt?: number }>({
    businessId,
    subcollection: 'products',
    maxResults: 500,
    includeMetadata: true,
    mapDoc: (id, raw, bizId) => normalizeProductFromFirestoreDoc(id, raw, bizId, branchId),
  });

  const salesRes = useBusinessSubcollection<Order & { clientCreatedAt?: number }>({
    businessId,
    subcollection: 'sales',
    branchId,
    branchFilterField: branchId && branchId !== 'all' ? 'branchId' : undefined,
    maxResults: 300,
    includeMetadata: true,
    mapDoc: (id, raw, bizId) => normalizeOrderFromFirestoreDoc(id, raw, bizId),
  });

  const heldCartsRes = useBusinessSubcollection<ParkedOrder & { clientCreatedAt?: number }>({
    businessId,
    subcollection: 'heldCarts',
    branchId,
    branchFilterField: branchId && branchId !== 'all' ? 'branchId' : undefined,
    maxResults: 100,
    mapDoc: (id, raw, bizId) => ({
      ...(raw as unknown as ParkedOrder),
      id: String(raw.id || id),
      businessId: String(raw.businessId || bizId),
      branchId: String(raw.branchId || 'main'),
      parkedAt: Number(raw.parkedAt ?? raw.clientCreatedAt ?? Date.now()) || Date.now(),
    }),
  });

  const suppliersRes = useBusinessSubcollection<Supplier>({
    businessId,
    subcollection: 'suppliers',
    maxResults: 200,
    mapDoc: (id, raw, bizId) => ({
      ...(raw as unknown as Supplier),
      id: String(raw.id || id),
      businessId: String(raw.businessId || bizId),
      name: String(raw.name || 'Supplier'),
      outstandingBalance: Number(raw.outstandingBalance ?? 0) || 0,
      overdueBalance: Number(raw.overdueBalance ?? 0) || 0,
      totalSupplied: Number(raw.totalSupplied ?? 0) || 0,
      leadTimeDays: Number(raw.leadTimeDays ?? 2) || 2,
    }),
  });

  const restocksRes = useBusinessSubcollection<PurchaseOrderGRN & { clientCreatedAt?: number }>({
    businessId,
    subcollection: 'restocks',
    maxResults: 200,
    mapDoc: (id, raw, bizId) => normalizeGrnFromFirestoreDoc(id, raw, bizId),
  });

  const purchaseOrdersRes = useBusinessSubcollection<PurchaseOrder & { clientCreatedAt?: number }>({
    businessId,
    subcollection: 'purchaseOrders',
    maxResults: 200,
    mapDoc: (id, raw, bizId) => ({
      ...(raw as unknown as PurchaseOrder),
      id: String(raw.id || id),
      businessId: String(raw.businessId || bizId),
      clientCreatedAt: resolveTimestampMs(raw.clientCreatedAt || raw.createdAt, Date.now()),
    }),
  });

  const transfersRes = useBusinessSubcollection<StockTransfer & { clientCreatedAt?: number }>({
    businessId,
    subcollection: 'transfers',
    maxResults: 200,
    mapDoc: (id, raw) => ({
      ...(raw as unknown as StockTransfer),
      id: String(raw.id || id),
      timestamp: Number(raw.timestamp ?? raw.clientCreatedAt ?? Date.now()) || Date.now(),
    }),
  });

  const adjustmentsRes = useBusinessSubcollection<StockAdjustment & { clientCreatedAt?: number }>({
    businessId,
    subcollection: 'stockAdjustments',
    maxResults: 250,
    mapDoc: (id, raw) => ({
      ...(raw as unknown as StockAdjustment),
      id: String(raw.id || id),
      timestamp: Number(raw.timestamp ?? raw.clientCreatedAt ?? Date.now()) || Date.now(),
    }),
  });

  const invoicesRes = useBusinessSubcollection<B2BInvoice & { clientCreatedAt?: number }>({
    businessId,
    subcollection: 'invoices',
    maxResults: 250,
    mapDoc: (id, raw, bizId) => normalizeInvoiceFromFirestoreDoc(id, raw, bizId),
  });

  const quotesRes = useBusinessSubcollection<QuoteDocument & { clientCreatedAt?: number }>({
    businessId,
    subcollection: 'quotes',
    maxResults: 200,
    mapDoc: (id, raw, bizId) => ({
      ...(raw as unknown as QuoteDocument),
      id: String(raw.id || id),
      businessId: String(raw.businessId || bizId),
      createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date(Number(raw.createdAt ?? raw.clientCreatedAt ?? Date.now()) || Date.now()).toISOString(),
    }),
  });

  const creditDebitNotesRes = useBusinessSubcollection<CreditDebitNote>({
    businessId,
    subcollection: 'creditDebitNotes',
    maxResults: 150,
    mapDoc: (id, raw, bizId) => ({
      ...(raw as unknown as CreditDebitNote),
      id: String(raw.id || id),
      businessId: String(raw.businessId || bizId),
    }),
  });

  const recurringRes = useBusinessSubcollection<RecurringSchedule>({
    businessId,
    subcollection: 'recurringSchedules',
    maxResults: 100,
    mapDoc: (id, raw, bizId) => ({
      ...(raw as unknown as RecurringSchedule),
      id: String(raw.id || id),
      businessId: String(raw.businessId || bizId),
    }),
  });

  const waybillsRes = useBusinessSubcollection<SignedWaybillRecord>({
    businessId,
    subcollection: 'signedWaybills',
    maxResults: 150,
    mapDoc: (id, raw, bizId) => ({
      ...(raw as unknown as SignedWaybillRecord),
      id: String(raw.id || id),
      businessId: String(raw.businessId || bizId),
    }),
  });

  const expensesRes = useBusinessSubcollection<OperatingExpense & { clientCreatedAt?: number }>({
    businessId,
    subcollection: 'expenses',
    maxResults: 250,
    mapDoc: (id, raw) => ({
      ...(raw as unknown as OperatingExpense),
      id: String(raw.id || id),
      date: Number(raw.date ?? raw.clientCreatedAt ?? Date.now()) || Date.now(),
    }),
  });

  const ledgerRes = useBusinessSubcollection<LedgerEntry & { clientCreatedAt?: number }>({
    businessId,
    subcollection: 'ledger',
    maxResults: 300,
    mapDoc: (id, raw) => ({
      ...(raw as unknown as LedgerEntry),
      id: String(raw.id || id),
      date: Number(raw.date ?? raw.clientCreatedAt ?? Date.now()) || Date.now(),
    }),
  });

  const debtsRes = useBusinessSubcollection<CustomerDebt>({
    businessId,
    subcollection: 'customerDebts',
    maxResults: 200,
    mapDoc: (id, raw) => ({
      ...(raw as unknown as CustomerDebt),
      id: String(raw.id || id),
    }),
  });

  const customersRes = useBusinessSubcollection<CustomerProfile>({
    businessId,
    subcollection: 'customers',
    maxResults: 300,
    mapDoc: (id, raw, bizId) => ({
      ...(raw as unknown as CustomerProfile),
      id: String(raw.id || id),
      businessId: String(raw.businessId || bizId),
      createdAt: Number(raw.createdAt ?? raw.clientCreatedAt ?? Date.now()) || Date.now(),
    }),
  });

  const staffRes = useBusinessSubcollection<StaffMember>({
    businessId,
    subcollection: 'staff',
    maxResults: 150,
    mapDoc: (id, raw, bizId) => ({
      ...(raw as unknown as StaffMember),
      id: String(raw.id || id),
      businessId: String(raw.businessId || bizId),
      pin: String(raw.pin || ''),
    }),
  });

  const shiftsRes = useBusinessSubcollection<CashierShift & { clientCreatedAt?: number }>({
    businessId,
    subcollection: 'shifts',
    maxResults: 150,
    mapDoc: (id, raw) => ({
      ...(raw as unknown as CashierShift),
      id: String(raw.id || id),
      openedAt: Number(raw.openedAt ?? raw.clientCreatedAt ?? Date.now()) || Date.now(),
    }),
  });

  const payrollRes = useBusinessSubcollection<Record<string, unknown>>({
    businessId,
    subcollection: 'payroll',
    maxResults: 200,
    mapDoc: (id, raw, bizId) => ({
      ...raw,
      id: String(raw.id || id),
      businessId: String(raw.businessId || bizId),
    }),
  });

  const bankAccountsRes = useBusinessSubcollection<BankAccount>({
    businessId,
    subcollection: 'bankAccounts',
    maxResults: 50,
    mapDoc: (id, raw, bizId) => ({
      ...(raw as unknown as BankAccount),
      id: String(raw.id || id),
      businessId: String(raw.businessId || bizId),
    }),
  });

  const posTerminalsRes = useBusinessSubcollection<POSTerminal>({
    businessId,
    subcollection: 'posTerminals',
    maxResults: 50,
    mapDoc: (id, raw, bizId) => ({
      ...(raw as unknown as POSTerminal),
      id: String(raw.id || id),
      businessId: String(raw.businessId || bizId),
    }),
  });

  const campaignsRes = useBusinessSubcollection<LoyaltyCampaign>({
    businessId,
    subcollection: 'campaigns',
    maxResults: 100,
    mapDoc: (id, raw, bizId) => ({
      ...(raw as unknown as LoyaltyCampaign),
      id: String(raw.id || id),
      businessId: String(raw.businessId || bizId),
    }),
  });

  const giftCardsRes = useBusinessSubcollection<GiftCard>({
    businessId,
    subcollection: 'giftCards',
    maxResults: 150,
    mapDoc: (id, raw, bizId) => ({
      ...(raw as unknown as GiftCard),
      id: String(raw.id || id),
      businessId: String(raw.businessId || bizId),
    }),
  });

  const { hrCompProfiles, hrAdvances, payrollRuns } = useMemo(() => {
    const profiles: StaffCompensationProfile[] = [];
    const advances: StaffAdvanceOrDeduction[] = [];
    const runs: PayrollRun[] = [];
    for (const row of payrollRes.rows) {
      const kind = String(row.recordType || '');
      if (kind === 'comp_profile') {
        profiles.push(row as unknown as StaffCompensationProfile);
      } else if (kind === 'advance') {
        advances.push(row as unknown as StaffAdvanceOrDeduction);
      } else if (kind === 'run') {
        runs.push(row as unknown as PayrollRun);
      }
    }
    return {
      hrCompProfiles: profiles,
      hrAdvances: sortByClientCreatedAtDesc(advances as Array<StaffAdvanceOrDeduction & { clientCreatedAt?: number }>),
      payrollRuns: sortByClientCreatedAtDesc(runs as Array<PayrollRun & { clientCreatedAt?: number }>),
    };
  }, [payrollRes.rows]);

  return useMemo(
    () => ({
      branches: branchesRes.rows,
      products: sortByClientCreatedAtDesc(productsRes.rows),
      sales: sortByClientCreatedAtDesc(salesRes.rows),
      heldCarts: sortByClientCreatedAtDesc(heldCartsRes.rows),
      suppliers: suppliersRes.rows,
      restocks: sortByClientCreatedAtDesc(restocksRes.rows),
      purchaseOrders: sortByClientCreatedAtDesc(purchaseOrdersRes.rows),
      transfers: sortByClientCreatedAtDesc(transfersRes.rows),
      stockAdjustments: sortByClientCreatedAtDesc(adjustmentsRes.rows),
      invoices: sortByClientCreatedAtDesc(invoicesRes.rows),
      quotes: sortByClientCreatedAtDesc(quotesRes.rows),
      creditDebitNotes: creditDebitNotesRes.rows,
      recurringSchedules: recurringRes.rows,
      signedWaybills: waybillsRes.rows,
      expenses: sortByClientCreatedAtDesc(expensesRes.rows),
      ledgerEntries: sortByClientCreatedAtDesc(ledgerRes.rows),
      customerDebts: debtsRes.rows,
      customers: customersRes.rows,
      staff: staffRes.rows,
      shifts: sortByClientCreatedAtDesc(shiftsRes.rows),
      hrCompProfiles,
      hrAdvances,
      payrollRuns,
      bankAccounts: bankAccountsRes.rows,
      posTerminals: posTerminalsRes.rows,
      campaigns: campaignsRes.rows,
      giftCards: giftCardsRes.rows,
      hasPendingWrites: productsRes.hasPendingWrites || salesRes.hasPendingWrites,
      fromCache: productsRes.fromCache || salesRes.fromCache,
      isListening: productsRes.isListening || salesRes.isListening || branchesRes.isListening,
    }),
    [
      branchesRes.rows,
      branchesRes.isListening,
      productsRes.rows,
      productsRes.hasPendingWrites,
      productsRes.fromCache,
      productsRes.isListening,
      salesRes.rows,
      salesRes.hasPendingWrites,
      salesRes.fromCache,
      salesRes.isListening,
      heldCartsRes.rows,
      suppliersRes.rows,
      restocksRes.rows,
      purchaseOrdersRes.rows,
      transfersRes.rows,
      adjustmentsRes.rows,
      invoicesRes.rows,
      quotesRes.rows,
      creditDebitNotesRes.rows,
      recurringRes.rows,
      waybillsRes.rows,
      expensesRes.rows,
      ledgerRes.rows,
      debtsRes.rows,
      customersRes.rows,
      staffRes.rows,
      shiftsRes.rows,
      hrCompProfiles,
      hrAdvances,
      payrollRuns,
      bankAccountsRes.rows,
      posTerminalsRes.rows,
      campaignsRes.rows,
      giftCardsRes.rows,
    ]
  );
}
