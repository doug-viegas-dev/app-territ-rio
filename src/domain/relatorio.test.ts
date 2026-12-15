import { describe, expect, it } from 'vitest'
import { atendimento, casasSemConversa, filtrarCasas, melhorEPior, ordenarPorTaxa, porCartao, porHorario, porQuadra, poucosDados, registros, turnoDe, type CasaResumo, type LinhaCasa, type ResumoCartao } from './relatorio'

const em = (ano: number, mes: number, dia: number, hora = 10, minuto = 0) => new Date(ano, mes - 1, dia, hora, minuto).getTime()
const agora = em(2026, 12, 14, 12)

const casa = (d: Partial<CasaResumo> = {}): CasaResumo => ({ quadraId: 'q1', rua: 'Rua A', numero: '1', resultados: {}, ...d })
const resumo = (casas: Record<string, CasaResumo>, d: { cartaoId?: string; voltasAbertas?: string[] } = {}): ResumoCartao => ({
  cartaoId: d.cartaoId ?? 'c1',
  atualizadoEm: agora,
  cartaoAtualizadoEm: 1,
  dados: { quadras: { q1: 'Quadra A', q2: 'Quadra B' }, casas, voltasAbertas: d.voltasAbertas ?? [] },
})

describe('atendimento e turno', () => {
  it('conversado e o estudo antigo contam como atendeu', () => {
    expect(atendimento('falado')).toBe(true)
    expect(atendimento('estudo')).toBe(true)
  })
  it('não atendeu, não em casa e carta contam como não atendeu', () => {
    for (const s of ['sem_resposta', 'nao_em_casa', 'carta'] as const) expect(atendimento(s)).toBe(false)
  })
  it('pendente e não visitar não contam', () => {
    expect(atendimento('pendente')).toBeNull()
    expect(atendimento('nao_visitar')).toBeNull()
  })
  it('manhã antes das 12h, tarde até antes das 17h, noitinha das 17h às 20h, noite a partir das 20h', () => {
    expect(turnoDe(em(2026, 12, 12, 11, 59))).toBe('manha')
    expect(turnoDe(em(2026, 12, 12, 12))).toBe('tarde')
    expect(turnoDe(em(2026, 12, 12, 16, 59))).toBe('tarde')
    expect(turnoDe(em(2026, 12, 12, 17))).toBe('noitinha')
    expect(turnoDe(em(2026, 12, 12, 19, 59))).toBe('noitinha')
    expect(turnoDe(em(2026, 12, 12, 20))).toBe('noite')
  })
  it('menos de 10 resultados é pouco dado', () => {
    expect(poucosDados({ atendeu: 9, total: 9 })).toBe(true)
    expect(poucosDados({ atendeu: 0, total: 10 })).toBe(false)
  })
})

describe('registros', () => {
  const base = resumo({
    h1: casa({ resultados: { v1: [em(2026, 11, 7), 'falado'], v2: [em(2026, 8, 1), 'sem_resposta'], velho: [em(2024, 11, 1), 'falado'], aberta: [em(2026, 12, 13), 'falado'], obs: [em(2026, 11, 1), 'pendente'] } }),
    h2: casa({ naoVisitar: true, resultados: { v1: [em(2026, 11, 7), 'falado'] } }),
    h3: casa({ quadraId: 'q2', estudo: true, resultados: { v1: [em(2026, 11, 8), 'carta'] } }),
  }, { voltasAbertas: ['aberta'] })

  it('deixa fora a volta aberta, a casa "não visitar", o que passou de 2 anos e o que não é resultado', () => {
    const rs = registros([base], { agora, periodo: 'tudo' })
    expect(rs.map((r) => `${r.casaId}:${r.em}`).sort()).toEqual([`h1:${em(2026, 11, 7)}`, `h1:${em(2026, 8, 1)}`, `h3:${em(2026, 11, 8)}`].sort())
    expect(rs.find((r) => r.casaId === 'h3')).toEqual({ cartaoId: 'c1', quadraId: 'q2', casaId: 'h3', em: em(2026, 11, 8), atendeu: false })
  })
  it('o período de 3 meses deixa fora o que tem 4 meses e o de 12 meses inclui', () => {
    expect(registros([base], { agora, periodo: '3m' })).toHaveLength(2)
    expect(registros([base], { agora, periodo: '12m' })).toHaveLength(3)
  })
  it('filtra por cartão', () => {
    const outro = resumo({ h9: casa({ resultados: { v1: [em(2026, 11, 7), 'falado'] } }) }, { cartaoId: 'c2' })
    expect(registros([base, outro], { agora, periodo: '12m', cartaoId: 'c2' }).map((r) => r.casaId)).toEqual(['h9'])
  })
  it('sem resumos não há registros nem eleitos', () => {
    expect(registros([], { agora, periodo: '12m' })).toEqual([])
    expect(porHorario([])).toEqual([])
    expect(melhorEPior([])).toEqual({})
  })
})

