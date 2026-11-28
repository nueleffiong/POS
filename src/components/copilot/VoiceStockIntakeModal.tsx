import React, { useState } from 'react';
import { usePaySync } from '../../context/PaySyncContext';
import { parseVoiceStockIntake, ParsedVoiceIntake } from '../../utils/aiCopilotLogic';
import {
  Mic,
  MicOff,
  Sparkles,
  CheckCircle,
  X,
  Plus,
  TrendingUp,
  Package,
  Layers,
  ArrowRight,
} from 'lucide-react';
import { getCurrencySymbol } from '../../utils/formatMoney';
import { speakAlert } from '../../utils/speech';

export const VoiceStockIntakeModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
}> = ({ isOpen, onClose }) => {
  const { addProduct, formatAmount, activeCurrencyCode } = usePaySync();
  const currencySymbol = getCurrencySymbol(activeCurrencyCode);
  const defaultPrompt = `We just bought 2 cartons of Coca-Cola for ${currencySymbol}18,000 total, selling price is ${currencySymbol}1,000 per bottle.`;

  const [isListening, setIsListening] = useState(false);
  const [speechText, setSpeechText] = useState(defaultPrompt);
  const [parsedData, setParsedData] = useState<ParsedVoiceIntake>(() =>
    parseVoiceStockIntake(defaultPrompt)
  );
  const [isSuccess, setIsSuccess] = useState(false);

  if (!isOpen) return null;

  const samplePresets = [
    {
      title: 'Coca-Cola (2 Cartons)',
      text: `We just bought 2 cartons of Coca-Cola for ${currencySymbol}18,000 total, selling price is ${currencySymbol}1,000 per bottle.`,
    },
    {
      title: 'Indomie Super Pack (5 Cartons)',
      text: `Received 5 cartons of Indomie Super Pack for ${currencySymbol}61,000 total, selling price is ${currencySymbol}14,500 per carton.`,
    },
    {
      title: 'Peak Milk Refill (10 Pouches)',
      text: `Restocked 10 pouches of Peak Milk Refill 400g at ${currencySymbol}34,000, selling price is ${currencySymbol}4,200 each.`,
    },
    {
      title: 'Power Oil 3L (4 Jugs)',
      text: `Supplied 4 jugs of Power Oil Pure Veg Oil 3L for ${currencySymbol}37,600 total, selling price is ${currencySymbol}11,200 per jug.`,
    },
  ];

  const handleSelectPreset = (text: string) => {
    setSpeechText(text);
    const parsed = parseVoiceStockIntake(text);
    setParsedData(parsed);
  };

  const handleToggleMic = () => {
    if (!isListening) {
      setIsListening(true);
      speakAlert('Listening to voice note for stock intake...');
      setTimeout(() => {
        setIsListening(false);
        const parsed = parseVoiceStockIntake(speechText);
        setParsedData(parsed);
        speakAlert(`Extracted ${parsed.productName}, ${parsed.quantity} ${parsed.unit}. Margin is ${parsed.marginPercent}%.`);
      }, 2000);
    } else {
      setIsListening(false);
    }
  };

  const handleConfirmAndAdd = () => {
    const skuCode = `${parsedData.productName.substring(0, 3).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`;

    addProduct({
      name: parsedData.productName,
      sku: skuCode,
      barcode: `61511000${Math.floor(1000 + Math.random() * 9000)}`,
      category: parsedData.category as any,
      costPrice: parsedData.costPerUnit,
      sellingPrice: parsedData.sellingPrice,
      price: parsedData.sellingPrice,
      stock: parsedData.quantity * 12,
      reorderLevel: 8,
      unit: parsedData.unit,
      expiryDate: '2027-12-31',
      supplierName: 'Direct Cash Wholesale Purchase',
      branchStock: {
        ikeja: parsedData.quantity * 6,
        alaba: parsedData.quantity * 4,
        uyo: parsedData.quantity * 2,
      },
    });

    setIsSuccess(true);
    speakAlert(`Successfully added ${parsedData.productName} into active store inventory.`);
    setTimeout(() => {
      setIsSuccess(false);
      onClose();
    }, 1500);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl overflow-hidden max-h-[92vh] flex flex-col animate-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="p-4 sm:p-5 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-xs">
              <Mic className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-sm tracking-tight">
                AGENT 4: Voice-Powered Stock Intake & Pricing Assistant
              </h3>
              <p className="text-xs text-slate-400">
                Natural speech parser for instant inventory restocking & margin calculation
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5 flex-1 text-xs">
          {/* Animated Microphone Simulation Hero */}
          <div className="bg-gradient-to-b from-blue-50 to-indigo-50/50 rounded-2xl p-5 border border-blue-200 text-center space-y-3">
            <div className="relative inline-block">
              <button
                type="button"
                onClick={handleToggleMic}
                className={`w-16 h-16 rounded-full flex items-center justify-center text-white transition-all shadow-lg cursor-pointer ${
                  isListening
                    ? 'bg-rose-600 shadow-rose-500/50 scale-110 animate-pulse'
                    : 'bg-blue-600 hover:bg-blue-700 shadow-blue-500/30'
                }`}
              >
                {isListening ? <Mic className="w-8 h-8 animate-bounce" /> : <Mic className="w-8 h-8" />}
              </button>
              {isListening && (
                <span className="absolute -bottom-1 -right-1 w-4 h-4 bg-emerald-500 border-2 border-white rounded-full animate-ping" />
              )}
            </div>

            <div>
              <div className="font-bold text-slate-900 text-sm">
                {isListening ? '🎙️ Listening to Voice Note...' : 'Click Mic to Speak or Select Sample Preset'}
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Speak naturally about delivery items, carton costs, and your target selling price.
              </p>
            </div>

            {/* Quick Sample Voice Presets */}
            <div className="flex flex-wrap justify-center gap-1.5 pt-1">
              {samplePresets.map((preset, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleSelectPreset(preset.text)}
                  className="px-2.5 py-1 bg-white hover:bg-blue-100 hover:text-blue-900 text-slate-700 text-[10px] font-bold rounded-lg border border-slate-200 transition cursor-pointer"
                >
                  ⚡ {preset.title}
                </button>
              ))}
            </div>
          </div>

          {/* Voice Note Text Input Area */}
          <div>
            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
              Transcribed Voice Note Input
            </label>
            <textarea
              rows={2}
              value={speechText}
              onChange={(e) => {
                setSpeechText(e.target.value);
                setParsedData(parseVoiceStockIntake(e.target.value));
              }}
              className="w-full p-3 text-xs rounded-xl border border-slate-300 bg-slate-50 font-mono focus:ring-2 focus:ring-blue-500 focus:bg-white transition"
              placeholder={`e.g. We just bought 2 cartons of Coca-Cola for ${currencySymbol}18,000 total, selling price is ${currencySymbol}1,000 per bottle.`}
            />
          </div>

          {/* AI Extracted Structured Data Card */}
          <div className="bg-white rounded-xl border-2 border-blue-500/40 p-4 shadow-xs space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <span className="font-bold text-slate-900 flex items-center gap-1.5 text-xs">
                <Sparkles className="w-4 h-4 text-blue-600" />
                <span>AI Extracted Product & Pricing Matrix</span>
              </span>
              <span className="text-[10px] font-bold bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-full border border-emerald-200">
                Confidence: 94%
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <span className="text-[10px] text-slate-400 block">Product Name:</span>
                <span className="font-bold text-slate-900 truncate block">
                  {parsedData.productName}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 block">Quantity Received:</span>
                <span className="font-bold text-slate-900 font-mono">
                  {parsedData.quantity} {parsedData.unit}(s)
                </span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 block">Category:</span>
                <span className="font-bold text-blue-600">{parsedData.category}</span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 block">Total Invoice Cost:</span>
                <span className="font-mono font-bold text-slate-900 tabular-nums">
                  {formatAmount(parsedData.totalCost)}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 block">Cost Per Unit:</span>
                <span className="font-mono font-bold text-slate-900 tabular-nums">
                  {formatAmount(parsedData.costPerUnit)}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 block">Target Selling Price:</span>
                <span className="font-mono font-bold text-emerald-600 tabular-nums">
                  {formatAmount(parsedData.sellingPrice)}
                </span>
              </div>
            </div>

            {/* Profit Margin Gauge */}
            <div className="pt-2 border-t border-slate-100 flex items-center justify-between bg-emerald-50/70 p-2.5 rounded-lg border border-emerald-200">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-emerald-600" />
                <span className="text-emerald-950 font-semibold">
                  Unit Profit: <strong>{formatAmount(parsedData.profitPerUnit)}</strong>
                </span>
              </div>
              <div className="text-right">
                <span className="font-mono font-black text-emerald-700 text-sm">
                  {parsedData.marginPercent}% Margin
                </span>
              </div>
            </div>
          </div>

          {/* Submit Action */}
          <div className="pt-1">
            <button
              type="button"
              disabled={isListening}
              onClick={handleConfirmAndAdd}
              className="w-full py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-md transition flex items-center justify-center gap-2 cursor-pointer"
            >
              <CheckCircle className="w-4 h-4" />
              <span>
                {isSuccess
                  ? 'Product Saved & Inventory Restocked!'
                  : `Confirm & Populate Inventory Table (${parsedData.productName})`}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
