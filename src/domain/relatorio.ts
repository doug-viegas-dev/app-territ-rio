import { aindaNoHistorico } from './historico'
import type { StatusVisita } from './types'

/** `resultados`: chave é o id da volta. */
export type CasaResumo = { quadraId: string; rua: string; numero?: string; descricao?: string; naoVisitar?: boolean; estudo?: boolean; resultados: Record<string, [em: number, status: StatusVisita]> }
/** `quadras`: id → rótulo. */
export type DadosCartao = { quadras: Record<string, string>; casas: Record<string, CasaResumo>; voltasAbertas: string[] }
export type ResumoCartao = { cartaoId: string; atualizadoEm: number; cartaoAtualizadoEm: number; dados: DadosCartao }
export type Periodo = '3m' | '12m' | 'tudo'
export type Turno = 'manha' | 'tarde' | 'noitinha' | 'noite'
export type Registro = { cartaoId: string; quadraId: string; casaId: string; em: number; atendeu: boolean }
export type Taxa = { atendeu: number; total: number }
export type LinhaCasa = { cartaoId: string; quadraId: string; casaId: string; quadraRotulo: string; rua: string; numero?: string; descricao?: string; ultimaConversa?: number; tentativas: number }

export const MINIMO_DE_REGISTROS = 10

export function atendimento(s: StatusVisita): boolean | null {
  if (s === 'falado' || s === 'estudo') return true
  if (s === 'sem_resposta' || s === 'nao_em_casa' || s === 'carta') return false
  return null
}

export function turnoDe(em: number): Turno {
  const hora = new Date(em).getHours()
  return hora < 12 ? 'manha' : hora < 17 ? 'tarde' : hora < 20 ? 'noitinha' : 'noite'
}

export function poucosDados(t: Taxa): boolean { return t.total < MINIMO_DE_REGISTROS }

/** Resultados que contam numa casa: só de volta encerrada e ainda no histórico. */
function contados(casa: CasaResumo, abertas: Set<string>, agora: number): { em: number; atendeu: boolean }[] {
  return Object.entries(casa.resultados).flatMap(([volta, [em, status]]) => {
    const atendeu = atendimento(status)
    return atendeu === null || abertas.has(volta) || !aindaNoHistorico({ em }, agora) ? [] : [{ em, atendeu }]
  })
}

function inicioDoPeriodo(agora: number, periodo: Periodo): number {
  if (periodo === 'tudo') return -Infinity
  const d = new Date(agora)
  d.setMonth(d.getMonth() - (periodo === '3m' ? 3 : 12))
  return d.getTime()
}

export function registros(resumos: ResumoCartao[], f: { agora: number; periodo: Periodo; cartaoId?: string }): Registro[] {
  const desde = inicioDoPeriodo(f.agora, f.periodo)
  return resumos.filter((r) => !f.cartaoId || r.cartaoId === f.cartaoId).flatMap((r) => {
    const abertas = new Set(r.dados.voltasAbertas)
    return Object.entries(r.dados.casas).filter(([, c]) => !c.naoVisitar).flatMap(([casaId, c]) =>
      contados(c, abertas, f.agora).filter((x) => x.em >= desde).map((x) => ({ cartaoId: r.cartaoId, quadraId: c.quadraId, casaId, ...x })))
  })
}

function somar<T extends object>(rs: Registro[], chave: (r: Registro) => T): (Taxa & T)[] {
  const grupos = new Map<string, Taxa & T>()
  for (const r of rs) {
    const k = chave(r)
    const id = JSON.stringify(k)
    const g = grupos.get(id) ?? { ...k, atendeu: 0, total: 0 }
    g.total++
    if (r.atendeu) g.atendeu++
    grupos.set(id, g)
  }
  return [...grupos.values()]
}