describe('agrupamentos', () => {
  const r = (d: { cartaoId?: string; quadraId?: string; em: number; atendeu: boolean }) => ({ cartaoId: 'c1', quadraId: 'q1', casaId: 'h1', ...d })
  const lista = [
    r({ em: em(2026, 12, 12, 9), atendeu: true }),
    r({ em: em(2026, 12, 5, 10), atendeu: false }),
    r({ em: em(2026, 12, 12, 19), atendeu: true, quadraId: 'q2', cartaoId: 'c2' }),
  ]
  it('por dia da semana e turno', () => {
    const comNoite = [...lista, r({ em: em(2026, 12, 12, 21), atendeu: false })]
    expect(porHorario(comNoite)).toEqual(expect.arrayContaining([
      { dia: 6, turno: 'manha', atendeu: 1, total: 2 },
      { dia: 6, turno: 'noitinha', atendeu: 1, total: 1 },
      { dia: 6, turno: 'noite', atendeu: 0, total: 1 },
    ]))
    expect(porHorario(comNoite)).toHaveLength(3)
  })
  it('por cartão e por quadra', () => {
    expect(porCartao(lista)).toEqual(expect.arrayContaining([{ id: 'c1', atendeu: 1, total: 2 }, { id: 'c2', atendeu: 1, total: 1 }]))
    expect(porQuadra(lista)).toEqual(expect.arrayContaining([{ id: 'q1', atendeu: 1, total: 2 }, { id: 'q2', atendeu: 1, total: 1 }]))
  })
})

describe('ordem e eleitos', () => {
  const t = (atendeu: number, total: number) => ({ atendeu, total })
  it('melhor e pior ignoram poucos dados; no empate ganha o de mais registros', () => {
    expect(melhorEPior([t(1, 1), t(6, 10), t(2, 10), t(12, 20)])).toEqual({ melhor: t(12, 20), pior: t(2, 10) })
    expect(melhorEPior([t(2, 10), t(4, 20), t(9, 10)]).pior).toEqual(t(4, 20))
  })
  it('com um só elegível há melhor e não há pior', () => {
    const r = melhorEPior([t(5, 10), t(3, 3)])
    expect(r.melhor).toEqual(t(5, 10))
    expect(r.pior).toBeUndefined()
  })
  it('da menor taxa para a maior, com poucos dados no fim', () => {
    expect(ordenarPorTaxa([t(5, 10), t(0, 3), t(1, 10)])).toEqual([t(1, 10), t(5, 10), t(0, 3)])
  })
})

