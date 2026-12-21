"use client"

import { useCallback, useEffect, useState, type ReactNode } from "react"
import { apiUrl } from "@/lib/api-url"
import {
  CHAVE_DISPOSITIVO_LABELS,
  CORRESPONDENCIA_LABELS,
  LIMITE_PALAVRAS_CHAVE_ABERTAS,
  STATUS_INDICE_LABELS,
  resumoPalavrasChave,
  type ChaveDispositivo,
} from "@/lib/afiliados/indices"
import { Button, Input, Select, Field, Surface } from "@/components/ui/primitives"

export type IndiceVigente = {
  id: string
  tipo: "PALAVRA_CHAVE" | "DISPOSITIVO" | "LOCAL" | "PUBLICO"
  chave: string
  correspondencia: string | null
  validadoVisualmente: boolean
  negativado: boolean
  vigente: {
    status: string
    ajusteLancePct: number
    cpc: number | null
    cliques: number | null
    impressoes: number | null
    vendasConversao: number | null
    custoConversao: number | null
    roi: number | null
  } | null
}

function num(v: number | null | undefined) {
  if (v == null) return "sem dado"
  return v.toLocaleString("pt-BR", { maximumFractionDigits: 2 })
}

function usd(v: number | null | undefined) {
  if (v == null) return "—"
  return v.toLocaleString("pt-BR", { style: "currency", currency: "USD" })
}

function pct(v: number | null | undefined) {
  if (v == null) return "sem dado"
  return `${v}%`
}

type LinhaForm = {
  status: string
  ajusteLancePct: string
  cpc: string
  cliques: string
  impressoes: string
  vendasConversao: string
  custoConversao: string
  roi: string
}

function emptyLinha(v: IndiceVigente["vigente"]): LinhaForm {
  return {
    status: v?.status ?? "ATIVO",
    ajusteLancePct: v != null ? String(v.ajusteLancePct) : "0",
    cpc: "",
    cliques: "",
    impressoes: "",
    vendasConversao: "",
    custoConversao: "",
    roi: "",
  }
}

function payloadLinha(f: LinhaForm) {
  const opt = (s: string) => (s.trim() === "" ? undefined : Number(s))
  return {
    status: f.status,
    ajusteLancePct: Number(f.ajusteLancePct),
    cpc: opt(f.cpc),
    cliques: opt(f.cliques),
    impressoes: opt(f.impressoes),
    vendasConversao: opt(f.vendasConversao),
    custoConversao: opt(f.custoConversao),
    roi: opt(f.roi),
  }
}

