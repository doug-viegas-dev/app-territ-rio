import { describe, expect, it } from 'vitest'
import { contadoresDaQuadraSuspeitos, motivoTotalDeVoltasInvalido, podeAbrirRodada, podeExcluirRodada, ultimaVisitaDoCiclo, podeEncerrarRodada, podeFecharCartao, podeRegistrarNaCasa, podeRegistrarNaQuadra, proximoNumeroRodada, quadrasComRodadaAberta, quadrasParaVisitar, rodadaDeOutroDia, textoVoltasFeitas, voltasFeitas } from './rodada'

const rodadaAtual = { id: 'r1', numero: 1, porNome: 'Ana', em: new Date(2026, 10, 8, 10).getTime() }

describe('contadoresDaQuadraSuspeitos', () => {
  it('é verdadeiro com faltam negativo, faltam maior que o total ou total negativo', () => {
    expect(contadoresDaQuadraSuspeitos({ totalCasas: 4, faltam: -1 })).toBe(true)
    expect(contadoresDaQuadraSuspeitos({ totalCasas: 4, faltam: 5 })).toBe(true)
    expect(contadoresDaQuadraSuspeitos({ totalCasas: -1, faltam: 0 })).toBe(true)
  })
  it('é falso com contagem normal, inclusive vazia ou completa', () => {
    expect(contadoresDaQuadraSuspeitos({ totalCasas: 4, faltam: 2 })).toBe(false)
    expect(contadoresDaQuadraSuspeitos({ totalCasas: 4, faltam: 4 })).toBe(false)
    expect(contadoresDaQuadraSuspeitos({ totalCasas: 4, faltam: 0 })).toBe(false)
    expect(contadoresDaQuadraSuspeitos({ totalCasas: 0, faltam: 0 })).toBe(false)
  })
  it('quadra semContadores não conta como suspeita aqui', () => {
    expect(contadoresDaQuadraSuspeitos({ totalCasas: 0, faltam: -3, semContadores: true })).toBe(false)
  })
})

describe('rodada', () => {
  it('só abre rodada quando não há uma aberta, e só encerra quando há', () => {
    expect(podeAbrirRodada({})).toBe(true)
    expect(podeAbrirRodada({ rodadaAtual })).toBe(false)
    expect(podeEncerrarRodada({})).toBe(false)
    expect(podeEncerrarRodada({ rodadaAtual })).toBe(true)
  })
  it('calcula o próximo número', () => {
    expect(proximoNumeroRodada({ rodadasTotal: 2 })).toBe(3)
  })
  it('registrar exige cartão aberto e rodada aberta', () => {
    expect(podeRegistrarNaQuadra({ estado: 'aberto' }, { rodadaAtual })).toBe(true)
    expect(podeRegistrarNaQuadra({ estado: 'fechado' }, { rodadaAtual })).toBe(false)
    expect(podeRegistrarNaQuadra({ estado: 'aberto' }, {})).toBe(false)
  })
  it('detecta rodada aberta em outro dia local', () => {
    expect(rodadaDeOutroDia(rodadaAtual, new Date(2026, 10, 8, 23, 59).getTime())).toBe(false)
    expect(rodadaDeOutroDia(rodadaAtual, new Date(2026, 10, 9, 0, 1).getTime())).toBe(true)
  })
  it('filtra quadras com rodada aberta e impede fechar o cartão com alguma', () => {
    const qs = [{ id: 'a' }, { id: 'b', rodadaAtual }]
    expect(quadrasComRodadaAberta(qs)).toEqual([qs[1]])
    expect(podeFecharCartao(qs)).toBe(false)
    expect(podeFecharCartao([{}, {}])).toBe(true)
  })
  it('quadrasParaVisitar mantém quadra vazia ou com casas faltando', () => {
    const vazia = { totalCasas: 0, faltam: 0 }
    const faltando = { totalCasas: 5, faltam: 1 }
    expect(quadrasParaVisitar([vazia, faltando, { totalCasas: 5, faltam: 0 }])).toEqual([vazia, faltando])
  })
  it('quadrasParaVisitar mantém quadra sem contadores e quadra com rodada aberta, mesmo com faltam 0', () => {
    const semContadores = { totalCasas: 1, faltam: 0, semContadores: true }
    const comRodada = { totalCasas: 5, faltam: 0, rodadaAtual }
    const pronta = { totalCasas: 5, faltam: 0 }
    expect(quadrasParaVisitar([semContadores, comRodada, pronta])).toEqual([semContadores, comRodada])
  })
})

