import { describe, it, expect } from "vitest"
import type { PrismaClient } from "@prisma/client"
import {
  cursorLeituraCampanha,
  instanteLeituraMaisRecente,
  leituraAvancou,
  silenciarItemCampanhaComoAdiar,
  sincronizarItemRegraCampanha,
  aplicarSilencioSopCampanha,
} from "./fila-ciclo"
import { despertarFilaAdiada } from "./fila"

type Item = {
  id: string
  tipoAlvo: string
  alvoId: string
  regra: string
  prioridade: string
  resumo: string
  status: string
  leituraCursor: Date | null
  adiadoAte: Date | null
  episodioEncerradoEm: Date | null
  resolvidoEm: Date | null
}

function banco(opts?: { snapshotAt?: Date | null; vendaAt?: Date | null }) {
  const itens: Item[] = []
  let nextId = 1
  const leitura = {
    snapshotAt: opts?.snapshotAt ?? new Date("2026-12-20T10:00:00Z"),
    vendaAt: opts?.vendaAt ?? null,
  }
  const client = {
    campanhaSnapshot: {
      findFirst: async () => (leitura.snapshotAt ? { updatedAt: leitura.snapshotAt } : null),
    },
    vendaAfiliado: {
      findFirst: async () => (leitura.vendaAt ? { updatedAt: leitura.vendaAt } : null),
    },
    itemFila: {
      findFirst: async ({
        where,
      }: {
        where: {
          regra?: string
          tipoAlvo?: string
          alvoId?: string
          status?: string | { notIn: string[] }
          episodioEncerradoEm?: null
        }
      }) =>
        itens.find((i) => {
          if (where.regra && i.regra !== where.regra) return false
          if (where.tipoAlvo && i.tipoAlvo !== where.tipoAlvo) return false
          if (where.alvoId && i.alvoId !== where.alvoId) return false
          if (typeof where.status === "string" && i.status !== where.status) return false
          if (where.status && typeof where.status === "object" && where.status.notIn.includes(i.status)) return false
          if (where.episodioEncerradoEm === null && i.episodioEncerradoEm != null) return false
          return true
        }) ?? null,
      findMany: async ({
        where,
      }: {
        where: { tipoAlvo: string; alvoId: string; status: { in: string[] } }
      }) => itens.filter((i) => i.tipoAlvo === where.tipoAlvo && i.alvoId === where.alvoId && where.status.in.includes(i.status)),
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const item: Item = {
          id: `i${nextId++}`,
          status: "ABERTO",
          leituraCursor: null,
          adiadoAte: null,
          episodioEncerradoEm: null,
          resolvidoEm: null,
          tipoAlvo: "CAMPANHA",
          alvoId: "c1",
          regra: "",
          prioridade: "ALTA",
          resumo: "",
          ...(data as Partial<Item>),
        }
        itens.push(item)
        return item
      },
      update: async ({ where: { id }, data }: { where: { id: string }; data: Partial<Item> }) => {
        const item = itens.find((i) => i.id === id)
        if (item) Object.assign(item, data)
        return item
      },
      updateMany: async ({
        where,
        data,
      }: {
        where: {
          tipoAlvo?: string
          alvoId?: string
          regra?: string
          status: string | { in: string[] }
        }
        data: Partial<Item>
      }) => {
        for (const item of itens) {
          if (where.tipoAlvo && item.tipoAlvo !== where.tipoAlvo) continue
          if (where.alvoId && item.alvoId !== where.alvoId) continue
          if (where.regra && item.regra !== where.regra) continue
          if (typeof where.status === "string" && item.status !== where.status) continue
          if (typeof where.status === "object" && !where.status.in.includes(item.status)) continue
          Object.assign(item, data)
        }
      },
    },
  }
  return { client: client as unknown as PrismaClient, itens, leitura }
}

const teto = {
  campanhaId: "c1",
  regra: "teste.tetoComissao",
  prioridade: "ALTA" as const,
  resumo: "Teto sem venda",
}

