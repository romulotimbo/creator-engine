"use client"

import Link from "next/link"
import { usePathname, useSearchParams } from "next/navigation"
import { usd, pct, corRoi } from "@/components/afiliados/painel-format"
import {
  ABAS_OFERTA,
  abaDaOferta,
  parcelaCampanha,
  type AbaOferta,
  type CampanhaNumeros,
  type TotaisOferta,
} from "@/lib/afiliados/oferta-capsula"
import { campanhaIdDoPath, urlOferta } from "@/lib/afiliados/urls"

/** Abas da cápsula: com uma campanha aberta, a aba ativa é Campanhas. */
export function OfertaAbasNav({
  ofertaId,
  contagem,
}: {
  ofertaId: string
  contagem: Partial<Record<AbaOferta, number>>
}) {
  const pathname = usePathname()
  const params = useSearchParams()
  const ativa = campanhaIdDoPath(pathname) ? "campanhas" : abaDaOferta(params.get("aba"))
  return <AbasLista ofertaId={ofertaId} contagem={contagem} ativa={ativa} />
}

/** Mesmas abas sem estado ativo, para o fallback de Suspense. */
export function AbasLista({
  ofertaId,
  contagem,
  ativa,
}: {
  ofertaId: string
  contagem: Partial<Record<AbaOferta, number>>
  ativa?: AbaOferta
}) {
  return (
    <nav className="ce-persona-nav" aria-label="Seções da oferta" style={{ marginBottom: "var(--space-md)" }}>
      {ABAS_OFERTA.map((a) => (
        <Link
          key={a.id}
          href={urlOferta(ofertaId, a.id)}
          data-active={a.id === ativa}
          aria-current={a.id === ativa ? "page" : undefined}
          className="ce-nav-tab"
        >
          {a.label}
          {contagem[a.id] ? ` (${contagem[a.id]})` : ""}
        </Link>
      ))}
    </nav>
  )
}

/** Faixa de números: sempre a oferta; com campanha aberta, a campanha ao lado com sua parcela. */
export function OfertaNumeros({
  totais,
  decisoesAbertas,
  campanhas,
}: {
  totais: TotaisOferta
  decisoesAbertas: number
  campanhas: Array<CampanhaNumeros & { nome: string }>
}) {
  const campanhaId = campanhaIdDoPath(usePathname())
  const campanha = campanhaId ? campanhas.find((c) => c.id === campanhaId) : undefined
  const parcela = campanha ? parcelaCampanha(campanha.gasto, totais.gasto) : null

  return (
    <div className="ce-capsula-numeros">
      <section className="ce-capsula-grupo" aria-labelledby="capsula-oferta">
        <p id="capsula-oferta" className="ce-capsula-grupo-titulo">Oferta</p>
        <dl>
        <div><dt>Gasto</dt><dd>{usd(totais.gasto)}</dd></div>
        <div><dt>Comissão aprovada</dt><dd>{usd(totais.comissao)}</dd></div>
        <div><dt>ROI confirmado</dt><dd style={{ color: corRoi(totais.roi) }}>{pct(totais.roi)}</dd></div>
        <div><dt>Decisões abertas</dt><dd>{decisoesAbertas}</dd></div>
        </dl>
      </section>
      {campanha && (
        <section className="ce-capsula-grupo" data-campanha="true" aria-labelledby="capsula-campanha">
          <p id="capsula-campanha" className="ce-capsula-grupo-titulo">Esta campanha · {campanha.nome}</p>
          <dl>
          <div><dt>Gasto</dt><dd>{usd(campanha.gasto)}</dd></div>
          <div><dt>Comissão aprovada</dt><dd>{usd(campanha.comissao)}</dd></div>
          <div><dt>ROI</dt><dd style={{ color: corRoi(campanha.roi) }}>{pct(campanha.roi)}</dd></div>
          <div>
            <dt>Parte do gasto</dt>
            <dd>{parcela == null ? "—" : `${(parcela * 100).toFixed(0)}%`}</dd>
          </div>
          </dl>
        </section>
      )}
    </div>
  )
}
