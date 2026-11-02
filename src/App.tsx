import React, { useState } from 'react';
import {
  INITIAL_PRODUCTS,
  INITIAL_BANK_HEALTH,
  INITIAL_TERMINALS,
  INITIAL_TRANSFERS,
  INITIAL_ORDERS,
  SAMPLE_SENDERS,
} from './data/mockData';
import {
  CartItem,
  Order,
  IncomingTransfer,
  TerminalDevice,
  BankRailHealth,
  PaymentMethod,
  Product,
} from './types/pos';
import {
  calculateCartTotals,
  calculatePOSFee,
  calculateNetSettlement,
  generateSessionId,
  generateRRN,
  formatNaira,
} from './utils/reconciliation';
import { speakAlert } from './utils/speech';

import { NetworkWeatherBar } from './components/NetworkWeatherBar';
import { TopNav, ActiveTab } from './components/TopNav';
import { CashierView } from './components/CashierView';
import { TransferListenerDrawer } from './components/TransferListenerDrawer';
import { OwnerDashboard } from './components/OwnerDashboard';
import { HardwareTerminalsView } from './components/HardwareTerminalsView';
import { CheckoutModal } from './components/CheckoutModal';
import { ThermalReceiptModal } from './components/ThermalReceiptModal';

export default function App() {
  // Navigation State
  const [activeTab, setActiveTab] = useState<ActiveTab>('cashier');

  // Products & Cart State
  const [products] = useState<Product[]>(INITIAL_PRODUCTS);
  const [cart, setCart] = useState<CartItem[]>([
    { product: INITIAL_PRODUCTS[0], quantity: 1 }, // Indomie Super Pack 14,500
    { product: INITIAL_PRODUCTS[1], quantity: 2 }, // Peak Milk 4,200 * 2 = 8,400
  ]);
  const [isVatApplied, setIsVatApplied] = useState<boolean>(true);

  // Hardware Terminals State
  const [terminals, setTerminals] = useState<TerminalDevice[]>(INITIAL_TERMINALS);
  const activeTerminal = terminals[0];

  // Cashier Identity
  const cashierName = 'Blessing Okon (Shift 1)';

  // Bank Health Ticker State
  const [bankRails] = useState<BankRailHealth[]>(INITIAL_BANK_HEALTH);

  // Orders State (Master settlement ledger)
  const [orders, setOrders] = useState<Order[]>(INITIAL_ORDERS);

  // Transfer Listener Stream State
  const [transfers, setTransfers] = useState<IncomingTransfer[]>(INITIAL_TRANSFERS);

  // Modal States
  const [activePaymentMethod, setActivePaymentMethod] = useState<PaymentMethod | 'split' | null>(null);
  const [receiptModalOrder, setReceiptModalOrder] = useState<Order | null>(null);

  // Cart calculations
  const { subtotal, vatAmount, totalAmount } = calculateCartTotals(cart, isVatApplied);

  const unclaimedCount = transfers.filter((t) => t.status === 'unclaimed').length;

  // Cart Handlers
  const handleAddToCart = (product: Product) => {
    setCart((prev) => {
      const existing = prev.find((item) => item.product.id === product.id);
      if (existing) {
        return prev.map((item) =>
          item.product.id === product.id ? { ...item, quantity: item.quantity + 1 } : item
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
  };

  const handleUpdateQuantity = (productId: string, delta: number) => {
    setCart((prev) => {
      return prev
        .map((item) => {
          if (item.product.id === productId) {
            const nextQty = item.quantity + delta;
            return nextQty > 0 ? { ...item, quantity: nextQty } : null;
          }
          return item;
        })
        .filter((item): item is CartItem => item !== null);
    });
  };

  const handleRemoveFromCart = (productId: string) => {
    setCart((prev) => prev.filter((item) => item.product.id !== productId));
  };

  const handleClearCart = () => {
    setCart([]);
  };

  const handleToggleVat = () => {
    setIsVatApplied((prev) => !prev);
  };

  // Payment Initiation
  const handleInitiatePayment = (method: PaymentMethod | 'split') => {
    setActivePaymentMethod(method);
  };

  // Payment Completion Handler (called from CheckoutModal)
  const handlePaymentSuccess = (newOrder: Order) => {
    // 1. Append order to master ledger
    setOrders((prev) => [newOrder, ...prev]);

    // 2. If it was a bank transfer or POS webhook, append to the Transfer Listener stream
    if (newOrder.paymentMethod === 'bank_transfer' || newOrder.paymentMethod === 'moniepoint_pos' || newOrder.paymentMethod === 'opay_pos') {
      const newTransferEntry: IncomingTransfer = {
        id: `tx-listener-${Date.now().toString().slice(-6)}`,
        sessionId: newOrder.sessionId || generateSessionId(),
        rrn: newOrder.rrn || generateRRN(),
        amount: newOrder.totalAmount,
        senderName: newOrder.senderName || 'Customer Payment',
        senderBank: newOrder.senderBank || 'NIBSS Switch',
        senderAccountMasked: '•••• 8821',
        destinationAccount: `8093829104 (Moniepoint MFB - ${newOrder.terminalId})`,
        channel: newOrder.paymentMethod === 'bank_transfer' ? 'nip_transfer' : newOrder.paymentMethod,
        timestamp: Date.now(),
        status: 'linked',
        linkedReceiptId: newOrder.receiptNumber,
        fee: newOrder.posFee,
      };
      setTransfers((prev) => [newTransferEntry, ...prev]);
    }

    // 3. Clear checkout modal
    setActivePaymentMethod(null);

    // 4. Clear cart
    setCart([]);

    // 5. Open verified thermal receipt preview
    setReceiptModalOrder(newOrder);
  };

  // Global "Simulate Incoming Webhook" Handler (Header Action)
  const handleSimulateIncomingWebhook = () => {
    const randomSender = SAMPLE_SENDERS[Math.floor(Math.random() * SAMPLE_SENDERS.length)];
    // If cart has amount, match cart amount or pick realistic retail figure
    const simulatedAmount = cart.length > 0 ? totalAmount : [14500, 23400, 8900, 32000, 11200, 4800][Math.floor(Math.random() * 6)];
    const fee = calculatePOSFee('bank_transfer', simulatedAmount);

    const newTransfer: IncomingTransfer = {
      id: `tx-sim-${Date.now().toString().slice(-5)}`,
      sessionId: generateSessionId(),
      rrn: generateRRN(),
      amount: simulatedAmount,
      senderName: randomSender.name,
      senderBank: randomSender.bank,
      senderAccountMasked: randomSender.accountMask,
      destinationAccount: `8093829104 (Moniepoint MFB - Checkout #01)`,
      channel: 'nip_transfer',
      timestamp: Date.now(),
      status: 'unclaimed',
      fee,
    };

    setTransfers((prev) => [newTransfer, ...prev]);

    // Audio readout: e.g. "Alert: 14,500 Naira received from Chinedu Eze via OPay"
    speakAlert(`Alert: ${simulatedAmount.toLocaleString()} Naira received from ${randomSender.name} via ${randomSender.bank}`);
  };

  // One-Click Match Handler from Transfer Listener
  const handleLinkTransferToCart = (transfer: IncomingTransfer) => {
    // 1. Mark transfer as linked
    const receiptNum = `REC-${Math.floor(1000 + Math.random() * 9000)}`;

    setTransfers((prev) =>
      prev.map((t) => (t.id === transfer.id ? { ...t, status: 'linked', linkedReceiptId: receiptNum } : t))
    );

    // 2. Generate settled order
    const orderItems = cart.length > 0 ? [...cart] : [{ product: products[0], quantity: 1 }];
    const cartCalc = calculateCartTotals(orderItems, isVatApplied);
    const fee = transfer.fee;
    const net = calculateNetSettlement(transfer.amount, fee);

    const linkedOrder: Order = {
      id: `ord-link-${Date.now().toString().slice(-5)}`,
      receiptNumber: receiptNum,
      items: orderItems,
      subtotal: cartCalc.subtotal,
      vatAmount: cartCalc.vatAmount,
      totalAmount: transfer.amount,
      isVatApplied,
      paymentMethod: 'bank_transfer',
      status: 'paid',
      createdAt: Date.now(),
      cashierName,
      terminalId: activeTerminal.serialNumber,
      webhookReference: `WH_LINKED_${transfer.rrn}`,
      sessionId: transfer.sessionId,
      rrn: transfer.rrn,
      senderName: transfer.senderName,
      senderBank: transfer.senderBank,
      posFee: fee,
      netSettlement: net,
      auditFlag: 'normal',
    };

    // 3. Update orders ledger
    setOrders((prev) => [linkedOrder, ...prev]);

    // 4. Clear active cart
    setCart([]);

    // 5. Speech announcement & show receipt
    speakAlert(`Transfer matched. ${transfer.amount.toLocaleString()} Naira linked to receipt ${receiptNum}`);
    setReceiptModalOrder(linkedOrder);
  };

  // Hardware Binding Handler
  const handleBindNewTerminal = (name: string, sn: string, provider: 'Moniepoint' | 'OPay') => {
    const newDevice: TerminalDevice = {
      id: `term-${Date.now().toString().slice(-4)}`,
      name,
      serialNumber: sn,
      provider,
      model: provider === 'Moniepoint' ? 'Moniepoint Smart POS Android 11' : 'OPay Omni Smart Q2',
      status: 'online',
      assignedCashier: cashierName,
      batteryLevel: 100,
      firmwareVersion: 'v4.20.1',
      lastPing: Date.now(),
    };
    setTerminals((prev) => [...prev, newDevice]);
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex flex-col antialiased">
      {/* 1. Global Bank Network Weather Bar */}
      <NetworkWeatherBar
        rails={bankRails}
        onSimulateWebhook={handleSimulateIncomingWebhook}
        unclaimedCount={unclaimedCount}
      />

      {/* 2. Top Navigation Bar */}
      <TopNav
        activeTab={activeTab}
        onTabChange={setActiveTab}
        unclaimedTransfersCount={unclaimedCount}
        cashierName={cashierName}
        activeTerminalSN={activeTerminal.serialNumber}
        onOpenNewSale={() => setCart([])}
      />

      {/* 3. Main Views */}
      <main className="flex-1 pb-12">
        {activeTab === 'cashier' && (
          <CashierView
            products={products}
            cart={cart}
            onAddToCart={handleAddToCart}
            onUpdateQuantity={handleUpdateQuantity}
            onRemoveFromCart={handleRemoveFromCart}
            onClearCart={handleClearCart}
            subtotal={subtotal}
            vatAmount={vatAmount}
            totalAmount={totalAmount}
            isVatApplied={isVatApplied}
            onToggleVat={handleToggleVat}
            onInitiatePayment={handleInitiatePayment}
            onOpenListener={() => setActiveTab('listener')}
            unclaimedTransfersCount={unclaimedCount}
          />
        )}

        {activeTab === 'listener' && (
          <TransferListenerDrawer
            transfers={transfers}
            activeCartTotal={totalAmount}
            hasActiveCart={cart.length > 0}
            onLinkTransferToCart={handleLinkTransferToCart}
            onRefreshFeed={handleSimulateIncomingWebhook}
          />
        )}

        {activeTab === 'dashboard' && (
          <OwnerDashboard
            orders={orders}
            terminals={terminals}
            onSelectOrderReceipt={(order) => setReceiptModalOrder(order)}
            onBindNewTerminal={handleBindNewTerminal}
          />
        )}

        {activeTab === 'hardware' && (
          <HardwareTerminalsView
            terminals={terminals}
            onBindNewTerminal={handleBindNewTerminal}
          />
        )}
      </main>

      {/* Interactive Checkout Modal */}
      {activePaymentMethod && (
        <CheckoutModal
          items={cart}
          subtotal={subtotal}
          vatAmount={vatAmount}
          totalAmount={totalAmount}
          isVatApplied={isVatApplied}
          activeMethod={activePaymentMethod}
          terminals={terminals}
          cashierName={cashierName}
          onClose={() => setActivePaymentMethod(null)}
          onPaymentSuccess={handlePaymentSuccess}
        />
      )}

      {/* Verified Thermal Receipt Modal */}
      {receiptModalOrder && (
        <ThermalReceiptModal
          order={receiptModalOrder}
          onClose={() => setReceiptModalOrder(null)}
        />
      )}
    </div>
  );
}
