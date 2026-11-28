import { execFileSync, spawnSync } from "node:child_process"

const raw = execFileSync(
  "ssh",
  ["-o", "BatchMode=yes", "romulohub", "docker exec creator-engine-api printenv DATABASE_URL"],
  { encoding: "utf8" },
).trim()

if (!raw.startsWith("postgresql://") && !raw.startsWith("postgres://")) {
  console.error("DATABASE_URL de produção não reconhecida")
  process.exit(1)
}

const databaseUrl = raw.replace(/@[^/?]+/, "@127.0.0.1:15432")
const env = { ...process.env, DATABASE_URL: databaseUrl }

const script = process.argv[2] ?? ".scratch/ping-prod.mjs"
const extra = process.argv.slice(3)
const run = spawnSync(
  process.execPath,
  ["./node_modules/tsx/dist/cli.mjs", script, ...extra],
  { env, encoding: "utf8", cwd: process.cwd(), maxBuffer: 20 * 1024 * 1024 },
)
process.stdout.write(run.stdout || "")
process.stderr.write(run.stderr || "")
process.exit(run.status ?? 1)
