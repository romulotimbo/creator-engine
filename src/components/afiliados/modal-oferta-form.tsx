"use client"

import { useEffect, useState } from "react"
import { Button } from "@/components/ui/primitives"
import { apiUrl } from "@/lib/api-url"
import { DISCOVERY_SOURCE_LABELS, CONVERSION_POINT_LABELS, TIPO_PRODUTO_AFILIADO_LABELS, SATURACAO_AFILIADOS_LABELS, STATUS_DECISAO_LABELS } from "@/lib/afiliados"
import { formatDate } from "@/lib/utils"
import { Plus, Edit2, AlertCircle, AlertTriangle, History, Maximize2 } from "lucide-react"
import { ObservacoesEditorModal } from "@/components/afiliados/observacoes-editor-modal"
import { NetworkReliabilityBadge } from "@/components/afiliados/network-reliability-badge"

export interface OfertaFormData {
  id?: string
  nome: string
  nomeCurto?: string | null
  plataformas: string[]
  vertical?: string | null
  geoPrioritario?: string | null
  comissaoValor?: number | null
  epcRede?: number | null
  refundPct?: number | null
  cvrRede?: number | null
  cpcMinimo?: number | null
  cpcMaximo?: number | null
  cpcMedioEsperado?: number | null
  volumeBuscaMensal?: number | null
  brandBiddingPermitido?: boolean
  keywordsPrioritarias?: string[]
  statusDecisao?: string | null
  observacoes?: string | null
  networkId?: string | null
  nextReviewAt?: string | Date | null
  domainUsed?: string | null
  termsVerifiedAt?: string | Date | null
  discoverySource?: string | null
  conversionPoint?: string | null
  tipoProduto?: string | null
  ltvEstimadoRebill?: number | null
  saturacaoAfiliados?: string | null
  criterioPausa?: string | null
  criterioEscala?: string | null
}

interface NetworkOption {
  id: string
  nome: string
  paymentReliabilityScore: number | null
  reliabilityUpdatedAt: string | null
}

interface LeilaoTermoUi {
  keyword: string
  volumeMensal: number | null
  cpcTopoMin: number | null
  cpcTopoMax: number | null
  contemMarca: boolean
  semente: boolean
  selecionado: boolean
  entraNaProjecao: boolean
}

interface LeilaoUi {
  capturadaEm: string | null
  geoProjetado: string | null
  coletas: { geo: string; termos: LeilaoTermoUi[] }[]
}

interface TermsVersionEntry {
  id: string
  verifiedAt: string
  termsUrl: string | null
  changesSummary: string | null
  capturedBy: string | null
}

const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "8px 10px",
  borderRadius: "var(--radius-sm)",
  border: "1px solid var(--border)",
  backgroundColor: "var(--surface-raised)",
  color: "var(--foreground)",
  fontSize: 13,
}

const labelStyle: React.CSSProperties = { display: "block", fontSize: 12, fontWeight: 600, marginBottom: 4 }

