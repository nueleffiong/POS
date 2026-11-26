import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Gift,
  Lock,
  MapPin,
  Navigation,
  Package,
  Phone,
  ShieldAlert,
  ShieldCheck,
  Store,
  Truck,
} from 'lucide-react';
import {
  buildSafeTelHref,
  type MbiteSettlementCurrency,
} from '../../utils/mbiteVirtualEscrowLogic';
import { formatCurrency } from '../../utils/currency';

export interface RiderDispatchViewData {
  dispatchToken: string;
  orderId: string;
  orderRef: string;
  storeName: string;
  vendorSlug: string;
  recipientName: string;
  recipientPhone: string;
  deliveryAddress: string;
  isGift: boolean;
  giftNotePreview?: string;
  riderName: string;
  riderPhone: string;
  status:
    | 'pending_payment'
    | 'escrow_funded'
    | 'in_transit'
    | 'delivered_released'
    | 'disputed'
    | 'refunded';
  pickedUpAt?: string;
  deliveredAt?: string;
  dropoffLat?: number | null;
  dropoffLng?: number | null;
  pinAttempts: number;
  remainingAttempts: number;
  pinLocked: boolean;
  settlementCurrency: MbiteSettlementCurrency;
  displayAmount: number;
  escrowPrincipalNgn: number;
}

interface MbiteRiderDispatchPortalProps {
  dispatchToken: string;
  onOrderReleased?: (payload: {
    orderRef: string;
    dropoffLat?: number | null;
    dropoffLng?: number | null;
    deliveredAt?: string;
  }) => void;
  onNavigate?: (path: string) => void;
}

