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
  } = usePaySync();

  const currencySymbol = getCurrencySymbol(activeCurrencyCode);

  // Branch filter state
  const [selectedBranchFilter, setSelectedBranchFilter] = useState<string>('all');

  // Staff modal state
  const [isStaffModalOpen, setIsStaffModalOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState<StaffMember | null>(null);
  const [formName, setFormName] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formBranchId, setFormBranchId] = useState('ikeja');
  const [formRole, setFormRole] = useState<StaffRole>('cashier');
  const [formPin, setFormPin] = useState('1234');
  const [formShiftSchedule, setFormShiftSchedule] = useState('Morning Shift (07:30 - 15:30)');

  // PIN reveal state
  const [revealedPins, setRevealedPins] = useState<Record<string, boolean>>({});

  // Quick PIN reset modal
  const [pinResetStaff, setPinResetStaff] = useState<StaffMember | null>(null);
  const [newGeneratedPin, setNewGeneratedPin] = useState('');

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
    setFormShiftSchedule('Morning Shift (07:30 - 15:30)');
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
    setFormPin(staff.pin);
    setFormShiftSchedule(staff.shiftSchedule || 'Morning Shift (07:30 - 15:30)');
    setIsStaffModalOpen(true);
  };

  // Save staff member
  const handleSaveStaff = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) return;

    if (editingStaff) {
      updateStaffMember(editingStaff.id, {
        name: formName.trim(),
        email: formEmail.trim(),
        phone: formPhone.trim(),
        branchId: formBranchId,
        role: formRole,
        pin: formPin,
        shiftSchedule: formShiftSchedule,
      });
      logSecurityAction({
        actionType: 'pin_reset',
        authorizedBy: currentUser?.name || 'Owner',
        cashierName: formName,
        branchName: branches.find((b) => b.id === formBranchId)?.name || formBranchId,
        details: `Updated staff profile and role for ${formName} to ${formRole}.`,
      });
    } else {
      addStaffMember({
        name: formName.trim(),
        email: formEmail.trim() || `${formName.toLowerCase().replace(/\s+/g, '.')}@mbiteos.com`,
        phone: formPhone.trim() || '0802-000-0000',
        branchId: formBranchId,
        role: formRole,
        pin: formPin,
        status: 'active',
        shiftSchedule: formShiftSchedule,
      });
      logSecurityAction({
        actionType: 'pin_reset',
        authorizedBy: currentUser?.name || 'Owner',
        cashierName: formName,
        branchName: branches.find((b) => b.id === formBranchId)?.name || formBranchId,
        details: `Enrolled new staff member ${formName} as ${formRole} with 4-digit PIN.`,
      });
    }

    setIsStaffModalOpen(false);
  };

  // Quick reset PIN handler
  const handleOpenPinReset = (staff: StaffMember) => {
    setPinResetStaff(staff);
    setNewGeneratedPin(generateSupervisorPin());
  };

  const handleConfirmPinReset = () => {
    if (!pinResetStaff) return;
    updateStaffMember(pinResetStaff.id, { pin: newGeneratedPin });
    logSecurityAction({
      actionType: 'pin_reset',
      authorizedBy: currentUser?.name || 'Owner',
      cashierName: pinResetStaff.name,
      branchName: branches.find((b) => b.id === pinResetStaff.branchId)?.name || pinResetStaff.branchId,
      details: `Generated new 4-digit PIN for ${pinResetStaff.name} (${pinResetStaff.role}).`,
    });
    setPinResetStaff(null);
  };

  const togglePinReveal = (staffId: string) => {
    setRevealedPins((prev) => ({ ...prev, [staffId]: !prev[staffId] }));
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

        <div className="flex items-center gap-3">
          <button
            type="button"
            data-testid="team-enroll-staff-btn"
            onClick={handleOpenAddModal}
            className="flex items-center gap-2 px-4 py-2.5 bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold rounded-xl transition cursor-pointer tactile-btn-shadow"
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

      {/* 5. Staff Directory Table & Branch Filter */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Users className="w-5 h-5 text-indigo-600" />
              <span>Staff Directory & Access Credentials</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Manage enrolled floor cashiers, branch supervisors, and credentials.
            </p>
          </div>

          {/* Branch Filter Tabs */}
          <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl text-xs font-semibold">
            <button
              type="button"
              onClick={() => setSelectedBranchFilter('all')}
              className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                selectedBranchFilter === 'all'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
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
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {b.name.split(' ')[0]} ({staffMembers.filter((s) => s.branchId === b.id).length})
              </button>
            ))}
          </div>
        </div>

        {/* Staff Table */}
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
                const isRevealed = revealedPins[staff.id];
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

                    {/* Branch Location */}
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-1.5 text-slate-700 font-medium text-xs">
                        <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>{branch?.name || staff.branchId}</span>
                      </div>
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

                    {/* 4-Digit Supervisor PIN */}
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm tracking-widest font-bold bg-slate-100 px-2.5 py-1 rounded border border-slate-200 text-slate-800">
                          {isRevealed ? staff.pin : '••••'}
                        </span>
                        <button
                          type="button"
                          onClick={() => togglePinReveal(staff.id)}
                          className="p-1 text-slate-400 hover:text-slate-600 transition cursor-pointer"
                          title={isRevealed ? 'Hide PIN' : 'Reveal PIN'}
                        >
                          {isRevealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenPinReset(staff)}
                          className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 transition cursor-pointer"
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
                          onClick={() => handleOpenEditModal(staff)}
                          className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition cursor-pointer"
                          title="Edit Staff Member & Role"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        {staff.role !== 'owner' && (
                          <button
                            type="button"
                            onClick={() => {
                              if (confirm(`Remove staff profile for ${staff.name}?`)) {
                                deleteStaffMember(staff.id);
                              }
                            }}
                            className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                            title="Remove Staff"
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
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setFormRole('cashier')}
                    className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                      formRole === 'cashier'
                        ? 'border-emerald-500 bg-emerald-50/50 ring-2 ring-emerald-500/20'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="font-bold text-xs text-slate-900">Cashier</div>
                    <div className="text-[10px] text-slate-500 mt-0.5">Floor till checkout only</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setFormRole('supervisor')}
                    className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                      formRole === 'supervisor'
                        ? 'border-indigo-500 bg-indigo-50/50 ring-2 ring-indigo-500/20'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="font-bold text-xs text-slate-900">Supervisor</div>
                    <div className="text-[10px] text-slate-500 mt-0.5">PIN overrides & audits</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setFormRole('manager')}
                    className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                      formRole === 'manager'
                        ? 'border-blue-500 bg-blue-50/50 ring-2 ring-blue-500/20'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="font-bold text-xs text-slate-900">Branch Manager</div>
                    <div className="text-[10px] text-slate-500 mt-0.5">Inventory & staff schedule</div>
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
                  onChange={(e) => setFormPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="e.g. 4829"
                  className="w-full font-mono text-center text-lg font-bold tracking-widest px-3 py-2 border border-slate-300 rounded-xl bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                />
                <p className="text-[11px] text-slate-500">
                  Used by Supervisors and Managers to authorize cart voids, price overrides, and cash count audits on POS tills.
                </p>
              </div>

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
                  className="px-5 py-2 text-xs font-bold bg-[#09090B] hover:bg-zinc-800 text-white rounded-xl transition cursor-pointer tactile-btn-shadow"
                >
                  {editingStaff ? 'Save Changes' : 'Enroll Staff Member'}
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
                <div className="text-xs text-slate-400 uppercase font-semibold mb-1">New 4-Digit PIN</div>
                <div className="font-mono text-3xl font-black tracking-widest text-indigo-600 bg-indigo-50 py-3 rounded-xl border border-indigo-200">
                  {newGeneratedPin}
                </div>
              </div>

              <div className="flex justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setNewGeneratedPin(generateSupervisorPin())}
                  className="px-3 py-1.5 text-xs text-indigo-700 bg-indigo-100 hover:bg-indigo-200 rounded-lg font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Regenerate</span>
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
    </div>
  );
};
