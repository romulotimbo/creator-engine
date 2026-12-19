import { describe, it, expect } from "vitest"
import {
  campanhaNovaAte7d,
  nomeExibido,
  revisaoVencida,
  seloUltimaEdicao,
  statusEntregaCampanha,
} from "./painel-hoje"

describe("revisão e nome curto", () => {
  const agora = new Date("2026-12-19T12:00:00Z")

  it("contador 2 e linha vencida — nextReviewAt ausente não conta", () => {
    const unidades = [
      { nextReviewAt: new Date("2026-12-01T00:00:00Z") },
      { nextReviewAt: new Date("2026-12-10T00:00:00Z") },
      { nextReviewAt: null },
    ]
    const vencidas = unidades.filter((u) => revisaoVencida(u.nextReviewAt, agora))
    expect(vencidas).toHaveLength(2)
    expect(revisaoVencida(null, agora)).toBe(false)
  })

  it("nome curto vazio cai no nome bruto", () => {
    expect(nomeExibido("Pineal XT", "Pineal XT Official MEGA")).toBe("Pineal XT")
    expect(nomeExibido("  ", "Nome bruto")).toBe("Nome bruto")
    expect(nomeExibido(null, "Nome bruto")).toBe("Nome bruto")
  })
})

describe("status de entrega", () => {
  const agora = new Date("2026-12-19T12:00:00Z")
  const base = {
    adsPrimaryStatus: "ELIGIBLE" as string | null,
    adsAdCompliance: null as unknown,
    complianceColetado: true,
    dataInicio: new Date("2026-12-18T00:00:00Z"),
    createdAt: new Date("2026-12-18T00:00:00Z"),
    agora,
    atividadeAtrasada: false,
    diasSemMetrica: 0,
  }

  it("campanha nova sem snapshot é SEM LEITURA", () => {
    expect(statusEntregaCampanha({ ...base, snapshots: [] })).toBe("SEM LEITURA")
  })

  it("zero impressões com coleta em dia", () => {
    expect(
      statusEntregaCampanha({
        ...base,
        snapshots: [{ dataSnapshot: new Date("2026-12-18T00:00:00Z"), impressoes: 0 }],
      }),
    ).toBe("0 IMPRESSÕES · 1d")
  })

  it("LIMITED vira anúncio limitado", () => {
    expect(
      statusEntregaCampanha({
        ...base,
        adsPrimaryStatus: "LIMITED",
        snapshots: [{ dataSnapshot: new Date("2026-12-18T00:00:00Z"), impressoes: 10 }],
      }),
    ).toBe("ANÚNCIO LIMITADO/REPROVADO")
  })
})

describe("selo 24h", () => {
  const agora = new Date("2026-12-19T12:00:00Z")
  it("Não coletado sem change_event", () => {
    expect(seloUltimaEdicao({ changeColetado: false, ultimoChangeAt: agora, agora })).toBe("Não coletado")
  })
  it("há 6h", () => {
    expect(
      seloUltimaEdicao({
        changeColetado: true,
        ultimoChangeAt: new Date("2026-12-19T06:00:00Z"),
        agora,
      }),
    ).toBe("Última edição: há 6h")
  })
  it("selo 7D nos primeiros 7 dias", () => {
    expect(campanhaNovaAte7d(new Date("2026-12-15T00:00:00Z"), new Date("2026-12-15T00:00:00Z"), agora)).toBe(true)
  })
})
