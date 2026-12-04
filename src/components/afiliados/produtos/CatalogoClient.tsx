"use client"

import { Fragment, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { apiUrl } from "@/lib/api-url"
import {
  PLATAFORMA_AFILIADO_LABELS,
  STATUS_PRODUTO_LABELS,
  STATUS_OPERACIONAL_LABELS,
  CONVERSION_POINT_LABELS,
  TIPO_PRODUTO_AFILIADO_LABELS,
  PAPEL_CONTA_ADS_LABELS,
} from "@/lib/afiliados"
import { computeViabilidadeProduto } from "@/lib/afiliados/produto"
import {
  PageHeader, Button, Input, Select, Field, FormError, Surface, EmptyState, Badge,
} from "@/components/ui/primitives"
import { AfiliadosMainNav } from "@/components/afiliados/afiliados-main-nav"

type CampanhaResumo = {
  id: string
  nomeContaAds: string | null
  nomeCampanhaGoogleAds: string
  geo: string | null
  papelConta: string
  status: string
  motivoEncerramento?: string | null
  alertaOrcamentoEstourado?: boolean
  contaTrafego?: { id: string; nome: string; slug: string } | null
}

export type CatalogoProduto = {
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
  ltvEstimadoRebill: number | null
  scoreOrigem: number | null
  budgetTesteAlocado: number | null
  cpaAlvoBreakeven: number | null
  gastoTotalAcumulado: number | null
  receitaConfirmadaAcumulada: number | null
  roiReal: number | null
  cpaReal: number | null
  percentualBudgetConsumido: number | null
  alertaOrcamentoEstourado: boolean
  dataInicioTeste: string | null
  dataUltimaAtualizacaoDados: string | null
  nextReviewAt: string | null
  domainUsed: string | null
  domainReputation: string | null
  moeda: string | null
  criterioPausa: string | null
  criterioEscala: string | null
  campanhas?: CampanhaResumo[]
  _count?: { contas: number; vendas: number; campanhas: number }
}

type SortKey = "nome" | "roi" | "budget"

const COLUMNS = ["Nome", "Rede", "Preço", "Comissão", "CPA alvo", "CPA real", "Status", "ROI", "Campanhas", "Ações"] as const

function qty(n: number, singular: string, plural: string) {
  return `${n} ${n === 1 ? singular : plural}`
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

function comissaoText(p: CatalogoProduto) {
  const parts: string[] = []
  if (p.comissaoPercent != null) {
    parts.push(`${p.comissaoPercent.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`)
  }
  if (p.comissaoValor != null) parts.push(money(p.comissaoValor, p.moeda || "USD"))
  return parts.length ? parts.join(" · ") : "sem dado"
}

function dateText(iso: string | null) {
  if (!iso) return "sem dado"
  return new Date(iso).toLocaleDateString("pt-BR")
}

function textOrMissing(v: string | null | undefined) {
  return v?.trim() ? v : "sem dado"
}

function cmpDescNullLast(a: number | null, b: number | null) {
  if (a == null && b == null) return 0
  if (a == null) return 1
  if (b == null) return -1
  return b - a
}

function deleteFailure(status: number, body: { error?: unknown }) {
  if (status === 401) return "Sua sessão expirou. Entre de novo para excluir o produto."
  if (status === 404) return "Esse produto já não está no catálogo. Atualize a página."
  if (typeof body.error === "string" && body.error !== "Unauthorized" && body.error !== "Not found") return body.error
  return "Não foi possível excluir o produto. Tente de novo."
}

function campanhaCount(p: CatalogoProduto) {
  return p.campanhas?.length ?? p._count?.campanhas ?? 0
}

export default function CatalogoProdutosClient({ produtos: initial }: { produtos: CatalogoProduto[] }) {
  const router = useRouter()
  const [expanded, setExpanded] = useState<string | null>(null)
  const [query, setQuery] = useState("")
  const [statusFilter, setStatusFilter] = useState("")
  const [platFilter, setPlatFilter] = useState("")
  const [sortKey, setSortKey] = useState<SortKey>("nome")
  const [removingId, setRemovingId] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const filtersOn = query.trim() !== "" || statusFilter !== "" || platFilter !== "" || sortKey !== "nome"

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    const rows = initial.filter((p) => {
      if (statusFilter && p.status !== statusFilter) return false
      if (platFilter && p.plataformaAfil !== platFilter) return false
      if (!q) return true
      return p.nome.toLowerCase().includes(q) || p.slug.toLowerCase().includes(q)
    })
    return [...rows].sort((a, b) => {
      if (sortKey === "roi") return cmpDescNullLast(a.roiReal, b.roiReal) || a.nome.localeCompare(b.nome, "pt-BR")
      if (sortKey === "budget") return cmpDescNullLast(a.percentualBudgetConsumido, b.percentualBudgetConsumido) || a.nome.localeCompare(b.nome, "pt-BR")
      return a.nome.localeCompare(b.nome, "pt-BR")
    })
  }, [initial, query, statusFilter, platFilter, sortKey])

  const criteria = [
    query.trim() ? `busca “${query.trim()}”` : "",
    statusFilter ? `status ${STATUS_PRODUTO_LABELS[statusFilter] || statusFilter}` : "",
    platFilter ? `rede ${PLATAFORMA_AFILIADO_LABELS[platFilter] || platFilter}` : "",
    sortKey === "roi" ? "ordenados por ROI" : "",
    sortKey === "budget" ? "ordenados por budget consumido" : "",
  ].filter(Boolean).join(", ")

  function clearFilters() {
    setQuery("")
    setStatusFilter("")
    setPlatFilter("")
    setSortKey("nome")
  }

  async function remove(p: CatalogoProduto) {
    const n = campanhaCount(p)
    const efeito = n === 0
      ? "Não há campanha vinculada."
      : n === 1
        ? "A campanha vinculada também será apagada."
        : `As ${n} campanhas vinculadas também serão apagadas.`
    if (!confirm(`Excluir ${p.nome}? ${efeito}`)) return
    setRemovingId(p.id)
    setActionError(null)
    try {
      const res = await fetch(apiUrl(`/api/produtos-afiliados/${p.id}`), { method: "DELETE" })
      const b = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(deleteFailure(res.status, b))
      router.refresh()
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : "Não foi possível excluir o produto. Tente de novo.")
    } finally {
      setRemovingId(null)
    }
  }

  const description = initial.length === 0
    ? "Nenhum produto no catálogo"
    : visible.length === initial.length
      ? qty(initial.length, "produto", "produtos")
      : `${visible.length} de ${qty(initial.length, "produto", "produtos")}`

  return (
    <div>
      <PageHeader
        kicker="Afiliados"
        title="Catálogo de produtos"
        description={description}
        actions={<Link href="/afiliados/produtos/nova" className="ce-btn ce-btn-primary">+ Produto</Link>}
      />
      <AfiliadosMainNav />

      {actionError && <FormError>{actionError}</FormError>}

      {initial.length === 0 ? (
        <EmptyState>
          <p>Nenhum produto no catálogo.</p>
          <Link href="/afiliados/produtos/nova" className="ce-btn ce-btn-primary" style={{ marginTop: 12 }}>Criar o primeiro produto</Link>
        </EmptyState>
      ) : (
        <>
          <div className="ce-catalogo-toolbar">
            <Field label="Busca" htmlFor="catalogo-busca">
              <Input
                id="catalogo-busca"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Nome ou slug"
              />
            </Field>
            <Field label="Status" htmlFor="catalogo-status">
              <Select id="catalogo-status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <option value="">Todos</option>
                {Object.entries(STATUS_PRODUTO_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </Select>
            </Field>
            <Field label="Rede" htmlFor="catalogo-rede">
              <Select id="catalogo-rede" value={platFilter} onChange={(e) => setPlatFilter(e.target.value)}>
                <option value="">Todas</option>
                {Object.entries(PLATAFORMA_AFILIADO_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </Select>
            </Field>
            <Field label="Ordenar" htmlFor="catalogo-ordem">
              <Select id="catalogo-ordem" value={sortKey} onChange={(e) => setSortKey(e.target.value as SortKey)}>
                <option value="nome">Nome</option>
                <option value="roi">ROI, maior primeiro</option>
                <option value="budget">Budget consumido, maior primeiro</option>
              </Select>
            </Field>
            {filtersOn && (
              <Button type="button" variant="ghost" onClick={clearFilters}>Limpar</Button>
            )}
          </div>

          {visible.length === 0 ? (
            <EmptyState>
              <p>{`Nenhum produto com ${criteria}.`}</p>
              <Button type="button" variant="ghost" onClick={clearFilters} style={{ marginTop: 12 }}>Limpar filtros</Button>
            </EmptyState>
          ) : (
            <>
              <p className="ce-catalogo-scroll-hint">Role na horizontal para ver campanhas e ações.</p>
              <Surface className="ce-data-table ce-animate-in ce-catalogo-scroll">
                <table aria-label="Catálogo de produtos">
                  <thead>
                    <tr style={{ borderBottom: "1px solid var(--border)" }}>
                      {COLUMNS.map((h) => (
                        <th key={h} scope="col" style={{ padding: "8px 12px", textAlign: "left", color: "var(--muted-foreground)", fontSize: 13, fontWeight: 600 }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((p) => {
                      const n = campanhaCount(p)
                      const rowBg = p.alertaOrcamentoEstourado ? "color-mix(in oklch, var(--warning) 12%, var(--surface))" : "var(--surface)"
                      const expandedOpen = expanded === p.id
                      return (
                        <Fragment key={p.id}>
                          <tr style={{ borderBottom: "1px solid var(--border)", background: rowBg }}>
                            <td className="ce-catalogo-sticky" style={{ padding: "10px 12px", background: rowBg, maxWidth: "16rem" }}>
                              <div style={{ overflowWrap: "anywhere" }}>{p.nome}</div>
                              <div style={{ fontSize: 13, color: "var(--muted-foreground)", marginTop: 2 }}>
                                {p.ofertaDecisaoId ? (
                                  <Link href="/afiliados/radar" style={{ color: "var(--primary)" }}>Radar: {p.ofertaDecisao?.nome || "origem"}</Link>
                                ) : p.slug}
                              </div>
                              {p.alertaOrcamentoEstourado && <Badge variant="warning" style={{ marginTop: 6 }}>Orçamento estourado</Badge>}
                            </td>
                            <td style={{ padding: "10px 12px" }}>{PLATAFORMA_AFILIADO_LABELS[p.plataformaAfil] || p.plataformaAfil}</td>
                            <td className="ce-catalogo-num" style={{ padding: "10px 12px" }}>{money(p.preco, p.moeda || "USD")}</td>
                            <td className="ce-catalogo-num" style={{ padding: "10px 12px" }}>{comissaoText(p)}</td>
                            <td className="ce-catalogo-num" style={{ padding: "10px 12px" }}>{money(p.cpaAlvoBreakeven, p.moeda || "USD")}</td>
                            <td className="ce-catalogo-num" style={{ padding: "10px 12px" }}>{money(p.cpaReal, p.moeda || "USD")}</td>
                            <td style={{ padding: "10px 12px" }}><Badge variant="outline">{STATUS_PRODUTO_LABELS[p.status] || p.status}</Badge></td>
                            <td className="ce-catalogo-num" style={{ padding: "10px 12px" }}>{roiText(p.roiReal)}</td>
                            <td style={{ padding: "10px 12px" }}>
                              <button
                                type="button"
                                aria-expanded={expandedOpen}
                                aria-controls={`campanhas-${p.id}`}
                                onClick={() => setExpanded(expandedOpen ? null : p.id)}
                                style={{ background: "none", border: "none", color: "var(--primary)", cursor: "pointer", fontSize: 14, minHeight: 44, padding: "0 4px" }}
                              >
                                {qty(n, "campanha", "campanhas")}
                              </button>
                              {n > 0 && (
                                <div>
                                  <Link href={`/afiliados/produtos/${p.id}/comparativo`} style={{ color: "var(--primary)", fontSize: 13 }}>
                                    Comparar campanhas de {p.nome}
                                  </Link>
                                </div>
                              )}
                            </td>
                            <td style={{ padding: "10px 12px", textAlign: "right" }}>
                              <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", flexWrap: "wrap" }}>
                                <Link href={`/afiliados/produtos/${p.id}`} className="ce-btn ce-btn-ghost" aria-label={`Editar ${p.nome}`}>Editar</Link>
                                <Button
                                  variant="danger"
                                  onClick={() => remove(p)}
                                  aria-label={`Excluir ${p.nome}`}
                                  disabled={removingId === p.id}
                                >
                                  {removingId === p.id ? "Excluindo…" : "Excluir"}
                                </Button>
                              </div>
                            </td>
                          </tr>
                          {expandedOpen && (
                            <tr>
                              <td colSpan={COLUMNS.length} id={`campanhas-${p.id}`} style={{ padding: "12px 16px 16px", background: "var(--surface-raised)", fontSize: 13 }}>
                                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(12rem, 1fr))", gap: 12, marginBottom: 12 }}>
                                  <div>Conversão: {p.conversionPoint ? CONVERSION_POINT_LABELS[p.conversionPoint] || p.conversionPoint : "sem dado"}</div>
                                  <div>Viabilidade: <Viabilidade campanhas={p.campanhas ?? []} /></div>
                                  <div>Budget: {money(p.budgetTesteAlocado, p.moeda || "USD")}</div>
                                  <div>Gasto: {money(p.gastoTotalAcumulado, p.moeda || "USD")}</div>
                                  <div>Tipo: {p.tipoProduto ? TIPO_PRODUTO_AFILIADO_LABELS[p.tipoProduto] : "sem dado"}</div>
                                  <div>Score origem: {p.scoreOrigem != null ? p.scoreOrigem.toFixed(1) : "sem dado"}</div>
                                  <div>LTV: {money(p.ltvEstimadoRebill, p.moeda || "USD")}</div>
                                  <div>Receita: {money(p.receitaConfirmadaAcumulada, p.moeda || "USD")}</div>
                                  <div>Budget consumido: {p.percentualBudgetConsumido != null ? `${(p.percentualBudgetConsumido * 100).toFixed(0)}%` : "sem dado"}</div>
                                  <div>Início teste: {dateText(p.dataInicioTeste)}</div>
                                  <div>Dados atualizados: {dateText(p.dataUltimaAtualizacaoDados)}</div>
                                  <div>
                                    Domínio: {textOrMissing(p.domainUsed)}{" "}
                                    {p.domainReputation && p.domainReputation !== "ok" && (
                                      <Link href="/afiliados/radar"><Badge variant="warning">{p.domainReputation}</Badge></Link>
                                    )}
                                  </div>
                                  <div>Pausa: {textOrMissing(p.criterioPausa)}</div>
                                  <div>Escala: {textOrMissing(p.criterioEscala)}</div>
                                </div>
                                {n === 0 ? (
                                  <div style={{ color: "var(--muted-foreground)" }}>Nenhuma campanha. <Link href={`/afiliados/produtos/${p.id}`} style={{ color: "var(--primary)" }}>Abra a ficha para criar uma.</Link></div>
                                ) : (
                                  <table style={{ width: "max-content", maxWidth: "100%", borderCollapse: "collapse" }}>
                                    <thead>
                                      <tr style={{ color: "var(--muted-foreground)", textAlign: "left" }}>
                                        <th scope="col" style={{ padding: 4 }}>Campanha Ads</th>
                                        <th scope="col" style={{ padding: 4 }}>Conta</th>
                                        <th scope="col" style={{ padding: 4 }}>Geo</th>
                                        <th scope="col" style={{ padding: 4 }}>Papel</th>
                                        <th scope="col" style={{ padding: 4 }}>Status</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {(p.campanhas ?? []).map((c) => (
                                        <tr key={c.id}>
                                          <td style={{ padding: 4, maxWidth: "16rem", overflowWrap: "anywhere" }}>
                                            <Link href={`/afiliados/campanhas/${c.id}`} style={{ color: "var(--primary)" }}>
                                              {c.nomeCampanhaGoogleAds}
                                            </Link>
                                          </td>
                                          <td style={{ padding: 4 }}>{c.nomeContaAds || c.contaTrafego?.nome || "sem dado"}</td>
                                          <td style={{ padding: 4 }}>{c.geo || "sem dado"}</td>
                                          <td style={{ padding: 4 }}>{PAPEL_CONTA_ADS_LABELS[c.papelConta] || c.papelConta}</td>
                                          <td style={{ padding: 4 }}>
                                            {STATUS_OPERACIONAL_LABELS[c.status] || c.status}
                                            {c.alertaOrcamentoEstourado && <Badge variant="warning" style={{ marginLeft: 6 }}>estouro</Badge>}
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                )}
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      )
                    })}
                  </tbody>
                </table>
              </Surface>
            </>
          )}
        </>
      )}

    </div>
  )
}

function Viabilidade({ campanhas }: { campanhas: CampanhaResumo[] }) {
  const v = computeViabilidadeProduto(campanhas)
  const partes = Object.entries(v.porStatus).map(([status, n]) => `${n} ${STATUS_OPERACIONAL_LABELS[status] || status}`)
  if (!partes.length) return "sem dado"
  return (
    <>
      {partes.join(" · ")}
      {(v.falhaExecucao > 0 || v.falhaMercado > 0) && (
        <span style={{ color: "var(--muted-foreground)" }}>
          {" · "}
          {v.falhaExecucao > 0 && `${v.falhaExecucao} falha de execução`}
          {v.falhaExecucao > 0 && v.falhaMercado > 0 && " · "}
          {v.falhaMercado > 0 && `${v.falhaMercado} falha de mercado`}
        </span>
      )}
    </>
  )
}
