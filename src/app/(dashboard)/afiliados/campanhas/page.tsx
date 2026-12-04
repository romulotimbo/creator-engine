import Link from "next/link"
import { db } from "@/lib/db"
import { STATUS_OPERACIONAL_LABELS } from "@/lib/afiliados"
import { AfiliadosMainNav } from "@/components/afiliados/afiliados-main-nav"
import { PageHeader } from "@/components/ui/primitives"

export default async function CampanhasPage() {
  const campanhas = await db.campanha.findMany({
    orderBy: { nomeCampanhaGoogleAds: "asc" },
    select: {
      id: true,
      nomeCampanhaGoogleAds: true,
      status: true,
      geo: true,
      produto: { select: { id: true, nome: true } },
    },
  })

  return (
    <div>
      <PageHeader
        title="Campanhas"
        description="Cada campanha abre a partir do produto. Esta lista é o atalho quando o endereço não traz um id."
      />
      <AfiliadosMainNav />
      {campanhas.length === 0 ? (
        <p style={{ color: "var(--muted-foreground)" }}>
          Nenhuma campanha cadastrada.{" "}
          <Link href="/afiliados/produtos" className="ce-link-accent">Abra um produto para criar uma.</Link>
        </p>
      ) : (
        <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: "var(--space-sm)" }}>
          {campanhas.map((c) => (
            <li key={c.id} style={{ border: "1px solid var(--border)", borderRadius: "var(--radius)", padding: "var(--space-md)", background: "var(--surface)" }}>
              <Link href={`/afiliados/campanhas/${c.id}`} className="ce-link-accent" style={{ fontWeight: 600 }}>
                {c.nomeCampanhaGoogleAds}
              </Link>
              <p style={{ margin: "0.35rem 0", fontSize: 13, color: "var(--muted-foreground)" }}>
                {STATUS_OPERACIONAL_LABELS[c.status] || c.status}
                {" · "}
                {c.geo?.trim() ? c.geo : "sem geo"}
              </p>
              <Link href={`/afiliados/produtos/${c.produto.id}`} className="ce-link-accent" style={{ fontSize: 13 }}>
                {c.produto.nome}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
