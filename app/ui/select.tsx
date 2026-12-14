"use client";

import {
  Children,
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import "./select.css";

type OptionProps = { value?: string | number; children?: ReactNode; disabled?: boolean };
type Choice = { value: string; label: ReactNode; text: string; disabled: boolean };

/** The change event shape callers already use with native selects: `e.target.value`. */
export type SelectChange = { target: { value: string }; currentTarget: { value: string } };

function textOf(node: ReactNode): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement<{ children?: ReactNode }>(node)) return textOf(node.props.children);
  return "";
}

function choicesOf(children: ReactNode): Choice[] {
  const list: Choice[] = [];
  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return;
    if (child.type === "option") {
      const { value, children: label, disabled } = (child as ReactElement<OptionProps>).props;
      const text = textOf(label);
      list.push({ value: value === undefined ? text : String(value), label, text, disabled: !!disabled });
    } else {
      const nested = (child as ReactElement<{ children?: ReactNode }>).props.children;
      if (nested) list.push(...choicesOf(nested));
    }
  });
  return list;
}

/**
 * A drop-in replacement for `<select>`: write `<option>` children as usual and read
 * `e.target.value` in onChange. Renders an animated listbox in the top layer so it
 * sits above dialogs and is never clipped by scrolling panels.
 */
