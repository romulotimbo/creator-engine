import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import {
  assertPostbackKey,
  parsePostbackMediascalers,
  processarPostbackMediascalers,
} from "@/lib/afiliados/postback-mediascalers"

/**
 * Segundo postback de parceiro MediaScalers/Everflow.
 * Autenticado pelo query param `key` (`AFILIADOS_POSTBACK_TOKEN`).
 * Sem sessão NextAuth — a Everflow dispara GET e não manda header.
 */
export async function GET(req: Request) {
  const url = new URL(req.url)
  const tokenError = assertPostbackKey(url.searchParams.get("key"))
  if (tokenError) return tokenError

  const parsed = parsePostbackMediascalers(url.searchParams)
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: parsed.status })
  }
  if (parsed.skip) {
    return new NextResponse("OK", { status: 200, headers: { "Content-Type": "text/plain; charset=utf-8" } })
  }

  const resultado = await processarPostbackMediascalers(db, parsed.value)
  if (resultado.status === 200) {
    return new NextResponse(resultado.body, {
      status: 200,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    })
  }
  return NextResponse.json({ error: resultado.body }, { status: resultado.status })
}
