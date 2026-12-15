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

// Colors that suit the app's newsprint look, for ink and accents and for paper.
export const inkColors = ["#1c1c18", "#850e19", "#ac2c27", "#742d4a", "#29483a", "#182941", "#8a5a1c"];
export const paperColors = ["#fffdf6", "#fcf9f2", "#f3ecdf", "#fff2ef", "#f1f5e9", "#f4f7fa", "#ffffff"];

// What a screen reader says for each preset swatch: a color's name, not its hex code.
const colorNames: Record<string, string> = {
  "#1c1c18": "Ink black",
  "#1e1c18": "Ink black",
  "#850e19": "Deep red",
  "#ac2c27": "Brick red",
  "#742d4a": "Plum",
  "#29483a": "Forest green",
  "#182941": "Navy",
  "#8a5a1c": "Bronze",
  "#fffdf6": "Ivory",
  "#fcf9f2": "Cream",
  "#faf8f1": "Newsprint",
  "#f3ecdf": "Parchment",
  "#fff2ef": "Blush",
  "#f1f5e9": "Pale sage",
  "#f4f7fa": "Pale blue",
  "#ffffff": "White",
  "#131410": "Night black",
  "#3a0d12": "Wine",
  "#1f3329": "Dark green",
  "#3b2a1e": "Dark brown",
  "#f8efe6": "Warm white",
  "#eef3e8": "Pale green",
};

export function colorName(color: string) {
  return colorNames[color.toLowerCase()] ?? "Color " + color.toUpperCase();
}

// A row of preset swatches, plus a custom swatch that opens the color picker.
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
            aria-label={colorName(color)}
            title={colorName(color)}
            aria-pressed={color.toLowerCase() === current}
            style={{ background: color }}
            onClick={() => onChange(color)}
          />
        ))}
        <label
          className={"color-custom" + (custom ? " is-on" : "")}
          style={{ "--swatch": value } as CSSProperties}
          title="Choose another color"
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
