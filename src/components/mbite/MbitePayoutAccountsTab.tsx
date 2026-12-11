import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  Coins,
  CreditCard,
  Globe,
  Landmark,
  Loader2,
  Search,
  ShieldCheck,
  Star,
  Trash2,
  Wallet,
} from 'lucide-react';
import {
  NIGERIAN_CBN_BANKS,
  checkSellerIdentityNameSimilarity,
  findCbnBankByCodeOrName,
  getVendorInternationalPayoutDestination,
  getVendorNgnPayoutAccounts,
  isValidNubanDigits,
  validateInternationalPayoutDestination,
  type MbiteInternationalPayoutDestination,
  type MbiteIntlPayoutMethod,
  type MbiteVerifiedNgnPayoutAccount,
  type NigerianCbnBank,
  type NubanVerificationProvider,
  type SellerIdentityMatchStatus,
} from '../../utils/mbiteNubanPayoutLogic';
import { validateCryptoAddress } from '../../utils/mbiteDualCheckoutLogic';
import { resolveSandboxNubanAccount } from '../../services/mbiteNubanResolverService';
import type { StandaloneMbiteVendor } from '../../utils/standaloneMbiteLogic';

interface MbitePayoutAccountsTabProps {
  vendor: StandaloneMbiteVendor;
  onSavePayoutSettings: (updates: {
    whatsappPhone: string;
    bankDetails: StandaloneMbiteVendor['bankDetails'];
    ngnPayoutAccounts: MbiteVerifiedNgnPayoutAccount[];
    internationalPayoutDestination: MbiteInternationalPayoutDestination;
    cryptoSettings?: StandaloneMbiteVendor['cryptoSettings'];
  }) => void;
  onOpenPaymentRails: () => void;
}

