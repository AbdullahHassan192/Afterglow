"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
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
const short = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" });

// Closes a popover on a press outside it or on Escape, handing focus back to the button that opened it.
function usePopover(root: RefObject<HTMLElement | null>, trigger: RefObject<HTMLButtonElement | null>) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => {
      const target = event.target as Element;
      if (!root.current?.contains(target) && !target.closest?.(".date-pop")) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open, root]);
  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };
  const escape = (event: KeyboardEvent) => {
    if (event.key === "Escape" && open) {
      event.preventDefault();
      event.stopPropagation();
      close();
    }
  };
  return { open, setOpen, close, escape };
}

const CalendarIcon = () => (
  <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20">
    <rect x="3.5" y="5" width="17" height="15.5" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
    <path d="M3.5 9.5h17M8 3v4M16 3v4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
  </svg>
);

// The month grid every date field in the app opens.
function Calendar({
  selected,
  pick,
  clear,
  labelledBy,
  anchor,
  align = "left",
}: {
  selected?: Date;
  pick: (day: Date) => void;
  clear?: () => void;
  labelledBy?: string;
  // The field the calendar opens under. It's drawn over the page so no surrounding styles or overflow reach it.
  anchor: RefObject<HTMLElement | null>;
  align?: "left" | "right";
}) {
  const today = new Date();
  // The day keyboard focus sits on, which also decides the month shown.
  const [focus, setFocus] = useState<Date>(selected ?? today);
  const grid = useRef<HTMLDivElement>(null);
  const moved = useRef(true);
  const box = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<{ top: number; left: number } | null>(null);
  useLayoutEffect(() => {
    const measure = () => {
      const field = anchor.current?.getBoundingClientRect();
      const pop = box.current;
      if (!field || !pop) return;
      const width = pop.offsetWidth;
      const height = pop.offsetHeight;
      const left = Math.max(8, Math.min(align === "right" ? field.right - width : field.left, innerWidth - width - 8));
      // Below the field, or above it when there's no room below.
      const below = field.bottom + 6;
      const top = below + height > innerHeight - 8 && field.top - height - 6 > 8 ? field.top - height - 6 : below;
      setPlace({ top, left });
    };
    measure();
    addEventListener("scroll", measure, true);
    addEventListener("resize", measure);
    return () => {
      removeEventListener("scroll", measure, true);
      removeEventListener("resize", measure);
    };
  }, [anchor, align]);

  // Opening, and keyboard moves, put focus on the day they land on.
  // It waits for the calendar to be placed: a hidden element can't take focus.
  const placed = !!place;
  useEffect(() => {
    if (!placed) return;
    if (moved.current) grid.current?.querySelector<HTMLButtonElement>("[tabindex='0']")?.focus();
    moved.current = false;
  }, [focus, placed]);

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
  const lead = (new Date(year, month, 1).getDay() + 6) % 7;
  const days = Array.from({ length: 42 }, (_, i) => new Date(year, month, i - lead + 1));
  // Six rows only when the month needs them.
  const cells = days[35].getMonth() === month ? days : days.slice(0, 35);
  const years = Array.from({ length: 13 }, (_, i) => today.getFullYear() - 4 + i);
  if (!years.includes(year)) {
    years.push(year);
    years.sort((a, b) => a - b);
  }

  return createPortal(
    <div
      ref={box}
      className="date-pop"
      style={place ?? { top: 0, left: 0, visibility: "hidden" }}
      role="dialog"
      aria-modal="false"
      aria-labelledby={labelledBy}
      aria-label={labelledBy ? undefined : "Choose a date"}
      // Inside a <label>, a click on the calendar's background would otherwise focus the label's field.
      onClick={(event) => {
        if (!(event.target as HTMLElement).closest("button, select")) event.preventDefault();
      }}
    >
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
            {cells.slice(row * 7, row * 7 + 7).map((day) => (
              <span role="gridcell" key={iso(day)} aria-selected={sameDay(day, selected)}>
                <button
                  type="button"
                  tabIndex={sameDay(day, focus) ? 0 : -1}
                  aria-label={long.format(day)}
                  className={
                    "date-day" +
                    (day.getMonth() !== month ? " outside" : "") +
                    (sameDay(day, today) ? " today" : "") +
                    (sameDay(day, selected) ? " chosen" : "")
                  }
                  onClick={() => pick(day)}
                >
                  {day.getDate()}
                </button>
              </span>
            ))}
          </div>
        ))}
      </div>
      <div className="date-foot">
        {clear ? (
          <button type="button" className="link" onClick={clear}>
            Clear
          </button>
        ) : (
          <span />
        )}
        <button type="button" className="link" onClick={() => pick(today)}>
          Today
        </button>
      </div>
    </div>,
    // A field inside a modal dialog draws its calendar in the dialog, which sits above the rest of the page.
    anchor.current?.closest("dialog") ?? document.body,
  );
}

