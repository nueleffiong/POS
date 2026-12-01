import React, { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import { usePaySync } from '../context/PaySyncContext';
import {
  BankStatementLine,
  MissingBankCreditFlag,
  ReconciliationRun,
} from '../types/paysync';
import {
  buildReconciliationCsv,
  exportReconciliationPdf,
  generateSampleMoniepointGtbankStatement,
  parseBankStatementSheetRows,
  RawStatementRow,
  runFourTierReconciliationEngine,
  StatementColumnMapping,
  toIsoDate,
  verifyStatementBalanceIntegrity,
} from '../utils/reconciliationEngine';
import { getAgent4Permissions } from '../utils/rbacLogic';
import { filterAndSummarizePosSalesForReconciliation } from '../utils/bankTerminalReconciliationLogic';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CreditCard,
  UserCheck,
  Check,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  History,
  Lock,
  Plus,
  RefreshCw,
  Scale,
  Search,
  ShieldAlert,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';

type ReconciliationTab =
  | 'missing_credits'
  | 'unrecorded_credits'
  | 'psp_fees'
  | 'unlogged_debits'
  | 'all_matched';

const EXPENSE_CATEGORIES = [
  'Fuel & Generator Power',
  'Utilities / Electricity',
  'Cashier & Staff Wages',
  'Store Rent & Facility Levies',
  'Shop Maintenance & Repairs',
  'Packaging & Supplies',
  'Logistics',
  'Others',
] as const;

interface DebitDraftState {
  vendorName: string;
  category: string;
  customCategory: string;
  hasVatInvoice: boolean;
}

export const BankReconciliationAgentScreen: React.FC = () => {
  const {
    currentUser,
    currentTenant,
    orders,
    expenses,
    customerDebts,
    formatAmount,
    countryProfile,
    reconciliationRuns,
    activeReconciliationRunId,
    setActiveReconciliationRunId,
    saveReconciliationRun,
    updateReconciliationRun,
    signOffReconciliationRun,
    applyReconciledCreditToDebtor,
    logMissedPosSaleFromReconciliation,
    postReconciledFeeToExpenses,
    postReconciledDebitToExpenses,
    bulkApproveBankChargesInReconciliation,
    excludeReconciledLine,
    resolveOrEscalateMissingCredit,
    bankAccounts,
    posTerminals,
    staffMembers,
  } = usePaySync();

  const [selectedBankAccountFilter, setSelectedBankAccountFilter] = useState<string>('all');
  const [selectedPosTerminalFilter, setSelectedPosTerminalFilter] = useState<string>('all');
  const [selectedCashierFilter, setSelectedCashierFilter] = useState<string>('all');

  const cashierOptions = useMemo(() => {
    const names = new Set<string>();
    staffMembers.forEach((s) => names.add(s.name));
    orders.forEach((o) => {
      if (o.cashierName) names.add(o.cashierName);
    });
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [staffMembers, orders]);

  const posReconciliationSummary = useMemo(
    () =>
      filterAndSummarizePosSalesForReconciliation({
        orders,
        bankAccounts,
        posTerminals,
        bankAccountId: selectedBankAccountFilter,
        posTerminalId: selectedPosTerminalFilter,
        cashierName: selectedCashierFilter,
      }),
    [orders, bankAccounts, posTerminals, selectedBankAccountFilter, selectedPosTerminalFilter, selectedCashierFilter]
  );

  const perms = useMemo(() => getAgent4Permissions(currentUser?.role), [currentUser?.role]);

  const activeRun: ReconciliationRun | null = useMemo(() => {
    if (activeReconciliationRunId) {
      const found = reconciliationRuns.find((r) => r.id === activeReconciliationRunId);
      if (found) return found;
    }
    return reconciliationRuns[0] || null;
  }, [reconciliationRuns, activeReconciliationRunId]);

  const missingReceiptIds = useMemo(
    () => new Set((activeRun?.missingPosReceipts || []).map((m) => m.orderId)),
    [activeRun]
  );

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [activeTab, setActiveTab] = useState<ReconciliationTab>('missing_credits');
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessingUpload, setIsProcessingUpload] = useState(false);
  const [uploadStatusText, setUploadStatusText] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [showUploadDropzone, setShowUploadDropzone] = useState<boolean>(false);

  // Column Mapper Modal state (fallback for unrecognized CSV/XLSX headers)
  const [columnMapperState, setColumnMapperState] = useState<{
    fileName: string;
    sourceFormat: 'csv' | 'xlsx';
    rawRows: Record<string, unknown>[];
    headers: string[];
    previewRows: Record<string, unknown>[];
    mapping: Partial<StatementColumnMapping>;
  } | null>(null);

  // Inline Balance Drift Repair Modal/Panel state
  const [repairRows, setRepairRows] = useState<RawStatementRow[] | null>(null);
  const [repairOpening, setRepairOpening] = useState<string>('0');
  const [repairClosing, setRepairClosing] = useState<string>('0');

  // Slide-over Inspector for Missing Bank Credits
  const [inspectedMissingFlagId, setInspectedMissingFlagId] = useState<string | null>(null);
  const [missingActionNote, setMissingActionNote] = useState<string>('');
  const [missingActionError, setMissingActionError] = useState<string | null>(null);

  // Per-row inline editable state for Tab 4 Unlogged Debits
  const [debitDrafts, setDebitDrafts] = useState<Record<string, DebitDraftState>>({});

  // Search filter for Tab 5 All Matched Lines
  const [auditSearch, setAuditSearch] = useState('');

  // Export busy indicator
  const [exportingPdf, setExportingPdf] = useState(false);

  const isLocked = activeRun?.status === 'signed_off';

  const inspectedMissingFlag: MissingBankCreditFlag | null = useMemo(() => {
    if (!activeRun || !inspectedMissingFlagId) return null;
    return activeRun.missingPosReceipts.find((m) => m.id === inspectedMissingFlagId) || null;
  }, [activeRun, inspectedMissingFlagId]);

  const getDebitDraft = (line: BankStatementLine): DebitDraftState => {
    if (debitDrafts[line.id]) return debitDrafts[line.id];
    return {
      vendorName: line.suggestedAction?.vendorName || 'Bank Vendor',
      category: line.suggestedAction?.category || 'Others',
      customCategory: line.suggestedAction?.customCategory || 'General Operating Expense',
      hasVatInvoice: Boolean(line.suggestedAction?.hasVatInvoice),
    };
  };

  const updateDebitDraft = (line: BankStatementLine, patch: Partial<DebitDraftState>) => {
    const current = getDebitDraft(line);
    setDebitDrafts((prev) => ({
      ...prev,
      [line.id]: { ...current, ...patch },
    }));
  };

  // Optional non-blocking AI enrichment for ambiguous unlogged debit narrations
  const runEngineAndSave = async (params: {
    bankName: string;
    accountMasked: string;
    fileName: string;
    sourceFormat: ReconciliationRun['sourceFormat'];
    openingBalance: number;
    closingBalance: number;
    rows: RawStatementRow[];
    tryAiClassification?: boolean;
  }) => {
    let aiClassifications: Record<
      string,
      { vendorName: string; category: string; customCategory: string; hasVatInvoice: boolean }
    > = {};

    // First run deterministic pass to see which outgoing debits are unmatched
    const initialRun = runFourTierReconciliationEngine({
      bankName: params.bankName,
      accountMasked: params.accountMasked,
      fileName: params.fileName,
      sourceFormat: params.sourceFormat,
      openingBalance: params.openingBalance,
      closingBalance: params.closingBalance,
      rows: params.rows,
      orders,
      expenses,
      debtors: customerDebts,
    });

    if (params.tryAiClassification) {
      const ambiguousDebits = initialRun.lines.filter(
        (l) =>
          l.matchStatus === 'unlogged_debit' &&
          l.suggestedAction?.customCategory !== 'Bank Charges & Stamp Duty'
      );
      if (ambiguousDebits.length > 0) {
        try {
          const resp = await fetch('/api/reconciliation/classify-narrations', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              narrations: ambiguousDebits.map((l) => ({
                id: l.id,
                narration: l.narration,
                debit: l.debit,
              })),
            }),
          });
          if (resp.ok) {
            const data = await resp.json();
            if (Array.isArray(data.classifications)) {
              for (const c of data.classifications) {
                if (c?.id) {
                  aiClassifications[c.id] = {
                    vendorName: String(c.vendorName || 'Bank Vendor'),
                    category: String(c.category || 'Others'),
                    customCategory: String(c.customCategory || ''),
                    hasVatInvoice: Boolean(c.hasVatInvoice),
                  };
                }
              }
            }
          }
        } catch {
          // Graceful deterministic fallback — never block reconciliation
        }
      }
    }

    const finalRun =
      Object.keys(aiClassifications).length > 0
        ? runFourTierReconciliationEngine({
            runId: initialRun.id,
            bankName: params.bankName,
            accountMasked: params.accountMasked,
            fileName: params.fileName,
            sourceFormat: params.sourceFormat,
            openingBalance: params.openingBalance,
            closingBalance: params.closingBalance,
            rows: params.rows,
            orders,
            expenses,
            debtors: customerDebts,
            aiClassifications,
          })
        : initialRun;

    saveReconciliationRun(finalRun);
    setShowUploadDropzone(false);
    setRepairRows(null);
    setDebitDrafts({});

    // Focus the most actionable tab automatically
    if (finalRun.summary.openMissingCreditsCount > 0) {
      setActiveTab('missing_credits');
    } else if (finalRun.summary.unrecordedCreditsCount > 0) {
      setActiveTab('unrecorded_credits');
    } else if (finalRun.summary.feeVarianceCount > 0) {
      setActiveTab('psp_fees');
    } else if (finalRun.summary.unloggedDebitsCount > 0) {
      setActiveTab('unlogged_debits');
    } else {
      setActiveTab('all_matched');
    }
  };

  // 1-Click Sample Moniepoint / GTBank Statement Loader
  const handleLoadSampleStatement = async () => {
    setErrorBanner(null);
    setIsProcessingUpload(true);
    setUploadStatusText('Building 15-row Moniepoint / GTBank statement aligned to live store ledger...');
    try {
      const sample = generateSampleMoniepointGtbankStatement({
        orders,
        expenses,
        debtors: customerDebts,
      });
      await runEngineAndSave({
        bankName: sample.bankName,
        accountMasked: sample.accountMasked,
        fileName: sample.fileName,
        sourceFormat: 'sample',
        openingBalance: sample.openingBalance,
        closingBalance: sample.closingBalance,
        rows: sample.rows,
        tryAiClassification: false,
      });
    } catch (err: any) {
      setErrorBanner(err?.message || 'Unable to generate sample bank statement.');
    } finally {
      setIsProcessingUpload(false);
      setUploadStatusText(null);
    }
  };

  // Handle Multi-Format File Upload (.csv, .xlsx, .xls, .pdf, .png, .jpg)
  const handleFileSelected = async (file: File) => {
    setErrorBanner(null);
    const lowerName = file.name.toLowerCase();
    const isSpreadsheet =
      lowerName.endsWith('.csv') || lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls');
    const isPdfOrImage =
      lowerName.endsWith('.pdf') ||
      lowerName.endsWith('.png') ||
      lowerName.endsWith('.jpg') ||
      lowerName.endsWith('.jpeg') ||
      lowerName.endsWith('.webp');

    if (!isSpreadsheet && !isPdfOrImage) {
      setErrorBanner('Unsupported file format. Please upload a .csv, .xlsx, .xls, .pdf, .png, or .jpg bank statement.');
      return;
    }

    setIsProcessingUpload(true);
    try {
      if (isSpreadsheet) {
        setUploadStatusText(`Parsing ${file.name} with deterministic spreadsheet reader...`);
        const buffer = await file.arrayBuffer();
        const workbook = XLSX.read(buffer, { type: 'array' });
        const firstSheetName = workbook.SheetNames[0];
        if (!firstSheetName) {
          throw new Error('The uploaded spreadsheet contains no sheets.');
        }
        const sheet = workbook.Sheets[firstSheetName];
        const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
          defval: '',
        });

        if (rawRows.length === 0) {
          throw new Error('No transaction rows were found in this file.');
        }

        const parsed = parseBankStatementSheetRows(rawRows);
        if (parsed.needsColumnMapping) {
          setColumnMapperState({
            fileName: file.name,
            sourceFormat: lowerName.endsWith('.csv') ? 'csv' : 'xlsx',
            rawRows,
            headers: parsed.headers,
            previewRows: parsed.previewRows,
            mapping: parsed.suggestedMapping,
          });
          return;
        }

        const bankName = lowerName.includes('gtb')
          ? 'GTBank Business Account'
          : lowerName.includes('opay')
          ? 'OPay Merchant Wallet'
          : lowerName.includes('zenith')
          ? 'Zenith Bank Corporate'
          : lowerName.includes('paystack')
          ? 'Paystack Settlement Ledger'
          : 'Moniepoint Business MFB';

        await runEngineAndSave({
          bankName,
          accountMasked: '•••• 4821',
          fileName: file.name,
          sourceFormat: lowerName.endsWith('.csv') ? 'csv' : 'xlsx',
          openingBalance: parsed.openingBalance,
          closingBalance: parsed.closingBalance,
          rows: parsed.rows,
          tryAiClassification: true,
        });
      } else {
        setUploadStatusText(
          `Extracting rows from ${file.name} via server-side Gemini 2.5 Flash OCR (deterministic balance check follows)...`
        );
        const base64Data = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('Failed to read uploaded statement file.'));
          reader.readAsDataURL(file);
        });

        const mimeType =
          file.type ||
          (lowerName.endsWith('.pdf')
            ? 'application/pdf'
            : lowerName.endsWith('.png')
            ? 'image/png'
            : 'image/jpeg');

        const response = await fetch('/api/reconciliation/extract-statement', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fileName: file.name,
            mimeType,
            base64Data,
          }),
        });

        const payload = await response.json();
        if (!response.ok || !payload?.ok || !payload?.extracted) {
          throw new Error(
            payload?.error ||
              'Could not extract statement rows from PDF/image. Try uploading CSV/Excel or loading the sample statement.'
          );
        }

        const ext = payload.extracted;
        const rows: RawStatementRow[] = Array.isArray(ext.rows)
          ? ext.rows.map((r: any, idx: number) => ({
              id: `ai-row-${idx + 1}`,
              date: toIsoDate(r.date),
              valueDate: toIsoDate(r.valueDate || r.date),
              narration: String(r.narration || 'Bank Entry'),
              reference: String(r.reference || `OCR-${idx + 1}`),
              debit: Number(r.debit) || 0,
              credit: Number(r.credit) || 0,
              runningBalance:
                r.runningBalance === null || r.runningBalance === undefined
                  ? null
                  : Number(r.runningBalance),
            }))
          : [];

        if (rows.length === 0) {
          throw new Error('No transaction rows were extracted from the uploaded document.');
        }

        await runEngineAndSave({
          bankName: String(ext.bankName || 'Extracted Bank Statement'),
          accountMasked: String(ext.accountMasked || '•••• 0000'),
          fileName: file.name,
          sourceFormat: lowerName.endsWith('.pdf') ? 'pdf' : 'image',
          openingBalance: Number(ext.openingBalance) || 0,
          closingBalance: Number(ext.closingBalance) || 0,
          rows,
          tryAiClassification: true,
        });
      }
    } catch (err: any) {
      setErrorBanner(err?.message || 'Statement ingestion failed.');
    } finally {
      setIsProcessingUpload(false);
      setUploadStatusText(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // Confirm Column Mapper Modal
  const handleConfirmColumnMapping = async () => {
    if (!columnMapperState) return;
    const { mapping, rawRows, fileName, sourceFormat } = columnMapperState;
    if (!mapping.date || !mapping.narration || !mapping.debit || !mapping.credit) {
      setErrorBanner('Please map Date, Narration, Debit, and Credit columns before continuing.');
      return;
    }

    const parsed = parseBankStatementSheetRows(rawRows, mapping as StatementColumnMapping);
    setColumnMapperState(null);
    setErrorBanner(null);

    await runEngineAndSave({
      bankName: 'Mapped Bank Statement',
      accountMasked: '•••• 4821',
      fileName,
      sourceFormat,
      openingBalance: parsed.openingBalance,
      closingBalance: parsed.closingBalance,
      rows: parsed.rows,
      tryAiClassification: true,
    });
  };

  // Open Inline Repair Editor when balance mismatch exists
  const handleOpenBalanceRepair = () => {
    if (!activeRun) return;
    setRepairOpening(String(activeRun.openingBalance));
    setRepairClosing(String(activeRun.closingBalance));
    setRepairRows(
      activeRun.lines.map((l) => ({
        id: l.id,
        date: l.date,
        valueDate: l.valueDate,
        narration: l.narration,
        reference: l.reference,
        debit: l.debit,
        credit: l.credit,
        runningBalance: l.runningBalance,
      }))
    );
  };

  const handleSaveBalanceRepair = () => {
    if (!activeRun || !repairRows) return;
    const updatedRun = runFourTierReconciliationEngine({
      runId: activeRun.id,
      bankName: activeRun.bankName,
      accountMasked: activeRun.accountMasked,
      fileName: activeRun.fileName,
      sourceFormat: activeRun.sourceFormat,
      openingBalance: Number(repairOpening) || 0,
      closingBalance: Number(repairClosing) || 0,
      rows: repairRows,
      orders,
      expenses,
      debtors: customerDebts,
    });
    updateReconciliationRun(updatedRun);
    if (updatedRun.balanceIntegrityPassed) {
      setRepairRows(null);
    }
  };

  // CSV & PDF Exports
  const handleExportCsv = () => {
    if (!activeRun) return;
    const csv = buildReconciliationCsv(activeRun, currentTenant.businessName);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `MbiteOS_Reconciliation_${activeRun.periodStart}_${activeRun.periodEnd}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportPdf = async () => {
    if (!activeRun) return;
    setExportingPdf(true);
    try {
      await exportReconciliationPdf(
        activeRun,
        currentTenant.businessName,
        `${countryProfile.currency} `
      );
    } catch (err: any) {
      setErrorBanner(err?.message || 'PDF generation failed.');
    } finally {
      setExportingPdf(false);
    }
  };

  // Filtered tab datasets
  const missingCredits = activeRun?.missingPosReceipts || [];
  const unrecordedCreditLines = useMemo(
    () =>
      (activeRun?.lines || []).filter(
        (l) =>
          l.matchStatus === 'unrecorded_credit' ||
          (l.credit > 0 && l.resolved && l.resolvedActionNote && (l.matchedDebtorId || l.resolvedActionNote.includes('missed POS sale') || l.matchStatus === 'excluded'))
      ),
    [activeRun]
  );
  const pspFeeLines = useMemo(
    () => (activeRun?.lines || []).filter((l) => l.matchStatus === 'fee_variance'),
    [activeRun]
  );
  const unloggedDebitLines = useMemo(
    () =>
      (activeRun?.lines || []).filter(
        (l) =>
          l.matchStatus === 'unlogged_debit' ||
          (l.debit > 0 && l.resolved && l.resolvedActionNote && l.resolvedActionNote.includes('Expenses')) ||
          (l.debit > 0 && l.resolved && l.resolvedActionNote && l.resolvedActionNote.includes('Bank Charges'))
      ),
    [activeRun]
  );
  const pendingBankChargesCount = useMemo(
    () =>
      (activeRun?.lines || []).filter(
        (l) =>
          l.matchStatus === 'unlogged_debit' &&
          !l.resolved &&
          l.debit > 0 &&
          l.suggestedAction?.customCategory === 'Bank Charges & Stamp Duty'
      ).length,
    [activeRun]
  );

  const filteredAuditLines = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    const lines = activeRun?.lines || [];
    if (!q) return lines;
    return lines.filter(
      (l) =>
        l.narration.toLowerCase().includes(q) ||
        l.reference.toLowerCase().includes(q) ||
        l.date.includes(q) ||
        l.matchStatus.toLowerCase().includes(q) ||
        (l.matchTier || '').toLowerCase().includes(q)
    );
  }, [activeRun, auditSearch]);

  // Repair preview check
  const repairLiveCheck = useMemo(() => {
    if (!repairRows) return null;
    return verifyStatementBalanceIntegrity({
      openingBalance: Number(repairOpening) || 0,
      closingBalance: Number(repairClosing) || 0,
      rows: repairRows,
    });
  }, [repairRows, repairOpening, repairClosing]);

  // Guard if unauthorized role somehow hits component directly
  if (!perms.canView) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16">
        <div className="bg-white rounded-2xl border border-[#E4E4E7] p-8 text-center space-y-3">
          <div className="w-11 h-11 rounded-xl bg-[#E11D48]/[0.08] border border-[#E11D48]/25 text-[#E11D48] flex items-center justify-center mx-auto">
            <Lock className="w-5 h-5" />
          </div>
          <h1 className="text-lg font-bold text-[#09090B]">Access Restricted</h1>
          <p className="text-xs text-zinc-600">
            Agent 4: Bank &amp; Sales Reconciliation is available only to Store Owners and authorized Managers.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid="agent4-reconciliation-screen"
      className="max-w-7xl mx-auto px-4 sm:px-6 py-6 pb-28 space-y-5"
    >
      {/* Hidden File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".csv,.xlsx,.xls,.pdf,.png,.jpg,.jpeg,.webp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleFileSelected(f);
        }}
      />

      {/* 1. HEADER & ACTION STRIP */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-bold tracking-tight text-[#09090B]">
              Bank &amp; POS Reconciliation
            </h1>
          </div>
          <p className="text-xs text-zinc-500">
            Reconcile bank and card terminal statements against POS sales by bank account, physical POS machine, and cashier.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="agent4-load-sample-btn"
            disabled={isProcessingUpload}
            onClick={handleLoadSampleStatement}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-[#F7F7F5] hover:bg-zinc-200/70 text-[#09090B] border border-[#E4E4E7] text-xs font-semibold transition cursor-pointer disabled:opacity-50"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#2563EB]" />
            <span>Load Sample Moniepoint / GTBank Statement</span>
          </button>

          <button
            type="button"
            data-testid="agent4-upload-btn"
            disabled={isProcessingUpload}
            onClick={() => {
              if (activeRun) {
                setShowUploadDropzone((v) => !v);
              } else {
                fileInputRef.current?.click();
              }
            }}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold transition cursor-pointer tactile-btn-shadow disabled:opacity-50"
          >
            <Upload className="w-3.5 h-3.5 text-[#10B981]" />
            <span>Upload Statement (CSV / XLSX / PDF) ↑</span>
          </button>

          {activeRun && (
            <>
              <button
                type="button"
                data-testid="agent4-export-csv-btn"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-white hover:bg-[#F7F7F5] text-[#09090B] border border-[#E4E4E7] text-xs font-semibold transition cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-zinc-500" />
                <span>CSV</span>
              </button>
              <button
                type="button"
                data-testid="agent4-export-pdf-btn"
                disabled={exportingPdf}
                onClick={handleExportPdf}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-white hover:bg-[#F7F7F5] text-[#09090B] border border-[#E4E4E7] text-xs font-semibold transition cursor-pointer disabled:opacity-50"
              >
                <FileText className="w-3.5 h-3.5 text-zinc-500" />
                <span>{exportingPdf ? 'Exporting...' : 'PDF Report ↓'}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Processing / Error Feedback */}
      {isProcessingUpload && uploadStatusText && (
        <div className="p-3.5 bg-white border border-[#2563EB]/30 rounded-xl flex items-center gap-3 text-xs text-[#09090B]">
          <RefreshCw className="w-4 h-4 text-[#2563EB] animate-spin shrink-0" />
          <span className="font-medium">{uploadStatusText}</span>
        </div>
      )}

      {errorBanner && (
        <div className="p-3.5 bg-[#E11D48]/[0.06] border border-[#E11D48]/30 rounded-xl flex items-center justify-between gap-3 text-xs text-[#E11D48]">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorBanner(null)}
            className="p-1 rounded-lg hover:bg-[#E11D48]/10 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Per-Account, Per-Terminal & Per-Cashier Filter Bar + POS Breakdown */}
      <section
        data-testid="bank-recon-account-terminal-section"
        className="bg-white rounded-2xl border border-[#E4E4E7] overflow-hidden"
      >
        <div className="px-5 py-3.5 border-b border-[#E4E4E7] flex flex-wrap items-center justify-between gap-3 bg-[#F7F7F5]/60">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1.5 bg-white border border-[#E4E4E7] rounded-xl px-2.5 py-1.5">
              <Building2 className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
              <select
                aria-label="Filter by Bank Account"
                data-testid="recon-filter-bank-account"
                value={selectedBankAccountFilter}
                onChange={(e) => setSelectedBankAccountFilter(e.target.value)}
                className="bg-transparent text-xs font-semibold text-[#09090B] focus:outline-none cursor-pointer"
              >
                <option value="all">All Bank Accounts</option>
                {bankAccounts.map((acct) => (
                  <option key={acct.id} value={acct.id}>
                    {acct.label} ({acct.bankName} ···{acct.accountNumber.slice(-4)})
                  </option>
                ))}
              </select>
            </div>

            <div className="inline-flex items-center gap-1.5 bg-white border border-[#E4E4E7] rounded-xl px-2.5 py-1.5">
              <CreditCard className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
              <select
                aria-label="Filter by POS Terminal"
                data-testid="recon-filter-pos-terminal"
                value={selectedPosTerminalFilter}
                onChange={(e) => setSelectedPosTerminalFilter(e.target.value)}
                className="bg-transparent text-xs font-semibold text-[#09090B] focus:outline-none cursor-pointer"
              >
                <option value="all">All POS Terminals</option>
                {posTerminals.map((term) => (
                  <option key={term.id} value={term.id}>
                    {term.label} (ID: {term.terminalId})
                  </option>
                ))}
              </select>
            </div>

            <div className="inline-flex items-center gap-1.5 bg-white border border-[#E4E4E7] rounded-xl px-2.5 py-1.5">
              <UserCheck className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
              <select
                aria-label="Filter by Cashier"
                data-testid="recon-filter-cashier"
                value={selectedCashierFilter}
                onChange={(e) => setSelectedCashierFilter(e.target.value)}
                className="bg-transparent text-xs font-semibold text-[#09090B] focus:outline-none cursor-pointer"
              >
                <option value="all">All Cashiers</option>
                {cashierOptions.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>

            {(selectedBankAccountFilter !== 'all' ||
              selectedPosTerminalFilter !== 'all' ||
              selectedCashierFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setSelectedBankAccountFilter('all');
                  setSelectedPosTerminalFilter('all');
                  setSelectedCashierFilter('all');
                }}
                className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#2563EB] hover:bg-[#2563EB]/10 cursor-pointer"
              >
                Reset Filters
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs font-mono tabular-nums" dir="ltr">
            <div>
              <span className="text-zinc-500 font-sans">Expected Transfer: </span>
              <strong className="text-[#09090B]">{formatAmount(posReconciliationSummary.totalTransferExpected)}</strong>
            </div>
            <span className="text-zinc-300">|</span>
            <div>
              <span className="text-zinc-500 font-sans">Expected Card / POS: </span>
              <strong className="text-[#2563EB]">{formatAmount(posReconciliationSummary.totalCardPosExpected)}</strong>
            </div>
            <span className="text-zinc-300">|</span>
            <div>
              <span className="text-zinc-500 font-sans">Filtered Total: </span>
              <strong className="text-[#10B981]">{formatAmount(posReconciliationSummary.totalExpectedPos)}</strong>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          {posReconciliationSummary.rows.length === 0 ? (
            <div className="px-5 py-6 text-center text-xs text-zinc-500">
              No bank transfer or card POS sales match the selected account, terminal, and cashier filters.
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E4E4E7] bg-white text-[11px] font-semibold text-zinc-500 uppercase tracking-wider">
                  <th className="py-2.5 px-4">Receipt &amp; Time</th>
                  <th className="py-2.5 px-4">Method</th>
                  <th className="py-2.5 px-4">Bank Account / POS Terminal ID</th>
                  <th className="py-2.5 px-4">Cashier</th>
                  <th className="py-2.5 px-4 text-right">POS Expected</th>
                  <th className="py-2.5 px-4 text-right">Bank Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E4E7]">
                {posReconciliationSummary.rows.slice(0, 8).map((row) => {
                  const isMissing = missingReceiptIds.has(row.orderId) || row.status === 'pending_credit';
                  const bankDisplay = row.bankAccountNumber
                    ? `${row.bankAccountLabel} ···${row.bankAccountNumber.slice(-4)}`
                    : row.bankAccountLabel;
                  const terminalDisplay = row.posTerminalCode
                    ? `${row.posTerminalLabel} (${row.posTerminalCode})`
                    : row.posTerminalLabel;

                  return (
                    <tr key={row.orderId} className="hover:bg-[#F7F7F5]/60">
                      <td className="py-2.5 px-4">
                        <div className="font-mono font-semibold text-[#09090B]" dir="ltr">
                          {row.receiptNumber}
                        </div>
                        <div className="text-[11px] text-zinc-500">
                          {new Date(row.createdAt).toLocaleString([], {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </div>
                      </td>
                      <td className="py-2.5 px-4">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#F7F7F5] border border-[#E4E4E7] font-medium text-[11px] text-[#09090B]">
                          {row.paymentChannel}
                        </span>
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-[#09090B]" dir="ltr">
                          {row.paymentChannel === 'Card / POS' ? terminalDisplay : bankDisplay}
                        </div>
                        <div className="text-[11px] text-zinc-500 font-mono" dir="ltr">
                          {row.paymentChannel === 'Card / POS'
                            ? `Settles → ${bankDisplay}`
                            : row.transferRef
                              ? `Ref: ${row.transferRef}`
                              : 'Transfer Verified'}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-zinc-700 font-medium">{row.cashierName}</td>
                      <td className="py-2.5 px-4 text-right font-mono font-bold text-[#09090B]" dir="ltr">
                        {formatAmount(row.expectedPosAmount)}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        {isMissing ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#E11D48]/10 text-[#E11D48] text-[11px] font-semibold">
                            Missing Bank Credit
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#10B981]/10 text-[#059669] text-[11px] font-semibold">
                            <CheckCircle2 className="w-3 h-3" />
                            Matched / Settled
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {/* Upload Dropzone (Shown when no run yet, or toggled via Upload button) */}
      {(!activeRun || showUploadDropzone) && (
        <div
          data-testid="agent4-upload-dropzone"
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            const dropped = e.dataTransfer.files?.[0];
            if (dropped) handleFileSelected(dropped);
          }}
          className={`bg-white rounded-2xl border-2 border-dashed p-8 transition text-center ${
            isDragging
              ? 'border-[#2563EB] bg-[#2563EB]/[0.03]'
              : 'border-[#E4E4E7] hover:border-zinc-400'
          }`}
        >
          <div className="max-w-xl mx-auto space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[#F7F7F5] border border-[#E4E4E7] text-[#09090B] flex items-center justify-center mx-auto">
              <FileSpreadsheet className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-bold text-[#09090B]">
                Upload Bank or Card Terminal Statement
              </h2>
              <p className="text-xs text-zinc-500 leading-relaxed">
                Supports Moniepoint, OPay, GTBank, Zenith, Access, Paystack &amp; Monnify exports in{' '}
                <span className="font-mono font-semibold text-[#09090B]">.CSV / .XLSX</span> or{' '}
                <span className="font-mono font-semibold text-[#09090B]">.PDF / Screenshot</span>.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold transition cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-[#10B981]" />
                <span>Select Statement File</span>
              </button>
              <button
                type="button"
                onClick={handleLoadSampleStatement}
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-white hover:bg-[#F7F7F5] text-[#09090B] border border-[#E4E4E7] text-xs font-semibold transition cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#2563EB]" />
                <span>Load Sample Moniepoint / GTBank Statement</span>
              </button>
              {activeRun && (
                <button
                  type="button"
                  onClick={() => setShowUploadDropzone(false)}
                  className="inline-flex items-center gap-1 h-9 px-3 rounded-xl text-zinc-500 hover:text-[#09090B] text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ACTIVE RUN WORKSPACE */}
      {activeRun && (
        <>
          {/* 2. MANDATORY BALANCE INTEGRITY TELEMETRY BANNER */}
          <div
            data-testid="agent4-balance-banner"
            className={`rounded-2xl border px-4 py-3.5 space-y-1.5 ${
              activeRun.balanceIntegrityPassed
                ? 'bg-white border-[#10B981]/35'
                : 'bg-[#E11D48]/[0.04] border-[#E11D48]/40'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                className={`inline-flex items-center gap-1.5 font-mono text-[11px] font-bold tracking-tight ${
                  activeRun.balanceIntegrityPassed ? 'text-[#10B981]' : 'text-[#E11D48]'
                }`}
              >
                <span>●</span>
                {activeRun.balanceIntegrityPassed ? (
                  <span>
                    BALANCE INTEGRITY VERIFIED: OPENING + CREDITS - DEBITS = CLOSING (
                    {formatAmount(0)} DRIFT)
                  </span>
                ) : (
                  <span>
                    BALANCE MISMATCH DETECTED: OFF BY {formatAmount(activeRun.driftAmount)} — REVIEW HIGHLIGHTED ROWS BEFORE MATCHING
                  </span>
                )}
              </span>

              <div className="flex items-center gap-2 shrink-0">
                {!activeRun.balanceIntegrityPassed && (
                  <button
                    type="button"
                    data-testid="agent4-fix-drift-btn"
                    onClick={handleOpenBalanceRepair}
                    className="inline-flex items-center gap-1.5 h-7 px-3 rounded-lg bg-[#E11D48] hover:bg-[#BE123C] text-white text-[11px] font-semibold cursor-pointer"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>Fix Highlighted Rows</span>
                  </button>
                )}
                {activeRun.status === 'signed_off' && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-[#10B981]/10 border border-[#10B981]/30 text-[#10B981] font-mono text-[10px] font-bold">
                    <Lock className="w-3 h-3" />
                    <span>SIGNED OFF</span>
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-zinc-600 font-mono">
              <span className="font-sans font-semibold text-[#09090B]">
                {activeRun.bankName} ({activeRun.accountMasked})
              </span>
              <span>Period: {activeRun.periodStart} → {activeRun.periodEnd}</span>
              <span>Opening: {formatAmount(activeRun.openingBalance)}</span>
              <span className="text-[#10B981]">+{formatAmount(activeRun.summary.totalBankCredits)}</span>
              <span className="text-[#E11D48]">-{formatAmount(activeRun.summary.totalBankDebits)}</span>
              <span className="font-semibold text-[#09090B]">
                Closing: {formatAmount(activeRun.closingBalance)}
              </span>
            </div>
          </div>

          {/* 3. 4-CARD BENTO TELEMETRY STRIP */}
          <div
            data-testid="agent4-kpi-strip"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5"
          >
            {/* KPI 1: Reconciliation Match Rate */}
            <div className="bg-white rounded-2xl border border-[#E4E4E7] p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                  Reconciliation Match Rate
                </span>
                <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
              </div>
              <div className="mt-2.5 flex items-baseline gap-2">
                <span className="font-mono text-2xl font-bold tracking-tight text-[#10B981]">
                  {activeRun.summary.matchRatePercent.toFixed(1)}%
                </span>
                <span className="font-mono text-[11px] text-zinc-500">
                  {activeRun.summary.totalLines} lines
                </span>
              </div>
              <p className="mt-1 text-[11px] text-zinc-500">
                {activeRun.summary.matchedCount + activeRun.summary.splitMatchedCount} auto-matched •{' '}
                {activeRun.summary.feeVarianceCount} PSP batch
              </p>
            </div>

            {/* KPI 2: Missing Bank Credits (Fake Alert Radar) */}
            <button
              type="button"
              onClick={() => setActiveTab('missing_credits')}
              className={`text-left bg-white rounded-2xl border p-4 flex flex-col justify-between transition cursor-pointer ${
                activeRun.summary.openMissingCreditsCount > 0
                  ? 'border-[#E11D48]/40 hover:border-[#E11D48]'
                  : 'border-[#E4E4E7] hover:border-zinc-300'
              }`}
            >
              <div className="flex items-center justify-between w-full">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                  Missing Bank Credits
                </span>
                <ShieldAlert
                  className={`w-4 h-4 ${
                    activeRun.summary.openMissingCreditsCount > 0
                      ? 'text-[#E11D48]'
                      : 'text-[#10B981]'
                  }`}
                />
              </div>
              <div className="mt-2.5 flex items-baseline gap-2">
                <span
                  className={`font-mono text-2xl font-bold tracking-tight ${
                    activeRun.summary.openMissingCreditsCount > 0
                      ? 'text-[#E11D48]'
                      : 'text-[#09090B]'
                  }`}
                >
                  {formatAmount(activeRun.summary.totalMissingCreditsAmount)}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-zinc-500">
                {activeRun.summary.openMissingCreditsCount > 0 ? (
                  <span className="text-[#E11D48] font-semibold">
                    {activeRun.summary.openMissingCreditsCount} fake alert / unsettled receipt
                    {activeRun.summary.openMissingCreditsCount === 1 ? '' : 's'}
                  </span>
                ) : (
                  <span className="text-[#10B981] font-semibold">Zero missing credits</span>
                )}
              </p>
            </button>

            {/* KPI 3: Unrecorded Bank Credits */}
            <button
              type="button"
              onClick={() => setActiveTab('unrecorded_credits')}
              className="text-left bg-white rounded-2xl border border-[#E4E4E7] hover:border-[#2563EB]/50 p-4 flex flex-col justify-between transition cursor-pointer"
            >
              <div className="flex items-center justify-between w-full">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                  Unrecorded Bank Credits
                </span>
                <Scale className="w-4 h-4 text-[#2563EB]" />
              </div>
              <div className="mt-2.5">
                <span className="font-mono text-2xl font-bold tracking-tight text-[#2563EB]">
                  {formatAmount(activeRun.summary.totalUnrecordedCreditsAmount)}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-zinc-500">
                {activeRun.lines.filter((l) => l.matchStatus === 'unrecorded_credit' && !l.resolved).length} incoming transfer
                {activeRun.lines.filter((l) => l.matchStatus === 'unrecorded_credit' && !l.resolved).length === 1 ? '' : 's'} awaiting action
              </p>
            </button>

            {/* KPI 4: Unlogged Expenses & Bank Fees */}
            <button
              type="button"
              onClick={() => setActiveTab('unlogged_debits')}
              className="text-left bg-white rounded-2xl border border-[#E4E4E7] hover:border-zinc-400 p-4 flex flex-col justify-between transition cursor-pointer"
            >
              <div className="flex items-center justify-between w-full">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                  Unlogged Expenses &amp; Fees
                </span>
                <FileText className="w-4 h-4 text-[#09090B]" />
              </div>
              <div className="mt-2.5">
                <span className="font-mono text-2xl font-bold tracking-tight text-[#09090B]">
                  {formatAmount(
                    activeRun.summary.totalUnloggedDebitsAmount +
                      activeRun.lines
                        .filter((l) => l.matchStatus === 'fee_variance' && !l.resolved)
                        .reduce((s, l) => s + (l.feeVarianceAmount || 0), 0)
                  )}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-zinc-500">
                {activeRun.lines.filter((l) => l.matchStatus === 'unlogged_debit' && !l.resolved).length} unlogged debits •{' '}
                {activeRun.lines.filter((l) => l.matchStatus === 'fee_variance' && !l.resolved).length} PSP fee variance
              </p>
            </button>
          </div>

          {/* 4. SEGMENTED 5-TAB EXCEPTION REVIEW QUEUE */}
          <div className="bg-white rounded-2xl border border-[#E4E4E7] overflow-hidden">
            {/* Uniform h-9 Tab Strip */}
            <div className="border-b border-[#E4E4E7] px-4 py-2.5 bg-[#F7F7F5]/60 flex items-center gap-1.5 overflow-x-auto">
              <button
                type="button"
                data-testid="agent4-tab-missing"
                onClick={() => setActiveTab('missing_credits')}
                className={`inline-flex items-center gap-2 h-9 px-3 rounded-xl text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                  activeTab === 'missing_credits'
                    ? 'bg-[#09090B] text-white'
                    : 'bg-white text-zinc-700 border border-[#E4E4E7] hover:bg-[#F7F7F5]'
                }`}
              >
                <span>Missing Bank Credits</span>
                <span
                  className={`px-1.5 py-0.5 rounded-md font-mono text-[10px] font-bold ${
                    activeRun.summary.openMissingCreditsCount > 0
                      ? 'bg-[#E11D48] text-white'
                      : activeTab === 'missing_credits'
                      ? 'bg-zinc-800 text-zinc-200'
                      : 'bg-zinc-100 text-zinc-600'
                  }`}
                >
                  {activeRun.summary.openMissingCreditsCount}
                </span>
              </button>

              <button
                type="button"
                data-testid="agent4-tab-unrecorded"
                onClick={() => setActiveTab('unrecorded_credits')}
                className={`inline-flex items-center gap-2 h-9 px-3 rounded-xl text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                  activeTab === 'unrecorded_credits'
                    ? 'bg-[#09090B] text-white'
                    : 'bg-white text-zinc-700 border border-[#E4E4E7] hover:bg-[#F7F7F5]'
                }`}
              >
                <span>Unrecorded Credits</span>
                <span
                  className={`px-1.5 py-0.5 rounded-md font-mono text-[10px] font-bold ${
                    activeRun.lines.filter((l) => l.matchStatus === 'unrecorded_credit' && !l.resolved).length > 0
                      ? 'bg-[#2563EB] text-white'
                      : activeTab === 'unrecorded_credits'
                      ? 'bg-zinc-800 text-zinc-200'
                      : 'bg-zinc-100 text-zinc-600'
                  }`}
                >
                  {activeRun.lines.filter((l) => l.matchStatus === 'unrecorded_credit' && !l.resolved).length}
                </span>
              </button>

              <button
                type="button"
                data-testid="agent4-tab-psp-fees"
                onClick={() => setActiveTab('psp_fees')}
                className={`inline-flex items-center gap-2 h-9 px-3 rounded-xl text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                  activeTab === 'psp_fees'
                    ? 'bg-[#09090B] text-white'
                    : 'bg-white text-zinc-700 border border-[#E4E4E7] hover:bg-[#F7F7F5]'
                }`}
              >
                <span>PSP Fees &amp; Variances</span>
                <span
                  className={`px-1.5 py-0.5 rounded-md font-mono text-[10px] font-bold ${
                    activeRun.lines.filter((l) => l.matchStatus === 'fee_variance' && !l.resolved).length > 0
                      ? 'bg-[#10B981] text-white'
                      : activeTab === 'psp_fees'
                      ? 'bg-zinc-800 text-zinc-200'
                      : 'bg-zinc-100 text-zinc-600'
                  }`}
                >
                  {activeRun.lines.filter((l) => l.matchStatus === 'fee_variance' && !l.resolved).length}
                </span>
              </button>

              <button
                type="button"
                data-testid="agent4-tab-debits"
                onClick={() => setActiveTab('unlogged_debits')}
                className={`inline-flex items-center gap-2 h-9 px-3 rounded-xl text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                  activeTab === 'unlogged_debits'
                    ? 'bg-[#09090B] text-white'
                    : 'bg-white text-zinc-700 border border-[#E4E4E7] hover:bg-[#F7F7F5]'
                }`}
              >
                <span>Unlogged Debits / Expenses</span>
                <span
                  className={`px-1.5 py-0.5 rounded-md font-mono text-[10px] font-bold ${
                    activeTab === 'unlogged_debits'
                      ? 'bg-zinc-800 text-zinc-200'
                      : 'bg-[#09090B] text-white'
                  }`}
                >
                  {activeRun.lines.filter((l) => l.matchStatus === 'unlogged_debit' && !l.resolved).length}
                </span>
              </button>

              <button
                type="button"
                data-testid="agent4-tab-all"
                onClick={() => setActiveTab('all_matched')}
                className={`inline-flex items-center gap-2 h-9 px-3 rounded-xl text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                  activeTab === 'all_matched'
                    ? 'bg-[#09090B] text-white'
                    : 'bg-white text-zinc-700 border border-[#E4E4E7] hover:bg-[#F7F7F5]'
                }`}
              >
                <span>All Matched Lines &amp; History</span>
                <span
                  className={`px-1.5 py-0.5 rounded-md font-mono text-[10px] font-bold ${
                    activeTab === 'all_matched'
                      ? 'bg-zinc-800 text-zinc-200'
                      : 'bg-zinc-100 text-zinc-600'
                  }`}
                >
                  {activeRun.lines.length}
                </span>
              </button>
            </div>

            {/* TAB 1: MISSING BANK CREDITS (FAKE ALERT RADAR) */}
            {activeTab === 'missing_credits' && (
              <div className="p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[#09090B]">
                      Fake Transfer Alert Radar — POS &amp; Storefront Receipts Absent from Bank Statement
                    </h3>
                    <p className="text-xs text-zinc-500">
                      Every non-cash receipt issued between {activeRun.periodStart} and {activeRun.periodEnd} with no matching bank credit. Click a receipt to inspect or escalate.
                    </p>
                  </div>
                </div>

                {missingCredits.length === 0 ? (
                  <div className="py-10 text-center space-y-2 border border-dashed border-[#E4E4E7] rounded-xl">
                    <CheckCircle2 className="w-7 h-7 text-[#10B981] mx-auto" />
                    <p className="text-sm font-bold text-[#09090B]">All Non-Cash Receipts Verified in Bank Statement</p>
                    <p className="text-xs text-zinc-500">No missing bank credits or suspected fake transfer alerts found for this period.</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto border border-[#E4E4E7] rounded-xl">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-[#F7F7F5] border-b border-[#E4E4E7] text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                          <th className="py-2.5 px-3">Receipt #</th>
                          <th className="py-2.5 px-3">Date</th>
                          <th className="py-2.5 px-3">Cashier</th>
                          <th className="py-2.5 px-3">Customer</th>
                          <th className="py-2.5 px-3">Method</th>
                          <th className="py-2.5 px-3 text-right">Amount</th>
                          <th className="py-2.5 px-3">Status</th>
                          <th className="py-2.5 px-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E4E4E7] text-xs">
                        {missingCredits.map((flag) => (
                          <tr
                            key={flag.id}
                            data-testid={`missing-credit-row-${flag.receiptNumber}`}
                            onClick={() => {
                              setInspectedMissingFlagId(flag.id);
                              setMissingActionNote(flag.resolutionNote || '');
                              setMissingActionError(null);
                            }}
                            className="hover:bg-[#F7F7F5]/70 transition cursor-pointer"
                          >
                            <td className="py-3 px-3 font-mono font-semibold text-[#09090B]">
                              {flag.receiptNumber}
                            </td>
                            <td className="py-3 px-3 font-mono text-zinc-600">
                              {toIsoDate(flag.createdAt)}
                            </td>
                            <td className="py-3 px-3 font-medium text-[#09090B]">{flag.cashierName}</td>
                            <td className="py-3 px-3 text-zinc-600">{flag.customerName || 'Walk-In Customer'}</td>
                            <td className="py-3 px-3 font-mono text-[11px] uppercase text-zinc-600">
                              {flag.paymentMethod.replace(/_/g, ' ')}
                            </td>
                            <td className="py-3 px-3 font-mono font-bold text-right text-[#E11D48]">
                              {formatAmount(flag.amount)}
                            </td>
                            <td className="py-3 px-3">
                              {flag.status === 'open' ? (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#E11D48]/10 text-[#E11D48] font-mono text-[10px] font-bold">
                                  MISSING CREDIT
                                </span>
                              ) : flag.status === 'escalated_fake_alert' ? (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#E11D48] text-white font-mono text-[10px] font-bold">
                                  ESCALATED TO CASHIER
                                </span>
                              ) : (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#10B981]/10 text-[#10B981] font-mono text-[10px] font-bold">
                                  MANUALLY VERIFIED
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-3 text-right">
                              <button
                                type="button"
                                data-testid={`inspect-missing-${flag.receiptNumber}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setInspectedMissingFlagId(flag.id);
                                  setMissingActionNote(flag.resolutionNote || '');
                                  setMissingActionError(null);
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#09090B] hover:bg-zinc-800 text-white text-[11px] font-semibold cursor-pointer"
                              >
                                <span>Inspect</span>
                                <ArrowRight className="w-3 h-3" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: UNRECORDED CREDITS */}
            {activeTab === 'unrecorded_credits' && (
              <div className="p-4 space-y-3">
                <div>
                  <h3 className="text-sm font-bold text-[#09090B]">
                    Unrecorded Incoming Bank Credits
                  </h3>
                  <p className="text-xs text-zinc-500">
                    Money credited to your bank account with no matching POS receipt. Apply directly to an Agent 3 Debtor, log as a missed POS sale, or exclude non-sales capital.
                  </p>
                </div>

                {unrecordedCreditLines.length === 0 ? (
                  <div className="py-10 text-center space-y-2 border border-dashed border-[#E4E4E7] rounded-xl">
                    <CheckCircle2 className="w-7 h-7 text-[#10B981] mx-auto" />
                    <p className="text-sm font-bold text-[#09090B]">Zero Unrecorded Bank Credits</p>
                    <p className="text-xs text-zinc-500">All incoming credits have been matched or resolved.</p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {unrecordedCreditLines.map((line) => {
                      const matchedDebtor = line.matchedDebtorId
                        ? customerDebts.find((d) => d.id === line.matchedDebtorId)
                        : null;
                      return (
                        <div
                          key={line.id}
                          data-testid={`unrecorded-credit-row-${line.id}`}
                          className={`rounded-xl border p-3.5 flex flex-wrap items-center justify-between gap-3 ${
                            line.resolved
                              ? 'bg-[#F7F7F5]/60 border-[#E4E4E7]'
                              : 'bg-white border-[#E4E4E7]'
                          }`}
                        >
                          <div className="space-y-1 min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-[11px] text-zinc-500">{line.date}</span>
                              <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-[#F7F7F5] border border-[#E4E4E7] text-zinc-700">
                                {line.reference}
                              </span>
                              {matchedDebtor && !line.resolved && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#2563EB]/10 text-[#2563EB] font-mono text-[10px] font-bold">
                                  AGENT 3 DEBTOR MATCH • {matchedDebtor.customerName}
                                </span>
                              )}
                              {line.resolved && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#10B981]/10 text-[#10B981] font-mono text-[10px] font-bold">
                                  <Check className="w-3 h-3" />
                                  {line.resolvedActionNote || 'RECONCILED'}
                                </span>
                              )}
                            </div>
                            <p className="text-xs font-semibold text-[#09090B] break-words">
                              {line.narration}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <span className="font-mono text-sm font-bold text-[#2563EB] mr-2">
                              +{formatAmount(line.credit)}
                            </span>

                            {!line.resolved && !isLocked && (
                              <>
                                {matchedDebtor && (
                                  <button
                                    type="button"
                                    data-testid={`apply-debtor-btn-${line.id}`}
                                    onClick={() =>
                                      applyReconciledCreditToDebtor({
                                        runId: activeRun.id,
                                        lineId: line.id,
                                        debtorId: matchedDebtor.id,
                                      })
                                    }
                                    className="inline-flex items-center gap-1 h-8 px-3 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[11px] font-semibold transition cursor-pointer"
                                  >
                                    <span>Apply to Debtor ({matchedDebtor.customerName})</span>
                                  </button>
                                )}

                                <button
                                  type="button"
                                  data-testid={`log-missed-sale-btn-${line.id}`}
                                  onClick={() =>
                                    logMissedPosSaleFromReconciliation({
                                      runId: activeRun.id,
                                      lineId: line.id,
                                      customerName: matchedDebtor?.customerName || undefined,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 h-8 px-3 rounded-lg bg-[#09090B] hover:bg-zinc-800 text-white text-[11px] font-semibold transition cursor-pointer"
                                >
                                  <Plus className="w-3 h-3 text-[#10B981]" />
                                  <span>Log Missed POS Sale</span>
                                </button>

                                <button
                                  type="button"
                                  data-testid={`exclude-credit-btn-${line.id}`}
                                  onClick={() =>
                                    excludeReconciledLine({
                                      runId: activeRun.id,
                                      lineId: line.id,
                                      reason: 'Excluded (Owner Capital / Non-Sales)',
                                    })
                                  }
                                  className="inline-flex items-center h-8 px-2.5 rounded-lg bg-white hover:bg-[#F7F7F5] text-zinc-600 border border-[#E4E4E7] text-[11px] font-semibold transition cursor-pointer"
                                >
                                  Exclude (Non-Sales)
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: PSP FEES & VARIANCES */}
            {activeTab === 'psp_fees' && (
              <div className="p-4 space-y-3">
                <div>
                  <h3 className="text-sm font-bold text-[#09090B]">
                    PSP Batch Settlements &amp; Gross-to-Net Fee Variances
                  </h3>
                  <p className="text-xs text-zinc-500">
                    Card, gateway, and POS settlements (Stripe, Adyen, Square, Paystack, Monnify, and local bank rails) where processor commissions or bank fees were deducted before payout.
                  </p>
                </div>

                {pspFeeLines.length === 0 ? (
                  <div className="py-10 text-center space-y-2 border border-dashed border-[#E4E4E7] rounded-xl">
                    <CheckCircle2 className="w-7 h-7 text-[#10B981] mx-auto" />
                    <p className="text-sm font-bold text-[#09090B]">No Unreconciled PSP Fee Variances</p>
                    <p className="text-xs text-zinc-500">Gross-to-net PSP batch deductions will appear here when detected.</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {pspFeeLines.map((line) => (
                      <div
                        key={line.id}
                        data-testid={`psp-fee-row-${line.id}`}
                        className="rounded-xl border border-[#E4E4E7] p-4 flex flex-wrap items-center justify-between gap-4 bg-white"
                      >
                        <div className="space-y-1.5 min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-[11px] text-zinc-500">{line.date}</span>
                            <span className="px-2 py-0.5 rounded-md bg-[#10B981]/10 text-[#10B981] font-mono text-[10px] font-bold">
                              TIER 2 PSP BATCH • {line.matchedOrderIds.length} RECEIPTS LINKED
                            </span>
                            {line.resolved && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#09090B] text-white font-mono text-[10px] font-bold">
                                <Check className="w-3 h-3 text-[#10B981]" />
                                FEE POSTED
                              </span>
                            )}
                          </div>
                          <p className="text-xs font-bold text-[#09090B]">{line.narration}</p>
                          <div className="flex flex-wrap items-center gap-4 font-mono text-[11px] text-zinc-600">
                            <span>
                              Gross Sales Batch:{' '}
                              <strong className="text-[#09090B]">
                                {formatAmount(line.grossBatchAmount || line.credit + (line.feeVarianceAmount || 0))}
                              </strong>
                            </span>
                            <span>
                              Net Bank Credit:{' '}
                              <strong className="text-[#10B981]">{formatAmount(line.credit)}</strong>
                            </span>
                            <span>
                              Isolated Fee + EMTL:{' '}
                              <strong className="text-[#E11D48]">
                                -{formatAmount(line.feeVarianceAmount || 0)}
                              </strong>
                            </span>
                          </div>
                        </div>

                        <div className="shrink-0">
                          {line.resolved ? (
                            <span className="text-xs font-semibold text-[#10B981]">
                              {line.resolvedActionNote || 'Posted to Bank & PSP Settlement Fees'}
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={isLocked}
                              data-testid={`post-psp-fee-btn-${line.id}`}
                              onClick={() =>
                                postReconciledFeeToExpenses({
                                  runId: activeRun.id,
                                  lineId: line.id,
                                })
                              }
                              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold transition cursor-pointer disabled:opacity-50"
                            >
                              <Check className="w-3.5 h-3.5 text-[#10B981]" />
                              <span>Post Fee to Expenses &amp; Reconcile</span>
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TAB 4: UNLOGGED DEBITS / EXPENSES */}
            {activeTab === 'unlogged_debits' && (
              <div className="p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-[#09090B]">
                      Unlogged Bank Debits &amp; Charges
                    </h3>
                    <p className="text-xs text-zinc-500">
                      Review parsed vendor names, categories (including custom &ldquo;Others&rdquo; labels), and VAT invoice status before posting straight into Bookkeeping &amp; Expenses.
                    </p>
                  </div>

                  {pendingBankChargesCount > 0 && !isLocked && (
                    <button
                      type="button"
                      data-testid="agent4-bulk-approve-charges-btn"
                      onClick={() => bulkApproveBankChargesInReconciliation(activeRun.id)}
                      className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold transition cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981]" />
                      <span>Approve All Bank Charges ({pendingBankChargesCount})</span>
                    </button>
                  )}
                </div>

                {unloggedDebitLines.length === 0 ? (
                  <div className="py-10 text-center space-y-2 border border-dashed border-[#E4E4E7] rounded-xl">
                    <CheckCircle2 className="w-7 h-7 text-[#10B981] mx-auto" />
                    <p className="text-sm font-bold text-[#09090B]">All Bank Debits Accounted For</p>
                    <p className="text-xs text-zinc-500">Every outgoing bank debit matches a recorded expense.</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {unloggedDebitLines.map((line) => {
                      const draft = getDebitDraft(line);
                      return (
                        <div
                          key={line.id}
                          data-testid={`unlogged-debit-row-${line.id}`}
                          className={`rounded-xl border p-4 space-y-3 ${
                            line.resolved ? 'bg-[#F7F7F5]/60 border-[#E4E4E7]' : 'bg-white border-[#E4E4E7]'
                          }`}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="space-y-0.5 min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono text-[11px] text-zinc-500">{line.date}</span>
                                <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-[#F7F7F5] border border-[#E4E4E7] text-zinc-700">
                                  {line.reference}
                                </span>
                                {line.suggestedAction?.customCategory === 'Bank Charges & Stamp Duty' && (
                                  <span className="px-2 py-0.5 rounded-md bg-[#F7F7F5] border border-[#E4E4E7] font-mono text-[10px] font-bold text-[#09090B]">
                                    AUTO-DETECTED BANK CHARGE
                                  </span>
                                )}
                                {line.resolved && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#10B981]/10 text-[#10B981] font-mono text-[10px] font-bold">
                                    <Check className="w-3 h-3" />
                                    {line.resolvedActionNote || 'POSTED TO EXPENSES'}
                                  </span>
                                )}
                              </div>
                              <p className="text-xs font-semibold text-[#09090B]">{line.narration}</p>
                            </div>

                            <span className="font-mono text-sm font-bold text-[#09090B] shrink-0">
                              -{formatAmount(line.debit)}
                            </span>
                          </div>

                          {!line.resolved && !isLocked && (
                            <div className="flex flex-wrap lg:flex-nowrap gap-2.5 pt-2 border-t border-[#E4E4E7]/70 items-end">
                              <div className="flex-1 min-w-[160px]">
                                <label className="block text-[10px] font-semibold uppercase text-zinc-500 mb-1">
                                  Vendor / Paid To
                                </label>
                                <input
                                  type="text"
                                  value={draft.vendorName}
                                  onChange={(e) =>
                                    updateDebitDraft(line, { vendorName: e.target.value })
                                  }
                                  className="w-full h-8 px-2.5 rounded-lg border border-[#E4E4E7] text-xs text-[#09090B] bg-white focus:outline-none focus:border-[#09090B]"
                                />
                              </div>

                              <div className="w-44 shrink-0">
                                <label className="block text-[10px] font-semibold uppercase text-zinc-500 mb-1">
                                  Category
                                </label>
                                <select
                                  value={draft.category}
                                  onChange={(e) =>
                                    updateDebitDraft(line, { category: e.target.value })
                                  }
                                  className="w-full h-8 px-2 rounded-lg border border-[#E4E4E7] text-xs text-[#09090B] bg-white focus:outline-none focus:border-[#09090B]"
                                >
                                  {EXPENSE_CATEGORIES.map((cat) => (
                                    <option key={cat} value={cat}>
                                      {cat}
                                    </option>
                                  ))}
                                </select>
                              </div>

                              {draft.category === 'Others' && (
                                <div className="flex-1 min-w-[205px]">
                                  <label className="block text-[10px] font-semibold uppercase text-zinc-500 mb-1">
                                    Custom Label
                                  </label>
                                  <input
                                    type="text"
                                    value={draft.customCategory}
                                    onChange={(e) =>
                                      updateDebitDraft(line, { customCategory: e.target.value })
                                    }
                                    placeholder="e.g. Supplier Restock"
                                    className="w-full h-8 px-2.5 rounded-lg border border-[#E4E4E7] text-xs text-[#09090B] bg-white focus:outline-none focus:border-[#09090B]"
                                  />
                                </div>
                              )}

                              <div className="flex items-center h-8 shrink-0 px-1">
                                <label className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-700 cursor-pointer select-none whitespace-nowrap">
                                  <input
                                    type="checkbox"
                                    checked={draft.hasVatInvoice}
                                    onChange={(e) =>
                                      updateDebitDraft(line, { hasVatInvoice: e.target.checked })
                                    }
                                    className="rounded border-zinc-300 text-[#09090B] focus:ring-0"
                                  />
                                  <span>VAT Invoice</span>
                                </label>
                              </div>

                              <div className="shrink-0">
                                <button
                                  type="button"
                                  data-testid={`post-debit-expense-btn-${line.id}`}
                                  onClick={() =>
                                    postReconciledDebitToExpenses({
                                      runId: activeRun.id,
                                      lineId: line.id,
                                      vendorName: draft.vendorName.trim() || 'Bank Vendor',
                                      category: draft.category,
                                      customCategory: draft.customCategory,
                                      hasVatInvoice: draft.hasVatInvoice,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 h-8 px-3 rounded-lg bg-[#09090B] hover:bg-zinc-800 text-white text-[11px] font-semibold transition cursor-pointer whitespace-nowrap"
                                >
                                  <span>Post to Record Expenses</span>
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* TAB 5: ALL MATCHED LINES & HISTORY */}
            {activeTab === 'all_matched' && (
              <div className="p-4 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-[#09090B]">
                      Full Statement Audit Trail ({activeRun.lines.length} Lines)
                    </h3>
                    <p className="text-xs text-zinc-500">
                      Every row parsed from {activeRun.fileName} with deterministic match tier and running balance verification.
                    </p>
                  </div>
                  <div className="relative w-full sm:w-64">
                    <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={auditSearch}
                      onChange={(e) => setAuditSearch(e.target.value)}
                      placeholder="Search narration, ref, tier..."
                      className="w-full h-9 pl-8 pr-3 rounded-xl border border-[#E4E4E7] text-xs text-[#09090B] bg-white focus:outline-none focus:border-[#09090B]"
                    />
                  </div>
                </div>

                <div className="overflow-x-auto border border-[#E4E4E7] rounded-xl">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-[#F7F7F5] border-b border-[#E4E4E7] text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                        <th className="py-2.5 px-3">Date</th>
                        <th className="py-2.5 px-3">Reference &amp; Narration</th>
                        <th className="py-2.5 px-3 text-right">Debit</th>
                        <th className="py-2.5 px-3 text-right">Credit</th>
                        <th className="py-2.5 px-3 text-right">Balance</th>
                        <th className="py-2.5 px-3">Tier / Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E4E4E7] text-xs">
                      {filteredAuditLines.map((line) => (
                        <tr
                          key={line.id}
                          className={!line.balanceContinuityValid ? 'bg-[#E11D48]/[0.05]' : 'hover:bg-[#F7F7F5]/50'}
                        >
                          <td className="py-2.5 px-3 font-mono text-zinc-600 whitespace-nowrap">
                            {line.date}
                          </td>
                          <td className="py-2.5 px-3 max-w-md">
                            <p className="font-medium text-[#09090B] truncate" title={line.narration}>
                              {line.narration}
                            </p>
                            <p className="font-mono text-[10px] text-zinc-500">
                              {line.reference}
                              {line.resolvedActionNote ? ` • ${line.resolvedActionNote}` : ''}
                            </p>
                          </td>
                          <td className="py-2.5 px-3 font-mono text-right text-[#09090B] whitespace-nowrap">
                            {line.debit > 0 ? formatAmount(line.debit) : '—'}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-right text-[#10B981] font-semibold whitespace-nowrap">
                            {line.credit > 0 ? formatAmount(line.credit) : '—'}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-right text-zinc-700 whitespace-nowrap">
                            {line.runningBalance !== null ? formatAmount(line.runningBalance) : '—'}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-md font-mono text-[10px] font-bold ${
                                line.matchStatus === 'matched' || line.matchStatus === 'split_matched'
                                  ? 'bg-[#10B981]/10 text-[#10B981]'
                                  : line.matchStatus === 'fee_variance'
                                  ? 'bg-[#2563EB]/10 text-[#2563EB]'
                                  : line.matchStatus === 'excluded'
                                  ? 'bg-zinc-100 text-zinc-600'
                                  : 'bg-[#E11D48]/10 text-[#E11D48]'
                              }`}
                            >
                              {line.matchTier === 'tier_1_exact'
                                ? 'TIER 1 EXACT'
                                : line.matchTier === 'tier_2_psp_batch'
                                ? 'TIER 2 PSP BATCH'
                                : line.matchTier === 'tier_3_split_or_debtor'
                                ? line.matchStatus === 'split_matched'
                                  ? 'TIER 3 SPLIT PAIR'
                                  : 'TIER 3 DEBTOR'
                                : line.matchTier === 'tier_4_expense'
                                ? 'TIER 4 EXPENSE'
                                : line.matchStatus.toUpperCase()}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Past Reconciliation Runs History */}
                {reconciliationRuns.length > 0 && (
                  <div className="pt-2 space-y-2.5">
                    <div className="flex items-center gap-2">
                      <History className="w-4 h-4 text-zinc-500" />
                      <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-500">
                        Saved &amp; Signed-Off Reconciliation Runs ({reconciliationRuns.length})
                      </h4>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {reconciliationRuns.map((run) => (
                        <button
                          key={run.id}
                          type="button"
                          onClick={() => setActiveReconciliationRunId(run.id)}
                          className={`text-left rounded-xl border p-3 transition cursor-pointer flex items-center justify-between gap-3 ${
                            run.id === activeRun.id
                              ? 'border-[#09090B] bg-[#F7F7F5]/70'
                              : 'border-[#E4E4E7] bg-white hover:bg-[#F7F7F5]/40'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-[#09090B] truncate">
                              {run.bankName} ({run.accountMasked})
                            </p>
                            <p className="font-mono text-[11px] text-zinc-500">
                              {run.periodStart} → {run.periodEnd} • {run.summary.matchRatePercent}% matched
                            </p>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-md font-mono text-[10px] font-bold shrink-0 ${
                              run.status === 'signed_off'
                                ? 'bg-[#10B981]/10 text-[#10B981]'
                                : 'bg-zinc-100 text-zinc-700'
                            }`}
                          >
                            {run.status === 'signed_off' ? 'SIGNED OFF' : 'NEEDS REVIEW'}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 5. STICKY BOTTOM SIGN-OFF BAR (STORE OWNER ONLY) */}
          <div
            data-testid="agent4-signoff-bar"
            className="fixed bottom-4 left-4 right-4 lg:left-[268px] z-30"
          >
            <div className="max-w-7xl mx-auto bg-white border border-[#E4E4E7] rounded-2xl px-4 py-3 shadow-lg flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                {activeRun.status === 'signed_off' ? (
                  <div className="flex items-center gap-2 text-[#10B981] font-semibold">
                    <Lock className="w-4 h-4" />
                    <span>
                      Period locked &amp; signed off by <strong>{activeRun.signedOffBy}</strong> — automatically included in Bookkeeping Export Tax Pack.
                    </span>
                  </div>
                ) : (
                  <>
                    <span className="font-mono text-[11px] px-2 py-1 rounded-lg bg-[#F7F7F5] border border-[#E4E4E7] font-bold text-[#09090B]">
                      {activeRun.summary.unresolvedExceptionsCount} REMAINING EXCEPTION
                      {activeRun.summary.unresolvedExceptionsCount === 1 ? '' : 'S'}
                    </span>
                    <span className="text-zinc-600">
                      {activeRun.balanceIntegrityPassed
                        ? 'Balance integrity verified (0.00 drift). Ready for Store Owner sign-off.'
                        : 'Resolve balance drift before signing off.'}
                    </span>
                  </>
                )}
              </div>

              <div className="flex items-center gap-2.5">
                {activeRun.status !== 'signed_off' && !perms.canSignOffAndLock && (
                  <div
                    data-testid="agent4-manager-rbac-notice"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#E11D48]/[0.08] border border-[#E11D48]/30 text-[#E11D48] text-xs font-semibold"
                  >
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                    <span>Store Owner approval required</span>
                  </div>
                )}

                {activeRun.status !== 'signed_off' && (
                  <button
                    type="button"
                    data-testid="agent4-signoff-btn"
                    disabled={!perms.canSignOffAndLock || !activeRun.balanceIntegrityPassed}
                    onClick={() => {
                      const res = signOffReconciliationRun(activeRun.id);
                      if (!res.ok && res.error) setErrorBanner(res.error);
                    }}
                    className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    {!perms.canSignOffAndLock && <Lock className="w-3.5 h-3.5" />}
                    <span>Sign Off &amp; Lock Reconciliation Period →</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </>
      )}

      {/* SLIDE-OVER INSPECTOR: MISSING BANK CREDIT / FAKE ALERT */}
      {activeRun && inspectedMissingFlag && (
        <div
          data-testid="agent4-missing-inspector"
          className="fixed inset-0 z-50 flex justify-end bg-black/35 backdrop-blur-[1px]"
          onClick={() => setInspectedMissingFlagId(null)}
        >
          <div
            className="w-full max-w-md bg-white h-full border-l border-[#E4E4E7] p-5 flex flex-col justify-between overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-5">
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#E4E4E7]">
                <div>
                  <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#E11D48]/10 text-[#E11D48] font-mono text-[10px] font-bold">
                    MISSING BANK CREDIT INSPECTOR
                  </span>
                  <h3 className="text-base font-bold text-[#09090B] mt-1.5 font-mono">
                    {inspectedMissingFlag.receiptNumber}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectedMissingFlagId(null)}
                  className="p-1.5 rounded-lg hover:bg-[#F7F7F5] text-zinc-500 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="bg-[#F7F7F5] rounded-xl border border-[#E4E4E7] p-4 space-y-2.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-zinc-500">Missing Amount</span>
                  <span className="font-mono font-bold text-[#E11D48] text-sm">
                    {formatAmount(inspectedMissingFlag.amount)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500">Receipt Date</span>
                  <span className="font-mono text-[#09090B]">
                    {toIsoDate(inspectedMissingFlag.createdAt)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500">Cashier on Duty</span>
                  <span className="font-semibold text-[#09090B]">
                    {inspectedMissingFlag.cashierName}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500">Customer</span>
                  <span className="text-[#09090B]">
                    {inspectedMissingFlag.customerName || 'Walk-In Customer'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500">Payment Channel</span>
                  <span className="font-mono uppercase text-[#09090B]">
                    {inspectedMissingFlag.paymentMethod.replace(/_/g, ' ')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500">Claimed Ref / Session</span>
                  <span className="font-mono text-[#09090B]">{inspectedMissingFlag.reference || '—'}</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#09090B]">
                  Investigation / Verification Note
                </label>
                <textarea
                  rows={3}
                  value={missingActionNote}
                  onChange={(e) => setMissingActionNote(e.target.value)}
                  placeholder="Enter reason (e.g. Cashier showed edited screenshot, or settled into secondary Zenith account)..."
                  className="w-full p-3 rounded-xl border border-[#E4E4E7] text-xs text-[#09090B] focus:outline-none focus:border-[#09090B]"
                />
              </div>

              {missingActionError && (
                <div className="p-2.5 rounded-xl bg-[#E11D48]/[0.08] border border-[#E11D48]/30 text-[#E11D48] text-xs font-semibold">
                  {missingActionError}
                </div>
              )}

              {!perms.canResolveMissingCredit && (
                <div
                  data-testid="agent4-missing-rbac-notice"
                  className="p-3 rounded-xl bg-[#E11D48]/[0.08] border border-[#E11D48]/30 text-[#E11D48] text-xs font-semibold flex items-start gap-2"
                >
                  <Lock className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Store Owner approval required to mark a missing bank credit as manually verified. You may stage notes or escalate to the cashier audit queue.
                  </span>
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-[#E4E4E7] space-y-2">
              <button
                type="button"
                data-testid="agent4-escalate-fake-alert-btn"
                disabled={isLocked}
                onClick={() => {
                  const res = resolveOrEscalateMissingCredit({
                    runId: activeRun.id,
                    flagId: inspectedMissingFlag.id,
                    action: 'escalated_fake_alert',
                    note: missingActionNote,
                  });
                  if (!res.ok && res.error) {
                    setMissingActionError(res.error);
                  } else {
                    setInspectedMissingFlagId(null);
                  }
                }}
                className="w-full h-10 rounded-xl bg-[#E11D48] hover:bg-[#BE123C] text-white text-xs font-bold transition cursor-pointer disabled:opacity-40"
              >
                Escalate to Cashier / Flag Fake Alert
              </button>

              <button
                type="button"
                data-testid="agent4-mark-verified-btn"
                disabled={isLocked || !perms.canResolveMissingCredit}
                onClick={() => {
                  if (!missingActionNote.trim()) {
                    setMissingActionError('Please enter a verification reason before marking this credit resolved.');
                    return;
                  }
                  const res = resolveOrEscalateMissingCredit({
                    runId: activeRun.id,
                    flagId: inspectedMissingFlag.id,
                    action: 'manually_verified',
                    note: missingActionNote,
                  });
                  if (!res.ok && res.error) {
                    setMissingActionError(res.error);
                  } else {
                    setInspectedMissingFlagId(null);
                  }
                }}
                className="w-full h-10 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-bold transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center justify-center gap-1.5"
              >
                {!perms.canResolveMissingCredit && <Lock className="w-3.5 h-3.5" />}
                <span>Mark Manually Verified (Store Owner)</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FALLBACK COLUMN MAPPER MODAL FOR CUSTOM CSV/XLSX HEADERS */}
      {columnMapperState && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#E4E4E7] max-w-2xl w-full p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E4E4E7] pb-3">
              <div>
                <h3 className="text-sm font-bold text-[#09090B]">
                  Map Statement Columns — {columnMapperState.fileName}
                </h3>
                <p className="text-xs text-zinc-500">
                  Match your bank export columns so deterministic kobo verification can run cleanly.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setColumnMapperState(null)}
                className="p-1.5 rounded-lg hover:bg-[#F7F7F5] text-zinc-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(
                [
                  { key: 'date', label: 'Transaction Date *' },
                  { key: 'narration', label: 'Narration / Description *' },
                  { key: 'debit', label: 'Debit / Withdrawal *' },
                  { key: 'credit', label: 'Credit / Deposit *' },
                  { key: 'reference', label: 'Session ID / Reference' },
                  { key: 'runningBalance', label: 'Running Balance' },
                ] as const
              ).map((field) => (
                <div key={field.key}>
                  <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                    {field.label}
                  </label>
                  <select
                    value={columnMapperState.mapping[field.key] || ''}
                    onChange={(e) =>
                      setColumnMapperState((prev) =>
                        prev
                          ? {
                              ...prev,
                              mapping: { ...prev.mapping, [field.key]: e.target.value || undefined },
                            }
                          : null
                      )
                    }
                    className="w-full h-9 px-2.5 rounded-xl border border-[#E4E4E7] text-xs text-[#09090B] bg-white"
                  >
                    <option value="">-- Select Column --</option>
                    {columnMapperState.headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#E4E4E7]">
              <button
                type="button"
                onClick={() => setColumnMapperState(null)}
                className="h-9 px-3.5 rounded-xl border border-[#E4E4E7] text-xs font-semibold text-zinc-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmColumnMapping}
                className="h-9 px-4 rounded-xl bg-[#09090B] text-white text-xs font-semibold cursor-pointer"
              >
                Verify Balance &amp; Run Matching
              </button>
            </div>
          </div>
        </div>
      )}

      {/* INLINE BALANCE DRIFT REPAIR MODAL (WHEN OCR/PDF BALANCE MISMATCH OCCURS) */}
      {repairRows && repairLiveCheck && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#E4E4E7] max-w-4xl w-full max-h-[85vh] flex flex-col overflow-hidden">
            <div className="p-4 border-b border-[#E4E4E7] flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[#09090B]">
                  Repair Statement Balance Continuity (Integer Kobo Check)
                </h3>
                <p className="text-xs font-mono mt-0.5 text-[#E11D48]">
                  {repairLiveCheck.balanceIntegrityPassed ? (
                    <span className="text-[#10B981]">
                      ● BALANCE INTEGRITY VERIFIED (0.00 DRIFT) — READY TO SAVE
                    </span>
                  ) : (
                    <span>
                      ● CURRENT DRIFT: {formatAmount(repairLiveCheck.driftAmount)} ({repairLiveCheck.brokenRowIds.length} broken row
                      {repairLiveCheck.brokenRowIds.length === 1 ? '' : 's'})
                    </span>
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRepairRows(null)}
                className="p-1.5 rounded-lg hover:bg-[#F7F7F5] text-zinc-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3 overflow-y-auto flex-1">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-semibold uppercase text-zinc-500 mb-1">
                    Opening Balance
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={repairOpening}
                    onChange={(e) => setRepairOpening(e.target.value)}
                    className="w-full h-8 px-2.5 rounded-lg border border-[#E4E4E7] font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold uppercase text-zinc-500 mb-1">
                    Closing Balance
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={repairClosing}
                    onChange={(e) => setRepairClosing(e.target.value)}
                    className="w-full h-8 px-2.5 rounded-lg border border-[#E4E4E7] font-mono text-xs"
                  />
                </div>
              </div>

              <div className="overflow-x-auto border border-[#E4E4E7] rounded-xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#F7F7F5] border-b border-[#E4E4E7] text-[10px] font-bold uppercase text-zinc-500">
                      <th className="p-2">Date</th>
                      <th className="p-2">Narration</th>
                      <th className="p-2">Debit</th>
                      <th className="p-2">Credit</th>
                      <th className="p-2">Running Bal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E4E7]">
                    {repairRows.map((row, idx) => {
                      const isBroken = repairLiveCheck.brokenRowIds.includes(row.id || `stmt-row-${idx + 1}`);
                      return (
                        <tr key={row.id || idx} className={isBroken ? 'bg-[#E11D48]/[0.06]' : ''}>
                          <td className="p-2 font-mono">{row.date}</td>
                          <td className="p-2 max-w-[220px] truncate">{row.narration}</td>
                          <td className="p-2">
                            <input
                              type="number"
                              step="0.01"
                              value={row.debit}
                              onChange={(e) => {
                                const val = Number(e.target.value) || 0;
                                setRepairRows((prev) =>
                                  prev ? prev.map((r, i) => (i === idx ? { ...r, debit: val } : r)) : null
                                );
                              }}
                              className="w-24 h-7 px-2 rounded border border-[#E4E4E7] font-mono text-xs bg-white"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="number"
                              step="0.01"
                              value={row.credit}
                              onChange={(e) => {
                                const val = Number(e.target.value) || 0;
                                setRepairRows((prev) =>
                                  prev ? prev.map((r, i) => (i === idx ? { ...r, credit: val } : r)) : null
                                );
                              }}
                              className="w-24 h-7 px-2 rounded border border-[#E4E4E7] font-mono text-xs bg-white"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="number"
                              step="0.01"
                              value={row.runningBalance ?? ''}
                              onChange={(e) => {
                                const val = e.target.value === '' ? null : Number(e.target.value);
                                setRepairRows((prev) =>
                                  prev ? prev.map((r, i) => (i === idx ? { ...r, runningBalance: val } : r)) : null
                                );
                              }}
                              className="w-28 h-7 px-2 rounded border border-[#E4E4E7] font-mono text-xs bg-white"
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="p-4 border-t border-[#E4E4E7] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRepairRows(null)}
                className="h-9 px-3.5 rounded-xl border border-[#E4E4E7] text-xs font-semibold text-zinc-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveBalanceRepair}
                className="h-9 px-4 rounded-xl bg-[#09090B] text-white text-xs font-semibold cursor-pointer"
              >
                Re-Verify &amp; Run Matching
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
