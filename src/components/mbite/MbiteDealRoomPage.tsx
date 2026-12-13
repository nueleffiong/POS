import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileCheck2,
  KeyRound,
  Landmark,
  Lock,
  Package,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Truck,
  Upload,
  Wallet,
  Zap,
} from 'lucide-react';
import {
  buildDealSpecificEscrowAccount,
  calculateEscrowFeeSplitBreakdown,
  getAvailableDirectGateways,
  getVendorDualCheckoutConfig,
  type MbiteDirectGatewayId,
  type MbiteEscrowCollectionRail,
} from '../../utils/mbiteDualCheckoutLogic';
import { formatVerifiedPayoutDestinationSummary } from '../../utils/mbiteNubanPayoutLogic';
import {
  buildWatermarkedDownloadToken,
  calculatePartialSplitSettlement,
  computeDeterministicFileHash,
  validateImeiOrSerial,
  type MbiteQuickEscrowLink,
  type QuickEscrowDealStatus,
} from '../../utils/mbiteStorefrontPlatformLogic';
import { formatCountdownMmSs } from '../../utils/mbiteVirtualEscrowLogic';
import type { StandaloneMbiteVendor } from '../../utils/standaloneMbiteLogic';
import { MbiteQrCodeBox } from './MbiteQrCodeBox';

interface MbiteDealRoomPageProps {
  dealLink: MbiteQuickEscrowLink | null;
  requestedCode: string;
  vendor: StandaloneMbiteVendor;
  onUpdateDealLink: (updated: MbiteQuickEscrowLink) => void;
  onNavigateToStore: (slug: string) => void;
  onNavigateToScorecard: (slug: string) => void;
}

const ORDERED_DEAL_STATES: { key: QuickEscrowDealStatus; label: string }[] = [
  { key: 'AWAITING_FUNDING', label: '1. Funding' },
  { key: 'FUNDS_LOCKED_AWAITING_DISPATCH', label: '2. Locked / Proof' },
  { key: 'IN_TRANSIT_&_INSPECTION', label: '3. Inspection & PIN' },
  { key: 'SETTLED_RELEASED', label: '4. Settled' },
];

