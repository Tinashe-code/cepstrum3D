"use client"

import { useEffect, useRef, useState } from "react"
import { cn } from "@/lib/utils"

/**
 * Shows the first part of its content with a fade and a "Show More" button
 * (Takealot/Amazon style). Short content is shown in full with no button.
 * The full content is always in the HTML, so search engines still read it.
 */
export const ShowMore = ({
  children,
  collapsedHeight = 180,
  "data-testid": testId,
}: {
  children: React.ReactNode
  collapsedHeight?: number
  "data-testid"?: string
}) => {
  const ref = useRef<HTMLDivElement>(null)
  const [overflows, setOverflows] = useState(true)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const check = () => setOverflows(el.scrollHeight > collapsedHeight + 40)
    check()
    const ro = new ResizeObserver(check)
    ro.observe(el)
    return () => ro.disconnect()
  }, [collapsedHeight])

  const clipped = overflows && !open

  return (
    <div data-testid={testId}>
      <div
        className="relative overflow-hidden"
        style={{ maxHeight: clipped ? collapsedHeight : undefined }}
      >
        <div ref={ref}>{children}</div>
        {clipped && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-b from-transparent to-primary" />
        )}
      </div>
      {overflows && (
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className={cn(
            "mt-4 w-full sm:w-auto sm:min-w-[150px] border border-primary rounded-sm px-6 py-2 label-md font-semibold hover:bg-secondary transition-colors"
          )}
        >
          {open ? "Show Less" : "Show More"}
        </button>
      )}
    </div>
  )
}
