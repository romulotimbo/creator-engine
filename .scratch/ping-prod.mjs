import { PrismaClient } from "@prisma/client"

const p = new PrismaClient()
const rows = await p.$queryRaw`SELECT current_schema() AS schema, count(*)::int AS ofertas FROM "OfertaDecisao"`
console.log(JSON.stringify(rows))
await p.$disconnect()
