import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Plus, Search, Truck, X } from 'lucide-react';
import type { Supplier } from '../types/paysync';
import {
  filterSuppliersList,
  validateQuickAddSupplierForm,
} from '../utils/supplierComboboxLogic';

export interface QuickAddSupplierInput {
  name: string;
  contactPerson: string;
  phone: string;
  email?: string;
  category: string;
}

interface SupplierComboboxProps {
  suppliers: Supplier[];
  value: string;
  onChange: (supplierId: string) => void;
  onQuickAddSupplier: (input: QuickAddSupplierInput) => Supplier;
  label?: string;
  placeholder?: string;
  testIdPrefix?: string;
  hasError?: boolean;
}

export const SupplierCombobox: React.FC<SupplierComboboxProps> = ({
  suppliers,
  value,
  onChange,
  onQuickAddSupplier,
  label = 'Supplier *',
  placeholder = 'Search or select supplier...',
  testIdPrefix = 'supplier',
  hasError = false,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickName, setQuickName] = useState('');
  const [quickContact, setQuickContact] = useState('');
  const [quickPhone, setQuickPhone] = useState('');
  const [quickCategory, setQuickCategory] = useState('General Supplies');
  const [quickError, setQuickError] = useState<string | null>(null);

  const selectedSupplier = useMemo(
    () => suppliers.find((s) => s.id === value) || null,
    [suppliers, value]
  );

  const filtered = useMemo(
    () => filterSuppliersList(suppliers, searchQuery),
    [suppliers, searchQuery]
  );

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  useEffect(() => {
    if (dropdownOpen) {
      window.setTimeout(() => {
        searchInputRef.current?.focus();
      }, 20);
    }
  }, [dropdownOpen]);

  const handleOpenQuickAdd = () => {
    setDropdownOpen(false);
    setQuickError(null);
    setQuickName(searchQuery.trim());
    setQuickContact('');
    setQuickPhone('');
    setQuickCategory('General Supplies');
    setQuickAddOpen(true);
  };

  const handleSubmitQuickAdd = () => {
    const check = validateQuickAddSupplierForm({
      name: quickName,
      contactPerson: quickContact,
      phone: quickPhone,
      category: quickCategory,
    });
    if (!check.valid || !check.normalized) {
      setQuickError(check.error || 'Please fill in required supplier details.');
      return;
    }

    const created = onQuickAddSupplier({
      name: check.normalized.name,
      contactPerson: check.normalized.contactPerson,
      phone: check.normalized.phone,
      category: check.normalized.category,
    });
    onChange(created.id);
    setQuickAddOpen(false);
    setQuickName('');
    setQuickContact('');
    setQuickPhone('');
    setQuickError(null);
    setSearchQuery('');
  };

  return (
    <div ref={containerRef} className="relative space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label className="block text-xs font-semibold text-zinc-700">{label}</label>
        <button
          type="button"
          data-testid={`${testIdPrefix}-quick-add-supplier-btn`}
          onClick={handleOpenQuickAdd}
          className="inline-flex items-center gap-1 text-[11px] font-bold text-[#2563EB] hover:text-[#1D4ED8] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-3 h-3" />
          <span>Quick Add Supplier</span>
        </button>
      </div>

      <button
        type="button"
        data-testid={`${testIdPrefix}-supplier-combobox-trigger`}
        aria-expanded={dropdownOpen}
        onClick={() => setDropdownOpen((prev) => !prev)}
        className={`w-full h-10 px-3 rounded-lg border bg-white text-sm text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
          hasError
            ? 'border-[#E11D48] ring-2 ring-[#E11D48]/15'
            : dropdownOpen
            ? 'border-[#09090B]'
            : 'border-[#E4E4E7] hover:border-zinc-400'
        }`}
      >
        <span className="truncate flex items-center gap-2 min-w-0">
          <Truck className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
          {selectedSupplier ? (
            <span className="font-medium text-[#09090B] truncate">
              {selectedSupplier.name}
            </span>
          ) : (
            <span className="text-zinc-400 truncate">
              {suppliers.length === 0 ? 'No suppliers yet — add one' : placeholder}
            </span>
          )}
        </span>
        <ChevronDown
          className={`w-4 h-4 text-zinc-400 shrink-0 transition-transform ${
            dropdownOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {suppliers.length === 0 && !quickAddOpen && (
        <p
          data-testid={`${testIdPrefix}-no-suppliers-helper`}
          className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5"
        >
          No suppliers saved for this business yet. Click{' '}
          <button
            type="button"
            onClick={handleOpenQuickAdd}
            className="font-bold underline text-[#2563EB] cursor-pointer"
          >
            + Quick Add Supplier
          </button>{' '}
          above to create and select one immediately.
        </p>
      )}

      {dropdownOpen && (
        <div
          data-testid={`${testIdPrefix}-supplier-dropdown`}
          className="absolute left-0 right-0 z-40 mt-1 rounded-xl border border-[#E4E4E7] bg-white shadow-xl overflow-hidden"
        >
          <div className="p-2 border-b border-[#E4E4E7] bg-[#F7F7F5]">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                ref={searchInputRef}
                type="text"
                data-testid={`${testIdPrefix}-supplier-search-input`}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setDropdownOpen(false);
                  } else if (e.key === 'Enter') {
                    e.preventDefault();
                    if (filtered[0]) {
                      onChange(filtered[0].id);
                      setDropdownOpen(false);
                    }
                  }
                }}
                placeholder="Type supplier name, contact, or phone..."
                className="w-full h-8 pl-8 pr-2.5 rounded-lg border border-[#E4E4E7] bg-white text-xs text-[#09090B] focus:outline-none focus:border-[#09090B]"
              />
            </div>
          </div>

          <div className="max-h-52 overflow-y-auto divide-y divide-[#F4F4F5]">
            {filtered.length === 0 ? (
              <div className="p-3 text-center space-y-2">
                <p className="text-xs text-zinc-500">
                  {suppliers.length === 0
                    ? 'No suppliers registered in this workspace yet.'
                    : `No supplier matched "${searchQuery}".`}
                </p>
                <button
                  type="button"
                  onClick={handleOpenQuickAdd}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#09090B] text-white text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>
                    Quick Add {searchQuery.trim() ? `"${searchQuery.trim()}"` : 'New Supplier'}
                  </span>
                </button>
              </div>
            ) : (
              filtered.map((sup) => {
                const isSelected = sup.id === value;
                return (
                  <button
                    key={sup.id}
                    type="button"
                    data-testid={`${testIdPrefix}-supplier-option-${sup.id}`}
                    onClick={() => {
                      onChange(sup.id);
                      setDropdownOpen(false);
                    }}
                    className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 hover:bg-[#F7F7F5] transition-colors cursor-pointer ${
                      isSelected ? 'bg-[#2563EB]/[0.06]' : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#09090B] truncate">
                        {sup.name}
                      </div>
                      <div className="text-[10.5px] text-zinc-500 truncate">
                        {sup.contactPerson || 'Distributor'}
                        {sup.phone ? ` · ${sup.phone}` : ''}
                      </div>
                    </div>
                    {isSelected && <Check className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}

      {quickAddOpen && (
        <div
          data-testid={`${testIdPrefix}-quick-add-supplier-panel`}
          className="mt-2 p-3 rounded-xl border border-[#2563EB]/30 bg-[#F8FAFF] space-y-2.5"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-[#09090B] uppercase tracking-wide">
              Quick Add Supplier
            </span>
            <button
              type="button"
              onClick={() => setQuickAddOpen(false)}
              className="text-zinc-400 hover:text-[#09090B] cursor-pointer"
              aria-label="Close quick add supplier"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {quickError && (
            <div className="text-[11px] font-medium text-[#E11D48] bg-[#E11D48]/10 border border-[#E11D48]/25 rounded-lg px-2.5 py-1.5">
              {quickError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-2">
            <input
              type="text"
              data-testid={`${testIdPrefix}-quick-supplier-name`}
              value={quickName}
              onChange={(e) => setQuickName(e.target.value)}
              placeholder="Supplier Business Name *"
              className="w-full h-8 px-2.5 rounded-lg border border-[#E4E4E7] bg-white text-xs text-[#09090B] focus:outline-none focus:border-[#09090B]"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                data-testid={`${testIdPrefix}-quick-supplier-contact`}
                value={quickContact}
                onChange={(e) => setQuickContact(e.target.value)}
                placeholder="Contact Person"
                className="w-full h-8 px-2.5 rounded-lg border border-[#E4E4E7] bg-white text-xs text-[#09090B] focus:outline-none focus:border-[#09090B]"
              />
              <input
                type="text"
                data-testid={`${testIdPrefix}-quick-supplier-phone`}
                value={quickPhone}
                onChange={(e) => setQuickPhone(e.target.value)}
                placeholder="Phone Number *"
                className="w-full h-8 px-2.5 rounded-lg border border-[#E4E4E7] bg-white text-xs font-mono text-[#09090B] focus:outline-none focus:border-[#09090B]"
              />
            </div>
            <input
              type="text"
              data-testid={`${testIdPrefix}-quick-supplier-category`}
              value={quickCategory}
              onChange={(e) => setQuickCategory(e.target.value)}
              placeholder="Category (e.g. Beverages, Electronics)"
              className="w-full h-8 px-2.5 rounded-lg border border-[#E4E4E7] bg-white text-xs text-[#09090B] focus:outline-none focus:border-[#09090B]"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setQuickAddOpen(false)}
              className="px-2.5 py-1.5 rounded-lg border border-[#E4E4E7] bg-white text-[11px] font-semibold text-zinc-600 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              data-testid={`${testIdPrefix}-quick-supplier-save-btn`}
              onClick={handleSubmitQuickAdd}
              className="px-3 py-1.5 rounded-lg bg-[#09090B] hover:bg-zinc-800 text-white text-[11px] font-bold cursor-pointer"
            >
              Save &amp; Select
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
