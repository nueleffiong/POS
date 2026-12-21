import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { filterSuppliersList, validateQuickAddSupplierForm } from './supplierComboboxLogic.ts';
import type { Supplier } from '../types/paysync';

const sampleSuppliers: Supplier[] = [
  {
    id: 'sup-1',
    businessId: 'biz-1',
    name: 'Dangote Wholesale Foods',
    contactPerson: 'Musa Bello',
    phone: '+2348011112222',
    email: 'sales@dangote.example',
    category: 'Food & Grains',
    outstandingBalance: 0,
    overdueBalance: 0,
    totalSupplied: 0,
    leadTimeDays: 2,
  },
  {
    id: 'sup-2',
    businessId: 'biz-1',
    name: 'Fidson Pharma Distributors',
    contactPerson: 'Ada Obi',
    phone: '+2348099998888',
    email: 'orders@fidson.example',
    category: 'Pharmacy',
    outstandingBalance: 0,
    overdueBalance: 0,
    totalSupplied: 0,
    leadTimeDays: 1,
  },
];

describe('supplierComboboxLogic', () => {
  it('filters suppliers across name, contactPerson, phone, and category', () => {
    assert.equal(filterSuppliersList(sampleSuppliers, '').length, 2);
    assert.equal(filterSuppliersList(sampleSuppliers, 'pharma')[0]?.id, 'sup-2');
    assert.equal(filterSuppliersList(sampleSuppliers, 'Musa')[0]?.id, 'sup-1');
    assert.equal(filterSuppliersList(sampleSuppliers, '9998888')[0]?.id, 'sup-2');
    assert.equal(filterSuppliersList(sampleSuppliers, 'nonexistent').length, 0);
  });

  it('validates quick-add supplier fields cleanly', () => {
    const missingName = validateQuickAddSupplierForm({
      name: '   ',
      contactPerson: 'Ada',
      phone: '08012345678',
    });
    assert.equal(missingName.valid, false);
    assert.match(missingName.error || '', /name/i);

    const missingPhone = validateQuickAddSupplierForm({
      name: 'Apex Drinks Ltd',
      contactPerson: 'Tunde',
      phone: '',
    });
    assert.equal(missingPhone.valid, false);
    assert.match(missingPhone.error || '', /phone/i);

    const valid = validateQuickAddSupplierForm({
      name: '  Apex Drinks Ltd  ',
      contactPerson: '',
      phone: ' +2348023456789 ',
      category: '',
    });
    assert.equal(valid.valid, true);
    assert.equal(valid.normalized?.name, 'Apex Drinks Ltd');
    assert.equal(valid.normalized?.contactPerson, 'Apex Drinks Ltd');
    assert.equal(valid.normalized?.category, 'General Supplies');
  });
});
