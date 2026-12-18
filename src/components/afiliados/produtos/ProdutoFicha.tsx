"use client"

import { ofertaIdDoProduto, urlCampanha } from "@/lib/afiliados/urls"
import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { slugify } from "@/lib/utils"
import { apiUrl } from "@/lib/api-url"
import {
  PLATAFORMA_AFILIADO_LABELS,
  STATUS_PRODUTO_LABELS,
  STATUS_OPERACIONAL_LABELS,
  CONVERSION_POINT_LABELS,
  TIPO_PRODUTO_AFILIADO_LABELS,
} from "@/lib/afiliados"
import {
  Button, Input, Textarea, Select, Field, FormError,
} from "@/components/ui/primitives"
import { ObservacoesEditorModal, ObservacoesEntry } from "@/components/afiliados/observacoes-editor-modal"
import { AfiliadosMainNav } from "@/components/afiliados/afiliados-main-nav"

export type FichaProduto = {
  id: string
  slug: string
  nome: string
  plataformaAfil: string
  preco: number | null
  comissaoPercent: number | null
  comissaoValor: number | null
  linkCheckout: string | null
  linkLanding: string | null
  status: string
  statusOperacional: string | null
  observacoes: string | null
  ofertaDecisaoId: string | null
  ofertaDecisao?: { id: string; nome: string; vertical: string | null } | null
  conversionPoint: string | null
  tipoProduto: string | null
  scoreOrigem: number | null
  budgetTesteAlocado: number | null
  cpaAlvoBreakeven: number | null
  gastoTotalAcumulado: number | null
  receitaConfirmadaAcumulada: number | null
  roiReal: number | null
  domainUsed: string | null
  moeda: string | null
  criterioPausa: string | null
  criterioEscala: string | null
}

function money(v: number | null, moeda = "USD") {
  if (v == null) return "sem dado"
  try {
    return v.toLocaleString("pt-BR", { style: "currency", currency: moeda, minimumFractionDigits: 2 })
  } catch {
    return v.toFixed(2)
  }
}

function roiText(v: number | null) {
  if (v == null) return "sem dado"
  return `${(v * 100).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`
}

function num(v: number | null) {
  return v != null ? String(v) : ""
}

