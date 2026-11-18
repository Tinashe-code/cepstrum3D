import { useEffect, useState } from "react"
import { Button, Container, Heading, Input, Label, Text } from "@medusajs/ui"
import { DocumentText } from "@medusajs/icons"
import type { RouteConfig } from "@mercurjs/dashboard-sdk"
import { getAuthHeaders } from "@mercurjs/vendor"
declare const __BACKEND_URL__: string

export const config: RouteConfig = {
  label: "Invoice numbers",
  icon: DocumentText,
}

type Settings = { prefix: string; next_number: number; last_number: number | null; next_invoice: string; last_invoice: string | null }

const api = (path: string, init?: RequestInit) =>
  fetch(`${__BACKEND_URL__}${path}`, {
    ...init,
    headers: { "content-type": "application/json", ...getAuthHeaders(), ...(init?.headers ?? {}) },
  }).then(async (r) => {
    const body = await r.json().catch(() => ({}))
    if (!r.ok) throw new Error(body?.message || `Request failed (${r.status})`)
    return body
  })

const preview = (prefix: string, n: string) => {
  const p = prefix.trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8)
  const num = Number(n)
  return p && Number.isInteger(num) && num > 0 ? `${p}-${String(num).padStart(6, "0")}` : "-"
}

/**
 * Vendor portal → Invoice numbers: the prefix and the number your next invoice
 * gets, so invoices carry on from another system without repeating a number.
 */
const InvoiceSettingsPage = () => {
  const [data, setData] = useState<Settings | null>(null)
  const [prefix, setPrefix] = useState("")
  const [next, setNext] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const load = (r: Settings) => {
    setData(r)
    setPrefix(r.prefix)
    setNext(String(r.next_number))
  }
  useEffect(() => {
    api("/vendor/invoice-settings").then(load).catch((e) => setError(e.message))
  }, [])

  const save = async () => {
    setSaving(true)
    setMsg(null)
    try {
      const r = await api("/vendor/invoice-settings", { method: "POST", body: JSON.stringify({ prefix, next_number: Number(next) }) })
      load(r)
      setMsg({ ok: true, text: `Saved. Your next invoice will be ${r.next_invoice}.` })
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Container className="divide-y p-0">
      <div className="px-6 py-4">
        <Heading>Invoice numbers</Heading>
        <Text size="small" className="text-ui-fg-subtle">
          Every order gets an invoice from your store, numbered in your own sequence. Moving from another system? Set the next number
          to carry on where you stopped, for example 177 if your last invoice was 176, so no number is used twice.
        </Text>
      </div>
      {error && <div className="px-6 py-4"><Text size="small" className="text-ui-fg-error">{error}</Text></div>}
      {!data && !error && <div className="px-6 py-4"><Text size="small" className="text-ui-fg-subtle">Loading…</Text></div>}
      {data && (
        <div className="px-6 py-4" style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 520 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <Label htmlFor="inv-prefix">Prefix</Label>
            <Input id="inv-prefix" size="small" maxLength={8} value={prefix} onChange={(e) => setPrefix(e.target.value)} />
            <Text size="xsmall" className="text-ui-fg-subtle">Letters and numbers, up to 8, e.g. EZD.</Text>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <Label htmlFor="inv-next">Next invoice number</Label>
            <Input id="inv-next" size="small" type="number" min={(data.last_number ?? 0) + 1} value={next} onChange={(e) => setNext(e.target.value)} />
            <Text size="xsmall" className="text-ui-fg-subtle">
              {data.last_number
                ? `Last number issued on Cepstrum3D: ${data.last_number}. The next number must be higher.`
                : "No invoices issued on Cepstrum3D yet."}
            </Text>
          </div>
          <Text size="small">
            Next invoice: <strong>{preview(prefix, next)}</strong>
          </Text>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="small" isLoading={saving} onClick={save}>Save</Button>
            {msg && <Text size="small" className={msg.ok ? "text-ui-fg-subtle" : "text-ui-fg-error"}>{msg.text}</Text>}
          </div>
          <Text size="xsmall" className="text-ui-fg-subtle">
            New orders get their number when they are placed. Orders placed before you saved this get the next number the first time
            their invoice is opened.
          </Text>
        </div>
      )}
    </Container>
  )
}

export default InvoiceSettingsPage