export function CampanhaIndicesPanel({ campanhaId }: { campanhaId: string }) {
  const [indices, setIndices] = useState<IndiceVigente[]>([])
  const [googleAdsCampaignId, setGoogleAdsCampaignId] = useState<string | null | undefined>(undefined)
  const [avisoCotacao, setAvisoCotacao] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const cadastroManual = googleAdsCampaignId === null
  const [busy, setBusy] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [linhaForm, setLinhaForm] = useState<LinhaForm>(emptyLinha(null))

  const [kw, setKw] = useState({ chave: "", correspondencia: "EXATA", lance: "0" })
  const [local, setLocal] = useState({ chave: "", lance: "0" })
  const [publico, setPublico] = useState({ chave: "", lance: "0" })

  // Sanfona das palavras-chave: null = o operador ainda não escolheu nesta
  // campanha (vale o padrão pela quantidade); a escolha fica no localStorage.
  const chaveSanfona = `ce:indices:kw:${campanhaId}`
  // Leitura preguiçosa é segura na hidratação: a lista de palavras-chave só
  // existe depois do fetch no cliente, então o servidor nunca renderiza a sanfona.
  const [kwAbertoEscolha, setKwAbertoEscolha] = useState<boolean | null>(() => {
    if (typeof window === "undefined") return null
    try {
      const salvo = window.localStorage.getItem(chaveSanfona)
      return salvo === "1" ? true : salvo === "0" ? false : null
    } catch {
      return null
    }
  })

  function escolherKwAberto(aberto: boolean) {
    setKwAbertoEscolha(aberto)
    try {
      window.localStorage.setItem(chaveSanfona, aberto ? "1" : "0")
    } catch {
      // localStorage indisponível: a escolha vale só nesta visita
    }
  }

  const load = useCallback(async () => {
    const res = await fetch(apiUrl(`/api/afiliados/campanhas/${campanhaId}/indices`))
    if (!res.ok) throw new Error("Falha ao carregar índices")
    const body = await res.json()
    setIndices(Array.isArray(body) ? body : body.indices)
    setGoogleAdsCampaignId(Array.isArray(body) ? null : (body.googleAdsCampaignId ?? null))
    setAvisoCotacao(Array.isArray(body) ? null : (body.avisoCotacao ?? null))
  }, [campanhaId])

  useEffect(() => {
    load().catch((e: unknown) => setError(e instanceof Error ? e.message : "Falha"))
  }, [load])

  async function criar(body: Record<string, unknown>): Promise<boolean> {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(apiUrl(`/api/afiliados/campanhas/${campanhaId}/indices`), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
      const b = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(typeof b.error === "string" ? b.error : "Falha ao criar")
      await load()
      return true
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Falha")
      return false
    } finally {
      setBusy(false)
    }
  }

  async function registrarLinha(indiceId: string) {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(apiUrl(`/api/afiliados/campanhas/${campanhaId}/indices/${indiceId}/linhas`), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payloadLinha(linhaForm)),
      })
      const b = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(typeof b.error === "string" ? b.error : "Falha ao registrar")
      setEditId(null)
      await load()
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Falha")
    } finally {
      setBusy(false)
    }
  }

  async function excluirPalavra(indice: IndiceVigente) {
    const match = CORRESPONDENCIA_LABELS[indice.correspondencia || ""] || indice.correspondencia || "sem correspondência"
    const ok = window.confirm(
      `Excluir a palavra-chave "${indice.chave}" (${match})? As linhas dessa palavra-chave saem junto. Isso não altera o Google Ads.`,
    )
    if (!ok) return
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(apiUrl(`/api/afiliados/campanhas/${campanhaId}/indices/${indice.id}`), {
        method: "DELETE",
      })
      const b = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(typeof b.error === "string" ? b.error : "Falha ao excluir")
      if (editId === indice.id) setEditId(null)
      await load()
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Falha")
    } finally {
      setBusy(false)
    }
  }

  async function toggleFlag(indice: IndiceVigente, campo: "validadoVisualmente" | "negativado") {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(apiUrl(`/api/afiliados/campanhas/${campanhaId}/indices/${indice.id}`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [campo]: !indice[campo] }),
      })
      const b = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(typeof b.error === "string" ? b.error : "Falha ao atualizar")
      await load()
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Falha")
    } finally {
      setBusy(false)
    }
  }

  const keywords = indices.filter((i) => i.tipo === "PALAVRA_CHAVE")
  const resumoKw = resumoPalavrasChave(keywords)
  const editandoKw = editId != null && keywords.some((k) => k.id === editId)
  const kwAberto = editandoKw || (kwAbertoEscolha ?? keywords.length <= LIMITE_PALAVRAS_CHAVE_ABERTAS)
  const devices = TRIO_ORDER(indices.filter((i) => i.tipo === "DISPOSITIVO"))
  const locais = indices.filter((i) => i.tipo === "LOCAL")
  const publicos = indices.filter((i) => i.tipo === "PUBLICO")

  return (
    <Surface style={{ padding: "var(--space-md)", marginBottom: "var(--space-md)" }}>
      <h2 className="ce-ficha-section">Índices do experimento</h2>
      <p className="ce-campanha-nota">
        Lance, status e métricas vêm do Google Ads (somente leitura). O Creator Engine não escreve no Ads.
        Validado e negativado continuam julgamento manual.
      </p>
      <p className="ce-campanha-nota" style={{ marginBottom: "var(--space-md)" }}>
        Métricas do índice = acumulado Ads desde o início da campanha, distintos do rollup por venda confirmada.
      </p>
      {avisoCotacao && (
        <p role="status" className="ce-campanha-nota" style={{ color: "var(--danger)", marginBottom: "var(--space-sm)" }}>
          {avisoCotacao}
        </p>
      )}
      {error && <p role="alert" style={{ fontSize: "var(--text-sm)", color: "var(--danger)", marginBottom: "var(--space-sm)" }}>{error}</p>}

      <Bloco titulo="Palavras-chave" semTitulo={keywords.length > 0}>
        {keywords.length === 0 ? (
          <p className="ce-campanha-vazio">Nenhuma palavra-chave.</p>
        ) : (
          <details className="ce-sanfona" open={kwAberto}>
            <summary
              className="ce-sanfona-cabecalho"
              onClick={(e) => {
                // Estado controlado pelo React: a escolha do operador é gravada aqui,
                // e aberturas automáticas (adicionar, editar) não a sobrescrevem.
                e.preventDefault()
                escolherKwAberto(!kwAberto)
              }}
            >
              <h3 className="ce-sanfona-titulo">{resumoKw.texto}</h3>
            </summary>
          <Tabela
            indices={keywords}
            extraHeader={<><th scope="col">Match</th><th scope="col">Validado</th><th scope="col">Negativado</th></>}
            extraCell={(i) => (
              <>
                <td>{CORRESPONDENCIA_LABELS[i.correspondencia || ""] || i.correspondencia || "—"}</td>
                <td>
                  <button type="button" className="ce-indice-flag" onClick={() => toggleFlag(i, "validadoVisualmente")} disabled={busy} aria-pressed={i.validadoVisualmente}>
                    {i.validadoVisualmente ? "sim" : "não"}
                  </button>
                </td>
                <td>
                  <button type="button" className="ce-indice-flag" onClick={() => toggleFlag(i, "negativado")} disabled={busy} aria-pressed={i.negativado}>
                    {i.negativado ? "sim" : "não"}
                  </button>
                </td>
              </>
            )}
            editId={editId}
            setEditId={setEditId}
            linhaForm={linhaForm}
            setLinhaForm={setLinhaForm}
            onRegistrar={registrarLinha}
            onExcluir={cadastroManual ? excluirPalavra : undefined}
            busy={busy}
            showRoi={false}
            cadastroManual={cadastroManual}
          />
          </details>
        )}
        {cadastroManual && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            criar({
              tipo: "PALAVRA_CHAVE",
              chave: kw.chave,
              correspondencia: kw.correspondencia,
              status: "ATIVO",
              ajusteLancePct: Number(kw.lance),
              cliques: 0,
            }).then((ok) => {
              if (!ok) return
              setKw({ chave: "", correspondencia: "EXATA", lance: "0" })
              // abre a lista para mostrar a palavra-chave nova
              if (!kwAberto) escolherKwAberto(true)
            })
          }}
          className="ce-form-linha"
        >
          <Field label="Palavra-chave">
            <Input value={kw.chave} onChange={(e) => setKw({ ...kw, chave: e.target.value })} required />
          </Field>
          <Field label="Correspondência">
            <Select value={kw.correspondencia} onChange={(e) => setKw({ ...kw, correspondencia: e.target.value })}>
              {Object.entries(CORRESPONDENCIA_LABELS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </Select>
          </Field>
          <Field label="Lance %">
            <Input type="number" step="0.01" value={kw.lance} onChange={(e) => setKw({ ...kw, lance: e.target.value })} />
          </Field>
          <Button type="submit" disabled={busy} aria-label="Adicionar palavra-chave">Adicionar</Button>
        </form>
        )}
      </Bloco>

      <Bloco titulo="Dispositivos">
        <Tabela
          indices={devices}
          label={(i) => CHAVE_DISPOSITIVO_LABELS[i.chave as ChaveDispositivo] || i.chave}
          editId={editId}
          setEditId={setEditId}
          linhaForm={linhaForm}
          setLinhaForm={setLinhaForm}
          onRegistrar={registrarLinha}
          busy={busy}
          showRoi={false}
          cadastroManual={cadastroManual}
        />
      </Bloco>

      <Bloco titulo="Locais">
        {locais.length === 0 ? (
          <p className="ce-campanha-vazio">Nenhum local.</p>
        ) : (
          <Tabela
            indices={locais}
            editId={editId}
            setEditId={setEditId}
            linhaForm={linhaForm}
            setLinhaForm={setLinhaForm}
            onRegistrar={registrarLinha}
            busy={busy}
            showRoi
            cadastroManual={cadastroManual}
          />
        )}
        {cadastroManual && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            criar({ tipo: "LOCAL", chave: local.chave, status: "ATIVO", ajusteLancePct: Number(local.lance) })
              .then((ok) => { if (ok) setLocal({ chave: "", lance: "0" }) })
          }}
          className="ce-form-linha"
        >
          <Field label="Local">
            <Input value={local.chave} onChange={(e) => setLocal({ ...local, chave: e.target.value })} required />
          </Field>
          <Field label="Lance %">
            <Input type="number" step="0.01" value={local.lance} onChange={(e) => setLocal({ ...local, lance: e.target.value })} />
          </Field>
          <Button type="submit" disabled={busy} aria-label="Adicionar local">Adicionar</Button>
        </form>
        )}
      </Bloco>

      <Bloco titulo="Públicos">
        {publicos.length === 0 ? (
          <p className="ce-campanha-vazio">Nenhum público.</p>
        ) : (
          <Tabela
            indices={publicos}
            editId={editId}
            setEditId={setEditId}
            linhaForm={linhaForm}
            setLinhaForm={setLinhaForm}
            onRegistrar={registrarLinha}
            busy={busy}
            showRoi
            cadastroManual={cadastroManual}
          />
        )}
        {cadastroManual && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            criar({ tipo: "PUBLICO", chave: publico.chave, status: "ATIVO", ajusteLancePct: Number(publico.lance) })
              .then((ok) => { if (ok) setPublico({ chave: "", lance: "0" }) })
          }}
          className="ce-form-linha"
        >
          <Field label="Público">
            <Input value={publico.chave} onChange={(e) => setPublico({ ...publico, chave: e.target.value })} required />
          </Field>
          <Field label="Lance %">
            <Input type="number" step="0.01" value={publico.lance} onChange={(e) => setPublico({ ...publico, lance: e.target.value })} />
          </Field>
          <Button type="submit" disabled={busy} aria-label="Adicionar público">Adicionar</Button>
        </form>
        )}
      </Bloco>
    </Surface>
  )
}

