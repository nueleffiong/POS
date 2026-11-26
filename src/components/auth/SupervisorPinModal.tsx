import React, { useState } from 'react';
import { usePaySync } from '../../context/PaySyncContext';
import { ShieldAlert, X, KeyRound, CheckCircle, AlertTriangle } from 'lucide-react';
import { formatNaira } from '../../utils/reconciliation';
import { speakAlert } from '../../utils/speech';

export const SupervisorPinModal: React.FC = () => {
  const {
    supervisorModalState,
    closeSupervisorModal,
    verifySupervisorPin,
    logSecurityAction,
    currentUser,
    activeBranch,
  } = usePaySync();

  const [pin, setPin] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isAuthorizing, setIsAuthorizing] = useState(false);

  if (!supervisorModalState || !supervisorModalState.isOpen) {
    return null;
  }

  const handleDigitClick = (digit: string) => {
    if (pin.length < 4) {
      setPin((prev) => prev + digit);
      setErrorMsg(null);
    }
  };

  const handleBackspace = () => {
    setPin((prev) => prev.slice(0, -1));
    setErrorMsg(null);
  };

  const handleAuthorize = (pinToVerify = pin) => {
    if (pinToVerify.length !== 4) {
      setErrorMsg('Please enter a 4-digit supervisor PIN');
      return;
    }

    setIsAuthorizing(true);
    const result = verifySupervisorPin(pinToVerify);

    setTimeout(() => {
      setIsAuthorizing(false);
      if (result.isValid && result.authorizedUser) {
        // Log sensitive audit trail
        logSecurityAction({
          actionType: supervisorModalState.actionType,
          authorizedBy: `${result.authorizedUser.name} (${result.authorizedUser.role === 'owner' ? 'Owner' : 'Supervisor'})`,
          cashierName: currentUser?.name || 'Cashier Blessing',
          branchName: activeBranch.name,
          details: supervisorModalState.actionDescription,
          amount: supervisorModalState.amount,
        });

        speakAlert(`Authorization granted by ${result.authorizedUser.name}`);
        supervisorModalState.onAuthorized();
      } else {
        setErrorMsg(result.error || 'Invalid supervisor PIN. Access denied.');
        speakAlert('Invalid supervisor PIN. Action blocked.');
        setPin('');
      }
    }, 400);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="p-4 bg-[#09090B] text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#E11D48]/20 text-[#E11D48] flex items-center justify-center border border-[#E11D48]/30">
              <ShieldAlert className="w-4 h-4 text-[#E11D48]" />
            </div>
            <div>
              <h3 className="text-sm font-bold tracking-tight">Supervisor Authorization</h3>
              <p className="text-[11px] text-zinc-400">MbiteOS Dual-Control Security Guard</p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeSupervisorModal}
            className="w-7 h-7 rounded-lg hover:bg-zinc-800 text-zinc-400 hover:text-white flex items-center justify-center transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 space-y-4">
          <div className="bg-[#E11D48]/[0.06] border border-[#E11D48]/25 rounded-xl p-3 text-xs text-[#09090B] space-y-1">
            <div className="font-bold flex items-center gap-1.5 text-[#E11D48]">
              <AlertTriangle className="w-3.5 h-3.5 text-[#E11D48] shrink-0" />
              <span>{supervisorModalState.title}</span>
            </div>
            <p className="text-[11px] text-zinc-700 leading-relaxed">
              {supervisorModalState.actionDescription}
            </p>
            {supervisorModalState.amount !== undefined && (
              <div className="pt-1 text-xs font-semibold text-[#09090B]">
                Impact Value:{' '}
                <span className="font-mono tabular-nums font-bold text-[#E11D48]">
                  {formatNaira(supervisorModalState.amount)}
                </span>
              </div>
            )}
          </div>

          {/* Masked PIN Display */}
          <div className="text-center space-y-2 py-1">
            <label className="block text-xs font-semibold text-slate-600">
              Enter Supervisor or Store Owner 4-Digit PIN
            </label>
            <div className="flex justify-center items-center gap-3">
              {[0, 1, 2, 3].map((idx) => {
                const isFilled = pin.length > idx;
                return (
                  <div
                    key={idx}
                    className={`w-11 h-12 rounded-xl border-2 flex items-center justify-center text-xl font-bold transition-all ${
                      isFilled
                        ? 'border-blue-600 bg-blue-50 text-blue-900 shadow-xs'
                        : 'border-slate-200 bg-slate-50 text-slate-400'
                    }`}
                  >
                    {isFilled ? '•' : ''}
                  </div>
                );
              })}
            </div>

            {errorMsg && (
              <p className="text-xs text-rose-600 font-semibold animate-shake flex items-center justify-center gap-1 pt-1">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>{errorMsg}</span>
              </p>
            )}
          </div>

          {/* Quick Demo Assist Banner */}
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-[11px] text-slate-600 space-y-1">
            <div className="font-semibold text-slate-700 flex items-center gap-1">
              <KeyRound className="w-3 h-3 text-blue-600" />
              <span>Demo Supervisor Accounts & PINs:</span>
            </div>
            <div className="flex flex-wrap gap-2 text-[10px]">
              <button
                type="button"
                onClick={() => {
                  setPin('4829');
                  handleAuthorize('4829');
                }}
                className="px-2 py-1 rounded bg-white hover:bg-blue-50 border border-slate-200 hover:border-blue-300 font-mono text-slate-800 transition cursor-pointer"
              >
                Supervisor Babatunde: <strong>4829</strong>
              </button>
              <button
                type="button"
                onClick={() => {
                  setPin('8821');
                  handleAuthorize('8821');
                }}
                className="px-2 py-1 rounded bg-white hover:bg-blue-50 border border-slate-200 hover:border-blue-300 font-mono text-slate-800 transition cursor-pointer"
              >
                Owner Chief Emeka: <strong>8821</strong>
              </button>
            </div>
          </div>

          {/* Numeric Keypad for Touch & Quick Mouse Use */}
          <div className="grid grid-cols-3 gap-2 pt-1">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
              <button
                key={digit}
                type="button"
                onClick={() => handleDigitClick(digit)}
                className="h-10 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-sm transition cursor-pointer active:scale-95 flex items-center justify-center"
              >
                {digit}
              </button>
            ))}
            <button
              type="button"
              onClick={handleBackspace}
              className="h-10 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-semibold transition cursor-pointer active:scale-95 flex items-center justify-center"
            >
              ⌫ Clear
            </button>
            <button
              type="button"
              onClick={() => handleDigitClick('0')}
              className="h-10 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-sm transition cursor-pointer active:scale-95 flex items-center justify-center"
            >
              0
            </button>
            <button
              type="button"
              disabled={pin.length !== 4 || isAuthorizing}
              onClick={() => handleAuthorize()}
              className="h-10 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold transition cursor-pointer active:scale-95 flex items-center justify-center gap-1 shadow-sm"
            >
              <CheckCircle className="w-3.5 h-3.5" />
              <span>Verify</span>
            </button>
          </div>
        </div>

        {/* Footer */}
        <div className="p-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-500">
          <span>Action will be recorded in Security Audit Trail</span>
          <button
            type="button"
            onClick={closeSupervisorModal}
            className="text-slate-600 hover:text-slate-900 font-semibold cursor-pointer"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
};
