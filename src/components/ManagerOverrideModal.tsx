import React, { useState, useEffect } from 'react';
import { ShieldCheck, X, Delete, AlertCircle } from 'lucide-react';
import { useMbiteCore } from '../context/MbiteCoreContext';
import type { ManagerOverrideActionType, StaffMember } from '../types/paysync';
import {
  buildLockoutKey,
  clearAuthLockout,
  formatLockoutRemaining,
  getAuthLockoutStatus,
  recordFailedAuthAttempt,
} from '../utils/securityHardeningLogic';

interface ManagerOverrideModalProps {
  open: boolean;
  actionType: ManagerOverrideActionType;
  actionTitle: string;
  actionDetails: string;
  onApproved: (approver: StaffMember) => void;
  onCancel: () => void;
}

export const ManagerOverrideModal: React.FC<ManagerOverrideModalProps> = ({
  open,
  actionType,
  actionTitle,
  actionDetails,
  onApproved,
  onCancel,
}) => {
  const { verifyManagerOverridePinAsync, logManagerOverride, recordPosAuditEvent, currentUser } =
    useMbiteCore();
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [approvedBanner, setApprovedBanner] = useState<string | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  const [lockNowMs, setLockNowMs] = useState<number>(() => Date.now());

  const lockoutKey = buildLockoutKey('manager_override', currentUser?.id || 'terminal');
  const lockoutStatus = getAuthLockoutStatus(lockoutKey, lockNowMs);

  useEffect(() => {
    if (!lockoutStatus.locked) return;
    const id = window.setInterval(() => setLockNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [lockoutStatus.locked]);

  useEffect(() => {
    if (!open) {
      setPin('');
      setError(null);
      setApprovedBanner(null);
      setIsChecking(false);
    }
  }, [open]);

  const submitPin = async (candidate: string) => {
    const activeLock = getAuthLockoutStatus(lockoutKey, Date.now());
    if (activeLock.locked) {
      setLockNowMs(Date.now());
      setError(
        `Too many failed attempts. Locked for ${formatLockoutRemaining(activeLock.remainingMs)}.`
      );
      setPin('');
      return;
    }

    setIsChecking(true);
    try {
      const check = await verifyManagerOverridePinAsync(candidate);
      if (!check.isValid || !check.approver) {
        const failState = recordFailedAuthAttempt(lockoutKey, Date.now());
        setLockNowMs(Date.now());
        recordPosAuditEvent({
          category: 'failed_pin_attempt',
          actorName: currentUser?.name || 'Cashier',
          actorRole: currentUser?.role || 'cashier',
          details: `Failed Manager Override PIN entry for: ${actionTitle}`,
        });
        setError(
          failState.locked
            ? `Too many failed attempts. Locked for ${formatLockoutRemaining(
                failState.remainingMs
              )}.`
            : `${check.error || 'Invalid Manager PIN.'} (${failState.remainingAttempts} left)`
        );
        setPin('');
        return;
      }

      clearAuthLockout(lockoutKey);
      logManagerOverride({
        actionType,
        requestedBy: currentUser?.name || 'Cashier',
        approvedBy: check.approver.name,
        details: actionDetails,
      });
      recordPosAuditEvent({
        category: 'pin_override',
        actorName: currentUser?.name || 'Cashier',
        actorRole: currentUser?.role || 'cashier',
        authorizedBy: `${check.approver.name} (${check.approver.role})`,
        details: `${actionTitle}: ${actionDetails}`,
      });
      setError(null);
      setApprovedBanner(`Approved by ${check.approver.name}`);
      setTimeout(() => {
        onApproved(check.approver!);
        setPin('');
        setApprovedBanner(null);
      }, 300);
    } finally {
      setIsChecking(false);
    }
  };

  const handleDigit = (digit: string) => {
    if (pin.length >= 4 || approvedBanner || isChecking || lockoutStatus.locked) return;
    setError(null);
    const next = `${pin}${digit}`;
    setPin(next);
    if (next.length === 4) {
      void submitPin(next);
    }
  };

  const handleBackspace = () => {
    if (isChecking || lockoutStatus.locked) return;
    setError(null);
    setPin((prev) => prev.slice(0, -1));
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') {
        handleDigit(e.key);
      } else if (e.key === 'Backspace') {
        handleBackspace();
      } else if (e.key === 'Escape') {
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (!open) return null;

  return (
    <div
      data-testid="manager-override-modal"
      className="fixed inset-0 z-[80] bg-zinc-950/60 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="w-full max-w-sm bg-white border border-[#E4E4E7] rounded-2xl shadow-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E4E4E7] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#2563EB]" />
            <span className="text-sm font-bold text-[#09090B]">Manager PIN Required</span>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="p-1 rounded-lg text-zinc-500 hover:bg-[#F7F7F5] cursor-pointer"
            aria-label="Cancel manager override"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="p-3 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7]">
            <div className="text-xs font-bold text-[#09090B]">{actionTitle}</div>
            <div className="text-[11px] text-zinc-600 mt-0.5">{actionDetails}</div>
          </div>

          {/* Masked 4-Dot Indicator */}
          <div className="flex items-center justify-center gap-3 py-1" aria-label="4-digit PIN entry">
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className={`w-10 h-10 rounded-xl border flex items-center justify-center transition-all ${
                  pin.length > idx
                    ? 'border-[#09090B] bg-[#09090B]'
                    : 'border-[#E4E4E7] bg-[#F7F7F5]'
                }`}
              >
                {pin.length > idx && <span className="w-2.5 h-2.5 rounded-full bg-white" />}
              </div>
            ))}
          </div>

          {approvedBanner && (
            <div
              data-testid="manager-override-approved"
              className="px-3 py-2 rounded-xl bg-[#10B981]/10 border border-[#10B981]/30 text-xs font-bold text-[#059669] text-center"
            >
              {approvedBanner}
            </div>
          )}

          {(error || lockoutStatus.locked) && (
            <div
              data-testid="manager-override-error"
              className="px-3 py-2 rounded-xl bg-[#E11D48]/[0.06] border border-[#E11D48]/30 text-xs font-semibold text-[#E11D48] flex items-center gap-1.5"
            >
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>
                {lockoutStatus.locked
                  ? `Too many failed attempts. Try again in ${formatLockoutRemaining(
                      lockoutStatus.remainingMs
                    )}.`
                  : error}
              </span>
            </div>
          )}

          {/* Touch Keypad */}
          <div className="grid grid-cols-3 gap-2">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
              <button
                key={d}
                type="button"
                disabled={lockoutStatus.locked || isChecking}
                onClick={() => handleDigit(d)}
                data-testid={`pin-key-${d}`}
                className="h-11 rounded-xl border border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] disabled:opacity-50 active:scale-[0.98] font-mono text-base font-bold text-[#09090B] transition-all cursor-pointer"
              >
                {d}
              </button>
            ))}
            <button
              type="button"
              onClick={onCancel}
              className="h-11 rounded-xl border border-[#E4E4E7] bg-[#F7F7F5] hover:bg-zinc-200/70 text-xs font-bold text-zinc-600 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={lockoutStatus.locked || isChecking}
              onClick={() => handleDigit('0')}
              data-testid="pin-key-0"
              className="h-11 rounded-xl border border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] disabled:opacity-50 active:scale-[0.98] font-mono text-base font-bold text-[#09090B] transition-all cursor-pointer"
            >
              0
            </button>
            <button
              type="button"
              disabled={lockoutStatus.locked || isChecking}
              onClick={handleBackspace}
              aria-label="Backspace"
              className="h-11 rounded-xl border border-[#E4E4E7] bg-[#F7F7F5] hover:bg-zinc-200/70 disabled:opacity-50 flex items-center justify-center text-zinc-700 cursor-pointer"
            >
              <Delete className="w-4 h-4" />
            </button>
          </div>

          <p className="text-[11px] text-center text-zinc-400">
            Store Owner, Branch Manager, or Supervisor PIN required
          </p>
        </div>
      </div>
    </div>
  );
};
