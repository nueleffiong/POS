import React, { useState, useEffect } from 'react';
import { CartItem, PaymentMethod, SplitLeg, Order, TerminalDevice } from '../types/pos';
import {
  formatNaira,
  calculatePOSFee,
  calculateNetSettlement,
  generateSessionId,
  generateRRN,
  generateVirtualAccountNumber,
} from '../utils/reconciliation';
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
  const [method, setMethod] = useState<PaymentMethod | 'split'>(initialMethod);

  // Flow A: POS Terminal state machine: 1 = locked, 2 = card inserted, 3 = confirmed
  const [posStep, setPosStep] = useState<1 | 2 | 3>(1);
  const [selectedTerminal, setSelectedTerminal] = useState<TerminalDevice>(
    terminals.find((t) => (initialMethod === 'opay_pos' ? t.provider === 'OPay' : t.provider === 'Moniepoint')) ||
      terminals[0]
  );

  // Flow B: Dynamic Virtual Account state
  const [virtualAccount, setVirtualAccount] = useState(() => generateVirtualAccountNumber('01'));
  const [countdownSeconds, setCountdownSeconds] = useState(600); // 10:00
  const [isCopied, setIsCopied] = useState(false);
  const [transferVerified, setTransferVerified] = useState(false);
  const [verifiedSender, setVerifiedSender] = useState({
    name: 'Chinedu Eze',
    bank: 'OPay',
    accountMasked: '•••• 4892',
    sessionId: generateSessionId(),
    rrn: generateRRN(),
  });

  // Flow C: Split Payment Engine state
  const [splitLegs, setSplitLegs] = useState<SplitLeg[]>([
    {
      id: 'leg-1',
      method: 'cash',
      amount: Math.round(totalAmount * 0.4),
      status: 'pending',
    },
    {
      id: 'leg-2',
      method: 'moniepoint_pos',
      amount: Math.round(totalAmount * 0.6),
      status: 'pending',
    },
  ]);

  // Flow D: Cash Payment state
  const [tenderedCash, setTenderedCash] = useState<number>(totalAmount);

  // Countdown timer for virtual account
  useEffect(() => {
    if (method !== 'bank_transfer' || transferVerified) return;
    const interval = setInterval(() => {
      setCountdownSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [method, transferVerified]);

  // Format countdown mm:ss
  const formatTimer = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const secs = sec % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const handleCopyAccount = () => {
    navigator.clipboard.writeText(virtualAccount);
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

      // Create verified order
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
        senderName: 'Customer Cardholder',
        senderBank: selectedTerminal.provider,
        posFee: fee,
        netSettlement: net,
        auditFlag: 'normal',
      };

      speakAlert(`POS Approved. ${totalAmount.toLocaleString()} Naira settled on ${selectedTerminal.provider} Terminal.`);
      onPaymentSuccess(completedOrder);
    }, 1200);
  };

  // --- Handlers for Bank Transfer Flow B ---
  const handleSimulateCustomerTransfer = () => {
    const sender = {
      name: 'Chinedu Eze',
      bank: 'OPay',
      accountMasked: '•••• 4892',
      sessionId: generateSessionId(),
      rrn: generateRRN(),
    };
    setVerifiedSender(sender);
    setTransferVerified(true);

    const fee = calculatePOSFee('bank_transfer', totalAmount);
    const net = calculateNetSettlement(totalAmount, fee);

    const completedOrder: Order = {
      id: `ord-${Date.now().toString().slice(-6)}`,
      receiptNumber: `REC-${Math.floor(1000 + Math.random() * 9000)}`,
      items,
      subtotal,
      vatAmount,
      totalAmount,
      isVatApplied,
      paymentMethod: 'bank_transfer',
      status: 'paid',
      createdAt: Date.now(),
      cashierName,
      terminalId: selectedTerminal.serialNumber,
      webhookReference: `WH_NIP_${Date.now().toString().slice(-6)}`,
      sessionId: sender.sessionId,
      rrn: sender.rrn,
      senderName: sender.name,
      senderBank: sender.bank,
      posFee: fee,
      netSettlement: net,
      auditFlag: 'normal',
    };

    // Voice announcement per user brief
    speakAlert(`Alert: ${totalAmount.toLocaleString()} Naira received from ${sender.name} via ${sender.bank}`);
    onPaymentSuccess(completedOrder);
  };

  // --- Handlers for Split Payment Flow C ---
  const totalPaidInSplit = splitLegs
    .filter((l) => l.status === 'verified' || l.status === 'paid')
    .reduce((s, l) => s + l.amount, 0);
  const remainingInSplit = Math.max(0, totalAmount - totalPaidInSplit);

  const handleVerifySplitLeg = (legId: string) => {
    setSplitLegs((prev) =>
      prev.map((leg) => {
        if (leg.id === legId) {
          return {
            ...leg,
            status: 'verified',
            reference: `REF_${Date.now().toString().slice(-6)}`,
            timestamp: Date.now(),
          };
        }
        return leg;
      })
    );
  };

  const handleUpdateLegAmount = (legId: string, amount: number) => {
    setSplitLegs((prev) =>
      prev.map((leg) => (leg.id === legId ? { ...leg, amount: Math.max(0, amount) } : leg))
    );
  };

  const handleAddSplitLeg = () => {
    const newLeg: SplitLeg = {
      id: `leg-${Date.now().toString().slice(-4)}`,
      method: 'opay_pos',
      amount: remainingInSplit > 0 ? remainingInSplit : 5000,
      status: 'pending',
    };
    setSplitLegs([...splitLegs, newLeg]);
  };

  const handleRemoveSplitLeg = (id: string) => {
    if (splitLegs.length <= 1) return;
    setSplitLegs(splitLegs.filter((l) => l.id !== id));
  };

  const handleCompleteSplitPayment = () => {
    const isAllPaid = splitLegs.every((l) => l.status === 'verified' || l.status === 'paid');
    const totalAllocated = splitLegs.reduce((s, l) => s + l.amount, 0);

    if (totalAllocated < totalAmount || !isAllPaid) return;

    const totalFee = splitLegs.reduce((s, l) => s + calculatePOSFee(l.method, l.amount), 0);
    const net = calculateNetSettlement(totalAmount, totalFee);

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

    speakAlert(`Split payment complete. ${totalAmount.toLocaleString()} Naira verified.`);
    onPaymentSuccess(completedOrder);
  };

  // --- Handlers for Cash Flow D ---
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
    };

    speakAlert(`Cash sale completed. ${totalAmount.toLocaleString()} Naira recorded in register.`);
    onPaymentSuccess(completedOrder);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
      <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden border border-slate-200">
        {/* Modal Top Bar */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div>
            <div className="text-xs uppercase font-bold text-slate-400 tracking-wider">
              Smart POS Checkout
            </div>
            <div className="text-xl font-bold tracking-tight text-white flex items-center gap-2 mt-0.5">
              <span>Amount Due:</span>
              <span className="tabular-nums text-emerald-400 font-extrabold">{formatNaira(totalAmount)}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-md transition-colors"
            aria-label="Close checkout"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* Channel Selector Pills */}
        <div className="p-3 bg-slate-100 border-b border-slate-200 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
          <button
            type="button"
            onClick={() => setMethod('moniepoint_pos')}
            className={`flex items-center gap-2 px-3 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer whitespace-nowrap ${
              method === 'moniepoint_pos'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-white text-slate-700 hover:bg-slate-200'
            }`}
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span>Moniepoint POS</span>
          </button>

          <button
            type="button"
            onClick={() => setMethod('opay_pos')}
            className={`flex items-center gap-2 px-3 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer whitespace-nowrap ${
              method === 'opay_pos'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'bg-white text-slate-700 hover:bg-slate-200'
            }`}
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span>OPay POS</span>
          </button>

          <button
            type="button"
            onClick={() => setMethod('bank_transfer')}
            className={`flex items-center gap-2 px-3 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer whitespace-nowrap ${
              method === 'bank_transfer'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'bg-white text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>Instant Transfer</span>
          </button>

          <button
            type="button"
            onClick={() => setMethod('cash')}
            className={`flex items-center gap-2 px-3 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer whitespace-nowrap ${
              method === 'cash'
                ? 'bg-slate-800 text-white shadow-xs'
                : 'bg-white text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Banknote className="w-3.5 h-3.5" />
            <span>Cash Tender</span>
          </button>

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
          {/* FLOW A: POS Terminal Push (Moniepoint or OPay) */}
          {(method === 'moniepoint_pos' || method === 'opay_pos') && (
            <div className="space-y-6">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-10 h-10 rounded-lg flex items-center justify-center text-white ${
                        method === 'opay_pos' ? 'bg-emerald-600' : 'bg-blue-600'
                      }`}
                    >
                      <CreditCard className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="font-bold text-slate-900 text-sm">
                        Push to {method === 'opay_pos' ? 'OPay Smart POS' : 'Moniepoint Terminal'}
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
                    <div className="text-[11px] mt-1 font-mono tabular-nums">{formatNaira(totalAmount)}</div>
                  </div>

                  <div
                    className={`p-3 rounded-lg border text-center transition-all ${
                      posStep >= 2
                        ? 'bg-blue-50 border-blue-300 text-blue-900'
                        : 'bg-slate-50 border-slate-200 text-slate-400'
                    }`}
                  >
                    <div className="text-xs font-bold">2. Card / PIN</div>
                    <div className="text-[11px] mt-1">
                      {posStep === 1 && 'Waiting for tap...'}
                      {posStep >= 2 && 'Card Inserted & Verified'}
                    </div>
                  </div>

                  <div
                    className={`p-3 rounded-lg border text-center transition-all ${
                      posStep === 3
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                        : 'bg-slate-50 border-slate-200 text-slate-400'
                    }`}
                  >
                    <div className="text-xs font-bold">3. Webhook Confirmed</div>
                    <div className="text-[11px] mt-1">
                      {posStep === 3 ? 'Auto-Settled' : 'Awaiting Switch'}
                    </div>
                  </div>
                </div>
              </div>

              {/* Status Message */}
              {posStep < 3 ? (
                <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-3">
                  <Loader2 className="w-5 h-5 text-amber-600 animate-spin shrink-0 mt-0.5" />
                  <div>
                    <div className="text-xs font-bold text-amber-900">
                      Pushing {formatNaira(totalAmount)} to Physical Terminal (SN: {selectedTerminal.serialNumber})...
                    </div>
                    <div className="text-xs text-amber-700 mt-1">
                      Amount is now locked on terminal screen. Cashier does not need to retype amount.
                      Anti-Fake Alert lock is active until webhook fires.
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-3">
                  <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-xs font-bold text-emerald-900">
                      Payment Approved & Settled via Webhook!
                    </div>
                    <div className="text-xs text-emerald-700 mt-1">
                      Reference: <span className="font-mono font-semibold">MP_POS_20261102_88921</span> · RRN:{' '}
                      <span className="font-mono">{generateRRN()}</span>
                    </div>
                  </div>
                </div>
              )}

              {/* Interactive Demo Simulation Button */}
              {posStep < 3 && (
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={handleSimulateCardApproved}
                    className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm rounded-xl transition-all shadow-md active:scale-95 flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <CheckCircle className="w-4 h-4" />
                    <span>[Demo] Simulate Customer Card Approved</span>
                  </button>
                  <p className="text-[11px] text-center text-slate-500 mt-2">
                    Simulates customer inserting card & entering PIN on terminal with instant webhook callback.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* FLOW B: Dynamic Bank Transfer (Dynamic Virtual Account) */}
          {method === 'bank_transfer' && (
            <div className="space-y-5">
              {!transferVerified ? (
                <>
                  <div className="p-5 rounded-xl bg-indigo-900 text-white shadow-md relative overflow-hidden">
                    <div className="flex items-center justify-between text-xs text-indigo-200 font-semibold mb-2">
                      <span>DYNAMIC VIRTUAL ACCOUNT (MONIEPOINT MFB)</span>
                      <div className="flex items-center gap-1 bg-indigo-800/80 px-2 py-0.5 rounded text-amber-300 tabular-nums">
                        <Clock className="w-3.5 h-3.5" />
                        <span>Expires in {formatTimer(countdownSeconds)}</span>
                      </div>
                    </div>

                    <div className="my-3 text-center">
                      <div className="text-xs text-indigo-300">Direct Customer to Transfer Exactly:</div>
                      <div className="text-3xl font-black text-white tabular-nums tracking-tight my-1">
                        {formatNaira(totalAmount)}
                      </div>
                      <div className="text-xs text-indigo-200">Bank: Moniepoint Microfinance Bank</div>
                    </div>

                    <div className="bg-white/10 p-3 rounded-lg flex items-center justify-between mt-4">
                      <div>
                        <div className="text-[10px] text-indigo-300 uppercase tracking-wider font-semibold">
                          Account Number (Dynamic)
                        </div>
                        <div className="text-2xl font-mono font-bold tracking-widest text-white tabular-nums">
                          {virtualAccount}
                        </div>
                        <div className="text-[11px] text-indigo-200">
                          Beneficiary: Eko Supermarket · Till #01
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleCopyAccount}
                        className="px-3 py-1.5 bg-white text-indigo-950 font-bold text-xs rounded-md flex items-center gap-1.5 hover:bg-indigo-50 transition-colors cursor-pointer"
                      >
                        {isCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{isCopied ? 'Copied!' : 'Copy'}</span>
                      </button>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold">Anti-Fake Alert Shield:</span> Do NOT release goods or print receipt
                      until the system verifies the incoming NIBSS credit payload.
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleSimulateCustomerTransfer}
                    className="w-full py-3.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm rounded-xl transition-all shadow-md active:scale-95 flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <CheckCircle className="w-4 h-4" />
                    <span>[Demo] Simulate Customer Transfer Webhook</span>
                  </button>
                  <p className="text-[11px] text-center text-slate-500">
                    Triggers voice announcement and completes order with NIBSS Session ID.
                  </p>
                </>
              ) : (
                <div className="space-y-4">
                  <div className="p-5 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-950 space-y-3">
                    <div className="flex items-center gap-2 text-emerald-700 font-bold text-sm">
                      <CheckCircle className="w-5 h-5 text-emerald-600" />
                      <span>Transfer Verified & Credit Confirmed!</span>
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-xs pt-1 border-t border-emerald-200">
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
                          {formatNaira(totalAmount)}
                        </div>
                      </div>
                      <div>
                        <span className="text-slate-500">Retrieval Ref (RRN):</span>
                        <div className="font-mono text-slate-800">{verifiedSender.rrn}</div>
                      </div>
                    </div>

                    <div className="text-[10px] text-slate-500 break-all pt-1 border-t border-emerald-200">
                      <span>NIBSS Session ID: </span>
                      <span className="font-mono text-slate-800">{verifiedSender.sessionId}</span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* FLOW C: Smart Split-Payment Engine */}
          {method === 'split' && (
            <div className="space-y-5">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="flex items-center justify-between text-xs mb-2">
                  <span className="font-bold text-slate-700">Split Payment Allocation:</span>
                  <span className="font-semibold tabular-nums text-slate-900">
                    Paid: {formatNaira(totalPaidInSplit)} / {formatNaira(totalAmount)}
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
                    <span className="tabular-nums">Remaining: {formatNaira(remainingInSplit)}</span>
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
                          <option value="moniepoint_pos">Moniepoint POS</option>
                          <option value="opay_pos">OPay POS</option>
                          <option value="bank_transfer">Instant Transfer</option>
                        </select>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-xs text-slate-500">Amount: ₦</span>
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
                            className="p-1 text-slate-400 hover:text-rose-600 transition-colors"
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
                <span>Complete Split Order ({formatNaira(totalAmount)})</span>
              </button>
            </div>
          )}

          {/* FLOW D: Physical Cash Payment */}
          {method === 'cash' && (
            <div className="space-y-5">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500 font-medium">Bill Total:</span>
                  <span className="font-extrabold text-slate-900 text-base tabular-nums">
                    {formatNaira(totalAmount)}
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Cash Tendered by Customer (₦):
                  </label>
                  <input
                    type="number"
                    value={tenderedCash}
                    onChange={(e) => setTenderedCash(Number(e.target.value))}
                    className="w-full px-3 py-2 text-lg font-bold font-mono border border-slate-300 rounded-lg text-slate-900 tabular-nums focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                {/* Quick denomination pills */}
                <div className="flex flex-wrap gap-2 pt-1">
                  {[totalAmount, Math.ceil(totalAmount / 1000) * 1000, 10000, 20000, 50000].map((preset, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setTenderedCash(preset)}
                      className="px-2.5 py-1 text-xs font-semibold bg-white border border-slate-300 hover:bg-slate-100 rounded-md tabular-nums cursor-pointer"
                    >
                      {formatNaira(preset)}
                    </button>
                  ))}
                </div>

                {/* Change calculation */}
                <div className="pt-3 border-t border-slate-200 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-600">Change Due to Customer:</span>
                  <span
                    className={`text-base font-extrabold tabular-nums ${
                      tenderedCash >= totalAmount ? 'text-emerald-700' : 'text-rose-600'
                    }`}
                  >
                    {tenderedCash >= totalAmount
                      ? formatNaira(tenderedCash - totalAmount)
                      : `Short by ${formatNaira(totalAmount - tenderedCash)}`}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleCompleteCash}
                disabled={tenderedCash < totalAmount}
                className={`w-full py-3.5 px-4 font-bold text-sm rounded-xl transition-all shadow-md flex items-center justify-center gap-2 ${
                  tenderedCash >= totalAmount
                    ? 'bg-slate-900 hover:bg-slate-800 text-white cursor-pointer active:scale-95'
                    : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                }`}
              >
                <CheckCircle className="w-4 h-4" />
                <span>Confirm Cash Received ({formatNaira(totalAmount)})</span>
              </button>
            </div>
          )}
        </div>

        {/* Modal Bottom Lock Bar (Anti-Fake Alert rule) */}
        <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500 shrink-0">
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Anti-Fake Alert Lock: Receipts strictly locked until webhook confirmation</span>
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
