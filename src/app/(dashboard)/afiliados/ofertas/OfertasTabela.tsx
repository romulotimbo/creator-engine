"use client"

import Link from "next/link"
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react"
import { ArrowDown, ArrowUp, ArrowUpDown, Columns3, Search } from "lucide-react"
import type { GrupoOferta, LinhaOferta } from "@/lib/afiliados/ofertas"
import { FASE_OFERTA_LABELS, FASES_OFERTA } from "@/lib/afiliados/oferta-fase"
import { PLATAFORMA_AFILIADO_LABELS } from "@/lib/afiliados"
import { Badge, Surface, EmptyState } from "@/components/ui/primitives"
import { usd, pct, corRoi, dataPainel } from "@/components/afiliados/painel-format"

/**
 * Tabela de Ofertas (client): busca, ordenação por coluna e seleção de colunas.
 * As colunas visíveis ficam no localStorage por grupo (Novas/Ativas/Paradas/Todas),
 * porque cada grupo pede leitura diferente (Radar × retorno).
 */

type Valor = number | string | null
type Coluna = {
  id: string
  label: string
  numerica?: boolean
  valor: (o: LinhaOferta) => Valor
  render?: (o: LinhaOferta) => React.ReactNode
}

const ORDEM_FASE = new Map(FASES_OFERTA.map((f, i) => [f, i]))
const hoje = () => new Date().toISOString().slice(0, 10)

const COLUNAS: Coluna[] = [
  {
    id: "fase",
    label: "Fase",
    valor: (o) => ORDEM_FASE.get(o.fase) ?? null,
    render: (o) => (
      <Badge variant={o.fase === "ESCALA" ? "default" : o.fase === "TESTE" ? "secondary" : "outline"}>
        {FASE_OFERTA_LABELS[o.fase]}
      </Badge>
    ),
  },
  {
    id: "plataformas",
    label: "Rede",
    valor: (o) => o.plataformas.join(", ") || null,
    render: (o) => o.plataformas.map((p) => PLATAFORMA_AFILIADO_LABELS[p] ?? p).join(", ") || "—",
  },
  { id: "vertical", label: "Vertical", valor: (o) => o.vertical },
  { id: "geo", label: "Geo prioritário", valor: (o) => o.geoPrioritario },
  { id: "score", label: "Score", numerica: true, valor: (o) => o.score, render: (o) => (o.score != null ? o.score.toFixed(0) : "—") },
  { id: "completude", label: "Completude", valor: (o) => o.completudeDados },
  { id: "comissao", label: "Comissão", numerica: true, valor: (o) => o.comissaoValor, render: (o) => usd(o.comissaoValor) },
  { id: "epc", label: "EPC rede", numerica: true, valor: (o) => o.epcRede, render: (o) => usd(o.epcRede) },
  { id: "cpc", label: "CPC médio", numerica: true, valor: (o) => o.cpcMedioEsperado, render: (o) => usd(o.cpcMedioEsperado) },
  {
    id: "volume",
    label: "Volume/mês",
    numerica: true,
    valor: (o) => o.volumeBuscaMensal,
    render: (o) => o.volumeBuscaMensal?.toLocaleString("pt-BR") ?? "—",
  },
  {
    id: "t30",
    label: "Tendência 30d",
    numerica: true,
    valor: (o) => o.tendenciaTrafego30d,
    render: (o) =>
      o.tendenciaTrafego30d != null ? (
        <span style={{ color: o.tendenciaTrafego30d >= 0 ? "var(--success)" : "var(--danger)" }}>
          {o.tendenciaTrafego30d > 0 ? "+" : ""}
          {o.tendenciaTrafego30d.toFixed(0)}%
        </span>
      ) : (
        "—"
      ),
  },
  {
    id: "brand",
    label: "Marca permitida",
    valor: (o) => (o.brandBiddingPermitido == null ? null : o.brandBiddingPermitido ? "Sim" : "Não"),
  },
  { id: "breakeven", label: "CPA breakeven", numerica: true, valor: (o) => o.cpaAlvoBreakeven, render: (o) => usd(o.cpaAlvoBreakeven) },
  { id: "budget", label: "Budget de teste", numerica: true, valor: (o) => o.budgetTesteAlocado, render: (o) => usd(o.budgetTesteAlocado) },
  {
    id: "revisao",
    label: "Revisão",
    valor: (o) => o.nextReviewAt,
    render: (o) =>
      o.nextReviewAt ? (o.nextReviewAt.slice(0, 10) <= hoje() ? <Badge variant="warning">vencida</Badge> : dataPainel(o.nextReviewAt)) : "—",
  },
  {
    id: "campanhas",
    label: "Campanhas no ar",
    numerica: true,
    valor: (o) => o.campanhasNoAr,
    render: (o) => `${o.campanhasNoAr}/${o.campanhasTotal}`,
  },
  {
    id: "pausa",
    label: "Pausa",
    valor: (o) => o.pausaOrigem,
    render: (o) => (o.pausaOrigem === "AUTOMATICA" ? "Automática" : o.pausaOrigem === "MANUAL" ? "Manual" : "—"),
  },
  { id: "gasto", label: "Gasto total", numerica: true, valor: (o) => o.gastoTotal, render: (o) => usd(o.gastoTotal) },
  { id: "comissaoAprovada", label: "Comissão aprovada", numerica: true, valor: (o) => o.comissaoAprovada, render: (o) => usd(o.comissaoAprovada) },
  {
    id: "roi",
    label: "ROI confirmado",
    numerica: true,
    valor: (o) => o.roiReal,
    render: (o) => <span style={{ color: corRoi(o.roiReal), fontWeight: 600 }}>{pct(o.roiReal)}</span>,
  },
  {
    id: "decisoes",
    label: "Decisões",
    numerica: true,
    valor: (o) => o.decisoesPendentes,
    render: (o) => (o.decisoesPendentes > 0 ? <Badge variant="warning">{o.decisoesPendentes}</Badge> : "—"),
  },
  { id: "criada", label: "Criada em", valor: (o) => o.criadaEm, render: (o) => dataPainel(o.criadaEm) },
]

