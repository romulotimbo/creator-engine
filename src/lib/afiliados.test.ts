import { describe, it, expect } from "vitest"
import {
  ofertaDecisaoSchema,
  discoverySourceEnum,
  produtoAfiliadoSchema,
  produtoUpdateSchema,
  campanhaCreateSchema,
  campanhaUpdateSchema,
  PLATAFORMA_AFILIADO_VALUES,
} from "./afiliados"

const longUrl = `https://example.com/lp/${"x".repeat(80)}?aff=track&sub=1`

function produtoBase(overrides: Record<string, unknown> = {}) {
  return {
    slug: "produto-teste",
    nome: "Produto Teste",
    plataformaAfil: "BRAIP",
    ...overrides,
  }
}

describe("discoverySourceEnum", () => {
  it("aceita os valores mapeados", () => {
    for (const value of [
      "search_from",
      "network_direct",
      "glimpse",
      "keyword_planner",
      "indicacao",
      "flowspy",
      "outro",
    ]) {
      expect(discoverySourceEnum.parse(value)).toBe(value)
    }
  })

  it("aceita flowspy no schema de oferta", () => {
    const parsed = ofertaDecisaoSchema.parse({ nome: "Oferta Teste", discoverySource: "flowspy" })
    expect(parsed.discoverySource).toBe("flowspy")
  })

  it("rejeita valores não mapeados", () => {
    expect(() => discoverySourceEnum.parse("instagram_dm")).toThrow()
  })
})

describe("ofertaDecisaoSchema.discoverySource", () => {
  it("aceita discoverySource ausente (campo opcional)", () => {
    const parsed = ofertaDecisaoSchema.parse({ nome: "Oferta Teste" })
    expect(parsed.discoverySource).toBeUndefined()
  })

  it("aceita null explicitamente", () => {
    const parsed = ofertaDecisaoSchema.parse({ nome: "Oferta Teste", discoverySource: null })
    expect(parsed.discoverySource).toBeNull()
  })

  it("retorna erro de validação para valor não permitido", () => {
    expect(() => ofertaDecisaoSchema.parse({ nome: "Oferta Teste", discoverySource: "instagram_dm" })).toThrow()
  })
})

describe("plataformaAfil", () => {
  it("aceita redes novas do catálogo", () => {
    for (const plataforma of [
      "CLICKBANK", "BUYGOODS", "MAXWEB", "GROWMEDIA", "MEDIASCALERS",
      "GURUMEDIA", "DIGISTORE24", "SMARTADV", "CARTPANDA", "ADCOMBO",
    ]) {
      expect(produtoAfiliadoSchema.parse(produtoBase({ plataformaAfil: plataforma })).plataformaAfil).toBe(plataforma)
    }
  })

  it("rejeita rede desconhecida", () => {
    expect(() => produtoAfiliadoSchema.parse(produtoBase({ plataformaAfil: "REDE_FALSA" }))).toThrow()
  })

  it("mantém OUTRO e as redes originais", () => {
    expect(PLATAFORMA_AFILIADO_VALUES).toContain("BRAIP")
    expect(PLATAFORMA_AFILIADO_VALUES).toContain("OUTRO")
  })
})

describe("produtoAfiliadoSchema links e slug", () => {
  it("aceita URL de checkout e LP com mais de 50 caracteres", () => {
    expect(longUrl.length).toBeGreaterThan(50)
    const parsed = produtoAfiliadoSchema.parse(produtoBase({
      linkCheckout: longUrl,
      linkLanding: longUrl,
    }))
    expect(parsed.linkCheckout).toBe(longUrl)
    expect(parsed.linkLanding).toBe(longUrl)
  })

  it("converte URL vazia em null", () => {
    const parsed = produtoAfiliadoSchema.parse(produtoBase({
      linkCheckout: "",
      linkLanding: "   ",
    }))
    expect(parsed.linkCheckout).toBeNull()
    expect(parsed.linkLanding).toBeNull()
  })

  it("aceita slug de oferta real maior que 50 caracteres", () => {
    const slug = "advanced-amino-formula-60-revshare-high-aov-and-epcs"
    expect(slug.length).toBeGreaterThan(50)
    expect(produtoAfiliadoSchema.parse(produtoBase({ slug })).slug).toBe(slug)
    expect(produtoUpdateSchema.parse({ slug }).slug).toBe(slug)
  })

  it("rejeita slug com mais de 120 caracteres", () => {
    expect(() => produtoAfiliadoSchema.parse(produtoBase({ slug: "a".repeat(121) }))).toThrow()
  })

  it("rejeita URL com mais de 2048 caracteres", () => {
    expect(() => produtoAfiliadoSchema.parse(produtoBase({
      linkCheckout: `https://example.com/${"x".repeat(2048)}`,
    }))).toThrow()
  })

  it("produtoUpdateSchema também aceita URL longa", () => {
    const parsed = produtoUpdateSchema.parse({ linkLanding: longUrl })
    expect(parsed.linkLanding).toBe(longUrl)
  })
})

describe("campanha observacoes", () => {
  it("create/update aceitam texto e convertem vazio em null", () => {
    expect(campanhaCreateSchema.parse({
      nomeCampanhaGoogleAds: "US | TSL | keto",
      observacoes: "plano + copy",
    }).observacoes).toBe("plano + copy")
    expect(campanhaUpdateSchema.parse({ observacoes: "" }).observacoes).toBeNull()
    expect(campanhaUpdateSchema.parse({ observacoes: "   " }).observacoes).toBeNull()
    expect(campanhaUpdateSchema.parse({ observacoes: null }).observacoes).toBeNull()
  })
})
