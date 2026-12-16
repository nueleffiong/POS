import React, { useState } from 'react';
import { usePaySync } from '../context/PaySyncContext';
import { StaffMember, StaffRole } from '../types/paysync';
import {
  ROLE_CONFIGURATIONS,
  generateSupervisorPin,
  validatePinFormat,
  calculateShiftDiscrepancy,
} from '../utils/rbacLogic';
import { getCurrencySymbol } from '../utils/formatMoney';
import {
  deriveBusinessStoreCode,
  generateStaffPassword,
  normalizeAuthEmail,
} from '../utils/authPersistenceLogic';
import {
  Shield,
  ShieldAlert,
  ShieldCheck,
  Users,
  KeyRound,
  Clock,
  UserPlus,
  Edit2,
  Lock,
  Unlock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ArrowRight,
  RefreshCw,
  Eye,
  EyeOff,
  Building2,
  Phone,
  Mail,
  Coins,
  Receipt,
  Sparkles,
  Info,
  Copy,
  Check,
} from 'lucide-react';

export const TeamRolesManagementScreen: React.FC = () => {
  const {
    currentUser,
    staffMembers,
    addStaffMember,
    updateStaffMember,
    deleteStaffMember,
    branches,
    activeBranchId,
    setActiveBranchId,
    navigateTo,
    activeShiftSession,
    shiftSessions,
    startCashierShift,
    endCashierShift,
    logSecurityAction,
    formatAmount,
    activeCurrencyCode,
    activeBusiness,
    overrideLogs,
    bankAccounts,
    posTerminals,
    isOffline,
  } = usePaySync();

  const activeStoreCode = deriveBusinessStoreCode(activeBusiness);
  const [storeCodeCopied, setStoreCodeCopied] = useState(false);
  const currencySymbol = getCurrencySymbol(activeCurrencyCode);
  const isOwner = currentUser?.role === 'owner' || currentUser?.role === 'paysyncos_internal_admin';

  // Branch filter state & Staff vs Manager Approvals tab
  const [selectedBranchFilter, setSelectedBranchFilter] = useState<string>('all');
  const [activeStaffTab, setActiveStaffTab] = useState<'directory' | 'approvals'>('directory');

  // Staff modal state
  const [isStaffModalOpen, setIsStaffModalOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState<StaffMember | null>(null);
  const [formName, setFormName] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formBranchId, setFormBranchId] = useState('ikeja');
  const [formRole, setFormRole] = useState<StaffRole>('cashier');
  const [formPin, setFormPin] = useState('1234');
  const [formAssignedPassword, setFormAssignedPassword] = useState('');
  const [showAssignedPassword, setShowAssignedPassword] = useState(false);
  const [inviteCopied, setInviteCopied] = useState(false);
  const [isSavingStaff, setIsSavingStaff] = useState(false);
  const [formShiftSchedule, setFormShiftSchedule] = useState('Morning Shift (07:30 - 15:30)');
  const [formDefaultBankAccountId, setFormDefaultBankAccountId] = useState<string>('');
  const [formDefaultPosTerminalId, setFormDefaultPosTerminalId] = useState<string>('');

  // Quick PIN reset modal
  const [pinResetStaff, setPinResetStaff] = useState<StaffMember | null>(null);
  const [newGeneratedPin, setNewGeneratedPin] = useState('');

  // In-app delete staff confirmation modal (avoids iframe-blocked window.confirm)
  const [staffToDelete, setStaffToDelete] = useState<StaffMember | null>(null);

  // Active shift end modal override from management screen
  const [reconciliationModalSessionId, setReconciliationModalSessionId] = useState<string | null>(null);
  const [countedCashInput, setCountedCashInput] = useState<string>('');
  const [reconciliationNotes, setReconciliationNotes] = useState<string>('');

  // 1. RBAC Guard: If user is Cashier, block access!
  if (currentUser?.role === 'cashier') {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16">
        <div className="bg-rose-50 border-2 border-rose-200 rounded-2xl p-8 text-center shadow-lg">
          <div className="w-16 h-16 bg-rose-100 text-rose-600 rounded-full flex items-center justify-center mx-auto mb-4 ring-8 ring-rose-50">
            <ShieldAlert className="w-8 h-8" />
          </div>
          <h2 className="text-2xl font-bold text-slate-900 mb-2">Access Denied — Restricted Area</h2>
          <p className="text-slate-600 max-w-lg mx-auto mb-6 text-sm">
            Cashier account <span className="font-semibold text-slate-900">{currentUser.name}</span> does not have
            authorization to access Team Roles, Staff Assignment, or Shift Audit controls.
            Under MbiteOS RBAC, floor staff are strictly restricted to POS checkout operations.
          </p>
          <div className="flex justify-center gap-3">
            <button
              type="button"
              onClick={() => navigateTo('/app/pos', 'cashier')}
              className="px-6 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold rounded-xl shadow-sm transition flex items-center gap-2 cursor-pointer"
            >
              <span>← Return to Cashier POS Till</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Filter staff based on selected branch
  const filteredStaff =
    selectedBranchFilter === 'all'
      ? staffMembers
      : staffMembers.filter((s) => s.branchId === selectedBranchFilter);

  // Filter active shift sessions
  const activeShiftsList = shiftSessions.filter((s) => s.status === 'active');
  if (activeShiftSession && activeShiftSession.status === 'active') {
    if (!activeShiftsList.some((s) => s.id === activeShiftSession.id)) {
      activeShiftsList.unshift(activeShiftSession);
    }
  }

  // Open modal for new staff
  const handleOpenAddModal = () => {
    setEditingStaff(null);
    setFormName('');
    setFormEmail('');
    setFormPhone('');
    setFormBranchId(activeBranchId === 'all' ? 'ikeja' : activeBranchId);
    setFormRole('cashier');
    setFormPin(generateSupervisorPin());
    setFormAssignedPassword('');
    setShowAssignedPassword(false);
    setInviteCopied(false);
    setFormShiftSchedule('Morning Shift (07:30 - 15:30)');
    setFormDefaultBankAccountId('');
    setFormDefaultPosTerminalId('');
    setIsStaffModalOpen(true);
  };

  // Open modal for editing existing staff
  const handleOpenEditModal = (staff: StaffMember) => {
    setEditingStaff(staff);
    setFormName(staff.name);
    setFormEmail(staff.email);
    setFormPhone(staff.phone);
    setFormBranchId(staff.branchId);
    setFormRole(staff.role);
    setFormPin(staff.pinHash || staff.pin ? '••••' : generateSupervisorPin());
    setFormAssignedPassword('');
    setShowAssignedPassword(false);
    setInviteCopied(false);
    setFormShiftSchedule(staff.shiftSchedule || 'Morning Shift (07:30 - 15:30)');
    setFormDefaultBankAccountId(staff.defaultBankAccountId || '');
    setFormDefaultPosTerminalId(staff.defaultPosTerminalId || '');
    setIsStaffModalOpen(true);
  };

  // Save staff member
  const handleSaveStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim() || isSavingStaff) return;

    setIsSavingStaff(true);
    try {
      const normalizedEmail = normalizeAuthEmail(
        formEmail.trim() || `${formName.toLowerCase().replace(/\s+/g, '.')}@mbiteos.com`
      );
      const assignedPasswordClean = formAssignedPassword.trim() || undefined;

      if (editingStaff) {
        await updateStaffMember(editingStaff.id, {
          name: formName.trim(),
          email: normalizedEmail,
          phone: formPhone.trim(),
          branchId: formBranchId,
          role: formRole,
          pin: formPin,
          shiftSchedule: formShiftSchedule,
          defaultBankAccountId: formDefaultBankAccountId || undefined,
          defaultPosTerminalId: formDefaultPosTerminalId || undefined,
          assignedPassword: assignedPasswordClean,
        });
        logSecurityAction({
          actionType: 'pin_reset',
          authorizedBy: currentUser?.name || 'Owner',
          cashierName: formName,
          branchName: branches.find((b) => b.id === formBranchId)?.name || formBranchId,
          details: `Updated staff profile and role for ${formName} to ${formRole}${assignedPasswordClean ? ' (assigned login password updated)' : ''}.`,
        });
      } else {
        await addStaffMember({
          name: formName.trim(),
          email: normalizedEmail,
          phone: formPhone.trim() || '0802-000-0000',
          branchId: formBranchId,
          role: formRole,
          pin: formPin,
          status: 'active',
          shiftSchedule: formShiftSchedule,
          defaultBankAccountId: formDefaultBankAccountId || undefined,
          defaultPosTerminalId: formDefaultPosTerminalId || undefined,
          assignedPassword: assignedPasswordClean,
        });
        logSecurityAction({
          actionType: 'pin_reset',
          authorizedBy: currentUser?.name || 'Owner',
          cashierName: formName,
          branchName: branches.find((b) => b.id === formBranchId)?.name || formBranchId,
          details: `Enrolled new staff member ${formName} as ${formRole} with login credentials & 4-digit PIN.`,
        });
      }

      setIsStaffModalOpen(false);
    } finally {
      setIsSavingStaff(false);
    }
  };

  const handleCopyStaffInvite = () => {
    const branchLabel = branches.find((b) => b.id === formBranchId)?.name || formBranchId;
    const staffEmail = normalizeAuthEmail(
      formEmail.trim() || `${(formName || 'staff').toLowerCase().replace(/\s+/g, '.')}@mbiteos.com`
    );
    const origin =
      typeof window !== 'undefined' ? `${window.location.origin}/app/login` : '/app/login';
    const lines = [
      `MbiteOS Staff Login Invite — ${formName || 'Team Member'}`,
      `Store Code: ${activeStoreCode}`,
      `Role: ${ROLE_CONFIGURATIONS[formRole]?.title || formRole}`,
      `Branch: ${branchLabel}`,
      `Login URL: ${origin}`,
      `Email: ${staffEmail}`,
      formAssignedPassword.trim()
        ? `Assigned Password: ${formAssignedPassword.trim()}`
        : `Password: Use existing assigned password (or Quick PIN Sign-In)`,
      `4-Digit Terminal PIN: ${formPin === '••••' ? 'Existing PIN preserved (hashed on file)' : formPin}`,
    ];
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(lines.join('\n'));
    }
    setInviteCopied(true);
    setTimeout(() => setInviteCopied(false), 2500);
  };

  // Quick reset PIN handler
  const handleOpenPinReset = (staff: StaffMember) => {
    setPinResetStaff(staff);
    setNewGeneratedPin(generateSupervisorPin());
  };

  const handleConfirmPinReset = () => {
    if (!pinResetStaff || !/^\d{4}$/.test(newGeneratedPin)) return;
    void updateStaffMember(pinResetStaff.id, {
      pin: newGeneratedPin,
      overridePin: newGeneratedPin,
    });
    logSecurityAction({
      actionType: 'pin_reset',
      authorizedBy: currentUser?.name || 'Owner',
      cashierName: pinResetStaff.name,
      branchName: branches.find((b) => b.id === pinResetStaff.branchId)?.name || pinResetStaff.branchId,
      details: `Updated 4-digit Manager Override PIN for ${pinResetStaff.name} (${pinResetStaff.role}).`,
    });
    setPinResetStaff(null);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 space-y-8">
      {/* 1. Header Banner */}
      <div className="bg-white border border-[#E4E4E7] rounded-2xl p-6 spatial-card flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-mono text-[10px] font-bold uppercase bg-[#2563EB]/[0.08] text-[#2563EB] border border-[#2563EB]/25">
              <ShieldCheck className="w-3.5 h-3.5" />
              RBAC &amp; STAFF PERMISSIONS
            </span>
            <span className="text-xs text-zinc-400">·</span>
            <span className="text-xs text-zinc-500 font-medium">
              Role: <strong className="text-[#09090B] uppercase font-mono">{currentUser?.role}</strong>
            </span>
          </div>
          <h1 className="text-2xl font-extrabold text-[#09090B] tracking-tight">
            Staff &amp; RBAC Role Management
          </h1>
          <p className="text-xs sm:text-sm text-zinc-600 mt-1 max-w-2xl">
            Enforce least-privilege security boundaries across Cashiers, Branch Managers, and Owners.
            Assign 4-digit supervisor override PINs and monitor live floor drawer float sessions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            data-testid="copy-store-code-btn"
            onClick={() => {
              if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
                void navigator.clipboard.writeText(activeStoreCode);
              }
              setStoreCodeCopied(true);
              setTimeout(() => setStoreCodeCopied(false), 2000);
            }}
            className="flex items-center gap-2 px-3 py-2 bg-[#F7F7F5] hover:bg-zinc-100 border border-[#E4E4E7] rounded-xl text-xs cursor-pointer"
            title="Share this Store Code for cross-device Cashier / Staff sign-in"
          >
            <span className="text-[10px] font-mono uppercase text-zinc-500 font-bold">
              Store Code
            </span>
            <span className="font-mono font-bold text-[#09090B]">{activeStoreCode}</span>
            {storeCodeCopied ? (
              <Check className="w-3.5 h-3.5 text-[#10B981]" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-[#2563EB]" />
            )}
          </button>
          <button
            type="button"
            data-testid="team-enroll-staff-btn"
            disabled={isOffline}
            title={isOffline ? 'Requires internet connection' : 'Enroll a new staff member'}
            onClick={handleOpenAddModal}
            className="flex items-center gap-2 px-4 py-2.5 bg-[#09090B] hover:bg-zinc-800 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold rounded-xl transition cursor-pointer tactile-btn-shadow"
          >
            <UserPlus className="w-4 h-4 text-[#10B981]" />
            <span>Enroll Staff Member</span>
          </button>
        </div>
      </div>

      {/* 2. Key Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E4E4E7] spatial-card rounded-2xl p-4 flex items-center gap-4">
          <div className="w-12 h-12 bg-blue-50 text-blue-600 rounded-xl flex items-center justify-center shrink-0">
            <Users className="w-6 h-6" />
          </div>
          <div>
            <div className="text-xs text-slate-500 font-medium">Total Staff Directory</div>
            <div className="text-2xl font-black text-slate-900">{staffMembers.length}</div>
            <div className="text-[11px] text-slate-500 mt-0.5">Across 3 physical branches</div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 bg-emerald-50 text-emerald-600 rounded-xl flex items-center justify-center shrink-0">
            <Coins className="w-6 h-6" />
          </div>
          <div>
            <div className="text-xs text-slate-500 font-medium">Active Drawer Shifts</div>
            <div className="text-2xl font-black text-emerald-600 flex items-center gap-1.5">
              <span>{activeShiftsList.length}</span>
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">Live till cash floats locked</div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 bg-indigo-50 text-indigo-600 rounded-xl flex items-center justify-center shrink-0">
            <KeyRound className="w-6 h-6" />
          </div>
          <div>
            <div className="text-xs text-slate-500 font-medium">Supervisor PIN Overrides</div>
            <div className="text-2xl font-black text-slate-900">
              {staffMembers.filter((s) => s.role === 'supervisor' || s.role === 'manager' || s.role === 'owner').length}
            </div>
            <div className="text-[11px] text-indigo-600 font-semibold mt-0.5">Active 4-digit PINs assigned</div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 bg-purple-50 text-purple-600 rounded-xl flex items-center justify-center shrink-0">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <div className="text-xs text-slate-500 font-medium">RBAC Boundary Guard</div>
            <div className="text-sm font-bold text-slate-900 flex items-center gap-1">
              <span>Enforced</span>
              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">Cashiers isolated from P&L</div>
          </div>
        </div>
      </div>

      {/* 3. Live Active Drawer Shifts Section */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Clock className="w-5 h-5 text-emerald-600" />
              <span>Active Floor Drawer Shifts & Live Cash Floats</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Cash drawers currently open on POS counters. Track running cash, transfer, and card receipts in real time.
            </p>
          </div>
          <span className="text-xs px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 font-bold border border-emerald-200">
            {activeShiftsList.length} Active Till{activeShiftsList.length === 1 ? '' : 's'}
          </span>
        </div>

        {activeShiftsList.length === 0 ? (
          <div className="text-center py-8 bg-slate-50 rounded-xl border border-dashed border-slate-200 text-slate-500 text-sm">
            <Clock className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <p className="font-semibold text-slate-700">No active shifts at this moment</p>
            <p className="text-xs text-slate-500 mt-1">
              Cashiers must declare their starting float upon logging into the POS till.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wider bg-slate-50">
                  <th className="py-3 px-4">Cashier & Till</th>
                  <th className="py-3 px-4">Branch</th>
                  <th className="py-3 px-4">Clock-In Time</th>
                  <th className="py-3 px-4">Starting Float</th>
                  <th className="py-3 px-4">Cash Sales</th>
                  <th className="py-3 px-4">Transfer / POS</th>
                  <th className="py-3 px-4 font-bold text-slate-900">Expected in Drawer</th>
                  <th className="py-3 px-4 text-right">Manager Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeShiftsList.map((shift) => {
                  const expectedCash = shift.startingFloat + shift.totalCashSales;
                  const durationHours = Math.max(
                    0.1,
                    ((Date.now() - shift.clockInTime) / (1000 * 60 * 60)).toFixed(1) as any
                  );

                  return (
                    <tr key={shift.id} className="hover:bg-slate-50/70 transition">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold text-xs">
                            {shift.cashierName.slice(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <div className="font-semibold text-slate-900">{shift.cashierName}</div>
                            <div className="text-xs text-slate-500">{shift.counterName || 'Checkout Counter #01'}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 font-medium">
                        {shift.branchName || shift.branchId}
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 text-xs">
                        <div>{new Date(shift.clockInTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
                        <div className="text-[10px] text-slate-400">({durationHours} hrs active)</div>
                      </td>
                      <td className="py-3.5 px-4 text-slate-900 font-semibold">
                        {formatAmount(shift.startingFloat)}
                      </td>
                      <td className="py-3.5 px-4 text-emerald-600 font-semibold">
                        +{formatAmount(shift.totalCashSales)}
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 text-xs">
                        <div>Transfers: {formatAmount(shift.totalTransferSales)}</div>
                        <div>POS Cards: {formatAmount(shift.totalPosSales)}</div>
                      </td>
                      <td className="py-3.5 px-4 font-bold text-slate-900 text-base">
                        {formatAmount(expectedCash)}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setReconciliationModalSessionId(shift.id);
                            setCountedCashInput(expectedCash.toString());
                            setReconciliationNotes('');
                          }}
                          className="px-3 py-1.5 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-lg transition cursor-pointer"
                        >
                          Reconcile & Close
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 4. RBAC Permission Matrix Explainer Cards */}
      <div className="bg-slate-900 text-white rounded-2xl p-6 shadow-xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-4">
          <div>
            <h2 className="text-lg font-bold flex items-center gap-2 text-white">
              <Shield className="w-5 h-5 text-indigo-400" />
              <span>Configured Role Definitions & Security Boundaries</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Zero-trust role boundaries ensure sensitive corporate metrics, gateway credentials, and P&L are never exposed to floor cashiers.
            </p>
          </div>
          <span className="text-xs text-slate-400 font-mono">ENFORCED IN ROUTER & CONTEXT</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
          {/* Cashier Role Card */}
          <div className="bg-slate-800/80 border border-slate-700/80 rounded-xl p-4 flex flex-col justify-between space-y-3">
            <div>
              <div className="flex items-center justify-between">
                <span className="px-2 py-0.5 rounded text-xs font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                  Role A: Cashier
                </span>
                <span className="text-[11px] text-slate-400">Till Operations</span>
              </div>
              <h3 className="font-bold text-white text-base mt-2">Cashier / Floor Staff</h3>
              <p className="text-xs text-slate-300 mt-1">
                Access exclusively restricted to the active Cashier POS checkout screen,
                barcode scanner, and local drawer transactions.
              </p>
            </div>
            <div className="space-y-1.5 text-xs border-t border-slate-700/60 pt-3">
              <div className="flex items-center gap-1.5 text-emerald-300">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>Active POS Till & Fast Barcode Scan</span>
              </div>
              <div className="flex items-center gap-1.5 text-emerald-300">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>Mandatory Starting Float & Drawer Count</span>
              </div>
              <div className="flex items-center gap-1.5 text-rose-300">
                <XCircle className="w-3.5 h-3.5 shrink-0" />
                <span>Zero access to Store P&L or Net Margins</span>
              </div>
              <div className="flex items-center gap-1.5 text-rose-300">
                <XCircle className="w-3.5 h-3.5 shrink-0" />
                <span>Zero access to Payment Gateway API Keys</span>
              </div>
            </div>
          </div>

          {/* Supervisor / Branch Manager Card */}
          <div className="bg-slate-800/80 border border-slate-700/80 rounded-xl p-4 flex flex-col justify-between space-y-3">
            <div>
              <div className="flex items-center justify-between">
                <span className="px-2 py-0.5 rounded text-xs font-bold bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
                  Role B: Branch Manager
                </span>
                <span className="text-[11px] text-slate-400">Branch Oversight</span>
              </div>
              <h3 className="font-bold text-white text-base mt-2">Supervisor & Branch Manager</h3>
              <p className="text-xs text-slate-300 mt-1">
                Local branch inventory control, supervisor 4-digit PIN authorization for cart voids and discounts, and staff shift audit.
              </p>
            </div>
            <div className="space-y-1.5 text-xs border-t border-slate-700/60 pt-3">
              <div className="flex items-center gap-1.5 text-emerald-300">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>4-Digit PIN Supervisor Overrides</span>
              </div>
              <div className="flex items-center gap-1.5 text-emerald-300">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>Branch Inventory Intake (GRN) & Restocks</span>
              </div>
              <div className="flex items-center gap-1.5 text-emerald-300">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>Staff Shift Reconciliation & Till Shortage Flagging</span>
              </div>
              <div className="flex items-center gap-1.5 text-rose-300">
                <XCircle className="w-3.5 h-3.5 shrink-0" />
                <span>Cannot alter global gateway API credentials</span>
              </div>
            </div>
          </div>

          {/* Business Owner Card */}
          <div className="bg-slate-800/80 border border-slate-700/80 rounded-xl p-4 flex flex-col justify-between space-y-3">
            <div>
              <div className="flex items-center justify-between">
                <span className="px-2 py-0.5 rounded text-xs font-bold bg-purple-500/20 text-purple-300 border border-purple-500/30">
                  Role C: Business Owner
                </span>
                <span className="text-[11px] text-purple-300 font-bold">Root Admin</span>
              </div>
              <h3 className="font-bold text-white text-base mt-2">Business Owner / Super Admin</h3>
              <p className="text-xs text-slate-300 mt-1">
                Root access across all physical branches, consolidated P&L statements, Moniepoint/OPay API credentials, and AI CFO suite.
              </p>
            </div>
            <div className="space-y-1.5 text-xs border-t border-slate-700/60 pt-3">
              <div className="flex items-center gap-1.5 text-purple-300">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>Consolidated Multi-Branch P&L & Net Margins</span>
              </div>
              <div className="flex items-center gap-1.5 text-purple-300">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>Regional Payment Rails & POS Terminal Binding</span>
              </div>
              <div className="flex items-center gap-1.5 text-purple-300">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>Staff Role Assignment & Root Security Administration</span>
              </div>
              <div className="flex items-center gap-1.5 text-purple-300">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>Autonomous AI Copilot CFO & Multi-Store Insights</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 5. Staff Directory & Manager Approvals Log */}
      <div className="bg-white border border-[#E4E4E7] rounded-2xl p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4E4E7] pb-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="team-tab-directory"
              onClick={() => setActiveStaffTab('directory')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                activeStaffTab === 'directory'
                  ? 'bg-[#09090B] text-white border-[#09090B]'
                  : 'bg-white text-zinc-600 border-[#E4E4E7] hover:bg-[#F7F7F5]'
              }`}
            >
              Staff Directory &amp; Override PINs ({staffMembers.length})
            </button>
            <button
              type="button"
              data-testid="team-tab-approvals-log"
              onClick={() => setActiveStaffTab('approvals')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition cursor-pointer inline-flex items-center gap-1.5 ${
                activeStaffTab === 'approvals'
                  ? 'bg-[#09090B] text-white border-[#09090B]'
                  : 'bg-white text-zinc-600 border-[#E4E4E7] hover:bg-[#F7F7F5]'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[#10B981]" />
              <span>Manager Approvals Log</span>
              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-white/15 border border-current/20">
                {overrideLogs.length}
              </span>
            </button>
          </div>

          {/* Branch Filter Tabs (shown for Directory) */}
          {activeStaffTab === 'directory' && (
            <div className="flex items-center gap-1.5 bg-[#F7F7F5] p-1 rounded-xl text-xs font-semibold border border-[#E4E4E7]">
              <button
                type="button"
                onClick={() => setSelectedBranchFilter('all')}
                className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                  selectedBranchFilter === 'all'
                    ? 'bg-white text-[#09090B] shadow-xs'
                    : 'text-zinc-600 hover:text-[#09090B]'
                }`}
              >
                All Branches ({staffMembers.length})
              </button>
              {branches.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setSelectedBranchFilter(b.id)}
                  className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                    selectedBranchFilter === b.id
                      ? 'bg-white text-[#09090B] shadow-xs'
                      : 'text-zinc-600 hover:text-[#09090B]'
                  }`}
                >
                  {b.name.split(' ')[0]} ({staffMembers.filter((s) => s.branchId === b.id).length})
                </button>
              ))}
            </div>
          )}
        </div>

        {activeStaffTab === 'approvals' ? (
          <div data-testid="manager-approvals-log-table" className="overflow-x-auto">
            {overrideLogs.length === 0 ? (
              <div className="py-10 text-center text-xs text-zinc-500">
                No manager PIN approvals recorded yet for this business.
              </div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E4E4E7] text-[10.5px] font-mono font-bold text-zinc-500 uppercase tracking-wider bg-[#F7F7F5]/60">
                    <th className="py-3 px-4">Date &amp; Time</th>
                    <th className="py-3 px-4">Approval Type</th>
                    <th className="py-3 px-4">Requested By</th>
                    <th className="py-3 px-4">Approved By</th>
                    <th className="py-3 px-4">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E4E7]">
                  {overrideLogs.map((log) => {
                    const typeLabels: Record<string, string> = {
                      discount_override: 'Discount Override (>10%)',
                      credit_limit_override: 'Credit Limit Override',
                      return_refund: 'Return / Refund',
                      void_sale: 'Void Sale',
                    };
                    return (
                      <tr key={log.id} className="hover:bg-[#F7F7F5]/60">
                        <td className="py-3 px-4 font-mono text-[11px] text-zinc-600 whitespace-nowrap">
                          {new Date(log.createdAt).toLocaleString()}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded-md bg-[#2563EB]/10 text-[#2563EB] font-semibold text-[11px]">
                            {typeLabels[log.actionType] || log.actionType}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-semibold text-[#09090B]">
                          {log.requestedBy}
                        </td>
                        <td className="py-3 px-4">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#10B981]/10 text-[#059669] font-bold text-[11px]">
                            <CheckCircle2 className="w-3 h-3" />
                            {log.approvedBy}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-zinc-600">{log.details}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        ) : (
        /* Staff Table */
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wider bg-slate-50">
                <th className="py-3 px-4">Staff Member</th>
                <th className="py-3 px-4">Assigned Role</th>
                <th className="py-3 px-4">Branch Location</th>
                <th className="py-3 px-4">Shift & Activity</th>
                <th className="py-3 px-4">Supervisor Override PIN</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredStaff.map((staff) => {
                const branch = branches.find((b) => b.id === staff.branchId);
                const roleConfig = ROLE_CONFIGURATIONS[staff.role] || ROLE_CONFIGURATIONS.cashier;
                const isActiveShift =
                  staff.role === 'cashier' &&
                  activeShiftsList.some((s) => s.cashierName.toLowerCase().includes(staff.name.toLowerCase()));

                return (
                  <tr key={staff.id} className="hover:bg-slate-50/80 transition">
                    {/* Staff Member Info */}
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-slate-100 border border-slate-200 text-slate-700 flex items-center justify-center font-bold text-xs shrink-0">
                          {staff.name
                            .split(' ')
                            .map((p) => p[0])
                            .slice(0, 2)
                            .join('')}
                        </div>
                        <div>
                          <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                            <span>{staff.name}</span>
                            {staff.status === 'suspended' && (
                              <span className="text-[10px] px-1.5 py-0.2 rounded bg-rose-100 text-rose-700 font-bold">
                                Suspended
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-500 flex items-center gap-2 mt-0.5">
                            <span className="flex items-center gap-1">
                              <Phone className="w-3 h-3 text-slate-400" />
                              {staff.phone}
                            </span>
                            <span className="text-slate-300">•</span>
                            <span className="flex items-center gap-1">
                              <Mail className="w-3 h-3 text-slate-400" />
                              {staff.email}
                            </span>
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Assigned Role */}
                    <td className="py-3.5 px-4">
                      <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold border ${roleConfig.badgeBg}`}>
                        {staff.role === 'owner' ? (
                          <ShieldCheck className="w-3.5 h-3.5" />
                        ) : staff.role === 'supervisor' || staff.role === 'manager' ? (
                          <KeyRound className="w-3.5 h-3.5" />
                        ) : (
                          <Users className="w-3.5 h-3.5" />
                        )}
                        <span>{roleConfig.title.split('/')[0]}</span>
                      </span>
                    </td>

                    {/* Branch Location & Assigned Payment Setup */}
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-1.5 text-slate-700 font-medium text-xs">
                        <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>{branch?.name || staff.branchId}</span>
                      </div>
                      {(() => {
                        const assignedBank = bankAccounts.find((b) => b.id === staff.defaultBankAccountId);
                        const assignedPos =
                          posTerminals.find((t) => t.id === staff.defaultPosTerminalId) ||
                          posTerminals.find((t) => t.defaultCashierId === staff.id && t.active);
                        if (!assignedBank && !assignedPos) return null;
                        return (
                          <div className="flex flex-wrap items-center gap-1 mt-1.5">
                            {assignedBank && (
                              <span
                                dir="ltr"
                                className="inline-flex items-center px-1.5 py-0.5 rounded bg-[#F7F7F5] border border-[#E4E4E7] text-[10px] font-mono text-zinc-700"
                              >
                                {assignedBank.bankName.split(' ')[0]} ···{assignedBank.accountNumber.slice(-4)}
                              </span>
                            )}
                            {assignedPos && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-[#2563EB]/10 border border-[#2563EB]/20 text-[10px] font-medium text-[#2563EB]">
                                {assignedPos.label}
                              </span>
                            )}
                          </div>
                        );
                      })()}
                    </td>

                    {/* Shift & Activity Status */}
                    <td className="py-3.5 px-4 text-xs">
                      {isActiveShift ? (
                        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-semibold border border-emerald-200">
                          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                          <span>Active Drawer Shift</span>
                        </div>
                      ) : (
                        <div className="text-slate-500">
                          <div className="font-medium text-slate-700">{staff.shiftSchedule || 'Scheduled'}</div>
                          <div className="text-[10px] text-slate-400">{staff.lastActive}</div>
                        </div>
                      )}
                    </td>

                    {/* 4-Digit Supervisor PIN (Always Masked / Salted Hash) */}
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2">
                        <span
                          className="font-mono text-sm tracking-widest font-bold bg-slate-100 px-2.5 py-1 rounded border border-slate-200 text-slate-800"
                          title="Salted SHA-256 hash stored"
                        >
                          ••••
                        </span>
                        <span className="text-[10px] font-mono uppercase text-[#10B981] font-semibold">
                          Hashed
                        </span>
                        <button
                          type="button"
                          disabled={isOffline}
                          title={isOffline ? 'Requires internet connection' : 'Reset 4-digit supervisor PIN'}
                          onClick={() => handleOpenPinReset(staff)}
                          className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                        >
                          Reset
                        </button>
                      </div>
                    </td>

                    {/* Actions */}
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          disabled={isOffline}
                          onClick={() => handleOpenEditModal(staff)}
                          className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg transition cursor-pointer"
                          title={isOffline ? 'Requires internet connection' : 'Edit Staff Member & Role'}
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        {staff.role !== 'owner' &&
                          (isOwner || currentUser?.role === 'manager' || currentUser?.role === 'supervisor') &&
                          staff.email?.toLowerCase() !== currentUser?.email?.toLowerCase() && (
                            <button
                              type="button"
                              disabled={isOffline}
                              data-testid={`delete-staff-btn-${staff.id}`}
                              aria-label={`Remove ${staff.name}`}
                              onClick={() => setStaffToDelete(staff)}
                              className="p-1.5 text-[#E11D48] hover:text-rose-700 hover:bg-rose-50 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg transition cursor-pointer"
                              title={isOffline ? 'Requires internet connection' : 'Remove Staff'}
                            >
                              <XCircle className="w-4 h-4" />
                            </button>
                          )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        )}
      </div>

      {/* 6. Enroll / Edit Staff Right-Hand Slide-Over Drawer */}
      {isStaffModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editingStaff ? 'Edit Staff Role and Privileges' : 'Enroll New Staff Member'}
          data-testid="team-staff-drawer"
          className="fixed inset-0 z-50 bg-[#09090B]/45 backdrop-blur-[2px] flex justify-end"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsStaffModalOpen(false);
          }}
        >
          <aside className="bg-white w-full max-w-md h-full border-l border-[#E4E4E7] shadow-2xl flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E4E4E7] flex items-center justify-between shrink-0">
              <div>
                <span className="font-mono text-[10px] font-bold uppercase text-zinc-500">
                  STAFF &amp; RBAC PERMISSIONS
                </span>
                <h3 className="text-base font-bold text-[#09090B] tracking-tight">
                  {editingStaff ? 'Edit Staff Role & Privileges' : 'Enroll New Staff Member'}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close staff drawer"
                onClick={() => setIsStaffModalOpen(false)}
                className="text-zinc-500 hover:text-[#09090B] p-1.5 rounded-lg border border-[#E4E4E7] cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveStaff} className="p-6 flex-1 overflow-y-auto space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Full Legal Name *
                </label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="e.g. Adebayo Ogunlesi"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Phone Number
                  </label>
                  <input
                    type="text"
                    value={formPhone}
                    onChange={(e) => setFormPhone(e.target.value)}
                    placeholder="0803-000-0000"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    value={formEmail}
                    onChange={(e) => setFormEmail(e.target.value)}
                    placeholder="staff@mbiteos.com"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Branch Assignment *
                  </label>
                  <select
                    value={formBranchId}
                    onChange={(e) => setFormBranchId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-hidden bg-white"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Shift Schedule
                  </label>
                  <input
                    type="text"
                    value={formShiftSchedule}
                    onChange={(e) => setFormShiftSchedule(e.target.value)}
                    placeholder="Morning (07:30 - 15:30)"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                  />
                </div>
              </div>

              {/* Role Selection Cards */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Assigned RBAC Security Role *
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <button
                    type="button"
                    onClick={() => setFormRole('cashier')}
                    className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                      formRole === 'cashier'
                        ? 'border-[#10B981] bg-[#10B981]/10 ring-2 ring-[#10B981]/20'
                        : 'border-[#E4E4E7] hover:border-zinc-300'
                    }`}
                  >
                    <div className="font-bold text-xs text-[#09090B]">Cashier</div>
                    <div className="text-[10px] text-zinc-500 mt-0.5">Floor till checkout</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setFormRole('supervisor')}
                    className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                      formRole === 'supervisor'
                        ? 'border-[#2563EB] bg-[#2563EB]/10 ring-2 ring-[#2563EB]/20'
                        : 'border-[#E4E4E7] hover:border-zinc-300'
                    }`}
                  >
                    <div className="font-bold text-xs text-[#09090B]">Supervisor</div>
                    <div className="text-[10px] text-zinc-500 mt-0.5">PIN overrides &amp; audits</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setFormRole('manager')}
                    className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                      formRole === 'manager'
                        ? 'border-[#2563EB] bg-[#2563EB]/10 ring-2 ring-[#2563EB]/20'
                        : 'border-[#E4E4E7] hover:border-zinc-300'
                    }`}
                  >
                    <div className="font-bold text-xs text-[#09090B]">Branch Manager</div>
                    <div className="text-[10px] text-zinc-500 mt-0.5">Inventory &amp; shifts</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setFormRole('hr_payroll')}
                    className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                      formRole === 'hr_payroll'
                        ? 'border-[#2563EB] bg-[#2563EB]/10 ring-2 ring-[#2563EB]/20'
                        : 'border-[#E4E4E7] hover:border-zinc-300'
                    }`}
                  >
                    <div className="font-bold text-xs text-[#09090B]">HR &amp; Payroll</div>
                    <div className="text-[10px] text-zinc-500 mt-0.5">Salaries, leave &amp; pay</div>
                  </button>
                </div>
              </div>

              {/* 4-Digit Supervisor PIN Input */}
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-indigo-600" />
                    <span>4-Digit Authorization / Override PIN</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setFormPin(generateSupervisorPin())}
                    className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Generate Random PIN</span>
                  </button>
                </div>
                <input
                  type="text"
                  maxLength={4}
                  value={formPin}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, '').slice(0, 4);
                    setFormPin(digits);
                  }}
                  placeholder={editingStaff ? '•••• (leave masked to keep)' : 'e.g. 4829'}
                  className="w-full font-mono text-center text-lg font-bold tracking-widest px-3 py-2 border border-slate-300 rounded-xl bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                />
                <p className="text-[11px] text-slate-500">
                  {editingStaff && formPin === '••••'
                    ? 'Stored as a salted SHA-256 hash. Type 4 digits or click Generate to rotate this PIN.'
                    : 'Used for Cashier PIN counter sign-in and Supervisor/Manager overrides on POS tills.'}
                </p>
              </div>

              {/* Assigned Login Password & Staff Login Invite */}
              <div className="bg-[#F7F7F5] p-3.5 rounded-xl border border-[#E4E4E7] space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="staff-assigned-password-input"
                    className="text-xs font-semibold text-[#09090B] flex items-center gap-1.5"
                  >
                    <Lock className="w-3.5 h-3.5 text-[#2563EB]" />
                    <span>Assigned Login Password</span>
                  </label>
                  <button
                    type="button"
                    data-testid="generate-staff-password-btn"
                    onClick={() => {
                      setFormAssignedPassword(generateStaffPassword());
                      setShowAssignedPassword(true);
                    }}
                    className="text-[11px] font-semibold text-[#2563EB] hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Generate Password</span>
                  </button>
                </div>

                <div className="relative">
                  <input
                    id="staff-assigned-password-input"
                    data-testid="staff-assigned-password-input"
                    type={showAssignedPassword ? 'text' : 'password'}
                    value={formAssignedPassword}
                    onChange={(e) => setFormAssignedPassword(e.target.value)}
                    placeholder={
                      editingStaff
                        ? 'Leave blank to keep existing password'
                        : 'Set login password or click Generate'
                    }
                    className="w-full pr-10 pl-3 py-2 text-xs font-mono border border-[#E4E4E7] rounded-xl bg-white text-[#09090B] focus:ring-2 focus:ring-[#2563EB] focus:outline-none"
                  />
                  <button
                    type="button"
                    aria-label={showAssignedPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowAssignedPassword((v) => !v)}
                    className="absolute inset-y-0 right-0 pr-3 flex items-center text-zinc-400 hover:text-zinc-600 cursor-pointer"
                  >
                    {showAssignedPassword ? (
                      <EyeOff className="w-3.5 h-3.5" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <span className="text-[11px] text-zinc-500">
                    {editingStaff
                      ? 'Leave blank to preserve current login password.'
                      : 'Allows email + password login on Cashier / Staff portal.'}
                  </span>
                  <button
                    type="button"
                    data-testid="copy-staff-invite-btn"
                    onClick={handleCopyStaffInvite}
                    className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E4E4E7] bg-white hover:bg-zinc-50 text-[11px] font-semibold text-[#09090B] cursor-pointer"
                  >
                    {inviteCopied ? (
                      <>
                        <Check className="w-3 h-3 text-[#10B981]" />
                        <span className="text-[#10B981]">Copied Invite</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3 text-[#2563EB]" />
                        <span>Copy Staff Login Invite</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Default Transfer Bank Account & Physical POS Machine Assignment */}
              {(formRole === 'cashier' || formRole === 'supervisor' || formRole === 'manager') && (
                <div className="bg-[#F7F7F5] p-3.5 rounded-xl border border-[#E4E4E7] space-y-3">
                  <div>
                    <div className="text-xs font-semibold text-[#09090B]">
                      POS Settlement Defaults (Optional)
                    </div>
                    <p className="text-[11px] text-zinc-500">
                      Pre-fills this staff member&apos;s bank account and card machine whenever they start a shift.
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="staff-default-bank-select"
                      className="block text-[11px] font-semibold text-zinc-700 mb-1"
                    >
                      Default Transfer Bank Account
                    </label>
                    <select
                      id="staff-default-bank-select"
                      value={formDefaultBankAccountId}
                      onChange={(e) => setFormDefaultBankAccountId(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-[#E4E4E7] rounded-xl bg-white text-[#09090B] focus:outline-none focus:border-[#2563EB]"
                    >
                      <option value="">Use Branch Default Bank Account</option>
                      {bankAccounts
                        .filter((b) => b.active && (b.branchId === formBranchId || branches.length <= 1))
                        .map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.label} — {b.bankName} ({b.accountNumber})
                          </option>
                        ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="staff-default-pos-select"
                      className="block text-[11px] font-semibold text-zinc-700 mb-1"
                    >
                      Default Physical POS Machine
                    </label>
                    <select
                      id="staff-default-pos-select"
                      value={formDefaultPosTerminalId}
                      onChange={(e) => setFormDefaultPosTerminalId(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-[#E4E4E7] rounded-xl bg-white text-[#09090B] focus:outline-none focus:border-[#2563EB]"
                    >
                      <option value="">None / Cash &amp; Transfer Only</option>
                      {posTerminals
                        .filter((t) => t.active && (t.branchId === formBranchId || branches.length <= 1))
                        .map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.label} ({t.provider} · ID: {t.terminalId})
                          </option>
                        ))}
                    </select>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#E4E4E7]">
                <button
                  type="button"
                  onClick={() => setIsStaffModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-zinc-600 hover:bg-[#F7F7F5] rounded-xl border border-[#E4E4E7] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingStaff}
                  className="px-5 py-2 text-xs font-bold bg-[#09090B] hover:bg-zinc-800 disabled:opacity-60 text-white rounded-xl transition cursor-pointer tactile-btn-shadow"
                >
                  {isSavingStaff
                    ? 'Saving...'
                    : editingStaff
                    ? 'Save Changes'
                    : 'Enroll Staff Member'}
                </button>
              </div>
            </form>
          </aside>
        </div>
      )}

      {/* 7. Quick Reset PIN Modal */}
      {pinResetStaff && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-200">
            <div className="text-center space-y-3">
              <div className="w-12 h-12 bg-indigo-50 text-indigo-600 rounded-full flex items-center justify-center mx-auto">
                <KeyRound className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-slate-900">
                Reset Override PIN
              </h3>
              <p className="text-xs text-slate-500">
                Generate a new 4-digit supervisor authorization PIN for{' '}
                <strong className="text-slate-900">{pinResetStaff.name}</strong>.
              </p>

              <div className="py-2">
                <div className="text-xs text-zinc-500 uppercase font-semibold mb-1.5">
                  Edit 4-Digit Manager Override PIN
                </div>
                <input
                  type="text"
                  maxLength={4}
                  data-testid="edit-override-pin-input"
                  value={newGeneratedPin}
                  disabled={!isOwner}
                  onChange={(e) =>
                    setNewGeneratedPin(e.target.value.replace(/\D/g, '').slice(0, 4))
                  }
                  className="w-full font-mono text-center text-3xl font-black tracking-widest text-[#2563EB] bg-[#F7F7F5] py-3 rounded-xl border border-[#E4E4E7] focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div className="flex justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setNewGeneratedPin(generateSupervisorPin())}
                  className="px-3 py-1.5 text-xs text-[#2563EB] bg-[#2563EB]/10 hover:bg-[#2563EB]/15 rounded-lg font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Generate Random PIN</span>
                </button>
              </div>

              <div className="flex items-center justify-between gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setPinResetStaff(null)}
                  className="w-1/2 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmPinReset}
                  className="w-1/2 py-2 text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white rounded-xl shadow-sm cursor-pointer"
                >
                  Apply PIN
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 8. Manager Shift Reconciliation & Force Close Modal */}
      {reconciliationModalSessionId && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Coins className="w-5 h-5 text-emerald-600" />
                <span>Physical Till Cash Count & Close</span>
              </h3>
              <button
                type="button"
                onClick={() => setReconciliationModalSessionId(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                ✕
              </button>
            </div>

            {(() => {
              const session =
                activeShiftsList.find((s) => s.id === reconciliationModalSessionId) || activeShiftSession;
              if (!session) return null;

              const expectedCash = session.startingFloat + session.totalCashSales;
              const countedNum = Number(countedCashInput) || 0;
              const { discrepancy, discrepancyType, formattedVariance } = calculateShiftDiscrepancy(
                expectedCash,
                countedNum
              );

              return (
                <div className="space-y-4">
                  <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-2 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Cashier:</span>
                      <strong className="text-slate-900">{session.cashierName}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Starting Drawer Float:</span>
                      <strong className="text-slate-900">{formatAmount(session.startingFloat)}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Total Shift Cash Sales:</span>
                      <strong className="text-emerald-600">+{formatAmount(session.totalCashSales)}</strong>
                    </div>
                    <div className="flex justify-between border-t border-slate-200 pt-1.5 text-sm font-bold">
                      <span className="text-slate-800">Expected Physical Cash:</span>
                      <span className="text-slate-900">{formatAmount(expectedCash)}</span>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Counted Physical Cash in Drawer ({currencySymbol}) *
                    </label>
                    <input
                      type="number"
                      value={countedCashInput}
                      onChange={(e) => setCountedCashInput(e.target.value)}
                      placeholder="0"
                      className="w-full text-lg font-bold px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                    />
                  </div>

                  {/* Discrepancy Indicator */}
                  <div
                    className={`p-3 rounded-xl border flex items-center justify-between text-xs font-semibold ${
                      discrepancyType === 'balanced'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : discrepancyType === 'shortage'
                        ? 'bg-rose-50 border-rose-200 text-rose-800'
                        : 'bg-[#2563EB]/[0.08] border-[#2563EB]/25 text-[#2563EB]'
                    }`}
                  >
                    <span>Variance:</span>
                    <span className="font-bold">{formattedVariance}</span>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Closing Audit Notes
                    </label>
                    <input
                      type="text"
                      value={reconciliationNotes}
                      onChange={(e) => setReconciliationNotes(e.target.value)}
                      placeholder="e.g. Drawer balanced against batch slips."
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setReconciliationModalSessionId(null)}
                      className="px-4 py-2 text-xs font-semibold text-slate-600"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        endCashierShift(countedNum, reconciliationNotes);
                        setReconciliationModalSessionId(null);
                      }}
                      className="px-5 py-2 text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white rounded-xl shadow-sm cursor-pointer"
                    >
                      Finalize & Close Shift
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}
      {/* 9. Delete Staff Confirmation Modal */}
      {staffToDelete && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Remove Staff Member"
          data-testid="delete-staff-confirm-modal"
          className="fixed inset-0 z-50 bg-[#09090B]/50 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setStaffToDelete(null);
          }}
        >
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-[#E4E4E7] space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#E11D48]/10 text-[#E11D48] flex items-center justify-center shrink-0">
                  <XCircle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#09090B] tracking-tight">
                    Remove Staff Member?
                  </h3>
                  <p className="text-xs text-zinc-500 mt-1 leading-relaxed">
                    This revokes POS register access and disables their 4-digit override PIN immediately. Past shift records and sales history remain intact.
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Cancel removal"
                onClick={() => setStaffToDelete(null)}
                className="text-zinc-400 hover:text-[#09090B] p-1 rounded-lg transition cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="bg-[#F7F7F5] border border-[#E4E4E7] rounded-xl p-3.5 space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-zinc-500">Staff Member</span>
                <span className="font-bold text-[#09090B]">{staffToDelete.name}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-500">Role</span>
                <span className="font-semibold text-[#09090B] capitalize">{staffToDelete.role}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-500">Branch</span>
                <span className="font-medium text-zinc-700">
                  {branches.find((b) => b.id === staffToDelete.branchId)?.name || staffToDelete.branchId}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setStaffToDelete(null)}
                className="px-4 py-2 text-xs font-semibold text-zinc-700 bg-white hover:bg-[#F7F7F5] border border-[#E4E4E7] rounded-xl transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="confirm-delete-staff-btn"
                onClick={() => {
                  const target = staffToDelete;
                  deleteStaffMember(target.id);
                  logSecurityAction({
                    actionType: 'pin_reset',
                    authorizedBy: currentUser?.name || 'Owner',
                    cashierName: target.name,
                    branchName: branches.find((b) => b.id === target.branchId)?.name || target.branchId,
                    details: `Removed staff profile for ${target.name} (${target.role}) and revoked POS PIN access.`,
                  });
                  setStaffToDelete(null);
                }}
                className="px-4 py-2 text-xs font-bold text-white bg-[#E11D48] hover:bg-rose-700 rounded-xl transition cursor-pointer"
              >
                Delete Staff Member
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
