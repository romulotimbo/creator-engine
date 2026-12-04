"use client"

import Link from "next/link"
import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { tk } from "@/lib/tokens"

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "ghost" | "danger"
  fullWidth?: boolean
}

export function Button({
  variant = "primary",
  fullWidth,
  className = "",
  type = "button",
  children,
  ...props
}: ButtonProps) {
  const variantClass =
    variant === "primary" ? "ce-btn-primary" : variant === "danger" ? "ce-btn-danger" : "ce-btn-ghost"
  return (
    <button
      type={type}
      className={`ce-btn ${variantClass} ${className}`}
      style={fullWidth ? { width: "100%" } : undefined}
      {...props}
    >
      {children}
    </button>
  )
}

export function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input className="ce-input" {...props} />
}

export function Textarea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className="ce-input" {...props} />
}

export function Select({ children, ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className="ce-input" {...props}>
      {children}
    </select>
  )
}

export function Label({ children, htmlFor }: { children: React.ReactNode; htmlFor?: string }) {
  return (
    <label className="ce-label" htmlFor={htmlFor}>
      {children}
    </label>
  )
}

export function PageHeader({
  kicker,
  title,
  description,
  actions,
  glow = false,
}: {
  kicker?: string
  title: string
  description?: string
  actions?: React.ReactNode
  glow?: boolean
}) {
  return (
    <header className="ce-page-header ce-animate-in">
      <div>
        {kicker && <p className="ce-kicker" style={{ marginBottom: "var(--space-sm)" }}>{kicker}</p>}
        <h1
          className={`font-display${glow ? " phosphor-glow" : ""}`}
          style={{
            fontSize: "var(--text-2xl)",
            fontWeight: 700,
            color: tk.accent,
            marginBottom: description ? "var(--space-xs)" : 0,
            lineHeight: 1.1,
          }}
        >
          {title}
        </h1>
        {description && (
          <p style={{ color: tk.muted, fontSize: "var(--text-sm)", maxWidth: "48ch", marginTop: "var(--space-xs)" }}>
            {description}
          </p>
        )}
      </div>
      {actions && <div className="ce-page-header-actions">{actions}</div>}
    </header>
  )
}

export function PersonaBreadcrumb({ slug, section }: { slug: string; section: string }) {
  return (
    <nav className="ce-persona-crumb" aria-label="Breadcrumb">
      <Link href={`/personas/${slug}`}>@{slug}</Link>
      {" / "}
      <span>{section}</span>
    </nav>
  )
}

export function PersonaPageHeader({
  slug,
  title,
  description,
  actions,
}: {
  slug: string
  title: string
  description?: string
  actions?: React.ReactNode
}) {
  return (
    <header className="ce-page-header ce-animate-in">
      <div>
        <PersonaBreadcrumb slug={slug} section={title} />
        <h1
          className="font-display"
          style={{
            fontSize: "var(--text-xl)",
            fontWeight: 700,
            color: tk.fg,
            marginBottom: description ? "var(--space-xs)" : 0,
            lineHeight: 1.1,
          }}
        >
          {title}
        </h1>
        {description && (
          <p style={{ color: tk.muted, fontSize: "var(--text-sm)", maxWidth: "48ch" }}>{description}</p>
        )}
      </div>
      {actions && <div className="ce-page-header-actions">{actions}</div>}
    </header>
  )
}

export function PersonaSubnav({
  slug,
  links,
  activeHref,
}: {
  slug: string
  links: { href: string; label: string }[]
  activeHref?: string
}) {
  return (
    <nav className="ce-persona-nav" aria-label={`Navegação @${slug}`}>
      {links.map(link => {
        const active = activeHref ? link.href === activeHref : false
        return (
          <Link key={link.href} href={link.href} data-active={active}>
            <button type="button">{link.label}</button>
          </Link>
        )
      })}
    </nav>
  )
}

export function Surface({
  children,
  className = "",
  style,
}: {
  children: React.ReactNode
  className?: string
  style?: React.CSSProperties
}) {
  return (
    <div className={`ce-surface ${className}`} style={style}>
      {children}
    </div>
  )
}

export function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h2 className="ce-section-title">{children}</h2>
}

export function EmptyState({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`ce-empty-state ${className}`}>{children}</div>
}

const ModalContext = createContext<{ titleId: string; requestClose: () => void } | null>(null)

