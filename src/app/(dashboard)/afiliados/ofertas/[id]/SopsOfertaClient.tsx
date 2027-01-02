"use client"

import { useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { apiUrl } from "@/lib/api-url"
import { STATUS_SOP_LABELS } from "@/lib/utils"
import {
  campoPreenchido,
  campoVinculavel,
  formatarValorCampo,
  parseValorCampo,
  type CampoVinculavel,
} from "@/lib/sops/campos"
import type { SopsDaOferta, SopView, ExecucaoView } from "@/lib/sops/afiliados"
import {
  Badge,
  Button,
  EmptyState,
  FormActions,
  FormError,
  Input,
  Modal,
  ModalHeader,
  Select,
  Surface,
} from "@/components/ui/primitives"

export default function SopsOfertaClient(props: SopsDaOferta) {
  const router = useRouter()
  const [aberto, setAberto] = useState<{ sop: SopView; execucao: ExecucaoView | null } | null>(null)

  const execucaoAberta = (sopId: string) => props.execucoes.find((e) => e.sopId === sopId && e.status !== "concluida") ?? null
  const ultimaConcluida = (sopId: string) => props.execucoes.find((e) => e.sopId === sopId && e.status === "concluida") ?? null

  if (props.sops.length === 0) {
    return (
      <EmptyState>
        <p>
          Nenhum SOP de afiliados cadastrado. Crie em <a href="/sops" className="ce-link-accent">SOPs</a> com categoria
          “Afiliados” e um gatilho (ex.: <code>fase:ANALISE</code>).
        </p>
      </EmptyState>
    )
  }

  const recomendados = props.sops.filter((s) => s.motivo)
  const outros = props.sops.filter((s) => !s.motivo)

  function Card({ sop }: { sop: SopView }) {
    const emAndamento = execucaoAberta(sop.id)
    const concluida = ultimaConcluida(sop.id)
    return (
      <Surface style={{ padding: "var(--space-md)" }}>
        {sop.motivo && (
          <div style={{ marginBottom: 8 }}>
            <Badge variant="warning">📋 {sop.motivo}</Badge>
          </div>
        )}
        <p style={{ fontWeight: 600 }}>{sop.titulo}</p>
        <p style={{ fontSize: 11, color: "var(--muted-foreground)", marginTop: 2 }}>
          v{sop.versao} · {STATUS_SOP_LABELS[sop.status] ?? sop.status} · {sop.passos.length} passo(s)
          {sop.passos.some((p) => p.campoVinculado) && ` · ${sop.passos.filter((p) => p.campoVinculado).length} grava(m) na oferta`}
        </p>
        {sop.descricao && <p style={{ fontSize: 12, color: "var(--muted-foreground)", marginTop: 8 }}>{sop.descricao}</p>}
        <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 12, flexWrap: "wrap" }}>
          <Button onClick={() => setAberto({ sop, execucao: emAndamento })}>
            {emAndamento ? `Continuar (${emAndamento.passosConcluidos.length}/${sop.passos.length})` : "Iniciar"}
          </Button>
          {concluida && (
            <span style={{ fontSize: 12, color: "var(--muted-foreground)" }}>
              ✅ concluído em {concluida.concluidaEm?.slice(0, 10)} (v{concluida.versaoSop ?? "?"})
            </span>
          )}
        </div>
      </Surface>
    )
  }

  return (
    <>
      <p style={{ fontSize: 12, color: "var(--muted-foreground)", marginBottom: "var(--space-sm)" }}>
        SOPs recomendam — nunca bloqueiam a mudança de fase. Passos com campo vinculado gravam direto na oferta.
      </p>
      {recomendados.length > 0 && (
        <>
          <h3 style={{ fontSize: 14, fontWeight: 700, margin: "var(--space-sm) 0" }}>Recomendados agora</h3>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))", gap: "var(--space-md)" }}>
            {recomendados.map((s) => (
              <Card key={s.id} sop={s} />
            ))}
          </div>
        </>
      )}
      {outros.length > 0 && (
        <details style={{ marginTop: "var(--space-md)" }} open={recomendados.length === 0}>
          <summary style={{ cursor: "pointer", fontSize: 14, fontWeight: 700 }}>Outros SOPs de afiliados ({outros.length})</summary>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))", gap: "var(--space-md)", marginTop: "var(--space-sm)" }}>
            {outros.map((s) => (
              <Card key={s.id} sop={s} />
            ))}
          </div>
        </details>
      )}

      {aberto && (
        <ExecucaoModal
          sop={aberto.sop}
          execucao={aberto.execucao}
          alvo={props}
          onClose={() => setAberto(null)}
          onDone={() => {
            setAberto(null)
            router.refresh()
          }}
        />
      )}
    </>
  )
}