export default function ProdutoFicha({ produto }: { produto: FichaProduto | null }) {
  const router = useRouter()
  const [nome, setNome] = useState(produto?.nome ?? "")
  const [slug, setSlug] = useState(produto?.slug ?? "")
  const [slugTouched, setSlugTouched] = useState(!!produto)
  const [plataformaAfil, setPlat] = useState(produto?.plataformaAfil ?? "BRAIP")
  const [preco, setPreco] = useState(num(produto?.preco ?? null))
  const [comissaoPercent, setComissao] = useState(num(produto?.comissaoPercent ?? null))
  const [comissaoValor, setComissaoValor] = useState(num(produto?.comissaoValor ?? null))
  const [linkCheckout, setCheckout] = useState(produto?.linkCheckout ?? "")
  const [linkLanding, setLanding] = useState(produto?.linkLanding ?? "")
  const [status, setStatus] = useState(produto?.status ?? "ATIVO")
  const [statusOperacional, setStatusOp] = useState(produto?.statusOperacional ?? "")
  const [observacoes, setObs] = useState(produto?.observacoes ?? "")
  const [conversionPoint, setConversionPoint] = useState(produto?.conversionPoint ?? "")
  const [tipoProduto, setTipoProduto] = useState(produto?.tipoProduto ?? "")
  const [budget, setBudget] = useState(num(produto?.budgetTesteAlocado ?? null))
  const [criterioPausa, setCriterioPausa] = useState(produto?.criterioPausa ?? "")
  const [criterioEscala, setCriterioEscala] = useState(produto?.criterioEscala ?? "")
  const [domainUsed, setDomainUsed] = useState(produto?.domainUsed ?? "")
  const [moeda, setMoeda] = useState(produto?.moeda ?? "USD")
  const [campanhaNome, setCampanhaNome] = useState("")
  const [campanhaGeo, setCampanhaGeo] = useState("")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [obsOpen, setObsOpen] = useState(false)
  const [obsSaving, setObsSaving] = useState(false)
  const [obsError, setObsError] = useState<string | null>(null)
  const [baseline, setBaseline] = useState(() => JSON.stringify({
    nome: produto?.nome ?? "",
    slug: produto?.slug ?? "",
    plataformaAfil: produto?.plataformaAfil ?? "BRAIP",
    preco: num(produto?.preco ?? null),
    comissaoPercent: num(produto?.comissaoPercent ?? null),
    comissaoValor: num(produto?.comissaoValor ?? null),
    linkCheckout: produto?.linkCheckout ?? "",
    linkLanding: produto?.linkLanding ?? "",
    status: produto?.status ?? "ATIVO",
    statusOperacional: produto?.statusOperacional ?? "",
    observacoes: produto?.observacoes ?? "",
    conversionPoint: produto?.conversionPoint ?? "",
    tipoProduto: produto?.tipoProduto ?? "",
    budget: num(produto?.budgetTesteAlocado ?? null),
    criterioPausa: produto?.criterioPausa ?? "",
    criterioEscala: produto?.criterioEscala ?? "",
    domainUsed: produto?.domainUsed ?? "",
    moeda: produto?.moeda ?? "USD",
    campanhaNome: "",
    campanhaGeo: "",
  }))

  function fields() {
    return {
      nome, slug, plataformaAfil, preco, comissaoPercent, comissaoValor,
      linkCheckout, linkLanding, status, statusOperacional, observacoes,
      conversionPoint, tipoProduto, budget, criterioPausa, criterioEscala,
      domainUsed, moeda, campanhaNome, campanhaGeo,
    }
  }

  const snapshot = JSON.stringify(fields())
  const dirty = snapshot !== baseline

  useEffect(() => {
    document.getElementById("ficha-titulo")?.focus()
  }, [])

  useEffect(() => {
    function onLeave(e: BeforeUnloadEvent) {
      if (!dirty || saving) return
      e.preventDefault()
      e.returnValue = ""
    }
    window.addEventListener("beforeunload", onLeave)
    return () => window.removeEventListener("beforeunload", onLeave)
  }, [dirty, saving])

  function leave(e?: { preventDefault: () => void }) {
    if (saving) {
      e?.preventDefault()
      return
    }
    if (dirty && !window.confirm("Descartar alterações da ficha?")) {
      e?.preventDefault()
      return
    }
    if (!e) router.push("/afiliados/produtos")
  }

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (saving) return
    setSaving(true)
    setError(null)
    try {
      const payload = {
        nome, slug, plataformaAfil,
        preco: preco === "" ? null : Number(preco),
        comissaoPercent: comissaoPercent === "" ? null : Number(comissaoPercent),
        comissaoValor: comissaoValor === "" ? null : Number(comissaoValor),
        linkCheckout: linkCheckout || null,
        linkLanding: linkLanding || null,
        status,
        statusOperacional: statusOperacional || null,
        observacoes: observacoes || null,
        conversionPoint: conversionPoint || null,
        tipoProduto: tipoProduto || null,
        budgetTesteAlocado: budget === "" ? null : Number(budget),
        criterioPausa: criterioPausa || null,
        criterioEscala: criterioEscala || null,
        domainUsed: domainUsed || null,
        moeda: moeda || null,
      }
      const res = await fetch(
        produto ? apiUrl(`/api/produtos-afiliados/${produto.id}`) : apiUrl("/api/produtos-afiliados"),
        { method: produto ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) },
      )
      const b = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(typeof b.error === "string" ? b.error : "Não foi possível salvar. Confira os campos e tente de novo.")
      setBaseline(snapshot)
      if (!produto && typeof b.id === "string") router.push(`/afiliados/produtos/${b.id}`)
      else router.refresh()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Não foi possível salvar. Confira os campos e tente de novo.")
    } finally {
      setSaving(false)
    }
  }

  async function saveObservacoes(text: string | null) {
    setObsSaving(true)
    setObsError(null)
    try {
      const next = text || ""
      if (produto) {
        const res = await fetch(apiUrl(`/api/produtos-afiliados/${produto.id}`), {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ observacoes: text }),
        })
        const b = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(typeof b.error === "string" ? b.error : "Não foi possível salvar as observações. Tente de novo.")
        router.refresh()
      }
      setObs(next)
      setBaseline(JSON.stringify({ ...fields(), observacoes: next }))
      setObsOpen(false)
    } catch (err: unknown) {
      setObsError(err instanceof Error ? err.message : "Não foi possível salvar as observações. Tente de novo.")
    } finally {
      setObsSaving(false)
    }
  }

  async function addCampanha() {
    if (!produto || !campanhaNome.trim() || saving) return
    setSaving(true)
    setError(null)
    try {
      const res = await fetch(apiUrl(`/api/afiliados/produtos/${produto.id}/campanhas`), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nomeCampanhaGoogleAds: campanhaNome.trim(), geo: campanhaGeo || null }),
      })
      const b = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(typeof b.error === "string" ? b.error : "Não foi possível criar a campanha. Tente de novo.")
      if (typeof b.id !== "string") throw new Error("A campanha foi criada sem identificador. Abra a lista de campanhas para conferir.")
      setCampanhaNome("")
      setCampanhaGeo("")
      setBaseline(JSON.stringify({ ...fields(), campanhaNome: "", campanhaGeo: "" }))
      router.push(produto ? urlCampanha({ campanhaId: b.id, ofertaId: ofertaIdDoProduto(produto) }) : `/afiliados/campanhas/${b.id}`)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Não foi possível criar a campanha. Tente de novo.")
    } finally {
      setSaving(false)
    }
  }

  const titulo = nome.trim() || (produto ? "Produto" : "Novo produto")
  const moedaAtual = moeda || "USD"

  return (
    <div className="ce-ficha">
      <header className="ce-ficha-top">
        <Link href="/afiliados/produtos" className="ce-ficha-back" onClick={leave}>Catálogo</Link>
        <h1 id="ficha-titulo" tabIndex={-1}>{titulo}</h1>
        <p>
          {produto
            ? `${PLATAFORMA_AFILIADO_LABELS[plataformaAfil] || plataformaAfil} · ${STATUS_PRODUTO_LABELS[status] || status}`
            : "Novo produto no catálogo"}
        </p>
      </header>
      <AfiliadosMainNav />

      <form id="produto-ficha" onSubmit={save}>
        <h2 className="ce-ficha-section">Comercial</h2>
        <div className="ce-ficha-grid" data-cols="2">
          <Field label="Nome" htmlFor="ficha-nome">
            <Input id="ficha-nome" value={nome} onChange={(e) => { setNome(e.target.value); if (!slugTouched) setSlug(slugify(e.target.value)) }} required />
          </Field>
          <Field label="Slug" htmlFor="ficha-slug">
            <Input id="ficha-slug" value={slug} onChange={(e) => { setSlugTouched(true); setSlug(e.target.value) }} required />
          </Field>
        </div>
        <div className="ce-ficha-grid" data-cols="2">
          <Field label="Plataforma afiliada" htmlFor="ficha-rede">
            <Select id="ficha-rede" value={plataformaAfil} onChange={(e) => setPlat(e.target.value)}>
              {Object.entries(PLATAFORMA_AFILIADO_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
          </Field>
          <Field label="Status comercial" htmlFor="ficha-status">
            <Select id="ficha-status" value={status} onChange={(e) => setStatus(e.target.value)}>
              {Object.entries(STATUS_PRODUTO_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
          </Field>
        </div>
        <div className="ce-ficha-grid" data-cols="3">
          <Field label="Preço" htmlFor="ficha-preco">
            <Input id="ficha-preco" type="number" step="0.01" value={preco} onChange={(e) => setPreco(e.target.value)} />
          </Field>
          <Field label="Comissão %" htmlFor="ficha-comissao">
            <Input id="ficha-comissao" type="number" step="0.01" value={comissaoPercent} onChange={(e) => setComissao(e.target.value)} />
          </Field>
          <Field label="Comissão em valor" htmlFor="ficha-comissao-valor">
            <Input id="ficha-comissao-valor" type="number" step="0.01" value={comissaoValor} onChange={(e) => setComissaoValor(e.target.value)} />
          </Field>
        </div>

        <h2 className="ce-ficha-section">Operação</h2>
        {produto?.ofertaDecisaoId && (
          <p style={{ fontSize: 14, marginTop: 0, marginBottom: "var(--space-md)" }}>
            <Link href={`/afiliados/ofertas/${produto.ofertaDecisaoId}`}>Ficha da oferta (fases, SOPs, histórico)</Link>
            {produto.scoreOrigem != null && ` · score origem ${produto.scoreOrigem.toFixed(1)}`}
          </p>
        )}
        <div className="ce-ficha-grid" data-cols="3">
          <Field label="Ponto de conversão" htmlFor="ficha-conversao">
            <Select id="ficha-conversao" value={conversionPoint} onChange={(e) => setConversionPoint(e.target.value)}>
              <option value="">sem dado</option>
              {Object.entries(CONVERSION_POINT_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
          </Field>
          <Field label="Tipo" htmlFor="ficha-tipo">
            <Select id="ficha-tipo" value={tipoProduto} onChange={(e) => setTipoProduto(e.target.value)}>
              <option value="">sem dado</option>
              {Object.entries(TIPO_PRODUTO_AFILIADO_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
          </Field>
          <Field label="Status operacional legado" htmlFor="ficha-status-op">
            <Select id="ficha-status-op" value={statusOperacional} onChange={(e) => setStatusOp(e.target.value)} aria-describedby="status-legado-hint">
              <option value="">sem dado</option>
              {Object.entries(STATUS_OPERACIONAL_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
            <p id="status-legado-hint" className="ce-field-hint">
              Anotação antiga. A decisão de pausar ou escalar fica no status da campanha.
            </p>
          </Field>
        </div>
        <div className="ce-ficha-grid ce-ficha-moeda">
          <Field label="Moeda" htmlFor="ficha-moeda">
            <Input id="ficha-moeda" value={moeda} onChange={(e) => setMoeda(e.target.value)} maxLength={8} />
          </Field>
          <Field label="Domínio em uso" htmlFor="ficha-dominio">
            <Input id="ficha-dominio" value={domainUsed} onChange={(e) => setDomainUsed(e.target.value)} />
          </Field>
        </div>

        <h2 className="ce-ficha-section">Financeiro</h2>
        <div className="ce-ficha-grid ce-ficha-finance" data-cols="2">
          <Field label="Budget teste alocado" htmlFor="ficha-budget">
            <Input id="ficha-budget" type="number" step="0.01" value={budget} onChange={(e) => setBudget(e.target.value)} />
          </Field>
          {produto && (
            <div className="ce-ficha-leitura">
              <p>Somente leitura</p>
              <div className="ce-ficha-leitura-vals">
                <div><span>Gasto</span><strong>{money(produto.gastoTotalAcumulado, moedaAtual)}</strong></div>
                <div><span>Receita</span><strong>{money(produto.receitaConfirmadaAcumulada, moedaAtual)}</strong></div>
                <div><span>ROI</span><strong>{roiText(produto.roiReal)}</strong></div>
                <div><span>CPA alvo</span><strong>{money(produto.cpaAlvoBreakeven, moedaAtual)}</strong></div>
              </div>
            </div>
          )}
        </div>

        <h2 className="ce-ficha-section">Governança</h2>
        <div className="ce-ficha-grid" data-cols="2">
          <Field label="Critério de pausa" htmlFor="ficha-pausa">
            <Textarea id="ficha-pausa" value={criterioPausa} onChange={(e) => setCriterioPausa(e.target.value)} rows={2} />
          </Field>
          <Field label="Critério de escala" htmlFor="ficha-escala">
            <Textarea id="ficha-escala" value={criterioEscala} onChange={(e) => setCriterioEscala(e.target.value)} rows={2} />
          </Field>
        </div>
        <div style={{ marginBottom: "var(--space-md)" }}>
          <ObservacoesEntry
            label="Observações do produto"
            value={observacoes}
            onOpen={() => { setObsError(null); setObsOpen(true) }}
          />
        </div>
        <div className="ce-ficha-grid" data-cols="2">
          <Field label="Link checkout" htmlFor="ficha-checkout">
            <Input id="ficha-checkout" value={linkCheckout} onChange={(e) => setCheckout(e.target.value)} maxLength={2048} />
          </Field>
          <Field label="Link da landing" htmlFor="ficha-landing">
            <Input id="ficha-landing" value={linkLanding} onChange={(e) => setLanding(e.target.value)} maxLength={2048} />
          </Field>
        </div>
        {error && <FormError>{error}</FormError>}
      </form>

      {produto && (
        <section aria-labelledby="ficha-nova-campanha">
          <h2 id="ficha-nova-campanha" className="ce-ficha-section">Nova campanha</h2>
          <div className="ce-ficha-grid ce-ficha-campanha">
            <Input placeholder="Nome no Google Ads" aria-label="Nome da campanha no Google Ads" value={campanhaNome} onChange={(e) => setCampanhaNome(e.target.value)} />
            <Input placeholder="Geo" aria-label="Geo da campanha" value={campanhaGeo} onChange={(e) => setCampanhaGeo(e.target.value)} />
            <Button
              type="button"
              variant="ghost"
              onClick={addCampanha}
              disabled={saving || status !== "ATIVO" || !campanhaNome.trim()}
              title={status !== "ATIVO" ? "Campanha nova só em produto ativo" : undefined}
            >
              Criar campanha
            </Button>
          </div>
          {status !== "ATIVO" && (
            <p style={{ fontSize: 14, color: "var(--muted-foreground)", marginTop: 0 }}>
              Reative o produto para criar campanha. Reativar não religa campanhas pausadas.
            </p>
          )}
        </section>
      )}

      <div className="ce-ficha-save">
        <Button type="button" variant="ghost" onClick={() => leave()} disabled={saving}>Cancelar</Button>
        <Button type="submit" form="produto-ficha" disabled={saving}>{saving ? "Salvando…" : "Salvar"}</Button>
      </div>

      <ObservacoesEditorModal
        open={obsOpen}
        title="Observações do produto"
        value={observacoes}
        saving={obsSaving}
        error={obsError}
        onClose={() => !obsSaving && setObsOpen(false)}
        onSave={saveObservacoes}
      />
    </div>
  )
}
