"use client";

import type { CSSProperties, InputHTMLAttributes, ReactNode } from "react";

// An on/off setting that takes effect at once, such as showing photos without review.
export function Toggle({
  checked,
  onChange,
  label,
  description,
  disabled,
  className,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <label className={"toggle" + (className ? " " + className : "")}>
      <span className="toggle-switch">
        <input
          type="checkbox"
          role="switch"
          checked={checked}
          disabled={disabled}
          onChange={(event) => onChange(event.target.checked)}
        />
        <span className="toggle-track" aria-hidden="true" />
      </span>
      <span className="toggle-text">
        <strong>{label}</strong>
        {description && <small>{description}</small>}
      </span>
    </label>
  );
}

// A slider whose track fills up to the thumb.
export function Range({
  value,
  min = 0,
  max = 100,
  style,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "value"> & { value: number; min?: number; max?: number }) {
  const fill = ((value - min) / (max - min || 1)) * 100 + "%";
  return (
    <input
      {...props}
      type="range"
      min={min}
      max={max}
      value={value}
      style={{ ...style, "--fill": fill } as CSSProperties}
    />
  );
}

// Colours that suit the app's newsprint look, for ink and accents and for paper.
export const inkColors = ["#1c1c18", "#850e19", "#ac2c27", "#742d4a", "#29483a", "#182941", "#8a5a1c"];
export const paperColors = ["#fffdf6", "#fcf9f2", "#f3ecdf", "#fff2ef", "#f1f5e9", "#f4f7fa", "#ffffff"];

// A row of preset swatches, plus a custom swatch that opens the colour picker.
export function ColorField({
  label,
  value,
  onChange,
  presets = inkColors,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  presets?: readonly string[];
}) {
  const current = value.toLowerCase();
  const custom = !presets.some((color) => color.toLowerCase() === current);
  return (
    <fieldset className="color-field">
      <legend>{label}</legend>
      <div className="color-swatches">
        {presets.map((color) => (
          <button
            key={color}
            type="button"
            aria-label={color}
            aria-pressed={color.toLowerCase() === current}
            style={{ background: color }}
            onClick={() => onChange(color)}
          />
        ))}
        <label
          className={"color-custom" + (custom ? " is-on" : "")}
          style={{ "--swatch": value } as CSSProperties}
          title="Choose another colour"
        >
          <input
            type="color"
            aria-label={"Choose another " + label.toLowerCase()}
            value={value}
            onChange={(event) => onChange(event.target.value)}
          />
        </label>
        {custom && <span className="color-value">{value}</span>}
      </div>
    </fieldset>
  );
}
