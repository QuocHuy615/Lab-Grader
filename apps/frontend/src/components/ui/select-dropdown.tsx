import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";

export interface SelectOption {
  value: string;
  label: string;
}

export function SelectDropdown({
  id,
  ariaLabel,
  value,
  onChange,
  options,
  placeholder = "-- Chọn --",
  disabled = false,
  className = "",
}: {
  id?: string;
  ariaLabel?: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly SelectOption[];
  placeholder?: string;
  disabled?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function handleOutside(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }
    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  const selected = options.find((opt) => opt.value === value);
  const displayLabel = selected ? selected.label : placeholder;

  return (
    <div ref={containerRef} className={`relative w-full min-w-0 ${className}`}>
      <button
        id={id}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={disabled}
        title={displayLabel}
        onClick={() => setOpen((prev) => !prev)}
        className={
          "w-full min-w-0 flex items-center justify-between gap-2 px-3 py-2 text-xs " +
          "bg-white border border-slate-200 rounded-md text-slate-800 " +
          "hover:border-slate-300 focus:outline-none focus:border-emerald-600 " +
          "disabled:opacity-60 disabled:cursor-not-allowed transition-colors " +
          "cursor-pointer"
        }
      >
        <span className="block truncate text-left flex-1 min-w-0">
          {displayLabel}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && !disabled && (
        <div
          role="listbox"
          className={
            "absolute left-0 right-0 top-full mt-1 z-50 w-full max-w-full bg-white " +
            "border border-slate-200 rounded-md shadow-lg max-h-60 overflow-y-auto py-1"
          }
        >
          {options.map((opt) => {
            const isSelected = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                title={opt.label}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={
                  "w-full min-w-0 px-3 py-2 text-xs flex items-center justify-between gap-2 " +
                  "text-left transition-colors cursor-pointer " +
                  `${
                    isSelected
                      ? "bg-emerald-50 text-emerald-700 font-semibold"
                      : "text-slate-700 hover:bg-slate-50"
                  }`
                }
              >
                <span className="block truncate flex-1 min-w-0">
                  {opt.label}
                </span>
                {isSelected && (
                  <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