const PADRAO_POR_GRUPO: Record<GrupoOferta, string[]> = {
  novas: ["fase", "plataformas", "score", "comissao", "cpc", "volume", "t30", "revisao"],
  ativas: ["fase", "campanhas", "gasto", "comissaoAprovada", "roi", "decisoes"],
  paradas: ["fase", "pausa", "gasto", "comissaoAprovada", "roi", "decisoes"],
  todas: ["fase", "plataformas", "score", "comissao", "gasto", "roi", "decisoes"],
}

const EVENTO = "ce-ofertas-colunas"
const chave = (g: GrupoOferta) => `ce.ofertas.colunas.${g}`

function useColunasSalvas(grupo: GrupoOferta): string[] {
  const raw = useSyncExternalStore(
    (cb) => {
      window.addEventListener(EVENTO, cb)
      window.addEventListener("storage", cb)
      return () => {
        window.removeEventListener(EVENTO, cb)
        window.removeEventListener("storage", cb)
      }
    },
    () => localStorage.getItem(chave(grupo)),
    () => null,
  )
  return useMemo(() => {
    if (!raw) return PADRAO_POR_GRUPO[grupo]
    try {
      const ids = JSON.parse(raw) as unknown
      return Array.isArray(ids) ? ids.filter((id): id is string => COLUNAS.some((c) => c.id === id)) : PADRAO_POR_GRUPO[grupo]
    } catch {
      return PADRAO_POR_GRUPO[grupo]
    }
  }, [raw, grupo])
}

function salvarColunas(grupo: GrupoOferta, ids: string[] | null) {
  if (ids) localStorage.setItem(chave(grupo), JSON.stringify(ids))
  else localStorage.removeItem(chave(grupo))
  window.dispatchEvent(new Event(EVENTO))
}

function comparar(a: Valor, b: Valor, asc: boolean): number {
  if (a == null && b == null) return 0
  if (a == null) return 1 // vazios sempre no fim
  if (b == null) return -1
  const r = typeof a === "number" && typeof b === "number" ? a - b : String(a).localeCompare(String(b), "pt-BR")
  return asc ? r : -r
}

type Ordem = { id: string; asc: boolean } | null

function Seta({ id, ordem }: { id: string; ordem: Ordem }) {
  if (ordem?.id !== id) return <ArrowUpDown size={12} aria-hidden style={{ opacity: 0.4 }} />
  return ordem.asc ? <ArrowUp size={12} aria-hidden /> : <ArrowDown size={12} aria-hidden />
}

function Cabecalho({
  id,
  label,
  numerica,
  ordem,
  onOrdenar,
}: {
  id: string
  label: string
  numerica?: boolean
  ordem: Ordem
  onOrdenar: () => void
}) {
  const ativa = ordem?.id === id
  return (
    <th scope="col" data-num={numerica ? "true" : undefined} aria-sort={ativa ? (ordem.asc ? "ascending" : "descending") : "none"}>
      <button type="button" className="ce-ofertas-sort" onClick={onOrdenar}>
        {label} <Seta id={id} ordem={ordem} />
      </button>
    </th>
  )
}

