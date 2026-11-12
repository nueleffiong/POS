import React, { useState, useEffect } from 'react';
import { CartItem, PaymentMethod, SplitLeg, Order, TerminalDevice } from '../types/pos';
import { usePaySync } from '../context/PaySyncContext';
import {
  calculatePOSFee,
  calculateNetSettlement,
  generateSessionId,
  generateRRN,
  generateVirtualAccountNumber,
} from '../utils/reconciliation';
import { calculateAdapterFee, findPaymentAdapter } from '../utils/paymentAdapters';
import {
  formatCurrency,
  ForeignTenderCurrencyCode,
  calculateForeignTenderConversion,
  getCrossExchangeRate,
} from '../utils/currency';
import { speakAlert } from '../utils/speech';
import {
  X,
  CreditCard,
  Building2,
  Banknote,
  Split,
  CheckCircle,
  Loader2,
  Clock,
  Printer,
  Copy,
  Check,
  ShieldCheck,
  AlertTriangle,
  ArrowRight,
  Plus,
  Trash2,
  Smartphone,
  Send,
  Lock,
  Radio,
  Zap,
} from 'lucide-react';

interface CheckoutModalProps {
  items: CartItem[];
  subtotal: number;
  vatAmount: number;
  totalAmount: number;
  isVatApplied: boolean;
  activeMethod: PaymentMethod | 'split';
  terminals: TerminalDevice[];
  cashierName: string;
  onClose: () => void;
  onPaymentSuccess: (order: Order) => void;
}

