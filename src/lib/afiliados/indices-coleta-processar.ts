import type { PrismaClient, TipoIndiceCampanha } from "@prisma/client"
import { decimalNum } from "@/lib/afiliados"
import { correspondenciaKey, vigenteDeLinhas } from "./indices"
import {
  agregarItensColeta,
  chaveDispositivoDeAds,
  chaveKeyword,
  correspondenciaDeMatchType,
  FAMILIA_PUBLICO,
  familiaDoRotuloPublico,
  fotoIgual,
  RECURSO_DEVICE,
  RECURSO_KEYWORD,
  RECURSO_LOCATION,
  RECURSO_POR_FAMILIA,
  rotuloPublico,
  type FotoIndice,
  type ItemColetaIndice,
} from "./indices-coleta"
import { recursoColetado, type AdloopCampaign } from "./ingestao-adloop"

type IndiceExistente = {
  id: string
  tipo: TipoIndiceCampanha
  chave: string
  correspondencia: string | null
  correspondenciaKey: string
  validadoVisualmente: boolean
  negativado: boolean
  linhas: Array<{
    capturadaEm: Date
    createdAt: Date
    status: FotoIndice["status"]
    ajusteLancePct: { toString(): string } | number
    cpc: { toString(): string } | number | null
    cliques: number | null
    impressoes: number | null
    vendasConversao: { toString(): string } | number | null
    custoConversao: { toString(): string } | number | null
    roi: { toString(): string } | number | null
  }>
}

function fotoDaLinha(l: IndiceExistente["linhas"][number]): FotoIndice {
  return {
    status: l.status,
    ajusteLancePct: decimalNum(l.ajusteLancePct),
    cpc: l.cpc != null ? decimalNum(l.cpc) : null,
    cliques: l.cliques,
    impressoes: l.impressoes,
    vendasConversao: l.vendasConversao != null ? decimalNum(l.vendasConversao) : null,
    custoConversao: l.custoConversao != null ? decimalNum(l.custoConversao) : null,
    roi: l.roi != null ? decimalNum(l.roi) : null,
  }
}

async function gravarFoto(
  client: PrismaClient,
  indice: IndiceExistente,
  foto: FotoIndice,
  capturadaEm: Date,
) {
  const vigente = vigenteDeLinhas(indice.linhas)
  if (vigente && fotoIgual(fotoDaLinha(vigente), foto)) return
  const linha = await client.indiceCampanhaLinha.create({
    data: {
      indiceId: indice.id,
      capturadaEm,
      origem: "COLETA",
      status: foto.status,
      ajusteLancePct: foto.ajusteLancePct,
      cpc: foto.cpc,
      cliques: foto.cliques,
      impressoes: foto.impressoes,
      vendasConversao: foto.vendasConversao,
      custoConversao: foto.custoConversao,
      roi: foto.roi,
    },
  })
  indice.linhas.push({
    capturadaEm: linha.capturadaEm,
    createdAt: linha.createdAt,
    status: foto.status,
    ajusteLancePct: foto.ajusteLancePct,
    cpc: foto.cpc,
    cliques: foto.cliques,
    impressoes: foto.impressoes,
    vendasConversao: foto.vendasConversao,
    custoConversao: foto.custoConversao,
    roi: foto.roi,
  })
}

async function criarIdentidade(
  client: PrismaClient,
  campanhaId: string,
  tipo: TipoIndiceCampanha,
  chave: string,
  correspondencia: IndiceExistente["correspondencia"],
): Promise<IndiceExistente> {
  const created = await client.indiceCampanha.create({
    data: {
      campanhaId,
      tipo,
      chave,
      correspondencia: correspondencia as IndiceExistente["correspondencia"],
      correspondenciaKey: correspondenciaKey(correspondencia),
      validadoVisualmente: false,
      negativado: false,
    },
    include: { linhas: true },
  })
  return created as IndiceExistente
}

async function marcarSumidos(
  client: PrismaClient,
  existentes: IndiceExistente[],
  vistos: Set<string>,
  chaveDe: (i: IndiceExistente) => string,
  capturadaEm: Date,
) {
  for (const indice of existentes) {
    if (vistos.has(chaveDe(indice))) continue
    const vigente = vigenteDeLinhas(indice.linhas)
    const foto: FotoIndice = vigente
      ? { ...fotoDaLinha(vigente), status: "EXCLUIDO" }
      : {
          status: "EXCLUIDO",
          ajusteLancePct: 0,
          cpc: null,
          cliques: null,
          impressoes: null,
          vendasConversao: null,
          custoConversao: null,
          roi: null,
        }
    await gravarFoto(client, indice, foto, capturadaEm)
  }
}

