/**
 * Gasto acumulado informado (ficha da campanha / import CSV) → gasto do período.
 *
 * `CampanhaSnapshot.gasto` tem um único significado: o gasto do período que
 * termina em `dataSnapshot` (diário na ingestão automática; desde a leitura
 * anterior na entrada manual/CSV). O operador informa o ACUMULADO até a data,
 * que fica em `gastoAcumulado`; aqui derivamos o delta. Assim a soma de `gasto`
 * de uma campanha é o seu gasto total (= último acumulado informado), e quem
 * soma por período (Painel, mensuração mensal) continua certo.
 *
 * Lógica pura — sem banco — para ser testada isolada e usada pela ficha e pelo CSV.
 */

export type SnapGasto = {
  dataSnapshot: Date
  /** gasto do período (delta) já gravado */
  gasto: number | null
  /** acumulado informado; null em linha da ingestão automática */
  gastoAcumulado: number | null
}

export class GastoAcumuladoInvalidoError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "GastoAcumuladoInvalidoError"
  }
}

export type PlanoGastoAcumulado = {
  /** delta a gravar em `gasto` no dia informado */
  gasto: number
  /** leitura manual seguinte cujo delta muda, se houver */
  proxima: { dataSnapshot: Date; gasto: number } | null
}

const cent = (v: number) => Math.round(v * 100) / 100
const dia = (d: Date) => d.toISOString().slice(0, 10)

function dataBr(d: Date): string {
  const [, m, dd] = dia(d).split("-")
  return `${dd}/${m}`
}

function valorBr(v: number): string {
  return v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

/** Soma de `gasto` das linhas com data estritamente anterior a `data`. */
export function acumuladoAntes(snaps: SnapGasto[], data: Date): number {
  const alvo = dia(data)
  return cent(snaps.filter((s) => dia(s.dataSnapshot) < alvo).reduce((acc, s) => acc + (s.gasto ?? 0), 0))
}

/**
 * Calcula o delta para gravar `valor` (acumulado) em `data` e o novo delta da
 * próxima leitura manual. Lança `GastoAcumuladoInvalidoError` se o acumulado
 * diminuiria (em relação a antes ou depois). A linha do próprio dia, se
 * existir, é ignorada (vai ser substituída).
 */
export function planejarGastoAcumulado(snaps: SnapGasto[], data: Date, valor: number): PlanoGastoAcumulado {
  const alvo = dia(data)
  const outras = snaps
    .filter((s) => dia(s.dataSnapshot) !== alvo)
    .sort((a, b) => a.dataSnapshot.getTime() - b.dataSnapshot.getTime())

  const anterior = acumuladoAntes(outras, data)
  const v = cent(valor)
  if (v < anterior) {
    const ultima = [...outras].reverse().find((s) => dia(s.dataSnapshot) < alvo)
    const quando = ultima ? ` de ${dataBr(ultima.dataSnapshot)}` : ""
    throw new GastoAcumuladoInvalidoError(
      `O gasto acumulado não pode ser menor que o${quando} (${valorBr(anterior)}).`,
    )
  }
  const gasto = cent(v - anterior)

  const proximaManual = outras.find((s) => dia(s.dataSnapshot) > alvo && s.gastoAcumulado != null)
  if (!proximaManual) return { gasto, proxima: null }

  const entre = outras
    .filter((s) => dia(s.dataSnapshot) > alvo && dia(s.dataSnapshot) < dia(proximaManual.dataSnapshot))
    .reduce((acc, s) => acc + (s.gasto ?? 0), 0)
  const deltaProxima = cent((proximaManual.gastoAcumulado as number) - v - entre)
  if (deltaProxima < 0) {
    throw new GastoAcumuladoInvalidoError(
      `O gasto acumulado não pode ser maior que o de ${dataBr(proximaManual.dataSnapshot)} (${valorBr(proximaManual.gastoAcumulado as number)}).`,
    )
  }
  return { gasto, proxima: { dataSnapshot: proximaManual.dataSnapshot, gasto: deltaProxima } }
}

/**
 * Gasto de um dia, para o ritmo de entrega (compara com o budget diário).
 * Linha da ingestão = o próprio dia. Leitura manual = delta ÷ dias desde a
 * leitura anterior. Sem base (primeira leitura manual) → null.
 */
export function gastoDiarioRecente(snaps: SnapGasto[]): number | null {
  const ordenadas = [...snaps].sort((a, b) => b.dataSnapshot.getTime() - a.dataSnapshot.getTime())
  const [ultima, anterior] = ordenadas
  if (!ultima || ultima.gasto == null) return null
  if (ultima.gastoAcumulado == null) return ultima.gasto
  if (!anterior) return null
  const dias = Math.round((ultima.dataSnapshot.getTime() - anterior.dataSnapshot.getTime()) / 86_400_000)
  return dias > 0 ? cent(ultima.gasto / dias) : null
}
