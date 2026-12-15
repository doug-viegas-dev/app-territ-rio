import { describe, expect, it } from 'vitest'
import { aindaNoHistorico, duracaoEmDias, periodosDoCartao, vencimentoDoRegistro } from './historico'

describe('historico', () => {
  it('vencimento soma 2 anos de calendário', () => {
    expect(vencimentoDoRegistro(new Date(2026, 10, 12, 9).getTime())).toBe(new Date(2028, 10, 12, 9).getTime())
  })
  it('registro com mais de 2 anos sai do histórico', () => {
    expect(aindaNoHistorico({ em: new Date(2024, 10, 12).getTime() }, new Date(2026, 10, 13).getTime())).toBe(false)
  })
  it('expiraEm no futuro fica; igual a agora sai', () => {
    const agora = new Date(2026, 10, 13).getTime()
    expect(aindaNoHistorico({ em: 0, expiraEm: agora + 1 }, agora)).toBe(true)
    expect(aindaNoHistorico({ em: 0, expiraEm: agora }, agora)).toBe(false)
  })
  it('sem expiraEm usa em + 2 anos', () => {
    expect(aindaNoHistorico({ em: new Date(2025, 0, 1).getTime() }, new Date(2026, 10, 13).getTime())).toBe(true)
  })
})

describe('periodosDoCartao', () => {
  const ev = (id: string, tipo: 'aberto' | 'fechado' | 'rodada', em: number, motivo: 'abertura' | 'fechamento_manual' | 'rodada_aberta' | 'criacao' = 'abertura') => ({ id, tipo, motivo, em, porUid: 'u', porNome: 'N' })
  it('emparelha abertura e fechamento, ignora voltas e ordena do mais recente', () => {
    const r = periodosDoCartao([ev('f', 'fechado', 5, 'fechamento_manual'), ev('v', 'rodada', 3, 'rodada_aberta'), ev('a', 'aberto', 2), ev('a2', 'aberto', 8)])
    expect(r.map((p) => [p.aberto?.id, p.fechado?.id])).toEqual([['a2', undefined], ['a', 'f']])
  })
  it('fechamento solto vira período sem abertura', () => {
    expect(periodosDoCartao([ev('c', 'fechado', 1, 'criacao')])).toEqual([{ fechado: ev('c', 'fechado', 1, 'criacao') }])
  })
})

describe('duracaoEmDias', () => {
  it('conta dias de calendário', () => {
    expect(duracaoEmDias(new Date(2026, 9, 1, 23).getTime(), new Date(2026, 9, 2, 1).getTime())).toBe('1 dia')
    expect(duracaoEmDias(new Date(2026, 9, 1, 8).getTime(), new Date(2026, 9, 1, 20).getTime())).toBe('no mesmo dia')
    expect(duracaoEmDias(new Date(2026, 9, 1).getTime(), new Date(2026, 9, 16).getTime())).toBe('15 dias')
  })
})
