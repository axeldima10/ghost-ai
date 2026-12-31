"use client";

import type { ReactNode } from "react";

import { useTranslations } from "next-intl";

import {
  VIDEO_PRESET_IDS,
  VIDEO_PRESETS,
  type VideoPresetId,
} from "@/lib/video/formats";
import { cn } from "@/lib/utils";

/** The export dialog's option controls (specs 47, 49). */

const optionClass =
  "flex min-h-9 flex-1 items-center justify-center rounded-lg px-2 text-sm font-medium whitespace-nowrap text-copy-muted outline-none transition-colors duration-(--duration-fast) hover:text-copy-primary focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-40 aria-pressed:bg-elevated aria-pressed:text-copy-primary aria-pressed:shadow-card";

export interface VideoOption<Value> {
  value: Value;
  label: string;
  disabled?: boolean;
}

interface OptionGroupProps<Value> {
  id: string;
  label: string;
  options: readonly VideoOption<Value>[];
  value: Value;
  disabled: boolean;
  onChange: (value: Value) => void;
  /** Two per row, for long labels. */
  grid?: boolean;
}

/** A labeled row of choices, one of them pressed. */
export function OptionGroup<Value extends string | number>({
  id,
  label,
  options,
  value,
  disabled,
  onChange,
  grid = false,
}: OptionGroupProps<Value>) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <span id={id} className="kicker">
        {label}
      </span>
      <div
        role="group"
        aria-labelledby={id}
        className={cn(
          "rounded-xl border border-surface-border bg-subtle/60 p-0.5",
          grid ? "grid grid-cols-2" : "flex",
        )}
      >
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={option.value === value}
            disabled={disabled || option.disabled}
            onClick={() => onChange(option.value)}
            className={cn(optionClass, "tabular")}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** The video's format: a card per place it is made for, drawn to its ratio. */
export function PresetPicker({
  id,
  value,
  disabled,
  onChange,
}: {
  id: string;
  value: VideoPresetId;
  disabled: boolean;
  onChange: (value: VideoPresetId) => void;
}) {
  const t = useTranslations("exportAnimation");
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <span id={id} className="kicker">
        {t("preset")}
      </span>
      <div
        role="group"
        aria-labelledby={id}
        className="grid grid-cols-2 gap-2 sm:grid-cols-4"
      >
        {VIDEO_PRESET_IDS.map((presetId) => {
          const { ratio, frame } = VIDEO_PRESETS[presetId];
          const size = 26 / Math.max(frame.width, frame.height);
          return (
            <button
              key={presetId}
              type="button"
              aria-pressed={presetId === value}
              disabled={disabled}
              onClick={() => onChange(presetId)}
              className="flex flex-col items-center gap-1.5 rounded-xl border border-surface-border bg-surface px-2 py-2.5 text-center outline-none transition-colors duration-(--duration-fast) hover:border-surface-border-subtle focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-40 aria-pressed:border-brand aria-pressed:bg-accent-dim"
            >
              <span aria-hidden className="flex h-7 items-center">
                <span
                  className="rounded-[3px] border-2 border-current text-copy-muted"
                  style={{
                    width: frame.width * size,
                    height: frame.height * size,
                  }}
                />
              </span>
              <span className="tabular text-sm font-medium text-copy-primary">
                {ratio}
              </span>
              <span className="text-xs leading-tight text-copy-muted">
                {t(`presets.${presetId}`)}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** A line under an option: why it is limited, or what to watch for. */
export function OptionNote({
  tone = "muted",
  children,
}: {
  tone?: "muted" | "warning";
  children: ReactNode;
}) {
  return (
    <p
      className={cn(
        "text-xs",
        tone === "warning"
          ? "rounded-xl bg-warning-soft px-3 py-2 text-copy-secondary"
          : "text-copy-muted",
      )}
    >
      {children}
    </p>
  );
}
