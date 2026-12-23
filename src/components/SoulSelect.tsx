import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export interface SoulSelectOption<T extends string = string> {
  value: T;
  label: string;
}

interface SoulSelectProps<T extends string> {
  id?: string;
  value: T;
  onChange: (value: T) => void;
  options: SoulSelectOption<T>[];
  ariaLabel: string;
  menuAriaLabel?: string;
  className?: string;
  buttonClassName?: string;
  surfaceClassName?: string;
  menuClassName?: string;
}

export function SoulSelect<T extends string>({
  id,
  value,
  onChange,
  options,
  ariaLabel,
  menuAriaLabel,
  className = '',
  buttonClassName = 'min-h-[40px]',
  surfaceClassName = 'bg-[#151311] hover:bg-[#1C1814]',
  menuClassName = '',
}: SoulSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const selectedIdx = Math.max(
    0,
    options.findIndex((o) => o.value === value)
  );
  const selectedOption = options[selectedIdx] ?? options[0];

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  useEffect(() => {
    if (!open || !listRef.current) return;
    const item = listRef.current.children[highlightIdx] as HTMLElement | undefined;
    item?.scrollIntoView({ block: 'nearest' });
  }, [highlightIdx, open]);

  const openMenu = () => {
    setHighlightIdx(selectedIdx);
    setOpen(true);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'Escape' || e.key === 'Tab') {
      setOpen(false);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) {
        openMenu();
      } else {
        setHighlightIdx((prev) => (prev + 1) % options.length);
      }
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) {
        openMenu();
      } else {
        setHighlightIdx((prev) => (prev - 1 + options.length) % options.length);
      }
      return;
    }
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (open) {
        const picked = options[highlightIdx];
        if (picked) onChange(picked.value);
        setOpen(false);
      } else {
        openMenu();
      }
    }
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        id={id}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={handleKeyDown}
        className={`group flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg border px-3.5 py-2 text-left text-xs font-medium text-[#EDE7DC] transition-colors duration-150 focus:outline-none ${buttonClassName} ${
          open
            ? 'border-[#C89B54] bg-[#1C1814]'
            : `${surfaceClassName} border-[#28221D] hover:border-[#C89B54]/70 focus-visible:border-[#C89B54]`
        }`}
      >
        <span className="min-w-0 truncate">{selectedOption?.label}</span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 transition-all duration-150 ${
            open
              ? 'rotate-180 text-[#C89B54]'
              : 'text-[#9D9488] group-hover:text-[#C89B54]'
          }`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <ul
          ref={listRef}
          role="listbox"
          aria-label={menuAriaLabel ?? ariaLabel}
          className={`absolute left-0 right-0 z-30 mt-1.5 max-h-72 overflow-y-auto rounded-lg border border-[#302923] bg-[#151311] py-1 shadow-xl shadow-black/60 ${menuClassName}`}
        >
          {options.map((option, idx) => {
            const isSelected = option.value === value;
            const isHighlighted = idx === highlightIdx;
            return (
              <li
                key={option.value}
                role="option"
                aria-selected={isSelected}
                onMouseEnter={() => setHighlightIdx(idx)}
                onClick={() => {
                  onChange(option.value);
                  setOpen(false);
                }}
                className={`flex cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 text-xs transition-colors ${
                  isSelected
                    ? isHighlighted
                      ? 'bg-[#C89B54]/22 font-semibold text-[#E2B870]'
                      : 'bg-[#C89B54]/14 font-semibold text-[#C89B54]'
                    : isHighlighted
                      ? 'bg-[#231F1B] text-[#EDE7DC]'
                      : 'text-[#C5BDB1]'
                }`}
              >
                <span className="min-w-0 truncate">{option.label}</span>
                {isSelected && (
                  <Check className="h-3.5 w-3.5 shrink-0 text-[#C89B54]" aria-hidden="true" />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