export function ModalHeader({ title, onClose }: { title: string; onClose: () => void }) {
  const ctx = useContext(ModalContext)
  return (
    <div className="ce-modal-header">
      <h2 id={ctx?.titleId}>{title}</h2>
      <button type="button" className="ce-modal-close" onClick={ctx?.requestClose ?? onClose} aria-label="Fechar">
        ✕
      </button>
    </div>
  )
}

export function ModalCancel({ children = "Cancelar", disabled }: { children?: React.ReactNode; disabled?: boolean }) {
  const ctx = useContext(ModalContext)
  return (
    <Button type="button" variant="ghost" disabled={disabled} onClick={() => (ctx?.requestClose ?? undefined)?.()}>
      {children}
    </Button>
  )
}

export function FormError({ children }: { children: React.ReactNode }) {
  return <p className="ce-error" role="alert">{children}</p>
}

export function FormActions({ children }: { children: React.ReactNode }) {
  return <div className="ce-form-actions">{children}</div>
}

export function Field({
  label,
  htmlFor,
  children,
  className = "",
}: {
  label: string
  htmlFor?: string
  children: React.ReactNode
  className?: string
}) {
  // Com htmlFor explícito mantém <label htmlFor> como irmão; sem ele, envolve o
  // controle num <label> real para associação implícita (a11y + getByLabel).
  if (htmlFor) {
    return (
      <div className={`ce-field ${className}`}>
        <Label htmlFor={htmlFor}>{label}</Label>
        {children}
      </div>
    )
  }
  return (
    <label className={`ce-field ${className}`}>
      <span className="ce-label">{label}</span>
      {children}
    </label>
  )
}

export function StatCard({
  label,
  value,
  sub,
  tone,
  children,
}: {
  label: string
  value?: React.ReactNode
  sub?: React.ReactNode
  tone?: "warning" | "default"
  children?: React.ReactNode
}) {
  return (
    <div className="ce-stat-strip" data-tone={tone}>
      <p className="ce-kicker">{label}</p>
      {value != null && <p className="ce-stat-value" style={{ fontSize: "var(--text-xl)" }}>{value}</p>}
      {sub}
      {children}
    </div>
  )
}

type ModalEntry = {
  id: string
  overlay: HTMLElement | null
  opener: HTMLElement | null
}

const modalStack: ModalEntry[] = []
const inerted = new Set<HTMLElement>()

const FOCUSABLE = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled]):not([type='hidden'])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(",")

function focusables(root: HTMLElement) {
  return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.getClientRects().length > 0)
}

function focusEntry(panel: HTMLElement) {
  const nodes = focusables(panel)
  const field = nodes.find((el) => /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName))
  ;(field ?? nodes[0] ?? panel).focus()
}

function syncModalStack() {
  inerted.forEach((el) => el.removeAttribute("inert"))
  inerted.clear()
  const top = modalStack[modalStack.length - 1]
  modalStack.forEach((entry, index) => {
    const overlay = entry.overlay
    if (!overlay) return
    overlay.style.zIndex = String(10000 + index * 20)
    if (entry === top) delete overlay.dataset.buried
    else overlay.dataset.buried = "true"
  })
  const main = document.querySelector<HTMLElement>(".ce-main")
  if (!top) {
    document.body.style.overflow = ""
    if (main) main.style.overflow = ""
    return
  }
  document.body.style.overflow = "hidden"
  if (main) main.style.overflow = "hidden"
  document.querySelectorAll<HTMLElement>("body > *").forEach((el) => {
    if (el === top.overlay) return
    el.setAttribute("inert", "")
    inerted.add(el)
  })
}

