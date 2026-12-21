import type { Supplier } from '../types/paysync';

export interface QuickAddSupplierDraft {
  name: string;
  contactPerson: string;
  phone: string;
  email?: string;
  category?: string;
}

export function filterSuppliersList(suppliers: Supplier[], query: string): Supplier[] {
  const q = query.trim().toLowerCase();
  if (!q) return suppliers;
  return suppliers.filter(
    (s) =>
      s.name.toLowerCase().includes(q) ||
      (s.contactPerson || '').toLowerCase().includes(q) ||
      (s.phone || '').toLowerCase().includes(q) ||
      (s.category || '').toLowerCase().includes(q)
  );
}

export function validateQuickAddSupplierForm(draft: QuickAddSupplierDraft): {
  valid: boolean;
  error?: string;
  normalized?: {
    name: string;
    contactPerson: string;
    phone: string;
    email: string;
    category: string;
  };
} {
  const name = draft.name.trim();
  const contactPerson = draft.contactPerson.trim() || name;
  const phone = draft.phone.trim();
  const email = (draft.email || '').trim();
  const category = (draft.category || '').trim() || 'General Supplies';

  if (!name) {
    return { valid: false, error: 'Supplier business name is required.' };
  }
  if (!phone) {
    return { valid: false, error: 'Supplier phone number is required.' };
  }

  return {
    valid: true,
    normalized: {
      name,
      contactPerson,
      phone,
      email,
      category,
    },
  };
}