export function ModalOfertaForm({
  initialData,
  onSuccess,
  onClose,
}: {
  initialData?: OfertaFormData | null
  onSuccess: () => void
  onClose: () => void
}) {
  const isEditing = !!initialData?.id

  const [nome, setNome] = useState(initialData?.nome || "")
  const [nomeCurto, setNomeCurto] = useState(initialData?.nomeCurto || "")
  const [plataformasStr, setPlataformasStr] = useState((initialData?.plataformas || []).join(", "))
  const [vertical, setVertical] = useState(initialData?.vertical || "")
  const [geoPrioritario, setGeoPrioritario] = useState(initialData?.geoPrioritario || "")
  const [comissaoValor, setComissaoValor] = useState(initialData?.comissaoValor ? String(initialData.comissaoValor) : "")
  const [epcRede, setEpcRede] = useState(initialData?.epcRede ? String(initialData.epcRede) : "")
  const [refundPct, setRefundPct] = useState(initialData?.refundPct ? String(initialData.refundPct) : "")

  // Google Ads fields
  const [cpcMinimo, setCpcMinimo] = useState(initialData?.cpcMinimo != null ? String(initialData.cpcMinimo) : "")
  const [cpcMaximo, setCpcMaximo] = useState(initialData?.cpcMaximo != null ? String(initialData.cpcMaximo) : "")
  const [cpcMedioEsperado, setCpcMedioEsperado] = useState(initialData?.cpcMedioEsperado != null ? String(initialData.cpcMedioEsperado) : "")
  const [volumeBuscaMensal, setVolumeBuscaMensal] = useState(initialData?.volumeBuscaMensal != null ? String(initialData.volumeBuscaMensal) : "")
  const [brandBiddingPermitido, setBrandBiddingPermitido] = useState(initialData?.brandBiddingPermitido ?? true)
  const [keywordsStr, setKeywordsStr] = useState((initialData?.keywordsPrioritarias || []).join(", "))

  const [statusDecisao, setStatusDecisao] = useState(initialData?.statusDecisao || "GARIMPO")
  const statusConvertido = statusDecisao === "EM_EXECUCAO"
  const [observacoes, setObservacoes] = useState(initialData?.observacoes || "")
  const [complianceModalOpen, setComplianceModalOpen] = useState(false)

  // Governança — Rede, Revisão, Domínio, Descoberta
  const [networkId, setNetworkId] = useState(initialData?.networkId || "")
  const [networks, setNetworks] = useState<NetworkOption[]>([])
  const [nextReviewAt, setNextReviewAt] = useState(
    initialData?.nextReviewAt ? new Date(initialData.nextReviewAt).toISOString().slice(0, 10) : "",
  )
  const [domainUsed, setDomainUsed] = useState(initialData?.domainUsed || "")
  const [flaggedDomains, setFlaggedDomains] = useState<Set<string>>(new Set())
  const [discoverySource, setDiscoverySource] = useState(initialData?.discoverySource || "")
  const [conversionPoint, setConversionPoint] = useState(initialData?.conversionPoint || "")
  const [tipoProduto, setTipoProduto] = useState(initialData?.tipoProduto || "")
  const [ltvEstimadoRebill, setLtvEstimadoRebill] = useState(initialData?.ltvEstimadoRebill != null ? String(initialData.ltvEstimadoRebill) : "")
  const [saturacaoAfiliados, setSaturacaoAfiliados] = useState(initialData?.saturacaoAfiliados || "")
  const [criterioPausa, setCriterioPausa] = useState(initialData?.criterioPausa || "")
  const [criterioEscala, setCriterioEscala] = useState(initialData?.criterioEscala || "")

  // Termos — histórico + registro de verificação
  const [termsVersions, setTermsVersions] = useState<TermsVersionEntry[]>([])
  const [showTermsForm, setShowTermsForm] = useState(false)
  const [termsHasChanged, setTermsHasChanged] = useState(false)
  const [termsChangesSummary, setTermsChangesSummary] = useState("")
  const [termsUrl, setTermsUrl] = useState("")
  const [termsSaving, setTermsSaving] = useState(false)
  const [lastTermsVerifiedAt, setLastTermsVerifiedAt] = useState(initialData?.termsVerifiedAt || null)
  const [leilao, setLeilao] = useState<LeilaoUi | null>(null)

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetch(apiUrl("/api/afiliados/networks"))
      .then((res) => res.json())
      .then((data) => setNetworks(Array.isArray(data) ? data : []))
      .catch(() => {})

    fetch(apiUrl("/api/afiliados/domains?reputationStatus=flagged,burned"))
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) {
          setFlaggedDomains(new Set(data.map((d: { domain: string }) => d.domain.toLowerCase())))
        }
      })
      .catch(() => {})

    if (isEditing && initialData?.id) {
      fetch(apiUrl(`/api/afiliados/ofertas/${initialData.id}/terms`))
        .then((res) => res.json())
        .then((data) => setTermsVersions(Array.isArray(data) ? data : []))
        .catch(() => {})

      fetch(apiUrl(`/api/afiliados/radar/${initialData.id}`))
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!data) return
          if (data.leilao && Array.isArray(data.leilao.coletas)) setLeilao(data.leilao)
          if ("cpcMinimo" in data) setCpcMinimo(data.cpcMinimo != null ? String(data.cpcMinimo) : "")
          if ("cpcMaximo" in data) setCpcMaximo(data.cpcMaximo != null ? String(data.cpcMaximo) : "")
          if ("cpcMedioEsperado" in data) setCpcMedioEsperado(data.cpcMedioEsperado != null ? String(data.cpcMedioEsperado) : "")
        })
        .catch(() => {})
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const selectedNetwork = networks.find((n) => n.id === networkId)
  const domainHasNegativeHistory = domainUsed.trim() !== "" && flaggedDomains.has(domainUsed.trim().toLowerCase())

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)

    const plataformas = plataformasStr.split(",").map((s) => s.trim()).filter(Boolean)
    const keywordsPrioritarias = keywordsStr.split(",").map((s) => s.trim()).filter(Boolean)

    const payload = {
      nome,
      nomeCurto: nomeCurto.trim() || null,
      plataformas,
      vertical: vertical || null,
      geoPrioritario: geoPrioritario || null,
      comissaoValor: comissaoValor ? parseFloat(comissaoValor) : null,
      epcRede: epcRede ? parseFloat(epcRede) : null,
      refundPct: refundPct ? parseFloat(refundPct) : null,
      cpcMinimo: cpcMinimo !== "" ? parseFloat(cpcMinimo) : null,
      cpcMaximo: cpcMaximo !== "" ? parseFloat(cpcMaximo) : null,
      cpcMedioEsperado: cpcMedioEsperado !== "" ? parseFloat(cpcMedioEsperado) : null,
      volumeBuscaMensal: volumeBuscaMensal !== "" ? parseInt(volumeBuscaMensal, 10) : null,
      brandBiddingPermitido,
      keywordsPrioritarias,
      ...(statusConvertido ? {} : { statusDecisao }),
      observacoes: observacoes || null,
      networkId: networkId || null,
      nextReviewAt: nextReviewAt || null,
      domainUsed: domainUsed || null,
      discoverySource: discoverySource || null,
      conversionPoint: conversionPoint || null,
      tipoProduto: tipoProduto || null,
      ltvEstimadoRebill: ltvEstimadoRebill ? parseFloat(ltvEstimadoRebill) : null,
      saturacaoAfiliados: saturacaoAfiliados || null,
      criterioPausa: criterioPausa || null,
      criterioEscala: criterioEscala || null,
    }

    try {
      const url = isEditing
        ? apiUrl(`/api/afiliados/radar/${initialData.id}`)
        : apiUrl("/api/afiliados/radar")
      const method = isEditing ? "PATCH" : "POST"

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })

      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || "Erro ao salvar oferta")
      }

      onSuccess()
    } catch (err: unknown) {
      setError((err as Error).message || "Erro ao salvar dados")
    } finally {
      setLoading(false)
    }
  }

  async function handleRegistrarTermos() {
    if (!initialData?.id) return
    setTermsSaving(true)
    try {
      const res = await fetch(apiUrl(`/api/afiliados/ofertas/${initialData.id}/terms`), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hasChanged: termsHasChanged,
          termsUrl: termsUrl || null,
          changesSummary: termsChangesSummary || null,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Erro ao registrar verificação de termos")

      setLastTermsVerifiedAt(data.termsVerifiedAt)
      if (data.termsVersion) setTermsVersions((prev) => [data.termsVersion, ...prev])
      setShowTermsForm(false)
      setTermsHasChanged(false)
      setTermsChangesSummary("")
      setTermsUrl("")
    } catch {
      // erro silencioso — não bloqueia o formulário principal da oferta
    } finally {
      setTermsSaving(false)
    }
  }

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "rgba(0, 0, 0, 0.6)",
        backdropFilter: "blur(4px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 50,
      }}
    >
      <div
        style={{
          backgroundColor: "var(--surface)",
          border: "1px solid var(--border)",
          borderRadius: "var(--radius-lg)",
          padding: "var(--space-lg)",
          width: "100%",
          maxWidth: 620,
          maxHeight: "90vh",
          overflowY: "auto",
          boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.3)",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "var(--space-md)" }}>
          <h2 style={{ fontSize: 18, fontWeight: 700, margin: 0, display: "flex", alignItems: "center", gap: 8 }}>
            {isEditing ? <Edit2 size={20} /> : <Plus size={20} />}
            {isEditing ? "Editar Oferta" : "Nova Oferta no Radar"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            style={{ background: "none", border: "none", color: "var(--muted-foreground)", cursor: "pointer", fontSize: 20 }}
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 8 }}>
            <div>
              <label style={labelStyle}>Nome da Oferta *</label>
              <input
                type="text"
                required
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Ex: Purotyn GLP-1 Support"
                style={inputStyle}
              />
            </div>
            <div>
              <label style={labelStyle}>Nome curto</label>
              <input
                type="text"
                value={nomeCurto}
                onChange={(e) => setNomeCurto(e.target.value)}
                placeholder="Ex: Pineal XT"
                style={inputStyle}
              />
            </div>
            <div>
              <label style={labelStyle}>Status Decisão</label>
              {statusConvertido ? (
                <p style={{ ...inputStyle, margin: 0, boxSizing: "border-box" }}>
                  {STATUS_DECISAO_LABELS.EM_EXECUCAO} — terminal. Pausa e keep/kill vivem no produto e na campanha.
                </p>
              ) : (
                <select value={statusDecisao} onChange={(e) => setStatusDecisao(e.target.value)} style={inputStyle}>
                  <option value="GARIMPO">Garimpo</option>
                  <option value="ANALISE">Em Análise</option>
                  <option value="APROVADO_TESTE">Aprovado p/ Teste</option>
                  <option value="EM_EXECUCAO">Em Execução</option>
                  <option value="PAUSADO">Pausado</option>
                  <option value="DESCARTADO">Descartado</option>
                </select>
              )}
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr", gap: 8 }}>
            <div>
              <label style={labelStyle}>Redes / Plataformas (separadas por vírgula)</label>
              <input
                type="text"
                value={plataformasStr}
                onChange={(e) => setPlataformasStr(e.target.value)}
                placeholder="BuyGoods, ClickBank, Mediascalers"
                style={inputStyle}
              />
            </div>
            <div>
              <label style={labelStyle}>Vertical</label>
              <input
                type="text"
                value={vertical}
                onChange={(e) => setVertical(e.target.value)}
                placeholder="Health / Nutra"
                style={inputStyle}
              />
            </div>
            <div>
              <label style={labelStyle}>Geo Prioritário</label>
              <input
                type="text"
                value={geoPrioritario}
                onChange={(e) => setGeoPrioritario(e.target.value)}
                placeholder="US, DE, AU"
                style={inputStyle}
              />
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
            <div>
              <label style={labelStyle}>Conversion point</label>
              <select value={conversionPoint} onChange={(e) => setConversionPoint(e.target.value)} style={inputStyle}>
                <option value="">Não informado</option>
                {Object.entries(CONVERSION_POINT_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
            </div>
            <div>
              <label style={labelStyle}>Tipo de produto</label>
              <select value={tipoProduto} onChange={(e) => setTipoProduto(e.target.value)} style={inputStyle}>
                <option value="">Não informado</option>
                {Object.entries(TIPO_PRODUTO_AFILIADO_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
            </div>
            <div>
              <label style={labelStyle}>Saturação afiliados</label>
              <select value={saturacaoAfiliados} onChange={(e) => setSaturacaoAfiliados(e.target.value)} style={inputStyle}>
                <option value="">Não informado</option>
                {Object.entries(SATURACAO_AFILIADOS_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label style={labelStyle}>LTV estimado (rebill)</label>
            <input
              type="number"
              step="0.01"
              value={ltvEstimadoRebill}
              onChange={(e) => setLtvEstimadoRebill(e.target.value)}
              placeholder="180.00"
              style={inputStyle}
            />
          </div>

          <p style={{ margin: "8px 0 0 0", fontSize: 12, fontWeight: 700, color: "var(--muted-foreground)", textTransform: "uppercase", letterSpacing: 0.5 }}>
            Economics da Rede
          </p>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
            <div>
              <label style={labelStyle}>Comissão ($)</label>
              <input
                type="number"
                step="0.01"
                value={comissaoValor}
                onChange={(e) => setComissaoValor(e.target.value)}
                placeholder="150.00"
                style={inputStyle}
              />
            </div>
            <div>
              <label style={labelStyle}>EPC Rede ($)</label>
              <input
                type="number"
                step="0.01"
                value={epcRede}
                onChange={(e) => setEpcRede(e.target.value)}
                placeholder="3.50"
                style={inputStyle}
              />
            </div>
            <div>
              <label style={labelStyle}>Refund (%)</label>
              <input
                type="number"
                step="0.1"
                value={refundPct}
                onChange={(e) => setRefundPct(e.target.value)}
                placeholder="5.0"
                style={inputStyle}
              />
            </div>
          </div>

          <div>
            <label style={labelStyle}>Rede (Network)</label>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <select value={networkId} onChange={(e) => setNetworkId(e.target.value)} style={{ ...inputStyle, flex: 1 }}>
                <option value="">Sem rede vinculada</option>
                {networks.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.nome}
                  </option>
                ))}
              </select>
              {selectedNetwork && (
                <NetworkReliabilityBadge
                  paymentReliabilityScore={selectedNetwork.paymentReliabilityScore}
                  reliabilityUpdatedAt={selectedNetwork.reliabilityUpdatedAt}
                />
              )}
            </div>
          </div>

          <p style={{ margin: "8px 0 0 0", fontSize: 12, fontWeight: 700, color: "var(--accent)", textTransform: "uppercase", letterSpacing: 0.5 }}>
            Dados do Leilão (Google Ads)
          </p>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
            <div>
              <label style={labelStyle}>CPC Mínimo ($)</label>
              <input
                type="number"
                step="0.01"
                value={cpcMinimo}
                onChange={(e) => setCpcMinimo(e.target.value)}
                placeholder="0.80"
                style={inputStyle}
              />
            </div>
            <div>
              <label style={labelStyle}>CPC Máximo ($)</label>
              <input
                type="number"
                step="0.01"
                value={cpcMaximo}
                onChange={(e) => setCpcMaximo(e.target.value)}
                placeholder="2.50"
                style={inputStyle}
              />
            </div>
            <div>
              <label style={labelStyle}>CPC Médio Esperado ($)</label>
              <input
                type="number"
                step="0.01"
                value={cpcMedioEsperado}
                onChange={(e) => setCpcMedioEsperado(e.target.value)}
                placeholder="1.50"
                style={inputStyle}
              />
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            <div>
              <label style={labelStyle}>Vol. de Buscas Mensal</label>
              <input
                type="number"
                value={volumeBuscaMensal}
                onChange={(e) => setVolumeBuscaMensal(e.target.value)}
                placeholder="12000"
                style={inputStyle}
              />
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 24 }}>
              <input
                type="checkbox"
                id="brand-bidding-check"
                checked={brandBiddingPermitido}
                onChange={(e) => setBrandBiddingPermitido(e.target.checked)}
                style={{ width: 16, height: 16 }}
              />
              <label htmlFor="brand-bidding-check" style={{ fontSize: 13, cursor: "pointer" }}>
                Brand Bidding Permitido (Fundo de funil)
              </label>
            </div>
          </div>

          <div>
            <label style={labelStyle}>Palavras-chave Prioritárias (separadas por vírgula)</label>
            <input
              type="text"
              value={keywordsStr}
              onChange={(e) => setKeywordsStr(e.target.value)}
              placeholder="purotyn review, buy purotyn, purotyn ingredients"
              style={inputStyle}
            />
          </div>

          {leilao && leilao.coletas.some((c) => c.termos.length > 0) && (
            <div style={{ border: "1px solid var(--border-subtle)", borderRadius: "var(--radius-sm)", padding: "10px 12px" }}>
              <p style={{ margin: "0 0 6px 0", fontSize: 12, fontWeight: 700 }}>
                Leilão Keyword Planner{leilao.capturadaEm ? ` · ${leilao.capturadaEm}` : ""}
                {leilao.geoProjetado ? ` · número da oferta: ${leilao.geoProjetado}` : ""}
              </p>
              <p style={{ margin: "0 0 8px 0", fontSize: 11, color: "var(--muted-foreground)" }}>
                Faixa de lance de topo de página do Planner, não é o CPC realizado da campanha. Termo de marca com bidding proibido não entra no número da oferta.
              </p>
              {leilao.coletas.map((coleta) => (
                <div key={coleta.geo} style={{ marginBottom: 8 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: "var(--muted-foreground)", marginBottom: 4 }}>{coleta.geo}</div>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                    <tbody>
                      {coleta.termos.map((t) => (
                        <tr key={`${coleta.geo}-${t.keyword}`}>
                          <td style={{ padding: "2px 6px 2px 0" }}>
                            {t.keyword}
                            {t.semente && <span style={{ marginLeft: 6, color: "var(--muted-foreground)", fontSize: 10 }}>semente</span>}
                            {t.selecionado && <span style={{ marginLeft: 6, color: "var(--muted-foreground)", fontSize: 10 }}>selecionado</span>}
                            {t.contemMarca && !brandBiddingPermitido && (
                              <span style={{ marginLeft: 6, color: "var(--warning)", fontSize: 10 }}>marca, fora do número</span>
                            )}
                            {t.entraNaProjecao && (
                              <span style={{ marginLeft: 6, color: "var(--muted-foreground)", fontSize: 10 }}>no número</span>
                            )}
                          </td>
                          <td style={{ padding: "2px 6px", textAlign: "right", whiteSpace: "nowrap" }}>
                            {t.volumeMensal != null ? t.volumeMensal.toLocaleString("pt-BR") : "—"}
                          </td>
                          <td style={{ padding: "2px 0 2px 6px", textAlign: "right", whiteSpace: "nowrap" }}>
                            {t.cpcTopoMin != null || t.cpcTopoMax != null
                              ? `${t.cpcTopoMin != null ? t.cpcTopoMin.toFixed(2) : "—"}–${t.cpcTopoMax != null ? t.cpcTopoMax.toFixed(2) : "—"}`
                              : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}
            </div>
          )}

          <p style={{ margin: "8px 0 0 0", fontSize: 12, fontWeight: 700, color: "var(--muted-foreground)", textTransform: "uppercase", letterSpacing: 0.5 }}>
            Governança
          </p>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            <div>
              <label style={labelStyle}>Próxima Revisão</label>
              <input
                type="date"
                value={nextReviewAt}
                onChange={(e) => setNextReviewAt(e.target.value)}
                style={inputStyle}
              />
            </div>
            <div>
              <label style={labelStyle}>Origem da Descoberta</label>
              <select value={discoverySource} onChange={(e) => setDiscoverySource(e.target.value)} style={inputStyle}>
                <option value="">Não informado</option>
                {Object.entries(DISCOVERY_SOURCE_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label style={labelStyle}>Domínio Utilizado</label>
            <input
              type="text"
              value={domainUsed}
              onChange={(e) => setDomainUsed(e.target.value)}
              placeholder="ofertaexemplo.com"
              style={inputStyle}
            />
            {domainHasNegativeHistory && (
              <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 4, fontSize: 12, color: "var(--warning)" }}>
                <AlertTriangle size={13} />
                <span>Este domínio tem histórico de reputação negativa</span>
              </div>
            )}
          </div>

          {isEditing && (
            <div style={{ border: "1px solid var(--border-subtle)", borderRadius: "var(--radius-sm)", padding: "10px 12px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div style={{ fontSize: 12 }}>
                  <span style={{ fontWeight: 600 }}>Termos verificados: </span>
                  <span style={{ color: "var(--muted-foreground)" }}>
                    {lastTermsVerifiedAt ? formatDate(lastTermsVerifiedAt) : "Nunca"}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowTermsForm((v) => !v)}
                  style={{ background: "none", border: "1px solid var(--border)", borderRadius: "var(--radius-sm)", padding: "4px 8px", fontSize: 11, color: "var(--foreground)", cursor: "pointer" }}
                >
                  Registrar verificação de termos
                </button>
              </div>

              {showTermsForm && (
                <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 8 }}>
                  <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12 }}>
                    <input type="checkbox" checked={termsHasChanged} onChange={(e) => setTermsHasChanged(e.target.checked)} />
                    Houve mudança percebida nos termos
                  </label>
                  {termsHasChanged && (
                    <>
                      <input
                        type="text"
                        value={termsUrl}
                        onChange={(e) => setTermsUrl(e.target.value)}
                        placeholder="URL dos termos (opcional)"
                        style={inputStyle}
                      />
                      <textarea
                        rows={2}
                        value={termsChangesSummary}
                        onChange={(e) => setTermsChangesSummary(e.target.value)}
                        placeholder="O que mudou nos termos?"
                        style={inputStyle}
                      />
                    </>
                  )}
                  <div style={{ display: "flex", justifyContent: "flex-end" }}>
                    <Button type="button" onClick={handleRegistrarTermos} disabled={termsSaving} style={{ fontSize: 12, padding: "4px 10px" }}>
                      {termsSaving ? "Salvando..." : "Confirmar"}
                    </Button>
                  </div>
                </div>
              )}

              {termsVersions.length > 0 && (
                <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 6 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 11, color: "var(--muted-foreground)" }}>
                    <History size={12} /> Histórico de mudanças
                  </div>
                  {termsVersions.map((v) => (
                    <div key={v.id} style={{ fontSize: 11, color: "var(--muted-foreground)", paddingLeft: 4, borderLeft: "2px solid var(--border-subtle)" }}>
                      <strong style={{ color: "var(--foreground)" }}>{formatDate(v.verifiedAt)}</strong>
                      {v.changesSummary && <span> — {v.changesSummary}</span>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div>
            <label style={labelStyle}>Critério de pausa</label>
            <textarea rows={2} value={criterioPausa} onChange={(e) => setCriterioPausa(e.target.value)} placeholder="Pausar após 3x CPA alvo sem conversão" style={inputStyle} />
          </div>
          <div>
            <label style={labelStyle}>Critério de escala</label>
            <textarea rows={2} value={criterioEscala} onChange={(e) => setCriterioEscala(e.target.value)} placeholder="Escalar se ROI > X sustentado por N dias" style={inputStyle} />
          </div>

          <div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
              <label style={{ ...labelStyle, marginBottom: 0 }}>Observações / Análise de Compliance</label>
              <button
                type="button"
                onClick={() => setComplianceModalOpen(true)}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 4,
                  background: "none",
                  border: "1px solid var(--border)",
                  borderRadius: "var(--radius-sm)",
                  padding: "4px 8px",
                  fontSize: 11,
                  color: "var(--foreground)",
                  cursor: "pointer",
                }}
              >
                <Maximize2 size={12} />
                Expandir
              </button>
            </div>
            <textarea
              rows={8}
              value={observacoes}
              onChange={(e) => setObservacoes(e.target.value)}
              placeholder="Anotações sobre regras da oferta, restrições do Google Ads..."
              style={{ ...inputStyle, minHeight: 160, resize: "vertical" }}
            />
          </div>

          {error && (
            <div
              style={{
                backgroundColor: "rgba(239, 68, 68, 0.1)",
                border: "1px solid var(--danger)",
                color: "var(--danger)",
                padding: "8px 12px",
                borderRadius: "var(--radius-sm)",
                fontSize: 13,
                display: "flex",
                alignItems: "center",
                gap: 8,
              }}
            >
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 8 }}>
            <Button variant="ghost" type="button" onClick={onClose} disabled={loading}>
              Cancelar
            </Button>
            <Button type="submit" disabled={loading || !nome.trim()}>
              {loading ? "Salvando..." : "Salvar Oferta"}
            </Button>
          </div>
        </form>
      </div>

      <ObservacoesEditorModal
        open={complianceModalOpen}
        title="Observações / Análise de Compliance"
        value={observacoes}
        onClose={() => setComplianceModalOpen(false)}
        onSave={async (text) => {
          setObservacoes(text ?? "")
          setComplianceModalOpen(false)
        }}
        maxWidth="min(96vw, 72rem)"
        textareaRows={24}
        textareaMinHeight="min(70vh, 560px)"
        submitLabel="Aplicar ao rascunho"
        hint="O texto só vai para o banco quando você salvar a oferta no formulário principal."
      />
    </div>
  )
}
