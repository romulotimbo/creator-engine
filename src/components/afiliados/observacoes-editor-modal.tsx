"use client"

import { useLayoutEffect, useState } from "react"
import { Button, FormActions, FormError, Modal, ModalCancel, ModalHeader, Textarea } from "@/components/ui/primitives"

const PREVIEW_LEN = 140

export function previewObservacoes(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? ""
  if (!trimmed) return null
  const firstLine = trimmed.split("\n")[0] ?? trimmed
  if (firstLine.length > PREVIEW_LEN) return `${firstLine.slice(0, PREVIEW_LEN)}…`
  return firstLine === trimmed ? firstLine : `${firstLine}…`
}

export function ObservacoesEntry({
  label,
  value,
  onOpen,
  comoSecao = false,
}: {
  label: string
  value: string | null
  onOpen: () => void
  /** true: o rótulo vira título de seção (h2), para blocos próprios como na ficha da campanha. */
  comoSecao?: boolean
}) {
  const preview = previewObservacoes(value)
  return (
    <div>
      {comoSecao ? (
        <h2 className="ce-ficha-section" style={{ marginTop: 0 }}>{label}</h2>
      ) : (
        <p style={{ fontSize: 11, fontWeight: 700, color: "var(--muted-foreground)", textTransform: "uppercase", marginBottom: 8 }}>
          {label}
        </p>
      )}
      <p style={{ fontSize: 13, color: preview ? "var(--text)" : "var(--muted-foreground)", margin: "0 0 10px", whiteSpace: "pre-wrap" }}>
        {preview ?? "Nenhuma observação ainda"}
      </p>
      <Button type="button" variant="ghost" onClick={onOpen}>
        {preview ? "Editar observações" : "Abrir observações"}
      </Button>
    </div>
  )
}

export function ObservacoesEditorModal({
  open,
  title,
  value,
  saving,
  error,
  onClose,
  onSave,
  maxWidth = "56rem",
  textareaRows = 18,
  textareaMinHeight = 320,
  submitLabel = "Salvar",
  hint,
}: {
  open: boolean
  title: string
  value: string | null
  saving?: boolean
  error?: string | null
  onClose: () => void
  onSave: (text: string | null) => void | Promise<void>
  maxWidth?: string
  textareaRows?: number
  textareaMinHeight?: number | string
  submitLabel?: string
  hint?: string
}) {
  const [draft, setDraft] = useState(value ?? "")

  useLayoutEffect(() => {
    if (open) setDraft(value ?? "")
  }, [open, value])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    await onSave(draft.trim() === "" ? null : draft)
  }

  const dirty = draft !== (value ?? "")

  return (
    <Modal open={open} onClose={onClose} maxWidth={maxWidth} dismissOnScrim={false} isDirty={dirty} busy={!!saving}>
      <form onSubmit={handleSubmit}>
        <ModalHeader title={title} onClose={onClose} />
        {hint && (
          <p style={{ fontSize: 12, color: "var(--muted-foreground)", margin: "0 0 12px", lineHeight: 1.45 }}>
            {hint}
          </p>
        )}
        <Textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          rows={textareaRows}
          style={{ minHeight: textareaMinHeight, resize: "vertical", fontFamily: "inherit", width: "100%" }}
          spellCheck
        />
        {error && <FormError>{error}</FormError>}
        <FormActions>
          <ModalCancel disabled={saving}>Cancelar</ModalCancel>
          <Button type="submit" disabled={saving}>{saving ? "Salvando…" : submitLabel}</Button>
        </FormActions>
      </form>
    </Modal>
  )
}
