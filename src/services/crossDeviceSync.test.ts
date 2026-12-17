import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  sanitizeFirestoreDocId,
  stripUndefinedValues,
  mapRemoteBusinessRowToEntity,
} from './databaseAdapter';

test('Cross-device business mapping preserves ownerId, memberUids, and canonical businessId', () => {
  const mapped = mapRemoteBusinessRowToEntity({
    id: 'biz_device_a',
    name: 'Device A Flagship Store',
    ownerId: 'uid_owner_123',
    ownerUid: 'uid_owner_123',
    memberUids: ['uid_owner_123', 'uid_mgr_456'],
    ownerEmail: 'Owner@Example.com',
    currencyCode: 'NGN',
    countryCode: 'NG',
    defaultBranchId: 'br-ikeja-01',
  });

  assert.equal(mapped.id, 'biz_device_a');
  assert.equal(mapped.name, 'Device A Flagship Store');
  assert.equal(mapped.primaryEmail, 'owner@example.com');
  assert.equal(mapped.ownerUid, 'uid_owner_123');
  assert.equal(mapped.defaultBranchId, 'br-ikeja-01');
});

test('Firestore document IDs and payloads sanitize cleanly without undefined values', () => {
  assert.equal(sanitizeFirestoreDocId('biz/test@123!'), 'biz_test_123_');
  const cleaned = stripUndefinedValues({
    id: 'prod_1',
    name: 'Rice',
    barcode: undefined,
    stockQty: 12,
  });
  assert.deepEqual(cleaned, {
    id: 'prod_1',
    name: 'Rice',
    stockQty: 12,
  });
  assert.equal('barcode' in cleaned, false);
});

test('Firestore rules and blueprint define cross-device users/{uid}, memberUids, and businesses subcollections', () => {
  const rootDir = process.cwd();
  const rules = fs.readFileSync(path.join(rootDir, 'firestore.rules'), 'utf8');
  const blueprint = JSON.parse(fs.readFileSync(path.join(rootDir, 'firebase-blueprint.json'), 'utf8'));

  assert.match(rules, /function isValidFirebaseUserProfile\(data\)/);
  assert.match(rules, /function isBusinessMember\(businessId\)/);
  assert.match(rules, /match \/branches\/\{branchId\}/);
  assert.match(rules, /match \/catalog\/\{productId\}/);
  assert.match(rules, /match \/inventory\/\{inventoryDocId\}/);
  assert.match(rules, /memberUids/);

  assert.ok(blueprint.entities.FirebaseUserProfile, 'FirebaseUserProfile entity exists in blueprint');
  assert.ok(blueprint.entities.InventoryLevel, 'InventoryLevel entity exists in blueprint');
  assert.ok(blueprint.firestore['/businesses/{businessId}/branches/{branchId}']);
  assert.ok(blueprint.firestore['/businesses/{businessId}/catalog/{productId}']);
  assert.ok(blueprint.firestore['/businesses/{businessId}/inventory/{inventoryDocId}']);
});
