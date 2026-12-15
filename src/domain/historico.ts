import type { EventoCartao } from './types'

/** Registro do histórico vale por 2 anos de calendário. */
export function vencimentoDoRegistro(em: number): number {
  const d = new Date(em)
  d.setFullYear(d.getFullYear() + 2)
  return d.getTime()
}
export function aindaNoHistorico(v: { em: number; expiraEm?: number }, agora: number): boolean {
  return (v.expiraEm ?? vencimentoDoRegistro(v.em)) > agora
}

/** Uma abertura e o fechamento que a encerrou. Sem `fechado`, o cartão segue aberto; sem `aberto`, é um fechamento solto (ex.: a criação do cartão). */
export type Periodo = { aberto?: EventoCartao; fechado?: EventoCartao }

/** Junta cada abertura com o fechamento seguinte, do período mais recente para o mais antigo. Eventos de volta não entram. */
export function periodosDoCartao(eventos: EventoCartao[]): Periodo[] {
  const periodos: Periodo[] = []
  let atual: Periodo | null = null
  for (const e of eventos.filter((x) => x.tipo !== 'rodada').sort((a, b) => a.em - b.em)) {
    if (e.tipo === 'aberto') {
      atual = { aberto: e }
      periodos.push(atual)
    } else if (atual && !atual.fechado) {
      atual.fechado = e
      atual = null
    } else {
      periodos.push({ fechado: e })
    }
  }
  return periodos.reverse()
}

/** "15 dias", "1 dia" ou "no mesmo dia", contando dias de calendário. */
export function duracaoEmDias(de: number, ate: number): string {
  const dia = (ms: number) => { const d = new Date(ms); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) }
  const n = Math.round((dia(ate) - dia(de)) / 86_400_000)
  return n <= 0 ? 'no mesmo dia' : n === 1 ? '1 dia' : `${n} dias`
}
