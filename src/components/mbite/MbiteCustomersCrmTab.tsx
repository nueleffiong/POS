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
        <div className="bg-white rounded-2xl border border-[#E4E4E7] shadow-[0_1px_2px_rgba(9,9,11,0.03)] p-5 space-y-1">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase text-zinc-500">
            <span>Compiled CRM Customers</span>
            <Users className="w-3.5 h-3.5 text-zinc-400" />
          </div>
          <div className="font-mono text-2xl font-black text-[#09090B] tabular-nums">
            {customers.length}
          </div>
          <span className="text-[11px] text-zinc-500 block">
            Automatically built from verified completed orders
          </span>
        </div>

        <div className="bg-white rounded-2xl border border-[#E4E4E7] shadow-[0_1px_2px_rgba(9,9,11,0.03)] p-5 space-y-1">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase text-zinc-500">
            <span>Active Buyers (≤30 Days)</span>
            <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
          </div>
          <div className="font-mono text-2xl font-black text-emerald-700 tabular-nums">
            {activeCount}
          </div>
          <span className="text-[11px] text-zinc-500 block">
            Ideal for Flash Sale Alerts &amp; VIP drops
          </span>
        </div>

        <div className="bg-white rounded-2xl border border-[#E4E4E7] shadow-[0_1px_2px_rgba(9,9,11,0.03)] p-5 space-y-1">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase text-zinc-500">
            <span>Lapsed / At-Risk (&gt;30 Days)</span>
            <Clock className="w-3.5 h-3.5 text-amber-600" />
          </div>
          <div className="font-mono text-2xl font-black text-amber-600 tabular-nums">
            {lapsedCount}
          </div>
          <span className="text-[11px] text-zinc-500 block">
            Ready for &ldquo;We Missed You 10% Off&rdquo; re-engagement
          </span>
        </div>
      </div>

      {/* CRM Directory Table */}
      <div className="bg-white rounded-2xl border border-[#E4E4E7] shadow-[0_1px_2px_rgba(9,9,11,0.03)] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E4E4E7] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-extrabold text-[#09090B]">
              Customer Directory &amp; Behavioral Segments
            </h2>
            <p className="text-xs text-zinc-500">
              Segment repeat buyers by recency and total spend, then launch targeted WhatsApp campaigns.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                aria-label="Search CRM customers"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search customer, phone, category..."
                className="w-64 sm:w-72 pl-8 pr-3 py-1.5 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] focus:bg-white text-xs text-[#09090B]"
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
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition whitespace-nowrap shrink-0 ${
                  segmentFilter === seg.id
                    ? 'bg-[#09090B] text-white'
                    : 'bg-[#F7F7F5] border border-[#E4E4E7] text-zinc-700 hover:bg-[#F4F4F5]'
                }`}
              >
                {seg.label}
              </button>
            ))}

            <button
              type="button"
              onClick={() => onTargetSegmentInMarketing(segmentFilter)}
              className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Campaign Segment</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#F7F7F5] text-zinc-500 uppercase font-mono text-[10px] border-b border-[#E4E4E7]">
                <th className="py-2.5 px-4">Customer Name</th>
                <th className="py-2.5 px-4">Phone Number</th>
                <th className="py-2.5 px-4 text-center">Total Orders</th>
                <th className="py-2.5 px-4">Last Purchase Date</th>
                <th className="py-2.5 px-4 text-right">Total Spent</th>
                <th className="py-2.5 px-4 text-center">Segment</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E4E7]">
              {filteredCustomers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-xs text-zinc-500">
                    No completed-order customers match the active segment filter.
                  </td>
                </tr>
              ) : (
                filteredCustomers.map((customer) => (
                  <tr key={customer.id} className="hover:bg-[#F7F7F5]">
                    <td className="py-3 px-4">
                      <div className="font-bold text-[#09090B]">{customer.customerName}</div>
                      <div className="text-[11px] text-zinc-500">
                        {customer.purchasedCategories.join(' · ') || 'General Storefront'}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-zinc-700 whitespace-nowrap">
                      {customer.phoneNumber}
                    </td>
                    <td className="py-3 px-4 text-center font-mono font-bold text-[#09090B] tabular-nums">
                      {customer.totalOrders}
                    </td>
                    <td className="py-3 px-4 font-mono text-zinc-600 tabular-nums whitespace-nowrap">
                      <span>{customer.lastPurchaseDate}</span>
                      <span className="text-[10px] text-zinc-400 ml-1.5">
                        ({customer.daysSinceLastPurchase}d ago)
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-extrabold text-[#09090B] tabular-nums whitespace-nowrap">
                      {formatCurrency(customer.totalSpent, baseCurrency)}
                    </td>
                    <td className="py-3 px-4 text-center whitespace-nowrap">
                      {customer.segment === 'active' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 font-mono text-[10px] font-bold uppercase">
                          Active Buyer
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 font-mono text-[10px] font-bold uppercase">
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