// A date-only field: the whole field opens the calendar.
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
  const labelId = own + "-label";
  const valueId = own + "-value";
  const selected = parse(value);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const { open, setOpen, close, escape } = usePopover(root, trigger);

  return (
    <div ref={root} className={"date-field" + (className ? " " + className : "")} onKeyDown={escape}>
      <span id={labelId} className="date-field-label" onClick={() => trigger.current?.focus()}>
        {label}
      </span>
      <button
        ref={trigger}
        id={id ?? own + "-button"}
        type="button"
        className="date-trigger"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-labelledby={labelId + " " + valueId}
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
        onClick={() => setOpen(!open)}
      >
        <span id={valueId} className={selected ? undefined : "date-placeholder"}>
          {selected ? long.format(selected) : placeholder}
        </span>
        <CalendarIcon />
      </button>
      {open && (
        <Calendar
          anchor={trigger}
          labelledBy={labelId}
          selected={selected}
          pick={(day) => {
            onChange(iso(day));
            close();
          }}
          clear={
            optional && value
              ? () => {
                  onChange("");
                  close();
                }
              : undefined
          }
        />
      )}
    </div>
  );
}

// "Date and place" text: the date is the part before " · ", written like "12 June 2027".
const datePart = /^\s*(\d{1,2}) ([A-Za-z]+) (\d{4})\s*$/;
function readDate(text: string) {
  const match = datePart.exec(text.split("·")[0]);
  const month = match ? months.findIndex((name) => name.toLowerCase() === match[2].toLowerCase()) : -1;
  return match && month >= 0 ? new Date(+match[3], month, +match[1]) : undefined;
}
function writeDate(text: string, day: Date) {
  const parts = text.split("·").map((part) => part.trim());
  const place = readDate(text) || !text.trim() ? parts.slice(1) : parts.filter(Boolean);
  return [short.format(day), ...place].join(" · ");
}

// A free-text field that can hold a date and a place, with the same calendar a button away.
// Picking a day writes the date and keeps the place.
export function DateTextInput({
  label,
  value,
  onChange,
  maxLength,
  placeholder,
}: {
  // The field's name for screen readers; the calendar button inside the label would otherwise join it.
  label: string;
  value: string;
  onChange: (value: string) => void;
  maxLength?: number;
  placeholder?: string;
}) {
  const root = useRef<HTMLSpanElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const { open, setOpen, close, escape } = usePopover(root, trigger);
  return (
    <span ref={root} className="date-text" onKeyDown={escape}>
      <input
        aria-label={label}
        value={value}
        maxLength={maxLength}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
      <button
        ref={trigger}
        type="button"
        className="date-text-button"
        aria-label={"Choose a date for " + label.toLowerCase()}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <CalendarIcon />
      </button>
      {open && (
        <Calendar
          anchor={root}
          align="right"
          selected={readDate(value)}
          pick={(day) => {
            onChange(writeDate(value, day).slice(0, maxLength));
            close();
          }}
        />
      )}
    </span>
  );
}
