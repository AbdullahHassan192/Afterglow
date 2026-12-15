"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import "./date-field.css";

// Dates travel as "YYYY-MM-DD", the same as a native date input, so callers and the server are unchanged.
const pad = (n: number) => String(n).padStart(2, "0");
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (value: string) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match ? new Date(+match[1], +match[2] - 1, +match[3]) : undefined;
};
const sameDay = (a?: Date, b?: Date) => !!a && !!b && iso(a) === iso(b);
const months = Array.from({ length: 12 }, (_, m) =>
  new Intl.DateTimeFormat("en-GB", { month: "long" }).format(new Date(2000, m, 1)),
);
const weekdays = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const long = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

export function DateField({
  label,
  value,
  onChange,
  id,
  optional,
  placeholder = "Choose a date",
  describedBy,
  invalid,
  className,
}: {
  label: ReactNode;
  value: string;
  onChange: (value: string) => void;
  id?: string;
  // Optional fields get a Clear button.
  optional?: boolean;
  placeholder?: string;
  describedBy?: string;
  invalid?: boolean;
  className?: string;
}) {
  const own = useId();
  const buttonId = id ?? own + "-button";
  const labelId = own + "-label";
  const valueId = own + "-value";
  const selected = parse(value);
  const today = new Date();
  const [open, setOpen] = useState(false);
  // The day keyboard focus sits on, which also decides the month shown.
  const [focus, setFocus] = useState<Date>(selected ?? today);
  const root = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const moved = useRef(false);

  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  // Keyboard moves keep focus on the day they land on.
  useEffect(() => {
    if (open && moved.current) grid.current?.querySelector<HTMLButtonElement>("[tabindex='0']")?.focus();
    moved.current = false;
  }, [open, focus]);

  function show() {
    setFocus(selected ?? today);
    moved.current = true;
    setOpen(true);
  }
  function close() {
    setOpen(false);
    trigger.current?.focus();
  }
  function pick(day: Date) {
    onChange(iso(day));
    close();
  }
  function shift(days: number, monthsBy = 0) {
    const next = new Date(focus.getFullYear(), focus.getMonth() + monthsBy, 1);
    // Keep the day of the month when changing month, clamped to the month's length.
    if (monthsBy) next.setDate(Math.min(focus.getDate(), new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate()));
    else next.setFullYear(focus.getFullYear(), focus.getMonth(), focus.getDate() + days);
    moved.current = true;
    setFocus(next);
  }
  function keys(event: KeyboardEvent) {
    const moves: Record<string, () => void> = {
      ArrowLeft: () => shift(-1),
      ArrowRight: () => shift(1),
      ArrowUp: () => shift(-7),
      ArrowDown: () => shift(7),
      PageUp: () => shift(0, event.shiftKey ? -12 : -1),
      PageDown: () => shift(0, event.shiftKey ? 12 : 1),
      Home: () => shift(-((focus.getDay() + 6) % 7)),
      End: () => shift(6 - ((focus.getDay() + 6) % 7)),
    };
    if (moves[event.key]) {
      event.preventDefault();
      moves[event.key]();
    }
  }

  const year = focus.getFullYear();
  const month = focus.getMonth();
  const first = new Date(year, month, 1);
  const lead = (first.getDay() + 6) % 7;
  const days = Array.from({ length: 42 }, (_, i) => new Date(year, month, i - lead + 1));
  // Six rows only when the month needs them.
  const cells = days[35].getMonth() === month ? days : days.slice(0, 35);
  const years = Array.from({ length: 13 }, (_, i) => today.getFullYear() - 4 + i);
  if (!years.includes(year)) {
    years.push(year);
    years.sort((a, b) => a - b);
  }

  return (
    <div
      ref={root}
      className={"date-field" + (className ? " " + className : "")}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          event.preventDefault();
          event.stopPropagation();
          close();
        }
      }}
    >
      <span id={labelId} className="date-field-label" onClick={() => trigger.current?.focus()}>
        {label}
      </span>
      <button
        ref={trigger}
        id={buttonId}
        type="button"
        className="date-trigger"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-labelledby={labelId + " " + valueId}
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
        onClick={() => (open ? setOpen(false) : show())}
      >
        <span id={valueId} className={selected ? undefined : "date-placeholder"}>
          {selected ? long.format(selected) : placeholder}
        </span>
        <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20">
          <rect x="3.5" y="5" width="17" height="15.5" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
          <path d="M3.5 9.5h17M8 3v4M16 3v4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      </button>
      {open && (
        <div className="date-pop" role="dialog" aria-modal="false" aria-labelledby={labelId}>
          <div className="date-head">
            <button type="button" className="date-step" aria-label="Previous month" onClick={() => shift(0, -1)}>
              ‹
            </button>
            <div className="date-jump">
              <select
                aria-label="Month"
                value={month}
                onChange={(event) => setFocus(new Date(year, +event.target.value, Math.min(focus.getDate(), 28)))}
              >
                {months.map((name, m) => (
                  <option key={m} value={m}>
                    {name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Year"
                value={year}
                onChange={(event) => setFocus(new Date(+event.target.value, month, Math.min(focus.getDate(), 28)))}
              >
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
            <button type="button" className="date-step" aria-label="Next month" onClick={() => shift(0, 1)}>
              ›
            </button>
          </div>
          <div className="date-grid" role="grid" ref={grid} onKeyDown={keys}>
            <div role="row" className="date-week">
              {weekdays.map((day) => (
                <span key={day} role="columnheader" aria-label={day}>
                  {day}
                </span>
              ))}
            </div>
            {Array.from({ length: cells.length / 7 }, (_, row) => (
              <div role="row" key={row} className="date-week">
                {cells.slice(row * 7, row * 7 + 7).map((day) => {
                  const outside = day.getMonth() !== month;
                  return (
                    <span role="gridcell" key={iso(day)} aria-selected={sameDay(day, selected)}>
                      <button
                        type="button"
                        tabIndex={sameDay(day, focus) ? 0 : -1}
                        aria-label={long.format(day)}
                        className={
                          "date-day" +
                          (outside ? " outside" : "") +
                          (sameDay(day, today) ? " today" : "") +
                          (sameDay(day, selected) ? " chosen" : "")
                        }
                        onClick={() => pick(day)}
                      >
                        {day.getDate()}
                      </button>
                    </span>
                  );
                })}
              </div>
            ))}
          </div>
          <div className="date-foot">
            {optional && value ? (
              <button
                type="button"
                className="link"
                onClick={() => {
                  onChange("");
                  close();
                }}
              >
                Clear
              </button>
            ) : (
              <span />
            )}
            <button type="button" className="link" onClick={() => pick(today)}>
              Today
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
