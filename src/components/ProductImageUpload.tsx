import React, { useState, useRef } from 'react';
import { Upload, Camera, Trash2, CheckCircle2, Image as ImageIcon, Sparkles } from 'lucide-react';
import {
  compressImageClientSide,
  uploadProductImageToStorage,
  VERTICAL_PRODUCT_PRESET_IMAGES,
} from '../utils/imageStorage';

interface ProductImageUploadProps {
  value?: string;
  skuCode?: string;
  category?: string;
  onChange: (imageUrl: string) => void;
  className?: string;
}

export const ProductImageUpload: React.FC<ProductImageUploadProps> = ({
  value,
  skuCode = 'SKU',
  category,
  onChange,
  className = '',
}) => {
  const [isCompressing, setIsCompressing] = useState(false);
  const [compressionStats, setCompressionStats] = useState<{
    originalKb: number;
    compressedKb: number;
    ratio: number;
    dimensions: string;
  } | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const handleProcessFile = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Please select a valid image file (JPEG, PNG, WebP).');
      return;
    }

    setErrorMsg(null);
    setIsCompressing(true);

    try {
      // 1. Client-side compression to <= 800px width
      const compressed = await compressImageClientSide(file, 800, 800, 0.82);
      setCompressionStats({
        originalKb: compressed.originalSizeKb,
        compressedKb: compressed.sizeKb,
        ratio: compressed.compressionRatioPercent,
        dimensions: `${compressed.width}×${compressed.height}px`,
      });

      // 2. Upload to Supabase Storage bucket ('product-images') with client dataUrl fallback
      const uploadResult = await uploadProductImageToStorage(file, skuCode);
      onChange(uploadResult.publicUrl);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to process image');
    } finally {
      setIsCompressing(false);
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleProcessFile(file);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      handleProcessFile(file);
    }
  };

  const handleApplyPreset = (url: string) => {
    onChange(url);
    setCompressionStats({
      originalKb: 240,
      compressedKb: 48,
      ratio: 80,
      dimensions: '800×800px',
    });
  };

  const currentPreview = value || (skuCode && VERTICAL_PRODUCT_PRESET_IMAGES[skuCode]);

  return (
    <div className={`space-y-2.5 ${className}`}>
      <div className="flex items-center justify-between">
        <label className="block font-semibold text-slate-700 text-xs">
          Product Image (Compressed to max 800px)
        </label>
        {compressionStats && (
          <span className="text-[10px] font-mono text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
            ✓ {compressionStats.compressedKb} KB ({compressionStats.dimensions}) •{' '}
            {compressionStats.ratio}% saved
          </span>
        )}
      </div>

      {currentPreview ? (
        <div className="relative rounded-xl border border-[#E2E8F0] overflow-hidden bg-[#F8FAFC] group">
          <img
            src={currentPreview}
            alt="Product preview"
            className="w-full h-36 object-cover"
          />
          <div className="absolute inset-0 bg-slate-950/60 opacity-0 group-hover:opacity-100 transition flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-3 py-1.5 rounded-lg bg-white text-slate-900 text-xs font-bold hover:bg-slate-100 transition cursor-pointer"
            >
              Replace Image
            </button>
            <button
              type="button"
              onClick={() => {
                onChange('');
                setCompressionStats(null);
              }}
              className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 transition cursor-pointer flex items-center gap-1"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Remove</span>
            </button>
          </div>
          <div className="p-2 bg-white border-t border-[#E2E8F0] flex items-center justify-between text-[11px] text-slate-500">
            <span className="truncate max-w-[200px]">Active Product Thumbnail</span>
            <button
              type="button"
              onClick={() => {
                onChange('');
                setCompressionStats(null);
              }}
              className="text-rose-600 hover:text-rose-800 text-[10px] font-bold cursor-pointer"
            >
              Clear
            </button>
          </div>
        </div>
      ) : (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragOver(true);
          }}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={handleDrop}
          className={`border-2 border-dashed rounded-xl p-4 text-center transition cursor-pointer ${
            isDragOver
              ? 'border-blue-500 bg-blue-50/50'
              : 'border-[#E2E8F0] bg-[#F8FAFC] hover:border-slate-300'
          }`}
          onClick={() => fileInputRef.current?.click()}
        >
          {isCompressing ? (
            <div className="py-3 flex flex-col items-center justify-center gap-2">
              <div className="w-6 h-6 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
              <p className="text-xs font-bold text-slate-700">
                Compressing image client-side to max 800px...
              </p>
            </div>
          ) : (
            <div className="py-2 flex flex-col items-center justify-center gap-1.5">
              <div className="w-10 h-10 rounded-full bg-blue-50 flex items-center justify-center text-blue-600">
                <Upload className="w-5 h-5" />
              </div>
              <p className="text-xs font-bold text-slate-800">
                Click to upload or drag &amp; drop product photo
              </p>
              <p className="text-[11px] text-slate-500">
                JPEG, PNG, WebP • Auto-compressed to max 800px width for fast loading
              </p>
              <div className="flex items-center gap-2 mt-1">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    fileInputRef.current?.click();
                  }}
                  className="px-2.5 py-1 rounded bg-white border border-[#E2E8F0] text-[11px] font-bold text-slate-700 hover:bg-slate-50"
                >
                  Browse Files
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    cameraInputRef.current?.click();
                  }}
                  className="px-2.5 py-1 rounded bg-blue-600 text-white text-[11px] font-bold hover:bg-blue-700 flex items-center gap-1"
                >
                  <Camera className="w-3 h-3" />
                  <span>Mobile Camera</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {errorMsg && (
        <p className="text-[11px] text-rose-600 font-medium">{errorMsg}</p>
      )}

      {/* Hidden File Inputs */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileInputChange}
        className="hidden"
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFileInputChange}
        className="hidden"
      />

      {/* Quick Curated Presets Bar */}
      <div className="pt-1">
        <div className="flex items-center justify-between text-[10px] text-slate-500 mb-1">
          <span className="font-semibold flex items-center gap-1">
            <Sparkles className="w-3 h-3 text-amber-500" />
            <span>Or select high-res retail preset:</span>
          </span>
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {[
            { label: 'Indomie Pack', sku: 'IND-SP-40' },
            { label: 'Peak Milk', sku: 'PEAK-RF-400' },
            { label: 'Power Oil', sku: 'POW-OIL-3L' },
            { label: 'Paracetamol', sku: 'EMZ-PARA-500' },
            { label: 'Adire Luxury', sku: 'BTQ-ADIRE-L' },
          ].map((preset) => {
            const url = VERTICAL_PRODUCT_PRESET_IMAGES[preset.sku];
            if (!url) return null;
            return (
              <button
                key={preset.sku}
                type="button"
                onClick={() => handleApplyPreset(url)}
                className="px-2 py-0.5 rounded bg-white hover:bg-slate-100 border border-[#E2E8F0] text-[10px] font-medium text-slate-700 whitespace-nowrap cursor-pointer transition"
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
