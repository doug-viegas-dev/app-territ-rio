import { poucosDados, type Taxa, type Turno } from '@/domain/relatorio'
import type { Cartao } from '@/domain/types'

/** Índice de `Date.getDay()`. */
const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']
const TURNOS: Record<Turno, string> = { manha: 'de manhã', tarde: 'à tarde', noitinha: 'à noitinha', noite: 'à noite' }

export const textoTaxa = (t: Taxa): string => `${t.atendeu} de ${t.total} atenderam`
export const nomeHorario = (dia: number, turno: Turno): string => `${DIAS[dia]} ${TURNOS[turno]}`
export function nomeCartao(cartoes: Cartao[], id: string): string {
  const c = cartoes.find((x) => x.id === id)
  return c ? `Cartão ${c.numero} · ${c.titulo}` : 'Cartão'
}
export const textoCasas = (n: number): string => (n === 1 ? '1 casa' : `${n} casas`)

const doisDigitos = { day: '2-digit', month: '2-digit' } as const
export function textoAtualizado(em: number): string {
  const d = new Date(em)
  return `Atualizado em ${d.toLocaleDateString('pt-BR', doisDigitos)} às ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
}

/** Com menos de 10 resultados não há porcentagem: pareceria certeza. */
export function textoDetalhe(t: Taxa | undefined): string {
  if (!t || t.total === 0) return 'Sem registros'
  return poucosDados(t) ? `Poucos dados · ${textoTaxa(t)}` : `${percentual(t)} · ${textoTaxa(t)}`
}
export const percentual = (t: Taxa): string => `${Math.round((t.atendeu / t.total) * 100)}%`
