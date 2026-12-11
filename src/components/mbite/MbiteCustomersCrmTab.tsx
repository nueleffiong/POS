import React, { useMemo, useState } from 'react';
import {
  MbiteCustomerCrmProfile,
  MbiteCustomerSegment,
} from '../../utils/standaloneMbiteLogic';
import { formatCurrency } from '../../utils/currency';
import { Search, Users, UserCheck, Clock, Send } from 'lucide-react';

interface MbiteCustomersCrmTabProps {
  customers: MbiteCustomerCrmProfile[];
  baseCurrency: string;
  onTargetSegmentInMarketing: (segment: 'all' | MbiteCustomerSegment) => void;
}

export const MbiteCustomersCrmTab: React.FC<MbiteCustomersCrmTabProps> = ({
  customers,
  baseCurrency,
  onTargetSegmentInMarketing,
}) => {
  const [segmentFilter, setSegmentFilter] = useState<'all' | MbiteCustomerSegment>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const activeCount = useMemo(
    () => customers.filter((c) => c.segment === 'active').length,
    [customers]
  );
  const lapsedCount = useMemo(
    () => customers.filter((c) => c.segment === 'lapsed').length,
    [customers]
  );

  const filteredCustomers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return customers.filter((c) => {
      if (segmentFilter !== 'all' && c.segment !== segmentFilter) return false;
      if (!q) return true;
      return (
        c.customerName.toLowerCase().includes(q) ||
        c.phoneNumber.toLowerCase().includes(q) ||
        c.purchasedCategories.some((cat) => cat.toLowerCase().includes(q))
      );
    });
  }, [customers, segmentFilter, searchQuery]);

  return (
    <section aria-label="Smart Customer Segmentation CRM" className="space-y-5">
      {/* Segment KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-[#151823] rounded-[20px] border border-[#E5E7EB] dark:border-[#262938] shadow-[0_1px_2px_rgba(14,16,21,0.03)] p-5 space-y-1">
          <div className="flex items-center justify-between font-mono text-[10px] font-bold uppercase text-[#4B5563] dark:text-slate-400">
            <span>Compiled CRM Customers</span>
            <Users className="w-3.5 h-3.5 text-[#4635F5] dark:text-[#818CF8]" />
          </div>
          <div className="font-mono text-2xl font-black text-[#0E1015] dark:text-white tabular-nums tracking-[-0.02em]">
            {customers.length}
          </div>
          <span className="text-[11px] text-[#4B5563] dark:text-slate-400 block">
            Automatically built from verified completed orders
          </span>
        </div>

        <div className="bg-white dark:bg-[#151823] rounded-[20px] border border-[#E5E7EB] dark:border-[#262938] shadow-[0_1px_2px_rgba(14,16,21,0.03)] p-5 space-y-1">
          <div className="flex items-center justify-between font-mono text-[10px] font-bold uppercase text-[#4B5563] dark:text-slate-400">
            <span>Active Buyers (≤30 Days)</span>
            <UserCheck className="w-3.5 h-3.5 text-[#10B981]" />
          </div>
          <div className="font-mono text-2xl font-black text-[#10B981] tabular-nums tracking-[-0.02em]">
            {activeCount}
          </div>
          <span className="text-[11px] text-[#4B5563] dark:text-slate-400 block">
            Ideal for Flash Sale Alerts &amp; VIP drops
          </span>
        </div>

        <div className="bg-white dark:bg-[#151823] rounded-[20px] border border-[#E5E7EB] dark:border-[#262938] shadow-[0_1px_2px_rgba(14,16,21,0.03)] p-5 space-y-1">
          <div className="flex items-center justify-between font-mono text-[10px] font-bold uppercase text-[#4B5563] dark:text-slate-400">
            <span>Lapsed / At-Risk (&gt;30 Days)</span>
            <Clock className="w-3.5 h-3.5 text-[#E11D48]" />
          </div>
          <div className="font-mono text-2xl font-black text-[#E11D48] tabular-nums tracking-[-0.02em]">
            {lapsedCount}
          </div>
          <span className="text-[11px] text-[#4B5563] dark:text-slate-400 block">
            Ready for &ldquo;We Missed You 10% Off&rdquo; re-engagement
          </span>
        </div>
      </div>

      {/* CRM Directory Table */}
      <div className="bg-white dark:bg-[#151823] rounded-[20px] border border-[#E5E7EB] dark:border-[#262938] shadow-[0_1px_2px_rgba(14,16,21,0.03)] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5E7EB] dark:border-[#262938] flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="font-mono text-[10px] font-bold text-[#4635F5] dark:text-[#818CF8]">
              //crm_segments
            </div>
            <h2 className="text-sm font-extrabold text-[#0E1015] dark:text-white">
              Customer Directory &amp; Behavioral Segments
            </h2>
            <p className="text-xs text-[#4B5563] dark:text-slate-400">
              Segment repeat buyers by recency and total spend, then launch targeted WhatsApp campaigns.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#4B5563] dark:text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                aria-label="Search CRM customers"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search customer, phone, category..."
                className="w-64 sm:w-72 pl-8 pr-3 py-1.5 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:ring-2 focus:ring-[#4635F5] text-xs text-[#0E1015] dark:text-white"
              />
            </div>

            {(
              [
                { id: 'all', label: 'All Customers' },
                { id: 'active', label: 'Active Buyers' },
                { id: 'lapsed', label: 'Lapsed / At-Risk (>30d)' },
              ] as const
            ).map((seg) => (
              <button
                key={seg.id}
                type="button"
                onClick={() => setSegmentFilter(seg.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer transition whitespace-nowrap shrink-0 ${
                  segmentFilter === seg.id
                    ? 'bg-[#4635F5] text-white'
                    : 'bg-[#F8F9FC] dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938] text-[#4B5563] dark:text-slate-300 hover:bg-[#EEF0FF] dark:hover:bg-[#1B1F2E]'
                }`}
              >
                {seg.label}
              </button>
            ))}

            <button
              type="button"
              onClick={() => onTargetSegmentInMarketing(segmentFilter)}
              className="px-4 py-1.5 rounded-full bg-[#10B981] hover:bg-[#059669] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Campaign Segment</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#F8F9FC] dark:bg-[#0E1015] text-[#4B5563] dark:text-slate-400 uppercase font-mono text-[10px] border-b border-[#E5E7EB] dark:border-[#262938]">
                <th className="py-2.5 px-4">Customer Name</th>
                <th className="py-2.5 px-4">Phone Number</th>
                <th className="py-2.5 px-4 text-center">Total Orders</th>
                <th className="py-2.5 px-4">Last Purchase Date</th>
                <th className="py-2.5 px-4 text-right">Total Spent</th>
                <th className="py-2.5 px-4 text-center">Segment</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#262938]">
              {filteredCustomers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-xs text-[#4B5563] dark:text-slate-400">
                    No completed-order customers match the active segment filter.
                  </td>
                </tr>
              ) : (
                filteredCustomers.map((customer) => (
                  <tr key={customer.id} className="hover:bg-[#F8F9FC] dark:hover:bg-[#0E1015]/60">
                    <td className="py-3 px-4">
                      <div className="font-bold text-[#0E1015] dark:text-white">{customer.customerName}</div>
                      <div className="text-[11px] text-[#4B5563] dark:text-slate-400">
                        {customer.purchasedCategories.join(' · ') || 'General Storefront'}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-[#4B5563] dark:text-slate-300 whitespace-nowrap">
                      {customer.phoneNumber}
                    </td>
                    <td className="py-3 px-4 text-center font-mono font-bold text-[#0E1015] dark:text-white tabular-nums">
                      {customer.totalOrders}
                    </td>
                    <td className="py-3 px-4 font-mono text-[#4B5563] dark:text-slate-300 tabular-nums whitespace-nowrap">
                      <span>{customer.lastPurchaseDate}</span>
                      <span className="text-[10px] text-[#4B5563] dark:text-slate-500 ml-1.5">
                        ({customer.daysSinceLastPurchase}d ago)
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-extrabold text-[#0E1015] dark:text-white tabular-nums whitespace-nowrap">
                      {formatCurrency(customer.totalSpent, baseCurrency)}
                    </td>
                    <td className="py-3 px-4 text-center whitespace-nowrap">
                      {customer.segment === 'active' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#ECFDF5] dark:bg-[#10B981]/15 border border-[#A7F3D0] dark:border-[#10B981]/30 text-[#059669] dark:text-[#10B981] font-mono text-[10px] font-bold uppercase">
                          Active Buyer
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FFF1F2] dark:bg-[#E11D48]/15 border border-[#FECDD3] dark:border-[#E11D48]/30 text-[#E11D48] font-mono text-[10px] font-bold uppercase">
                          Lapsed (&gt;30d)
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
};