async function espelharLista(
  client: PrismaClient,
  campanhaId: string,
  tipo: TipoIndiceCampanha,
  existentes: IndiceExistente[],
  desejados: Array<{ chave: string; correspondencia: IndiceExistente["correspondencia"]; foto: FotoIndice }>,
  chaveDe: (i: { chave: string; correspondencia: string | null }) => string,
  capturadaEm: Date,
) {
  const porChave = new Map(existentes.map((i) => [chaveDe(i), i]))
  const vistos = new Set<string>()
  for (const d of desejados) {
    const key = chaveDe({ chave: d.chave, correspondencia: d.correspondencia })
    vistos.add(key)
    let indice = porChave.get(key)
    if (!indice) {
      indice = await criarIdentidade(client, campanhaId, tipo, d.chave, d.correspondencia)
      porChave.set(key, indice)
      existentes.push(indice)
    }
    await gravarFoto(client, indice, d.foto, capturadaEm)
  }
  await marcarSumidos(client, existentes, vistos, chaveDe, capturadaEm)
}

function agrupar<T>(itens: T[], chave: (i: T) => string | null): Map<string, T[]> {
  const map = new Map<string, T[]>()
  for (const item of itens) {
    const k = chave(item)
    if (!k) continue
    const lista = map.get(k) ?? []
    lista.push(item)
    map.set(k, lista)
  }
  return map
}

/**
 * Espelha os quatro eixos da campanha casada. Só age no eixo cujo recurso
 * veio em `resources_collected`. Não altera flags nem apaga identidade.
 */
export async function espelharIndicesCampanha(
  client: PrismaClient,
  campanhaId: string,
  campaign: AdloopCampaign,
  resources: string[],
  capturadaEm: Date,
) {
  const algumEixo =
    recursoColetado(resources, RECURSO_KEYWORD) ||
    recursoColetado(resources, RECURSO_DEVICE) ||
    recursoColetado(resources, RECURSO_LOCATION) ||
    FAMILIA_PUBLICO.some((f) => recursoColetado(resources, RECURSO_POR_FAMILIA[f]))
  if (!algumEixo) return

  const todos = (await client.indiceCampanha.findMany({
    where: { campanhaId },
    include: { linhas: true },
  })) as IndiceExistente[]

  if (recursoColetado(resources, RECURSO_KEYWORD)) {
    const grupos = agrupar(
      (campaign.keywords ?? []).filter((k) => !k.negative),
      (k) => {
        const match = correspondenciaDeMatchType(k.match_type)
        return match ? chaveKeyword(k.text, match) : null
      },
    )
    const desejados = [...grupos.entries()].flatMap(([key, itens]) => {
      const foto = agregarItensColeta(itens as ItemColetaIndice[], false)
      const match = correspondenciaDeMatchType(itens[0].match_type)
      if (!foto || !match) return []
      return [{ chave: itens[0].text.trim(), correspondencia: match, foto, key }]
    })
    await espelharLista(
      client,
      campanhaId,
      "PALAVRA_CHAVE",
      todos.filter((i) => i.tipo === "PALAVRA_CHAVE"),
      desejados,
      (i) => chaveKeyword(i.chave, i.correspondencia ?? ""),
      capturadaEm,
    )
  }

  if (recursoColetado(resources, RECURSO_DEVICE)) {
    const grupos = agrupar(campaign.devices ?? [], (d) => chaveDispositivoDeAds(d.device))
    const desejados = [...grupos.entries()].flatMap(([chave, itens]) => {
      const foto = agregarItensColeta(itens as ItemColetaIndice[], false)
      return foto ? [{ chave, correspondencia: null, foto }] : []
    })
    await espelharLista(
      client,
      campanhaId,
      "DISPOSITIVO",
      todos.filter((i) => i.tipo === "DISPOSITIVO"),
      desejados,
      (i) => i.chave,
      capturadaEm,
    )
  }

  if (recursoColetado(resources, RECURSO_LOCATION)) {
    const grupos = agrupar(campaign.locations ?? [], (l) => l.name.trim() || null)
    const desejados = [...grupos.entries()].flatMap(([chave, itens]) => {
      const foto = agregarItensColeta(itens as ItemColetaIndice[], true)
      return foto ? [{ chave, correspondencia: null, foto }] : []
    })
    await espelharLista(
      client,
      campanhaId,
      "LOCAL",
      todos.filter((i) => i.tipo === "LOCAL"),
      desejados,
      (i) => i.chave,
      capturadaEm,
    )
  }

  const familiasColetadas = FAMILIA_PUBLICO.filter((f) => recursoColetado(resources, RECURSO_POR_FAMILIA[f]))
  if (familiasColetadas.length) {
    const familias = new Set(familiasColetadas)
    const itens = (campaign.audiences ?? []).filter((a) => familias.has(a.family))
    const grupos = agrupar(itens, (a) => rotuloPublico(a.family, a.name))
    const desejados = [...grupos.entries()].flatMap(([chave, grupo]) => {
      const foto = agregarItensColeta(grupo as ItemColetaIndice[], true)
      return foto ? [{ chave, correspondencia: null, foto }] : []
    })
    const existentesPublico = todos.filter((i) => {
      if (i.tipo !== "PUBLICO") return false
      const fam = familiaDoRotuloPublico(i.chave)
      // Público antigo sem rótulo de família entra no espelho se qualquer
      // recurso de público veio — some do Ads → EXCLUIDO.
      if (!fam) return true
      return familias.has(fam)
    })
    await espelharLista(
      client,
      campanhaId,
      "PUBLICO",
      existentesPublico,
      desejados,
      (i) => i.chave,
      capturadaEm,
    )
  }
}
