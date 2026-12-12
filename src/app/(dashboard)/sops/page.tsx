import { db } from "@/lib/db"
import SopsClient from "./SopsClient"
import { PageHeader } from "@/components/ui/primitives"

export default async function SopsPage() {
  const [sops, personas] = await Promise.all([
    db.sop.findMany({
      include: {
        passos: { orderBy: { ordem: "asc" } },
        historico: { orderBy: { data: "desc" } },
        execucoes: {
          where: { personaUsada: { not: null } },
          orderBy: { iniciadaEm: "desc" },
          take: 3,
          select: { personaUsada: true, iniciadaEm: true },
        },
        _count: { select: { execucoes: true } },
      },
      orderBy: { updatedAt: "desc" },
    }),
    db.persona.findMany({ select: { slug: true }, orderBy: { nomeArtistico: "asc" } }),
  ])

  const data = sops.map((s) => ({
    id: s.id, titulo: s.titulo, categoria: s.categoria, versao: s.versao, status: s.status,
    descricao: s.descricao, gatilho: s.gatilho, execucoes: s._count.execucoes,
    passos: s.passos.map((p) => ({ id: p.id, titulo: p.titulo, descricao: p.descricao, ferramenta: p.ferramenta, campoVinculado: p.campoVinculado })),
    historico: s.historico.map((h) => ({ versao: h.versao, mudanca: h.mudanca, data: h.data.toISOString() })),
    execucoesPersona: s.execucoes.flatMap((e) => e.personaUsada ? [{ personaUsada: e.personaUsada, iniciadaEm: e.iniciadaEm.toISOString() }] : []),
  }))

  return (
    <div>
      <PageHeader
        kicker="Creator Engine"
        title="SOPs"
        description="Procedimentos operacionais versionados com execução guiada"
      />
      <SopsClient initial={data} personas={personas} />
    </div>
  )
}