describe('podeRegistrarNaCasa', () => {
  it('exige cartão aberto, volta aberta e casa sem naoVisitar', () => {
    expect(podeRegistrarNaCasa({ estado: 'aberto' }, { rodadaAtual }, {})).toBe(true)
    expect(podeRegistrarNaCasa({ estado: 'aberto' }, { rodadaAtual }, { naoVisitar: true })).toBe(false)
    expect(podeRegistrarNaCasa({ estado: 'fechado' }, { rodadaAtual }, {})).toBe(false)
    expect(podeRegistrarNaCasa({ estado: 'aberto' }, {}, {})).toBe(false)
  })
})

describe('voltas feitas', () => {
  it('a volta aberta conta', () => {
    expect(voltasFeitas({ rodadasTotal: 3 })).toBe(3)
    expect(voltasFeitas({ rodadasTotal: 3 })).toBe(3)
    expect(voltasFeitas({ rodadasTotal: 0 })).toBe(0)
  })
  it('texto em português', () => {
    expect(textoVoltasFeitas(0)).toBe('Nenhuma volta')
    expect(textoVoltasFeitas(1)).toBe('1 volta')
    expect(textoVoltasFeitas(4)).toBe('4 voltas')
  })
})

describe('correção de voltas', () => {
  it('valida o total digitado', () => {
    expect(motivoTotalDeVoltasInvalido(0, {})).toBeNull()
    expect(motivoTotalDeVoltasInvalido(3, {})).toBeNull()
    expect(motivoTotalDeVoltasInvalido(Number.NaN, {})).toMatch(/inteiro/)
    expect(motivoTotalDeVoltasInvalido(1.5, {})).toMatch(/inteiro/)
    expect(motivoTotalDeVoltasInvalido(-1, {})).toMatch(/inteiro/)
    expect(motivoTotalDeVoltasInvalido(100, {})).toMatch(/máximo/)
  })
  it('não deixa o total abaixo da volta aberta', () => {
    expect(motivoTotalDeVoltasInvalido(1, { rodadaAtual: { ...rodadaAtual, numero: 2 } })).toMatch(/Encerre/)
    expect(motivoTotalDeVoltasInvalido(2, { rodadaAtual: { ...rodadaAtual, numero: 2 } })).toBeNull()
  })
  it('só exclui volta encerrada e que não é a atual', () => {
    expect(podeExcluirRodada({}, { id: 'r1', encerradaEm: 5 })).toBe(true)
    expect(podeExcluirRodada({}, { id: 'r1' })).toBe(false)
    expect(podeExcluirRodada({ rodadaAtual }, { id: 'r1', encerradaEm: 5 })).toBe(false)
  })
  it('a última visita do ciclo dá o status da casa e ignora observação, status antigo e outro ciclo', () => {
    const v = (id: string, em: number, extra: object) => ({ id, em, porUid: 'u', porNome: 'Ana', ciclo: 2, ...extra })
    const visitas = [
      v('a', 10, { status: 'falado' }), v('b', 20, { status: 'carta' }), v('c', 30, { obs: 'só nota' }),
      v('d', 40, { status: 'estudo' }), v('e', 50, { status: 'falado', ciclo: 1 }),
    ]
    expect(ultimaVisitaDoCiclo(visitas, 2)?.id).toBe('b')
    expect(ultimaVisitaDoCiclo([], 2)).toBeUndefined()
  })
})