describe('casas sem conversa', () => {
  const base = resumo({
    umaVez: casa({ numero: '10', resultados: { v1: [em(2026, 11, 1), 'sem_resposta'] } }),
    duas: casa({ numero: '12', resultados: { v1: [em(2026, 10, 1), 'sem_resposta'], v2: [em(2026, 11, 1), 'carta'] } }),
    nenhuma: casa({ numero: undefined, descricao: 'casa azul' }),
    conversouNova: casa({ numero: '14', resultados: { v1: [em(2026, 11, 20), 'falado'] } }),
    conversouVelha: casa({ numero: '16', quadraId: 'q2', resultados: { v1: [em(2025, 6, 1), 'falado'], v2: [em(2026, 11, 1), 'nao_em_casa'] } }),
    estudo: casa({ estudo: true }),
    naoVisitar: casa({ naoVisitar: true }),
    soAberta: casa({ numero: '18', resultados: { aberta: [em(2026, 12, 13), 'falado'] } }),
  }, { voltasAbertas: ['aberta'] })

  it('nunca conversadas: mais tentativas primeiro, depois as sem tentativa', () => {
    const { nunca } = casasSemConversa([base], agora)
    expect(nunca.map((l) => [l.casaId, l.tentativas])).toEqual([['duas', 2], ['umaVez', 1], ['nenhuma', 0], ['soAberta', 0]])
    expect(nunca.find((l) => l.casaId === 'nenhuma')).toEqual({ cartaoId: 'c1', quadraId: 'q1', casaId: 'nenhuma', quadraRotulo: 'Quadra A', rua: 'Rua A', numero: undefined, descricao: 'casa azul', ultimaConversa: undefined, tentativas: 0 })
  })
  it('há mais tempo sem conversa: a conversa mais antiga primeiro', () => {
    const { antigas } = casasSemConversa([base], agora)
    expect(antigas.map((l) => [l.casaId, l.ultimaConversa, l.tentativas])).toEqual([
      ['conversouVelha', em(2025, 6, 1), 2],
      ['conversouNova', em(2026, 11, 20), 1],
    ])
    expect(antigas[0].quadraRotulo).toBe('Quadra B')
  })
  it('filtra por cartão', () => {
    expect(casasSemConversa([base], agora, 'outro')).toEqual({ nunca: [], antigas: [] })
  })
})

describe('filtrarCasas', () => {
  const linha = (casaId: string, extra: Partial<LinhaCasa> = {}): LinhaCasa => ({ cartaoId: 'c1', quadraId: 'q1', casaId, quadraRotulo: 'Quadra A', rua: 'Rua das Flores', numero: casaId, tentativas: 1, ...extra })
  const agora = em(2026, 12, 14, 12)
  const linhas = [
    linha('10'),
    linha('11', { quadraId: 'q2', quadraRotulo: 'Quadra B', rua: 'Avenida São João' }),
    linha('12', { cartaoId: 'c2', numero: undefined, descricao: 'portão azul', ultimaConversa: em(2026, 2, 1, 9) }),
    linha('13', { ultimaConversa: em(2026, 10, 20, 9) }),
  ]
  const ids = (l: LinhaCasa[]) => l.map((x) => x.casaId)

  it('sem filtro devolve tudo na mesma ordem', () => {
    expect(ids(filtrarCasas(linhas, {}, agora))).toEqual(['10', '11', '12', '13'])
  })
  it('por quadra, que é única só dentro do cartão', () => {
    expect(ids(filtrarCasas(linhas, { quadra: 'c1/q2' }, agora))).toEqual(['11'])
    expect(ids(filtrarCasas(linhas, { quadra: 'c1/q1' }, agora))).toEqual(['10', '13'])
  })
  it('busca em rua, número e descrição, sem diferenciar maiúsculas nem acentos', () => {
    expect(ids(filtrarCasas(linhas, { busca: 'sao joao' }, agora))).toEqual(['11'])
    expect(ids(filtrarCasas(linhas, { busca: 'AZUL' }, agora))).toEqual(['12'])
    expect(ids(filtrarCasas(linhas, { busca: ' 10 ' }, agora))).toEqual(['10'])
    expect(ids(filtrarCasas(linhas, { busca: '   ' }, agora))).toHaveLength(4)
  })
  it('sem conversa há pelo menos N meses; quem nunca conversou fica de fora', () => {
    expect(ids(filtrarCasas(linhas, { semConversaHaMeses: 6 }, agora))).toEqual(['12'])
    expect(ids(filtrarCasas(linhas, { semConversaHaMeses: 1 }, agora))).toEqual(['12', '13'])
  })
  it('os filtros se combinam', () => {
    expect(ids(filtrarCasas(linhas, { quadra: 'c1/q1', semConversaHaMeses: 1 }, agora))).toEqual(['13'])
  })
})