export const MbiteDealRoomPage: React.FC<MbiteDealRoomPageProps> = ({
  dealLink,
  requestedCode,
  vendor,
  onUpdateDealLink,
  onNavigateToStore,
  onNavigateToScorecard,
}) => {
  const [perspective, setPerspective] = useState<'buyer' | 'seller'>('buyer');
  const [checkoutType, setCheckoutType] = useState<'escrow' | 'direct'>('escrow');
  const [escrowRail, setEscrowRail] = useState<MbiteEscrowCollectionRail>(
    dealLink?.currency === 'USD' ? 'usdc_base' : 'monnify'
  );
  const [buyerNameInput, setBuyerNameInput] = useState(
    dealLink?.buyerName || ''
  );
  const [buyerEmailInput, setBuyerEmailInput] = useState(
    dealLink?.buyerEmail || ''
  );
  const [buyerPhoneInput, setBuyerPhoneInput] = useState(
    dealLink?.buyerPhone || ''
  );
  const [fundingCountdown, setFundingCountdown] = useState(29 * 60 + 59);
  const [inspectionSecondsLeft, setInspectionSecondsLeft] = useState(
    (dealLink?.inspectionWindowHours || 48) * 3600
  );
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [pinRevealed, setPinRevealed] = useState(false);

  // Seller Pre-Shipment / Digital Vault Inputs
  const [itemPhotoName, setItemPhotoName] = useState('');
  const [sealedPhotoName, setSealedPhotoName] = useState('');
  const [imeiInput, setImeiInput] = useState('');
  const [courierInput, setCourierInput] = useState('');
  const [waybillInput, setWaybillInput] = useState('');
  const [vaultFileName, setVaultFileName] = useState('');
  const [vaultFileSize, setVaultFileSize] = useState('');
  const [proofError, setProofError] = useState<string | null>(null);

  // Dispute & Partial Split-Settlement State
  const [disputeModalOpen, setDisputeModalOpen] = useState(false);
  const [disputeReason, setDisputeReason] = useState('Item specifications mismatch');
  const [disputeNote, setDisputeNote] = useState('');
  const [disputeAttachment, setDisputeAttachment] = useState('unboxing-photo.jpg');
  const [splitRefundPercent, setSplitRefundPercent] = useState(50);
  const [splitNotes, setSplitNotes] = useState(
    'Partial split settlement agreed based on pre-shipment proof vs buyer inspection report.'
  );

  // Direct gateway state
  const dualConfig = useMemo(() => getVendorDualCheckoutConfig(vendor), [vendor]);
  const directGateways = useMemo(() => getAvailableDirectGateways(dualConfig), [dualConfig]);
  const [selectedDirectGateway, setSelectedDirectGateway] = useState<MbiteDirectGatewayId>(
    directGateways[0]?.id || 'paystack'
  );

  useEffect(() => {
    if (!dealLink) return;
    setEscrowRail(dealLink.currency === 'USD' ? 'usdc_base' : 'monnify');
    if (dealLink.buyerName) setBuyerNameInput(dealLink.buyerName);
    if (dealLink.buyerEmail) setBuyerEmailInput(dealLink.buyerEmail);
    if (dealLink.buyerPhone) setBuyerPhoneInput(dealLink.buyerPhone);
    setInspectionSecondsLeft((dealLink.inspectionWindowHours || 48) * 3600);
  }, [dealLink?.dealCode]);

  useEffect(() => {
    if (!dealLink || dealLink.status !== 'AWAITING_FUNDING') return;
    const timer = window.setInterval(() => {
      setFundingCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [dealLink?.status]);

  useEffect(() => {
    if (!dealLink || dealLink.status !== 'IN_TRANSIT_&_INSPECTION') return;
    const timer = window.setInterval(() => {
      setInspectionSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [dealLink?.status]);

  const breakdown = useMemo(() => {
    if (!dealLink) return null;
    return calculateEscrowFeeSplitBreakdown({
      itemSubtotal: dealLink.amount,
      deliveryFee: dealLink.category === 'physical' ? dealLink.deliveryFee : 0,
      escrowFeeRatePercent: 1,
      splitMode: dealLink.feeSplitMode,
      currency: dealLink.currency,
    });
  }, [dealLink]);

  const dynamicEscrowAccount = useMemo(() => {
    if (!dealLink || !breakdown) return null;
    return buildDealSpecificEscrowAccount({
      dealId: dealLink.dealCode,
      orderRef: dealLink.dealCode,
      buyerName: buyerNameInput || 'VERIFIED BUYER',
      buyerUserId: 'BYR-QUICK-LINK',
      vendorSlug: vendor.storeSlug,
      rail: escrowRail,
      exactAmount: breakdown.totalPayableByBuyer,
      currency: dealLink.currency,
    });
  }, [dealLink, breakdown, buyerNameInput, vendor.storeSlug, escrowRail]);

  if (!dealLink || !breakdown || !dynamicEscrowAccount) {
    const isNewPrompt = requestedCode === 'NEW' || !requestedCode;
    return (
      <div className="min-h-screen bg-lifi-canvas text-[#0E1015] dark:text-[#FAFAFA] flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] p-7 space-y-4 text-center shadow-xs">
          <div className="font-mono text-[11px] font-semibold text-[#4635F5] dark:text-[#818CF8]">
            //deal_room
          </div>
          <h1 className="text-lg font-extrabold tracking-[-0.03em]">
            {isNewPrompt ? 'Create Your First Escrow Link' : 'Escrow Deal Link Not Found'}
          </h1>
          <p className="text-xs text-[#4B5563] dark:text-slate-400">
            {isNewPrompt
              ? 'Launch or sign in to a merchant workspace to generate 30-second protected escrow deal links with dynamic NUBAN settlement.'
              : (
                <>
                  Deal code <span className="font-mono font-bold text-[#0E1015] dark:text-white">{requestedCode}</span> could not be found in this workspace.
                </>
              )}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => onNavigateToStore(vendor.storeSlug || '')}
              className="px-5 py-2.5 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white text-xs font-semibold cursor-pointer transition-colors"
            >
              {vendor.storeSlug ? 'Open Merchant Storefront' : 'Launch Merchant Store'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const sym = dealLink.currency === 'USD' ? '$' : '₦';
  const fmt = (n: number) => `${sym}${n.toLocaleString()}`;
  const verifiedDest = formatVerifiedPayoutDestinationSummary({
    vendor,
    currency: dealLink.currency,
    collectionRail: dealLink.collectionRail || escrowRail,
  });

  const copyText = (key: string, val: string) => {
    navigator.clipboard?.writeText(val).catch(() => undefined);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
  };

  const formatInspectionTimer = (secs: number) => {
    const hrs = Math.floor(secs / 3600);
    const mins = Math.floor((secs % 3600) / 60);
    const rem = secs % 60;
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  };

  const handleSimulateInflow = () => {
    const pin = String(1000 + (Math.abs(dealLink.dealCode.length * 919 + Date.now()) % 9000));
    onUpdateDealLink({
      ...dealLink,
      status: 'FUNDS_LOCKED_AWAITING_DISPATCH',
      buyerName: buyerNameInput.trim() || 'Verified Buyer',
      buyerEmail: buyerEmailInput.trim(),
      buyerPhone: buyerPhoneInput.trim(),
      collectionRail: escrowRail,
      dynamicAccountNumber: dynamicEscrowAccount.accountNumber,
      dynamicBankName: dynamicEscrowAccount.bankName,
      dynamicAccountName: dynamicEscrowAccount.accountName,
      cryptoDepositAddress: dynamicEscrowAccount.cryptoAddress,
      releasePin: pin,
      fundedAt: new Date().toISOString().replace('T', ' ').slice(0, 16),
    });
  };

  const handleDirectInstantComplete = () => {
    const txRef = `${selectedDirectGateway.toUpperCase()}-DIR-${dealLink.dealCode.slice(-4)}`;
    onUpdateDealLink({
      ...dealLink,
      status: 'SETTLED_RELEASED',
      buyerName: buyerNameInput.trim() || 'Verified Buyer',
      buyerEmail: buyerEmailInput.trim(),
      buyerPhone: buyerPhoneInput.trim(),
      payoutDestinationSummary: `${selectedDirectGateway.toUpperCase()} Direct Gateway — ${vendor.storeName}`,
      payoutTransferRef: txRef,
      settledAt: new Date().toISOString().replace('T', ' ').slice(0, 16),
    });
  };

  const handleSubmitProofOrVault = (e: React.FormEvent) => {
    e.preventDefault();
    setProofError(null);
    if (dealLink.category === 'physical') {
      const imeiCheck = validateImeiOrSerial(imeiInput);
      if (!imeiCheck.valid) {
        setProofError(imeiCheck.error || 'Invalid IMEI or serial number.');
        return;
      }
      if (!waybillInput.trim()) {
        setProofError('Enter a courier waybill or dispatch reference.');
        return;
      }
      const endsAt = new Date(
        Date.now() + dealLink.inspectionWindowHours * 3600 * 1000
      ).toISOString();
      onUpdateDealLink({
        ...dealLink,
        status: 'IN_TRANSIT_&_INSPECTION',
        inspectionEndsAtIso: endsAt,
        preShipmentProof: {
          itemPhotoName: itemPhotoName.trim() || 'item-photo.jpg',
          sealedPhotoName: sealedPhotoName.trim() || 'sealed-parcel.jpg',
          imeiOrSerial: imeiCheck.cleaned || undefined,
          courierName: courierInput.trim() || 'Courier',
          waybillNumber: waybillInput.trim(),
          uploadedAt: new Date().toISOString().replace('T', ' ').slice(0, 16),
        },
      });
      setPerspective('buyer');
    } else {
      if (!vaultFileName.trim()) {
        setProofError('Enter the deliverable package file name for the Pre-Delivery Vault.');
        return;
      }
      const hash = computeDeterministicFileHash(`${dealLink.dealCode}-${vaultFileName.trim()}`);
      const endsAt = new Date(
        Date.now() + dealLink.inspectionWindowHours * 3600 * 1000
      ).toISOString();
      onUpdateDealLink({
        ...dealLink,
        status: 'IN_TRANSIT_&_INSPECTION',
        inspectionEndsAtIso: endsAt,
        digitalVault: {
          fileName: vaultFileName.trim(),
          fileSizeLabel: vaultFileSize.trim() || '42.0 MB Archive',
          fileHash: hash,
          watermarkPreview: `Encrypted Vault Preview · Watermarked for ${dealLink.buyerName || buyerNameInput}`,
          uploadedAt: new Date().toISOString().replace('T', ' ').slice(0, 16),
        },
      });
      setPerspective('buyer');
    }
  };

  const handleConfirmRelease = () => {
    const unlocked = dealLink.digitalVault
      ? buildWatermarkedDownloadToken({
          orderRef: dealLink.dealCode,
          fileName: dealLink.digitalVault.fileName,
          buyerName: dealLink.buyerName || buyerNameInput,
          expiryHours: dealLink.inspectionWindowHours,
        })
      : null;

    const transferRef =
      dealLink.collectionRail === 'usdt_trc20' || dealLink.collectionRail === 'usdc_base'
        ? `CHAIN-SET-${dealLink.dealCode}`
        : `NIBSS-SET-${dealLink.dealCode}`;

    onUpdateDealLink({
      ...dealLink,
      status: 'SETTLED_RELEASED',
      digitalVault: dealLink.digitalVault
        ? {
            ...dealLink.digitalVault,
            unlockedDownloadUrl: unlocked?.downloadUrl,
          }
        : undefined,
      payoutDestinationSummary: verifiedDest.summary,
      payoutTransferRef: transferRef,
      settledAt: new Date().toISOString().replace('T', ' ').slice(0, 16),
    });
  };

  const handleOpenDispute = (e: React.FormEvent) => {
    e.preventDefault();
    if (!disputeNote.trim()) return;
    onUpdateDealLink({
      ...dealLink,
      status: 'DISPUTE_HOLD',
      disputeEvidence: {
        reason: disputeReason,
        buyerNote: disputeNote.trim(),
        buyerAttachment: disputeAttachment.trim() || undefined,
        openedAt: new Date().toISOString().replace('T', ' ').slice(0, 16),
      },
    });
    setDisputeModalOpen(false);
  };

  const splitCalc = calculatePartialSplitSettlement({
    heldPrincipal: breakdown.netMerchantSettlement,
    buyerRefundPercent: splitRefundPercent,
    currency: dealLink.currency,
  });

  const handleResolveSplitSettlement = () => {
    const transferRef = `SPLIT-SET-${dealLink.dealCode}`;
    onUpdateDealLink({
      ...dealLink,
      status: 'SETTLED_RELEASED',
      splitSettlement: {
        buyerRefundPercent: splitCalc.buyerRefundPercent,
        buyerRefundAmount: splitCalc.buyerRefundAmount,
        sellerReleaseAmount: splitCalc.sellerReleaseAmount,
        resolvedAt: new Date().toISOString().replace('T', ' ').slice(0, 16),
        notes: splitNotes.trim(),
      },
      payoutDestinationSummary: verifiedDest.summary,
      payoutTransferRef: transferRef,
      settledAt: new Date().toISOString().replace('T', ' ').slice(0, 16),
    });
  };

  const handoverQrPayload = `MBITE-HANDOVER|${dealLink.dealCode}|PIN:${dealLink.releasePin || '0000'}|SELLER:${vendor.storeSlug}`;

  return (
    <div
      data-testid="live-escrow-deal-room"
      className="min-h-screen bg-lifi-canvas text-[#0E1015] dark:text-[#FAFAFA] pb-20"
    >
      {/* Top Capsule Header */}
      <div className="sticky top-3 z-30 px-4 sm:px-6 pt-3">
        <header className="max-w-5xl mx-auto rounded-full bg-white/95 dark:bg-[#151823]/95 backdrop-blur-md border border-[#E5E7EB] dark:border-[#262938] px-4 sm:px-5 py-2.5 flex items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => onNavigateToStore(vendor.storeSlug)}
              className="w-8 h-8 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] flex items-center justify-center cursor-pointer shrink-0 hover:border-[#4635F5] transition-colors"
              aria-label="Back to store"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-mono text-xs sm:text-sm font-bold text-[#4635F5] dark:text-[#818CF8] whitespace-nowrap">
                {dealLink.dealCode}
              </span>
              <span className="text-[#4B5563] dark:text-slate-500" aria-hidden="true">
                ·
              </span>
              <span className="text-xs sm:text-sm font-bold truncate">
                {vendor.storeName}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigateToScorecard(vendor.storeSlug)}
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#0E1015] text-xs font-semibold cursor-pointer whitespace-nowrap hover:border-[#4635F5] transition-colors"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[#10B981]" />
              <span>Seller Scorecard</span>
            </button>
            <div className="inline-flex items-center p-1 rounded-full bg-[#F8F9FC] dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938]">
              <button
                type="button"
                onClick={() => setPerspective('buyer')}
                className={`px-3 py-1 rounded-full text-[11px] font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                  perspective === 'buyer'
                    ? 'bg-[#0E1015] dark:bg-white text-white dark:text-[#0E1015]'
                    : 'text-[#4B5563] dark:text-slate-400'
                }`}
              >
                Buyer View
              </button>
              <button
                type="button"
                onClick={() => setPerspective('seller')}
                className={`px-3 py-1 rounded-full text-[11px] font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                  perspective === 'seller'
                    ? 'bg-[#4635F5] text-white'
                    : 'text-[#4B5563] dark:text-slate-400'
                }`}
              >
                Seller Proof
              </button>
            </div>
          </div>
        </header>
      </div>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
        {/* 5-State Lifecycle Progress Strip */}
        <section className="bg-lifi-routing-wash rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="font-mono text-[11px] font-semibold text-[#4635F5] dark:text-[#818CF8]">
                //deal_room ·{' '}
                {dealLink.category === 'digital'
                  ? 'digital_vault'
                  : dealLink.category === 'crypto'
                  ? 'crypto_p2p_escrow'
                  : dealLink.category === 'services'
                  ? 'services_milestone_escrow'
                  : 'physical_goods'}
              </div>
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-[-0.03em] mt-1">
                {dealLink.title}
              </h1>
              {dealLink.specs && (
                <p className="text-xs text-[#4B5563] dark:text-slate-400 mt-1">
                  {dealLink.specs}
                </p>
              )}
            </div>
            <div className="text-left sm:text-right shrink-0">
              <div className="font-mono text-[10px] text-[#4B5563] dark:text-slate-400 uppercase">
                TOTAL DEAL PAYABLE
              </div>
              <div className="font-mono text-2xl font-extrabold tabular-nums">
                {fmt(breakdown.totalPayableByBuyer)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-[#E5E7EB] dark:border-[#262938]">
            {ORDERED_DEAL_STATES.map((st, idx) => {
              const currentIdx =
                dealLink.status === 'DISPUTE_HOLD'
                  ? 2
                  : ORDERED_DEAL_STATES.findIndex((s) => s.key === dealLink.status);
              const isDone = idx < currentIdx || dealLink.status === 'SETTLED_RELEASED';
              const isCurrent = idx === currentIdx && dealLink.status !== 'SETTLED_RELEASED';
              return (
                <div key={st.key} className="space-y-1.5">
                  <div
                    className={`h-1.5 rounded-full ${
                      dealLink.status === 'DISPUTE_HOLD' && idx === 2
                        ? 'bg-[#E11D48]'
                        : isDone
                        ? 'bg-[#10B981]'
                        : isCurrent
                        ? 'bg-[#4635F5]'
                        : 'bg-[#E5E7EB] dark:bg-[#262938]'
                    }`}
                  />
                  <div className="font-mono text-[11px] font-bold">
                    {dealLink.status === 'DISPUTE_HOLD' && idx === 2
                      ? '3. Dispute Hold'
                      : st.label}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* STATE 1: AWAITING_FUNDING */}
        {dealLink.status === 'AWAITING_FUNDING' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <section className="lg:col-span-7 bg-white dark:bg-[#151823] rounded-[20px] border border-[#E5E7EB] dark:border-[#262938] p-6 space-y-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold tracking-tight">
                  Choose Payment Method &amp; Fund Deal
                </h2>
                <span className="font-mono text-[11px] font-bold text-[#4635F5] dark:text-[#818CF8] tabular-nums">
                  Expires {formatCountdownMmSs(fundingCountdown)}
                </span>
              </div>

              {dealLink.allowDirectPayment && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setCheckoutType('escrow')}
                    className={`p-3.5 rounded-2xl border text-left cursor-pointer transition ${
                      checkoutType === 'escrow'
                        ? 'border-[#4635F5] bg-[#EEF0FF]/70 dark:bg-[#4635F5]/15'
                        : 'border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015]'
                    }`}
                  >
                    <div className="font-bold text-xs flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-[#4635F5] dark:text-[#818CF8]" />
                      <span>Pay with Mbite Escrow (Protected)</span>
                    </div>
                    <div className="text-[11px] text-[#4B5563] dark:text-slate-400 mt-1">
                      {dealLink.inspectionWindowHours}h inspection hold · 4-digit PIN release
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCheckoutType('direct')}
                    className={`p-3.5 rounded-2xl border text-left cursor-pointer transition ${
                      checkoutType === 'direct'
                        ? 'border-[#10B981] bg-[#ECFDF5]/80 dark:bg-[#10B981]/15'
                        : 'border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015]'
                    }`}
                  >
                    <div className="font-bold text-xs flex items-center gap-1.5">
                      <Zap className="w-4 h-4 text-[#10B981]" />
                      <span>Pay Direct to Seller (Instant)</span>
                    </div>
                    <div className="text-[11px] text-[#4B5563] dark:text-slate-400 mt-1">
                      Routes straight to {vendor.storeName}&apos;s gateway
                    </div>
                  </button>
                </div>
              )}

              {/* Buyer Contact Inputs */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block font-semibold mb-1">Full Name</label>
                  <input
                    type="text"
                    value={buyerNameInput}
                    onChange={(e) => setBuyerNameInput(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:outline-none focus:border-[#4635F5]"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Email</label>
                  <input
                    type="email"
                    value={buyerEmailInput}
                    onChange={(e) => setBuyerEmailInput(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:outline-none focus:border-[#4635F5]"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">WhatsApp Phone</label>
                  <input
                    type="tel"
                    value={buyerPhoneInput}
                    onChange={(e) => setBuyerPhoneInput(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:outline-none focus:border-[#4635F5]"
                  />
                </div>
              </div>

              {checkoutType === 'escrow' ? (
                <div className="space-y-4">
                  {/* Rail Selector */}
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        { id: 'monnify', label: 'NGN Dynamic NUBAN (Monnify)' },
                        { id: 'paystack', label: 'NGN Dynamic NUBAN (Paystack)' },
                        { id: 'usdc_base', label: 'USDC (Base)' },
                        { id: 'usdt_trc20', label: 'USDT (TRC-20)' },
                      ] as const
                    ).map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => setEscrowRail(r.id)}
                        className={`px-3.5 py-1.5 rounded-full font-mono text-[11px] font-bold border cursor-pointer transition-colors ${
                          escrowRail === r.id
                            ? 'bg-[#4635F5] text-white border-transparent'
                            : 'bg-[#F8F9FC] dark:bg-[#0E1015] border-[#E5E7EB] dark:border-[#262938] text-[#4B5563] dark:text-slate-400'
                        }`}
                      >
                        {r.label}
                      </button>
                    ))}
                  </div>

                  {escrowRail === 'usdc_base' || escrowRail === 'usdt_trc20' ? (
                    <div className="p-4 rounded-2xl border border-[#4635F5]/25 bg-lifi-routing-wash flex flex-col sm:flex-row items-center gap-5">
                      <MbiteQrCodeBox
                        payload={dynamicEscrowAccount.cryptoAddress || dealLink.dealCode}
                        size={128}
                        label={`Escrow deposit QR for ${dealLink.dealCode}`}
                      />
                      <div className="flex-1 min-w-0 space-y-2 text-xs">
                        <div className="font-mono text-[10px] font-bold uppercase text-[#4635F5] dark:text-[#818CF8]">
                          {escrowRail === 'usdc_base'
                            ? '//usdc_base_escrow_deposit'
                            : '//usdt_trc20_escrow_deposit'}
                        </div>
                        <div className="font-mono font-bold text-lg tabular-nums">
                          {fmt(breakdown.totalPayableByBuyer)}
                        </div>
                        <div className="p-2.5 rounded-xl bg-white dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938] flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] truncate">
                            {dynamicEscrowAccount.cryptoAddress}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              copyText('crypto', dynamicEscrowAccount.cryptoAddress || '')
                            }
                            className="p-1.5 rounded-lg bg-[#F8F9FC] dark:bg-[#151823] cursor-pointer shrink-0"
                          >
                            {copiedKey === 'crypto' ? (
                              <Check className="w-3.5 h-3.5 text-[#10B981]" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                        <div className="font-mono text-[10px] text-[#4B5563] dark:text-slate-400">
                          Deal Ref: {dealLink.dealCode}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="p-4 rounded-2xl border border-[#4635F5]/25 bg-lifi-routing-wash space-y-3 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[10px] font-bold uppercase text-[#4635F5] dark:text-[#818CF8]">
                          //dynamic_nuban · virtual_escrow
                        </span>
                        <span className="font-mono text-[11px] font-bold">
                          {dynamicEscrowAccount.bankName}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-white dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938]">
                        <div>
                          <div className="font-mono text-[10px] text-[#4B5563] dark:text-slate-400">
                            {dynamicEscrowAccount.accountName}
                          </div>
                          <div className="font-mono text-2xl font-extrabold tracking-wider tabular-nums">
                            {dynamicEscrowAccount.accountNumber}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            copyText('nuban', dynamicEscrowAccount.accountNumber)
                          }
                          className="px-3.5 py-2 rounded-full bg-[#0E1015] dark:bg-white text-white dark:text-[#0E1015] font-mono text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          {copiedKey === 'nuban' ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-[#10B981]" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>1-Tap Copy</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    data-testid="deal-room-simulate-inflow-btn"
                    onClick={handleSimulateInflow}
                    className="w-full py-3 px-5 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <Lock className="w-4 h-4" />
                    <span>Verify / Simulate Payment Inflow ({fmt(breakdown.totalPayableByBuyer)})</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {directGateways.map((gw) => (
                      <button
                        key={gw.id}
                        type="button"
                        onClick={() => setSelectedDirectGateway(gw.id)}
                        className={`p-3 rounded-2xl border text-left cursor-pointer ${
                          selectedDirectGateway === gw.id
                            ? 'border-[#10B981] bg-[#ECFDF5]/80 dark:bg-[#10B981]/15'
                            : 'border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015]'
                        }`}
                      >
                        <div className="font-bold text-xs">{gw.label}</div>
                        <div className="text-[11px] text-[#4B5563] dark:text-slate-400">{gw.railSummary}</div>
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={handleDirectInstantComplete}
                    className="w-full py-3 px-5 rounded-full bg-[#10B981] hover:bg-[#059669] text-white text-xs font-bold cursor-pointer transition-colors"
                  >
                    Pay {fmt(breakdown.netMerchandiseAmount + breakdown.deliveryFee)} Direct Now
                  </button>
                </div>
              )}
            </section>

            {/* Fee Breakdown Card */}
            <aside className="lg:col-span-5 bg-white dark:bg-[#151823] rounded-[20px] border border-[#E5E7EB] dark:border-[#262938] p-6 space-y-4 text-xs">
              <div className="font-mono text-[11px] font-semibold text-[#4635F5] dark:text-[#818CF8]">
                //escrow_breakdown
              </div>
              <h3 className="font-bold text-sm">Escrow Terms &amp; Breakdown</h3>
              <div className="space-y-2 font-mono text-[11px]">
                <div className="flex justify-between">
                  <span className="text-[#4B5563] dark:text-slate-400">Item Principal</span>
                  <span className="tabular-nums font-semibold">{fmt(dealLink.amount)}</span>
                </div>
                {dealLink.category === 'physical' && (
                  <div className="flex justify-between">
                    <span className="text-[#4B5563] dark:text-slate-400">Delivery Fee</span>
                    <span className="tabular-nums font-semibold">{fmt(dealLink.deliveryFee)}</span>
                  </div>
                )}
                <div className="flex justify-between text-[#4635F5] dark:text-[#818CF8]">
                  <span>Escrow Protection ({dealLink.feeSplitMode})</span>
                  <span className="tabular-nums font-semibold">+{fmt(breakdown.buyerFeeShare)}</span>
                </div>
                <div className="flex justify-between pt-2 border-t border-[#E5E7EB] dark:border-[#262938] font-bold text-sm">
                  <span>Exact Transfer Amount</span>
                  <span className="tabular-nums">{fmt(breakdown.totalPayableByBuyer)}</span>
                </div>
              </div>
            </aside>
          </div>
        )}

        {/* STATE 2: FUNDS_LOCKED_AWAITING_DISPATCH */}
        {dealLink.status === 'FUNDS_LOCKED_AWAITING_DISPATCH' && (
          <section className="bg-white dark:bg-[#151823] rounded-[20px] border border-[#4635F5]/30 p-6 space-y-5">
            <div className="p-4 rounded-2xl bg-lifi-routing-wash border border-[#4635F5]/25 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Lock className="w-5 h-5 text-[#4635F5] dark:text-[#818CF8] shrink-0" />
                <div>
                  <div className="font-mono text-[11px] font-bold uppercase text-[#4635F5] dark:text-[#818CF8]">
                    FUNDS SECURED IN ESCROW · {fmt(breakdown.netMerchantSettlement)} HELD
                  </div>
                  <p className="text-xs text-[#4B5563] dark:text-slate-300 mt-0.5">
                    {dealLink.category === 'physical'
                      ? 'Seller must upload Pre-Shipment Proof (item photo, sealed parcel, optional IMEI/serial, courier waybill) to begin the inspection countdown.'
                      : 'Seller must upload deliverables into the Encrypted Pre-Delivery Vault so the buyer can inspect hash & watermarked preview.'}
                  </p>
                </div>
              </div>
              {perspective === 'buyer' && (
                <button
                  type="button"
                  onClick={() => setPerspective('seller')}
                  className="px-4 py-2 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  Switch to Seller Proof Upload
                </button>
              )}
            </div>

            {perspective === 'seller' ? (
              <form onSubmit={handleSubmitProofOrVault} className="space-y-4 text-xs">
                <h2 className="text-sm font-bold">
                  {dealLink.category === 'physical'
                    ? 'Upload Mandatory Pre-Shipment Proof'
                    : 'Upload Deliverable to Encrypted Pre-Delivery Vault'}
                </h2>

                {dealLink.category === 'physical' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold mb-1">Item Photo Reference *</label>
                      <input
                        type="text"
                        required
                        value={itemPhotoName}
                        onChange={(e) => setItemPhotoName(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Sealed Package Photo *</label>
                      <input
                        type="text"
                        required
                        value={sealedPhotoName}
                        onChange={(e) => setSealedPhotoName(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">
                        Optional 15-Digit IMEI / Serial Number
                      </label>
                      <input
                        type="text"
                        value={imeiInput}
                        onChange={(e) => setImeiInput(e.target.value)}
                        placeholder="e.g. 358912045678901"
                        className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Courier &amp; Waybill Ref *</label>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={courierInput}
                          onChange={(e) => setCourierInput(e.target.value)}
                          placeholder="Courier"
                          className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015]"
                        />
                        <input
                          type="text"
                          required
                          value={waybillInput}
                          onChange={(e) => setWaybillInput(e.target.value)}
                          placeholder="Waybill #"
                          className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] font-mono"
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold mb-1">Deliverable Archive / File Name *</label>
                      <input
                        type="text"
                        required
                        value={vaultFileName}
                        onChange={(e) => setVaultFileName(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Package Size</label>
                      <input
                        type="text"
                        value={vaultFileSize}
                        onChange={(e) => setVaultFileSize(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] font-mono"
                      />
                    </div>
                  </div>
                )}

                {proofError && (
                  <div className="p-2.5 rounded-xl bg-[#E11D48]/10 border border-[#E11D48]/30 text-[#E11D48] font-medium">
                    {proofError}
                  </div>
                )}

                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white font-bold inline-flex items-center gap-2 cursor-pointer transition-colors"
                >
                  <Upload className="w-4 h-4 text-[#10B981]" />
                  <span>
                    {dealLink.category === 'physical'
                      ? 'Submit Pre-Shipment Proof & Dispatch'
                      : 'Lock Deliverable in Pre-Delivery Vault'}
                  </span>
                </button>
              </form>
            ) : (
              <div className="p-4 rounded-2xl bg-[#F8F9FC] dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938] text-xs text-[#4B5563] dark:text-slate-400">
                Awaiting seller dispatch proof or digital vault upload from {vendor.storeName}.
              </div>
            )}
          </section>
        )}

        {/* STATE 3: IN_TRANSIT_&_INSPECTION */}
        {dealLink.status === 'IN_TRANSIT_&_INSPECTION' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <section className="lg:col-span-7 bg-white dark:bg-[#151823] rounded-[20px] border border-[#E5E7EB] dark:border-[#262938] p-6 space-y-5 text-xs">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[#4635F5] dark:text-[#818CF8]" />
                  <h2 className="text-sm font-bold">
                    Live Inspection Window ({dealLink.inspectionWindowHours}h)
                  </h2>
                </div>
                <span className="font-mono text-sm font-extrabold text-[#4635F5] dark:text-[#818CF8] tabular-nums">
                  {formatInspectionTimer(inspectionSecondsLeft)}
                </span>
              </div>

              {dealLink.preShipmentProof && (
                <div className="p-4 rounded-2xl bg-[#F8F9FC] dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938] space-y-1.5 font-mono text-[11px]">
                  <div className="font-bold text-[#0E1015] dark:text-white">
                    VERIFIED PRE-SHIPMENT PROOF
                  </div>
                  <div>Courier: {dealLink.preShipmentProof.courierName} · Waybill: {dealLink.preShipmentProof.waybillNumber}</div>
                  <div>Item Photo: {dealLink.preShipmentProof.itemPhotoName}</div>
                  <div>Sealed Parcel: {dealLink.preShipmentProof.sealedPhotoName}</div>
                  {dealLink.preShipmentProof.imeiOrSerial && (
                    <div className="text-[#10B981]">
                      IMEI / Serial: {dealLink.preShipmentProof.imeiOrSerial}
                    </div>
                  )}
                </div>
              )}

              {dealLink.digitalVault && (
                <div className="p-4 rounded-2xl bg-lifi-routing-wash border border-[#4635F5]/25 space-y-1.5 font-mono text-[11px]">
                  <div className="font-bold text-[#4635F5] dark:text-[#818CF8] flex items-center gap-1.5">
                    <FileCheck2 className="w-4 h-4" />
                    <span>ENCRYPTED PRE-DELIVERY VAULT (LOCKED)</span>
                  </div>
                  <div>File: {dealLink.digitalVault.fileName} ({dealLink.digitalVault.fileSizeLabel})</div>
                  <div className="truncate">Hash: {dealLink.digitalVault.fileHash}</div>
                  <div className="text-[#4B5563] dark:text-slate-400">{dealLink.digitalVault.watermarkPreview}</div>
                </div>
              )}

              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  type="button"
                  data-testid="deal-room-confirm-release-btn"
                  onClick={handleConfirmRelease}
                  className="flex-1 py-3 px-5 rounded-full bg-[#10B981] hover:bg-[#059669] text-white font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Confirm Delivery &amp; Release Funds</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDisputeModalOpen(true)}
                  className="px-4 py-3 rounded-full border border-[#E11D48]/35 text-[#E11D48] font-bold inline-flex items-center gap-1.5 cursor-pointer hover:bg-[#E11D48]/[0.05] transition-colors"
                >
                  <ShieldAlert className="w-4 h-4" />
                  <span>Open Dispute</span>
                </button>
              </div>
            </section>

            {/* Buyer Private 4-Digit Release PIN + Scannable Handover QR */}
            <aside className="lg:col-span-5 bg-[#0E1015] text-white rounded-[20px] border border-[#262938] p-6 space-y-4">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] font-bold uppercase text-slate-400 inline-flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-[#10B981]" />
                  <span>4-DIGIT RELEASE PIN</span>
                </span>
                <button
                  type="button"
                  onClick={() => setPinRevealed((prev) => !prev)}
                  className="px-3 py-1 rounded-full bg-[#151823] border border-[#262938] font-mono text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  {pinRevealed ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3 text-[#10B981]" />}
                  <span>{pinRevealed ? 'Hide' : 'Reveal'}</span>
                </button>
              </div>

              <div className="py-3 rounded-2xl bg-[#151823] border border-[#262938] text-center font-mono text-3xl font-extrabold tracking-[0.4em] pl-[0.4em] tabular-nums">
                {pinRevealed ? dealLink.releasePin || '4829' : '••••'}
              </div>

              <div className="flex flex-col items-center gap-2 pt-1">
                <MbiteQrCodeBox
                  payload={handoverQrPayload}
                  size={120}
                  label={`Handover QR for ${dealLink.dealCode}`}
                />
                <span className="font-mono text-[10px] text-slate-400">
                  Scannable Handover QR · {dealLink.dealCode}
                </span>
              </div>
            </aside>
          </div>
        )}

        {/* STATE 4: DISPUTE_HOLD */}
        {dealLink.status === 'DISPUTE_HOLD' && (
          <section className="bg-white dark:bg-[#151823] rounded-[20px] border border-[#E11D48]/35 p-6 space-y-5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[#E11D48]">
                <ShieldAlert className="w-5 h-5" />
                <h2 className="text-base font-bold">
                  Dispute Hold · Structured Evidence &amp; Split Settlement
                </h2>
              </div>
              <span className="font-mono text-[11px] font-bold text-[#E11D48]">
                VAULT FROZEN
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-2xl bg-[#F8F9FC] dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938] space-y-1.5">
                <div className="font-mono text-[10px] font-bold uppercase text-[#4635F5] dark:text-[#818CF8]">
                  SELLER PRE-SHIPMENT PROOF
                </div>
                {dealLink.preShipmentProof ? (
                  <>
                    <div className="font-semibold">Item: {dealLink.preShipmentProof.itemPhotoName}</div>
                    <div>Sealed: {dealLink.preShipmentProof.sealedPhotoName}</div>
                    <div>Waybill: {dealLink.preShipmentProof.waybillNumber}</div>
                  </>
                ) : dealLink.digitalVault ? (
                  <>
                    <div className="font-semibold">{dealLink.digitalVault.fileName}</div>
                    <div className="font-mono text-[10px] truncate">{dealLink.digitalVault.fileHash}</div>
                  </>
                ) : (
                  <div className="text-[#4B5563] dark:text-slate-400">No pre-shipment proof uploaded.</div>
                )}
              </div>

              <div className="p-4 rounded-2xl bg-[#E11D48]/[0.05] border border-[#E11D48]/25 space-y-1.5">
                <div className="font-mono text-[10px] font-bold uppercase text-[#E11D48]">
                  BUYER DISPUTE EVIDENCE
                </div>
                <div className="font-semibold">{dealLink.disputeEvidence?.reason}</div>
                <p>{dealLink.disputeEvidence?.buyerNote}</p>
                {dealLink.disputeEvidence?.buyerAttachment && (
                  <div className="font-mono text-[10px]">
                    Attachment: {dealLink.disputeEvidence.buyerAttachment}
                  </div>
                )}
              </div>
            </div>

            {/* Partial Refund / Split-Settlement Slider */}
            <div className="p-4 rounded-2xl bg-[#F8F9FC] dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938] space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-bold inline-flex items-center gap-1.5">
                  <SlidersHorizontal className="w-4 h-4 text-[#4635F5] dark:text-[#818CF8]" />
                  <span>Partial Refund / Split-Settlement Slider</span>
                </span>
                <span className="font-mono text-[11px] font-bold tabular-nums">
                  Buyer {splitCalc.buyerRefundPercent}% / Seller {splitCalc.sellerReleasePercent}%
                </span>
              </div>

              <input
                type="range"
                min={0}
                max={100}
                step={5}
                aria-label="Partial refund split settlement slider"
                value={splitRefundPercent}
                onChange={(e) => setSplitRefundPercent(Number(e.target.value))}
                className="w-full accent-[#4635F5] cursor-pointer"
              />

              <div className="grid grid-cols-2 gap-3 font-mono text-[11px]">
                <div className="p-3 rounded-xl bg-white dark:bg-[#151823] border border-[#E5E7EB] dark:border-[#262938]">
                  <div className="text-[#4B5563] dark:text-slate-400">Buyer Refund</div>
                  <div className="text-base font-extrabold text-[#4635F5] dark:text-[#818CF8] tabular-nums">
                    {fmt(splitCalc.buyerRefundAmount)}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-white dark:bg-[#151823] border border-[#E5E7EB] dark:border-[#262938]">
                  <div className="text-[#4B5563] dark:text-slate-400">Seller Payout</div>
                  <div className="text-base font-extrabold text-[#10B981] tabular-nums">
                    {fmt(splitCalc.sellerReleaseAmount)}
                  </div>
                </div>
              </div>

              <input
                type="text"
                value={splitNotes}
                onChange={(e) => setSplitNotes(e.target.value)}
                placeholder="Arbitration resolution notes..."
                className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823]"
              />

              <button
                type="button"
                onClick={handleResolveSplitSettlement}
                className="px-5 py-2.5 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white font-bold cursor-pointer transition-colors"
              >
                Settle Split Payout ({fmt(splitCalc.buyerRefundAmount)} / {fmt(splitCalc.sellerReleaseAmount)})
              </button>
            </div>
          </section>
        )}

        {/* STATE 5: SETTLED_RELEASED */}
        {dealLink.status === 'SETTLED_RELEASED' && (
          <section
            data-testid="deal-room-settled-receipt"
            className="bg-white dark:bg-[#151823] rounded-[20px] border border-[#10B981]/35 p-6 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[#10B981]">
                <CheckCircle2 className="w-5 h-5" />
                <h2 className="text-base font-bold text-[#0E1015] dark:text-white">
                  Settled &amp; Payout Released
                </h2>
              </div>
              <span className="font-mono text-[11px] font-bold text-[#10B981]">
                SETTLED_RELEASED
              </span>
            </div>

            <div className="p-4 rounded-2xl bg-[#ECFDF5] dark:bg-[#10B981]/10 border border-[#10B981]/25 space-y-1.5 font-mono text-[11px]">
              <div className="text-[10px] uppercase text-[#4B5563] dark:text-slate-400">Verified Payout Destination</div>
              <div className="font-bold text-sm text-[#0E1015] dark:text-white">
                {dealLink.payoutDestinationSummary || verifiedDest.summary}
              </div>
              <div className="text-[#059669] dark:text-[#10B981]">
                Transfer Ref: {dealLink.payoutTransferRef || `NIBSS-SET-${dealLink.dealCode}`}
              </div>
              {dealLink.splitSettlement && (
                <div className="pt-2 border-t border-[#10B981]/20">
                  Split Settlement: Buyer Refunded {fmt(dealLink.splitSettlement.buyerRefundAmount)} · Seller Paid {fmt(dealLink.splitSettlement.sellerReleaseAmount)}
                </div>
              )}
            </div>

            {dealLink.digitalVault?.unlockedDownloadUrl && (
              <div className="p-4 rounded-2xl bg-[#F8F9FC] dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938] flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="font-bold">{dealLink.digitalVault.fileName}</div>
                  <div className="font-mono text-[10px] text-[#10B981]">
                    Unlocked Watermarked Download · Valid {dealLink.inspectionWindowHours}h
                  </div>
                </div>
                <a
                  href={dealLink.digitalVault.unlockedDownloadUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-5 py-2.5 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white font-bold inline-flex items-center gap-1.5 transition-colors"
                >
                  <Download className="w-3.5 h-3.5 text-[#10B981]" />
                  <span>Download Deliverable</span>
                </a>
              </div>
            )}
          </section>
        )}
      </main>

      {/* Dispute Modal */}
      {disputeModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-[#0E1015]/50 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleOpenDispute}
            className="bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] max-w-md w-full p-6 space-y-4 text-xs shadow-2xl"
          >
            <h3 className="text-sm font-bold text-[#E11D48]">Open Escrow Dispute</h3>
            <div>
              <label className="block font-semibold mb-1">Reason</label>
              <input
                type="text"
                value={disputeReason}
                onChange={(e) => setDisputeReason(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015]"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Buyer Evidence Explanation *</label>
              <textarea
                rows={3}
                required
                value={disputeNote}
                onChange={(e) => setDisputeNote(e.target.value)}
                placeholder="Explain discrepancy vs pre-shipment proof..."
                className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015]"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Evidence Photo / Video Ref</label>
              <input
                type="text"
                value={disputeAttachment}
                onChange={(e) => setDisputeAttachment(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] font-mono"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDisputeModalOpen(false)}
                className="px-4 py-2 rounded-full border border-[#E5E7EB] dark:border-[#262938] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-full bg-[#E11D48] text-white font-bold cursor-pointer"
              >
                Freeze Escrow &amp; Submit
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
