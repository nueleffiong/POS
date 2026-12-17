import React, { createContext, useContext, useState, useEffect, useMemo, useCallback } from 'react';
import { useAuth } from './AuthContext';
import type { LocalBranchRecord, LocalBusinessRecord } from '../db/db';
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
    try {
      return localStorage.getItem('mbite_active_business_id') || 'biz_default';
    } catch {
      return 'biz_default';
    }
  });

  const [activeBranchId, setActiveBranchId] = useState<string>(() => {
    try {
      return localStorage.getItem('mbite_active_branch_id') || 'main';
    } catch {
      return 'main';
    }
  });

  const [inventoryMode, setInventoryMode] = useState<InventoryMode>(() => {
    try {
      return (localStorage.getItem('mbite_inventory_mode') as InventoryMode) || 'shared_pool';
    } catch {
      return 'shared_pool';
    }
  });

  useEffect(() => {
    if (!bootstrapData) {
      setBusinesses([]);
      setBranches([]);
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
  }, [bootstrapData]);

  const inventoryScopeId = useMemo(() => {
    if (inventoryMode === 'branch_strict') {
      return `${activeBusinessId}_${activeBranchId}`;
    }
    return activeBusinessId;
  }, [activeBusinessId, activeBranchId, inventoryMode]);

  useEffect(() => {
    try {
      localStorage.setItem('mbite_active_business_id', activeBusinessId);
      localStorage.setItem('mbite_active_branch_id', activeBranchId);
      localStorage.setItem('mbite_inventory_mode', inventoryMode);
    } catch {}
  }, [activeBusinessId, activeBranchId, inventoryMode]);

  // Trigger background delta-sync whenever user switches businesses, branches, or inventory mode
  useEffect(() => {
    if (!activeBusinessId || activeBusinessId === 'biz_default' || activeBusinessId === 'biz-default') return;
    void syncService.pullCatalogDelta(activeBusinessId, activeBranchId || 'main', inventoryScopeId);
    if (firebaseUser?.uid) {
      void syncService.updateUserActiveWorkspace(firebaseUser.uid, activeBusinessId, activeBranchId || 'main');
    }
  }, [activeBusinessId, activeBranchId, inventoryScopeId, firebaseUser?.uid]);

  const refreshTenants = useCallback(async () => {
    const res = await refreshBootstrap();
    if (res) {
      setBusinesses(res.businesses);
      setBranches(res.branches);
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
