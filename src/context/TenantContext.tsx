import React, { createContext, useContext, useState, useEffect, useMemo } from 'react';

export type InventoryMode = 'shared_pool' | 'branch_strict';

interface TenantContextType {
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

  const inventoryScopeId = useMemo(() => {
    if (inventoryMode === 'branch_strict') {
      return `${activeBusinessId}_${activeBranchId}`;
    }
    return activeBusinessId; // 'shared_pool'
  }, [activeBusinessId, activeBranchId, inventoryMode]);

  useEffect(() => {
    try {
      localStorage.setItem('mbite_active_business_id', activeBusinessId);
      localStorage.setItem('mbite_active_branch_id', activeBranchId);
      localStorage.setItem('mbite_inventory_mode', inventoryMode);
    } catch {}
  }, [activeBusinessId, activeBranchId, inventoryMode]);

  return (
    <TenantContext.Provider
      value={{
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
