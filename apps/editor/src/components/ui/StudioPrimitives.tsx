import React from "react";

export type StudioAccent = "sky" | "indigo" | "emerald" | "amber" | "fuchsia" | "slate" | "purple";

const CARD_VARIANT_CLASSES: Record<Exclude<StudioAccent, "slate" | "purple"> | "default", string> = {
  default: "border-slate-800 bg-slate-900/60",
  sky: "border-sky-500/25 bg-sky-950/15",
  indigo: "border-indigo-500/25 bg-indigo-950/15",
  emerald: "border-emerald-500/25 bg-emerald-950/15",
  amber: "border-amber-500/25 bg-amber-950/15",
  fuchsia: "border-fuchsia-500/25 bg-fuchsia-950/15"
};

const TITLE_ACCENT_CLASSES: Record<StudioAccent, string> = {
  sky: "text-sky-300",
  indigo: "text-indigo-300",
  emerald: "text-emerald-300",
  amber: "text-amber-300",
  fuchsia: "text-fuchsia-300",
  purple: "text-purple-300",
  slate: "text-slate-300"
};

const SLIDER_ACCENT_CLASSES: Record<Exclude<StudioAccent, "slate" | "purple">, string> = {
  sky: "accent-sky-400",
  indigo: "accent-indigo-400",
  emerald: "accent-emerald-400",
  amber: "accent-amber-400",
  fuchsia: "accent-fuchsia-400"
};

const BADGE_TONE_CLASSES: Record<StudioAccent, string> = {
  sky: "bg-sky-500/20 text-sky-300 ring-sky-400/25",
  emerald: "bg-emerald-500/20 text-emerald-300 ring-emerald-400/25",
  purple: "bg-purple-500/20 text-purple-300 ring-purple-400/25",
  amber: "bg-amber-500/20 text-amber-300 ring-amber-400/25",
  fuchsia: "bg-fuchsia-500/20 text-fuchsia-300 ring-fuchsia-400/25",
  indigo: "bg-indigo-500/20 text-indigo-300 ring-indigo-400/25",
  slate: "bg-slate-700/70 text-slate-200 ring-slate-500/25"
};

export interface StudioCardProps {
  variant?: "default" | "sky" | "indigo" | "emerald" | "amber" | "fuchsia";
  className?: string;
  children: React.ReactNode;
}

export const StudioCard: React.FC<StudioCardProps> = ({
  variant = "default",
  className = "",
  children
}) => (
  <div className={`space-y-2 rounded-xl border p-3 ${CARD_VARIANT_CLASSES[variant]} ${className}`}>
    {children}
  </div>
);

export interface StudioSectionTitleProps {
  icon?: React.ReactNode;
  title: string;
  accent?: StudioAccent;
  right?: React.ReactNode;
}

export const StudioSectionTitle: React.FC<StudioSectionTitleProps> = ({
  icon,
  title,
  accent = "sky",
  right
}) => (
  <div className="flex items-center justify-between gap-2">
    <div
      className={`flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider ${TITLE_ACCENT_CLASSES[accent]}`}
    >
      {icon}
      <span>{title}</span>
    </div>
    {right && <div className="shrink-0">{right}</div>}
  </div>
);

export interface StudioSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  formatValue?: (v: number) => string;
  accent?: "sky" | "indigo" | "emerald" | "amber" | "fuchsia";
  onChange: (val: number) => void;
}

export const StudioSlider: React.FC<StudioSliderProps> = ({
  label,
  value,
  min,
  max,
  step = 0.01,
  formatValue,
  accent = "sky",
  onChange
}) => (
  <label className="block space-y-0.5 text-[11px]">
    <div className="flex justify-between gap-2 text-slate-300">
      <span className="truncate">{label}</span>
      <span className="shrink-0 font-mono text-[10px] text-slate-400">
        {formatValue ? formatValue(value) : value.toFixed(2)}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(parseFloat(e.target.value))}
      className={`w-full cursor-pointer ${SLIDER_ACCENT_CLASSES[accent]}`}
    />
  </label>
);

