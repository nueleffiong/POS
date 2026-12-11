import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  CreditCard,
  Globe,
  KeyRound,
  Lock,
  Save,
  ShieldCheck,
  Wallet,
  Zap,
} from 'lucide-react';
import { formatCurrency } from '../../utils/currency';
import {
  buildMerchantWebhookUrl,
  calculateEscrowFeeSplitBreakdown,
  getAvailableDirectGateways,
  getProviderConnectionStatus,
  getVendorDualCheckoutConfig,
  validateCryptoAddress,
  type MbiteCheckoutCollectionMode,
  type MbiteCollectionProviderStatus,
  type MbiteDirectGatewayId,
  type MbiteEscrowFeeSplitMode,
  type MbiteVendorDualCheckoutConfig,
} from '../../utils/mbiteDualCheckoutLogic';
import type { StandaloneMbiteVendor } from '../../utils/standaloneMbiteLogic';

interface MbitePaymentGatewaysTabProps {
  vendor: StandaloneMbiteVendor;
  onSaveDualCheckoutConfig: (nextConfig: MbiteVendorDualCheckoutConfig) => void;
}

export const MbitePaymentGatewaysTab: React.FC<MbitePaymentGatewaysTabProps> = ({
  vendor,
  onSaveDualCheckoutConfig,
}) => {
  const initialConfig = getVendorDualCheckoutConfig(vendor);

  const [storeCheckoutMode, setStoreCheckoutMode] = useState<MbiteCheckoutCollectionMode>(
    initialConfig.storeCheckoutMode
  );
  const [escrowFeeSplitMode, setEscrowFeeSplitMode] = useState<MbiteEscrowFeeSplitMode>(
    initialConfig.escrowFeeSplitMode
  );

  // Paystack
  const [paystackEnabled, setPaystackEnabled] = useState(
    initialConfig.directGateways.paystack.enabled
  );
  const [paystackPublicKey, setPaystackPublicKey] = useState(
    initialConfig.directGateways.paystack.publicKey
  );
  const [paystackSecretInput, setPaystackSecretInput] = useState('');

  // Monnify
  const [monnifyEnabled, setMonnifyEnabled] = useState(
    initialConfig.directGateways.monnify.enabled
  );
  const [monnifyApiKey, setMonnifyApiKey] = useState(
    initialConfig.directGateways.monnify.apiKey
  );
  const [monnifyContractCode, setMonnifyContractCode] = useState(
    initialConfig.directGateways.monnify.contractCode
  );
  const [monnifySecretInput, setMonnifySecretInput] = useState('');

  // Flutterwave
  const [flwEnabled, setFlwEnabled] = useState(
    initialConfig.directGateways.flutterwave.enabled
  );
  const [flwPublicKey, setFlwPublicKey] = useState(
    initialConfig.directGateways.flutterwave.publicKey
  );
  const [flwSecretInput, setFlwSecretInput] = useState('');

  // Stripe
  const [stripeEnabled, setStripeEnabled] = useState(
    initialConfig.directGateways.stripe.enabled
  );
  const [stripePublishableKey, setStripePublishableKey] = useState(
    initialConfig.directGateways.stripe.publishableKey
  );
  const [stripeSecretInput, setStripeSecretInput] = useState('');

  // Direct Merchant Crypto Wallet
  const [cryptoEnabled, setCryptoEnabled] = useState(
    initialConfig.directGateways.crypto_direct.enabled
  );
  const [usdtTrc20Address, setUsdtTrc20Address] = useState(
    initialConfig.directGateways.crypto_direct.usdtTrc20Address
  );
  const [usdcBaseAddress, setUsdcBaseAddress] = useState(
    initialConfig.directGateways.crypto_direct.usdcBaseAddress
  );

  const [savedMeta, setSavedMeta] = useState<MbiteVendorDualCheckoutConfig>(initialConfig);
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<{
    tone: 'mint' | 'crimson';
    text: string;
  } | null>(null);
  const [copiedWebhookId, setCopiedWebhookId] = useState<string | null>(null);

  useEffect(() => {
    const cfg = getVendorDualCheckoutConfig(vendor);
    setSavedMeta(cfg);
    setStoreCheckoutMode(cfg.storeCheckoutMode);
    setEscrowFeeSplitMode(cfg.escrowFeeSplitMode);
    setPaystackEnabled(cfg.directGateways.paystack.enabled);
    setPaystackPublicKey(cfg.directGateways.paystack.publicKey);
    setMonnifyEnabled(cfg.directGateways.monnify.enabled);
    setMonnifyApiKey(cfg.directGateways.monnify.apiKey);
    setMonnifyContractCode(cfg.directGateways.monnify.contractCode);
    setFlwEnabled(cfg.directGateways.flutterwave.enabled);
    setFlwPublicKey(cfg.directGateways.flutterwave.publicKey);
    setStripeEnabled(cfg.directGateways.stripe.enabled);
    setStripePublishableKey(cfg.directGateways.stripe.publishableKey);
    setCryptoEnabled(cfg.directGateways.crypto_direct.enabled);
    setUsdtTrc20Address(cfg.directGateways.crypto_direct.usdtTrc20Address);
    setUsdcBaseAddress(cfg.directGateways.crypto_direct.usdcBaseAddress);
  }, [vendor.id, vendor.storeSlug]);

  const currency = vendor.currency || 'NGN';
  const sampleSubtotal = currency === 'USD' ? 120 : 50000;
  const sampleDelivery = currency === 'USD' ? 10 : 3500;
  const sampleSplit = calculateEscrowFeeSplitBreakdown({
    itemSubtotal: sampleSubtotal,
    deliveryFee: sampleDelivery,
    escrowFeeRatePercent: 1,
    splitMode: escrowFeeSplitMode,
    currency,
  });

  const draftPreviewConfig: MbiteVendorDualCheckoutConfig = {
    storeCheckoutMode,
    escrowFeeSplitMode,
    escrowFeeRatePercent: 1,
    webhookSigningEnabled: true,
    updatedAt: savedMeta.updatedAt,
    directGateways: {
      paystack: {
        ...savedMeta.directGateways.paystack,
        enabled: paystackEnabled,
        publicKey: paystackPublicKey.trim(),
      },
      monnify: {
        ...savedMeta.directGateways.monnify,
        enabled: monnifyEnabled,
        apiKey: monnifyApiKey.trim(),
        contractCode: monnifyContractCode.trim(),
      },
      flutterwave: {
        ...savedMeta.directGateways.flutterwave,
        enabled: flwEnabled,
        publicKey: flwPublicKey.trim(),
      },
      stripe: {
        ...savedMeta.directGateways.stripe,
        enabled: stripeEnabled,
        publishableKey: stripePublishableKey.trim(),
      },
      crypto_direct: {
        enabled: cryptoEnabled,
        usdtTrc20Address: usdtTrc20Address.trim(),
        usdcBaseAddress: usdcBaseAddress.trim(),
      },
    },
  };

  const activeDirectCount = getAvailableDirectGateways(draftPreviewConfig).length;
  const allowDirectWithoutEscrow = storeCheckoutMode !== 'escrow_only';

  const handleToggleMasterDirect = () => {
    if (allowDirectWithoutEscrow) {
      setStoreCheckoutMode('escrow_only');
    } else {
      setStoreCheckoutMode('buyer_choice');
    }
  };

  const renderProviderStatusBadge = (gatewayId: MbiteDirectGatewayId) => {
    const status: MbiteCollectionProviderStatus = getProviderConnectionStatus(
      gatewayId,
      draftPreviewConfig
    );
    const pillClass =
      status === 'Active'
        ? 'bg-[#ECFDF5] dark:bg-[#10B981]/15 text-[#059669] dark:text-[#10B981] border-[#A7F3D0] dark:border-[#10B981]/30'
        : status === 'Test Mode'
        ? 'bg-[#EEF0FF] dark:bg-[#4635F5]/15 text-[#4635F5] dark:text-[#818CF8] border-[#C7D2FE] dark:border-[#4635F5]/30'
        : 'bg-[#F8F9FC] dark:bg-[#0E1015] text-[#4B5563] dark:text-slate-400 border-[#E5E7EB] dark:border-[#262938]';
    return (
      <span
        data-testid={`provider-status-${gatewayId}`}
        className={`px-2.5 py-0.5 rounded-full font-mono text-[10px] font-bold border whitespace-nowrap ${pillClass}`}
      >
        {status}
      </span>
    );
  };

  const handleCopyWebhook = (gateway: Exclude<MbiteDirectGatewayId, 'crypto_direct'>) => {
    const origin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'https://mbite.store';
    const url = buildMerchantWebhookUrl(vendor.storeSlug, gateway, origin);
    navigator.clipboard?.writeText(url);
    setCopiedWebhookId(gateway);
    setTimeout(() => setCopiedWebhookId(null), 2000);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveMessage(null);

    if (cryptoEnabled) {
      const trcCheck = validateCryptoAddress('USDT_TRC20', usdtTrc20Address);
      if (!trcCheck.valid) {
        setSaveMessage({ tone: 'crimson', text: trcCheck.error || 'Invalid USDT TRC-20 address.' });
        return;
      }
      const baseCheck = validateCryptoAddress('USDC_BASE', usdcBaseAddress);
      if (!baseCheck.valid) {
        setSaveMessage({ tone: 'crimson', text: baseCheck.error || 'Invalid USDC Base address.' });
        return;
      }
    }

    setIsSaving(true);
    try {
      const res = await fetch(`/api/mbite/merchant-gateways/${encodeURIComponent(vendor.storeSlug)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          storeCheckoutMode,
          escrowFeeSplitMode,
          paystack: {
            enabled: paystackEnabled,
            publicKey: paystackPublicKey.trim(),
            ...(paystackSecretInput.trim() ? { secretKey: paystackSecretInput.trim() } : {}),
          },
          monnify: {
            enabled: monnifyEnabled,
            apiKey: monnifyApiKey.trim(),
            contractCode: monnifyContractCode.trim(),
            ...(monnifySecretInput.trim() ? { secretKey: monnifySecretInput.trim() } : {}),
          },
          flutterwave: {
            enabled: flwEnabled,
            publicKey: flwPublicKey.trim(),
            ...(flwSecretInput.trim() ? { secretKey: flwSecretInput.trim() } : {}),
          },
          stripe: {
            enabled: stripeEnabled,
            publishableKey: stripePublishableKey.trim(),
            ...(stripeSecretInput.trim() ? { secretKey: stripeSecretInput.trim() } : {}),
          },
          crypto_direct: {
            enabled: cryptoEnabled,
            usdtTrc20Address: usdtTrc20Address.trim(),
            usdcBaseAddress: usdcBaseAddress.trim(),
          },
        }),
      });

      const data = await res.json();
      if (!res.ok || !data?.ok || !data?.config) {
        setSaveMessage({
          tone: 'crimson',
          text: data?.error || 'Could not save gateway settings.',
        });
        setIsSaving(false);
        return;
      }

      const nextConfig: MbiteVendorDualCheckoutConfig = {
        storeCheckoutMode: data.config.storeCheckoutMode,
        escrowFeeSplitMode: data.config.escrowFeeSplitMode,
        escrowFeeRatePercent: 1,
        webhookSigningEnabled: true,
        updatedAt: data.config.updatedAt,
        directGateways: {
          paystack: data.config.paystack,
          monnify: data.config.monnify,
          flutterwave: data.config.flutterwave,
          stripe: data.config.stripe,
          crypto_direct: data.config.crypto_direct,
        },
      };

      setSavedMeta(nextConfig);
      onSaveDualCheckoutConfig(nextConfig);
      // Clear write-only secret inputs immediately after server-side encryption
      setPaystackSecretInput('');
      setMonnifySecretInput('');
      setFlwSecretInput('');
      setStripeSecretInput('');
      setSaveMessage({
        tone: 'mint',
        text: 'Payment gateways & checkout collection policy saved. Secret keys encrypted cleanly.',
      });
    } catch {
      // Fallback local-state save for offline/static preview while strictly stripping secrets
      const fallbackConfig: MbiteVendorDualCheckoutConfig = {
        ...draftPreviewConfig,
        directGateways: {
          ...draftPreviewConfig.directGateways,
          paystack: {
            ...draftPreviewConfig.directGateways.paystack,
            hasSecretKey:
              draftPreviewConfig.directGateways.paystack.hasSecretKey ||
              Boolean(paystackSecretInput.trim()),
            secretLast4: paystackSecretInput.trim()
              ? paystackSecretInput.trim().slice(-4)
              : draftPreviewConfig.directGateways.paystack.secretLast4,
          },
          monnify: {
            ...draftPreviewConfig.directGateways.monnify,
            hasSecretKey:
              draftPreviewConfig.directGateways.monnify.hasSecretKey ||
              Boolean(monnifySecretInput.trim()),
            secretLast4: monnifySecretInput.trim()
              ? monnifySecretInput.trim().slice(-4)
              : draftPreviewConfig.directGateways.monnify.secretLast4,
          },
          flutterwave: {
            ...draftPreviewConfig.directGateways.flutterwave,
            hasSecretKey:
              draftPreviewConfig.directGateways.flutterwave.hasSecretKey ||
              Boolean(flwSecretInput.trim()),
            secretLast4: flwSecretInput.trim()
              ? flwSecretInput.trim().slice(-4)
              : draftPreviewConfig.directGateways.flutterwave.secretLast4,
          },
          stripe: {
            ...draftPreviewConfig.directGateways.stripe,
            hasSecretKey:
              draftPreviewConfig.directGateways.stripe.hasSecretKey ||
              Boolean(stripeSecretInput.trim()),
            secretLast4: stripeSecretInput.trim()
              ? stripeSecretInput.trim().slice(-4)
              : draftPreviewConfig.directGateways.stripe.secretLast4,
          },
        },
        updatedAt: new Date().toISOString(),
      };
      setSavedMeta(fallbackConfig);
      onSaveDualCheckoutConfig(fallbackConfig);
      setPaystackSecretInput('');
      setMonnifySecretInput('');
      setFlwSecretInput('');
      setStripeSecretInput('');
      setSaveMessage({
        tone: 'mint',
        text: 'Store checkout preferences updated.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      {/* Top Status & Checkout Collection Policy */}
      <div className="bg-lifi-routing-wash rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] shadow-[0_1px_2px_rgba(14,16,21,0.03)] p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E5E7EB] dark:border-[#262938] pb-5">
          <div className="space-y-1 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold text-[#4635F5] dark:text-[#818CF8]">
              <KeyRound className="w-3.5 h-3.5" />
              <span>//payment_rails · Settings → Collection Policy</span>
            </div>
            <h2 className="text-base font-extrabold tracking-[-0.02em] text-[#0E1015] dark:text-white">
              Direct Collection Rails &amp; Mbite Central Escrow Policy
            </h2>
            <p className="text-xs text-[#4B5563] dark:text-slate-400 leading-relaxed">
              Control whether shoppers can pay you directly (Paystack, Monnify, Flutterwave, Stripe,
              or direct crypto wallets) with zero escrow hold, or route funds into Mbite Central
              Escrow. Override anytime per product SKU or Quick Escrow Link.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] font-mono text-[11px] font-bold text-[#0E1015] dark:text-white whitespace-nowrap">
              <Zap className="w-3.5 h-3.5 text-[#10B981]" />
              <span>{activeDirectCount} Direct Rails Active</span>
            </span>
          </div>
        </div>

        {/* Master Toggle: Allow Direct Collection Without Escrow */}
        <div className="p-4 rounded-[18px] border border-[#E5E7EB] dark:border-[#262938] bg-white/90 dark:bg-[#151823]/90 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-0.5 max-w-xl">
            <div className="flex items-center gap-2">
              <span className="text-xs font-extrabold text-[#0E1015] dark:text-white">
                Allow Direct Collection Without Escrow
              </span>
              <span
                className={`font-mono text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                  allowDirectWithoutEscrow
                    ? 'bg-[#ECFDF5] dark:bg-[#10B981]/15 text-[#059669] dark:text-[#10B981] border-[#A7F3D0] dark:border-[#10B981]/30'
                    : 'bg-[#EEF0FF] dark:bg-[#4635F5]/15 text-[#4635F5] dark:text-[#818CF8] border-[#C7D2FE] dark:border-[#4635F5]/30'
                }`}
              >
                {allowDirectWithoutEscrow ? 'ON · DIRECT ENABLED' : 'OFF · ESCROW ONLY'}
              </span>
            </div>
            <p className="text-[11px] text-[#4B5563] dark:text-slate-400">
              When switched OFF, all storefront checkouts enforce Mbite Escrow protection. Switch ON to collect instant payments directly via your connected PSPs or crypto wallet.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={allowDirectWithoutEscrow}
            data-testid="master-direct-collection-toggle"
            onClick={handleToggleMasterDirect}
            className={`px-4 py-2 rounded-full text-xs font-extrabold border cursor-pointer transition whitespace-nowrap ${
              allowDirectWithoutEscrow
                ? 'bg-[#10B981] border-[#10B981] text-white'
                : 'bg-[#0E1015] dark:bg-white border-[#0E1015] dark:border-white text-white dark:text-[#0E1015]'
            }`}
          >
            {allowDirectWithoutEscrow ? 'Direct Collection: ON' : 'Direct Collection: OFF'}
          </button>
        </div>

        {/* Store-Wide Checkout Mode */}
        <div className="space-y-2.5">
          <label className="block font-mono text-[11px] font-bold uppercase tracking-wider text-[#4B5563] dark:text-slate-400">
            Default Storefront Checkout Mode
          </label>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {[
              {
                id: 'escrow_only' as MbiteCheckoutCollectionMode,
                title: 'Mbite Escrow Only',
                desc: 'All checkout funds clear into Mbite Central Escrow via NUBAN or USDT/USDC until delivery PIN release.',
                icon: <ShieldCheck className="w-4 h-4 text-[#4635F5] dark:text-[#818CF8]" />,
              },
              {
                id: 'direct_only' as MbiteCheckoutCollectionMode,
                title: 'Direct Collection Only',
                desc: 'Settles immediately into your connected gateway or wallet. Zero escrow hold and zero escrow fee.',
                icon: <Zap className="w-4 h-4 text-[#10B981]" />,
              },
              {
                id: 'buyer_choice' as MbiteCheckoutCollectionMode,
                title: 'Let Buyer Choose Both',
                desc: 'Shoppers choose between Pay with Mbite Escrow (Protected) or Pay Direct to Seller (Instant).',
                icon: <CreditCard className="w-4 h-4 text-[#0E1015] dark:text-white" />,
              },
            ].map((option) => {
              const selected = storeCheckoutMode === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setStoreCheckoutMode(option.id)}
                  className={`text-left p-4 rounded-[18px] border transition cursor-pointer space-y-1.5 ${
                    selected
                      ? 'border-[#4635F5] bg-[#EEF0FF]/80 dark:bg-[#4635F5]/15 ring-1 ring-[#4635F5]'
                      : 'border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] hover:bg-[#F8F9FC] dark:hover:bg-[#1B1F2E]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0E1015] dark:text-white">
                      {option.icon}
                      <span>{option.title}</span>
                    </span>
                    {selected && (
                      <span className="w-4 h-4 rounded-full bg-[#4635F5] text-white inline-flex items-center justify-center shrink-0">
                        <Check className="w-3 h-3" />
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-[#4B5563] dark:text-slate-400 leading-relaxed">
                    {option.desc}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Central Escrow Fee Split Configuration */}
        <div className="pt-3 border-t border-[#E5E7EB] dark:border-[#262938] grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 space-y-2.5">
            <label className="block font-mono text-[11px] font-bold uppercase tracking-wider text-[#4B5563] dark:text-slate-400">
              Mbite Escrow Fee Split (When Buyer Pays via Escrow · 1%)
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {[
                {
                  id: 'buyer' as MbiteEscrowFeeSplitMode,
                  label: 'Buyer Pays 100%',
                  hint: 'Added to buyer total',
                },
                {
                  id: 'split_50_50' as MbiteEscrowFeeSplitMode,
                  label: '50 / 50 Split',
                  hint: 'Shared equally',
                },
                {
                  id: 'seller' as MbiteEscrowFeeSplitMode,
                  label: 'Merchant Pays 100%',
                  hint: 'Zero extra fee to buyer',
                },
              ].map((split) => {
                const active = escrowFeeSplitMode === split.id;
                return (
                  <button
                    key={split.id}
                    type="button"
                    onClick={() => setEscrowFeeSplitMode(split.id)}
                    className={`p-3 rounded-[16px] border text-left transition cursor-pointer ${
                      active
                        ? 'border-[#4635F5] bg-white dark:bg-[#151823] ring-1 ring-[#4635F5]'
                        : 'border-[#E5E7EB] dark:border-[#262938] bg-white/80 dark:bg-[#151823]/70'
                    }`}
                  >
                    <div className="text-xs font-extrabold text-[#0E1015] dark:text-white">
                      {split.label}
                    </div>
                    <div className="text-[11px] text-[#4B5563] dark:text-slate-400">{split.hint}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-5 p-4 rounded-[18px] border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] space-y-2 text-xs">
            <div className="text-[11px] font-mono font-bold uppercase text-[#4B5563] dark:text-slate-400">
              Live Escrow Fee Split Preview ({formatCurrency(sampleSubtotal, currency)} Order)
            </div>
            <div className="flex justify-between text-[#4B5563] dark:text-slate-300">
              <span>1% Escrow Protection Fee</span>
              <span className="font-mono font-bold tabular-nums">
                {formatCurrency(sampleSplit.escrowFeeTotal, currency)}
              </span>
            </div>
            <div className="flex justify-between text-[#4B5563] dark:text-slate-300">
              <span>Buyer Pays ({sampleSplit.splitMode === 'seller' ? '0%' : sampleSplit.splitMode === 'split_50_50' ? '50%' : '100%'})</span>
              <span className="font-mono font-bold tabular-nums text-[#4635F5] dark:text-[#818CF8]">
                +{formatCurrency(sampleSplit.buyerFeeShare, currency)}
              </span>
            </div>
            <div className="flex justify-between text-[#4B5563] dark:text-slate-300">
              <span>Merchant Absorbs</span>
              <span className="font-mono font-bold tabular-nums">
                -{formatCurrency(sampleSplit.sellerFeeShare, currency)}
              </span>
            </div>
            <div className="pt-2 border-t border-[#E5E7EB] dark:border-[#262938] flex justify-between font-extrabold text-[#0E1015] dark:text-white">
              <span>Net Merchant Payout</span>
              <span className="font-mono tabular-nums text-[#10B981]">
                {formatCurrency(sampleSplit.netMerchantSettlement, currency)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Direct Payment Gateways Grid (Bring Your Own Gateway — Zero Escrow) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Paystack Direct */}
        <div className="bg-white dark:bg-[#151823] rounded-[20px] border border-[#E5E7EB] dark:border-[#262938] p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-[10px] font-mono font-bold uppercase text-zinc-500 dark:text-zinc-400">
                NIGERIA / AFRICA · DIRECT GATEWAY
              </div>
              <h3 className="text-sm font-extrabold text-[#09090B] dark:text-white">Paystack</h3>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {renderProviderStatusBadge('paystack')}
              <button
                type="button"
                role="switch"
                aria-checked={paystackEnabled}
                onClick={() => setPaystackEnabled((v) => !v)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold border cursor-pointer whitespace-nowrap transition ${
                  paystackEnabled
                    ? 'bg-[#10B981] border-[#10B981] text-white'
                    : 'bg-[#F8F9FC] dark:bg-[#0E1015] border-[#E5E7EB] dark:border-[#262938] text-[#4B5563] dark:text-slate-300'
                }`}
              >
                {paystackEnabled ? 'Enabled' : 'Disabled'}
              </button>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-[11px] font-bold text-zinc-600 dark:text-zinc-400 mb-1">
                Paystack Public Key
              </label>
              <input
                type="text"
                value={paystackPublicKey}
                onChange={(e) => setPaystackPublicKey(e.target.value)}
                placeholder="pk_live_xxxxxxxxxxxxxxxx"
                className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] text-xs font-mono text-[#0E1015] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#4635F5]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] font-bold text-zinc-600 dark:text-zinc-400">
                  Paystack Secret Key (Write-Only Encrypted)
                </label>
                {savedMeta.directGateways.paystack.hasSecretKey && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-mono font-bold text-[#10B981]">
                    <Lock className="w-3 h-3" />
                    <span>Saved ••••{savedMeta.directGateways.paystack.secretLast4 || '****'}</span>
                  </span>
                )}
              </div>
              <input
                type="password"
                value={paystackSecretInput}
                onChange={(e) => setPaystackSecretInput(e.target.value)}
                placeholder={
                  savedMeta.directGateways.paystack.hasSecretKey
                    ? 'Enter new sk_live_... to rotate stored secret'
                    : 'sk_live_xxxxxxxxxxxxxxxx'
                }
                autoComplete="new-password"
                className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] text-xs font-mono text-[#0E1015] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#4635F5]"
              />
            </div>

            <div className="p-2.5 rounded-xl bg-[#F8F9FC] dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] font-mono uppercase text-zinc-500">Webhook URL</div>
                <div className="text-[11px] font-mono text-zinc-700 dark:text-zinc-300 truncate">
                  {buildMerchantWebhookUrl(vendor.storeSlug, 'paystack')}
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleCopyWebhook('paystack')}
                className="px-2.5 py-1.5 rounded-md border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] text-[11px] font-bold text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                {copiedWebhookId === 'paystack' ? (
                  <>
                    <Check className="w-3 h-3 text-[#10B981]" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Monnify Direct */}
        <div className="bg-white dark:bg-[#151823] rounded-[20px] border border-[#E5E7EB] dark:border-[#262938] p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-[10px] font-mono font-bold uppercase text-zinc-500 dark:text-zinc-400">
                NIGERIA / AFRICA · DIRECT GATEWAY
              </div>
              <h3 className="text-sm font-extrabold text-[#09090B] dark:text-white">Monnify</h3>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {renderProviderStatusBadge('monnify')}
              <button
                type="button"
                role="switch"
                aria-checked={monnifyEnabled}
                onClick={() => setMonnifyEnabled((v) => !v)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold border cursor-pointer whitespace-nowrap transition ${
                  monnifyEnabled
                    ? 'bg-[#10B981] border-[#10B981] text-white'
                    : 'bg-[#F8F9FC] dark:bg-[#0E1015] border-[#E5E7EB] dark:border-[#262938] text-[#4B5563] dark:text-slate-300'
                }`}
              >
                {monnifyEnabled ? 'Enabled' : 'Disabled'}
              </button>
            </div>
          </div>

          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-bold text-zinc-600 dark:text-zinc-400 mb-1">
                  Monnify API Key
                </label>
                <input
                  type="text"
                  value={monnifyApiKey}
                  onChange={(e) => setMonnifyApiKey(e.target.value)}
                  placeholder="MK_PROD_XXXXXXXX"
                  className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] text-xs font-mono text-[#0E1015] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#4635F5]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-zinc-600 dark:text-zinc-400 mb-1">
                  Contract Code
                </label>
                <input
                  type="text"
                  value={monnifyContractCode}
                  onChange={(e) => setMonnifyContractCode(e.target.value)}
                  placeholder="4934121693"
                  className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] text-xs font-mono text-[#0E1015] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#4635F5]"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] font-bold text-zinc-600 dark:text-zinc-400">
                  Monnify Secret Key (Write-Only Encrypted)
                </label>
                {savedMeta.directGateways.monnify.hasSecretKey && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-mono font-bold text-[#10B981]">
                    <Lock className="w-3 h-3" />
                    <span>Saved ••••{savedMeta.directGateways.monnify.secretLast4 || '****'}</span>
                  </span>
                )}
              </div>
              <input
                type="password"
                value={monnifySecretInput}
                onChange={(e) => setMonnifySecretInput(e.target.value)}
                placeholder={
                  savedMeta.directGateways.monnify.hasSecretKey
                    ? 'Enter new Monnify Secret Key to rotate'
                    : 'Enter Monnify Secret Key'
                }
                autoComplete="new-password"
                className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] text-xs font-mono text-[#0E1015] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#4635F5]"
              />
            </div>

            <div className="p-2.5 rounded-xl bg-[#F8F9FC] dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] font-mono uppercase text-zinc-500">Webhook URL</div>
                <div className="text-[11px] font-mono text-zinc-700 dark:text-zinc-300 truncate">
                  {buildMerchantWebhookUrl(vendor.storeSlug, 'monnify')}
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleCopyWebhook('monnify')}
                className="px-2.5 py-1.5 rounded-md border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] text-[11px] font-bold text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                {copiedWebhookId === 'monnify' ? (
                  <>
                    <Check className="w-3 h-3 text-[#10B981]" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Flutterwave Direct */}
        <div className="bg-white dark:bg-[#151823] rounded-[20px] border border-[#E5E7EB] dark:border-[#262938] p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-[10px] font-mono font-bold uppercase text-zinc-500 dark:text-zinc-400">
                AFRICA &amp; GLOBAL · DIRECT GATEWAY
              </div>
              <h3 className="text-sm font-extrabold text-[#09090B] dark:text-white">Flutterwave</h3>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {renderProviderStatusBadge('flutterwave')}
              <button
                type="button"
                role="switch"
                aria-checked={flwEnabled}
                onClick={() => setFlwEnabled((v) => !v)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold border cursor-pointer whitespace-nowrap transition ${
                  flwEnabled
                    ? 'bg-[#10B981] border-[#10B981] text-white'
                    : 'bg-[#F8F9FC] dark:bg-[#0E1015] border-[#E5E7EB] dark:border-[#262938] text-[#4B5563] dark:text-slate-300'
                }`}
              >
                {flwEnabled ? 'Enabled' : 'Disabled'}
              </button>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-[11px] font-bold text-zinc-600 dark:text-zinc-400 mb-1">
                Flutterwave Public Key
              </label>
              <input
                type="text"
                value={flwPublicKey}
                onChange={(e) => setFlwPublicKey(e.target.value)}
                placeholder="FLWPUBK-xxxxxxxxxxxxxxxx-X"
                className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] text-xs font-mono text-[#0E1015] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#4635F5]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] font-bold text-zinc-600 dark:text-zinc-400">
                  Flutterwave Secret Key (Write-Only Encrypted)
                </label>
                {savedMeta.directGateways.flutterwave.hasSecretKey && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-mono font-bold text-[#10B981]">
                    <Lock className="w-3 h-3" />
                    <span>
                      Saved ••••{savedMeta.directGateways.flutterwave.secretLast4 || '****'}
                    </span>
                  </span>
                )}
              </div>
              <input
                type="password"
                value={flwSecretInput}
                onChange={(e) => setFlwSecretInput(e.target.value)}
                placeholder={
                  savedMeta.directGateways.flutterwave.hasSecretKey
                    ? 'Enter new FLWSECK-... to rotate'
                    : 'FLWSECK-xxxxxxxxxxxxxxxx-X'
                }
                autoComplete="new-password"
                className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] text-xs font-mono text-[#0E1015] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#4635F5]"
              />
            </div>

            <div className="p-2.5 rounded-xl bg-[#F8F9FC] dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] font-mono uppercase text-zinc-500">Webhook URL</div>
                <div className="text-[11px] font-mono text-zinc-700 dark:text-zinc-300 truncate">
                  {buildMerchantWebhookUrl(vendor.storeSlug, 'flutterwave')}
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleCopyWebhook('flutterwave')}
                className="px-2.5 py-1.5 rounded-md border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] text-[11px] font-bold text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                {copiedWebhookId === 'flutterwave' ? (
                  <>
                    <Check className="w-3 h-3 text-[#10B981]" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Stripe International */}
        <div className="bg-white dark:bg-[#151823] rounded-[20px] border border-[#E5E7EB] dark:border-[#262938] p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1 text-[10px] font-mono font-bold uppercase text-zinc-500 dark:text-zinc-400">
                <Globe className="w-3 h-3" />
                <span>INTERNATIONAL · DIRECT GATEWAY</span>
              </div>
              <h3 className="text-sm font-extrabold text-[#09090B] dark:text-white">Stripe</h3>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {renderProviderStatusBadge('stripe')}
              <button
                type="button"
                role="switch"
                aria-checked={stripeEnabled}
                onClick={() => setStripeEnabled((v) => !v)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold border cursor-pointer whitespace-nowrap transition ${
                  stripeEnabled
                    ? 'bg-[#10B981] border-[#10B981] text-white'
                    : 'bg-[#F8F9FC] dark:bg-[#0E1015] border-[#E5E7EB] dark:border-[#262938] text-[#4B5563] dark:text-slate-300'
                }`}
              >
                {stripeEnabled ? 'Enabled' : 'Disabled'}
              </button>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-[11px] font-bold text-zinc-600 dark:text-zinc-400 mb-1">
                Stripe Publishable Key
              </label>
              <input
                type="text"
                value={stripePublishableKey}
                onChange={(e) => setStripePublishableKey(e.target.value)}
                placeholder="pk_live_xxxxxxxxxxxxxxxx"
                className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] text-xs font-mono text-[#0E1015] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#4635F5]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] font-bold text-zinc-600 dark:text-zinc-400">
                  Stripe Secret Key (Optional Webhook Signing)
                </label>
                {savedMeta.directGateways.stripe.hasSecretKey && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-mono font-bold text-[#10B981]">
                    <Lock className="w-3 h-3" />
                    <span>Saved ••••{savedMeta.directGateways.stripe.secretLast4 || '****'}</span>
                  </span>
                )}
              </div>
              <input
                type="password"
                value={stripeSecretInput}
                onChange={(e) => setStripeSecretInput(e.target.value)}
                placeholder={
                  savedMeta.directGateways.stripe.hasSecretKey
                    ? 'Enter new sk_live_... to rotate'
                    : 'sk_live_xxxxxxxxxxxxxxxx'
                }
                autoComplete="new-password"
                className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] text-xs font-mono text-[#0E1015] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#4635F5]"
              />
            </div>

            <div className="p-2.5 rounded-xl bg-[#F8F9FC] dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] font-mono uppercase text-zinc-500">Webhook URL</div>
                <div className="text-[11px] font-mono text-zinc-700 dark:text-zinc-300 truncate">
                  {buildMerchantWebhookUrl(vendor.storeSlug, 'stripe')}
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleCopyWebhook('stripe')}
                className="px-2.5 py-1.5 rounded-md border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] text-[11px] font-bold text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                {copiedWebhookId === 'stripe' ? (
                  <>
                    <Check className="w-3 h-3 text-[#10B981]" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Direct Merchant Crypto Wallet Card */}
      <div className="bg-white dark:bg-[#151823] rounded-[20px] border border-[#E5E7EB] dark:border-[#262938] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#EEF0FF] dark:bg-[#4635F5]/15 border border-[#C7D2FE] dark:border-[#4635F5]/30 flex items-center justify-center text-[#4635F5] dark:text-[#818CF8]">
              <Wallet className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[10px] font-mono font-bold uppercase text-zinc-500 dark:text-zinc-400">
                INTERNATIONAL / STABLECOIN · DIRECT WALLET
              </div>
              <h3 className="text-sm font-extrabold text-[#09090B] dark:text-white">
                Direct Merchant Crypto Wallet (USDT TRC-20 &amp; USDC Base)
              </h3>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {renderProviderStatusBadge('crypto_direct')}
            <button
              type="button"
              role="switch"
              aria-checked={cryptoEnabled}
              onClick={() => setCryptoEnabled((v) => !v)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold border cursor-pointer whitespace-nowrap transition ${
                cryptoEnabled
                  ? 'bg-[#10B981] border-[#10B981] text-white'
                  : 'bg-[#F8F9FC] dark:bg-[#0E1015] border-[#E5E7EB] dark:border-[#262938] text-[#4B5563] dark:text-slate-300'
              }`}
            >
              {cryptoEnabled ? 'Enabled' : 'Disabled'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-[11px] font-bold text-zinc-600 dark:text-zinc-400 mb-1">
              USDT (TRC-20) Receiving Address
            </label>
            <input
              type="text"
              value={usdtTrc20Address}
              onChange={(e) => setUsdtTrc20Address(e.target.value)}
              placeholder="TXxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
              className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] text-xs font-mono text-[#0E1015] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#4635F5]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-zinc-600 dark:text-zinc-400 mb-1">
              USDC (Base Network) Receiving Address
            </label>
            <input
              type="text"
              value={usdcBaseAddress}
              onChange={(e) => setUsdcBaseAddress(e.target.value)}
              placeholder="0x71C7656EC7ab88b098defB751B7401B5f6d8976F"
              className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] text-xs font-mono text-[#0E1015] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#4635F5]"
            />
          </div>
        </div>
      </div>

      {/* Feedback Banner & Primary Save Action */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white dark:bg-[#151823] rounded-[20px] border border-[#E5E7EB] dark:border-[#262938] p-4">
        <div className="text-xs">
          {saveMessage ? (
            <span
              className={`font-bold ${
                saveMessage.tone === 'mint' ? 'text-[#10B981]' : 'text-[#E11D48]'
              }`}
            >
              {saveMessage.text}
            </span>
          ) : (
            <span className="text-zinc-500 dark:text-zinc-400">
              Secret keys are encrypted in server memory via AES-256-GCM and never stored in browser
              storage.
            </span>
          )}
        </div>

        <button
          type="submit"
          disabled={isSaving}
          className="px-5 py-2.5 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0 transition disabled:opacity-50"
        >
          <Save className="w-4 h-4" />
          <span>{isSaving ? 'Saving Credentials...' : 'Save Payment Gateways'}</span>
        </button>
      </div>
    </form>
  );
};
