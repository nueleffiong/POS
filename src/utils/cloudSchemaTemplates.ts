/**
 * Embedded Cloud Security Template for MbiteOS Cloud Diagnostics.
 * - Hardened Multi-Tenant Cloud Firestore Security Rules
 */

export const FIRESTORE_RULES_TEMPLATE = `rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function isSignedIn() {
      return request.auth != null;
    }

    function normalizedAuthEmail() {
      return isSignedIn() && request.auth.token.email != null
        ? request.auth.token.email.lower()
        : '';
    }

    function isMasterSuperAdmin() {
      return isSignedIn() && (
        request.auth.token.role == 'MASTER_SUPER_ADMIN'
        || exists(/databases/$(database)/documents/internal_admins/$(normalizedAuthEmail()))
      );
    }

    function ownsBusiness(bizId) {
      return isSignedIn() && (
        isMasterSuperAdmin()
        || (
          exists(/databases/$(database)/documents/businesses/$(bizId))
          && (
            get(/databases/$(database)/documents/businesses/$(bizId)).data.get('ownerEmail', '').lower() == normalizedAuthEmail()
            || get(/databases/$(database)/documents/businesses/$(bizId)).data.get('owner_email', '').lower() == normalizedAuthEmail()
          )
        )
        || (
          exists(/databases/$(database)/documents/app_users/$(request.auth.uid))
          && get(/databases/$(database)/documents/app_users/$(request.auth.uid)).data.get('business_id', '') == bizId
        )
      );
    }

    // Businesses: strictly isolated per ownerEmail or assigned business_id
    match /businesses/{businessId} {
      allow read: if isSignedIn() && (
        resource.data.get('ownerEmail', '').lower() == normalizedAuthEmail()
        || resource.data.get('owner_email', '').lower() == normalizedAuthEmail()
        || ownsBusiness(businessId)
      );
      allow create: if isSignedIn()
        && (
          request.resource.data.get('ownerEmail', '').lower() == normalizedAuthEmail()
          || request.resource.data.get('owner_email', '').lower() == normalizedAuthEmail()
        );
      allow update, delete: if ownsBusiness(businessId);
    }

    // Products: strictly scoped by business_id
    match /products/{productId} {
      allow read: if isSignedIn() && ownsBusiness(resource.data.get('business_id', resource.data.get('businessId', '')));
      allow create, update: if isSignedIn() && ownsBusiness(request.resource.data.get('business_id', request.resource.data.get('businessId', '')));
      allow delete: if isSignedIn() && ownsBusiness(resource.data.get('business_id', resource.data.get('businessId', '')));
    }

    // Sales & Stock Ledger: immutable write-once audit trail per business_id
    match /sales/{saleId} {
      allow read: if isSignedIn() && ownsBusiness(resource.data.get('business_id', resource.data.get('businessId', '')));
      allow create: if isSignedIn() && ownsBusiness(request.resource.data.get('business_id', request.resource.data.get('businessId', '')));
      allow update, delete: if false;
    }

    match /stock_ledger/{entryId} {
      allow read: if isSignedIn() && ownsBusiness(resource.data.get('business_id', resource.data.get('businessId', '')));
      allow create: if isSignedIn() && ownsBusiness(request.resource.data.get('business_id', request.resource.data.get('businessId', '')));
      allow update, delete: if false;
    }

    match /test/connection {
      allow read: if true;
    }
  }
}
`;