export interface StudioColorPickerProps {
  label: string;
  value: string;
  onChange: (hex: string) => void;
}

export const StudioColorPicker: React.FC<StudioColorPickerProps> = ({
  label,
  value,
  onChange
}) => (
  <label className="flex items-center justify-between gap-2 text-[11px] text-slate-300">
    <span className="truncate">{label}</span>
    <div className="flex items-center gap-1.5">
      <span className="font-mono text-[10px] text-slate-500">{value.toUpperCase()}</span>
      <input
        type="color"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-6 w-8 cursor-pointer rounded border border-slate-700 bg-transparent p-0.5"
      />
    </div>
  </label>
);

export interface StudioSegmentedOption<T extends string> {
  id: T;
  label: string;
  icon?: React.ReactNode;
}

export interface StudioSegmentedControlProps<T extends string> {
  value: T;
  options: StudioSegmentedOption<T>[];
  onChange: (id: T) => void;
  size?: "sm" | "md";
  className?: string;
}

export function StudioSegmentedControl<T extends string>({
  value,
  options,
  onChange,
  size = "md",
  className = ""
}: StudioSegmentedControlProps<T>) {
  const pad = size === "sm" ? "py-1 text-[10.5px]" : "py-1.5 text-[11px]";
  return (
    <div
      className={`grid gap-1 rounded-xl border border-slate-800 bg-slate-950/90 p-1 ${className}`}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((opt) => (
        <button
          key={opt.id}
          type="button"
          onClick={() => onChange(opt.id)}
          className={`flex cursor-pointer items-center justify-center gap-1 rounded-lg font-medium transition ${pad} ${
            value === opt.id
              ? "bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/40"
              : "text-slate-400 hover:bg-slate-900/70 hover:text-slate-200"
          }`}
        >
          {opt.icon}
          <span className="truncate">{opt.label}</span>
        </button>
      ))}
    </div>
  );
}

export interface StudioBadgeProps {
  tone?: StudioAccent;
  children: React.ReactNode;
  className?: string;
}

export const StudioBadge: React.FC<StudioBadgeProps> = ({
  tone = "slate",
  children,
  className = ""
}) => (
  <span
    className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold ring-1 ${BADGE_TONE_CLASSES[tone]} ${className}`}
  >
    {children}
  </span>
);

export interface Vec3ControlGroupProps {
  label: string;
  value: [number, number, number];
  step?: number;
  onChange: (axis: 0 | 1 | 2, val: number) => void;
  rightSlot?: React.ReactNode;
}

const AXIS_META: { axis: 0 | 1 | 2; label: string; colorClass: string }[] = [
  { axis: 0, label: "X", colorClass: "text-rose-400" },
  { axis: 1, label: "Y", colorClass: "text-emerald-400" },
  { axis: 2, label: "Z", colorClass: "text-sky-400" }
];

export const Vec3ControlGroup: React.FC<Vec3ControlGroupProps> = ({
  label,
  value,
  step = 0.05,
  onChange,
  rightSlot
}) => (
  <div className="space-y-1">
    <div className="flex items-center justify-between text-[10px] text-slate-400">
      <span>{label}</span>
      {rightSlot}
    </div>
    <div className="grid grid-cols-3 gap-1">
      {AXIS_META.map(({ axis, label: axisLabel, colorClass }) => (
        <label
          key={axis}
          className="flex items-center gap-1 rounded-md border border-slate-700/80 bg-slate-950/90 px-1.5 py-1 focus-within:border-sky-400/70"
        >
          <span className={`font-mono text-[9.5px] font-bold ${colorClass}`}>{axisLabel}</span>
          <input
            type="number"
            step={step}
            className="w-full bg-transparent text-[11px] text-slate-100 outline-none"
            value={Number(value[axis].toFixed(3))}
            onChange={(e) => onChange(axis, parseFloat(e.target.value) || 0)}
          />
        </label>
      ))}
    </div>
  </div>
);
