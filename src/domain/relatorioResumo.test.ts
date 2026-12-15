import { describe, expect, it } from 'vitest'
import { vencimentoDoRegistro } from './historico'
import { juntarVisitas, lerDados, montarDados, planoDeLeitura, type VisitaDaCasa } from './relatorioResumo'
import type { DadosCartao, ResumoCartao } from './relatorio'
import type { Casa, Quadra } from './types'

const agora = new Date(2026, 11, 14, 12).getTime()
const quadra = (id: string, rotulo: string, aberta?: string): Quadra => ({ id, rotulo, ruas: ['Rua A'], ordem: 1, totalCasas: 0, faltam: 0, rodadasTotal: 1, ...(aberta && { rodadaAtual: { id: aberta, numero: 1, porNome: 'Ana Souza', em: agora } }) })
const casa = (id: string, extra: Partial<Casa> = {}): Casa => ({ id, quadraId: 'q1', rua: 'Rua A', numero: id, ordem: 1, status: 'falado', ultimoPor: 'Ana Souza', ultimaVisitaEm: agora, criadoEm: 1, ...extra })
const visita = (casaId: string, id: string, extra: Partial<VisitaDaCasa['visita']> = {}): VisitaDaCasa => ({ casaId, visita: { id, status: 'falado', em: agora, porUid: 'u1', porNome: 'Ana Souza', ciclo: 1, ...extra } })

describe('montarDados', () => {
  const anterior: DadosCartao = { quadras: { q1: 'Quadra A' }, voltasAbertas: [], casas: {
    h1: { quadraId: 'q1', rua: 'Rua A', numero: '1', resultados: { v1: [agora, 'falado'] } },
    excluida: { quadraId: 'q1', rua: 'Rua A', numero: '9', resultados: { v1: [agora, 'falado'] } },
  } }
  const dados = montarDados([quadra('q1', 'Quadra A', 'r2'), quadra('q2', 'Quadra B')], [casa('h1', { naoVisitar: true, naoVisitarPor: 'Ana Souza' }), casa('h2', { numero: undefined, descricao: 'casa azul', estudo: true, estudoPor: 'Ana Souza' })], anterior)

  it('mantém os resultados das casas que continuam, tira a excluída e começa a nova sem resultados', () => {
    expect(Object.keys(dados.casas)).toEqual(['h1', 'h2'])
    expect(dados.casas.h1.resultados).toEqual({ v1: [agora, 'falado'] })
    expect(dados.casas.h2.resultados).toEqual({})
  })
  it('anota as quadras, as voltas abertas e as marcas', () => {
    expect(dados.quadras).toEqual({ q1: 'Quadra A', q2: 'Quadra B' })
    expect(dados.voltasAbertas).toEqual(['r2'])
    expect(dados.casas.h1).toMatchObject({ naoVisitar: true })
    expect(dados.casas.h2).toMatchObject({ estudo: true, descricao: 'casa azul' })
    expect(dados.casas.h2.numero).toBeUndefined()
  })
  it('não guarda nome de ninguém', () => {
    const texto = JSON.stringify(dados)
    expect(texto).not.toContain('Ana Souza')
    expect(texto).not.toContain('ultimoPor')
  })
})

describe('juntarVisitas', () => {
  const base = montarDados([quadra('q1', 'Quadra A')], [casa('h1')])

  it('a mesma casa e volta substitui o valor anterior', () => {
    const um = juntarVisitas(base, [visita('h1', 'v1', { status: 'sem_resposta' })], agora)
    const dois = juntarVisitas(um, [visita('h1', 'v1')], agora)
    expect(dois.casas.h1.resultados).toEqual({ v1: [agora, 'falado'] })
  })
  it('ignora observação, casa desconhecida e visita vencida, sem mexer no original', () => {
    const d = juntarVisitas(base, [
      visita('h1', 'obs', { status: undefined, obs: 'voltar à tarde' }),
      visita('outra', 'v1'),
      visita('h1', 'velha', { em: new Date(2023, 0, 1).getTime() }),
      visita('h1', 'vencida', { expiraEm: agora - 1 }),
      visita('h1', 'boa', { em: agora - 1000, expiraEm: vencimentoDoRegistro(agora - 1000) }),
    ], agora)
    expect(Object.keys(d.casas)).toEqual(['h1'])
    expect(Object.keys(d.casas.h1.resultados)).toEqual(['boa'])
    expect(base.casas.h1.resultados).toEqual({})
  })
  it('tira do resumo salvo os resultados que já passaram de dois anos', () => {
    const salvo: DadosCartao = { ...base, casas: { h1: { ...base.casas.h1, resultados: {
      antiga: [new Date(2023, 0, 1).getTime(), 'falado'],
      recente: [agora - 1000, 'carta'],
    } } } }
    expect(Object.keys(juntarVisitas(salvo, [], agora).casas.h1.resultados)).toEqual(['recente'])
    expect(Object.keys(salvo.casas.h1.resultados)).toEqual(['antiga', 'recente'])
  })
  it('aplicar duas vezes dá o mesmo resultado', () => {
    const visitas = [visita('h1', 'v1'), visita('h1', 'v2', { status: 'carta' })]
    const um = juntarVisitas(base, visitas, agora)
    expect(juntarVisitas(um, visitas, agora)).toEqual(um)
  })
})

describe('lerDados', () => {
  it('texto ilegível ou fora do formato é como se não existisse', () => {
    for (const t of ['{', undefined, 12, '[]', 'null', '{"quadras":{}}', '{"quadras":{},"casas":{"h1":null},"voltasAbertas":[]}', '{"quadras":{},"casas":{"h1":{}},"voltasAbertas":[]}']) expect(lerDados(t)).toBeNull()
  })
  it('lê o que foi montado', () => {
    const d = juntarVisitas(montarDados([quadra('q1', 'Quadra A', 'r2')], [casa('h1')]), [visita('h1', 'v1')], agora)
    expect(lerDados(JSON.stringify(d))).toEqual(d)
  })
})

describe('planoDeLeitura', () => {
  const resumo = (cartaoId: string, cartaoAtualizadoEm: number, voltasAbertas: string[] = []): ResumoCartao => ({ cartaoId, atualizadoEm: agora, cartaoAtualizadoEm, dados: { quadras: {}, casas: {}, voltasAbertas } })

  it('monta os novos, relê os mudados e os que tinham volta aberta, e apaga os órfãos', () => {
    const plano = planoDeLeitura(
      [{ id: 'novo', atualizadoEm: 1 }, { id: 'mudou', atualizadoEm: 2 }, { id: 'comVolta', atualizadoEm: 3 }, { id: 'igual', atualizadoEm: 4 }],
      [resumo('mudou', 1), resumo('comVolta', 3, ['r1']), resumo('igual', 4), resumo('sumiu', 5)],
    )
    expect(plano).toEqual({ completos: ['novo'], reler: ['mudou', 'comVolta'], apagar: ['sumiu'] })
  })
})
