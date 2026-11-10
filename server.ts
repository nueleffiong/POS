import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import * as dotenv from 'dotenv';
import { Server as SocketIOServer } from 'socket.io';
import { createServer as createViteServer } from 'vite';
import { requireAuth, AuthRequest } from './src/middleware/auth.ts';
import {
  getOrCreateUser,
  getPaySyncCoreSnapshot,
  createShiftSessionRecord,
  closeShiftSessionRecord,
  createInvoiceWithPaymentLeg,
  claimIncomingTransferAtomic,
  flagIncomingTransferRecord,
  bindVirtualAccountRecord,
  createIncomingTransferRecord,
} from './src/db/users.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const server = http.createServer(app);
  const io = new SocketIOServer(server, {
    cors: { origin: '*' },
  });

  const PORT = 3000;

  app.use(express.json());

  // Real-Time Socket.io Connection & Subscriptions
  io.on('connection', (socket) => {
    // Default room
    socket.join('ledger:global');

    socket.on('subscribe:branch', (branchId: string) => {
      socket.join(`branch:${branchId}`);
    });

    socket.on('subscribe:terminal', (terminalId: string) => {
      socket.join(`terminal:${terminalId}`);
    });
  });

  // 1. Firebase Auth User Synchronization to PostgreSQL
  app.post('/api/auth/sync', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user?.uid;
      const email = req.user?.email || 'merchant@paysyncos.africa';
      const name = req.user?.name;
      if (!uid) {
        return res.status(400).json({ error: 'Invalid user UID in token' });
      }
      const dbUser = await getOrCreateUser(uid, email, name);
      res.json({ user: dbUser });
    } catch (error: any) {
      console.error('Failed to sync authenticated user:', error);
      res.status(500).json({ error: error.message || 'Failed to sync user' });
    }
  });

  // 2. Fetch Core PaySyncOS Database Snapshot (Organizations, Branches, Roles, Shifts, Products, Invoices, Payment Legs, Virtual Accounts, Incoming Transfers)
  app.get('/api/core-snapshot', async (_req, res) => {
    try {
      const snapshot = await getPaySyncCoreSnapshot();
      res.json(snapshot);
    } catch (error: any) {
      console.error('Failed to load core snapshot:', error);
      res.status(500).json({ error: error.message || 'Failed to load core snapshot' });
    }
  });

  // 3. Start Cashier Shift Session (Mandatory Float Declaration)
  app.post('/api/shifts/start', async (req, res) => {
    try {
      const { cashierId, branchId, startingFloat } = req.body;
      const record = await createShiftSessionRecord({
        cashierId: cashierId || '33333333-3333-4333-8333-333333333303',
        branchId: branchId || '22222222-2222-4222-8222-222222222201',
        startingFloat: String(startingFloat ?? '10000'),
      });
      res.json({ shift: record });
    } catch (error: any) {
      console.error('Failed to start shift session:', error);
      res.status(500).json({ error: error.message || 'Failed to start shift session' });
    }
  });

  // 4. Close Cashier Shift Session (Physical Cash Count Reconciliation)
  app.post('/api/shifts/close', async (req, res) => {
    try {
      const { shiftId, closingCashCounted } = req.body;
      const record = await closeShiftSessionRecord({
        shiftId: shiftId || '55555555-5555-4555-8555-555555555501',
        closingCashCounted: String(closingCashCounted ?? '0'),
      });
      res.json({ shift: record });
    } catch (error: any) {
      console.error('Failed to close shift session:', error);
      res.status(500).json({ error: error.message || 'Failed to close shift session' });
    }
  });

  // 5. Record POS Invoice & Verified Payment Leg
  app.post('/api/invoices', async (req, res) => {
    try {
      const {
        branchId,
        invoiceNumber,
        cashierId,
        totalGrossAmount,
        orderType,
        paymentMethod,
        provider,
        referenceOrRrn,
        verified,
      } = req.body;

      const normalizedOrderType: 'retail' | 'dine_in' | 'takeaway' =
        orderType === 'dine_in' || orderType === 'takeaway' ? orderType : 'retail';

      const normalizedMethod: 'cash' | 'bank_transfer' | 'momo' =
        paymentMethod === 'cash'
          ? 'cash'
          : paymentMethod === 'momo' ||
              String(paymentMethod).includes('momo') ||
              String(paymentMethod).includes('mpesa') ||
              String(paymentMethod).includes('airtel') ||
              String(paymentMethod).includes('telecel')
            ? 'momo'
            : 'bank_transfer';

      const created = await createInvoiceWithPaymentLeg({
        branchId: branchId || '22222222-2222-4222-8222-222222222201',
        invoiceNumber: invoiceNumber || `INV-PS-${Date.now().toString().slice(-6)}`,
        cashierId: cashierId || '33333333-3333-4333-8333-333333333303',
        totalGrossAmount: String(totalGrossAmount ?? '0'),
        orderType: normalizedOrderType,
        paymentMethod: normalizedMethod,
        provider: provider || 'Monnify NIP',
        referenceOrRrn: referenceOrRrn || `REF-${Date.now()}`,
        verified: verified !== false,
      });

      res.json(created);
    } catch (error: any) {
      console.error('Failed to create invoice:', error);
      res.status(500).json({ error: error.message || 'Failed to create invoice' });
    }
  });

  // 6. ATOMIC CLAIMING ENDPOINT (SELECT ... FOR UPDATE)
  app.post('/api/transfers/claim', async (req, res) => {
    try {
      const { transferId, cashierId, cashierName } = req.body;
      if (!transferId) {
        return res.status(400).json({ error: 'Transfer ID is required' });
      }

      const claimResult = await claimIncomingTransferAtomic({
        transferId,
        cashierId: cashierId || '33333333-3333-4333-8333-333333333303',
      });

      if (!claimResult.success) {
        return res.status(409).json({
          success: false,
          error: claimResult.error,
          claimedBy: claimResult.claimedBy,
          claimedAt: claimResult.claimedAt,
        });
      }

      // Broadcast real-time claim event to all connected cashiers and managers
      io.emit('transfer:claimed', {
        transfer: claimResult.transfer,
        claimedByCashierName: cashierName || 'Floor Cashier',
      });

      res.json({
        success: true,
        transfer: claimResult.transfer,
      });
    } catch (error: any) {
      console.error('Error claiming transfer:', error);
      res.status(500).json({ error: error.message || 'Failed to claim transfer' });
    }
  });

  // 7. FLAG / AUDIT TRANSFER ENDPOINT
  app.post('/api/transfers/flag', async (req, res) => {
    try {
      const { transferId, status, reason } = req.body;
      if (!transferId) {
        return res.status(400).json({ error: 'Transfer ID is required' });
      }

      const updated = await flagIncomingTransferRecord({
        transferId,
        status: status === 'unclaimed' ? 'unclaimed' : 'flagged',
        reason,
      });

      io.emit('transfer:flagged', {
        transfer: updated,
        reason,
      });

      res.json({ success: true, transfer: updated });
    } catch (error: any) {
      console.error('Error flagging transfer:', error);
      res.status(500).json({ error: error.message || 'Failed to flag transfer' });
    }
  });

  // 8. SIMULATE INCOMING WEBHOOK / LIVE ALERT STREAM INGESTION
  app.post('/api/transfers/simulate-webhook', async (req, res) => {
    try {
      const {
        branchId,
        terminalId,
        destinationAccount,
        amount,
        senderName,
        senderBank,
        rawPayload,
      } = req.body;

      const randomSuffix = Math.floor(10000000 + Math.random() * 90000000);
      const generatedSessionId = `000013261110${String(Date.now()).slice(-8)}${randomSuffix}`;

      const created = await createIncomingTransferRecord({
        branchId: branchId || '22222222-2222-4222-8222-222222222201',
        terminalId: terminalId || '99999999-9999-9999-9999-999999999901',
        sessionId: generatedSessionId,
        amount: String(amount || '25907.50'),
        senderName: senderName || 'CHIBUZO OKAFOR',
        senderBank: senderBank || 'GTBank NIP Instant',
        destinationAccount: destinationAccount || '8129384910',
        rawPayload: rawPayload || {
          channel: 'nip_transfer',
          network_latency_ms: 180,
          hash_verified: true,
        },
      });

      // Emit to branch, terminal, and global channels
      if (created) {
        io.to(`branch:${created.branch_id}`).emit('transfer:new', created);
        if (created.terminal_id) {
          io.to(`terminal:${created.terminal_id}`).emit('transfer:new', created);
        }
        io.to('ledger:global').emit('transfer:new', created);
      }

      res.json({ success: true, transfer: created });
    } catch (error: any) {
      console.error('Error simulating incoming webhook:', error);
      res.status(500).json({ error: error.message || 'Failed to simulate transfer' });
    }
  });

  // 9. BIND VIRTUAL ACCOUNT TO TERMINAL
  app.post('/api/virtual-accounts/bind', async (req, res) => {
    try {
      const { virtualAccountId, terminalId } = req.body;
      if (!virtualAccountId) {
        return res.status(400).json({ error: 'virtualAccountId is required' });
      }

      const updated = await bindVirtualAccountRecord({
        virtualAccountId,
        terminalId: terminalId || null,
      });

      io.emit('terminal:bound', { virtualAccount: updated });
      res.json({ success: true, virtualAccount: updated });
    } catch (error: any) {
      console.error('Error binding virtual account:', error);
      res.status(500).json({ error: error.message || 'Failed to bind virtual account' });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`PaySyncOS Full-Stack Server & Socket.io running on http://localhost:${PORT}`);
  });
}

startServer();
