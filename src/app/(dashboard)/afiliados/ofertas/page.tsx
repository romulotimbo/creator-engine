import Link from "next/link"
import { db } from "@/lib/db"
import {
  carregarOfertas,
  faseNoGrupo,
  parseGrupoOferta,
  GRUPOS_OFERTA,
  GRUPO_OFERTA_LABELS,
} from "@/lib/afiliados/ofertas"
import { FASES_OFERTA } from "@/lib/afiliados/oferta-fase"
import { PageHeader } from "@/components/ui/primitives"
import { AfiliadosMainNav } from "@/components/afiliados/afiliados-main-nav"
import { OfertasTabela } from "./OfertasTabela"

export const dynamic = "force-dynamic"

type SearchParams = Promise<{ grupo?: string }>

const ORDEM_FASE = new Map(FASES_OFERTA.map((f, i) => [f, i]))

export default async function OfertasPage({ searchParams }: { searchParams: SearchParams }) {
  const grupo = parseGrupoOferta((await searchParams).grupo)
  const todas = await carregarOfertas(db)
  const contagem = Object.fromEntries(GRUPOS_OFERTA.map((g) => [g, todas.filter((o) => faseNoGrupo(o.fase, g)).length]))
  const linhas = todas
    .filter((o) => faseNoGrupo(o.fase, grupo))
    .sort((a, b) =>
      grupo === "novas"
        ? (b.score ?? -1) - (a.score ?? -1)
        : (ORDEM_FASE.get(a.fase)! - ORDEM_FASE.get(b.fase)!) || b.decisoesPendentes - a.decisoesPendentes || (b.gastoTotal ?? 0) - (a.gastoTotal ?? 0),
    )

  return (
    <div>
      <PageHeader
        kicker="Afiliados"
        title="Ofertas"
        description="Uma linha por oferta, do garimpo à escala. Fase derivada das campanhas."
      />
      <AfiliadosMainNav
        acoes={
          <>
            <Link href="/afiliados/radar" className="ce-btn ce-btn-ghost ce-afiliados-acao">
              🎯 Radar (cadastrar, importar CSV)
            </Link>
            <Link href="/afiliados/produtos" className="ce-btn ce-btn-ghost ce-afiliados-acao">
              📦 Catálogo de produtos
            </Link>
          </>
        }
      />

      <OfertasTabela
        key={grupo}
        grupo={grupo}
        linhas={linhas}
        filtros={
          <nav className="ce-segmentado" aria-label="Fase">
            {GRUPOS_OFERTA.map((g) => (
              <Link
                key={g}
                href={`/afiliados/ofertas?grupo=${g}`}
                data-active={g === grupo}
                aria-current={g === grupo ? "true" : undefined}
              >
                {GRUPO_OFERTA_LABELS[g]}
                <span className="ce-segmentado-n">{contagem[g]}</span>
              </Link>
            ))}
          </nav>
        }
      />
    </div>
  )
}
