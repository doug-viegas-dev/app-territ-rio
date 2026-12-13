import type { Casa, Cartao, Quadra, Rodada, RodadaAtual, Status, Visita } from './types'

/** Quadra com contadores, mas com números impossíveis: pede "Recalcular contadores". `semContadores` é outro caso. */
export function contadoresDaQuadraSuspeitos(q: Pick<Quadra, 'totalCasas' | 'faltam' | 'semContadores'>): boolean {
  return !q.semContadores && (q.faltam < 0 || q.faltam > q.totalCasas || q.totalCasas < 0)
}
/** Voltas da quadra, inclusive a que está aberta e ainda não foi encerrada. */
export function voltasFeitas(q: Pick<Quadra, 'rodadasTotal'>): number {
  return Math.max(0, q.rodadasTotal)
}
export function textoVoltasFeitas(n: number): string {
  return n === 0 ? 'Nenhuma volta' : n === 1 ? '1 volta' : `${n} voltas`
}
/** Na campanha cada quadra tem uma volta só: depois de feita, não abre outra. */
export function podeAbrirRodada(q: Pick<Quadra, 'rodadaAtual'> & Partial<Pick<Quadra, 'rodadasTotal'>>, naCampanha = false): boolean {
  return !q.rodadaAtual && !(naCampanha && (q.rodadasTotal ?? 0) >= 1)
}
export function podeEncerrarRodada(q: Pick<Quadra, 'rodadaAtual'>): boolean { return !!q.rodadaAtual }
export function proximoNumeroRodada(q: Pick<Quadra, 'rodadasTotal'>): number { return q.rodadasTotal + 1 }
export function podeRegistrarNaQuadra(c: Pick<Cartao, 'estado'>, q: Pick<Quadra, 'rodadaAtual'>): boolean {
  return c.estado === 'aberto' && !!q.rodadaAtual
}
export function podeRegistrarNaCasa(c: Pick<Cartao, 'estado'>, q: Pick<Quadra, 'rodadaAtual'>, casa: Pick<Casa, 'naoVisitar'>): boolean {
  return podeRegistrarNaQuadra(c, q) && !casa.naoVisitar
}
export function rodadaDeOutroDia(r: Pick<RodadaAtual, 'em'>, agora: number): boolean {
  return new Date(r.em).toDateString() !== new Date(agora).toDateString()
}
export function quadrasComRodadaAberta<Q extends Pick<Quadra, 'rodadaAtual'>>(qs: Q[]): Q[] { return qs.filter((q) => !!q.rodadaAtual) }
export function podeFecharCartao(qs: Pick<Quadra, 'rodadaAtual'>[]): boolean { return quadrasComRodadaAberta(qs).length === 0 }
/** Some só a quadra com contagem confiável, sem casas faltando e sem rodada aberta. */
export function quadrasParaVisitar<Q extends Pick<Quadra, 'totalCasas' | 'faltam' | 'semContadores' | 'rodadaAtual'>>(qs: Q[]): Q[] {
  return qs.filter((q) => q.semContadores || !!q.rodadaAtual || q.totalCasas === 0 || q.faltam > 0)
}

const LIMITE_VOLTAS = 99
/** Total de voltas corrigido à mão: inteiro, sem passar do limite e sem ficar abaixo da volta que está aberta. Devolve o motivo da recusa, ou `null`. */
export function motivoTotalDeVoltasInvalido(total: number, q: Pick<Quadra, 'rodadaAtual'>): string | null {
  if (!Number.isInteger(total) || total < 0) return 'Digite um número inteiro, de 0 para cima.'
  if (total > LIMITE_VOLTAS) return `O máximo é ${LIMITE_VOLTAS} voltas.`
  const minimo = q.rodadaAtual?.numero ?? 0
  if (total < minimo) return `A volta ${minimo} está aberta. Encerre-a antes de baixar o total.`
  return null
}
/** Só volta encerrada pode ser excluída: a aberta ainda recebe visitas. */
export function podeExcluirRodada(q: Pick<Quadra, 'rodadaAtual'>, r: Pick<Rodada, 'id' | 'encerradaEm'>): boolean {
  return q.rodadaAtual?.id !== r.id && r.encerradaEm !== undefined
}
const STATUS_DE_CASA: Status[] = ['pendente', 'falado', 'sem_resposta', 'nao_em_casa', 'carta']
/** Visita mais recente do ciclo com status atual (ignora observações e status antigos): é ela que dá o status da casa. */
export function ultimaVisitaDoCiclo(visitas: Visita[], ciclo: number): (Visita & { status: Status }) | undefined {
  const validas = visitas.filter((v): v is Visita & { status: Status } => v.ciclo === ciclo && v.status !== undefined && STATUS_DE_CASA.includes(v.status as Status))
  return validas.sort((a, b) => b.em - a.em)[0]
}
