import { db } from "@/lib/db"
import Link from "next/link"
import {
  PLATAFORMA_ADS_LABELS,
  STATUS_CONTA_TRAFEGO_LABELS,
} from "@/lib/afiliados"
import { PageHeader, Button, EmptyState, Surface } from "@/components/ui/primitives"
import { AfiliadosMainNav } from "@/components/afiliados/afiliados-main-nav"
import { LimiaresClient } from "@/components/afiliados/limiares-client"
import { ConfiguracaoCapital } from "@/components/afiliados/configuracao-capital"
import { ContaMoedaFuso } from "@/components/afiliados/conta-moeda-fuso"
import { LIMIAR_DEFAULTS, LIMIAR_DESCRICOES, LIMIAR_SCHEMAS, type LimiarKey } from "@/lib/afiliados/limiares"

export default async function AfiliadosConfiguracaoPage() {
  const [contas, limiaresGlobais] = await Promise.all([
    db.contaTrafego.findMany({
      include: { _count: { select: { contasVinculadas: true, produtos: true, vendas: true } } },
      orderBy: { createdAt: "desc" },
    }),
    db.limiarGlobal.findMany(),
  ])
  const valorGlobal = new Map(limiaresGlobais.map((l) => [l.chave, l.valor]))
  const limiares = (Object.keys(LIMIAR_SCHEMAS) as LimiarKey[]).map((chave) => ({
    chave,
    descricao: LIMIAR_DESCRICOES[chave],
    padrao: LIMIAR_DEFAULTS[chave] as unknown,
    valor: (valorGlobal.get(chave) ?? null) as unknown,
  }))

  return (
    <div>
      <PageHeader
        kicker="Afiliados · Configuração"
        title="Configuração"
        description={`${contas.length} conta(s) de anúncios · limiares das regras e dos SOPs`}
        actions={
          <>
            <Link href="/afiliados/nova">
              <Button>+ Nova conta</Button>
            </Link>
          </>
        }
      />

      <AfiliadosMainNav />

      <ConfiguracaoCapital />

      <ContaMoedaFuso
        contas={contas.map((c) => ({
          slug: c.slug,
          nome: c.nome,
          currencyCode: c.currencyCode,
          timeZone: c.timeZone,
          googleAdsCustomerId: c.googleAdsCustomerId,
        }))}
      />

      <h2 style={{ fontSize: "var(--text-lg)", fontWeight: 700, marginBottom: "var(--space-sm)" }}>Contas de tráfego</h2>

      <div
        className="ce-animate-in"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))",
          gap: "var(--space-md)",
        }}
      >
        {contas.map((c) => (
          <Link key={c.id} href={`/afiliados/${c.slug}`} style={{ textDecoration: "none" }}>
            <Surface style={{ height: "100%", transition: "border-color 0.15s" }}>
              <p style={{ color: "var(--muted-foreground)", fontSize: 12, marginBottom: 4 }}>{PLATAFORMA_ADS_LABELS[c.plataforma]}</p>
              <h2 style={{ fontSize: 18, fontWeight: 600, color: "var(--foreground)", marginBottom: 4 }}>{c.nome}</h2>
              <p style={{ color: "var(--muted-foreground)", fontSize: 13, marginBottom: 12 }}>{c.slug}</p>
              <div style={{ display: "flex", gap: 12, fontSize: 12, color: "var(--muted-foreground)" }}>
                <span>{STATUS_CONTA_TRAFEGO_LABELS[c.status]}</span>
                <span>{c._count.produtos} produtos</span>
                <span>{c._count.vendas} vendas</span>
              </div>
            </Surface>
          </Link>
        ))}
        {contas.length === 0 && (
          <div style={{ gridColumn: "1 / -1" }}>
            <EmptyState className="ce-animate-in">
              <p style={{ fontSize: "var(--text-lg)", marginBottom: "var(--space-sm)" }}>Nenhuma conta de tráfego</p>
              <Link href="/afiliados/nova" className="ce-link-accent">Criar primeira conta</Link>
            </EmptyState>
          </div>
        )}
      </div>

      <h2 style={{ fontSize: "var(--text-lg)", fontWeight: 700, margin: "var(--space-lg) 0 var(--space-xs)" }}>Limiares</h2>
      <p style={{ fontSize: 12, color: "var(--muted-foreground)", marginBottom: "var(--space-sm)" }}>
        Critérios de decisão das regras da Fila e dos SOPs (fonte única — o SOP exibe, não copia). Override por produto continua na
        ficha do produto.
      </p>
      <LimiaresClient linhas={limiares} />
    </div>
  )
}
