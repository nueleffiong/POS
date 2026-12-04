export type SupportSystemStatus = 'All Systems Operational' | 'Scheduled Maintenance';

export interface SupportChannelsConfig {
  supportEmail: string;
  whatsappSupportNumber: string;
  whatsappEnabled: boolean;
  responseSlaLabel: string;
  statusIndicator: SupportSystemStatus;
  updatedAt: string;
  updatedBy: string;
}

export type SupportTicketSource = 'homepage' | 'in_app_merchant';

export type SupportTicketCategory =
  | 'Sales & Onboarding'
  | 'Billing & USDT/NGN Payment'
  | 'POS & Offline Sync'
  | 'B2B Invoicing & Tax'
  | 'Account & Access'
  | 'General Question';

export type SupportTicketPriority = 'Normal' | 'High' | 'Urgent';

export type SupportTicketStatus = 'Open' | 'In Progress' | 'Waiting on Reply' | 'Resolved';

export interface SupportDiagnosticContext {
  businessName: string;
  planName: string;
  workspaceMode: string;
  countryCode: string;
  branchCount: number;
  pendingSyncCount: number;
}

export interface SupportTicketMessage {
  id: string;
  senderRole: 'customer' | 'admin';
  senderName: string;
  body: string;
  createdAt: string;
}

export interface SupportTicket {
  id: string;
  ticketCode: string;
  source: SupportTicketSource;
  businessId?: string;
  requesterName: string;
  requesterEmail: string;
  requesterPhone?: string;
  companyName?: string;
  countryCode?: string;
  category: SupportTicketCategory;
  priority: SupportTicketPriority;
  subject: string;
  description: string;
  status: SupportTicketStatus;
  diagnosticContext?: SupportDiagnosticContext;
  messages: SupportTicketMessage[];
  createdAt: string;
  updatedAt: string;
}

export const SUPPORT_TICKET_CATEGORIES: SupportTicketCategory[] = [
  'Sales & Onboarding',
  'Billing & USDT/NGN Payment',
  'POS & Offline Sync',
  'B2B Invoicing & Tax',
  'Account & Access',
  'General Question',
];

export const SUPPORT_CHANNELS_STORAGE_KEY = 'mbiteos_support_channels_config_v1';
export const SUPPORT_TICKETS_STORAGE_KEY = 'mbiteos_support_tickets_v1';

export const DEFAULT_SUPPORT_CHANNELS_CONFIG: SupportChannelsConfig = {
  supportEmail: 'support@mbiteos.com',
  whatsappSupportNumber: '+2348000000000',
  whatsappEnabled: true,
  responseSlaLabel: 'Under 2 hours (Mon–Sat)',
  statusIndicator: 'All Systems Operational',
  updatedAt: '2026-12-01T09:00:00.000Z',
  updatedBy: 'Platform Owner',
};

export const INITIAL_SUPPORT_TICKETS: SupportTicket[] = [
  {
    id: 'tkt-1001',
    ticketCode: 'MB-2026-4819',
    source: 'in_app_merchant',
    businessId: 'biz-lagos-mart',
    requesterName: 'Chief Emeka Okafor',
    requesterEmail: 'emeka@lagosretail.ng',
    requesterPhone: '+2348035550192',
    companyName: 'Lagos Retail Mart Ltd',
    countryCode: 'NG',
    category: 'B2B Invoicing & Tax',
    priority: 'Normal',
    subject: 'Adding custom 5% WHT rate on solar contractor milestone invoices',
    description:
      'We invoice corporate estates on 50/30/20 solar installations and need to confirm where WHT reflects on the customer statement.',
    status: 'Waiting on Reply',
    diagnosticContext: {
      businessName: 'Lagos Retail Mart Ltd',
      planName: 'Growth TradeOS',
      workspaceMode: 'full_trade_os',
      countryCode: 'NG',
      branchCount: 3,
      pendingSyncCount: 0,
    },
    messages: [
      {
        id: 'msg-1001-1',
        senderRole: 'customer',
        senderName: 'Chief Emeka Okafor',
        body: 'We invoice corporate estates on 50/30/20 solar installations and need to confirm where WHT reflects on the customer statement.',
        createdAt: '2026-12-03T10:15:00.000Z',
      },
      {
        id: 'msg-1001-2',
        senderRole: 'admin',
        senderName: 'MbiteOS Support',
        body: 'Hi Chief Emeka — enable the WHT toggle inside the New Invoice modal and the net payable and WHT deduction will automatically appear on both the PDF invoice and the Customer Statement ledger.',
        createdAt: '2026-12-03T11:02:00.000Z',
      },
    ],
    createdAt: '2026-12-03T10:15:00.000Z',
    updatedAt: '2026-12-03T11:02:00.000Z',
  },
  {
    id: 'tkt-1002',
    ticketCode: 'MB-2026-5104',
    source: 'homepage',
    requesterName: 'Samuel Kamau',
    requesterEmail: 'samuel@riftvalleysolar.co.ke',
    requesterPhone: '+254712340981',
    companyName: 'Rift Valley Solar Systems',
    countryCode: 'KE',
    category: 'Billing & USDT/NGN Payment',
    priority: 'High',
    subject: 'Annual Growth TradeOS payment via USDC on Base network',
    description:
      'We have 2 branches in Nairobi and want to activate Annual Growth using USDC on Base. Can we verify our TxHash within the hour?',
    status: 'Open',
    messages: [
      {
        id: 'msg-1002-1',
        senderRole: 'customer',
        senderName: 'Samuel Kamau',
        body: 'We have 2 branches in Nairobi and want to activate Annual Growth using USDC on Base. Can we verify our TxHash within the hour?',
        createdAt: '2026-12-04T08:40:00.000Z',
      },
    ],
    createdAt: '2026-12-04T08:40:00.000Z',
    updatedAt: '2026-12-04T08:40:00.000Z',
  },
  {
    id: 'tkt-1003',
    ticketCode: 'MB-2026-4490',
    source: 'in_app_merchant',
    businessId: 'biz-abuja-liquor',
    requesterName: 'Tosin Adeyemi',
    requesterEmail: 'tosin@primecellars.ng',
    companyName: 'Prime Cellars & Spirits',
    countryCode: 'NG',
    category: 'POS & Offline Sync',
    priority: 'Normal',
    subject: 'Offline receipts queue synced after morning fiber outage',
    description: 'Confirmed 18 morning counter receipts synced once router reconnected.',
    status: 'Resolved',
    diagnosticContext: {
      businessName: 'Prime Cellars & Spirits',
      planName: 'Growth TradeOS',
      workspaceMode: 'retail_pos_only',
      countryCode: 'NG',
      branchCount: 2,
      pendingSyncCount: 0,
    },
    messages: [
      {
        id: 'msg-1003-1',
        senderRole: 'customer',
        senderName: 'Tosin Adeyemi',
        body: 'Confirmed 18 morning counter receipts synced once router reconnected. Do we need to re-verify shift cash?',
        createdAt: '2026-12-02T14:20:00.000Z',
      },
      {
        id: 'msg-1003-2',
        senderRole: 'admin',
        senderName: 'MbiteOS Support',
        body: 'Everything reconciled automatically in chronological order. Your blind shift close already reflects all 18 receipts.',
        createdAt: '2026-12-02T14:55:00.000Z',
      },
    ],
    createdAt: '2026-12-02T14:20:00.000Z',
    updatedAt: '2026-12-02T14:55:00.000Z',
  },
];