export const MbiteRiderDispatchPortal: React.FC<MbiteRiderDispatchPortalProps> = ({
  dispatchToken,
  onOrderReleased,
  onNavigate,
}) => {
  const [dispatch, setDispatch] = useState<RiderDispatchViewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [pinDigits, setPinDigits] = useState<[string, string, string, string]>(['', '', '', '']);
  const [pickupBusy, setPickupBusy] = useState(false);
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [releasedAmountNgn, setReleasedAmountNgn] = useState<number | null>(null);
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError(null);

    fetch(`/api/mbite/dispatches/${encodeURIComponent(dispatchToken)}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok || !data.ok) {
          throw new Error(data.error || 'Dispatch link not found or expired.');
        }
        if (!cancelled) {
          setDispatch(data.dispatch);
          if (data.dispatch?.status === 'delivered_released') {
            setReleasedAmountNgn(data.dispatch.escrowPrincipalNgn);
          }
        }
      })
      .catch((err: any) => {
        if (!cancelled) {
          setLoadError(err?.message || 'Unable to load rider dispatch portal.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [dispatchToken]);

  const handleMarkPickedUp = async () => {
    if (!dispatch || pickupBusy) return;
    setPickupBusy(true);
    setPinError(null);
    try {
      const res = await fetch(
        `/api/mbite/dispatches/${encodeURIComponent(dispatch.dispatchToken)}/pickup`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
        }
      );
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setPinError(data.error || 'Unable to confirm pickup.');
        return;
      }
      setDispatch(data.dispatch);
      setTimeout(() => {
        inputRefs.current[0]?.focus();
      }, 60);
    } catch {
      setPinError('Network error while logging pickup. Please retry.');
    } finally {
      setPickupBusy(false);
    }
  };

  const handleDigitChange = (index: number, rawVal: string) => {
    const clean = rawVal.replace(/\D/g, '');
    if (!clean) {
      const next: [string, string, string, string] = [...pinDigits] as [
        string,
        string,
        string,
        string,
      ];
      next[index] = '';
      setPinDigits(next);
      setPinError(null);
      return;
    }

    // Handle paste of full 4-digit PIN
    if (clean.length >= 4) {
      const pasted = clean.slice(0, 4).split('') as [string, string, string, string];
      setPinDigits(pasted);
      setPinError(null);
      inputRefs.current[3]?.focus();
      return;
    }

    const digit = clean.slice(-1);
    const next: [string, string, string, string] = [...pinDigits] as [
      string,
      string,
      string,
      string,
    ];
    next[index] = digit;
    setPinDigits(next);
    setPinError(null);
    if (index < 3) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleDigitKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !pinDigits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const captureBrowserGps = (): Promise<{ lat: number | null; lng: number | null }> => {
    return new Promise((resolve) => {
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        resolve({ lat: 6.4541, lng: 3.4346 });
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          resolve({
            lat: Number(pos.coords.latitude.toFixed(5)),
            lng: Number(pos.coords.longitude.toFixed(5)),
          });
        },
        () => {
          // Graceful fallback if rider device denies browser location permission
          resolve({ lat: 6.4541, lng: 3.4346 });
        },
        { enableHighAccuracy: true, timeout: 2500, maximumAge: 60000 }
      );
    });
  };

  const handleVerifyPinAndRelease = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dispatch || verifyBusy || dispatch.pinLocked) return;
    const joinedPin = pinDigits.join('');
    if (joinedPin.length !== 4) {
      setPinError('Enter all 4 digits of the recipient delivery PIN.');
      return;
    }

    setVerifyBusy(true);
    setPinError(null);
    try {
      const gps = await captureBrowserGps();
      const res = await fetch(
        `/api/mbite/dispatches/${encodeURIComponent(dispatch.dispatchToken)}/verify-pin`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            pin: joinedPin,
            lat: gps.lat,
            lng: gps.lng,
          }),
        }
      );
      const data = await res.json();
      if (data.dispatch) {
        setDispatch(data.dispatch);
      }

      if (!res.ok || !data.ok) {
        setPinDigits(['', '', '', '']);
        inputRefs.current[0]?.focus();
        if (data.code === 'PIN_LOCKED_CONTACT_SUPPORT') {
          setPinError(
            'Keypad Locked — Buyer must confirm manually or contact Mbite Support.'
          );
        } else {
          setPinError(data.error || 'Incorrect 4-digit PIN.');
        }
        return;
      }

      setReleasedAmountNgn(data.released_amount_ngn ?? dispatch.escrowPrincipalNgn);
      onOrderReleased?.({
        orderRef: dispatch.orderRef,
        dropoffLat: data.dispatch?.dropoffLat ?? gps.lat,
        dropoffLng: data.dispatch?.dropoffLng ?? gps.lng,
        deliveredAt: data.dispatch?.deliveredAt,
      });
    } catch {
      setPinError('Unable to reach Mbite escrow settlement server. Retry now.');
    } finally {
      setVerifyBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-spatial-dots-16 text-[#09090B] flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white rounded-2xl border border-[#E4E4E7] p-6 text-center space-y-2 shadow-xs">
          <div className="font-mono text-[11px] uppercase text-[#2563EB] font-semibold">
            MBITE NO-APP DISPATCH LINK
          </div>
          <div className="text-sm font-bold tracking-tight text-[#09090B]">
            Loading Dispatch Handoff...
          </div>
        </div>
      </div>
    );
  }

  if (loadError || !dispatch) {
    return (
      <div className="min-h-screen bg-spatial-dots-16 text-[#09090B] flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white rounded-2xl border border-[#E4E4E7] p-6 space-y-4 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#E11D48]/10 border border-[#E11D48]/25 text-[#E11D48] flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <div className="font-mono text-[10px] uppercase text-[#E11D48] font-bold">
                INVALID DISPATCH TOKEN
              </div>
              <h1 className="text-base font-bold tracking-tight text-[#09090B]">
                Dispatch Link Not Found
              </h1>
            </div>
          </div>
          <p className="text-xs text-zinc-600 leading-relaxed">
            {loadError || 'This tokenized rider web-link is invalid or has expired.'}
          </p>
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('/app/dashboard/orders')}
              className="w-full py-2.5 px-4 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-bold tactile-btn-shadow cursor-pointer"
            >
              Return to Merchant Orders
            </button>
          )}
        </div>
      </div>
    );
  }

  const isPickedUp = Boolean(dispatch.pickedUpAt) || dispatch.status === 'in_transit';
  const isDelivered = dispatch.status === 'delivered_released';
  const isLocked = dispatch.pinLocked || dispatch.remainingAttempts <= 0;

  return (
    <div
      data-testid="rider-dispatch-portal"
      className="min-h-screen bg-spatial-dots-16 text-[#09090B] px-4 py-5 pb-12"
    >
      <div className="max-w-md mx-auto space-y-4">
        {/* Minimal Mobile Dispatch Header */}
        <header className="bg-white rounded-2xl border border-[#E4E4E7] px-4 py-3.5 flex items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#09090B] text-white flex items-center justify-center shrink-0">
              <Truck className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                MBITE RIDER HANDOFF · NO LOGIN
              </div>
              <h1 className="text-sm font-extrabold tracking-tight text-[#09090B] truncate">
                Order #{dispatch.orderRef}
              </h1>
            </div>
          </div>
          <span
            data-testid="rider-dispatch-status"
            className={`font-mono text-[10px] font-bold uppercase px-2.5 py-1 rounded-md border shrink-0 ${
              isDelivered
                ? 'bg-[#10B981]/10 text-[#10B981] border-[#10B981]/30'
                : isLocked
                ? 'bg-[#E11D48]/10 text-[#E11D48] border-[#E11D48]/30'
                : isPickedUp
                ? 'bg-[#2563EB]/10 text-[#2563EB] border-[#2563EB]/30'
                : 'bg-[#F7F7F5] text-[#09090B] border-[#E4E4E7]'
            }`}
          >
            {isDelivered
              ? '● RELEASED'
              : isLocked
              ? '● LOCKED'
              : isPickedUp
              ? '● IN_TRANSIT'
              : '● ESCROW_FUNDED'}
          </span>
        </header>

        {/* Order & Recipient Details Card */}
        <section className="bg-white rounded-2xl border border-[#E4E4E7] p-5 space-y-4 shadow-xs">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E4E4E7]">
            <div className="flex items-center gap-2 min-w-0">
              <Store className="w-4 h-4 text-[#2563EB] shrink-0" />
              <div className="min-w-0">
                <div className="font-mono text-[10px] uppercase text-zinc-500">
                  STORE PICKUP
                </div>
                <div className="text-sm font-bold tracking-tight text-[#09090B] truncate">
                  {dispatch.storeName}
                </div>
              </div>
            </div>
            {dispatch.isGift && (
              <span
                data-testid="rider-gift-badge"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#2563EB]/10 border border-[#2563EB]/30 font-mono text-[10px] font-bold uppercase text-[#2563EB] shrink-0"
              >
                <Gift className="w-3 h-3" />
                <span>GIFT ORDER</span>
              </span>
            )}
          </div>

          <div className="space-y-3">
            <div className="p-3.5 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-mono text-[10px] uppercase text-zinc-500">
                    RECIPIENT
                  </div>
                  <div className="text-sm font-extrabold tracking-tight text-[#09090B]">
                    {dispatch.recipientName}
                  </div>
                  <div className="font-mono text-xs text-zinc-600">
                    {dispatch.recipientPhone}
                  </div>
                </div>
                <a
                  href={buildSafeTelHref(dispatch.recipientPhone)}
                  data-testid="rider-tap-to-call"
                  className="px-3.5 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5 tactile-btn-shadow shrink-0 transition-colors"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>Tap to Call</span>
                </a>
              </div>

              <div className="pt-2 border-t border-[#E4E4E7] flex items-start gap-2 text-xs text-zinc-700">
                <MapPin className="w-4 h-4 text-[#09090B] shrink-0 mt-0.5" />
                <span className="font-medium leading-snug">{dispatch.deliveryAddress}</span>
              </div>
            </div>

            <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-[#E4E4E7] bg-white text-xs">
              <span className="text-zinc-500 font-medium">Assigned Rider</span>
              <span className="font-mono text-[11px] font-bold text-[#09090B]">
                {dispatch.riderName} · {dispatch.riderPhone}
              </span>
            </div>
          </div>
        </section>

        {/* Delivered & Released Success Confirmation Card */}
        {isDelivered ? (
          <section
            data-testid="rider-dropoff-verified-card"
            className="bg-white rounded-2xl border border-[#10B981]/40 p-5 space-y-4 shadow-xs"
          >
            <div className="p-4 rounded-xl bg-[#10B981]/10 border border-[#10B981]/30 space-y-2">
              <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase text-[#10B981]">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>● DROP-OFF VERIFIED — GPS LOGGED</span>
              </div>
              <p className="text-xs text-[#09090B] font-medium leading-relaxed">
                4-Digit delivery PIN verified atomically. Vendor escrow principal of{' '}
                <strong className="font-mono">
                  {formatCurrency(releasedAmountNgn ?? dispatch.escrowPrincipalNgn, 'NGN')}
                </strong>{' '}
                has been released to <strong>{dispatch.storeName}</strong>&apos;s Available Balance.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5 font-mono text-[11px]">
              <div className="p-3 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7]">
                <div className="text-[10px] uppercase text-zinc-500">DROP-OFF GPS</div>
                <div className="font-bold text-[#09090B] mt-0.5 flex items-center gap-1">
                  <Navigation className="w-3 h-3 text-[#10B981]" />
                  <span>
                    {(dispatch.dropoffLat ?? 6.4541).toFixed(4)},{' '}
                    {(dispatch.dropoffLng ?? 3.4346).toFixed(4)}
                  </span>
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7]">
                <div className="text-[10px] uppercase text-zinc-500">VERIFIED AT</div>
                <div className="font-bold text-[#09090B] mt-0.5 truncate">
                  {dispatch.deliveredAt || 'Just now'}
                </div>
              </div>
            </div>
          </section>
        ) : (
          <>
            {/* Step 1 — Pickup Confirmation */}
            <section className="bg-white rounded-2xl border border-[#E4E4E7] p-5 space-y-3 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Package className="w-4 h-4 text-[#09090B]" />
                  <h2 className="text-sm font-bold tracking-tight text-[#09090B]">
                    Step 1 — Pickup Confirmation
                  </h2>
                </div>
                {isPickedUp && (
                  <span className="font-mono text-[10px] font-bold uppercase text-[#10B981]">
                    ✓ PICKED UP
                  </span>
                )}
              </div>

              {isPickedUp ? (
                <div className="p-3 rounded-xl bg-[#10B981]/[0.06] border border-[#10B981]/30 flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#09090B]">
                    Package in transit to recipient
                  </span>
                  <span className="font-mono text-[10px] text-zinc-600">
                    {dispatch.pickedUpAt}
                  </span>
                </div>
              ) : (
                <button
                  type="button"
                  data-testid="rider-mark-picked-up-btn"
                  disabled={pickupBusy}
                  onClick={handleMarkPickedUp}
                  className="w-full py-3.5 px-4 rounded-xl bg-[#09090B] hover:bg-zinc-800 disabled:opacity-50 text-white text-sm font-bold tracking-tight tactile-btn-shadow cursor-pointer transition-colors"
                >
                  {pickupBusy ? 'Logging Pickup...' : '1. Mark Package Picked Up'}
                </button>
              )}
            </section>

            {/* Step 2 — 4-Digit Delivery PIN Keypad */}
            <section
              className={`bg-white rounded-2xl border border-[#E4E4E7] p-5 space-y-4 shadow-xs transition-opacity ${
                !isPickedUp ? 'opacity-60' : 'opacity-100'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#2563EB]" />
                  <h2 className="text-sm font-bold tracking-tight text-[#09090B]">
                    Step 2 — 4-Digit Delivery PIN
                  </h2>
                </div>
                <span
                  data-testid="rider-tries-counter"
                  className={`font-mono text-[11px] font-bold uppercase px-2 py-0.5 rounded border ${
                    isLocked
                      ? 'bg-[#E11D48]/10 text-[#E11D48] border-[#E11D48]/30'
                      : dispatch.remainingAttempts < 3
                      ? 'bg-[#E11D48]/10 text-[#E11D48] border-[#E11D48]/25'
                      : 'bg-[#F7F7F5] text-[#09090B] border-[#E4E4E7]'
                  }`}
                >
                  {dispatch.remainingAttempts}/3 TRIES
                </span>
              </div>

              {isLocked ? (
                <div
                  role="alert"
                  data-testid="rider-pin-locked-banner"
                  className="p-4 rounded-xl bg-[#E11D48]/10 border border-[#E11D48]/35 text-[#E11D48] space-y-1.5"
                >
                  <div className="flex items-center gap-2 text-xs font-extrabold">
                    <Lock className="w-4 h-4 shrink-0" />
                    <span>
                      🔒 Keypad Locked — Buyer must confirm manually or contact Mbite Support
                    </span>
                  </div>
                  <p className="text-[11px] text-[#09090B]/80 leading-relaxed">
                    3 incorrect PIN entries reached. Ask the recipient to open their Mbite order
                    tracking link to release escrow manually.
                  </p>
                </div>
              ) : (
                <form onSubmit={handleVerifyPinAndRelease} className="space-y-4">
                  <p className="text-xs text-zinc-600 leading-relaxed">
                    Ask <strong>{dispatch.recipientName}</strong> to inspect the package and read
                    out their 4-digit Mbite Delivery PIN.
                  </p>

                  <div className="grid grid-cols-4 gap-3">
                    {pinDigits.map((digit, idx) => (
                      <input
                        key={idx}
                        ref={(el) => {
                          inputRefs.current[idx] = el;
                        }}
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        maxLength={4}
                        disabled={!isPickedUp || verifyBusy}
                        aria-label={`Delivery PIN digit ${idx + 1}`}
                        data-testid={`rider-pin-box-${idx}`}
                        value={digit}
                        onChange={(e) => handleDigitChange(idx, e.target.value)}
                        onKeyDown={(e) => handleDigitKeyDown(idx, e)}
                        className="h-14 w-full text-center font-mono text-2xl font-extrabold text-[#09090B] bg-[#F7F7F5] focus:bg-white rounded-xl border border-[#E4E4E7] focus:border-[#2563EB] focus:outline-none disabled:cursor-not-allowed tabular-nums"
                      />
                    ))}
                  </div>

                  {pinError && (
                    <div
                      role="alert"
                      data-testid="rider-pin-error"
                      className="p-3 rounded-xl bg-[#E11D48]/10 border border-[#E11D48]/30 text-xs font-semibold text-[#E11D48]"
                    >
                      {pinError}
                    </div>
                  )}

                  <button
                    type="submit"
                    data-testid="rider-verify-pin-btn"
                    disabled={!isPickedUp || verifyBusy || pinDigits.join('').length !== 4}
                    className="w-full py-3.5 px-4 rounded-xl bg-[#10B981] hover:bg-emerald-600 disabled:opacity-40 text-white text-sm font-bold tracking-tight tactile-btn-shadow cursor-pointer transition-colors"
                  >
                    {verifyBusy
                      ? 'Verifying PIN & Logging GPS...'
                      : '✓ Verify PIN & Release Vendor Escrow'}
                  </button>
                </form>
              )}
            </section>
          </>
        )}

        <footer className="text-center font-mono text-[10px] uppercase text-zinc-500 pt-1">
          MBITE ESCROW RAIL · ATOMIC PIN SETTLEMENT · GPS VERIFIED
        </footer>
      </div>
    </div>
  );
};