export const MbitePayoutAccountsTab: React.FC<MbitePayoutAccountsTabProps> = ({
  vendor,
  onSavePayoutSettings,
  onOpenPaymentRails,
}) => {
  const initialAccounts = useMemo(() => getVendorNgnPayoutAccounts(vendor), [vendor]);
  const initialPrimary = useMemo(
    () => initialAccounts.find((a) => a.isPrimary) || initialAccounts[0],
    [initialAccounts]
  );
  const initialBank = useMemo(
    () =>
      findCbnBankByCodeOrName(
        initialPrimary?.bankCode || initialPrimary?.bankName || vendor.bankDetails.bankName
      ) || NIGERIAN_CBN_BANKS[0],
    [initialPrimary, vendor.bankDetails.bankName]
  );

  const [ngnAccounts, setNgnAccounts] = useState<MbiteVerifiedNgnPayoutAccount[]>(initialAccounts);
  const [selectedBank, setSelectedBank] = useState<NigerianCbnBank>(initialBank);
  const [bankDropdownOpen, setBankDropdownOpen] = useState(false);
  const [bankSearchQuery, setBankSearchQuery] = useState('');
  const [accountNumberInput, setAccountNumberInput] = useState(
    initialPrimary?.accountNumber || vendor.bankDetails.accountNumber || ''
  );

  const [isVerifyingNuban, setIsVerifyingNuban] = useState(false);
  const [resolvedName, setResolvedName] = useState<string>(
    initialPrimary?.accountName || vendor.bankDetails.accountName || ''
  );
  const [nubanVerified, setNubanVerified] = useState<boolean>(
    Boolean(initialPrimary?.verifiedNuban ?? vendor.bankDetails.verifiedNuban ?? true)
  );
  const [verificationProvider, setVerificationProvider] = useState<NubanVerificationProvider>(
    initialPrimary?.verificationProvider || 'paystack'
  );
  const [nubanLookupError, setNubanLookupError] = useState<string | null>(null);
  const [makePrimaryOnSave, setMakePrimaryOnSave] = useState(true);

  const [whatsappInput, setWhatsappInput] = useState(vendor.whatsappPhone || '');

  // International (USD / Stablecoin) payout destination state
  const [intlDraft, setIntlDraft] = useState<MbiteInternationalPayoutDestination>(() =>
    getVendorInternationalPayoutDestination(vendor)
  );
  const [intlFeedback, setIntlFeedback] = useState<{
    tone: 'mint' | 'crimson';
    text: string;
  } | null>(null);
  const [ngnFeedback, setNgnFeedback] = useState<{
    tone: 'mint' | 'crimson';
    text: string;
  } | null>(null);

  const bankDropdownRef = useRef<HTMLDivElement | null>(null);
  const lastVerifiedKeyRef = useRef<string>(
    initialPrimary?.verifiedNuban
      ? `${initialBank.code}:${initialPrimary.accountNumber}`
      : ''
  );

  // Sync when switching active merchant store
  useEffect(() => {
    const accounts = getVendorNgnPayoutAccounts(vendor);
    const primary = accounts.find((a) => a.isPrimary) || accounts[0];
    const bank =
      findCbnBankByCodeOrName(
        primary?.bankCode || primary?.bankName || vendor.bankDetails.bankName
      ) || NIGERIAN_CBN_BANKS[0];

    setNgnAccounts(accounts);
    setSelectedBank(bank);
    setAccountNumberInput(primary?.accountNumber || vendor.bankDetails.accountNumber || '');
    setResolvedName(primary?.accountName || vendor.bankDetails.accountName || '');
    setNubanVerified(Boolean(primary?.verifiedNuban ?? true));
    setVerificationProvider(primary?.verificationProvider || 'paystack');
    setNubanLookupError(null);
    setWhatsappInput(vendor.whatsappPhone || '');
    setIntlDraft(getVendorInternationalPayoutDestination(vendor));
    setNgnFeedback(null);
    setIntlFeedback(null);
    lastVerifiedKeyRef.current = primary?.accountNumber
      ? `${bank.code}:${primary.accountNumber}`
      : '';
  }, [vendor.id, vendor.storeSlug]);

  // Close searchable bank dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (bankDropdownRef.current && !bankDropdownRef.current.contains(e.target as Node)) {
        setBankDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filteredBanks = useMemo(() => {
    const q = bankSearchQuery.trim().toLowerCase();
    if (!q) return NIGERIAN_CBN_BANKS;
    return NIGERIAN_CBN_BANKS.filter(
      (b) =>
        b.name.toLowerCase().includes(q) ||
        b.shortName.toLowerCase().includes(q) ||
        b.code.toLowerCase().includes(q)
    );
  }, [bankSearchQuery]);

  const identityCheck = useMemo(() => {
    if (!nubanVerified || !resolvedName.trim()) return null;
    return checkSellerIdentityNameSimilarity({
      resolvedAccountName: resolvedName,
      storeName: vendor.storeName,
      ownerFullName: vendor.ownerFullName,
    });
  }, [nubanVerified, resolvedName, vendor.storeName, vendor.ownerFullName]);

  const triggerNubanLookup = async (bankCode: string, digits: string) => {
    const lookupKey = `${bankCode}:${digits}`;
    setIsVerifyingNuban(true);
    setNubanLookupError(null);
    setNgnFeedback(null);
    setNubanVerified(false);
    setResolvedName('');

    try {
      const response = await fetch('/api/mbite/payouts/resolve-nuban', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bankCode,
          accountNumber: digits,
        }),
      });
      const data = await response.json();
      if (!response.ok || !data?.ok || !data?.accountName) {
        setNubanLookupError(
          data?.error || 'Could not resolve this NUBAN account at the selected bank.'
        );
        setNubanVerified(false);
        setResolvedName('');
        return;
      }
      lastVerifiedKeyRef.current = lookupKey;
      setResolvedName(String(data.accountName).toUpperCase());
      setVerificationProvider((data.provider as NubanVerificationProvider) || 'sandbox');
      setNubanVerified(true);
    } catch {
      const fallback = resolveSandboxNubanAccount({
        accountNumber: digits,
        bankCode,
      });
      if (!fallback.ok || !fallback.accountName) {
        setNubanLookupError(
          fallback.error || 'Could not resolve this NUBAN account at the selected bank.'
        );
        setNubanVerified(false);
        setResolvedName('');
        return;
      }
      lastVerifiedKeyRef.current = lookupKey;
      setResolvedName(fallback.accountName.toUpperCase());
      setVerificationProvider(fallback.provider);
      setNubanVerified(true);
    } finally {
      setIsVerifyingNuban(false);
    }
  };

  // Automatic lookup trigger as soon as 10 digits are entered or bank changes with 10 digits
  useEffect(() => {
    const digits = accountNumberInput.replace(/\D/g, '');
    if (digits.length !== 10) {
      setNubanVerified(false);
      setResolvedName('');
      setNubanLookupError(null);
      lastVerifiedKeyRef.current = '';
      return;
    }

    const currentKey = `${selectedBank.code}:${digits}`;
    if (lastVerifiedKeyRef.current === currentKey) {
      return;
    }

    const timer = setTimeout(() => {
      void triggerNubanLookup(selectedBank.code, digits);
    }, 220);

    return () => clearTimeout(timer);
  }, [accountNumberInput, selectedBank.code]);

  const cleanDigits = accountNumberInput.replace(/\D/g, '');
  const canSaveNgnAccount =
    isValidNubanDigits(cleanDigits) &&
    nubanVerified &&
    Boolean(resolvedName.trim()) &&
    !isVerifyingNuban;

  const persistAllToVendor = (
    nextNgnAccounts: MbiteVerifiedNgnPayoutAccount[],
    nextIntl: MbiteInternationalPayoutDestination,
    nextWhatsapp: string
  ) => {
    const primary = nextNgnAccounts.find((a) => a.isPrimary) || nextNgnAccounts[0];
    const nextBankDetails: StandaloneMbiteVendor['bankDetails'] = primary
      ? {
          bankCode: primary.bankCode,
          bankName: primary.bankName,
          accountNumber: primary.accountNumber,
          accountName: primary.accountName,
          verifiedNuban: primary.verifiedNuban,
          verificationProvider: primary.verificationProvider,
          identityMatchStatus: primary.identityMatchStatus,
          verifiedAt: primary.verifiedAt,
        }
      : vendor.bankDetails;

    onSavePayoutSettings({
      whatsappPhone: nextWhatsapp.trim() || vendor.whatsappPhone,
      bankDetails: nextBankDetails,
      ngnPayoutAccounts: nextNgnAccounts,
      internationalPayoutDestination: nextIntl,
      cryptoSettings: {
        enabled: nextIntl.enabled && nextIntl.preferredMethod !== 'usd_wire',
        trc20Address: nextIntl.usdtTrc20Address.trim(),
        erc20Address: nextIntl.usdcBaseAddress.trim(),
        preferredNetwork: nextIntl.preferredMethod === 'usdt_trc20' ? 'TRC20' : 'ERC20',
      },
    });
  };

  const handleSaveNgnPayoutAccount = (e: React.FormEvent) => {
    e.preventDefault();
    setNgnFeedback(null);

    if (!isValidNubanDigits(cleanDigits)) {
      setNgnFeedback({
        tone: 'crimson',
        text: 'NUBAN account number must be exactly 10 digits before saving.',
      });
      return;
    }
    if (!nubanVerified || !resolvedName.trim()) {
      setNgnFeedback({
        tone: 'crimson',
        text: 'Wait for automatic NUBAN verification to lock in the account holder name.',
      });
      return;
    }

    const identity = checkSellerIdentityNameSimilarity({
      resolvedAccountName: resolvedName,
      storeName: vendor.storeName,
      ownerFullName: vendor.ownerFullName,
    });
    const matchStatus: SellerIdentityMatchStatus = identity.status;
    const todayStamp = new Date().toISOString().slice(0, 10);

    const existingIdx = ngnAccounts.findIndex(
      (a) => a.accountNumber === cleanDigits && a.bankCode === selectedBank.code
    );

    let nextAccounts: MbiteVerifiedNgnPayoutAccount[];
    if (existingIdx >= 0) {
      nextAccounts = ngnAccounts.map((acc, idx) => {
        if (idx === existingIdx) {
          return {
            ...acc,
            bankName: selectedBank.name,
            accountName: resolvedName.trim().toUpperCase(),
            verifiedNuban: true,
            verificationProvider,
            identityMatchStatus: matchStatus,
            identitySimilarityScore: identity.score,
            isPrimary: makePrimaryOnSave ? true : acc.isPrimary,
            verifiedAt: todayStamp,
          };
        }
        return makePrimaryOnSave ? { ...acc, isPrimary: false } : acc;
      });
    } else {
      const shouldBePrimary = makePrimaryOnSave || ngnAccounts.length === 0;
      const newEntry: MbiteVerifiedNgnPayoutAccount = {
        id: `ngn-${selectedBank.code}-${cleanDigits.slice(-4)}-${Date.now().toString().slice(-4)}`,
        bankCode: selectedBank.code,
        bankName: selectedBank.name,
        accountNumber: cleanDigits,
        accountName: resolvedName.trim().toUpperCase(),
        verifiedNuban: true,
        verificationProvider,
        identityMatchStatus: matchStatus,
        identitySimilarityScore: identity.score,
        isPrimary: shouldBePrimary,
        verifiedAt: todayStamp,
      };
      nextAccounts = [
        newEntry,
        ...ngnAccounts.map((acc) => (shouldBePrimary ? { ...acc, isPrimary: false } : acc)),
      ];
    }

    setNgnAccounts(nextAccounts);
    persistAllToVendor(nextAccounts, intlDraft, whatsappInput);
    setNgnFeedback({
      tone: 'mint',
      text: `Verified NUBAN (${selectedBank.shortName} ••••${cleanDigits.slice(-4)} — ${resolvedName}) saved${
        makePrimaryOnSave ? ' as your Primary NGN Payout Account' : ''
      }.`,
    });
  };

  const handleSetPrimaryNgn = (accountId: string) => {
    const nextAccounts = ngnAccounts.map((acc) => ({
      ...acc,
      isPrimary: acc.id === accountId,
    }));
    setNgnAccounts(nextAccounts);
    persistAllToVendor(nextAccounts, intlDraft, whatsappInput);
    const chosen = nextAccounts.find((a) => a.id === accountId);
    if (chosen) {
      setNgnFeedback({
        tone: 'mint',
        text: `Primary escrow release account switched to ${chosen.bankName} ••••${chosen.accountNumber.slice(-4)}.`,
      });
    }
  };

  const handleDeleteNgn = (accountId: string) => {
    if (ngnAccounts.length <= 1) return;
    const filtered = ngnAccounts.filter((a) => a.id !== accountId);
    const hasPrimary = filtered.some((a) => a.isPrimary);
    const nextAccounts = hasPrimary
      ? filtered
      : filtered.map((a, i) => ({ ...a, isPrimary: i === 0 }));
    setNgnAccounts(nextAccounts);
    persistAllToVendor(nextAccounts, intlDraft, whatsappInput);
  };

  const intlAddressCheck = useMemo(() => {
    if (!intlDraft.enabled) return { valid: true };
    if (intlDraft.preferredMethod === 'usdc_base' && intlDraft.usdcBaseAddress.trim()) {
      return validateCryptoAddress('USDC_BASE', intlDraft.usdcBaseAddress);
    }
    if (intlDraft.preferredMethod === 'usdt_trc20' && intlDraft.usdtTrc20Address.trim()) {
      return validateCryptoAddress('USDT_TRC20', intlDraft.usdtTrc20Address);
    }
    return { valid: true };
  }, [intlDraft]);

  const handleSaveIntlPayout = (e: React.FormEvent) => {
    e.preventDefault();
    setIntlFeedback(null);
    const check = validateInternationalPayoutDestination(intlDraft);
    if (!check.valid) {
      setIntlFeedback({
        tone: 'crimson',
        text: check.error || 'Please verify your international payout details.',
      });
      return;
    }

    const stamped: MbiteInternationalPayoutDestination = {
      ...intlDraft,
      usdcBaseAddress: intlDraft.usdcBaseAddress.trim(),
      usdtTrc20Address: intlDraft.usdtTrc20Address.trim(),
      usdWireBankName: intlDraft.usdWireBankName.trim(),
      usdWireAccountNumber: intlDraft.usdWireAccountNumber.trim(),
      usdWireRoutingOrSwift: intlDraft.usdWireRoutingOrSwift.trim().toUpperCase(),
      usdWireBeneficiaryName: intlDraft.usdWireBeneficiaryName.trim().toUpperCase(),
      verifiedAt: intlDraft.enabled ? new Date().toISOString().slice(0, 10) : intlDraft.verifiedAt,
    };

    setIntlDraft(stamped);
    persistAllToVendor(ngnAccounts, stamped, whatsappInput);
    setIntlFeedback({
      tone: 'mint',
      text: stamped.enabled
        ? 'International payout destination verified & saved for same-currency USD/stablecoin escrow releases.'
        : 'International payout destination updated.',
    });
  };

  const primaryAccount = ngnAccounts.find((a) => a.isPrimary) || ngnAccounts[0];

  return (
    <section
      aria-label="Payout and Settlement Accounts Settings"
      className="space-y-6 pb-16"
    >
      {/* Top Context Strip */}
      <div className="bg-lifi-routing-wash rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] shadow-[0_1px_2px_rgba(14,16,21,0.03)] p-6 flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold text-[#4635F5] dark:text-[#818CF8]">
            <Landmark className="w-3.5 h-3.5" />
            <span>//payout_rails · Settings → Settlement Accounts</span>
          </div>
          <h2 className="text-base font-extrabold tracking-[-0.02em] text-[#0E1015] dark:text-white">
            Automatic NUBAN Bank Verification &amp; Cross-Border Settlement Destinations
          </h2>
          <p className="text-xs text-[#4B5563] dark:text-slate-400 leading-relaxed">
            Verify where Mbite Escrow releases settle automatically when deliveries are confirmed.
            NGN orders settle to your Primary Verified NUBAN; USD and stablecoin deals settle in the
            exact deal currency with zero forced conversion.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="px-3.5 py-1.5 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] text-[11px] font-mono text-[#4B5563] dark:text-slate-300">
            Verified Identity:{' '}
            <strong className="text-[#0E1015] dark:text-white">
              {vendor.ownerFullName || vendor.storeName}
            </strong>
          </div>
          <button
            type="button"
            onClick={onOpenPaymentRails}
            className="px-4 py-2 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] hover:bg-[#F8F9FC] dark:hover:bg-[#1B1F2E] text-[#0E1015] dark:text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap"
          >
            <CreditCard className="w-3.5 h-3.5 text-[#4635F5] dark:text-[#818CF8]" />
            <span>Payment &amp; Collection Rails</span>
          </button>
        </div>
      </div>

      {/* Main Two-Column Grid: Nigeria NUBAN Resolver (Left 7 cols) + International Destinations (Right 5 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* LEFT 7 COLS: NIGERIA (NGN) NUBAN ACCOUNT RESOLVER + SAVED ACCOUNTS */}
        <div className="xl:col-span-7 space-y-6">
          <form
            onSubmit={handleSaveNgnPayoutAccount}
            className="bg-white dark:bg-[#151823] rounded-[20px] border border-[#E5E7EB] dark:border-[#262938] shadow-[0_1px_2px_rgba(14,16,21,0.03)] p-6 space-y-5"
          >
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E5E7EB] dark:border-[#262938] pb-4">
              <div>
                <div className="font-mono text-[10px] font-bold uppercase text-[#4B5563] dark:text-slate-400">
                  NIGERIA (NGN) · ESCROW RELEASE DESTINATION
                </div>
                <h3 className="text-sm font-extrabold text-[#0E1015] dark:text-white mt-0.5">
                  Payout Bank Account (Automatic NUBAN Lookup)
                </h3>
              </div>
              {nubanVerified && resolvedName ? (
                <span
                  data-testid="nuban-verified-badge"
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#ECFDF5] dark:bg-[#10B981]/15 border border-[#A7F3D0] dark:border-[#10B981]/30 text-[#059669] dark:text-[#10B981] font-mono text-[11px] font-bold"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Verified NUBAN</span>
                </span>
              ) : isVerifyingNuban ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EEF0FF] dark:bg-[#4635F5]/15 border border-[#C7D2FE] dark:border-[#4635F5]/30 text-[#4635F5] dark:text-[#818CF8] font-mono text-[11px] font-bold">
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  <span>Verifying...</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F8F9FC] dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938] text-[#4B5563] dark:text-slate-400 font-mono text-[11px] font-semibold">
                  <span>Enter 10-Digit NUBAN</span>
                </span>
              )}
            </div>

            {/* Searchable Bank Dropdown */}
            <div className="space-y-1.5" ref={bankDropdownRef}>
              <label
                htmlFor="nuban-bank-trigger"
                className="block text-xs font-bold text-[#0E1015] dark:text-slate-200"
              >
                Nigerian Bank (CBN Code) *
              </label>
              <div className="relative">
                <button
                  id="nuban-bank-trigger"
                  type="button"
                  data-testid="nuban-bank-dropdown-trigger"
                  aria-expanded={bankDropdownOpen}
                  onClick={() => setBankDropdownOpen((prev) => !prev)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] hover:border-[#4635F5]/50 text-left flex items-center justify-between gap-3 cursor-pointer transition focus:outline-none focus:ring-2 focus:ring-[#4635F5]"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Building2 className="w-4 h-4 text-[#4635F5] dark:text-[#818CF8] shrink-0" />
                    <span className="text-xs font-bold text-[#0E1015] dark:text-white truncate">
                      {selectedBank.name}
                    </span>
                    <span className="font-mono text-[11px] text-[#4B5563] dark:text-slate-400 shrink-0">
                      CBN {selectedBank.code}
                    </span>
                  </span>
                  <ChevronDown className="w-4 h-4 text-[#4B5563] dark:text-slate-400 shrink-0" />
                </button>

                {bankDropdownOpen && (
                  <div
                    role="listbox"
                    aria-label="Select Nigerian Bank"
                    className="absolute z-30 mt-1.5 w-full rounded-[16px] border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] shadow-xl overflow-hidden"
                  >
                    <div className="p-2 border-b border-[#E5E7EB] dark:border-[#262938] flex items-center gap-2 bg-[#F8F9FC] dark:bg-[#0E1015]">
                      <Search className="w-3.5 h-3.5 text-[#4B5563] dark:text-slate-400 shrink-0" />
                      <input
                        type="text"
                        autoFocus
                        data-testid="nuban-bank-search-input"
                        value={bankSearchQuery}
                        onChange={(e) => setBankSearchQuery(e.target.value)}
                        placeholder="Search bank name or CBN code (e.g. GTBank, Kuda, 058)..."
                        className="w-full bg-transparent text-xs text-[#0E1015] dark:text-white placeholder:text-slate-400 focus:outline-none"
                      />
                    </div>
                    <div className="max-h-60 overflow-y-auto divide-y divide-[#E5E7EB]/60 dark:divide-[#262938]/60">
                      {filteredBanks.length === 0 ? (
                        <div className="py-5 text-center text-xs text-[#4B5563] dark:text-slate-400">
                          No Nigerian bank matches &ldquo;{bankSearchQuery}&rdquo;.
                        </div>
                      ) : (
                        filteredBanks.map((bank) => {
                          const isSelected = bank.code === selectedBank.code;
                          return (
                            <button
                              key={bank.code}
                              type="button"
                              role="option"
                              aria-selected={isSelected}
                              onClick={() => {
                                setSelectedBank(bank);
                                setBankDropdownOpen(false);
                                setBankSearchQuery('');
                                lastVerifiedKeyRef.current = '';
                              }}
                              className={`w-full px-3.5 py-2.5 text-left text-xs flex items-center justify-between gap-2 cursor-pointer transition ${
                                isSelected
                                  ? 'bg-[#EEF0FF] dark:bg-[#4635F5]/15 text-[#4635F5] dark:text-[#818CF8] font-bold'
                                  : 'text-[#0E1015] dark:text-white hover:bg-[#F8F9FC] dark:hover:bg-[#1B1F2E]'
                              }`}
                            >
                              <span className="truncate">{bank.name}</span>
                              <span className="font-mono text-[11px] text-[#4B5563] dark:text-slate-400 shrink-0">
                                {bank.code}
                              </span>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* 10-Digit NUBAN Account Number + Quick Sample Switchers */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="nuban-account-number-input"
                  className="block text-xs font-bold text-[#0E1015] dark:text-slate-200"
                >
                  10-Digit NUBAN Account Number *
                </label>
                <span
                  className={`font-mono text-[11px] tabular-nums font-semibold ${
                    cleanDigits.length === 10
                      ? 'text-[#10B981]'
                      : 'text-[#4B5563] dark:text-slate-500'
                  }`}
                >
                  {cleanDigits.length}/10 digits
                </span>
              </div>
              <input
                id="nuban-account-number-input"
                data-testid="nuban-account-number-input"
                type="text"
                inputMode="numeric"
                maxLength={10}
                value={accountNumberInput}
                onChange={(e) => {
                  const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 10);
                  setAccountNumberInput(digitsOnly);
                  setNgnFeedback(null);
                }}
                placeholder="0458921044"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] font-mono text-sm font-bold tracking-wider text-[#0E1015] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#4635F5] tabular-nums"
              />
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#4B5563] dark:text-slate-400">
                <span>Lookup runs automatically on 10th digit.</span>
                <button
                  type="button"
                  onClick={() => {
                    const gt = findCbnBankByCodeOrName('058') || NIGERIAN_CBN_BANKS[0];
                    setSelectedBank(gt);
                    setAccountNumberInput('0458921044');
                    lastVerifiedKeyRef.current = '';
                  }}
                  className="text-[#4635F5] dark:text-[#818CF8] hover:underline font-mono font-semibold cursor-pointer"
                >
                  Use Matching Demo (0458921044)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const gt = findCbnBankByCodeOrName('058') || NIGERIAN_CBN_BANKS[0];
                    setSelectedBank(gt);
                    setAccountNumberInput('0011223344');
                    lastVerifiedKeyRef.current = '';
                  }}
                  className="text-[#4B5563] dark:text-slate-400 hover:text-[#E11D48] hover:underline font-mono font-semibold cursor-pointer"
                >
                  Test Mismatch (0011223344)
                </button>
              </div>
            </div>

            {/* Locked Resolved Account Holder Name Box */}
            <div className="space-y-2">
              <div className="text-xs font-bold text-[#0E1015] dark:text-slate-200">
                Resolved Account Holder Name (Read-Only)
              </div>

              {isVerifyingNuban && (
                <div
                  data-testid="nuban-verifying-state"
                  className="p-3.5 rounded-[16px] border border-[#C7D2FE] dark:border-[#4635F5]/40 bg-[#EEF0FF] dark:bg-[#4635F5]/10 flex items-center gap-2.5 text-xs font-semibold text-[#4635F5] dark:text-[#818CF8]"
                >
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  <span>Verifying account name with {selectedBank.shortName}...</span>
                </div>
              )}

              {!isVerifyingNuban && nubanLookupError && (
                <div
                  role="alert"
                  data-testid="nuban-lookup-error"
                  className="p-3.5 rounded-[16px] border border-[#FECDD3] dark:border-[#E11D48]/40 bg-[#FFF1F2] dark:bg-[#E11D48]/10 flex items-start gap-2.5 text-xs text-[#E11D48]"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold">Account Verification Failed</div>
                    <div>{nubanLookupError}</div>
                  </div>
                </div>
              )}

              {!isVerifyingNuban && nubanVerified && resolvedName && (
                <div
                  data-testid="nuban-resolved-holder-box"
                  className="bg-lifi-routing-wash p-4 rounded-[18px] border border-[#A7F3D0] dark:border-[#10B981]/35 flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="font-mono text-sm font-extrabold text-[#0E1015] dark:text-white truncate">
                      {resolvedName}
                    </div>
                    <div className="font-mono text-[11px] text-[#4B5563] dark:text-slate-300">
                      {selectedBank.shortName} ({selectedBank.code}) · {cleanDigits} · Verified via{' '}
                      {verificationProvider === 'sandbox'
                        ? 'NIBSS Sandbox Resolver'
                        : verificationProvider.toUpperCase()}
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#10B981] text-white font-mono text-[10px] font-bold shrink-0">
                    <Check className="w-3 h-3" />
                    <span>Verified NUBAN</span>
                  </span>
                </div>
              )}

              {!isVerifyingNuban && !nubanVerified && !nubanLookupError && (
                <div className="p-3.5 rounded-2xl border border-dashed border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] text-xs text-[#4B5563] dark:text-slate-400">
                  Enter all 10 NUBAN digits above to automatically resolve and lock the registered
                  bank account holder name.
                </div>
              )}

              {/* Identity Similarity Mismatch Warning Banner (Crimson #E11D48) */}
              {!isVerifyingNuban && identityCheck?.status === 'mismatch' && (
                <div
                  role="alert"
                  data-testid="nuban-identity-mismatch-warning"
                  className="p-3.5 rounded-xl border border-[#FECDD3] dark:border-[#E11D48]/40 bg-[#FFF1F2] dark:bg-[#E11D48]/15 flex items-start gap-2.5 text-xs text-[#E11D48]"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <div className="font-extrabold">
                      Identity Name Mismatch Detected
                    </div>
                    <p className="text-[#9F1239] dark:text-rose-200 leading-relaxed">
                      Payout account names must match your verified seller or registered business
                      identity (<strong>{vendor.ownerFullName}</strong> /{' '}
                      <strong>{vendor.storeName}</strong>). Escrowed releases to third-party
                      accounts may be held for compliance review.
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Primary Toggle + WhatsApp Contact */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#E5E7EB] dark:border-[#262938]">
              <div>
                <label
                  htmlFor="payout-whatsapp-input"
                  className="block text-xs font-bold text-[#0E1015] dark:text-slate-200 mb-1"
                >
                  WhatsApp Payout Alert Number *
                </label>
                <input
                  id="payout-whatsapp-input"
                  type="text"
                  required
                  value={whatsappInput}
                  onChange={(e) => setWhatsappInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] font-mono text-xs font-bold text-[#0E1015] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#4635F5]"
                />
              </div>

              <div className="flex items-end">
                <label className="w-full p-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] flex items-center gap-2.5 cursor-pointer text-xs">
                  <input
                    type="checkbox"
                    checked={makePrimaryOnSave}
                    onChange={(e) => setMakePrimaryOnSave(e.target.checked)}
                    className="w-4 h-4 accent-[#4635F5] cursor-pointer"
                  />
                  <span className="font-bold text-[#0E1015] dark:text-white">
                    Set as Primary NGN Payout Account
                  </span>
                </label>
              </div>
            </div>

            {ngnFeedback && (
              <div
                role="status"
                className={`p-3 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
                  ngnFeedback.tone === 'mint'
                    ? 'bg-[#ECFDF5] dark:bg-[#10B981]/15 border-[#A7F3D0] dark:border-[#10B981]/30 text-[#059669] dark:text-[#10B981]'
                    : 'bg-[#FFF1F2] dark:bg-[#E11D48]/15 border-[#FECDD3] dark:border-[#E11D48]/30 text-[#E11D48]'
                }`}
              >
                {ngnFeedback.tone === 'mint' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                )}
                <span>{ngnFeedback.text}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Unverified or incomplete NUBANs cannot be saved.
              </div>
              <button
                type="submit"
                data-testid="save-verified-ngn-btn"
                disabled={!canSaveNgnAccount}
                className="px-5 py-2.5 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer transition whitespace-nowrap"
              >
                <ShieldCheck className="w-4 h-4 text-[#10B981]" />
                <span>Save Verified NGN Payout Account</span>
              </button>
            </div>
          </form>

          {/* Saved NGN Payout Accounts Directory */}
          <div className="bg-white dark:bg-[#151823] rounded-[20px] border border-[#E5E7EB] dark:border-[#262938] shadow-[0_1px_2px_rgba(14,16,21,0.03)] p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold text-[#0E1015] dark:text-white">
                  Saved NGN Payout Accounts ({ngnAccounts.length})
                </h3>
                <p className="text-[11px] text-[#4B5563] dark:text-slate-400">
                  Automatic escrow releases route immediately to your Primary NGN account.
                </p>
              </div>
              {primaryAccount && (
                <span className="font-mono text-[10px] font-bold text-[#10B981]">
                  Primary: ••••{primaryAccount.accountNumber.slice(-4)}
                </span>
              )}
            </div>

            <div className="divide-y divide-[#E5E7EB] dark:divide-[#262938] border border-[#E5E7EB] dark:border-[#262938] rounded-[16px] overflow-hidden">
              {ngnAccounts.map((acc) => {
                const bankShort =
                  findCbnBankByCodeOrName(acc.bankCode || acc.bankName)?.shortName || acc.bankName;
                return (
                  <div
                    key={acc.id}
                    className="p-3.5 bg-[#F8F9FC]/70 dark:bg-[#0E1015]/60 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-extrabold text-[#0E1015] dark:text-white">
                          {bankShort}
                        </span>
                        <span className="font-mono font-bold text-[#0E1015] dark:text-slate-200 tabular-nums">
                          {acc.accountNumber}
                        </span>
                        {acc.verifiedNuban && (
                          <span className="px-2 py-0.5 rounded-full bg-[#ECFDF5] dark:bg-[#10B981]/15 border border-[#A7F3D0] dark:border-[#10B981]/30 text-[#059669] dark:text-[#10B981] font-mono text-[10px] font-bold">
                            Verified NUBAN
                          </span>
                        )}
                        {acc.isPrimary && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#EEF0FF] dark:bg-[#4635F5]/15 border border-[#C7D2FE] dark:border-[#4635F5]/30 text-[#4635F5] dark:text-[#818CF8] font-mono text-[10px] font-bold">
                            <Star className="w-2.5 h-2.5" />
                            <span>Primary</span>
                          </span>
                        )}
                      </div>
                      <div className="font-mono text-[11px] text-[#4B5563] dark:text-slate-400 truncate">
                        {acc.accountName} · Verified {acc.verifiedAt}
                        {acc.identityMatchStatus === 'mismatch' && (
                          <span className="text-[#E11D48] font-bold"> · Name Mismatch</span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {!acc.isPrimary && (
                        <button
                          type="button"
                          onClick={() => handleSetPrimaryNgn(acc.id)}
                          className="px-3 py-1.5 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] hover:bg-[#EEF0FF] dark:hover:bg-[#1B1F2E] text-[11px] font-bold text-[#0E1015] dark:text-white cursor-pointer"
                        >
                          Set Primary
                        </button>
                      )}
                      {ngnAccounts.length > 1 && (
                        <button
                          type="button"
                          aria-label={`Remove ${acc.accountNumber}`}
                          onClick={() => handleDeleteNgn(acc.id)}
                          className="p-1.5 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] hover:bg-[#FFF1F2] hover:text-[#E11D48] text-[#4B5563] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* RIGHT 5 COLS: INTERNATIONAL (USD / STABLECOIN) PAYOUT DESTINATIONS */}
        <form
          onSubmit={handleSaveIntlPayout}
          className="xl:col-span-5 bg-white dark:bg-[#151823] rounded-[20px] border border-[#E5E7EB] dark:border-[#262938] shadow-[0_1px_2px_rgba(14,16,21,0.03)] p-6 space-y-5"
        >
          <div className="flex items-start justify-between gap-3 border-b border-[#E5E7EB] dark:border-[#262938] pb-4">
            <div className="space-y-0.5">
              <div className="inline-flex items-center gap-1 font-mono text-[10px] font-bold uppercase text-[#4635F5] dark:text-[#818CF8]">
                <Globe className="w-3 h-3" />
                <span>INTERNATIONAL · SAME-CURRENCY ESCROW RELEASE</span>
              </div>
              <h3 className="text-sm font-extrabold text-[#0E1015] dark:text-white">
                USD &amp; Stablecoin Payout Destinations
              </h3>
              <p className="text-[11px] text-[#4B5563] dark:text-slate-400 leading-relaxed">
                Settle USD, USDC, and USDT escrow deals directly in-currency without forced NGN
                conversion.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={intlDraft.enabled}
              data-testid="intl-payout-enable-toggle"
              onClick={() => setIntlDraft((prev) => ({ ...prev, enabled: !prev.enabled }))}
              className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold border cursor-pointer whitespace-nowrap shrink-0 transition ${
                intlDraft.enabled
                  ? 'bg-[#10B981] border-[#10B981] text-white'
                  : 'bg-[#F8F9FC] dark:bg-[#0E1015] border-[#E5E7EB] dark:border-[#262938] text-[#4B5563] dark:text-slate-300'
              }`}
            >
              {intlDraft.enabled ? 'Active' : 'Disabled'}
            </button>
          </div>

          {/* Settlement Destination Method Selector */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-[#0E1015] dark:text-slate-200">
              Preferred Cross-Border Settlement Rail
            </label>
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-full bg-[#F8F9FC] dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938]">
              {(
                [
                  { id: 'usdc_base', label: 'USDC (Base)', Icon: Wallet },
                  { id: 'usdt_trc20', label: 'USDT (TRC-20)', Icon: Coins },
                  { id: 'usd_wire', label: 'USD Wire', Icon: Landmark },
                ] as { id: MbiteIntlPayoutMethod; label: string; Icon: React.FC<{ className?: string }> }[]
              ).map(({ id, label, Icon }) => {
                const active = intlDraft.preferredMethod === id;
                return (
                  <button
                    key={id}
                    type="button"
                    data-testid={`intl-method-${id}`}
                    onClick={() => setIntlDraft((prev) => ({ ...prev, preferredMethod: id }))}
                    className={`px-2 py-2 rounded-full text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer transition whitespace-nowrap ${
                      active
                        ? 'bg-[#4635F5] text-white'
                        : 'text-[#4B5563] dark:text-slate-400 hover:text-[#0E1015] dark:hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* USDC Base Address */}
          {intlDraft.preferredMethod === 'usdc_base' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="intl-usdc-base-input"
                  className="text-xs font-bold text-[#0E1015] dark:text-slate-200"
                >
                  USDC (Base Network) Payout Wallet *
                </label>
                {intlDraft.usdcBaseAddress.trim() && intlAddressCheck.valid && (
                  <span className="font-mono text-[10px] font-bold text-[#10B981]">
                    Valid 0x Address
                  </span>
                )}
              </div>
              <input
                id="intl-usdc-base-input"
                data-testid="intl-usdc-base-input"
                type="text"
                value={intlDraft.usdcBaseAddress}
                onChange={(e) =>
                  setIntlDraft((prev) => ({ ...prev, usdcBaseAddress: e.target.value }))
                }
                placeholder="0x71C7656EC7ab88b098defB751B7401B5f6d8976F"
                className="w-full px-3 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] font-mono text-xs text-[#0E1015] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#4635F5]"
              />
              <p className="text-[11px] text-[#4B5563] dark:text-slate-400">
                Must start with <span className="font-mono">0x</span> followed by 40 hexadecimal
                characters (Base / EVM compatible).
              </p>
            </div>
          )}

          {/* USDT TRC-20 Address */}
          {intlDraft.preferredMethod === 'usdt_trc20' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="intl-usdt-trc20-input"
                  className="text-xs font-bold text-[#0E1015] dark:text-slate-200"
                >
                  USDT (TRC-20 Network) Payout Wallet *
                </label>
                {intlDraft.usdtTrc20Address.trim() && intlAddressCheck.valid && (
                  <span className="font-mono text-[10px] font-bold text-[#10B981]">
                    Valid TRON Address
                  </span>
                )}
              </div>
              <input
                id="intl-usdt-trc20-input"
                data-testid="intl-usdt-trc20-input"
                type="text"
                value={intlDraft.usdtTrc20Address}
                onChange={(e) =>
                  setIntlDraft((prev) => ({ ...prev, usdtTrc20Address: e.target.value }))
                }
                placeholder="TX9qK7vP2mR8nL4xW6yZ1cB5hJ3dF8gA9wE"
                className="w-full px-3 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] font-mono text-xs text-[#0E1015] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#4635F5]"
              />
              <p className="text-[11px] text-[#4B5563] dark:text-slate-400">
                Must begin with <span className="font-mono">T</span> (Base58 TRON wallet format,
                26–42 chars).
              </p>
            </div>
          )}

          {/* USD Wire Settlement Details */}
          {intlDraft.preferredMethod === 'usd_wire' && (
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-[#0E1015] dark:text-slate-200 mb-1">
                  Receiving USD Bank Name *
                </label>
                <input
                  type="text"
                  value={intlDraft.usdWireBankName}
                  onChange={(e) =>
                    setIntlDraft((prev) => ({ ...prev, usdWireBankName: e.target.value }))
                  }
                  placeholder="Mercury / Community Federal Savings Bank"
                  className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] text-xs text-[#0E1015] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#4635F5]"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-[#0E1015] dark:text-slate-200 mb-1">
                    Account / IBAN *
                  </label>
                  <input
                    type="text"
                    value={intlDraft.usdWireAccountNumber}
                    onChange={(e) =>
                      setIntlDraft((prev) => ({ ...prev, usdWireAccountNumber: e.target.value }))
                    }
                    placeholder="202918471029"
                    className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] font-mono text-xs text-[#0E1015] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#4635F5]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#0E1015] dark:text-slate-200 mb-1">
                    ABA Routing / SWIFT *
                  </label>
                  <input
                    type="text"
                    value={intlDraft.usdWireRoutingOrSwift}
                    onChange={(e) =>
                      setIntlDraft((prev) => ({ ...prev, usdWireRoutingOrSwift: e.target.value }))
                    }
                    placeholder="021000021 / CMFGUS33"
                    className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] font-mono text-xs text-[#0E1015] dark:text-white uppercase focus:outline-none focus:ring-2 focus:ring-[#4635F5]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#0E1015] dark:text-slate-200 mb-1">
                  Beneficiary Name *
                </label>
                <input
                  type="text"
                  value={intlDraft.usdWireBeneficiaryName}
                  onChange={(e) =>
                    setIntlDraft((prev) => ({ ...prev, usdWireBeneficiaryName: e.target.value }))
                  }
                  placeholder={vendor.storeName.toUpperCase()}
                  className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] font-mono text-xs text-[#0E1015] dark:text-white uppercase focus:outline-none focus:ring-2 focus:ring-[#4635F5]"
                />
              </div>
            </div>
          )}

          {!intlAddressCheck.valid && intlAddressCheck.error && (
            <div className="p-3 rounded-xl border border-[#FECDD3] dark:border-[#E11D48]/40 bg-[#FFF1F2] dark:bg-[#E11D48]/15 text-xs font-semibold text-[#E11D48] flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{intlAddressCheck.error}</span>
            </div>
          )}

          {intlFeedback && (
            <div
              role="status"
              className={`p-3 rounded-xl border text-xs font-semibold flex items-start gap-2 ${
                intlFeedback.tone === 'mint'
                  ? 'bg-[#ECFDF5] dark:bg-[#10B981]/15 border-[#A7F3D0] dark:border-[#10B981]/30 text-[#059669] dark:text-[#10B981]'
                  : 'bg-[#FFF1F2] dark:bg-[#E11D48]/15 border-[#FECDD3] dark:border-[#E11D48]/30 text-[#E11D48]'
              }`}
            >
              {intlFeedback.tone === 'mint' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{intlFeedback.text}</span>
            </div>
          )}

          <button
            type="submit"
            data-testid="save-intl-payout-btn"
            className="w-full py-2.5 px-5 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer transition"
          >
            <Globe className="w-4 h-4" />
            <span>Save International Payout Destination</span>
          </button>
        </form>
      </div>
    </section>
  );
};
