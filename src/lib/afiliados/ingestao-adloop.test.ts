import { describe, it, expect } from "vitest"
import { parseAdloopSnapshot, eventIdDoChange } from "./ingestao-adloop"
import fixture from "./fixtures/adloop-snapshot-1.0.0.json"
import fixtureIndices from "./fixtures/adloop-snapshot-1.0.0-indices.json"

describe("parseAdloopSnapshot", () => {
  it("aceita o contrato 1.0.0 da fixture", () => {
    const r = parseAdloopSnapshot(fixture)
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.payload.run_id).toContain("n8n_adloop")
      expect(r.payload.campaigns[0].daily_metrics[0].checkout_conversions).toBeNull()
    }
  })

  it("rejeita schema_version desconhecida", () => {
    const r = parseAdloopSnapshot({ ...fixture, schema_version: "2.0.0" })
    expect(r.ok).toBe(false)
  })

  it("rejeita conta sem currency_code", () => {
    const accounts = fixture.accounts.map((a, i) => (i === 0 ? { ...a, currency_code: undefined } : a))
    const r = parseAdloopSnapshot({ ...fixture, accounts })
    expect(r.ok).toBe(false)
  })

  it("aceita fixture com os quatro eixos", () => {
    const r = parseAdloopSnapshot(fixtureIndices)
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.payload.campaigns[0].keywords?.[0].text).toBe("keto gummies")
      expect(r.payload.campaigns[0].devices?.[0].device).toBe("MOBILE")
      expect(r.payload.campaigns[0].locations?.[0].name).toBe("United States")
      expect(r.payload.campaigns[0].audiences).toHaveLength(2)
    }
  })

  it("keyword sem match_type falha", () => {
    const campaigns = fixtureIndices.campaigns.map((c, i) =>
      i === 0
        ? {
            ...c,
            keywords: [{ ...c.keywords[0], match_type: undefined }],
          }
        : c,
    )
    const r = parseAdloopSnapshot({ ...fixtureIndices, campaigns })
    expect(r.ok).toBe(false)
  })
})

describe("eventIdDoChange", () => {
  it("usa event_id quando veio", () => {
    expect(
      eventIdDoChange("1", "2", {
        event_id: "evt_20261219_001",
        changed_at: "2026-12-19T04:15:10Z",
        changed_fields: [],
      }),
    ).toBe("evt_20261219_001")
  })

  it("hash determinístico sem event_id", () => {
    const change = {
      event_id: null,
      changed_at: "2026-12-19T04:15:10Z",
      resource_type: "CAMPAIGN_BUDGET",
      operation: "UPDATE",
      changed_fields: ["amount_micros"],
      old_value: "1",
      new_value: "2",
    }
    expect(eventIdDoChange("1", "2", change)).toBe(eventIdDoChange("1", "2", change))
    expect(eventIdDoChange("1", "2", change).startsWith("hash_")).toBe(true)
  })
})