export function OfertasTabela({
  grupo,
  linhas,
  filtros,
}: {
  grupo: GrupoOferta
  linhas: LinhaOferta[]
  /** Filtro de fase (links do servidor), na mesma linha da busca. */
  filtros?: React.ReactNode
}) {
  const visiveis = useColunasSalvas(grupo)
  const [busca, setBusca] = useState("")
  const [ordem, setOrdem] = useState<Ordem>(null)
  const [mostrarColunas, setMostrarColunas] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!mostrarColunas) return
    function fecharFora(e: PointerEvent) {
      if (!menuRef.current?.contains(e.target as Node)) setMostrarColunas(false)
    }
    function fecharEsc(e: KeyboardEvent) {
      if (e.key !== "Escape") return
      setMostrarColunas(false)
      menuRef.current?.querySelector<HTMLButtonElement>("button[aria-expanded]")?.focus()
    }
    document.addEventListener("pointerdown", fecharFora)
    document.addEventListener("keydown", fecharEsc)
    return () => {
      document.removeEventListener("pointerdown", fecharFora)
      document.removeEventListener("keydown", fecharEsc)
    }
  }, [mostrarColunas])

  const colunas = COLUNAS.filter((c) => visiveis.includes(c.id))

  const filtradas = useMemo(() => {
    const q = busca.trim().toLowerCase()
    const base = q
      ? linhas.filter((o) =>
          [o.nome, o.vertical, o.geoPrioritario, ...o.plataformas.map((p) => PLATAFORMA_AFILIADO_LABELS[p] ?? p)]
            .filter(Boolean)
            .some((t) => String(t).toLowerCase().includes(q)),
        )
      : linhas
    if (!ordem) return base // ordem padrão do servidor
    const col = ordem.id === "nome" ? null : COLUNAS.find((c) => c.id === ordem.id)
    const valor = col ? col.valor : (o: LinhaOferta) => o.nome
    return [...base].sort((a, b) => comparar(valor(a), valor(b), ordem.asc))
  }, [linhas, busca, ordem])

  function alternarOrdem(id: string, numerica?: boolean) {
    setOrdem((o) => (o?.id === id ? { id, asc: !o.asc } : { id, asc: !numerica })) // números começam do maior
  }

  function alternarColuna(id: string) {
    const prox = visiveis.includes(id) ? visiveis.filter((c) => c !== id) : COLUNAS.map((c) => c.id).filter((c) => c === id || visiveis.includes(c))
    salvarColunas(grupo, prox)
  }

  return (
    <div>
      <div className="ce-ofertas-toolbar">
        {filtros}
        <div className="ce-ofertas-toolbar-grupo">
          <div className="ce-ofertas-busca">
            <Search size={14} aria-hidden />
            <input
              type="search"
              className="ce-input"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar oferta, rede, vertical…"
              aria-label="Buscar oferta"
            />
          </div>
          <span className="ce-ofertas-contagem" aria-live="polite">
            {filtradas.length} de {linhas.length}
          </span>
          <div className="ce-ofertas-colunas" ref={menuRef}>
            <button
              type="button"
              className="ce-ofertas-btn"
              onClick={() => setMostrarColunas((v) => !v)}
              aria-expanded={mostrarColunas}
              aria-controls="ofertas-colunas-menu"
            >
              <Columns3 size={13} aria-hidden /> Colunas
            </button>
            {mostrarColunas && (
              <div id="ofertas-colunas-menu" className="ce-ofertas-menu" role="group" aria-label="Colunas visíveis">
                {COLUNAS.map((c) => (
                  <label key={c.id}>
                    <input type="checkbox" checked={visiveis.includes(c.id)} onChange={() => alternarColuna(c.id)} />
                    {c.label}
                  </label>
                ))}
                <button type="button" className="ce-ofertas-btn" onClick={() => salvarColunas(grupo, null)}>
                  Restaurar padrão
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {filtradas.length === 0 ? (
        <EmptyState>
          <p>{linhas.length === 0 ? "Nenhuma oferta neste grupo." : "Nenhuma oferta corresponde à busca."}</p>
        </EmptyState>
      ) : (
        <Surface className="ce-ofertas-scroll">
          <table className="ce-ofertas-table">
            <thead>
              <tr>
                <Cabecalho id="nome" label="Oferta" ordem={ordem} onOrdenar={() => alternarOrdem("nome")} />
                {colunas.map((c) => (
                  <Cabecalho
                    key={c.id}
                    id={c.id}
                    label={c.label}
                    numerica={c.numerica}
                    ordem={ordem}
                    onOrdenar={() => alternarOrdem(c.id, c.numerica)}
                  />
                ))}
              </tr>
            </thead>
            <tbody>
              {filtradas.map((o) => (
                <tr key={o.id}>
                  <td>
                    <Link href={`/afiliados/ofertas/${o.id}`} className="ce-link-accent ce-ofertas-nome">
                      {o.nome}
                    </Link>
                    {o.origem === "produto" && <span className="ce-ofertas-nota">(sem Radar)</span>}
                  </td>
                  {colunas.map((c) => (
                    <td key={c.id} data-num={c.numerica ? "true" : undefined}>
                      {c.render ? c.render(o) : (c.valor(o) ?? "—")}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </Surface>
      )}
    </div>
  )
}
