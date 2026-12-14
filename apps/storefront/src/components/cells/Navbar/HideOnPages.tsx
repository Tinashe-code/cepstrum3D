"use client"

import { usePathname } from "next/navigation"

/** Pages that don't show the shop bar (All products + search). */
const HIDDEN = [/\/info\/about\/?$/]

export const HideOnPages = ({ children }: { children: React.ReactNode }) => {
  const pathname = usePathname() || ""
  return HIDDEN.some((re) => re.test(pathname)) ? null : <>{children}</>
}