describe("cursor de leitura", () => {
  it("usa o instante mais recente entre snapshot e venda", () => {
    const snap = new Date("2026-12-20T10:00:00Z")
    const venda = new Date("2026-12-20T12:00:00Z")
    expect(instanteLeituraMaisRecente(snap, venda)).toEqual(venda)
    expect(instanteLeituraMaisRecente(venda, snap)).toEqual(venda)
    expect(instanteLeituraMaisRecente(snap, null)).toEqual(snap)
  })

  it("snapshot, Sem alteração e venda avançam o cursor; reler sem escrita não avança", async () => {
    const { client, leitura } = banco({ snapshotAt: new Date("2026-12-20T10:00:00Z") })
    const primeiro = await cursorLeituraCampanha(client, "c1")
    const refresh = await cursorLeituraCampanha(client, "c1")
    expect(refresh?.getTime()).toBe(primeiro?.getTime())

    leitura.snapshotAt = new Date("2026-12-20T11:00:00Z")
    const depoisSnapshot = await cursorLeituraCampanha(client, "c1")
    expect(depoisSnapshot!.getTime()).toBeGreaterThan(primeiro!.getTime())

    leitura.vendaAt = new Date("2026-12-20T12:00:00Z")
    const depoisVenda = await cursorLeituraCampanha(client, "c1")
    expect(depoisVenda!.getTime()).toBeGreaterThan(depoisSnapshot!.getTime())
    expect(leituraAvancou(depoisVenda, primeiro)).toBe(true)
    expect(leituraAvancou(primeiro, primeiro)).toBe(false)
  })
})

describe("Dispensar e Adiar de campanha", () => {
  it("refresh após dispensar teto sem venda não recria o item", async () => {
    const { client, itens } = banco()
    await sincronizarItemRegraCampanha(client, { ...teto, condicao: true })
    itens[0].status = "DISPENSADO"
    itens[0].resolvidoEm = new Date()
    await sincronizarItemRegraCampanha(client, { ...teto, condicao: true })
    expect(itens.filter((i) => i.status === "ABERTO")).toHaveLength(0)
    expect(itens).toHaveLength(1)
  })

  it("condição falsa e depois verdadeira cria item novo após dispensar", async () => {
    const { client, itens } = banco()
    await sincronizarItemRegraCampanha(client, { ...teto, condicao: true })
    itens[0].status = "DISPENSADO"
    itens[0].resolvidoEm = new Date()
    await sincronizarItemRegraCampanha(client, { ...teto, condicao: false })
    expect(itens[0].episodioEncerradoEm).toBeTruthy()
    await sincronizarItemRegraCampanha(client, { ...teto, condicao: true })
    expect(itens.filter((i) => i.status === "ABERTO")).toHaveLength(1)
    expect(itens).toHaveLength(2)
  })

  it("Adiar de campanha grava cursor, sem 48h, e some até a próxima leitura", async () => {
    const { client, itens, leitura } = banco()
    await sincronizarItemRegraCampanha(client, { ...teto, condicao: true })
    await silenciarItemCampanhaComoAdiar(client, itens[0])
    expect(itens[0].status).toBe("ADIADO")
    expect(itens[0].adiadoAte).toBeNull()
    expect(itens[0].leituraCursor?.toISOString()).toBe("2026-12-20T10:00:00.000Z")

    await sincronizarItemRegraCampanha(client, { ...teto, condicao: true })
    expect(itens[0].status).toBe("ADIADO")

    leitura.snapshotAt = new Date("2026-12-21T10:00:00Z")
    await sincronizarItemRegraCampanha(client, { ...teto, condicao: true })
    expect(itens[0].status).toBe("ABERTO")
    expect(itens[0].id).toBe("i1")
  })

  it("leitura posterior com condição falsa expira o adiado", async () => {
    const { client, itens, leitura } = banco()
    await sincronizarItemRegraCampanha(client, { ...teto, condicao: true })
    await silenciarItemCampanhaComoAdiar(client, itens[0])
    leitura.vendaAt = new Date("2026-12-21T08:00:00Z")
    await sincronizarItemRegraCampanha(client, { ...teto, condicao: false })
    expect(itens[0].status).toBe("EXPIRADO")
  })

  it("ajuste de CPA sozinho não devolve item adiado de sem tração", async () => {
    const { client, itens } = banco()
    await sincronizarItemRegraCampanha(client, {
      campanhaId: "c1",
      regra: "teste.semTracao",
      condicao: true,
      prioridade: "MEDIA",
      resumo: "Sem tração",
    })
    await silenciarItemCampanhaComoAdiar(client, itens[0])
    await sincronizarItemRegraCampanha(client, {
      campanhaId: "c1",
      regra: "teste.semTracao",
      condicao: true,
      prioridade: "MEDIA",
      resumo: "Sem tração",
    })
    expect(itens[0].status).toBe("ADIADO")
  })

  it("snapshot seguinte ainda sem tração devolve o item depois de Adiar", async () => {
    const { client, itens, leitura } = banco()
    await sincronizarItemRegraCampanha(client, {
      campanhaId: "c1",
      regra: "teste.semTracao",
      condicao: true,
      prioridade: "MEDIA",
      resumo: "Sem tração",
    })
    await silenciarItemCampanhaComoAdiar(client, itens[0])
    leitura.snapshotAt = new Date("2026-12-21T07:00:00Z")
    await sincronizarItemRegraCampanha(client, {
      campanhaId: "c1",
      regra: "teste.semTracao",
      condicao: true,
      prioridade: "MEDIA",
      resumo: "Sem tração",
    })
    expect(itens[0].status).toBe("ABERTO")
  })
})