function ExecucaoModal({
  sop,
  execucao,
  alvo,
  onClose,
  onDone,
}: {
  sop: SopView
  execucao: ExecucaoView | null
  alvo: SopsDaOferta
  onClose: () => void
  onDone: () => void
}) {
  const [valores, setValores] = useState<Record<string, unknown>>(alvo.valores)
  const [manual, setManual] = useState<Record<string, boolean>>(() =>
    Object.fromEntries((execucao?.passosConcluidos ?? []).map((id) => [id, true])),
  )
  const [obs, setObs] = useState<Record<string, string>>(execucao?.observacoes ?? {})
  const [rascunho, setRascunho] = useState<Record<string, string>>({})
  const [salvandoCampo, setSalvandoCampo] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const concluido = useMemo(() => {
    const out: Record<string, boolean> = {}
    for (const p of sop.passos) {
      const campo = campoVinculavel(p.campoVinculado)
      out[p.id] = campo ? campoPreenchido(valores[p.campoVinculado!]) : !!manual[p.id]
    }
    return out
  }, [sop.passos, valores, manual])

  const total = sop.passos.length
  const feitos = sop.passos.filter((p) => concluido[p.id]).length
  const pctFeito = total ? Math.round((feitos / total) * 100) : 0

  async function gravarCampo(passoId: string, key: string, campo: CampoVinculavel) {
    setError(null)
    let valor: unknown
    try {
      valor = parseValorCampo(campo, rascunho[passoId] ?? "")
    } catch (e) {
      setError(e instanceof Error ? e.message : "Valor inválido")
      return
    }
    const alvoId = campo.alvo === "oferta" ? alvo.ofertaDecisaoId : alvo.produtoId
    if (!alvoId) {
      setError(
        campo.alvo === "produto"
          ? "Esta oferta ainda não virou produto — converta no Radar antes de preencher este campo."
          : "Produto sem oferta no Radar — este campo não se aplica.",
      )
      return
    }
    setSalvandoCampo(passoId)
    try {
      const url = campo.alvo === "oferta" ? `/api/afiliados/radar/${alvoId}` : `/api/produtos-afiliados/${alvoId}`
      const res = await fetch(apiUrl(url), {
        method: campo.alvo === "oferta" ? "PATCH" : "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [campo.campo]: valor }),
      })
      const b = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(typeof b.error === "string" ? b.error : "Falha ao gravar")
      setValores((v) => ({ ...v, [key]: valor }))
      setRascunho((r) => ({ ...r, [passoId]: "" }))
    } catch (e) {
      setError(e instanceof Error ? e.message : "Falha ao gravar")
    } finally {
      setSalvandoCampo(null)
    }
  }

  async function salvar(concluir: boolean) {
    setSaving(true)
    setError(null)
    try {
      const res = await fetch(apiUrl(`/api/sops/${sop.id}/executar`), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          execucaoId: execucao?.id ?? null,
          ofertaDecisaoId: alvo.ofertaDecisaoId,
          produtoId: alvo.produtoId,
          campanhaId: alvo.campanhaId,
          passosConcluidos: sop.passos.filter((p) => concluido[p.id]).map((p) => p.id),
          observacoes: Object.fromEntries(Object.entries(obs).filter(([, v]) => v.trim())),
          concluida: concluir,
        }),
      })
      const b = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(typeof b.error === "string" ? b.error : "Falha ao salvar")
      onDone()
    } catch (e) {
      setError(e instanceof Error ? e.message : "Falha ao salvar")
      setSaving(false)
    }
  }

  return (
    <Modal open onClose={onClose} maxWidth="720px">
      <ModalHeader title={`${sop.titulo} · v${sop.versao}`} onClose={onClose} />
      <div style={{ display: "flex", gap: 12, alignItems: "center", marginBottom: 16 }}>
        <div style={{ flex: 1 }}>
          <div className="ce-progress-track">
            <div className="ce-progress-fill" style={{ width: `${pctFeito}%` }} data-complete={pctFeito === 100 ? "true" : undefined} />
          </div>
        </div>
        <span style={{ color: "var(--muted-foreground)", fontSize: 13 }}>
          {feitos}/{total}
        </span>
      </div>

      <div style={{ marginBottom: 16, maxHeight: "60vh", overflowY: "auto" }}>
        {sop.passos.map((p, i) => {
          const campo = campoVinculavel(p.campoVinculado)
          const feito = concluido[p.id]
          return (
            <div
              key={p.id}
              style={{
                padding: "10px 12px",
                background: feito ? "color-mix(in oklch, var(--success) 12%, var(--background))" : "var(--background)",
                border: "1px solid var(--border)",
                borderRadius: 8,
                marginBottom: 6,
              }}
            >
              <div style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
                {campo ? (
                  <span style={{ marginTop: 2 }}>{feito ? "✅" : "⬜"}</span>
                ) : (
                  <input
                    type="checkbox"
                    checked={!!manual[p.id]}
                    onChange={(e) => setManual((m) => ({ ...m, [p.id]: e.target.checked }))}
                    style={{ marginTop: 3 }}
                    aria-label={`Concluir passo ${i + 1}`}
                  />
                )}
                <div style={{ flex: 1 }}>
                  <p style={{ fontSize: 14, fontWeight: 600 }}>
                    {i + 1}. {p.titulo}
                  </p>
                  {p.descricao && <p style={{ color: "var(--muted-foreground)", fontSize: 12, marginTop: 2 }}>{p.descricao}</p>}
                  {p.ferramenta && <span style={{ color: "var(--accent)", fontSize: 11 }}>⚙ {p.ferramenta}</span>}

                  {campo && (
                    <div style={{ marginTop: 8 }}>
                      <p style={{ fontSize: 12 }}>
                        <span style={{ color: "var(--muted-foreground)" }}>{campo.label}: </span>
                        <strong>{formatarValorCampo(campo, valores[p.campoVinculado!]) || "não preenchido"}</strong>
                      </p>
                      <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
                        {campo.tipo === "boolean" ? (
                          <Select value={rascunho[p.id] ?? ""} onChange={(e) => setRascunho((r) => ({ ...r, [p.id]: e.target.value }))}>
                            <option value="">{feito ? "alterar…" : "escolha…"}</option>
                            <option value="true">Sim</option>
                            <option value="false">Não</option>
                          </Select>
                        ) : (
                          <Input
                            value={rascunho[p.id] ?? ""}
                            onChange={(e) => setRascunho((r) => ({ ...r, [p.id]: e.target.value }))}
                            placeholder={feito ? "alterar valor" : campo.label}
                          />
                        )}
                        <Button
                          variant="ghost"
                          disabled={salvandoCampo === p.id || !(rascunho[p.id] ?? "").trim()}
                          onClick={() => gravarCampo(p.id, p.campoVinculado!, campo)}
                        >
                          {salvandoCampo === p.id ? "Gravando…" : "Gravar na oferta"}
                        </Button>
                      </div>
                    </div>
                  )}

                  <Input
                    style={{ marginTop: 6, fontSize: 12 }}
                    value={obs[p.id] ?? ""}
                    onChange={(e) => setObs((o) => ({ ...o, [p.id]: e.target.value }))}
                    placeholder="observação (opcional)"
                  />
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {error && <FormError>{error}</FormError>}

      <FormActions>
        <div />
        <div className="ce-form-actions-end">
          <Button variant="ghost" onClick={() => salvar(false)} disabled={saving}>
            Salvar progresso
          </Button>
          <Button onClick={() => salvar(true)} disabled={saving || feitos < total}>
            Concluir execução
          </Button>
        </div>
      </FormActions>
    </Modal>
  )
}
