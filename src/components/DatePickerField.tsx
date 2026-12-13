import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { formatShortDate, parseDateInputToISO, todayISO } from '../utils/workspace';

interface DatePickerFieldProps {
  value: string; // YYYY-MM-DD or ''
  onChange: (nextDate: string) => void;
  id?: string;
  placeholder?: string;
  ariaLabel?: string;
  align?: 'left' | 'right';
}

function parseIsoDate(dateStr: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const parsed = new Date(`${dateStr}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export const DatePickerField: React.FC<DatePickerFieldProps> = ({
  value,
  onChange,
  id,
  placeholder = 'DD MMM YYYY',
  ariaLabel = 'Select date',
  align = 'left',
}) => {
  const [open, setOpen] = useState(false);
  const [textValue, setTextValue] = useState(() => (value ? formatShortDate(value) : ''));
  const [viewMonth, setViewMonth] = useState<Date>(() => {
    const base = parseIsoDate(value) ?? new Date();
    return new Date(base.getFullYear(), base.getMonth(), 1);
  });
  const containerRef = useRef<HTMLDivElement | null>(null);
  const today = todayISO();

  useEffect(() => {
    setTextValue(value ? formatShortDate(value) : '');
  }, [value]);

  useEffect(() => {
    if (!open) return;
    const base = parseIsoDate(value) ?? new Date();
    setViewMonth(new Date(base.getFullYear(), base.getMonth(), 1));
  }, [open, value]);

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

  const year = viewMonth.getFullYear();
  const month = viewMonth.getMonth();
  const monthLabel = viewMonth.toLocaleDateString('en-GB', {
    month: 'long',
    year: 'numeric',
  });

  const cells = useMemo(() => {
    const firstWeekday = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const list: Array<{ key: string; iso: string; day: number; inMonth: boolean }> = [];
    for (let i = 0; i < firstWeekday; i++) {
      list.push({ key: `pad-${i}`, iso: '', day: 0, inMonth: false });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const mStr = String(month + 1).padStart(2, '0');
      const dStr = String(d).padStart(2, '0');
      const iso = `${year}-${mStr}-${dStr}`;
      list.push({ key: iso, iso, day: d, inMonth: true });
    }
    return list;
  }, [year, month]);

  const selectDate = (iso: string) => {
    onChange(iso);
    setTextValue(formatShortDate(iso));
    setOpen(false);
  };

  const handleTextChange = (raw: string) => {
    setTextValue(raw);
    if (!raw.trim()) {
      onChange('');
      return;
    }
    const parsedIso = parseDateInputToISO(raw);
    if (parsedIso) {
      onChange(parsedIso);
    }
  };

  const handleBlur = () => {
    if (!textValue.trim()) {
      onChange('');
      return;
    }
    const parsedIso = parseDateInputToISO(textValue);
    if (parsedIso) {
      onChange(parsedIso);
      setTextValue(formatShortDate(parsedIso));
    } else {
      setTextValue(value ? formatShortDate(value) : '');
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <div className="flex items-center">
        <input
          id={id}
          type="text"
          aria-label={ariaLabel}
          value={textValue}
          onChange={(e) => handleTextChange(e.target.value)}
          onBlur={handleBlur}
          placeholder={placeholder}
          className="w-full rounded-l-lg border border-r-0 border-slate-200 bg-white px-2.5 py-2 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
        />
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-label="Open calendar date picker"
          aria-expanded={open}
          title="Pick date from calendar"
          className="flex h-[34px] shrink-0 items-center justify-center rounded-r-lg border border-slate-200 bg-slate-50 px-2.5 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
        >
          <CalendarIcon className="h-3.5 w-3.5" />
        </button>
      </div>

      {open && (
        <div
          className={`absolute top-full z-40 mt-1.5 w-64 rounded-xl border border-slate-200 bg-white p-3 shadow-xl dark:border-slate-700 dark:bg-slate-900 ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          <div className="mb-2 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setViewMonth(new Date(year, month - 1, 1))}
              aria-label="Previous month"
              className="flex h-7 w-7 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              {monthLabel}
            </span>
            <button
              type="button"
              onClick={() => setViewMonth(new Date(year, month + 1, 1))}
              aria-label="Next month"
              className="flex h-7 w-7 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-0.5 text-center text-[10px] font-medium text-slate-500 dark:text-slate-400">
            {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => (
              <div key={d} className="py-1">
                {d}
              </div>
            ))}
          </div>

          <div className="mt-0.5 grid grid-cols-7 gap-0.5">
            {cells.map((cell) => {
              if (!cell.inMonth) {
                return <div key={cell.key} className="h-8" />;
              }
              const isSelected = cell.iso === value;
              const isToday = cell.iso === today;
              return (
                <button
                  key={cell.key}
                  type="button"
                  onClick={() => selectDate(cell.iso)}
                  className={`flex h-8 w-full items-center justify-center rounded-md font-mono text-xs tabular-nums transition-colors ${
                    isSelected
                      ? 'bg-teal-600 font-semibold text-white'
                      : isToday
                      ? 'border border-teal-500/70 font-semibold text-teal-700 hover:bg-teal-50 dark:text-teal-300 dark:hover:bg-teal-950/60'
                      : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  {cell.day}
                </button>
              );
            })}
          </div>

          <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-2 dark:border-slate-800">
            <button
              type="button"
              onClick={() => selectDate(today)}
              className="text-xs font-medium text-teal-700 hover:text-teal-800 dark:text-teal-400"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-xs font-medium text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
