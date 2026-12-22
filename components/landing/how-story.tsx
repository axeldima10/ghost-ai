"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"

import { cn } from "@/lib/utils"

/**
 * The steps of "How it works" with a pinned picture (spec 52a). The step in
 * the middle of the window is the active one: its tab is lit and its
 * picture shows. No scroll library: `position: sticky` and an observer.
 * Without JavaScript the first picture stays and every step reads normally.
 */
export function HowStory({
  steps,
  pictures,
  tabsLabel,
}: {
  steps: { id: string; title: string; text: string }[]
  pictures: ReactNode[]
  tabsLabel: string
}) {
  const [active, setActive] = useState(0)
  const stepRefs = useRef<(HTMLLIElement | null)[]>([])

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue
          const index = stepRefs.current.indexOf(entry.target as HTMLLIElement)
          if (index >= 0) setActive(index)
        }
      },
      // A thin band across the middle of the window.
      { rootMargin: "-45% 0px -45% 0px" },
    )
    for (const element of stepRefs.current) if (element) observer.observe(element)
    return () => observer.disconnect()
  }, [])

  function goTo(index: number) {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    stepRefs.current[index]?.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" })
  }

  return (
    <div className="grid gap-10 lg:grid-cols-2 lg:gap-16">
      <div className="max-lg:hidden">
        <div className="sticky top-28 flex flex-col gap-6">
          <div role="group" aria-label={tabsLabel} className="flex gap-2">
            {steps.map((step, index) => (
              <button
                key={step.id}
                type="button"
                aria-pressed={index === active}
                onClick={() => goTo(index)}
                className={cn(
                  "tabular inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-semibold outline-none transition-colors duration-(--duration-base) focus-visible:ring-3 focus-visible:ring-ring/50",
                  index === active
                    ? "border-transparent bg-brand text-on-brand"
                    : "border-surface-border text-copy-muted hover:text-copy-primary",
                )}
              >
                {String(index + 1).padStart(2, "0")}
                <span className={cn(index !== active && "sr-only")}>{step.title}</span>
              </button>
            ))}
          </div>
          <div className="relative">
            {pictures.map((picture, index) => (
              <div
                key={index}
                aria-hidden={index !== active}
                className={cn(
                  "transition-[opacity,translate] duration-(--duration-slow)",
                  index === 0 ? "relative" : "absolute inset-0",
                  index === active ? "opacity-100" : "pointer-events-none translate-y-3 opacity-0",
                )}
              >
                {picture}
              </div>
            ))}
          </div>
        </div>
      </div>
      <ol className="flex flex-col gap-14 lg:gap-0">
        {steps.map((step, index) => (
          <li
            key={step.id}
            ref={(element) => {
              stepRefs.current[index] = element
            }}
            className="flex flex-col gap-5 lg:min-h-[70vh] lg:justify-center"
          >
            <span
              aria-hidden
              className={cn(
                "font-display text-6xl leading-none font-semibold transition-colors duration-(--duration-slow) sm:text-7xl",
                index === active ? "text-brand-ink" : "text-copy-muted",
              )}
            >
              {String(index + 1).padStart(2, "0")}
            </span>
            <h3 className="font-display text-3xl font-semibold tracking-tight text-copy-primary sm:text-4xl">
              {step.title}
            </h3>
            <p className="max-w-md text-base text-pretty text-copy-secondary sm:text-lg">{step.text}</p>
            <div className="lg:hidden">{pictures[index]}</div>
          </li>
        ))}
      </ol>
    </div>
  )
}
