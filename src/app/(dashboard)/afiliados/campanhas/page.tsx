import Link from "next/link"
import { db } from "@/lib/db"
import { STATUS_OPERACIONAL_LABELS } from "@/lib/afiliados"
import { AfiliadosMainNav } from "@/components/afiliados/afiliados-main-nav"
import { PageHeader, Surface, EmptyState } from "@/components/ui/primitives"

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
        kicker="Afiliados"
        title="Campanhas"
        description="Cada campanha abre a partir do produto. Esta lista é o atalho quando o endereço não traz um id."
      />
      <AfiliadosMainNav />
      {campanhas.length === 0 ? (
        <EmptyState>
          <p>
            Nenhuma campanha cadastrada.{" "}
            <Link href="/afiliados/produtos" className="ce-link-accent">Abra um produto para criar uma.</Link>
          </p>
        </EmptyState>
      ) : (
        <Surface className="ce-ofertas-scroll">
          <table className="ce-tabela">
            <thead>
              <tr>
                <th scope="col">Campanha</th>
                <th scope="col">Status</th>
                <th scope="col">Geo</th>
                <th scope="col">Produto</th>
              </tr>
            </thead>
            <tbody>
              {campanhas.map((c) => (
                <tr key={c.id}>
                  <td>
                    <Link href={`/afiliados/campanhas/${c.id}`} className="ce-link-accent ce-ofertas-nome">
                      {c.nomeCampanhaGoogleAds}
                    </Link>
                  </td>
                  <td>{STATUS_OPERACIONAL_LABELS[c.status] || c.status}</td>
                  <td>{c.geo?.trim() ? c.geo : <span style={{ color: "var(--muted-foreground)" }}>sem geo</span>}</td>
                  <td>
                    <Link href={`/afiliados/produtos/${c.produto.id}`} className="ce-link-accent">
                      {c.produto.nome}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Surface>
      )}
    </div>
  )
}