export const CheckoutModal: React.FC<CheckoutModalProps> = ({
  items,
  subtotal,
  vatAmount,
  totalAmount,
  isVatApplied,
  activeMethod: initialMethod,
  terminals,
  cashierName,
  onClose,
  onPaymentSuccess,
}) => {
  const {
    countryProfile,
    activeAdapters,
    formatAmount,
    activeCurrency,
    selectedCountry,
    settlementAccounts,
    activeBranchId,
    exchangeRates,
  } = usePaySync();

  const activeSettlementAccount =
    settlementAccounts?.find((a) => (a.branchId === activeBranchId || !a.branchId) && a.isPrimary) ||
    settlementAccounts?.[0];

  const [method, setMethod] = useState<PaymentMethod | 'split'>(() => {
    if (initialMethod === 'split') return 'split';
    if (findPaymentAdapter(initialMethod)) return initialMethod;
    const isAvail = activeAdapters.some((a) => a.id === initialMethod);
    return isAvail ? initialMethod : (activeAdapters[0]?.id as PaymentMethod) || 'cash';
  });

  const activeAdapterObj = findPaymentAdapter(method);

  // Flow A: POS Terminal state machine: 1 = locked, 2 = card inserted, 3 = confirmed
  const [posStep, setPosStep] = useState<1 | 2 | 3>(1);
  const [selectedTerminal, setSelectedTerminal] = useState<TerminalDevice>(() => {
    if (method === 'squad_pos') {
      return terminals.find((t) => t.provider === 'Squad GTCO') || terminals[0];
    }
    return (
      terminals.find((t) => (method === 'opay_pos' ? t.provider === 'OPay' : t.provider === 'Moniepoint')) ||
      terminals[0]
    );
  });

  useEffect(() => {
    if (method === 'squad_pos') {
      const match = terminals.find((t) => t.provider === 'Squad GTCO');
      if (match) setSelectedTerminal(match);
    } else if (method === 'opay_pos') {
      const match = terminals.find((t) => t.provider === 'OPay');
      if (match) setSelectedTerminal(match);
    } else if (method === 'moniepoint_pos') {
      const match = terminals.find((t) => t.provider === 'Moniepoint');
      if (match) setSelectedTerminal(match);
    }
  }, [method, terminals]);

  // Flow B: Mobile Money (Safaricom M-Pesa / MTN MoMo / Airtel / Telecel) State
  const [customerPhone, setCustomerPhone] = useState(countryProfile.phonePlaceholder);
  const [stkState, setStkState] = useState<'idle' | 'prompt_dispatched' | 'pin_modal' | 'verifying' | 'confirmed'>('idle');
  const [stkReceipt, setStkReceipt] = useState('');
  const [stkPinInput, setStkPinInput] = useState('');

  // Flow C: Stripe / Card Gateway State
  const [cardHolder, setCardHolder] = useState('John Customer');
  const [cardNumber, setCardNumber] = useState('•••• •••• •••• 4242');
  const [cardProcessingState, setCardProcessingState] = useState<'ready' | 'tapping' | 'authorizing' | 'success'>('ready');
  const [cardChargeRef, setCardChargeRef] = useState('');

  // Flow D: Dynamic Virtual Account state
  const [virtualAccount, setVirtualAccount] = useState(() => generateVirtualAccountNumber('01'));
  const [countdownSeconds, setCountdownSeconds] = useState(600); // 10:00
  const [isCopied, setIsCopied] = useState(false);
  const [transferVerified, setTransferVerified] = useState(false);
  const [verifiedSender, setVerifiedSender] = useState({
    name: selectedCountry === 'KE' ? 'Kamau Mwangi' : selectedCountry === 'GH' ? 'Kwame Mensah' : selectedCountry === 'GLOBAL' ? 'Sarah Jenkins' : 'Chinedu Eze',
    bank: selectedCountry === 'KE' ? 'Equity Bank Kenya' : selectedCountry === 'GH' ? 'GCB Bank Ghana' : selectedCountry === 'GLOBAL' ? 'Chase Bank ACH' : 'OPay Digital MFB',
    accountMasked: '•••• 4892',
    sessionId: generateSessionId(),
    rrn: generateRRN(),
  });

  // Flow E: Cash & Multi-Currency Foreign Tender Payment state
  const [tenderedCash, setTenderedCash] = useState<number>(totalAmount);
  const [tenderCurrency, setTenderCurrency] = useState<ForeignTenderCurrencyCode>(activeCurrency);
  const [customFxRate, setCustomFxRate] = useState<number>(() =>
    getCrossExchangeRate(activeCurrency, activeCurrency, exchangeRates)
  );

  // Flow F: Split Payment Engine state
  const [splitLegs, setSplitLegs] = useState<SplitLeg[]>([
    {
      id: 'leg-1',
      method: 'cash',
      amount: Math.round(totalAmount * 0.4),
      status: 'pending',
    },
    {
      id: 'leg-2',
      method: (activeAdapters.find((a) => a.id !== 'cash')?.id as PaymentMethod) || 'cash',
      amount: Math.round(totalAmount * 0.6),
      status: 'pending',
    },
  ]);

  // Countdown timer for virtual account
  useEffect(() => {
    if (activeAdapterObj?.category !== 'bank_transfer' || transferVerified) return;
    const interval = setInterval(() => {
      setCountdownSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [method, transferVerified, activeAdapterObj]);

  const formatTimer = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const secs = sec % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const displayAccountNum = activeSettlementAccount?.accountNumber || virtualAccount;
  const displayBankName = activeSettlementAccount?.bankName || (selectedCountry === 'NG' ? 'Moniepoint MFB' : 'Commercial Clearing Bank');
  const displayAccountName = activeSettlementAccount?.accountName || 'PaySync / Counter 01';

  const handleCopyAccount = () => {
    navigator.clipboard.writeText(displayAccountNum);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2000);
  };

  // --- Handlers for POS Terminal Flow A ---
  const handleSimulateCardApproved = () => {
    setPosStep(2);
    setTimeout(() => {
      setPosStep(3);
      const generatedRRN = generateRRN();
      const generatedSession = generateSessionId();
      const ref = `${selectedTerminal.provider === 'OPay' ? 'OP' : 'MP'}_POS_${Date.now().toString().slice(-6)}`;
      const fee = calculatePOSFee(selectedTerminal.provider === 'OPay' ? 'opay_pos' : 'moniepoint_pos', totalAmount);
      const net = calculateNetSettlement(totalAmount, fee);

      const completedOrder: Order = {
        id: `ord-${Date.now().toString().slice(-6)}`,
        receiptNumber: `REC-${Math.floor(1000 + Math.random() * 9000)}`,
        items,
        subtotal,
        vatAmount,
        totalAmount,
        isVatApplied,
        paymentMethod: selectedTerminal.provider === 'OPay' ? 'opay_pos' : 'moniepoint_pos',
        status: 'paid',
        createdAt: Date.now(),
        cashierName,
        terminalId: selectedTerminal.serialNumber,
        webhookReference: ref,
        sessionId: generatedSession,
        rrn: generatedRRN,
        posFee: fee,
        netSettlement: net,
        auditFlag: 'normal',
      };

      speakAlert(`Card payment approved. ${totalAmount.toLocaleString()} ${activeCurrency} received.`);
      onPaymentSuccess(completedOrder);
    }, 800);
  };

  // --- Handlers for Mobile Money (M-Pesa STK Push / MTN MoMo) Flow B ---
  const handleDispatchStkPush = () => {
    setStkState('prompt_dispatched');
    speakAlert(`STK Push prompt sent to customer phone ${customerPhone}.`);
    setTimeout(() => {
      setStkState('pin_modal');
    }, 600);
  };

  const handleSimulateCustomerPinEntry = () => {
    setStkState('verifying');
    const adapter = findPaymentAdapter(method);

    setTimeout(() => {
      setStkState('confirmed');
      const verifyResult = adapter ? adapter.verify(`STK-${Date.now()}`) : { receiptCode: `MOMO-${Date.now()}` };
      setStkReceipt(verifyResult.receiptCode);

      const fee = calculateAdapterFee(method, totalAmount);
      const net = Math.max(0, totalAmount - fee);

      const completedOrder: Order = {
        id: `ord-${Date.now().toString().slice(-6)}`,
        receiptNumber: `REC-${countryProfile.code}-${Math.floor(1000 + Math.random() * 9000)}`,
        items,
        subtotal,
        vatAmount,
        totalAmount,
        isVatApplied,
        paymentMethod: method,
        status: 'paid',
        createdAt: Date.now(),
        cashierName,
        terminalId: 'MOBILE-STK',
        webhookReference: verifyResult.receiptCode,
        sessionId: `STK_SES_${Date.now()}`,
        rrn: verifyResult.receiptCode,
        posFee: fee,
        netSettlement: net,
        auditFlag: 'normal',
      };

      speakAlert(`${adapter?.brandName || 'Mobile Money'} confirmed. Receipt ${verifyResult.receiptCode}.`);
      onPaymentSuccess(completedOrder);
    }, 1100);
  };

  // --- Handlers for Stripe / Card Gateway Flow C ---
  const handleSimulateStripeCard = () => {
    setCardProcessingState('tapping');
    setTimeout(() => {
      setCardProcessingState('authorizing');
      setTimeout(() => {
        setCardProcessingState('success');
        const chargeId = `ch_${Date.now()}_stripe_${Math.floor(Math.random() * 10000)}`;
        setCardChargeRef(chargeId);
        const fee = calculateAdapterFee('stripe_card', totalAmount);
        const net = Math.max(0, totalAmount - fee);

        const completedOrder: Order = {
          id: `ord-${Date.now().toString().slice(-6)}`,
          receiptNumber: `REC-US-${Math.floor(1000 + Math.random() * 9000)}`,
          items,
          subtotal,
          vatAmount,
          totalAmount,
          isVatApplied,
          paymentMethod: 'stripe_card',
          status: 'paid',
          createdAt: Date.now(),
          cashierName,
          terminalId: 'STRIPE-READER-01',
          webhookReference: chargeId,
          sessionId: `STRIPE-PI-${Date.now()}`,
          rrn: chargeId,
          posFee: fee,
          netSettlement: net,
          auditFlag: 'normal',
        };

        speakAlert(`Card payment successful via Stripe. ${formatAmount(totalAmount)} cleared.`);
        onPaymentSuccess(completedOrder);
      }, 700);
    }, 600);
  };

  // --- Handlers for Bank Transfer Flow D ---
  const handleSimulateTransferReceived = () => {
    setTransferVerified(true);
    const fee = calculateAdapterFee(method, totalAmount);
    const net = Math.max(0, totalAmount - fee);

    const completedOrder: Order = {
      id: `ord-${Date.now().toString().slice(-6)}`,
      receiptNumber: `REC-${Math.floor(1000 + Math.random() * 9000)}`,
      items,
      subtotal,
      vatAmount,
      totalAmount,
      isVatApplied,
      paymentMethod: method,
      status: 'paid',
      createdAt: Date.now(),
      cashierName,
      terminalId: 'VIRTUAL-NUBAN',
      webhookReference: `TRF_${Date.now().toString().slice(-6)}`,
      sessionId: verifiedSender.sessionId,
      rrn: verifiedSender.rrn,
      senderName: verifiedSender.name,
      senderBank: verifiedSender.bank,
      posFee: fee,
      netSettlement: net,
      auditFlag: 'normal',
    };

    speakAlert(`Payment confirmed. ${totalAmount.toLocaleString()} Naira received.`);
    onPaymentSuccess(completedOrder);
  };

  // --- Handlers for Split Payment Flow E ---
  const totalPaidInSplit = splitLegs.reduce((sum, leg) => sum + (leg.amount || 0), 0);
  const remainingInSplit = Math.max(0, totalAmount - totalPaidInSplit);

  const handleAddSplitLeg = () => {
    const nextAmount = remainingInSplit > 0 ? remainingInSplit : 0;
    const newLeg: SplitLeg = {
      id: `leg-${Date.now()}`,
      method: (activeAdapters[0]?.id as PaymentMethod) || 'cash',
      amount: nextAmount,
      status: 'pending',
    };
    setSplitLegs((prev) => [...prev, newLeg]);
  };

  const handleUpdateLegAmount = (legId: string, amount: number) => {
    setSplitLegs((prev) => prev.map((l) => (l.id === legId ? { ...l, amount } : l)));
  };

  const handleRemoveSplitLeg = (legId: string) => {
    if (splitLegs.length <= 1) return;
    setSplitLegs((prev) => prev.filter((l) => l.id !== legId));
  };

  const handleVerifySplitLeg = (legId: string) => {
    setSplitLegs((prev) =>
      prev.map((l) =>
        l.id === legId
          ? {
              ...l,
              status: 'verified',
              reference: `${l.method.toUpperCase()}_${Date.now().toString().slice(-4)}`,
            }
          : l
      )
    );
  };

  const handleCompleteSplitPayment = () => {
    if (remainingInSplit > 0 || !splitLegs.every((l) => l.status === 'verified' || l.status === 'paid')) {
      return;
    }

    const totalFee = splitLegs.reduce((s, l) => s + calculateAdapterFee(l.method, l.amount), 0);
    const net = Math.max(0, totalAmount - totalFee);

    const completedOrder: Order = {
      id: `ord-${Date.now().toString().slice(-6)}`,
      receiptNumber: `REC-${Math.floor(1000 + Math.random() * 9000)}`,
      items,
      subtotal,
      vatAmount,
      totalAmount,
      isVatApplied,
      paymentMethod: 'split',
      splitLegs,
      status: 'paid',
      createdAt: Date.now(),
      cashierName,
      terminalId: selectedTerminal.serialNumber,
      webhookReference: `SPLIT_${Date.now().toString().slice(-6)}`,
      sessionId: generateSessionId(),
      rrn: generateRRN(),
      posFee: totalFee,
      netSettlement: net,
      auditFlag: 'normal',
    };

    speakAlert(`Split payment complete. ${formatAmount(totalAmount)} verified.`);
    onPaymentSuccess(completedOrder);
  };

  // --- Handlers for Cash & Multi-Currency Foreign Tender Flow F ---
  const isForeignTender = tenderCurrency !== activeCurrency;
  const fxCalculation = calculateForeignTenderConversion({
    billTotalInBase: totalAmount,
    baseCurrency: activeCurrency,
    tenderCurrency,
    tenderAmountReceived: tenderedCash,
    customRateBasePerUnitTender: isForeignTender && customFxRate > 0 ? customFxRate : undefined,
    ratesPerUsd: exchangeRates,
  });

  const handleSelectTenderCurrency = (nextCurr: ForeignTenderCurrencyCode) => {
    setTenderCurrency(nextCurr);
    if (nextCurr === activeCurrency) {
      setCustomFxRate(1);
      setTenderedCash(totalAmount);
    } else {
      const rate = getCrossExchangeRate(activeCurrency, nextCurr, exchangeRates);
      setCustomFxRate(rate);
      const req = rate > 0 ? Math.ceil((totalAmount / rate) * 100) / 100 : totalAmount;
      setTenderedCash(req);
    }
  };

  const handleCompleteCash = () => {
    const completedOrder: Order = {
      id: `ord-${Date.now().toString().slice(-6)}`,
      receiptNumber: `REC-${Math.floor(1000 + Math.random() * 9000)}`,
      items,
      subtotal,
      vatAmount,
      totalAmount,
      isVatApplied,
      paymentMethod: 'cash',
      status: 'paid',
      createdAt: Date.now(),
      cashierName,
      terminalId: selectedTerminal.serialNumber,
      posFee: 0,
      netSettlement: totalAmount,
      auditFlag: 'cash_override',
      currency: activeCurrency,
      ...(isForeignTender
        ? {
            foreignTenderCurrency: tenderCurrency,
            foreignTenderAmount: tenderedCash,
            exchangeRateApplied: fxCalculation.effectiveExchangeRate,
            foreignTenderChangeLocal: fxCalculation.changeDueInBaseCurrency,
            webhookReference: `FX_${tenderCurrency}_${tenderedCash}_AT_${fxCalculation.effectiveExchangeRate}`,
          }
        : {}),
    };

    speakAlert(
      isForeignTender
        ? `Foreign currency sale completed. Received ${formatCurrency(
            tenderedCash,
            tenderCurrency
          )}, recorded ${formatAmount(totalAmount)} in local ledger.`
        : `Cash sale completed. ${formatAmount(totalAmount)} recorded in register.`
    );
    onPaymentSuccess(completedOrder);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
      <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
        {/* Modal Top Bar */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs uppercase font-bold text-slate-400 tracking-wider">
                Smart POS Checkout
              </span>
              <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-slate-800 text-emerald-400 border border-slate-700">
                {countryProfile.flag} {countryProfile.name}
              </span>
            </div>
            <div className="text-xl font-bold tracking-tight text-white flex items-center gap-2 mt-0.5">
              <span>Amount Due:</span>
              <span className="tabular-nums text-emerald-400 font-extrabold">{formatAmount(totalAmount)}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-md transition-colors cursor-pointer"
            aria-label="Close checkout"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* Dynamic Channel Selector Pills based on activeAdapters */}
        <div className="p-3 bg-slate-100 border-b border-slate-200 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
          {activeAdapters.map((adapter) => {
            const isSelected = method === adapter.id;
            return (
              <button
                key={adapter.id}
                type="button"
                onClick={() => setMethod(adapter.id as PaymentMethod)}
                className={`flex items-center gap-2 px-3 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                  isSelected
                    ? 'text-white shadow-xs'
                    : 'bg-white text-slate-700 hover:bg-slate-200'
                }`}
                style={isSelected ? { backgroundColor: adapter.accentColor } : {}}
              >
                {adapter.category === 'mobile_money' && <Smartphone className="w-3.5 h-3.5" />}
                {adapter.category === 'pos_terminal' && <CreditCard className="w-3.5 h-3.5" />}
                {adapter.category === 'card_gateway' && <CreditCard className="w-3.5 h-3.5" />}
                {adapter.category === 'bank_transfer' && <Building2 className="w-3.5 h-3.5" />}
                {adapter.category === 'cash' && <Banknote className="w-3.5 h-3.5" />}
                <span>{adapter.name}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setMethod('split')}
            className={`flex items-center gap-2 px-3 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer whitespace-nowrap ${
              method === 'split'
                ? 'bg-amber-600 text-white shadow-xs'
                : 'bg-white text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Split className="w-3.5 h-3.5" />
            <span>Split Payment</span>
          </button>
        </div>

        {/* Modal Dynamic Content */}
        <div className="p-6 overflow-y-auto flex-1">
          {/* FLOW A: POS Terminal Push (Moniepoint, OPay, or Squad GTCO) */}
          {(method === 'moniepoint_pos' || method === 'opay_pos' || method === 'squad_pos') && (
            <div className="space-y-6">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-10 h-10 rounded-lg flex items-center justify-center text-white ${
                        method === 'squad_pos'
                          ? 'bg-orange-600'
                          : method === 'opay_pos'
                          ? 'bg-emerald-600'
                          : 'bg-blue-600'
                      }`}
                    >
                      <CreditCard className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="font-bold text-slate-900 text-sm">
                        Push to {method === 'squad_pos' ? 'Squad by GTCO Smart POS' : method === 'opay_pos' ? 'OPay Smart POS' : 'Moniepoint Terminal'}
                      </h4>
                      <p className="text-xs text-slate-500">
                        Target Device: {selectedTerminal.serialNumber} ({selectedTerminal.name})
                      </p>
                    </div>
                  </div>
                  <span className="text-xs px-2.5 py-1 bg-emerald-100 text-emerald-800 font-semibold rounded-md">
                    Terminal Paired
                  </span>
                </div>
              </div>

              {/* State Machine Step Indicator */}
              <div className="py-2">
                <div className="text-xs font-semibold uppercase text-slate-400 mb-3 tracking-wide">
                  Transaction State Machine:
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div
                    className={`p-3 rounded-lg border text-center transition-all ${
                      posStep >= 1
                        ? 'bg-blue-50 border-blue-300 text-blue-900'
                        : 'bg-slate-50 border-slate-200 text-slate-400'
                    }`}
                  >
                    <div className="text-xs font-bold">1. Amount Locked</div>
                    <div className="text-[11px] mt-1 font-mono tabular-nums">{formatAmount(totalAmount)}</div>
                  </div>

                  <div
                    className={`p-3 rounded-lg border text-center transition-all ${
                      posStep >= 2
                        ? 'bg-blue-50 border-blue-300 text-blue-900'
                        : 'bg-slate-50 border-slate-200 text-slate-400'
                    }`}
                  >
                    <div className="text-xs font-bold">2. Card / PIN</div>
                    <div className="text-[11px] mt-1 text-slate-500">
                      {posStep >= 2 ? 'Card Inserted' : 'Awaiting Tap'}
                    </div>
                  </div>

                  <div
                    className={`p-3 rounded-lg border text-center transition-all ${
                      posStep >= 3
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                        : 'bg-slate-50 border-slate-200 text-slate-400'
                    }`}
                  >
                    <div className="text-xs font-bold">3. Switch Approved</div>
                    <div className="text-[11px] mt-1 text-slate-500">
                      {posStep >= 3 ? 'Webhook Confirmed' : 'Waiting Switch'}
                    </div>
                  </div>
                </div>
              </div>

              {/* Simulation Action Buttons */}
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={handleSimulateCardApproved}
                  className={`w-full py-3.5 px-4 text-white font-bold text-sm rounded-xl transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer active:scale-95 ${
                    method === 'squad_pos'
                      ? 'bg-orange-600 hover:bg-orange-700'
                      : method === 'opay_pos'
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-blue-600 hover:bg-blue-700'
                  }`}
                >
                  <CreditCard className="w-4 h-4" />
                  <span>Simulate Customer Card Insert & PIN Approval ({formatAmount(totalAmount)})</span>
                </button>
                <p className="text-center text-xs text-slate-400">
                  Sends automated payload trigger to test hardware push response without physical device.
                </p>
              </div>
            </div>
          )}

          {/* FLOW B: Mobile Money (Safaricom M-Pesa STK Push / MTN MoMo) */}
          {activeAdapterObj?.category === 'mobile_money' && (
            <div className="space-y-5">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div
                      className="w-10 h-10 rounded-lg flex items-center justify-center text-white"
                      style={{ backgroundColor: activeAdapterObj.accentColor }}
                    >
                      <Smartphone className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="font-bold text-slate-900 text-sm">
                        {activeAdapterObj.name}
                      </h4>
                      <p className="text-xs text-slate-500">
                        Zero POS hardware required • Direct STK Push to customer's mobile phone
                      </p>
                    </div>
                  </div>
                  <span className="text-xs px-2.5 py-1 bg-emerald-100 text-emerald-800 font-semibold rounded-md">
                    Daraja / MoMo Live
                  </span>
                </div>

                {/* Customer Phone Number Input */}
                <div className="pt-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Customer Mobile Number:
                  </label>
                  <div className="flex items-center gap-2">
                    <span className="px-3 py-2 bg-slate-200 text-slate-700 rounded-lg font-mono font-bold text-xs">
                      {countryProfile.phonePrefix}
                    </span>
                    <input
                      type="tel"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder={countryProfile.phonePlaceholder}
                      className="flex-1 px-3 py-2 text-sm font-bold font-mono border border-slate-300 rounded-lg text-slate-900 focus:ring-2 focus:ring-emerald-500"
                    />
                    <button
                      type="button"
                      onClick={handleDispatchStkPush}
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-lg transition flex items-center gap-1.5 cursor-pointer shadow-xs"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Send STK Prompt</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* STK Push State Machine / Interactive Phone Simulation */}
              {stkState === 'prompt_dispatched' && (
                <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-3 text-emerald-900">
                  <Loader2 className="w-5 h-5 animate-spin text-emerald-600 shrink-0" />
                  <div className="text-xs">
                    <div className="font-bold">Prompt dispatched to {countryProfile.phonePrefix} {customerPhone}</div>
                    <div className="text-emerald-700">Awaiting customer to view SIM Toolkit popup...</div>
                  </div>
                </div>
              )}

              {(stkState === 'pin_modal' || stkState === 'verifying') && (
                <div className="p-5 bg-slate-900 text-white rounded-2xl shadow-xl border border-slate-800 space-y-4 animate-in fade-in zoom-in-95">
                  <div className="flex items-center justify-between text-xs pb-2 border-b border-slate-800">
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                      <span className="font-bold text-slate-300">
                        SIM Toolkit Simulation • {activeAdapterObj.brandName}
                      </span>
                    </div>
                    <span className="text-[10px] text-slate-500 font-mono">STK-USSD v3.1</span>
                  </div>

                  <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 text-center space-y-2">
                    <div className="text-xs text-slate-400 uppercase font-semibold">
                      Payment Authorization Request
                    </div>
                    <div className="text-lg font-black text-emerald-400 tabular-nums">
                      {formatAmount(totalAmount)}
                    </div>
                    <div className="text-xs text-slate-300">
                      Do you want to pay <strong>{formatAmount(totalAmount)}</strong> to{' '}
                      <strong>PaySync Store</strong>?
                    </div>

                    <div className="pt-2 flex justify-center items-center gap-2">
                      <Lock className="w-4 h-4 text-slate-500" />
                      <span className="text-xs text-slate-400">PIN:</span>
                      <span className="font-mono text-base tracking-widest text-white">••••</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      disabled={stkState === 'verifying'}
                      onClick={handleSimulateCustomerPinEntry}
                      className="w-full py-2.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer shadow-md"
                    >
                      {stkState === 'verifying' ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Verifying M-Pesa / MoMo Webhook Callback...</span>
                        </>
                      ) : (
                        <>
                          <Check className="w-4 h-4" />
                          <span>Simulate Customer Enters PIN & Authorizes Payment</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}

              {stkState === 'idle' && (
                <div className="p-4 bg-slate-50 rounded-xl border border-dashed border-slate-300 text-center text-xs text-slate-500">
                  Click <strong>"Send STK Prompt"</strong> to simulate dispatching the prompt to the customer's mobile phone.
                </div>
              )}
            </div>
          )}

          {/* FLOW C: Stripe / Card Gateway */}
          {activeAdapterObj?.id === 'stripe_card' && (
            <div className="space-y-5">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-indigo-600 flex items-center justify-center text-white">
                      <CreditCard className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="font-bold text-slate-900 text-sm">
                        Stripe Smart Card Gateway
                      </h4>
                      <p className="text-xs text-slate-500">
                        Supports Visa, Mastercard, Apple Pay & Contactless NFC Readers
                      </p>
                    </div>
                  </div>
                  <span className="text-xs px-2.5 py-1 bg-indigo-100 text-indigo-800 font-semibold rounded-md">
                    3D-Secure 2.0
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-2">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Cardholder Name</label>
                    <input
                      type="text"
                      value={cardHolder}
                      onChange={(e) => setCardHolder(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg text-slate-900 font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Card Number</label>
                    <input
                      type="text"
                      value={cardNumber}
                      onChange={(e) => setCardNumber(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg text-slate-900 font-mono font-bold"
                    />
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handleSimulateStripeCard}
                disabled={cardProcessingState !== 'ready'}
                className="w-full py-3.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm rounded-xl transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer active:scale-95 disabled:opacity-50"
              >
                {cardProcessingState === 'tapping' && <Loader2 className="w-4 h-4 animate-spin" />}
                {cardProcessingState === 'authorizing' && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>
                  {cardProcessingState === 'ready' && `Simulate Contactless Card Tap (${formatAmount(totalAmount)})`}
                  {cardProcessingState === 'tapping' && 'Communicating with Card Reader...'}
                  {cardProcessingState === 'authorizing' && 'Processing 3D-Secure with Visa...'}
                  {cardProcessingState === 'success' && 'PaymentIntent Confirmed!'}
                </span>
              </button>
            </div>
          )}

          {/* FLOW D: Instant Bank Transfer (Dynamic Virtual Account) */}
          {(activeAdapterObj?.category === 'bank_transfer' || method === 'bank_transfer') && (
            <div className="space-y-6">
              <div className="p-4 rounded-xl bg-purple-50 border border-purple-200 flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs uppercase font-bold text-purple-700 tracking-wider">
                      {activeSettlementAccount ? 'Direct Settlement Bank Account' : (activeAdapterObj?.name || 'Dynamic Virtual NUBAN Account')}
                    </span>
                    {activeSettlementAccount && (
                      <span className="text-[9px] font-mono font-bold bg-emerald-100 text-emerald-800 px-1.5 py-0.2 rounded border border-emerald-300">
                        DIRECT SETTLEMENT ACTIVE
                      </span>
                    )}
                  </div>
                  <div className="text-2xl font-black font-mono tracking-wider text-purple-950 mt-1">
                    {displayAccountNum}
                  </div>
                  <div className="text-xs text-purple-800 mt-0.5">
                    Bank: <strong>{displayBankName}</strong> • Name: <strong>{displayAccountName}</strong>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleCopyAccount}
                  className="p-2.5 bg-white border border-purple-300 hover:bg-purple-100 text-purple-800 rounded-lg text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
                >
                  {isCopied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                  <span>{isCopied ? 'Copied' : 'Copy'}</span>
                </button>
              </div>

              {/* Expiry Timer & Auto Listener Status */}
              <div className="flex items-center justify-between p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-slate-500" />
                  <span className="text-slate-600">Dynamic Account Expires in:</span>
                  <span className="font-mono font-bold text-slate-900 tabular-nums">
                    {formatTimer(countdownSeconds)}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 text-emerald-700 font-semibold">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  <span>Real-Time Switch Listener Active</span>
                </div>
              </div>

              {/* Simulation button for demo */}
              {!transferVerified ? (
                <div className="space-y-3">
                  <button
                    type="button"
                    onClick={handleSimulateTransferReceived}
                    className="w-full py-3.5 px-4 bg-purple-600 hover:bg-purple-700 text-white font-bold text-sm rounded-xl transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer active:scale-95"
                  >
                    <Building2 className="w-4 h-4" />
                    <span>Simulate Inward Bank Transfer Credit ({formatAmount(totalAmount)})</span>
                  </button>
                  <p className="text-center text-xs text-slate-400">
                    Triggers webhook simulation to test the instant switch listener without genuine funds.
                  </p>
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-300 space-y-3">
                  <div className="flex items-center gap-2 text-emerald-800 font-bold text-sm">
                    <CheckCircle className="w-5 h-5 text-emerald-600" />
                    <span>Payment Received & Cryptographically Verified!</span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs bg-white p-3 rounded-lg border border-emerald-200">
                    <div>
                      <span className="text-slate-500">Sender Name:</span>
                      <div className="font-bold text-slate-900">{verifiedSender.name}</div>
                    </div>
                    <div>
                      <span className="text-slate-500">Sender Bank:</span>
                      <div className="font-bold text-slate-900">{verifiedSender.bank}</div>
                    </div>
                    <div>
                      <span className="text-slate-500">Amount Received:</span>
                      <div className="font-extrabold text-emerald-800 text-sm tabular-nums">
                        {formatAmount(totalAmount)}
                      </div>
                    </div>
                    <div>
                      <span className="text-slate-500">Retrieval Ref (RRN):</span>
                      <div className="font-mono text-slate-800">{verifiedSender.rrn}</div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* FLOW E: Smart Split-Payment Engine */}
          {method === 'split' && (
            <div className="space-y-5">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="flex items-center justify-between text-xs mb-2">
                  <span className="font-bold text-slate-700">Split Payment Allocation:</span>
                  <span className="font-semibold tabular-nums text-slate-900">
                    Paid: {formatAmount(totalPaidInSplit)} / {formatAmount(totalAmount)}
                  </span>
                </div>
                {/* Progress bar */}
                <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-emerald-600 transition-all duration-300"
                    style={{ width: `${Math.min(100, (totalPaidInSplit / totalAmount) * 100)}%` }}
                  />
                </div>
                {remainingInSplit > 0 ? (
                  <div className="text-xs font-bold text-amber-700 mt-2 flex items-center justify-between">
                    <span>Partially Paid Status</span>
                    <span className="tabular-nums">Remaining: {formatAmount(remainingInSplit)}</span>
                  </div>
                ) : (
                  <div className="text-xs font-bold text-emerald-700 mt-2 flex items-center gap-1.5">
                    <CheckCircle className="w-3.5 h-3.5" />
                    <span>All legs fully allocated and ready to complete!</span>
                  </div>
                )}
              </div>

              {/* Legs list */}
              <div className="space-y-3">
                {splitLegs.map((leg, index) => (
                  <div
                    key={leg.id}
                    className={`p-3.5 rounded-xl border transition-all ${
                      leg.status === 'verified' || leg.status === 'paid'
                        ? 'bg-emerald-50/60 border-emerald-200'
                        : 'bg-white border-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-400">Leg {index + 1}:</span>
                        <select
                          value={leg.method}
                          onChange={(e) => {
                            const newMethod = e.target.value as PaymentMethod;
                            setSplitLegs((prev) =>
                              prev.map((l) => (l.id === leg.id ? { ...l, method: newMethod } : l))
                            );
                          }}
                          disabled={leg.status !== 'pending'}
                          className="text-xs font-semibold px-2 py-1 border border-slate-300 rounded bg-white text-slate-800"
                        >
                          <option value="cash">Cash Tender</option>
                          {activeAdapters.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-xs text-slate-500">Amount:</span>
                        <input
                          type="number"
                          value={leg.amount}
                          onChange={(e) => handleUpdateLegAmount(leg.id, Number(e.target.value))}
                          disabled={leg.status !== 'pending'}
                          className="w-28 text-xs font-bold font-mono px-2 py-1 border border-slate-300 rounded text-right tabular-nums"
                        />
                        {splitLegs.length > 1 && leg.status === 'pending' && (
                          <button
                            type="button"
                            onClick={() => handleRemoveSplitLeg(leg.id)}
                            className="p-1 text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                            title="Remove leg"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between">
                      <div className="text-[11px]">
                        {leg.status === 'verified' || leg.status === 'paid' ? (
                          <span className="text-emerald-700 font-bold flex items-center gap-1">
                            <CheckCircle className="w-3.5 h-3.5" />
                            <span>Paid & Verified ({leg.reference || 'Cash Received'})</span>
                          </span>
                        ) : (
                          <span className="text-amber-700 font-medium">Pending Settlement</span>
                        )}
                      </div>

                      {leg.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => handleVerifySplitLeg(leg.id)}
                          className="px-2.5 py-1 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded transition-colors cursor-pointer"
                        >
                          Verify Leg
                        </button>
                      )}
                    </div>
                  </div>
                ))}

                <button
                  type="button"
                  onClick={handleAddSplitLeg}
                  className="w-full py-2 border border-dashed border-slate-300 hover:border-slate-400 text-slate-600 text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Another Payment Leg</span>
                </button>
              </div>

              {/* Complete split button */}
              <button
                type="button"
                onClick={handleCompleteSplitPayment}
                disabled={remainingInSplit > 0 || !splitLegs.every((l) => l.status === 'verified' || l.status === 'paid')}
                className={`w-full py-3 px-4 font-bold text-sm rounded-xl transition-all shadow-md flex items-center justify-center gap-2 ${
                  remainingInSplit === 0 && splitLegs.every((l) => l.status === 'verified' || l.status === 'paid')
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer active:scale-95'
                    : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                }`}
              >
                <CheckCircle className="w-4 h-4" />
                <span>Complete Split Order ({formatAmount(totalAmount)})</span>
              </button>
            </div>
          )}

          {/* FLOW F: Physical Cash & Multi-Currency Foreign Tender Payment */}
          {method === 'cash' && (
            <div className="space-y-5">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500 font-medium">
                    Ledger Bill Total ({activeCurrency}):
                  </span>
                  <span className="font-extrabold text-slate-900 text-base font-mono tabular-nums">
                    {formatAmount(totalAmount)}
                  </span>
                </div>

                {/* Multi-Currency Tender Currency Switcher */}
                <div className="p-3 rounded-lg bg-white border border-[#E2E8F0] space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-700">
                      Accept Tender Currency (Local Cash, Foreign FX, or Stablecoin):
                    </span>
                    <span className="text-[10px] font-mono font-bold text-blue-600 uppercase">
                      Multi-Currency Engine
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      ['NGN', 'USD', 'EUR', 'GBP', 'KES', 'ZAR', 'GHS', 'USDT', 'USDC'] as ForeignTenderCurrencyCode[]
                    ).map((curr) => {
                      const isSelected = tenderCurrency === curr;
                      return (
                        <button
                          key={curr}
                          type="button"
                          onClick={() => handleSelectTenderCurrency(curr)}
                          className={`px-2.5 py-1 rounded-md text-xs font-mono font-bold border transition cursor-pointer ${
                            isSelected
                              ? 'bg-slate-900 text-white border-slate-900 shadow-2xs'
                              : 'bg-[#F8FAFC] text-slate-700 border-[#E2E8F0] hover:bg-slate-100'
                          }`}
                        >
                          {curr === activeCurrency ? `${curr} (Base)` : curr}
                        </button>
                      );
                    })}
                  </div>

                  {isForeignTender && (
                    <div className="pt-2 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          Exchange Rate (1 {tenderCurrency} in {activeCurrency}):
                        </label>
                        <input
                          type="number"
                          step="any"
                          value={customFxRate}
                          onChange={(e) => setCustomFxRate(Number(e.target.value))}
                          className="w-full px-2.5 py-1.5 text-xs font-mono font-bold border border-slate-300 rounded-lg bg-[#F8FAFC] text-slate-900"
                        />
                      </div>
                      <div className="flex flex-col justify-end">
                        <div className="p-2 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-between">
                          <span className="text-[11px] font-semibold text-blue-800">
                            Required in {tenderCurrency}:
                          </span>
                          <span className="font-mono font-black text-blue-950 text-xs tabular-nums">
                            {formatCurrency(fxCalculation.requiredTenderAmount, tenderCurrency)}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Amount Tendered by Customer ({tenderCurrency}):
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={tenderedCash}
                    onChange={(e) => setTenderedCash(Number(e.target.value))}
                    className="w-full px-3 py-2 text-lg font-bold font-mono border border-slate-300 rounded-lg text-slate-900 tabular-nums focus:ring-2 focus:ring-blue-500"
                  />
                  {isForeignTender && (
                    <p className="text-[11px] font-mono text-slate-500 mt-1">
                      Local Ledger Equivalent:{' '}
                      <strong className="text-slate-900">
                        {formatAmount(fxCalculation.equivalentInBaseCurrency)}
                      </strong>{' '}
                      (@ 1 {tenderCurrency} = {formatAmount(fxCalculation.effectiveExchangeRate)})
                    </p>
                  )}
                </div>

                {/* Quick denomination pills */}
                <div className="flex flex-wrap gap-2 pt-1">
                  {(isForeignTender
                    ? [
                        fxCalculation.requiredTenderAmount,
                        Math.ceil(fxCalculation.requiredTenderAmount / 10) * 10,
                        Math.ceil(fxCalculation.requiredTenderAmount / 50) * 50,
                        100,
                        500,
                      ]
                    : [
                        totalAmount,
                        Math.ceil(totalAmount / 500) * 500,
                        Math.ceil(totalAmount / 1000) * 1000,
                        5000,
                        10000,
                      ]
                  ).map((preset, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setTenderedCash(preset)}
                      className="px-2.5 py-1 text-xs font-semibold font-mono bg-white border border-slate-300 hover:bg-slate-100 rounded-md tabular-nums cursor-pointer"
                    >
                      {formatCurrency(preset, tenderCurrency)}
                    </button>
                  ))}
                </div>

                {/* Change calculation */}
                <div className="pt-3 border-t border-slate-200 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-600">
                    Change Due to Customer ({activeCurrency} Drawer):
                  </span>
                  <span
                    className={`text-base font-extrabold font-mono tabular-nums ${
                      fxCalculation.isSufficient ? 'text-emerald-700' : 'text-rose-600'
                    }`}
                  >
                    {fxCalculation.isSufficient
                      ? `${formatAmount(fxCalculation.changeDueInBaseCurrency)}${
                          isForeignTender
                            ? ` (${formatCurrency(fxCalculation.changeDueInTenderCurrency, tenderCurrency)})`
                            : ''
                        }`
                      : `Short by ${formatAmount(fxCalculation.shortfallInBaseCurrency)}`}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleCompleteCash}
                disabled={!fxCalculation.isSufficient}
                className={`w-full py-3.5 px-4 font-bold text-sm rounded-xl transition-all shadow-md flex items-center justify-center gap-2 ${
                  fxCalculation.isSufficient
                    ? 'bg-slate-900 hover:bg-slate-800 text-white cursor-pointer active:scale-95'
                    : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                }`}
              >
                <CheckCircle className="w-4 h-4" />
                <span>
                  {isForeignTender
                    ? `Confirm ${formatCurrency(tenderedCash, tenderCurrency)} Received (Ledger: ${formatAmount(
                        totalAmount
                      )})`
                    : `Confirm Cash Received (${formatAmount(totalAmount)})`}
                </span>
              </button>
            </div>
          )}
        </div>

        {/* Modal Bottom Lock Bar (Anti-Fake Alert rule) */}
        <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500 shrink-0">
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Anti-Fake Alert Lock: Receipts strictly locked until gateway / switch verification</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            Cancel Sale
          </button>
        </div>
      </div>
    </div>
  );
};
