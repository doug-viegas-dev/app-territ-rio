import { aindaNoHistorico } from './historico'
import type { DadosCartao, ResumoCartao } from './relatorio'
import type { Cartao, Casa, Quadra, Visita } from './types'

export type VisitaDaCasa = { casaId: string; visita: Visita }

/** Casas e quadras como estão agora, mantendo os resultados já juntados. Sem nomes de publicadores. */
export function montarDados(quadras: Quadra[], casas: Casa[], anterior?: DadosCartao): DadosCartao {
  return {
    quadras: Object.fromEntries(quadras.map((q) => [q.id, q.rotulo])),
    casas: Object.fromEntries(casas.map((c) => [c.id, {
      quadraId: c.quadraId ?? '',
      rua: c.rua,
      ...(c.numero && { numero: c.numero }),
      ...(c.descricao && { descricao: c.descricao }),
      ...(c.naoVisitar && { naoVisitar: true }),
      ...(c.estudo && { estudo: true }),
      resultados: anterior?.casas[c.id]?.resultados ?? {},
    }])),
    voltasAbertas: quadras.flatMap((q) => (q.rodadaAtual ? [q.rodadaAtual.id] : [])),
  }
}

/** O id da visita com resultado é o id da volta: repetir a mesma visita substitui, não duplica. */
export function juntarVisitas(dados: DadosCartao, visitas: VisitaDaCasa[], agora: number): DadosCartao {
  // o que passou do prazo sai também do que já estava salvo: senão o texto cresce até o Firestore recusar
  const casas = Object.fromEntries(Object.entries(dados.casas).map(([id, casa]) => [id, {
    ...casa,
    resultados: Object.fromEntries(Object.entries(casa.resultados).filter(([, [em]]) => aindaNoHistorico({ em }, agora))),
  }]))
  for (const { casaId, visita } of visitas) {
    const casa = casas[casaId]
    if (!casa || !visita.status || !aindaNoHistorico(visita, agora)) continue
    casas[casaId] = { ...casa, resultados: { ...casa.resultados, [visita.id]: [visita.em, visita.status] } }
  }
  return { ...dados, casas }
}

const ehObjeto = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** `null` quando o texto salvo não dá para usar: o cartão é remontado por completo. */
export function lerDados(texto: unknown): DadosCartao | null {
  if (typeof texto !== 'string') return null
  try {
    const d: unknown = JSON.parse(texto)
    if (!ehObjeto(d) || !ehObjeto(d.quadras) || !ehObjeto(d.casas) || !Array.isArray(d.voltasAbertas)) return null
    if (!Object.values(d.casas).every((c) => ehObjeto(c) && ehObjeto(c.resultados))) return null
    return d as DadosCartao
  } catch {
    return null
  }
}

/** Encerrar volta não muda o `atualizadoEm` do cartão: quem tinha volta aberta é sempre relido. */
export function planoDeLeitura(cartoes: Pick<Cartao, 'id' | 'atualizadoEm'>[], resumos: ResumoCartao[]): { completos: string[]; reler: string[]; apagar: string[] } {
  const salvos = new Map(resumos.map((r) => [r.cartaoId, r]))
  const existentes = new Set(cartoes.map((c) => c.id))
  return {
    completos: cartoes.filter((c) => !salvos.has(c.id)).map((c) => c.id),
    reler: cartoes.filter((c) => {
      const r = salvos.get(c.id)
      return !!r && (r.cartaoAtualizadoEm !== c.atualizadoEm || r.dados.voltasAbertas.length > 0)
    }).map((c) => c.id),
    apagar: resumos.filter((r) => !existentes.has(r.cartaoId)).map((r) => r.cartaoId),
  }
}