/** Modal em portal (document.body) — evita ficar atrás de cards com ce-animate-in. */
export function Modal({
  open,
  onClose,
  children,
  maxWidth = "42rem",
  dismissOnScrim = true,
  isDirty = false,
  busy = false,
}: {
  open: boolean
  onClose: () => void
  children: React.ReactNode
  maxWidth?: string
  /** Formulário passa false: o scrim não descarta o que foi digitado. */
  dismissOnScrim?: boolean
  isDirty?: boolean
  busy?: boolean
}) {
  const [mounted, setMounted] = useState(false)
  const titleId = useId()
  const overlayRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const onCloseRef = useRef(onClose)
  const dismissRef = useRef(dismissOnScrim)
  const dirtyRef = useRef(isDirty)
  const busyRef = useRef(busy)
  onCloseRef.current = onClose
  dismissRef.current = dismissOnScrim
  dirtyRef.current = isDirty
  busyRef.current = busy

  const requestClose = useCallback(() => {
    if (busyRef.current) return
    if (dirtyRef.current && !window.confirm("Descartar as alterações?")) return
    onCloseRef.current()
  }, [])

  useEffect(() => setMounted(true), [])

  useLayoutEffect(() => {
    if (!open || !overlayRef.current || !panelRef.current) return
    const entry: ModalEntry = {
      id: titleId,
      overlay: overlayRef.current,
      opener: document.activeElement instanceof HTMLElement ? document.activeElement : null,
    }
    modalStack.push(entry)
    syncModalStack()
    const panel = panelRef.current
    if (panel) focusEntry(panel)

    function onKey(e: KeyboardEvent) {
      if (modalStack[modalStack.length - 1] !== entry) return
      if (e.key === "Escape") {
        e.preventDefault()
        e.stopPropagation()
        requestClose()
        return
      }
      if (e.key !== "Tab") return
      const root = panelRef.current
      if (!root) return
      const nodes = focusables(root)
      if (nodes.length === 0) {
        e.preventDefault()
        root.focus()
        return
      }
      const first = nodes[0]
      const last = nodes[nodes.length - 1]
      const active = document.activeElement
      const outside = !(active instanceof Node) || !root.contains(active)
      if (e.shiftKey && (active === first || outside)) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && (active === last || outside)) {
        e.preventDefault()
        first.focus()
      }
    }
    document.addEventListener("keydown", onKey)
    return () => {
      document.removeEventListener("keydown", onKey)
      const index = modalStack.indexOf(entry)
      if (index >= 0) modalStack.splice(index, 1)
      syncModalStack()
      const back = entry.opener
      const next = modalStack[modalStack.length - 1]
      if (back && document.contains(back) && (!next || next.overlay?.contains(back) || !next.overlay)) {
        back.focus()
      } else if (next?.overlay) {
        const panel = next.overlay.querySelector<HTMLElement>(".ce-modal-panel")
        if (panel) focusEntry(panel)
      }
    }
  }, [open, mounted, requestClose, titleId])

  if (!open || !mounted) return null

  return createPortal(
    <ModalContext.Provider value={{ titleId, requestClose }}>
      <div
        ref={overlayRef}
        className="ce-modal-overlay"
        onClick={() => {
          if (!dismissRef.current) return
          requestClose()
        }}
      >
        <div
          ref={panelRef}
          className="ce-modal-panel"
          style={{ ["--ce-modal-max" as string]: maxWidth }}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          aria-busy={busy || undefined}
          tabIndex={-1}
          onClick={(e) => e.stopPropagation()}
        >
          {children}
        </div>
      </div>
    </ModalContext.Provider>,
    document.body,
  )
}

export function Badge({
  children,
  variant = "default",
  style,
  className = "",
}: {
  children: React.ReactNode
  variant?: "default" | "secondary" | "outline" | "warning" | "danger"
  style?: React.CSSProperties
  className?: string
}) {
  const bg =
    variant === "default"
      ? "var(--accent)"
      : variant === "secondary"
      ? "rgba(255,255,255,0.12)"
      : variant === "warning"
      ? "var(--warning)"
      : variant === "danger"
      ? "var(--danger)"
      : "rgba(255,255,255,0.06)"

  const fg =
    variant === "default" || variant === "danger"
      ? "#ffffff"
      : variant === "warning"
      ? "#000000"
      : "rgba(255,255,255,0.85)"

  const border =
    variant === "outline"
      ? "1px solid rgba(255,255,255,0.18)"
      : variant === "secondary"
      ? "1px solid rgba(255,255,255,0.1)"
      : "none"

  return (
    <span
      className={`ce-badge ${className}`}
      style={{
        display: "inline-flex",
        alignItems: "center",
        padding: "2px 8px",
        borderRadius: 9999,
        fontSize: "11px",
        fontWeight: 600,
        backgroundColor: bg,
        color: fg,
        border,
        whiteSpace: "nowrap",
        ...style,
      }}
    >
      {children}
    </span>
  )
}

