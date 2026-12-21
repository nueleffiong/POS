import React, { createContext, useContext, useState, useEffect, useMemo, useCallback } from 'react';
import { useAuth } from './AuthContext';
import type { LocalBranchRecord, LocalBusinessRecord } from '../services/syncService';
import { syncService } from '../services/syncService';

export type InventoryMode = 'shared_pool' | 'branch_strict';

interface TenantContextType {
  businesses: LocalBusinessRecord[];
  branches: LocalBranchRecord[];
  loadingTenants: boolean;
  refreshTenants: () => Promise<void>;
  activeBusinessId: string;
  setActiveBusinessId: (id: string) => void;
  activeBranchId: string;
  setActiveBranchId: (id: string) => void;
  inventoryMode: InventoryMode;
  setInventoryMode: (mode: InventoryMode) => void;
  inventoryScopeId: string;
}

const TenantContext = createContext<TenantContextType | undefined>(undefined);

export const TenantProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { firebaseUser, bootstrapData, loading: authLoading, refreshBootstrap } = useAuth();

  const [businesses, setBusinesses] = useState<LocalBusinessRecord[]>([]);
  const [branches, setBranches] = useState<LocalBranchRecord[]>([]);

  const [activeBusinessId, setActiveBusinessId] = useState<string>(() => {
    return bootstrapData?.activeBusinessId || (firebaseUser ? `biz_${firebaseUser.uid.slice(0, 12)}` : 'biz_default');
  });
  const [activeBranchId, setActiveBranchId] = useState<string>(() => {
    return bootstrapData?.activeBranchId || 'branch_main';
  });
  const [inventoryMode, setInventoryMode] = useState<InventoryMode>('shared_pool');

  useEffect(() => {
    if (!bootstrapData) {
      if (firebaseUser) {
        const fallbackBizId = `biz_${firebaseUser.uid.slice(0, 12)}`;
        setActiveBusinessId(fallbackBizId);
        setActiveBranchId('branch_main');
      }
      return;
    }
    setBusinesses(bootstrapData.businesses);
    setBranches(bootstrapData.branches);
    if (bootstrapData.activeBusinessId) {
      setActiveBusinessId(bootstrapData.activeBusinessId);
    }
    if (bootstrapData.activeBranchId) {
      setActiveBranchId(bootstrapData.activeBranchId);
    }
  }, [bootstrapData, firebaseUser]);

  const inventoryScopeId = useMemo(() => {
    if (inventoryMode === 'branch_strict') {
      return `${activeBusinessId}_${activeBranchId}`;
    }
    return activeBusinessId;
  }, [activeBusinessId, activeBranchId, inventoryMode]);

  // Persist user's active workspace selection to Firestore whenever user switches businesses or branches
  useEffect(() => {
    if (!activeBusinessId || activeBusinessId === 'biz_default' || activeBusinessId === 'biz-default') return;
    if (firebaseUser?.uid) {
      void syncService.updateUserActiveWorkspace(firebaseUser.uid, activeBusinessId, activeBranchId || 'branch_main');
    }
  }, [activeBusinessId, activeBranchId, firebaseUser?.uid]);

  const refreshTenants = useCallback(async () => {
    const res = await refreshBootstrap();
    if (res) {
      setBusinesses(res.businesses);
      setBranches(res.branches);
      if (res.activeBusinessId) setActiveBusinessId(res.activeBusinessId);
      if (res.activeBranchId) setActiveBranchId(res.activeBranchId);
    }
  }, [refreshBootstrap]);

  return (
    <TenantContext.Provider
      value={{
        businesses,
        branches,
        loadingTenants: authLoading,
        refreshTenants,
        activeBusinessId,
        setActiveBusinessId,
        activeBranchId,
        setActiveBranchId,
        inventoryMode,
        setInventoryMode,
        inventoryScopeId,
      }}
    >
      {children}
    </TenantContext.Provider>
  );
};

export const useTenant = () => {
  const context = useContext(TenantContext);
  if (!context) throw new Error('useTenant must be used within a TenantProvider');
  return context;
};