describe("SOP concluído", () => {
  it("SOP 5 concluído some até a próxima leitura", async () => {
    const { client, itens, leitura } = banco()
    await sincronizarItemRegraCampanha(client, {
      campanhaId: "c1",
      regra: "teste.semTracao",
      condicao: true,
      prioridade: "MEDIA",
      resumo: "Sem tração",
    })
    const n = await aplicarSilencioSopCampanha(client, {
      sopId: "sop5",
      campanhaId: "c1",
      gatilho: "regra:teste.semTracao",
    })
    expect(n).toBe(1)
    expect(itens[0].status).toBe("ADIADO")
    await sincronizarItemRegraCampanha(client, {
      campanhaId: "c1",
      regra: "teste.semTracao",
      condicao: true,
      prioridade: "MEDIA",
      resumo: "Sem tração",
    })
    expect(itens[0].status).toBe("ADIADO")
    leitura.snapshotAt = new Date("2026-12-21T07:00:00Z")
    await sincronizarItemRegraCampanha(client, {
      campanhaId: "c1",
      regra: "teste.semTracao",
      condicao: true,
      prioridade: "MEDIA",
      resumo: "Sem tração",
    })
    expect(itens[0].status).toBe("ABERTO")
  })

  it("SOP alheio à regra não cala o item", async () => {
    const { client, itens } = banco()
    await sincronizarItemRegraCampanha(client, {
      campanhaId: "c1",
      regra: "teste.semTracao",
      condicao: true,
      prioridade: "MEDIA",
      resumo: "Sem tração",
    })
    const n = await aplicarSilencioSopCampanha(client, {
      sopId: "sop9",
      campanhaId: "c1",
      gatilho: "regra:teste.tetoComissao",
    })
    expect(n).toBe(0)
    expect(itens[0].status).toBe("ABERTO")
  })
})

describe("Radar continua 48h", () => {
  it("despertar não promove ADIADO de campanha e promove oferta vencida", async () => {
    const rows = [
      { id: "radar", status: "ADIADO", tipoAlvo: "OFERTA", adiadoAte: new Date("2026-12-15T14:00:00Z") },
      { id: "camp", status: "ADIADO", tipoAlvo: "CAMPANHA", adiadoAte: null as Date | null },
    ]
    await despertarFilaAdiada(
      {
        itemFila: {
          updateMany: async ({ where, data }: { where: { status: string; tipoAlvo: string; OR: Array<{ adiadoAte: null } | { adiadoAte: { lte: Date } }> }; data: { status: string; adiadoAte: null } }) => {
            for (const row of rows) {
              if (row.status !== where.status || row.tipoAlvo !== where.tipoAlvo) continue
              const venceu = where.OR.some((clause) =>
                clause.adiadoAte === null ? row.adiadoAte == null : row.adiadoAte != null && row.adiadoAte.getTime() <= clause.adiadoAte.lte.getTime(),
              )
              if (venceu) {
                row.status = data.status
                row.adiadoAte = data.adiadoAte
              }
            }
          },
        },
      },
      new Date("2026-12-15T15:00:00Z"),
    )
    expect(rows.find((r) => r.id === "radar")?.status).toBe("ABERTO")
    expect(rows.find((r) => r.id === "camp")?.status).toBe("ADIADO")
  })
})
