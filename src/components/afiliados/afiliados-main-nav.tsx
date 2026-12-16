"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"

/**
 * Navegação de Afiliados em 3 abas (afiliados-visao-gerencial, F3):
 * Painel (retorno, decisões, novas ofertas, saúde) · Ofertas (lista única por
 * fase + ficha) · Configuração (contas, limiares). Radar, Catálogo, Fila e
 * Não-Reconciliados continuam acessíveis por URL e por links dessas abas.
 *
 * `acoes` (opcional): ações da página, alinhadas à direita na mesma linha das abas.
 */
const MAIN_TABS = [
  { href: "/afiliados", label: "📊 Painel", ativo: (p: string) => p === "/afiliados" || p.startsWith("/afiliados/fila") || p.startsWith("/afiliados/nao-reconciliados") },
  {
    href: "/afiliados/ofertas",
    label: "🎯 Ofertas",
    ativo: (p: string) =>
      ["/afiliados/ofertas", "/afiliados/radar", "/afiliados/produtos", "/afiliados/campanhas"].some((x) => p.startsWith(x)),
  },
  { href: "/afiliados/configuracao", label: "⚙️ Configuração", ativo: (p: string) => p.startsWith("/afiliados/configuracao") || p === "/afiliados/nova" },
]

export function AfiliadosMainNav({ acoes }: { acoes?: React.ReactNode }) {
  const pathname = usePathname()

  const abas = (
    <nav
      className="ce-persona-nav"
      aria-label="Afiliados"
      style={acoes ? { margin: 0 } : { marginBottom: "var(--space-md)", marginTop: "var(--space-sm)" }}
    >
      {MAIN_TABS.map((tab) => {
        const ativo = tab.ativo(pathname)
        return (
          <Link key={tab.href} href={tab.href} data-active={ativo} aria-current={ativo ? "page" : undefined} className="ce-nav-tab">
            {tab.label}
          </Link>
        )
      })}
    </nav>
  )

  if (!acoes) return abas

  return (
    <div className="ce-afiliados-barra">
      {abas}
      <div className="ce-afiliados-barra-acoes">{acoes}</div>
    </div>
  )
}
