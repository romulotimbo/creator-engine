"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { apiUrl } from "@/lib/api-url"
import {
  ESTRATEGIA_CAMPANHA_LABELS,
  STATUS_OPERACIONAL_LABELS,
  PAPEL_CONTA_ADS_LABELS,
  TIPO_BRIDGE_LABELS,
  MOTIVO_ENCERRAMENTO_LABELS,
} from "@/lib/afiliados"
import type { SnapshotGastoFicha } from "@/lib/afiliados/snapshot-lista"
import { PRIORIDADE_FILA_LABELS } from "@/lib/afiliados/fila"
import { ORIGEM_AJUSTE_LABELS, TIPO_AJUSTE_LABELS } from "@/lib/afiliados/ajustes"
import { formatDate } from "@/lib/utils"
import { moedaDoGastoAds, moedaInicialFicha } from "@/lib/afiliados/ptax"
import { CampanhaIndicesPanel } from "@/components/afiliados/campanha-indices-panel"
import {
  Button, Input, Select, Field, FormError, FormActions, Surface,
} from "@/components/ui/primitives"
import { ObservacoesEditorModal, ObservacoesEntry } from "@/components/afiliados/observacoes-editor-modal"

export type CampanhaFichaData = {
  id: string
  produtoId: string
  produto: { id: string; slug: string; nome: string }
  nomeCampanhaGoogleAds: string
  geo: string | null
  estrategia: string | null
  papelConta: string
  status: string
  budgetDiarioDefinido: number | null
  budgetTesteAlocado: number | null
  contaTrafegoId: string | null
  contaTrafego: { id: string; slug: string; nome: string; currencyCode?: string | null } | null
  nomeContaAds: string | null
  dataInicio: string | null
  dataFim: string | null
  linkPainelGoogleAds: string | null
  moeda: string | null
  linkBridge: string | null
  tipoBridge: string | null
  bridgeObservacoes: string | null
  observacoes: string | null
  motivoEncerramento: string | null
  gastoTotalAcumulado: number | null
  receitaConfirmadaAcumulada: number | null
  roiReal: number | null
  cpaReal: number | null
  snapshots: SnapshotGastoFicha[]
  statusLogs: {
    id: string
    statusAnterior: string | null
    statusNovo: string
    motivo: string | null
    data: string
  }[]
  itensFila: {
    id: string
    regra: string
    prioridade: string
    resumo: string
    status: string
    createdAt: string
  }[]
  ritmoEntrega: "ABAIXO" | "NORMAL" | "ACIMA" | "SEM_BUDGET" | null
  segmentosMes: { dimensao: string; valor: string; gasto: number; conversoes: number; cpaSegmento: number | null }[]
  ajustes: {
    id: string
    origem: string
    tipo: string
    valorAnterior: number | null
    valorNovo: number | null
    data: string
    motivo: string | null
  }[]
}

const RITMO_ENTREGA_LABELS: Record<string, string> = {
  ABAIXO: "Abaixo do budget diário. A campanha pode ter parado de entregar.",
  NORMAL: "Ritmo de entrega normal.",
  ACIMA: "Acima do budget diário.",
  SEM_BUDGET: "Budget diário não definido.",
}

type ContaOption = { id: string; nome: string; slug: string }

function todaySaoPaulo(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date())
}

function money(v: number | null, moeda = "USD") {
  if (v == null) return "sem dado"
  try {
    return v.toLocaleString("pt-BR", { style: "currency", currency: moeda, minimumFractionDigits: 2 })
  } catch {
    return v.toFixed(2)
  }
}

function roiTexto(v: number | null) {
  if (v == null) return "sem dado"
  return `${(v * 100).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`
}

function dataBr(iso: string) {
  const [y, m, d] = iso.slice(0, 10).split("-")
  if (!y || !m || !d) return iso
  return `${d}/${m}/${y}`
}

