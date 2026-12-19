"use client"

import { createContext, useContext, useState, type FormEvent, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import { ModalOfertaForm, type OfertaFormData } from "@/components/afiliados/modal-oferta-form"
import { ModalMigrarCampanha } from "@/components/afiliados/modal-migrar-campanha"
import { Button, Field, FormActions, FormError, Input, Modal, ModalHeader, Select } from "@/components/ui/primitives"
import { STATUS_PRODUTO_LABELS } from "@/lib/afiliados"
import { apiUrl } from "@/lib/api-url"
import { urlCampanha } from "@/lib/afiliados/urls"

export type ProdutoOperacao = {
  id: string
  nomeCurto: string | null
  status: string
  comissaoValor: number | null
  budgetTesteAlocado: number | null
  cpaAlvoBreakeven: number | null
  dataInicioTeste: string | null
  domainUsed: string | null
  linkLanding: string | null
  linkCheckout: string | null
  criterioPausa: string | null
  criterioEscala: string | null
}

type Acao = "radar" | "operacao" | "go" | "campanha"

type Ctx = {
  oferta: OfertaFormData | null
  produto: ProdutoOperacao | null
  abrir: (acao: Acao) => void
}

const FichaCtx = createContext<Ctx | null>(null)

function useFicha() {
  const ctx = useContext(FichaCtx)
  if (!ctx) throw new Error("OfertaFichaProvider ausente")
  return ctx
}

export function OfertaFichaProvider({
  ofertaId,
  oferta,
  produto,
  children,
}: {
  /** Id canônico da oferta na URL (OfertaDecisao ou produto sem Radar). */
  ofertaId: string
  oferta: OfertaFormData | null
  produto: ProdutoOperacao | null
  children: ReactNode
}) {
  const router = useRouter()
  const [acao, setAcao] = useState<Acao | null>(null)

  function fechar() {
    setAcao(null)
  }

  function salvo() {
    setAcao(null)
    router.refresh()
  }

  return (
    <FichaCtx.Provider value={{ oferta, produto, abrir: setAcao }}>
      {children}
      {acao === "radar" && oferta?.id && (
        <ModalOfertaForm initialData={oferta} onClose={fechar} onSuccess={salvo} />
      )}
      {acao === "go" && oferta?.id && (
        <ModalMigrarCampanha
          ofertaId={oferta.id}
          ofertaNome={oferta.nome}
          comissaoValor={oferta.comissaoValor ?? null}
          onClose={fechar}
          onSuccess={salvo}
        />
      )}
      {acao === "operacao" && produto && <ModalOperacao produto={produto} onClose={fechar} onSuccess={salvo} />}
      {acao === "campanha" && produto && (
        <ModalCampanha produtoId={produto.id} onClose={fechar} onCreated={(id) => router.push(urlCampanha({ campanhaId: id, ofertaId }))} />
      )}
    </FichaCtx.Provider>
  )
}

export function OfertaFichaBotao({
  acao,
  children,
  variant = "ghost",
}: {
  acao: Acao
  children: ReactNode
  variant?: "primary" | "ghost" | "danger"
}) {
  const { abrir } = useFicha()
  return (
    <Button type="button" variant={variant} onClick={() => abrir(acao)}>
      {children}
    </Button>
  )
}

function numPreenchido(v: string) {
  const t = v.trim()
  if (!t) return undefined
  const n = Number(t)
  return Number.isFinite(n) ? n : undefined
}

function ModalOperacao({
  produto,
  onClose,
  onSuccess,
}: {
  produto: ProdutoOperacao
  onClose: () => void
  onSuccess: () => void
}) {
  const [nomeCurto, setNomeCurto] = useState(produto.nomeCurto ?? "")
  const [status, setStatus] = useState(produto.status)
  const [comissao, setComissao] = useState(produto.comissaoValor != null ? String(produto.comissaoValor) : "")
  const [budget, setBudget] = useState(produto.budgetTesteAlocado != null ? String(produto.budgetTesteAlocado) : "")
  const [cpa, setCpa] = useState(produto.cpaAlvoBreakeven != null ? String(produto.cpaAlvoBreakeven) : "")
  const [inicio, setInicio] = useState(produto.dataInicioTeste?.slice(0, 10) ?? "")
  const [dominio, setDominio] = useState(produto.domainUsed ?? "")
  const [landing, setLanding] = useState(produto.linkLanding ?? "")
  const [checkout, setCheckout] = useState(produto.linkCheckout ?? "")
  const [pausa, setPausa] = useState(produto.criterioPausa ?? "")
  const [escala, setEscala] = useState(produto.criterioEscala ?? "")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function salvar(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError(null)
    try {
      const res = await fetch(apiUrl(`/api/produtos-afiliados/${produto.id}`), {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status,
          nomeCurto: nomeCurto.trim() || null,
          ...(numPreenchido(comissao) !== undefined ? { comissaoValor: numPreenchido(comissao) } : {}),
          ...(numPreenchido(budget) !== undefined ? { budgetTesteAlocado: numPreenchido(budget) } : {}),
          ...(numPreenchido(cpa) !== undefined ? { cpaAlvoBreakeven: numPreenchido(cpa) } : {}),
          ...(inicio ? { dataInicioTeste: new Date(`${inicio}T00:00:00.000Z`).toISOString() } : {}),
          domainUsed: dominio || null,
          linkLanding: landing || null,
          linkCheckout: checkout || null,
          criterioPausa: pausa || null,
          criterioEscala: escala || null,
        }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(typeof body.error === "string" ? body.error : "Não foi possível salvar a operação.")
      onSuccess()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Não foi possível salvar a operação.")
      setSaving(false)
    }
  }

  return (
    <Modal open onClose={onClose} maxWidth="640px">
      <form onSubmit={salvar}>
        <ModalHeader title="Editar operação" onClose={onClose} />
        <p style={{ fontSize: 12, color: "var(--muted-foreground)", marginBottom: 12 }}>
          Estes campos são do produto. A comissão do Radar não muda aqui.
        </p>
        {error && <FormError>{error}</FormError>}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <Field label="Nome curto">
            <Input value={nomeCurto} onChange={(e) => setNomeCurto(e.target.value)} placeholder="Ex: Pineal XT" />
          </Field>
          <Field label="Status">
            <Select value={status} onChange={(e) => setStatus(e.target.value)}>
              {Object.entries(STATUS_PRODUTO_LABELS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </Select>
          </Field>
          <Field label="Comissão (USD)">
            <Input value={comissao} onChange={(e) => setComissao(e.target.value)} inputMode="decimal" />
          </Field>
          <Field label="Budget de teste">
            <Input value={budget} onChange={(e) => setBudget(e.target.value)} inputMode="decimal" />
          </Field>
          <Field label="CPA alvo (breakeven)">
            <Input value={cpa} onChange={(e) => setCpa(e.target.value)} inputMode="decimal" />
          </Field>
          <Field label="Início do teste">
            <Input type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} />
          </Field>
          <Field label="Domínio">
            <Input value={dominio} onChange={(e) => setDominio(e.target.value)} />
          </Field>
          <Field label="Landing">
            <Input value={landing} onChange={(e) => setLanding(e.target.value)} />
          </Field>
          <Field label="Checkout">
            <Input value={checkout} onChange={(e) => setCheckout(e.target.value)} />
          </Field>
        </div>
        <Field label="Critério de pausa">
          <Input value={pausa} onChange={(e) => setPausa(e.target.value)} />
        </Field>
        <Field label="Critério de escala">
          <Input value={escala} onChange={(e) => setEscala(e.target.value)} />
        </Field>
        <FormActions>
          <Button type="button" variant="ghost" onClick={onClose} disabled={saving}>Cancelar</Button>
          <Button type="submit" disabled={saving}>{saving ? "Salvando…" : "Salvar operação"}</Button>
        </FormActions>
      </form>
    </Modal>
  )
}

function ModalCampanha({
  produtoId,
  onClose,
  onCreated,
}: {
  produtoId: string
  onClose: () => void
  onCreated: (id: string) => void
}) {
  const [nome, setNome] = useState("")
  const [geo, setGeo] = useState("")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function salvar(e: FormEvent) {
    e.preventDefault()
    if (!nome.trim()) return
    setSaving(true)
    setError(null)
    try {
      const res = await fetch(apiUrl(`/api/afiliados/produtos/${produtoId}/campanhas`), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nomeCampanhaGoogleAds: nome.trim(), geo: geo || null }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(typeof body.error === "string" ? body.error : "Não foi possível criar a campanha.")
      if (typeof body.id !== "string") throw new Error("A campanha foi criada sem identificador.")
      onCreated(body.id)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Não foi possível criar a campanha.")
      setSaving(false)
    }
  }

  return (
    <Modal open onClose={onClose} maxWidth="480px">
      <form onSubmit={salvar}>
        <ModalHeader title="Nova campanha" onClose={onClose} />
        {error && <FormError>{error}</FormError>}
        <Field label="Nome no Google Ads">
          <Input value={nome} onChange={(e) => setNome(e.target.value)} required />
        </Field>
        <Field label="Geo">
          <Input value={geo} onChange={(e) => setGeo(e.target.value)} placeholder="US" />
        </Field>
        <FormActions>
          <Button type="button" variant="ghost" onClick={onClose} disabled={saving}>Cancelar</Button>
          <Button type="submit" disabled={saving}>{saving ? "Criando…" : "Criar campanha"}</Button>
        </FormActions>
      </form>
    </Modal>
  )
}