export function Select({
  value,
  onChange,
  children,
  disabled,
  required,
  id,
  className,
  placeholder,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledby,
}: {
  value: string | number | undefined;
  onChange?: (event: SelectChange) => void;
  children: ReactNode;
  disabled?: boolean;
  required?: boolean;
  id?: string;
  className?: string;
  placeholder?: string;
  "aria-label"?: string;
  "aria-labelledby"?: string;
}) {
  const choices = choicesOf(children);
  const current = String(value ?? "");
  const selectedIndex = choices.findIndex((choice) => choice.value === current);
  const selected = choices[selectedIndex];
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [active, setActive] = useState(-1);
  const [place, setPlace] = useState<{ left: number; top: number; width: number; up: boolean; max: number }>();
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const typed = useRef({ text: "", at: 0 });
  const listId = useId();
  const optionId = (index: number) => listId + "-" + index;

  const measure = useCallback(() => {
    const box = trigger.current?.getBoundingClientRect();
    if (!box) return;
    const below = innerHeight - box.bottom - 12;
    const above = box.top - 12;
    const wanted = Math.min(320, choices.length * 42 + 12);
    const up = below < Math.min(wanted, 200) && above > below;
    setPlace({
      left: Math.max(8, Math.min(box.left, innerWidth - Math.max(box.width, 160) - 8)),
      top: up ? box.top - 6 : box.bottom + 6,
      width: box.width,
      up,
      max: Math.max(120, Math.min(320, up ? above : below)),
    });
  }, [choices.length]);

  const close = useCallback((focus = true) => {
    setShown(false);
    setOpen(false);
    if (focus) trigger.current?.focus({ preventScroll: true });
  }, []);

  function openList(start = selectedIndex) {
    if (disabled || !choices.length) return;
    measure();
    setActive(start >= 0 ? start : choices.findIndex((choice) => !choice.disabled));
    setMounted(true);
    setOpen(true);
  }

  function choose(index: number) {
    const choice = choices[index];
    if (!choice || choice.disabled) return;
    close();
    if (choice.value !== current) onChange?.({ target: { value: choice.value }, currentTarget: { value: choice.value } });
  }

  // Show in the top layer, then flip the animation class on the next frame.
  useLayoutEffect(() => {
    const node = list.current;
    if (!open || !node) return;
    try {
      if (!node.matches(":popover-open")) node.showPopover?.();
    } catch {}
    const frame = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(frame);
  }, [open]);

  // Let the closing transition finish before leaving the top layer.
  useEffect(() => {
    if (open || !mounted) return;
    const done = setTimeout(() => {
      try {
        list.current?.hidePopover?.();
      } catch {}
      setMounted(false);
    }, 160);
    return () => clearTimeout(done);
  }, [open, mounted]);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!trigger.current?.contains(target) && !list.current?.contains(target)) close(false);
    };
    const reflow = () => measure();
    document.addEventListener("pointerdown", outside, true);
    addEventListener("resize", reflow);
    addEventListener("scroll", reflow, true);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      removeEventListener("resize", reflow);
      removeEventListener("scroll", reflow, true);
    };
  }, [open, close, measure]);

  useEffect(() => {
    if (open && active >= 0) list.current?.children[active]?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  function step(from: number, by: number) {
    for (let i = 1; i <= choices.length; i++) {
      const next = Math.min(choices.length - 1, Math.max(0, from + by * i));
      if (!choices[next]?.disabled) return next;
      if (next === 0 || next === choices.length - 1) break;
    }
    return from;
  }

  function onKeyDown(event: React.KeyboardEvent) {
    const key = event.key;
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(key)) {
        event.preventDefault();
        openList();
      }
      return;
    }
    if (key === "Escape") {
      event.preventDefault();
      close();
    } else if (key === "Tab") {
      close(false);
    } else if (key === "ArrowDown" || key === "ArrowUp") {
      event.preventDefault();
      setActive((index) => step(index, key === "ArrowDown" ? 1 : -1));
    } else if (key === "Home" || key === "End") {
      event.preventDefault();
      setActive(key === "Home" ? step(-1, 1) : step(choices.length, -1));
    } else if (key === "Enter" || key === " ") {
      event.preventDefault();
      choose(active);
    } else if (key.length === 1 && !event.metaKey && !event.ctrlKey) {
      const now = Date.now();
      typed.current = { text: (now - typed.current.at > 700 ? "" : typed.current.text) + key.toLowerCase(), at: now };
      const match = choices.findIndex((choice) => !choice.disabled && choice.text.toLowerCase().startsWith(typed.current.text));
      if (match >= 0) setActive(match);
    }
  }

  return (
    <span className={"select" + (open ? " is-open" : "") + (className ? " " + className : "")}>
      <button
        ref={trigger}
        id={id}
        type="button"
        role="combobox"
        className="select-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open && active >= 0 ? optionId(active) : undefined}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledby}
        aria-required={required || undefined}
        disabled={disabled}
        onClick={() => (open ? close() : openList())}
        onKeyDown={onKeyDown}
      >
        <span className={"select-value" + (selected ? "" : " is-placeholder")}>
          {selected ? selected.label : placeholder ?? "Choose"}
        </span>
        <svg className="select-chevron" viewBox="0 0 12 12" aria-hidden="true">
          <path d="M2.5 4.5 6 8l3.5-3.5" />
        </svg>
      </button>
      {required && (
        <input
          className="select-guard"
          tabIndex={-1}
          aria-hidden="true"
          required
          value={selected ? current : ""}
          onChange={() => {}}
          onFocus={() => trigger.current?.focus()}
        />
      )}
      <ul
        onClick={(event) => event.preventDefault()}
        ref={list}
        id={listId}
        role="listbox"
        popover="manual"
        className={"select-list" + (shown ? " is-shown" : "") + (place?.up ? " opens-up" : "")}
        hidden={!mounted}
        style={
          place
            ? {
                left: place.left,
                top: place.up ? undefined : place.top,
                bottom: place.up ? innerHeight - place.top : undefined,
                minWidth: Math.max(place.width, 160),
                maxHeight: place.max,
              }
            : undefined
        }
      >
        {mounted &&
          choices.map((choice, index) => (
            <li
              key={choice.value + index}
              id={optionId(index)}
              data-value={choice.value}
              role="option"
              aria-selected={index === selectedIndex}
              aria-disabled={choice.disabled || undefined}
              className={(index === active ? "is-active" : "") + (index === selectedIndex ? " is-selected" : "")}
              style={{ "--i": Math.min(index, 8) } as React.CSSProperties}
              onPointerMove={() => !choice.disabled && setActive(index)}
              onPointerDown={(event) => event.preventDefault()}
              onClick={(event) => {
                // Options live inside the field's <label>; stop it re-clicking the trigger.
                event.preventDefault();
                choose(index);
              }}
            >
              <span>{choice.label}</span>
              <svg className="select-tick" viewBox="0 0 12 12" aria-hidden="true">
                <path d="M2.5 6.4 5 8.8l4.6-5.3" />
              </svg>
            </li>
          ))}
      </ul>
    </span>
  );
}