export function CampanhaFichaClient({ initial }: { initial: CampanhaFichaData }) {
  const router = useRouter()
  const [nome, setNome] = useState(initial.nomeCampanhaGoogleAds)
  const [geo, setGeo] = useState(initial.geo || "")
  const [estrategia, setEstrategia] = useState(initial.estrategia || "")
  const [papelConta, setPapel] = useState(initial.papelConta)
  const [status, setStatus] = useState(initial.status)
  const [budgetDiario, setBudgetDiario] = useState(initial.budgetDiarioDefinido != null ? String(initial.budgetDiarioDefinido) : "")
  const [budgetTeste, setBudgetTeste] = useState(initial.budgetTesteAlocado != null ? String(initial.budgetTesteAlocado) : "")
  const [contaTrafegoId, setContaId] = useState(initial.contaTrafegoId || "")
  const [nomeContaAds, setNomeContaAds] = useState(initial.nomeContaAds || "")
  const [dataInicio, setDataInicio] = useState(initial.dataInicio || "")
  const [dataFim, setDataFim] = useState(initial.dataFim || "")
  const [linkPainel, setLinkPainel] = useState(initial.linkPainelGoogleAds || "")
  const [moeda, setMoeda] = useState(
    moedaInicialFicha(initial.moeda, initial.contaTrafego?.currencyCode),
  )
  const [linkBridge, setLinkBridge] = useState(initial.linkBridge || "")
  const [tipoBridge, setTipoBridge] = useState(initial.tipoBridge || "")
  const [bridgeObservacoes, setBridgeObservacoes] = useState(initial.bridgeObservacoes || "")
  const [observacoes, setObservacoes] = useState(initial.observacoes)
  const [obsOpen, setObsOpen] = useState(false)
  const [obsSaving, setObsSaving] = useState(false)
  const [obsError, setObsError] = useState<string | null>(null)
  const [motivoEncerramento, setMotivoEncerramento] = useState(initial.motivoEncerramento || "")
  const [contas, setContas] = useState<ContaOption[]>([])
  const [saving, setSaving] = useState(false)
  const [savingStatus, setSavingStatus] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [erroOnde, setErroOnde] = useState<"status" | "cadastro" | "ajuste" | "gasto" | null>(null)
  const [nota, setNota] = useState<string | null>(null)

  const [gasto, setGasto] = useState("")
  const [gastoData, setGastoData] = useState(todaySaoPaulo)
  const [savingGasto, setSavingGasto] = useState(false)
  const [snapshots, setSnapshots] = useState(initial.snapshots)
  const [gastoTotal, setGastoTotal] = useState(initial.gastoTotalAcumulado)

  const [ajusteTipo, setAjusteTipo] = useState("BUDGET")
  const [ajusteAnterior, setAjusteAnterior] = useState("")
  const [ajusteNovo, setAjusteNovo] = useState("")
  const [ajusteData, setAjusteData] = useState(todaySaoPaulo)
  const [ajusteMotivo, setAjusteMotivo] = useState("")
  const [savingAjuste, setSavingAjuste] = useState(false)

  async function saveAjuste(e: React.FormEvent) {
    e.preventDefault()
    setSavingAjuste(true)
    setError(null)
    setErroOnde(null)
    setNota(null)
    try {
      const res = await fetch(apiUrl(`/api/afiliados/campanhas/${initial.id}/ajustes`), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tipo: ajusteTipo,
          valorAnterior: ajusteAnterior === "" ? null : Number(ajusteAnterior),
          valorNovo: ajusteNovo === "" ? null : Number(ajusteNovo),
          data: ajusteData,
          motivo: ajusteMotivo || null,
        }),
      })
      const b = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(typeof b.error === "string" ? b.error : "Não foi possível registrar o ajuste.")
      setAjusteAnterior("")
      setAjusteNovo("")
      setAjusteMotivo("")
      router.refresh()
    } catch (err: unknown) {
      setErroOnde("ajuste")
      setError(err instanceof Error ? err.message : "Não foi possível registrar o ajuste.")
    } finally {
      setSavingAjuste(false)
    }
  }

  useEffect(() => {
    fetch(apiUrl("/api/afiliados"))
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) setContas(data)
      })
      .catch(() => {})
  }, [])

  async function alterarStatus(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setErroOnde(null)
    setNota(null)
    if (status === "ENCERRADO" && !motivoEncerramento) {
      setErroOnde("status")
      setError("Escolha o motivo do encerramento.")
      return
    }
    if (status === initial.status && motivoEncerramento === (initial.motivoEncerramento || "")) {
      setNota("O status já está assim.")
      return
    }
    if (status === "PAUSADO" || status === "ENCERRADO") {
      const aviso = status === "PAUSADO"
        ? "Pausar esta campanha neste registro? Isso não pausa a campanha no Google Ads."
        : "Encerrar esta campanha neste registro? Isso não encerra a campanha no Google Ads."
      if (!window.confirm(aviso)) return
    }
    setSavingStatus(true)
    try {
      const res = await fetch(apiUrl(`/api/afiliados/campanhas/${initial.id}`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status,
          motivoEncerramento: status === "ENCERRADO" ? motivoEncerramento : null,
        }),
      })
      const b = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(typeof b.error === "string" ? b.error : "Não foi possível alterar o status.")
      setNota("Status atualizado.")
      router.refresh()
    } catch (err: unknown) {
      setErroOnde("status")
      setError(err instanceof Error ? err.message : "Não foi possível alterar o status.")
    } finally {
      setSavingStatus(false)
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError(null)
    setErroOnde(null)
    setNota(null)
    try {
      const res = await fetch(apiUrl(`/api/afiliados/campanhas/${initial.id}`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nomeCampanhaGoogleAds: nome.trim(),
          geo: geo || null,
          estrategia: estrategia || null,
          papelConta,
          budgetDiarioDefinido: budgetDiario === "" ? null : Number(budgetDiario),
          budgetTesteAlocado: budgetTeste === "" ? null : Number(budgetTeste),
          contaTrafegoId: contaTrafegoId || null,
          nomeContaAds: nomeContaAds || null,
          dataInicio: dataInicio || null,
          dataFim: dataFim || null,
          linkPainelGoogleAds: linkPainel || null,
          moeda: moeda || null,
          linkBridge: linkBridge || null,
          tipoBridge: tipoBridge || null,
          bridgeObservacoes: bridgeObservacoes || null,
        }),
      })
      const b = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(typeof b.error === "string" ? b.error : "Não foi possível salvar o cadastro.")
      setNota("Cadastro salvo.")
      router.refresh()
    } catch (err: unknown) {
      setErroOnde("cadastro")
      setError(err instanceof Error ? err.message : "Não foi possível salvar o cadastro.")
    } finally {
      setSaving(false)
    }
  }

  async function saveObservacoes(text: string | null) {
    setObsSaving(true)
    setObsError(null)
    try {
      const res = await fetch(apiUrl(`/api/afiliados/campanhas/${initial.id}`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ observacoes: text }),
      })
      const b = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(typeof b.error === "string" ? b.error : "Falha ao salvar observações")
      setObservacoes(text)
      setObsOpen(false)
      router.refresh()
    } catch (err: unknown) {
      setObsError(err instanceof Error ? err.message : "Falha")
    } finally {
      setObsSaving(false)
    }
  }

  async function saveGasto(e: React.FormEvent) {
    e.preventDefault()
    if (gasto === "") return
    const aviso = `Gravar gasto acumulado de ${money(Number(gasto), moeda || "USD")} até ${dataBr(gastoData)}? Isso não escreve no Google Ads e substitui o valor já gravado nesse dia.`
    if (!window.confirm(aviso)) return
    setSavingGasto(true)
    setError(null)
    setErroOnde(null)
    setNota(null)
    try {
      const res = await fetch(apiUrl(`/api/afiliados/campanhas/${initial.id}/snapshots`), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gasto: Number(gasto), dataSnapshot: gastoData }),
      })
      const b = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(typeof b.error === "string" ? b.error : "Não foi possível gravar o gasto.")
      // O servidor devolve a lista inteira: gravar uma data no meio do histórico
      // muda o gasto no período da leitura seguinte.
      if (Array.isArray(b.snapshots)) setSnapshots(b.snapshots as SnapshotGastoFicha[])
      if (typeof b.gastoTotalCampanha === "number" || b.gastoTotalCampanha === null) setGastoTotal(b.gastoTotalCampanha)
      setGasto("")
      router.refresh()
    } catch (err: unknown) {
      setErroOnde("gasto")
      setError(err instanceof Error ? err.message : "Não foi possível gravar o gasto.")
    } finally {
      setSavingGasto(false)
    }
  }

  const moedaAtual = moedaDoGastoAds(initial.contaTrafego?.currencyCode, moeda) || "USD"
  const proxima = initial.itensFila[0]

  return (
    <div>
      <div className="ce-ficha-bloco-head">
        <h2 className="font-display">Campanha {initial.nomeCampanhaGoogleAds}</h2>
        {initial.linkPainelGoogleAds && (
          <a href={initial.linkPainelGoogleAds} className="ce-btn ce-btn-ghost ce-afiliados-acao" target="_blank" rel="noreferrer">
            Abrir no Google Ads
          </a>
        )}
      </div>

      <section className="ce-decisao" aria-labelledby="decisao-titulo">
        <h2 id="decisao-titulo" className="ce-ficha-section">Decisão</h2>
        <div className="ce-decisao-nums">
          <div>
            <span>Status</span>
            <strong>{STATUS_OPERACIONAL_LABELS[initial.status] || initial.status}</strong>
          </div>
          <div>
            <span>Gasto</span>
            <strong>{money(gastoTotal, moedaAtual)}</strong>
          </div>
          <div>
            <span>Receita</span>
            <strong>{money(initial.receitaConfirmadaAcumulada, moedaAtual)}</strong>
          </div>
          <div>
            <span>ROI</span>
            <strong style={initial.roiReal == null ? undefined : { color: initial.roiReal >= 0 ? "var(--success)" : "var(--danger)" }}>
              {roiTexto(initial.roiReal)}
            </strong>
          </div>
          <div>
            <span>CPA</span>
            <strong>{money(initial.cpaReal, moedaAtual)}</strong>
          </div>
        </div>
        <p className="ce-decisao-acao">
          {proxima ? (
            <>
              Próxima ação: {PRIORIDADE_FILA_LABELS[proxima.prioridade] || proxima.prioridade}. {proxima.resumo}{" "}
              <Link href="/afiliados/fila" className="ce-link-accent">Abrir a fila</Link>
            </>
          ) : (
            "Nada em aberto na fila."
          )}
        </p>
        <form onSubmit={alterarStatus}>
          <div className="ce-form-linha ce-decisao-form">
            <Field label="Novo status" htmlFor="campanha-status">
              <Select id="campanha-status" value={status} onChange={(e) => setStatus(e.target.value)}>
                {Object.entries(STATUS_OPERACIONAL_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </Select>
            </Field>
            {status === "ENCERRADO" ? (
              <Field label="Motivo do encerramento" htmlFor="campanha-motivo">
                <Select id="campanha-motivo" value={motivoEncerramento} onChange={(e) => setMotivoEncerramento(e.target.value)} required>
                  <option value="">Escolha o motivo</option>
                  {Object.entries(MOTIVO_ENCERRAMENTO_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </Select>
              </Field>
            ) : null}
            <Button type="submit" variant="ghost" disabled={savingStatus}>
              {savingStatus ? "Salvando…" : "Alterar status"}
            </Button>
          </div>
          <p className="ce-field-hint">
            Pausa e encerramento valem neste registro. Não mudam a campanha no Google Ads.
          </p>
          {erroOnde === "status" && error && <FormError>{error}</FormError>}
          {(nota === "Status atualizado." || nota === "O status já está assim.") && (
            <p className="ce-field-hint">{nota}</p>
          )}
        </form>
      </section>

      <div className="ce-campanha-layout">
        <div className="ce-campanha-main">
          <CampanhaIndicesPanel campanhaId={initial.id} />
          <Surface style={{ padding: "var(--space-md)", marginBottom: "var(--space-md)" }}>
            <h2 className="ce-ficha-section">Ajustes</h2>
            {initial.ajustes.length === 0 ? (
              <p className="ce-campanha-vazio">Nenhum ajuste registrado.</p>
            ) : (
              <div className="ce-indice-scroll">
              <table className="ce-tabela">
                <thead>
                  <tr>
                    <th scope="col">Data</th>
                    <th scope="col">Origem</th>
                    <th scope="col">Tipo</th>
                    <th scope="col" data-num="true">Anterior → Novo</th>
                    <th scope="col">Motivo</th>
                  </tr>
                </thead>
                <tbody>
                  {initial.ajustes.map((a) => (
                    <tr key={a.id}>
                      <td>{formatDate(new Date(a.data))}</td>
                      <td>{ORIGEM_AJUSTE_LABELS[a.origem] || a.origem}</td>
                      <td>{TIPO_AJUSTE_LABELS[a.tipo] || a.tipo}</td>
                      <td data-num="true">{a.valorAnterior ?? "—"} → {a.valorNovo ?? "—"}</td>
                      <td style={{ color: "var(--muted-foreground)" }}>{a.motivo || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            )}

            <form onSubmit={saveAjuste} className="ce-form-linha">
              <Field label="Tipo">
                <Select value={ajusteTipo} onChange={(e) => setAjusteTipo(e.target.value)}>
                  {Object.entries(TIPO_AJUSTE_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Valor anterior">
                <Input type="number" step="0.01" value={ajusteAnterior} onChange={(e) => setAjusteAnterior(e.target.value)} />
              </Field>
              <Field label="Valor novo">
                <Input type="number" step="0.01" value={ajusteNovo} onChange={(e) => setAjusteNovo(e.target.value)} />
              </Field>
              <Field label="Data">
                <Input type="date" lang="pt-BR" value={ajusteData} onChange={(e) => setAjusteData(e.target.value)} required />
              </Field>
              <Field label="Motivo">
                <Input value={ajusteMotivo} onChange={(e) => setAjusteMotivo(e.target.value)} />
              </Field>
              <Button type="submit" disabled={savingAjuste}>{savingAjuste ? "Salvando…" : "Registrar ajuste"}</Button>
            </form>
            {erroOnde === "ajuste" && error && <FormError>{error}</FormError>}
          </Surface>

          {initial.segmentosMes.length > 0 && (
            <Surface style={{ padding: "var(--space-md)", marginBottom: "var(--space-md)" }}>
              <h2 className="ce-ficha-section">Segmentos do mês</h2>
              <p className="ce-campanha-nota">Geo e dispositivo.</p>
              <div className="ce-indice-scroll">
              <table className="ce-tabela">
                <thead>
                  <tr>
                    <th scope="col">Dimensão</th>
                    <th scope="col">Valor</th>
                    <th scope="col" data-num="true">Gasto</th>
                    <th scope="col" data-num="true">Conversões</th>
                    <th scope="col" data-num="true">CPA</th>
                  </tr>
                </thead>
                <tbody>
                  {initial.segmentosMes.map((s) => (
                    <tr key={`${s.dimensao}-${s.valor}`}>
                      <td>{s.dimensao === "GEO" ? "Geo" : "Dispositivo"}</td>
                      <td>{s.valor}</td>
                      <td data-num="true">{money(s.gasto, moeda || "USD")}</td>
                      <td data-num="true">{s.conversoes}</td>
                      <td data-num="true">{money(s.cpaSegmento, moeda || "USD")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </Surface>
          )}

          <Surface style={{ padding: "var(--space-md)", marginBottom: "var(--space-md)" }}>
            <h2 className="ce-ficha-section">Gasto</h2>
            <p className="ce-campanha-nota">Gasto acumulado até a data, o total da campanha. Não escreve no Google Ads.</p>
            <p className="ce-campanha-nota">
              O gasto total é o acumulado da data mais recente. O que foi gasto entre duas leituras conta na data da leitura mais nova.
            </p>
            <form onSubmit={saveGasto} className="ce-form-linha" style={{ marginBottom: "var(--space-md)" }}>
              <Field label="Gasto acumulado até" htmlFor="campanha-gasto-data">
                <Input id="campanha-gasto-data" type="date" lang="pt-BR" value={gastoData} onChange={(e) => setGastoData(e.target.value)} required />
              </Field>
              <Field label="Valor" htmlFor="campanha-gasto-valor">
                <Input id="campanha-gasto-valor" type="number" step="0.01" min="0" value={gasto} onChange={(e) => setGasto(e.target.value)} required />
              </Field>
              <Button type="submit" variant="ghost" disabled={savingGasto}>{savingGasto ? "Salvando…" : "Gravar gasto"}</Button>
            </form>
            {erroOnde === "gasto" && error && <FormError>{error}</FormError>}

            {snapshots.length === 0 ? (
              <p className="ce-campanha-vazio">Nenhum gasto gravado.</p>
            ) : (
              <div className="ce-indice-scroll">
              <table className="ce-tabela">
                <thead>
                  <tr>
                    <th scope="col">Data</th>
                    <th scope="col" data-num="true">Acumulado informado</th>
                    <th scope="col" data-num="true">Gasto no período</th>
                  </tr>
                </thead>
                <tbody>
                  {snapshots.map((s) => (
                    <tr key={s.id}>
                      <td>{dataBr(s.dataSnapshot)}</td>
                      <td data-num="true">
                        {s.gastoAcumulado == null ? (
                          <span title="Linha da ingestão automática: gasto do dia, sem acumulado informado">—</span>
                        ) : (
                          money(s.gastoAcumulado, moeda || "USD")
                        )}
                      </td>
                      <td data-num="true">{money(s.gasto, moeda || "USD")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            )}
          </Surface>
        </div>
        <aside className="ce-campanha-lado" aria-label="Leitura da campanha">
          <Surface style={{ padding: "var(--space-md)", marginBottom: "var(--space-md)" }}>
            <h2 className="ce-ficha-section">Resultados</h2>
            <h3 className="ce-campanha-sub">Por venda confirmada</h3>
            <dl className="ce-campanha-ledger">
              <div><dt>Gasto</dt><dd>{money(gastoTotal, moedaAtual)}</dd></div>
              <div><dt>Receita confirmada</dt><dd>{money(initial.receitaConfirmadaAcumulada, moedaAtual)}</dd></div>
              <div><dt>ROI</dt><dd>{roiTexto(initial.roiReal)}</dd></div>
              <div><dt>CPA</dt><dd>{money(initial.cpaReal, moedaAtual)}</dd></div>
            </dl>
            <h3 className="ce-campanha-sub">Referência do Google Ads</h3>
            <dl className="ce-campanha-ledger">
              <div><dt>Receita reportada</dt><dd>{money(snapshots[0]?.receitaConfirmada ?? null, moedaAtual)}</dd></div>
              <div><dt>ROI reportado</dt><dd>{roiTexto(snapshots[0]?.roiReal ?? null)}</dd></div>
              <div><dt>CPA reportado</dt><dd>{money(snapshots[0]?.cpaReal ?? null, moedaAtual)}</dd></div>
              <div><dt>Checkouts acumulados</dt><dd>{snapshots[0]?.checkoutsCount ?? "sem dado"}</dd></div>
            </dl>
            {initial.ritmoEntrega && (
              <p style={{ fontSize: 12, color: "var(--muted-foreground)", marginTop: 12, paddingTop: 12, borderTop: "1px solid var(--border)" }}>
                {RITMO_ENTREGA_LABELS[initial.ritmoEntrega]}
              </p>
            )}
          </Surface>

          <Surface style={{ padding: "var(--space-md)", marginBottom: "var(--space-md)" }}>
            <h2 className="ce-ficha-section">Fila de decisão</h2>
            {initial.itensFila.length === 0 ? (
              <p className="ce-campanha-vazio">Nenhum item em aberto.</p>
            ) : (
              <ul className="ce-campanha-lista">
                {initial.itensFila.map((item) => (
                  <li key={item.id}>
                    <strong>{PRIORIDADE_FILA_LABELS[item.prioridade] || item.prioridade}</strong>
                    {". "}{item.resumo}
                  </li>
                ))}
              </ul>
            )}
            <Link href="/afiliados/fila" className="ce-link-accent" style={{ fontSize: "var(--text-sm)", display: "inline-flex", minHeight: 44, alignItems: "center" }}>
              Ver na fila de decisão
            </Link>
          </Surface>

          <Surface style={{ padding: "var(--space-md)", marginBottom: "var(--space-md)" }}>
            <ObservacoesEntry
              comoSecao
              label="Observações da campanha"
              value={observacoes}
              onOpen={() => { setObsError(null); setObsOpen(true) }}
            />
          </Surface>

          <Surface style={{ padding: "var(--space-md)", marginBottom: "var(--space-md)" }}>
            <h2 className="ce-ficha-section">Histórico de status</h2>
            {initial.statusLogs.length === 0 ? (
              <p className="ce-campanha-vazio">Nenhuma mudança de status registrada.</p>
            ) : (
              <ol className="ce-campanha-lista">
                {initial.statusLogs.map((log) => (
                  <li key={log.id}>
                    <time dateTime={log.data}>{formatDate(new Date(log.data))}</time>
                    {log.statusAnterior ? `${STATUS_OPERACIONAL_LABELS[log.statusAnterior] || log.statusAnterior} para ` : ""}
                    {STATUS_OPERACIONAL_LABELS[log.statusNovo] || log.statusNovo}
                    {log.motivo && (
                      <span style={{ color: "var(--muted-foreground)" }}>
                        {" "}({MOTIVO_ENCERRAMENTO_LABELS[log.motivo] || log.motivo})
                      </span>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </Surface>

        </aside>
      </div>

      <Surface className="ce-campanha-cadastro" style={{ padding: "var(--space-md)" }}>
        <form id="campanha-cadastro" onSubmit={save}>
          <h2 className="ce-ficha-section">Operação</h2>
          <div className="ce-ficha-grid" data-cols="4">
            <Field label="Nome no Google Ads" htmlFor="campanha-nome">
              <Input id="campanha-nome" value={nome} onChange={(e) => setNome(e.target.value)} required />
            </Field>
            <Field label="Geo" htmlFor="campanha-geo">
              <Input id="campanha-geo" value={geo} onChange={(e) => setGeo(e.target.value)} />
            </Field>
            <Field label="Estratégia" htmlFor="campanha-estrategia">
              <Select id="campanha-estrategia" value={estrategia} onChange={(e) => setEstrategia(e.target.value)}>
                <option value="">Não definida</option>
                {Object.entries(ESTRATEGIA_CAMPANHA_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </Select>
            </Field>
            <Field label="Papel da conta" htmlFor="campanha-papel">
              <Select id="campanha-papel" value={papelConta} onChange={(e) => setPapel(e.target.value)}>
                {Object.entries(PAPEL_CONTA_ADS_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </Select>
            </Field>
            <Field label="Conta de tráfego" htmlFor="campanha-conta">
              <Select id="campanha-conta" value={contaTrafegoId} onChange={(e) => setContaId(e.target.value)}>
                <option value="">Não definida</option>
                {contas.map((c) => (
                  <option key={c.id} value={c.id}>{c.nome}</option>
                ))}
              </Select>
            </Field>
            <Field label="Nome da conta de anúncios" htmlFor="campanha-conta-ads">
              <Input id="campanha-conta-ads" value={nomeContaAds} onChange={(e) => setNomeContaAds(e.target.value)} />
            </Field>
            <Field label="Budget diário" htmlFor="campanha-budget">
              <Input id="campanha-budget" type="number" step="0.01" min="0" value={budgetDiario} onChange={(e) => setBudgetDiario(e.target.value)} />
            </Field>
            <Field label="Budget de teste" htmlFor="campanha-budget-teste">
              <Input id="campanha-budget-teste" type="number" step="0.01" min="0" value={budgetTeste} onChange={(e) => setBudgetTeste(e.target.value)} />
            </Field>
            <Field label="Início" htmlFor="campanha-inicio">
              <Input id="campanha-inicio" type="date" lang="pt-BR" value={dataInicio} onChange={(e) => setDataInicio(e.target.value)} />
            </Field>
            <Field label="Fim" htmlFor="campanha-fim">
              <Input id="campanha-fim" type="date" lang="pt-BR" value={dataFim} onChange={(e) => setDataFim(e.target.value)} />
            </Field>
            <Field label="Moeda" htmlFor="campanha-moeda">
              <Input
                id="campanha-moeda"
                value={moeda}
                placeholder="USD"
                onChange={(e) => setMoeda(e.target.value)}
              />
            </Field>
            <Field label="Link do painel do Google Ads" htmlFor="campanha-painel">
              <Input id="campanha-painel" value={linkPainel} onChange={(e) => setLinkPainel(e.target.value)} />
            </Field>
          </div>
          {linkPainel.startsWith("http") && (
            <p style={{ marginTop: -8 }}>
              <a href={linkPainel} className="ce-link-accent" target="_blank" rel="noreferrer">Abrir o painel</a>
            </p>
          )}

          <h2 className="ce-ficha-section">Página de ponte</h2>
          <div className="ce-ficha-grid" data-cols="3">
            <Field label="Link da página de ponte" htmlFor="campanha-bridge">
              <Input id="campanha-bridge" value={linkBridge} onChange={(e) => setLinkBridge(e.target.value)} />
            </Field>
            <Field label="Tipo da página de ponte" htmlFor="campanha-tipo-bridge">
              <Select id="campanha-tipo-bridge" value={tipoBridge} onChange={(e) => setTipoBridge(e.target.value)}>
                <option value="">Não definido</option>
                {Object.entries(TIPO_BRIDGE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </Select>
            </Field>
            <Field label="Observações da página de ponte" htmlFor="campanha-bridge-obs">
              <Input id="campanha-bridge-obs" value={bridgeObservacoes} onChange={(e) => setBridgeObservacoes(e.target.value)} />
            </Field>
          </div>

          {erroOnde === "cadastro" && error && <FormError>{error}</FormError>}
          {nota === "Cadastro salvo." && <p className="ce-field-hint">Cadastro salvo.</p>}
          <FormActions>
            <span />
            <Button type="submit" disabled={saving}>{saving ? "Salvando…" : "Salvar cadastro"}</Button>
          </FormActions>
        </form>
      </Surface>


      <ObservacoesEditorModal
        open={obsOpen}
        title="Observações da campanha"
        value={observacoes}
        saving={obsSaving}
        error={obsError}
        onClose={() => !obsSaving && setObsOpen(false)}
        onSave={saveObservacoes}
      />
    </div>
  )
}
