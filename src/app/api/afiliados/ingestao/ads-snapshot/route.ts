import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import { assertIngestToken } from "@/lib/afiliados/ingestao"
import { parseAdloopSnapshot } from "@/lib/afiliados/ingestao-adloop"
import { processarAdloopSnapshot } from "@/lib/afiliados/ingestao-adloop-processar"

/**
 * Snapshot AdLoop 1.0.0 (n8n na VPN). Autenticado por AFILIADOS_INGEST_TOKEN
 * (X-Ingest-Token). Não chama o Google Ads. partial_success responde 200.
 */
export async function POST(req: Request) {
  const tokenError = assertIngestToken(req)
  if (tokenError) return tokenError

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: "Corpo inválido — JSON esperado" }, { status: 422 })
  }

  const parsed = parseAdloopSnapshot(body)
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 422 })
  }

  try {
    const resumo = await processarAdloopSnapshot(db, parsed.payload)
    return NextResponse.json(resumo)
  } catch (e: unknown) {
    const err = e as { message?: string }
    return NextResponse.json({ error: err.message ?? "Erro ao processar snapshot AdLoop" }, { status: 500 })
  }
}