function TRIO_ORDER(list: IndiceVigente[]) {
  const ordem = ["SMARTPHONE", "TABLET", "COMPUTADOR"]
  return [...list].sort((a, b) => ordem.indexOf(a.chave) - ordem.indexOf(b.chave))
}

/** `semTitulo`: o filho desenha o próprio título (ex.: cabeçalho de sanfona). */
function Bloco({ titulo, semTitulo, children }: { titulo: string; semTitulo?: boolean; children: ReactNode }) {
  return (
    <section className="ce-indice-bloco" aria-label={semTitulo ? titulo : undefined}>
      {!semTitulo && <h3>{titulo}</h3>}
      {children}
    </section>
  )
}


function Tabela({
  indices,
  extraHeader,
  extraCell,
  label,
  editId,
  setEditId,
  linhaForm,
  setLinhaForm,
  onRegistrar,
  onExcluir,
  busy,
  showRoi,
  cadastroManual,
}: {
  indices: IndiceVigente[]
  extraHeader?: ReactNode
  extraCell?: (i: IndiceVigente) => ReactNode
  label?: (i: IndiceVigente) => string
  editId: string | null
  setEditId: (id: string | null) => void
  linhaForm: LinhaForm
  setLinhaForm: (f: LinhaForm) => void
  onRegistrar: (id: string) => void
  onExcluir?: (i: IndiceVigente) => void
  busy: boolean
  showRoi: boolean
  cadastroManual: boolean
}) {
  function nomeDe(i: IndiceVigente) {
    return label ? label(i) : i.chave
  }

  function abrir(i: IndiceVigente) {
    if (editId === i.id) setEditId(null)
    else {
      setLinhaForm(emptyLinha(i.vigente))
      setEditId(i.id)
    }
  }

  function editor(i: IndiceVigente) {
    if (editId !== i.id) return null
    return (
      <form onSubmit={(e) => { e.preventDefault(); onRegistrar(i.id) }} className="ce-form-linha">
        <Field label="Status">
          <Select value={linhaForm.status} onChange={(e) => setLinhaForm({ ...linhaForm, status: e.target.value })}>
            {Object.entries(STATUS_INDICE_LABELS).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </Select>
        </Field>
        <Field label="Lance %">
          <Input type="number" step="0.01" value={linhaForm.ajusteLancePct} onChange={(e) => setLinhaForm({ ...linhaForm, ajusteLancePct: e.target.value })} required />
        </Field>
        <Field label="CPC"><Input type="number" step="0.0001" value={linhaForm.cpc} onChange={(e) => setLinhaForm({ ...linhaForm, cpc: e.target.value })} /></Field>
        <Field label="Cliques"><Input type="number" value={linhaForm.cliques} onChange={(e) => setLinhaForm({ ...linhaForm, cliques: e.target.value })} /></Field>
        <Field label="Impressões"><Input type="number" value={linhaForm.impressoes} onChange={(e) => setLinhaForm({ ...linhaForm, impressoes: e.target.value })} /></Field>
        <Field label="Vendas em dólar"><Input type="number" step="0.01" value={linhaForm.vendasConversao} onChange={(e) => setLinhaForm({ ...linhaForm, vendasConversao: e.target.value })} /></Field>
        <Field label="Custo da conversão"><Input type="number" step="0.01" value={linhaForm.custoConversao} onChange={(e) => setLinhaForm({ ...linhaForm, custoConversao: e.target.value })} /></Field>
        {showRoi && (
          <Field label="ROI"><Input type="number" step="0.0001" value={linhaForm.roi} onChange={(e) => setLinhaForm({ ...linhaForm, roi: e.target.value })} /></Field>
        )}
        <Button type="submit" disabled={busy}>Gravar linha</Button>
      </form>
    )
  }

  return (
    <>
      <div className="ce-indice-scroll ce-indice-table">
        <table className="ce-tabela">
          <thead>
            <tr>
              <th scope="col">Índice</th>
              {extraHeader}
              <th scope="col">Status</th>
              <th scope="col" data-num="true">Lance</th>
              <th scope="col" data-num="true">CPC</th>
              <th scope="col" data-num="true">Cliques</th>
              <th scope="col" data-num="true">Impressões</th>
              <th scope="col" data-num="true">Vendas em dólar</th>
              <th scope="col" data-num="true">Custo da conversão</th>
              {showRoi && <th scope="col" data-num="true">ROI</th>}
              {cadastroManual && <th scope="col" data-num="true">Ação</th>}
            </tr>
          </thead>
          <tbody>
            {indices.map((i) => {
              const nome = nomeDe(i)
              const status = i.vigente ? STATUS_INDICE_LABELS[i.vigente.status] || i.vigente.status : "sem dado"
              const lance = i.vigente ? pct(i.vigente.ajusteLancePct) : "sem dado"
              return (
                <FragmentRow key={i.id}>
                  <tr>
                    <td>{nome}</td>
                    {extraCell?.(i)}
                    <td>{status}</td>
                    <td data-num="true">{lance}</td>
                    <td data-num="true">{usd(i.vigente?.cpc)}</td>
                    <td data-num="true">{celula(i.vigente?.cliques)}</td>
                    <td data-num="true">{celula(i.vigente?.impressoes)}</td>
                    <td data-num="true">{usd(i.vigente?.vendasConversao)}</td>
                    <td data-num="true">{usd(i.vigente?.custoConversao)}</td>
                    {showRoi && <td data-num="true">{celula(i.vigente?.roi)}</td>}
                    {cadastroManual && (
                    <td data-num="true">
                      <span className="ce-tabela-acoes">
                        <button type="button" className="ce-indice-acao" aria-label={editId === i.id ? `Fechar registro de ${nome}` : `Registrar linha de ${nome}`} onClick={() => abrir(i)} disabled={busy}>
                          {editId === i.id ? "Fechar" : "Registrar"}
                        </button>
                        {onExcluir && (
                          <button type="button" className="ce-indice-acao" aria-label={`Excluir palavra-chave ${nome}`} onClick={() => onExcluir(i)} disabled={busy}>
                            Excluir
                          </button>
                        )}
                      </span>
                    </td>
                    )}
                  </tr>
                  {cadastroManual && editId === i.id && (
                    <tr data-editor="true">
                      <td colSpan={12}>{editor(i)}</td>
                    </tr>
                  )}
                </FragmentRow>
              )
            })}
          </tbody>
        </table>
      </div>
      <div className="ce-indice-cards">
        {indices.map((i) => {
          const nome = nomeDe(i)
          const status = i.vigente ? STATUS_INDICE_LABELS[i.vigente.status] || i.vigente.status : "sem dado"
          const lance = i.vigente ? pct(i.vigente.ajusteLancePct) : "sem dado"
          return (
            <article key={i.id} className="ce-indice-card">
              <h4 style={{ margin: 0, fontSize: "var(--text-sm)", fontWeight: 600 }}>{nome}</h4>
              <dl className="ce-campanha-ledger">
                <div><dt>Status</dt><dd>{status}</dd></div>
                <div><dt>Lance</dt><dd>{lance}</dd></div>
              </dl>
              {cadastroManual && (
              <span style={{ display: "flex", gap: "var(--space-xs)", flexWrap: "wrap" }}>
                <button type="button" className="ce-indice-acao" aria-label={editId === i.id ? `Fechar registro de ${nome}` : `Registrar linha de ${nome}`} onClick={() => abrir(i)} disabled={busy}>
                  {editId === i.id ? "Fechar" : "Registrar"}
                </button>
                {onExcluir && (
                  <button type="button" className="ce-indice-acao" aria-label={`Excluir palavra-chave ${nome}`} onClick={() => onExcluir(i)} disabled={busy}>
                    Excluir
                  </button>
                )}
              </span>
              )}
              {cadastroManual && editor(i)}
            </article>
          )
        })}
      </div>
    </>
  )
}

/** Célula numérica: traço em vez de "sem dado", para a tabela não virar texto. */
function celula(v: number | null | undefined) {
  return v == null ? "—" : num(v)
}

function FragmentRow({ children }: { children: ReactNode }) {
  return <>{children}</>
}
