import React, { useState, useRef, useEffect, useMemo } from 'react';
import { ChevronDown, Search, Check, RotateCcw, X } from 'lucide-react';
import {
  FONT_OPTIONS,
  FONT_CATEGORIES,
  FontCategory,
  getFontCss,
  loadGoogleFonts,
} from '../lib/fonts';

type FontSelectProps = {
  label: string;
  description?: string;
  value?: string;
  defaultValue: string;
  sample?: string;
  onChange: (fontName: string) => void;
};

const normalize = (str: string) =>
  str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

export default function FontSelect({
  label,
  description,
  value,
  defaultValue,
  sample,
  onChange,
}: FontSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'Todas' | FontCategory>('Todas');
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const selectedName = value && value.trim() ? value : defaultValue;
  const isCustom = Boolean(value && value.trim() && value !== defaultValue);

  // Load currently selected font for preview on trigger
  useEffect(() => {
    loadGoogleFonts([selectedName]);
  }, [selectedName]);

  // Close on outside click or Escape
  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const filteredFonts = useMemo(() => {
    const q = normalize(search);
    return FONT_OPTIONS.filter(font => {
      if (category !== 'Todas' && font.category !== category) return false;
      if (!q) return true;
      return normalize(font.name).includes(q) || normalize(font.category).includes(q);
    });
  }, [search, category]);

  // Load fonts shown in the open dropdown so previews render in their real typeface
  useEffect(() => {
    if (!isOpen) return;
    loadGoogleFonts(filteredFonts.map(f => f.name));
  }, [isOpen, filteredFonts]);

  // Auto-focus search input when opening
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 30);
    } else {
      setSearch('');
    }
  }, [isOpen]);

  const selectedFontMeta = FONT_OPTIONS.find(f => f.name.toLowerCase() === selectedName.toLowerCase());

  return (
    <div ref={containerRef} className="relative bg-slate-50/70 border border-slate-200 rounded-xl p-3.5 transition-colors hover:border-slate-300">
      <div className="flex items-start justify-between gap-2 mb-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-800 leading-tight">{label}</p>
          {description && <p className="text-[11px] text-slate-500 mt-0.5">{description}</p>}
        </div>
        {isCustom && (
          <button
            type="button"
            onClick={() => onChange(defaultValue)}
            title={`Restaurar padrão (${defaultValue})`}
            className="text-[11px] text-slate-500 hover:text-slate-800 inline-flex items-center gap-1 px-2 py-0.5 rounded-md hover:bg-slate-200/70 transition-colors cursor-pointer shrink-0"
          >
            <RotateCcw className="w-3 h-3" />
            Padrão
          </button>
        )}
      </div>

      <button
        type="button"
        onClick={() => setIsOpen(prev => !prev)}
        className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 bg-white border rounded-lg text-left transition-all cursor-pointer ${
          isOpen ? 'border-[#ef007e] ring-2 ring-[#ef007e]/20' : 'border-slate-300 hover:border-slate-400'
        }`}
      >
        <div className="min-w-0 flex items-center gap-2.5">
          <span
            className="text-base text-slate-800 truncate leading-snug"
            style={{ fontFamily: getFontCss(selectedName) }}
          >
            {selectedName}
          </span>
          {selectedFontMeta && (
            <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 shrink-0 hidden sm:inline-block">
              {selectedFontMeta.category}
            </span>
          )}
        </div>
        <ChevronDown className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {sample && (
        <p
          className="mt-2 px-1 text-slate-600 truncate text-lg leading-tight"
          style={{ fontFamily: getFontCss(selectedName) }}
        >
          {sample}
        </p>
      )}

      {isOpen && (
        <div className="absolute z-50 left-0 right-0 mt-2 bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden">
          {/* Search Input */}
          <div className="p-2.5 border-b border-slate-100 space-y-2 bg-white">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Pesquisar fonte (ex: Calibri, Times New Roman...)"
                className="w-full pl-9 pr-8 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#ef007e]/30 focus:border-[#ef007e] text-slate-800 placeholder-slate-400"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="p-1 text-slate-400 hover:text-slate-600 absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Category filter chips */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {FONT_CATEGORIES.map(cat => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    category === cat
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Font Options List */}
          <div className="max-h-64 overflow-y-auto divide-y divide-slate-50 custom-scrollbar">
            {filteredFonts.length === 0 ? (
              <div className="py-8 px-4 text-center text-sm text-slate-500">
                Nenhuma fonte encontrada para "{search}".
              </div>
            ) : (
              filteredFonts.map(font => {
                const isSelected = font.name.toLowerCase() === selectedName.toLowerCase();
                return (
                  <button
                    key={font.name}
                    type="button"
                    onClick={() => {
                      onChange(font.name);
                      setIsOpen(false);
                    }}
                    className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                      isSelected ? 'bg-pink-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <span
                        className={`block text-base truncate leading-snug ${isSelected ? 'text-[#ef007e] font-semibold' : 'text-slate-800'}`}
                        style={{ fontFamily: font.css }}
                      >
                        {font.name}
                      </span>
                      <span className="text-[10px] text-slate-400">{font.category}</span>
                    </div>
                    {isSelected && <Check className="w-4 h-4 text-[#ef007e] shrink-0" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