export function generateTicketCode(
  existingCodes: string[] = [],
  year: number = new Date().getFullYear()
): string {
  const existingSet = new Set(existingCodes.map((c) => c.trim().toUpperCase()));
  for (let attempt = 0; attempt < 25; attempt++) {
    const num = Math.floor(1000 + Math.random() * 9000);
    const candidate = `MB-${year}-${num}`;
    if (!existingSet.has(candidate)) {
      return candidate;
    }
  }
  return `MB-${year}-${String(Date.now()).slice(-4)}`;
}

export function buildWhatsAppSupportUrl(
  phoneNumber: string,
  prefillMessage = 'Hi MbiteOS Support, I need help with...'
): string {
  const digits = (phoneNumber || '').replace(/[^0-9]/g, '');
  if (!digits) return 'https://wa.me/';
  const text = encodeURIComponent(prefillMessage);
  return `https://wa.me/${digits}?text=${text}`;
}

export function lookupTicketByCodeAndEmail(
  tickets: SupportTicket[],
  ticketCode: string,
  email: string
): SupportTicket | null {
  const cleanCode = (ticketCode || '').trim().toUpperCase();
  const cleanEmail = (email || '').trim().toLowerCase();
  if (!cleanCode || !cleanEmail) return null;

  return (
    tickets.find(
      (t) =>
        t.ticketCode.trim().toUpperCase() === cleanCode &&
        t.requesterEmail.trim().toLowerCase() === cleanEmail
    ) || null
  );
}

export function appendTicketReply(
  ticket: SupportTicket,
  params: {
    senderRole: 'customer' | 'admin';
    senderName: string;
    body: string;
    nowIso?: string;
  }
): SupportTicket {
  const cleanBody = (params.body || '').trim();
  if (!cleanBody) return ticket;

  const timestamp = params.nowIso || new Date().toISOString();
  const nextMessage: SupportTicketMessage = {
    id: `msg-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    senderRole: params.senderRole,
    senderName: params.senderName.trim() || (params.senderRole === 'admin' ? 'MbiteOS Support' : ticket.requesterName),
    body: cleanBody,
    createdAt: timestamp,
  };

  let nextStatus: SupportTicketStatus = ticket.status;
  if (params.senderRole === 'customer') {
    if (ticket.status === 'Resolved' || ticket.status === 'Waiting on Reply') {
      nextStatus = 'Open';
    }
  } else {
    if (ticket.status === 'Open') {
      nextStatus = 'Waiting on Reply';
    }
  }

  return {
    ...ticket,
    status: nextStatus,
    messages: [...ticket.messages, nextMessage],
    updatedAt: timestamp,
  };
}

export function computeSupportQueueKpis(
  tickets: SupportTicket[],
  nowMs: number = Date.now()
): {
  openCount: number;
  urgentOrBillingCount: number;
  waitingOnCustomerCount: number;
  resolved7dCount: number;
} {
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
  let openCount = 0;
  let urgentOrBillingCount = 0;
  let waitingOnCustomerCount = 0;
  let resolved7dCount = 0;

  for (const t of tickets) {
    if (t.status === 'Open' || t.status === 'In Progress') {
      openCount += 1;
    }
    if (
      t.status !== 'Resolved' &&
      (t.priority === 'Urgent' || t.priority === 'High' || t.category === 'Billing & USDT/NGN Payment')
    ) {
      urgentOrBillingCount += 1;
    }
    if (t.status === 'Waiting on Reply') {
      waitingOnCustomerCount += 1;
    }
    if (t.status === 'Resolved') {
      const updatedMs = new Date(t.updatedAt).getTime();
      if (!Number.isNaN(updatedMs) && nowMs - updatedMs <= sevenDaysMs) {
        resolved7dCount += 1;
      }
    }
  }

  return {
    openCount,
    urgentOrBillingCount,
    waitingOnCustomerCount,
    resolved7dCount,
  };
}
