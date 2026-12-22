import type { ReactNode } from "react"

/** One question: a radio group of chips (native radios, so arrows work). */
export function ChoiceGroup<V extends string>({
  label,
  options,
  value,
  onPick,
  render,
}: {
  label: string
  options: readonly V[]
  value: V
  onPick: (value: V) => void
  render: (option: V) => ReactNode
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="kicker mb-2">{label}</legend>
      <div className="flex flex-wrap gap-1.5">
        {options.map((option) => (
          <label key={option} className="cursor-pointer">
            <input
              type="radio"
              name={label}
              value={option}
              checked={option === value}
              onChange={() => onPick(option)}
              className="peer sr-only"
            />
            <span className="inline-flex h-9 items-center gap-2 rounded-xl border border-surface-border px-3 text-sm text-copy-secondary transition-colors duration-(--duration-fast) hover:bg-subtle hover:text-copy-primary peer-checked:border-brand peer-checked:bg-accent-dim peer-checked:text-brand-ink peer-focus-visible:ring-3 peer-focus-visible:ring-ring/50">
              {render(option)}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