/** `dia` é o de `Date.getDay()`: 0 é domingo. */
export function porHorario(rs: Registro[]): (Taxa & { dia: number; turno: Turno })[] {
  return somar(rs, (r) => ({ dia: new Date(r.em).getDay(), turno: turnoDe(r.em) }))
}
export function porCartao(rs: Registro[]): (Taxa & { id: string })[] { return somar(rs, (r) => ({ id: r.cartaoId })) }
export function porQuadra(rs: Registro[]): (Taxa & { id: string })[] { return somar(rs, (r) => ({ id: r.quadraId })) }

const taxa = (t: Taxa) => (t.total ? t.atendeu / t.total : 0)

/** Menor taxa primeiro; "poucos dados" no fim. No empate, o de mais registros vem antes. */
export function ordenarPorTaxa<T extends Taxa>(itens: T[]): T[] {
  return [...itens].sort((a, b) => Number(poucosDados(a)) - Number(poucosDados(b)) || taxa(a) - taxa(b) || b.total - a.total)
}

export function melhorEPior<T extends Taxa>(itens: T[]): { melhor?: T; pior?: T } {
  const elegiveis = itens.filter((i) => !poucosDados(i))
  const melhor = [...elegiveis].sort((a, b) => taxa(b) - taxa(a) || b.total - a.total)[0]
  if (!melhor) return {}
  const pior = ordenarPorTaxa(elegiveis.filter((i) => i !== melhor))[0]
  return pior ? { melhor, pior } : { melhor }
}

/** Todo o histórico disponível (2 anos), sem as casas "não visitar" e as que já têm estudo. */
export function casasSemConversa(resumos: ResumoCartao[], agora: number, cartaoId?: string): { nunca: LinhaCasa[]; antigas: LinhaCasa[] } {
  const linhas = resumos.filter((r) => !cartaoId || r.cartaoId === cartaoId).flatMap((r) => {
    const abertas = new Set(r.dados.voltasAbertas)
    return Object.entries(r.dados.casas).filter(([, c]) => !c.naoVisitar && !c.estudo).map(([casaId, c]): LinhaCasa => {
      const feitos = contados(c, abertas, agora)
      const conversas = feitos.filter((x) => x.atendeu).map((x) => x.em)
      return { cartaoId: r.cartaoId, quadraId: c.quadraId, casaId, quadraRotulo: r.dados.quadras[c.quadraId] ?? '', rua: c.rua, numero: c.numero, descricao: c.descricao, ultimaConversa: conversas.length ? Math.max(...conversas) : undefined, tentativas: feitos.length }
    })
  })
  const porEndereco = (a: LinhaCasa, b: LinhaCasa) => a.rua.localeCompare(b.rua, 'pt-BR') || (a.numero ?? '').localeCompare(b.numero ?? '', 'pt-BR', { numeric: true })
  return {
    nunca: linhas.filter((l) => l.ultimaConversa === undefined).sort((a, b) => b.tentativas - a.tentativas || porEndereco(a, b)),
    antigas: linhas.filter((l) => l.ultimaConversa !== undefined).sort((a, b) => (a.ultimaConversa as number) - (b.ultimaConversa as number) || porEndereco(a, b)),
  }
}

export type FiltroCasas = { quadra?: string; busca?: string; semConversaHaMeses?: number }

const semAcento = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/** `quadra` é `cartaoId/quadraId`: o id da quadra só é único dentro do cartão. Quem nunca conversou fica fora do filtro de meses. */
export function filtrarCasas(linhas: LinhaCasa[], filtro: FiltroCasas, agora: number): LinhaCasa[] {
  const busca = semAcento(filtro.busca ?? '').trim()
  const limite = filtro.semConversaHaMeses ? new Date(new Date(agora).setMonth(new Date(agora).getMonth() - filtro.semConversaHaMeses)).getTime() : undefined
  return linhas.filter((l) => {
    if (filtro.quadra && `${l.cartaoId}/${l.quadraId}` !== filtro.quadra) return false
    if (busca && !semAcento(`${l.rua} ${l.numero ?? ''} ${l.descricao ?? ''}`).includes(busca)) return false
    if (limite !== undefined && (l.ultimaConversa === undefined || l.ultimaConversa > limite)) return false
    return true
  })
}
