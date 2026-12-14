import React, { useEffect, useMemo, useState } from 'react';
import { usePaySync } from '../context/PaySyncContext';
import { BusinessRulesConfig, DiscountStackingPolicy } from '../types/paysync';
import { buildGiftCardPreviewCode } from '../utils/businessRulesLogic';
import { IDLE_LOCK_OPTIONS, IdleLockTimeoutSetting } from '../utils/securityHardeningLogic';
import {
  Check,
  ChevronDown,
  ChevronUp,
  FileText,
  Gift,
  Lock,
  Percent,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';

type RuleCardId = 'discounts' | 'loyalty' | 'giftCards' | 'guardrails' | 'invoicing';

const STACKING_OPTIONS: {
  id: DiscountStackingPolicy;
  title: string;
  description: string;
}[] = [
  {
    id: 'best_single_only',
    title: 'Best Single Discount Wins',
    description: 'Automatically applies whichever saves the customer more between campaign or manual discount.',
  },
  {
    id: 'campaign_blocks_manual',
    title: 'Campaign Blocks Manual Discount',
    description: 'When an active campaign or promo code is applied, cashiers cannot add a manual discount.',
  },
  {
    id: 'allow_stacking',
    title: 'Allow Stacking Up to Cap',
    description: 'Allows manual discounts and campaigns to combine up to the Hard Max Cart Discount Cap.',
  },
];

const PIN_ACTIONS: {
  key: keyof BusinessRulesConfig['posGuardrails']['pinRequiredFor'];
  label: string;
  description: string;
}[] = [
  {
    key: 'discountOverCap',
    label: 'Manual Discount Over Cap',
    description: 'Triggered whenever a cashier enters a discount above their PIN-free threshold.',
  },
  {
    key: 'returnsAndRefunds',
    label: 'Returns & Refunds',
    description: 'Requires Manager PIN to issue item returns, store credit, or cash refunds.',
  },
  {
    key: 'voidSale',
    label: 'Void Completed Sale',
    description: 'Requires Manager PIN to void or cancel a receipt or clear a live cart.',
  },
  {
    key: 'creditLimitOverride',
    label: 'Exceeding Customer Credit Limit',
    description: 'Requires Manager PIN to sell on credit beyond a customer account limit.',
  },
  {
    key: 'manualPriceEdit',
    label: 'Manual Price Edit',
    description: 'Requires Manager PIN before overriding unit selling prices on the POS register.',
  },
];

const ToggleSwitch: React.FC<{
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  testId?: string;
  label: string;
  description?: string;
}> = ({ checked, onChange, disabled, testId, label, description }) => (
  <div className="flex items-start justify-between gap-4 py-2.5">
    <div className="min-w-0">
      <div className="text-sm font-semibold text-[#09090B] dark:text-zinc-100">{label}</div>
      {description && (
        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 leading-relaxed">
          {description}
        </p>
      )}
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      data-testid={testId}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
        checked
          ? 'bg-[#10B981] border-[#10B981]'
          : 'bg-zinc-200 dark:bg-zinc-700 border-zinc-300 dark:border-zinc-600'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
          checked ? 'translate-x-5' : 'translate-x-1'
        }`}
      />
    </button>
  </div>
);

export const BusinessRulesPoliciesPanel: React.FC = () => {
  const {
    activeBusiness,
    activeBusinessId,
    activeBusinessRules,
    activeCurrencyMeta,
    currentUser,
    updateBusinessRules,
    resetBusinessRulesToDefaults,
    formatAmount,
  } = usePaySync();

  const canEdit = useMemo(() => {
    const role = currentUser?.role;
    return (
      role === 'owner' ||
      role === 'manager' ||
      role === 'paysyncos_internal_admin'
    );
  }, [currentUser?.role]);

  const [draft, setDraft] = useState<BusinessRulesConfig>(activeBusinessRules);
  const [expandedCards, setExpandedCards] = useState<Record<RuleCardId, boolean>>({
    discounts: true,
    loyalty: true,
    giftCards: true,
    guardrails: true,
    invoicing: true,
  });
  const [newPresetInput, setNewPresetInput] = useState('');
  const [presetError, setPresetError] = useState<string | null>(null);
  const [savedFeedback, setSavedFeedback] = useState(false);

  // Sync draft when switching active business or resetting/saving externally
  useEffect(() => {
    setDraft(activeBusinessRules);
    setPresetError(null);
  }, [activeBusinessId, activeBusinessRules]);

  const isDirty = useMemo(
    () => JSON.stringify(draft) !== JSON.stringify(activeBusinessRules),
    [draft, activeBusinessRules]
  );

  const toggleCard = (card: RuleCardId) => {
    setExpandedCards((prev) => ({ ...prev, [card]: !prev[card] }));
  };

  const handleSave = () => {
    if (!canEdit) return;
    updateBusinessRules(draft);
    setSavedFeedback(true);
    setTimeout(() => setSavedFeedback(false), 2400);
  };

  const handleResetDefaults = () => {
    if (!canEdit) return;
    resetBusinessRulesToDefaults();
  };

  const handleAddPreset = () => {
    if (!canEdit) return;
    const pct = Math.round(Number(newPresetInput));
    if (!Number.isFinite(pct) || pct <= 0 || pct > 100) {
      setPresetError('Enter a whole number between 1 and 100.');
      return;
    }
    if (draft.discountsAndCampaigns.quickDiscountPresets.includes(pct)) {
      setPresetError(`${pct}% is already in your quick presets.`);
      return;
    }
    if (draft.discountsAndCampaigns.quickDiscountPresets.length >= 4) {
      setPresetError('Remove a preset first — maximum 4 quick presets allowed.');
      return;
    }
    const nextPresets = [...draft.discountsAndCampaigns.quickDiscountPresets, pct].sort(
      (a, b) => a - b
    );
    setDraft((prev) => ({
      ...prev,
      discountsAndCampaigns: {
        ...prev.discountsAndCampaigns,
        quickDiscountPresets: nextPresets,
      },
    }));
    setNewPresetInput('');
    setPresetError(null);
  };

  const handleRemovePreset = (pct: number) => {
    if (!canEdit) return;
    const nextPresets = draft.discountsAndCampaigns.quickDiscountPresets.filter(
      (p) => p !== pct
    );
    if (nextPresets.length === 0) {
      setPresetError('Keep at least one quick preset, or turn off Manual POS Discounts above.');
      return;
    }
    setDraft((prev) => ({
      ...prev,
      discountsAndCampaigns: {
        ...prev.discountsAndCampaigns,
        quickDiscountPresets: nextPresets,
      },
    }));
    setPresetError(null);
  };

  const currencySymbol = activeCurrencyMeta?.symbol || activeBusiness.currencyCode;
  const giftCardPreview = useMemo(
    () => buildGiftCardPreviewCode(draft.giftCards.codePrefix, '8492-X7'),
    [draft.giftCards.codePrefix]
  );

  const highTicketEnabled =
    draft.posGuardrails.requireCustomerAboveAmount !== null &&
    draft.posGuardrails.requireCustomerAboveAmount > 0;

  return (
    <div className="space-y-5 pb-20" data-testid="business-rules-policies-panel">
      {/* Header & Action Bar */}
      <div className="bg-white dark:bg-[#111114] rounded-xl border border-[#E4E4E7] dark:border-zinc-800 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center flex-wrap gap-2">
            <h2 className="text-base font-bold text-[#09090B] dark:text-zinc-50">
              Rules &amp; Policies — {activeBusiness.name}
            </h2>
            <span className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded-md bg-[#F7F7F5] dark:bg-zinc-900 border border-[#E4E4E7] dark:border-zinc-700 text-zinc-600 dark:text-zinc-300">
              {activeBusiness.currencyCode} · Live POS Sync
            </span>
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            Configure discount caps, loyalty earn rates, gift card prefixes, and POS security guardrails scoped strictly to this business.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {canEdit && (
            <>
              <button
                type="button"
                data-testid="rules-reset-defaults-btn"
                onClick={handleResetDefaults}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E4E4E7] dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-[#F7F7F5] dark:hover:bg-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-200 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset to Defaults</span>
              </button>
              <button
                type="button"
                data-testid="rules-save-btn"
                onClick={handleSave}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  savedFeedback
                    ? 'bg-[#10B981] text-white'
                    : isDirty
                    ? 'bg-[#2563EB] hover:bg-blue-700 text-white'
                    : 'bg-[#09090B] hover:bg-zinc-800 dark:bg-zinc-100 dark:text-[#09090B] text-white'
                }`}
              >
                {savedFeedback ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
                <span>{savedFeedback ? 'Rules Saved' : 'Save Rules'}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* RBAC Read-Only Banner for Cashiers */}
      {!canEdit && (
        <div
          data-testid="rules-readonly-banner"
          className="rounded-xl border border-[#2563EB]/30 bg-[#2563EB]/5 dark:bg-[#2563EB]/10 px-4 py-3 flex items-center gap-3"
        >
          <div className="w-8 h-8 rounded-lg bg-[#2563EB]/10 text-[#2563EB] flex items-center justify-center shrink-0">
            <Lock className="w-4 h-4" />
          </div>
          <div className="text-xs text-[#09090B] dark:text-zinc-100">
            <span className="font-bold">Read-Only View:</span> Only a Store Owner or Admin / Manager can edit business rules and POS policies. Contact your manager to request changes.
          </div>
        </div>
      )}

      {/* CARD 1: DISCOUNTS & CAMPAIGNS */}
      <section
        data-testid="rules-card-discounts"
        className="bg-white dark:bg-[#111114] rounded-xl border border-[#E4E4E7] dark:border-zinc-800 overflow-hidden"
      >
        <button
          type="button"
          onClick={() => toggleCard('discounts')}
          className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-[#F7F7F5]/60 dark:hover:bg-zinc-900/60 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#2563EB]/10 text-[#2563EB] flex items-center justify-center shrink-0">
              <Percent className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-[#09090B] dark:text-zinc-50">
                1. Discounts &amp; Campaigns
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                Quick POS presets ({draft.discountsAndCampaigns.quickDiscountPresets.map((p) => `${p}%`).join(', ')}) · Cashier PIN cap {draft.discountsAndCampaigns.cashierMaxDiscountPercent}% · Hard max {draft.discountsAndCampaigns.maxTotalCartDiscountPercent}%
              </p>
            </div>
          </div>
          {expandedCards.discounts ? (
            <ChevronUp className="w-4 h-4 text-zinc-400 shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-zinc-400 shrink-0" />
          )}
        </button>

        {expandedCards.discounts && (
          <div className="px-5 pb-5 pt-2 border-t border-[#E4E4E7] dark:border-zinc-800 space-y-5">
            {/* Toggles */}
            <div className="divide-y divide-[#E4E4E7] dark:divide-zinc-800">
              <ToggleSwitch
                checked={draft.discountsAndCampaigns.allowManualDiscounts}
                onChange={(val) =>
                  setDraft((prev) => ({
                    ...prev,
                    discountsAndCampaigns: {
                      ...prev.discountsAndCampaigns,
                      allowManualDiscounts: val,
                    },
                  }))
                }
                disabled={!canEdit}
                testId="toggle-allow-manual-discounts"
                label="Allow Manual POS Discounts"
                description="Turn off to hide manual discount buttons on the POS register completely."
              />
              <ToggleSwitch
                checked={draft.discountsAndCampaigns.autoApplyBestCampaign}
                onChange={(val) =>
                  setDraft((prev) => ({
                    ...prev,
                    discountsAndCampaigns: {
                      ...prev.discountsAndCampaigns,
                      autoApplyBestCampaign: val,
                    },
                  }))
                }
                disabled={!canEdit}
                testId="toggle-auto-apply-campaign"
                label="Auto-Apply Best Campaign"
                description="Automatically apply the highest-value active campaign to eligible carts at checkout."
              />
              <ToggleSwitch
                checked={draft.discountsAndCampaigns.allowDiscountsOnWholesale}
                onChange={(val) =>
                  setDraft((prev) => ({
                    ...prev,
                    discountsAndCampaigns: {
                      ...prev.discountsAndCampaigns,
                      allowDiscountsOnWholesale: val,
                    },
                  }))
                }
                disabled={!canEdit}
                testId="toggle-allow-wholesale-discounts"
                label="Allow Discounts on Wholesale Prices"
                description="When off, wholesale carts disable manual discounts and retail-only campaigns."
              />
            </div>

            {/* Quick Discount Preset Chips */}
            <div className="rounded-xl border border-[#E4E4E7] dark:border-zinc-800 bg-[#F7F7F5]/70 dark:bg-zinc-900/50 p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Quick Discount Preset Buttons (Max 4)
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Presets above <span className="font-mono font-semibold text-[#09090B] dark:text-zinc-200">{draft.discountsAndCampaigns.cashierMaxDiscountPercent}%</span> automatically show a PIN badge on POS.
                  </p>
                </div>
                {canEdit && (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={1}
                      max={100}
                      placeholder="e.g. 2"
                      value={newPresetInput}
                      onChange={(e) => {
                        setNewPresetInput(e.target.value);
                        setPresetError(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddPreset();
                        }
                      }}
                      data-testid="quick-preset-input"
                      className="w-20 px-2.5 py-1.5 rounded-lg border border-[#E4E4E7] dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs font-mono text-[#09090B] dark:text-zinc-100 focus:outline-none focus:border-[#2563EB]"
                    />
                    <button
                      type="button"
                      data-testid="quick-preset-add-btn"
                      onClick={handleAddPreset}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#09090B] hover:bg-zinc-800 dark:bg-zinc-100 dark:text-[#09090B] text-white text-xs font-semibold cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add %</span>
                    </button>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2" data-testid="quick-preset-chips">
                {draft.discountsAndCampaigns.quickDiscountPresets.map((pct) => {
                  const needsPin =
                    pct > draft.discountsAndCampaigns.cashierMaxDiscountPercent &&
                    draft.posGuardrails.pinRequiredFor.discountOverCap;
                  return (
                    <div
                      key={pct}
                      data-testid={`preset-chip-${pct}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-zinc-950 border border-[#E4E4E7] dark:border-zinc-700 text-xs font-mono font-bold text-[#09090B] dark:text-zinc-100"
                    >
                      <span>{pct}%</span>
                      {needsPin && (
                        <span className="px-1.5 py-0.5 rounded bg-[#E11D48]/10 text-[#E11D48] text-[10px] font-sans font-bold uppercase tracking-wide">
                          PIN
                        </span>
                      )}
                      {canEdit && (
                        <button
                          type="button"
                          aria-label={`Remove ${pct}% preset`}
                          data-testid={`remove-preset-${pct}`}
                          onClick={() => handleRemovePreset(pct)}
                          className="ml-0.5 text-zinc-400 hover:text-[#E11D48] cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
              {presetError && (
                <p className="text-xs font-medium text-[#E11D48]">{presetError}</p>
              )}
            </div>

            {/* Numeric Caps */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#09090B] dark:text-zinc-100 mb-1">
                  Cashier Max Discount Without PIN (%)
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    disabled={!canEdit}
                    data-testid="input-cashier-max-discount"
                    value={draft.discountsAndCampaigns.cashierMaxDiscountPercent}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        discountsAndCampaigns: {
                          ...prev.discountsAndCampaigns,
                          cashierMaxDiscountPercent: Math.max(
                            0,
                            Math.min(100, Number(e.target.value) || 0)
                          ),
                        },
                      }))
                    }
                    className="w-full px-3 py-2 pr-8 rounded-lg border border-[#E4E4E7] dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm font-mono text-[#09090B] dark:text-zinc-100 disabled:opacity-60 focus:outline-none focus:border-[#2563EB]"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-mono text-zinc-400">
                    %
                  </span>
                </div>
                <p className="text-[11px] text-zinc-500 mt-1">
                  Set to <span className="font-mono font-semibold">0</span> to require Manager PIN for every manual discount.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#09090B] dark:text-zinc-100 mb-1">
                  Hard Max Cart Discount Cap (%)
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min={1}
                    max={100}
                    disabled={!canEdit}
                    data-testid="input-max-cart-discount-cap"
                    value={draft.discountsAndCampaigns.maxTotalCartDiscountPercent}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        discountsAndCampaigns: {
                          ...prev.discountsAndCampaigns,
                          maxTotalCartDiscountPercent: Math.max(
                            1,
                            Math.min(100, Number(e.target.value) || 1)
                          ),
                        },
                      }))
                    }
                    className="w-full px-3 py-2 pr-8 rounded-lg border border-[#E4E4E7] dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm font-mono text-[#09090B] dark:text-zinc-100 disabled:opacity-60 focus:outline-none focus:border-[#2563EB]"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-mono text-zinc-400">
                    %
                  </span>
                </div>
                <p className="text-[11px] text-zinc-500 mt-1">
                  Combined manual + campaign discounts will never exceed this ceiling.
                </p>
              </div>
            </div>

            {/* 3-Way Stacking Policy */}
            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Discount Stacking Policy
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {STACKING_OPTIONS.map((opt) => {
                  const selected = draft.discountsAndCampaigns.stackingPolicy === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={!canEdit}
                      data-testid={`stacking-policy-${opt.id}`}
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          discountsAndCampaigns: {
                            ...prev.discountsAndCampaigns,
                            stackingPolicy: opt.id,
                          },
                        }))
                      }
                      className={`text-left p-3.5 rounded-xl border transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                        selected
                          ? 'border-[#2563EB] bg-[#2563EB]/5 dark:bg-[#2563EB]/15'
                          : 'border-[#E4E4E7] dark:border-zinc-800 bg-white dark:bg-zinc-950 hover:border-zinc-300 dark:hover:border-zinc-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#09090B] dark:text-zinc-100">
                          {opt.title}
                        </span>
                        <span
                          className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                            selected
                              ? 'border-[#2563EB] bg-[#2563EB]'
                              : 'border-zinc-300 dark:border-zinc-600'
                          }`}
                        >
                          {selected && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                        </span>
                      </div>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1.5 leading-relaxed">
                        {opt.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* CARD 2: LOYALTY & CUSTOMER TIERS */}
      <section
        data-testid="rules-card-loyalty"
        className="bg-white dark:bg-[#111114] rounded-xl border border-[#E4E4E7] dark:border-zinc-800 overflow-hidden"
      >
        <button
          type="button"
          onClick={() => toggleCard('loyalty')}
          className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-[#F7F7F5]/60 dark:hover:bg-zinc-900/60 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#10B981]/10 text-[#10B981] flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-[#09090B] dark:text-zinc-50">
                2. Loyalty &amp; Customer Tiers
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                {draft.loyalty.enabled
                  ? `${draft.loyalty.pointsEarnedPerUnit} pt per ${formatAmount(draft.loyalty.spendAmountPerPoint)} · 1 pt = ${formatAmount(draft.loyalty.pointRedemptionValue)} · VIP ${draft.loyalty.tiers.vipPointsMultiplier}x`
                  : 'Loyalty points program is currently disabled for this business'}
              </p>
            </div>
          </div>
          {expandedCards.loyalty ? (
            <ChevronUp className="w-4 h-4 text-zinc-400 shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-zinc-400 shrink-0" />
          )}
        </button>

        {expandedCards.loyalty && (
          <div className="px-5 pb-5 pt-2 border-t border-[#E4E4E7] dark:border-zinc-800 space-y-5">
            <ToggleSwitch
              checked={draft.loyalty.enabled}
              onChange={(val) =>
                setDraft((prev) => ({
                  ...prev,
                  loyalty: { ...prev.loyalty, enabled: val },
                }))
              }
              disabled={!canEdit}
              testId="toggle-loyalty-enabled"
              label="Enable Loyalty Points Program"
              description="When off, loyalty point redemption controls are hidden on POS and point balances stop printing on receipts."
            />

            <div className={`space-y-5 ${!draft.loyalty.enabled ? 'opacity-50 pointer-events-none' : ''}`}>
              {/* Human-Readable Formula Builder */}
              <div className="rounded-xl border border-[#E4E4E7] dark:border-zinc-800 bg-[#F7F7F5]/70 dark:bg-zinc-900/50 p-4 space-y-3">
                <div className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Earn &amp; Redeem Formula
                </div>
                <div className="flex flex-wrap items-center gap-2 text-sm text-[#09090B] dark:text-zinc-100">
                  <span>Customers earn</span>
                  <input
                    type="number"
                    min={0.5}
                    step={0.5}
                    disabled={!canEdit}
                    data-testid="input-loyalty-points-per-unit"
                    value={draft.loyalty.pointsEarnedPerUnit}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        loyalty: {
                          ...prev.loyalty,
                          pointsEarnedPerUnit: Math.max(0.1, Number(e.target.value) || 1),
                        },
                      }))
                    }
                    className="w-16 px-2.5 py-1.5 rounded-lg border border-[#E4E4E7] dark:border-zinc-700 bg-white dark:bg-zinc-950 font-mono font-bold text-center text-sm"
                  />
                  <span>point(s) for every</span>
                  <div className="inline-flex items-center rounded-lg border border-[#E4E4E7] dark:border-zinc-700 bg-white dark:bg-zinc-950 overflow-hidden">
                    <span className="px-2.5 py-1.5 text-xs font-mono font-semibold text-zinc-500 bg-[#F7F7F5] dark:bg-zinc-900 border-r border-[#E4E4E7] dark:border-zinc-700">
                      {currencySymbol}
                    </span>
                    <input
                      type="number"
                      min={1}
                      disabled={!canEdit}
                      data-testid="input-loyalty-spend-per-point"
                      value={draft.loyalty.spendAmountPerPoint}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          loyalty: {
                            ...prev.loyalty,
                            spendAmountPerPoint: Math.max(1, Number(e.target.value) || 1),
                          },
                        }))
                      }
                      className="w-24 px-2.5 py-1.5 font-mono font-bold text-sm bg-transparent focus:outline-none"
                    />
                  </div>
                  <span>spent.</span>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-sm text-[#09090B] dark:text-zinc-100">
                  <span>At checkout,</span>
                  <span className="font-mono font-bold">1 point =</span>
                  <div className="inline-flex items-center rounded-lg border border-[#E4E4E7] dark:border-zinc-700 bg-white dark:bg-zinc-950 overflow-hidden">
                    <span className="px-2.5 py-1.5 text-xs font-mono font-semibold text-zinc-500 bg-[#F7F7F5] dark:bg-zinc-900 border-r border-[#E4E4E7] dark:border-zinc-700">
                      {currencySymbol}
                    </span>
                    <input
                      type="number"
                      min={0.01}
                      step={0.05}
                      disabled={!canEdit}
                      data-testid="input-loyalty-redemption-value"
                      value={draft.loyalty.pointRedemptionValue}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          loyalty: {
                            ...prev.loyalty,
                            pointRedemptionValue: Math.max(0.01, Number(e.target.value) || 0.01),
                          },
                        }))
                      }
                      className="w-24 px-2.5 py-1.5 font-mono font-bold text-sm bg-transparent focus:outline-none"
                    />
                  </div>
                  <span>off the customer&apos;s bill.</span>
                </div>
              </div>

              {/* Redemption Limits & Expiry */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#09090B] dark:text-zinc-100 mb-1">
                    Min Points to Redeem
                  </label>
                  <input
                    type="number"
                    min={0}
                    disabled={!canEdit}
                    data-testid="input-loyalty-min-points"
                    value={draft.loyalty.minPointsToRedeem}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        loyalty: {
                          ...prev.loyalty,
                          minPointsToRedeem: Math.max(0, Math.floor(Number(e.target.value) || 0)),
                        },
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#E4E4E7] dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm font-mono text-[#09090B] dark:text-zinc-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#09090B] dark:text-zinc-100 mb-1">
                    Max % of Bill Payable with Points
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={100}
                    disabled={!canEdit}
                    data-testid="input-loyalty-max-cart-pct"
                    value={draft.loyalty.maxCartPercentPayableWithPoints}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        loyalty: {
                          ...prev.loyalty,
                          maxCartPercentPayableWithPoints: Math.max(
                            5,
                            Math.min(100, Number(e.target.value) || 50)
                          ),
                        },
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#E4E4E7] dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm font-mono text-[#09090B] dark:text-zinc-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#09090B] dark:text-zinc-100 mb-1">
                    Points Expiry
                  </label>
                  <select
                    disabled={!canEdit}
                    data-testid="select-loyalty-expiry"
                    value={draft.loyalty.pointsExpiryMonths === null ? 'never' : String(draft.loyalty.pointsExpiryMonths)}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        loyalty: {
                          ...prev.loyalty,
                          pointsExpiryMonths:
                            e.target.value === 'never' ? null : Number(e.target.value),
                        },
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#E4E4E7] dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm text-[#09090B] dark:text-zinc-100"
                  >
                    <option value="never">Never Expires</option>
                    <option value="6">6 Months</option>
                    <option value="12">12 Months</option>
                    <option value="24">24 Months</option>
                  </select>
                </div>
              </div>

              {/* Earn Eligibility Toggles */}
              <div className="divide-y divide-[#E4E4E7] dark:divide-zinc-800 border-t border-[#E4E4E7] dark:border-zinc-800 pt-2">
                <ToggleSwitch
                  checked={draft.loyalty.earnOnWholesaleOrders}
                  onChange={(val) =>
                    setDraft((prev) => ({
                      ...prev,
                      loyalty: { ...prev.loyalty, earnOnWholesaleOrders: val },
                    }))
                  }
                  disabled={!canEdit}
                  testId="toggle-loyalty-earn-wholesale"
                  label="Earn Points on Wholesale Orders"
                  description="Allow customers buying at wholesale pricing to accumulate loyalty points."
                />
                <ToggleSwitch
                  checked={draft.loyalty.earnOnDiscountedOrders}
                  onChange={(val) =>
                    setDraft((prev) => ({
                      ...prev,
                      loyalty: { ...prev.loyalty, earnOnDiscountedOrders: val },
                    }))
                  }
                  disabled={!canEdit}
                  testId="toggle-loyalty-earn-discounted"
                  label="Earn Points on Discounted Orders"
                  description="Award loyalty points on net paid amounts even when a discount or campaign was used."
                />
              </div>

              {/* Silver & VIP Tiers */}
              <div className="rounded-xl border border-[#E4E4E7] dark:border-zinc-800 p-4 space-y-3">
                <div className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Customer Loyalty Tiers
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#09090B] dark:text-zinc-100 mb-1">
                      Silver Tier Min Lifetime Spend ({currencySymbol})
                    </label>
                    <input
                      type="number"
                      min={0}
                      disabled={!canEdit}
                      data-testid="input-tier-silver-spend"
                      value={draft.loyalty.tiers.silverMinSpend}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          loyalty: {
                            ...prev.loyalty,
                            tiers: {
                              ...prev.loyalty.tiers,
                              silverMinSpend: Math.max(0, Number(e.target.value) || 0),
                            },
                          },
                        }))
                      }
                      className="w-full px-3 py-2 rounded-lg border border-[#E4E4E7] dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm font-mono text-[#09090B] dark:text-zinc-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#09090B] dark:text-zinc-100 mb-1">
                      VIP Tier Min Lifetime Spend ({currencySymbol})
                    </label>
                    <input
                      type="number"
                      min={0}
                      disabled={!canEdit}
                      data-testid="input-tier-vip-spend"
                      value={draft.loyalty.tiers.vipMinSpend}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          loyalty: {
                            ...prev.loyalty,
                            tiers: {
                              ...prev.loyalty.tiers,
                              vipMinSpend: Math.max(0, Number(e.target.value) || 0),
                            },
                          },
                        }))
                      }
                      className="w-full px-3 py-2 rounded-lg border border-[#E4E4E7] dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm font-mono text-[#09090B] dark:text-zinc-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#09090B] dark:text-zinc-100 mb-1">
                      VIP Points Multiplier (x)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      step={0.25}
                      disabled={!canEdit}
                      data-testid="input-tier-vip-multiplier"
                      value={draft.loyalty.tiers.vipPointsMultiplier}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          loyalty: {
                            ...prev.loyalty,
                            tiers: {
                              ...prev.loyalty.tiers,
                              vipPointsMultiplier: Math.max(1, Number(e.target.value) || 1),
                            },
                          },
                        }))
                      }
                      className="w-full px-3 py-2 rounded-lg border border-[#E4E4E7] dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm font-mono text-[#09090B] dark:text-zinc-100"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* CARD 3: GIFT CARDS & VOUCHERS */}
      <section
        data-testid="rules-card-gift-cards"
        className="bg-white dark:bg-[#111114] rounded-xl border border-[#E4E4E7] dark:border-zinc-800 overflow-hidden"
      >
        <button
          type="button"
          onClick={() => toggleCard('giftCards')}
          className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-[#F7F7F5]/60 dark:hover:bg-zinc-900/60 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#09090B]/10 dark:bg-zinc-800 text-[#09090B] dark:text-zinc-100 flex items-center justify-center shrink-0">
              <Gift className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-[#09090B] dark:text-zinc-50">
                3. Gift Cards &amp; Vouchers
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                {draft.giftCards.enabled
                  ? `Prefix: ${draft.giftCards.codePrefix} · Range: ${formatAmount(draft.giftCards.minIssueAmount)} – ${formatAmount(draft.giftCards.maxIssueAmount)}`
                  : 'Gift cards & vouchers are currently disabled for this business'}
              </p>
            </div>
          </div>
          {expandedCards.giftCards ? (
            <ChevronUp className="w-4 h-4 text-zinc-400 shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-zinc-400 shrink-0" />
          )}
        </button>

        {expandedCards.giftCards && (
          <div className="px-5 pb-5 pt-2 border-t border-[#E4E4E7] dark:border-zinc-800 space-y-5">
            <ToggleSwitch
              checked={draft.giftCards.enabled}
              onChange={(val) =>
                setDraft((prev) => ({
                  ...prev,
                  giftCards: { ...prev.giftCards, enabled: val },
                }))
              }
              disabled={!canEdit}
              testId="toggle-gift-cards-enabled"
              label="Enable Gift Cards & Vouchers"
              description="When off, Sell / Top-Up Gift Card and Gift Card redemption tabs are hidden across POS."
            />

            <div className={`space-y-4 ${!draft.giftCards.enabled ? 'opacity-50 pointer-events-none' : ''}`}>
              {/* Custom Code Prefix + Live Preview */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
                <div>
                  <label className="block text-xs font-semibold text-[#09090B] dark:text-zinc-100 mb-1">
                    Custom Code Prefix
                  </label>
                  <input
                    type="text"
                    maxLength={8}
                    disabled={!canEdit}
                    data-testid="input-gift-card-prefix"
                    value={draft.giftCards.codePrefix}
                    onChange={(e) => {
                      const clean = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
                      setDraft((prev) => ({
                        ...prev,
                        giftCards: { ...prev.giftCards, codePrefix: clean },
                      }));
                    }}
                    placeholder="e.g. BECO"
                    className="w-full px-3 py-2 rounded-lg border border-[#E4E4E7] dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm font-mono uppercase tracking-wider text-[#09090B] dark:text-zinc-100"
                  />
                </div>
                <div className="rounded-lg border border-[#E4E4E7] dark:border-zinc-800 bg-[#F7F7F5] dark:bg-zinc-900 px-3.5 py-2 flex items-center justify-between">
                  <span className="text-xs font-semibold text-zinc-500">Live Code Preview</span>
                  <span
                    data-testid="gift-card-prefix-preview"
                    className="font-mono text-sm font-bold text-[#09090B] dark:text-zinc-50 tracking-wider"
                  >
                    Preview: {giftCardPreview}
                  </span>
                </div>
              </div>

              {/* Min / Max / Default Expiry */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#09090B] dark:text-zinc-100 mb-1">
                    Min Card Amount ({currencySymbol})
                  </label>
                  <input
                    type="number"
                    min={1}
                    disabled={!canEdit}
                    data-testid="input-gift-min-amount"
                    value={draft.giftCards.minIssueAmount}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        giftCards: {
                          ...prev.giftCards,
                          minIssueAmount: Math.max(1, Number(e.target.value) || 1),
                        },
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#E4E4E7] dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm font-mono text-[#09090B] dark:text-zinc-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#09090B] dark:text-zinc-100 mb-1">
                    Max Card Amount ({currencySymbol})
                  </label>
                  <input
                    type="number"
                    min={1}
                    disabled={!canEdit}
                    data-testid="input-gift-max-amount"
                    value={draft.giftCards.maxIssueAmount}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        giftCards: {
                          ...prev.giftCards,
                          maxIssueAmount: Math.max(1, Number(e.target.value) || 1),
                        },
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#E4E4E7] dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm font-mono text-[#09090B] dark:text-zinc-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#09090B] dark:text-zinc-100 mb-1">
                    Default Expiry
                  </label>
                  <select
                    disabled={!canEdit}
                    data-testid="select-gift-default-expiry"
                    value={
                      draft.giftCards.defaultExpiryDays === null
                        ? 'never'
                        : String(draft.giftCards.defaultExpiryDays)
                    }
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        giftCards: {
                          ...prev.giftCards,
                          defaultExpiryDays:
                            e.target.value === 'never' ? null : Number(e.target.value),
                        },
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#E4E4E7] dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm text-[#09090B] dark:text-zinc-100"
                  >
                    <option value="never">Never Expires</option>
                    <option value="90">90 Days</option>
                    <option value="180">180 Days</option>
                    <option value="365">365 Days (1 Year)</option>
                  </select>
                </div>
              </div>

              {/* Toggles */}
              <div className="divide-y divide-[#E4E4E7] dark:divide-zinc-800 border-t border-[#E4E4E7] dark:border-zinc-800 pt-2">
                <ToggleSwitch
                  checked={draft.giftCards.allowPartialRedemption}
                  onChange={(val) =>
                    setDraft((prev) => ({
                      ...prev,
                      giftCards: { ...prev.giftCards, allowPartialRedemption: val },
                    }))
                  }
                  disabled={!canEdit}
                  testId="toggle-gift-partial-redemption"
                  label="Allow Partial Redemption"
                  description="Customers can redeem part of a gift card balance and keep the remainder for future visits."
                />
                <ToggleSwitch
                  checked={draft.giftCards.allowTopUpReload}
                  onChange={(val) =>
                    setDraft((prev) => ({
                      ...prev,
                      giftCards: { ...prev.giftCards, allowTopUpReload: val },
                    }))
                  }
                  disabled={!canEdit}
                  testId="toggle-gift-allow-reload"
                  label="Allow Card Reloads / Top-Ups"
                  description="Show Reload Card buttons in CRM and POS to add fresh funds to existing gift cards."
                />
                <ToggleSwitch
                  checked={draft.giftCards.autoRestoreBalanceOnReturn}
                  onChange={(val) =>
                    setDraft((prev) => ({
                      ...prev,
                      giftCards: { ...prev.giftCards, autoRestoreBalanceOnReturn: val },
                    }))
                  }
                  disabled={!canEdit}
                  testId="toggle-gift-auto-restore"
                  label="Auto-Restore Balance on Void / Return"
                  description="Automatically credit redeemed gift card funds back to the card when a receipt is voided or returned."
                />
              </div>
            </div>
          </div>
        )}
      </section>

      {/* CARD 4: POS SECURITY & RETURN GUARDRAILS */}
      <section
        data-testid="rules-card-guardrails"
        className="bg-white dark:bg-[#111114] rounded-xl border border-[#E4E4E7] dark:border-zinc-800 overflow-hidden"
      >
        <button
          type="button"
          onClick={() => toggleCard('guardrails')}
          className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-[#F7F7F5]/60 dark:hover:bg-zinc-900/60 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#E11D48]/10 text-[#E11D48] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-[#09090B] dark:text-zinc-50">
                4. POS Security &amp; Return Guardrails
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                Return window: {draft.posGuardrails.returnWindowDays} days ·{' '}
                {draft.posGuardrails.allowNegativeStockSales
                  ? 'Out-of-stock sales allowed'
                  : 'Out-of-stock sales blocked'}
              </p>
            </div>
          </div>
          {expandedCards.guardrails ? (
            <ChevronUp className="w-4 h-4 text-zinc-400 shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-zinc-400 shrink-0" />
          )}
        </button>

        {expandedCards.guardrails && (
          <div className="px-5 pb-5 pt-2 border-t border-[#E4E4E7] dark:border-zinc-800 space-y-5">
            {/* 4-Digit Manager PIN Checklist */}
            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Actions Requiring 4-Digit Manager PIN
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {PIN_ACTIONS.map((item) => {
                  const checked = draft.posGuardrails.pinRequiredFor[item.key];
                  return (
                    <label
                      key={item.key}
                      className={`flex items-start gap-3 p-3 rounded-xl border transition-colors ${
                        checked
                          ? 'border-[#09090B]/20 dark:border-zinc-700 bg-[#F7F7F5]/80 dark:bg-zinc-900/70'
                          : 'border-[#E4E4E7] dark:border-zinc-800 bg-white dark:bg-zinc-950'
                      } ${canEdit ? 'cursor-pointer' : 'opacity-60 cursor-not-allowed'}`}
                    >
                      <input
                        type="checkbox"
                        disabled={!canEdit}
                        data-testid={`pin-req-${item.key}`}
                        checked={checked}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            posGuardrails: {
                              ...prev.posGuardrails,
                              pinRequiredFor: {
                                ...prev.posGuardrails.pinRequiredFor,
                                [item.key]: e.target.checked,
                              },
                            },
                          }))
                        }
                        className="mt-0.5 h-4 w-4 rounded border-zinc-300 accent-[#09090B] cursor-pointer"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#09090B] dark:text-zinc-100">
                          {item.label}
                        </div>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 leading-snug">
                          {item.description}
                        </p>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Return Window & High-Ticket Customer Requirement */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
              <div>
                <label className="block text-xs font-semibold text-[#09090B] dark:text-zinc-100 mb-1">
                  Standard Return Window (Days)
                </label>
                <input
                  type="number"
                  min={0}
                  max={365}
                  disabled={!canEdit}
                  data-testid="input-return-window-days"
                  value={draft.posGuardrails.returnWindowDays}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      posGuardrails: {
                        ...prev.posGuardrails,
                        returnWindowDays: Math.max(0, Math.floor(Number(e.target.value) || 0)),
                      },
                    }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[#E4E4E7] dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm font-mono text-[#09090B] dark:text-zinc-100"
                />
                <p className="text-[11px] text-zinc-500 mt-1">
                  Returns past this window display a policy warning and require Manager PIN approval.
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-[#09090B] dark:text-zinc-100">
                    Require Customer Details Above ({currencySymbol})
                  </label>
                  <button
                    type="button"
                    disabled={!canEdit}
                    data-testid="toggle-require-customer-above"
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        posGuardrails: {
                          ...prev.posGuardrails,
                          requireCustomerAboveAmount: highTicketEnabled
                            ? null
                            : prev.loyalty.tiers.silverMinSpend > 0
                            ? prev.loyalty.tiers.silverMinSpend
                            : 50000,
                        },
                      }))
                    }
                    className={`text-[11px] font-semibold px-2 py-0.5 rounded cursor-pointer disabled:opacity-50 ${
                      highTicketEnabled
                        ? 'bg-[#10B981]/10 text-[#10B981]'
                        : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500'
                    }`}
                  >
                    {highTicketEnabled ? 'Enabled' : 'Off'}
                  </button>
                </div>
                <input
                  type="number"
                  min={0}
                  disabled={!canEdit || !highTicketEnabled}
                  data-testid="input-require-customer-above"
                  placeholder="Optional high-ticket threshold"
                  value={draft.posGuardrails.requireCustomerAboveAmount ?? ''}
                  onChange={(e) => {
                    const num = Number(e.target.value);
                    setDraft((prev) => ({
                      ...prev,
                      posGuardrails: {
                        ...prev.posGuardrails,
                        requireCustomerAboveAmount:
                          e.target.value === '' || num <= 0 ? null : num,
                      },
                    }));
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-[#E4E4E7] dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm font-mono text-[#09090B] dark:text-zinc-100 disabled:opacity-50"
                />
                <p className="text-[11px] text-zinc-500 mt-1">
                  Requires Customer Name &amp; Phone before completing high-value checkouts.
                </p>
              </div>
            </div>

            {/* Out-of-Stock Blocking Toggle */}
            <div className="border-t border-[#E4E4E7] dark:border-zinc-800 pt-2">
              <ToggleSwitch
                checked={!draft.posGuardrails.allowNegativeStockSales}
                onChange={(blockOutOfStock) =>
                  setDraft((prev) => ({
                    ...prev,
                    posGuardrails: {
                      ...prev.posGuardrails,
                      allowNegativeStockSales: !blockOutOfStock,
                    },
                  }))
                }
                disabled={!canEdit}
                testId="toggle-block-out-of-stock"
                label="Block Selling Out-of-Stock Items"
                description="Prevent cashiers from adding products with 0 available units to the POS cart."
              />
            </div>

            {/* POS Terminal Idle Auto-Lock Timeout */}
            <div className="border-t border-[#E4E4E7] dark:border-zinc-800 pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-[#09090B] dark:text-zinc-100">
                  POS Terminal Idle Auto-Lock Timeout
                </div>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Automatically locks unattended POS tills after inactivity while keeping active cart items intact.
                </p>
              </div>
              <select
                disabled={!canEdit}
                data-testid="select-pos-idle-lock"
                aria-label="POS Terminal Idle Auto-Lock Timeout"
                value={draft.posGuardrails.posIdleLockTimeout || '15m'}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    posGuardrails: {
                      ...prev.posGuardrails,
                      posIdleLockTimeout: e.target.value as IdleLockTimeoutSetting,
                    },
                  }))
                }
                className="px-3 py-2 rounded-lg border border-[#E4E4E7] dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs font-semibold text-[#09090B] dark:text-zinc-100 disabled:opacity-60"
              >
                {IDLE_LOCK_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
      </section>

      {/* CARD 5: B2B INVOICING, DUNNING & LATE FEE RULES */}
      <section
        data-testid="rules-card-invoicing"
        className="bg-white dark:bg-[#111114] rounded-xl border border-[#E4E4E7] dark:border-zinc-800 overflow-hidden"
      >
        <button
          type="button"
          onClick={() => toggleCard('invoicing')}
          aria-expanded={expandedCards.invoicing}
          className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-[#F7F7F5]/60 dark:hover:bg-zinc-900/60 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#2563EB]/10 border border-[#2563EB]/20 flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4 text-[#2563EB]" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-[#09090B] dark:text-zinc-50">
                B2B Invoicing, Dunning &amp; Late Fee Rules
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Payment terms, automated overdue reminders, WHT defaults, and e-invoicing readiness
              </p>
            </div>
          </div>
          {expandedCards.invoicing ? (
            <ChevronUp className="w-4 h-4 text-zinc-500 shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-zinc-500 shrink-0" />
          )}
        </button>

        {expandedCards.invoicing && (
          <div className="px-5 pb-5 pt-2 border-t border-[#E4E4E7] dark:border-zinc-800 space-y-4">
            {/* Payment Terms, Default WHT & Fiscal Service ID */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#09090B] dark:text-zinc-100 mb-1">
                  Default Payment Terms (Days)
                </label>
                <input
                  type="number"
                  min={0}
                  max={180}
                  disabled={!canEdit}
                  data-testid="input-invoicing-payment-terms"
                  value={draft.invoicingRules.defaultPaymentTermsDays}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      invoicingRules: {
                        ...prev.invoicingRules,
                        defaultPaymentTermsDays: Math.max(
                          0,
                          Math.min(180, Math.floor(Number(e.target.value) || 0))
                        ),
                      },
                    }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[#E4E4E7] dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm font-mono text-[#09090B] dark:text-zinc-100"
                />
                <p className="text-[11px] text-zinc-500 mt-1">
                  Auto-calculates due date on new B2B invoices (e.g. Net 14 or Net 30).
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#09090B] dark:text-zinc-100 mb-1">
                  Default Withholding Tax (WHT %)
                </label>
                <input
                  type="number"
                  min={0}
                  max={30}
                  step={0.5}
                  disabled={!canEdit}
                  data-testid="input-invoicing-default-wht"
                  value={draft.invoicingRules.defaultWhtRate}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      invoicingRules: {
                        ...prev.invoicingRules,
                        defaultWhtRate: Math.max(0, Math.min(30, Number(e.target.value) || 0)),
                      },
                    }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[#E4E4E7] dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm font-mono text-[#09090B] dark:text-zinc-100"
                />
                <p className="text-[11px] text-zinc-500 mt-1">
                  Pre-filled when enabling WHT on B2B invoices (e.g. 2%, 5%, or 10%).
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#09090B] dark:text-zinc-100 mb-1">
                  Fiscal E-Invoice Service ID
                </label>
                <input
                  type="text"
                  maxLength={16}
                  disabled={!canEdit}
                  data-testid="input-invoicing-fiscal-service-id"
                  value={draft.invoicingRules.fiscalServiceId || ''}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      invoicingRules: {
                        ...prev.invoicingRules,
                        fiscalServiceId: e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ''),
                      },
                    }))
                  }
                  placeholder="MBITE94F"
                  className="w-full px-3 py-2 rounded-lg border border-[#E4E4E7] dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm font-mono uppercase text-[#09090B] dark:text-zinc-100"
                />
                <p className="text-[11px] text-zinc-500 mt-1">
                  Used in Invoice Reference Numbers (IRN) for UBL 2.1 / Peppol &amp; NRS MBS exports.
                </p>
              </div>
            </div>

            {/* Automated Dunning Reminders */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-[#E4E4E7] dark:border-zinc-800">
              <div>
                <label className="block text-xs font-semibold text-[#09090B] dark:text-zinc-100 mb-1">
                  Friendly Reminder Before Due Date (Days)
                </label>
                <input
                  type="number"
                  min={0}
                  max={30}
                  disabled={!canEdit}
                  data-testid="input-invoicing-remind-before"
                  value={draft.invoicingRules.autoReminderDaysBeforeDue}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      invoicingRules: {
                        ...prev.invoicingRules,
                        autoReminderDaysBeforeDue: Math.max(
                          0,
                          Math.min(30, Math.floor(Number(e.target.value) || 0))
                        ),
                      },
                    }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[#E4E4E7] dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm font-mono text-[#09090B] dark:text-zinc-100"
                />
                <p className="text-[11px] text-zinc-500 mt-1">
                  Flags upcoming invoices for a polite WhatsApp / Email nudge before due date.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#09090B] dark:text-zinc-100 mb-1.5">
                  Overdue Escalation Cadence (Days Past Due)
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  {[1, 3, 7, 14, 30].map((day) => {
                    const active = draft.invoicingRules.autoReminderDaysAfterOverdue.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        disabled={!canEdit}
                        data-testid={`dunning-overdue-day-${day}`}
                        onClick={() =>
                          setDraft((prev) => {
                            const current = prev.invoicingRules.autoReminderDaysAfterOverdue;
                            const next = current.includes(day)
                              ? current.filter((d) => d !== day)
                              : [...current, day].sort((a, b) => a - b);
                            return {
                              ...prev,
                              invoicingRules: {
                                ...prev.invoicingRules,
                                autoReminderDaysAfterOverdue: next.length > 0 ? next : [1],
                              },
                            };
                          })
                        }
                        className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold border transition cursor-pointer disabled:opacity-50 ${
                          active
                            ? 'bg-[#2563EB] text-white border-[#2563EB]'
                            : 'bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 border-[#E4E4E7] dark:border-zinc-700 hover:border-[#09090B]'
                        }`}
                      >
                        +{day}d
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] text-zinc-500 mt-1.5">
                  Active follow-up schedule: {draft.invoicingRules.autoReminderDaysAfterOverdue.map((d) => `${d}d`).join(', ')} after due date.
                </p>
              </div>
            </div>

            {/* Automatic Late Fee Rule */}
            <div className="pt-2 border-t border-[#E4E4E7] dark:border-zinc-800 space-y-3">
              <ToggleSwitch
                checked={draft.invoicingRules.autoLateFeeEnabled}
                onChange={(enabled) =>
                  setDraft((prev) => ({
                    ...prev,
                    invoicingRules: {
                      ...prev.invoicingRules,
                      autoLateFeeEnabled: enabled,
                    },
                  }))
                }
                disabled={!canEdit}
                testId="toggle-invoicing-late-fee"
                label="Suggest Automatic Late Payment Fee"
                description="Calculates an optional late fee on overdue invoices once the grace period expires."
              />

              {draft.invoicingRules.autoLateFeeEnabled && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pl-0 sm:pl-1">
                  <div>
                    <label className="block text-xs font-semibold text-[#09090B] dark:text-zinc-100 mb-1">
                      Late Fee Rate (% of Balance Due)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={25}
                      step={0.5}
                      disabled={!canEdit}
                      data-testid="input-invoicing-late-fee-pct"
                      value={draft.invoicingRules.lateFeePercent}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          invoicingRules: {
                            ...prev.invoicingRules,
                            lateFeePercent: Math.max(0, Math.min(25, Number(e.target.value) || 0)),
                          },
                        }))
                      }
                      className="w-full px-3 py-2 rounded-lg border border-[#E4E4E7] dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm font-mono text-[#09090B] dark:text-zinc-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#09090B] dark:text-zinc-100 mb-1">
                      Grace Period Before Fee Applies (Days)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={60}
                      disabled={!canEdit}
                      data-testid="input-invoicing-late-fee-grace"
                      value={draft.invoicingRules.lateFeeGraceDays}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          invoicingRules: {
                            ...prev.invoicingRules,
                            lateFeeGraceDays: Math.max(
                              0,
                              Math.min(60, Math.floor(Number(e.target.value) || 0))
                            ),
                          },
                        }))
                      }
                      className="w-full px-3 py-2 rounded-lg border border-[#E4E4E7] dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm font-mono text-[#09090B] dark:text-zinc-100"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Sticky Save Bar when unsaved changes exist */}
      {canEdit && isDirty && (
        <div
          data-testid="rules-sticky-save-bar"
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-2rem)] max-w-2xl bg-[#09090B] text-white rounded-xl shadow-xl border border-zinc-800 px-4 py-3 flex items-center justify-between gap-4"
        >
          <div className="text-xs sm:text-sm font-medium">
            You have unsaved policy changes for <span className="font-bold">{activeBusiness.name}</span>.
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setDraft(activeBusinessRules)}
              className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-zinc-200 cursor-pointer"
            >
              Discard
            </button>
            <button
              type="button"
              data-testid="rules-sticky-save-btn"
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#10B981] hover:bg-emerald-600 text-xs font-bold text-white cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save Rules</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
