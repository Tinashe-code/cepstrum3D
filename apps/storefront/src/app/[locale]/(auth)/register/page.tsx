import { RegisterForm } from "@/components/molecules"
import { retrieveCustomer } from "@/lib/data/customer"
import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { safeNext } from "@/lib/helpers/safe-next"

export const metadata: Metadata = {
  title: "Register",
  robots: { index: false, follow: false },
}

export default async function RegisterPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const next = safeNext((await searchParams).next)
  const user = await retrieveCustomer()

  if (user) {
    redirect(next)
  }

  return <RegisterForm next={next} />
}

