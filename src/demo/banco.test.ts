import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Cartao, Casa, EventoCartao, Quadra, Rodada, Visita } from '@/domain/types'
import { vencimentoDoRegistro } from '@/domain/historico'
import { faltaVisitar } from '@/domain/status'
import { observarMembros, removerMembro, salvarMembro, excluirQuadra, quadraTemCasas, removerRua, renomearRua, trocarOrdemDeQuadras, abrirCartaoManual, abrirRodada, criarCartao, atualizarCartao, cartaoTemCasas, excluirCartao, criarCasa, criarCasasEmFaixa, criarQuadra, encerrarRodada, excluirCasa, fecharCartaoManual, fecharEReiniciarCartao, marcarCasa, observarCartao, observarCartoes, observarCasas, observarEventos, observarQuadras, observarRodadas, observarVisitas, recalcularContadores, registrarVisita, reiniciarBanco, salvarObservacao, atualizarRelatorio, observarRelatorio } from './banco'

const usuario = { uid: 'demo', nome: 'Visitante' }

function ler<T>(observar: (cb: (v: T) => void) => () => void): T {
  let valor: T | undefined
  observar((v) => { valor = v })()
  return valor as T
}

describe('banco de demonstração', () => {
  beforeEach(reiniciarBanco)

  it('traz cartões abertos antes dos fechados', () => {
    const cartoes = ler<Cartao[]>(observarCartoes)
    expect(cartoes.map((c) => c.estado)).toEqual(['aberto', 'aberto', 'fechado'])
  })

  it('a visita semeada na volta aberta tem o id da volta', () => {
    const cartao = ler<Cartao[]>(observarCartoes).find((c) => c.numero === '13') as Cartao
    const [quadra] = ler<Quadra[]>((cb) => observarQuadras(cartao.id, cb))
    const casa = ler<Casa[]>((cb) => observarCasas(cartao.id, quadra.id, cb)).find((c) => c.numero === '14') as Casa
    const visitas = ler<Visita[]>((cb) => observarVisitas(cartao.id, quadra.id, casa.id, cb))
    expect(visitas.map((v) => v.id)).toContain(quadra.rodadaAtual?.id)
  })

  it('registrar visita atualiza a casa e o contador do cartão', async () => {
    const cartao = ler<Cartao[]>(observarCartoes).find((c) => c.numero === '12') as Cartao
    const [quadra] = ler((cb: (q: import('@/domain/types').Quadra[]) => void) => observarQuadras(cartao.id, cb))
    const casas = ler<Casa[]>((cb) => observarCasas(cartao.id, quadra.id, cb))
    const pendente = casas.find((c) => c.status === 'pendente') as Casa
    await registrarVisita({ cartao, quadraId: quadra.id, casa: pendente, novoStatus: 'falado', rodada: 1, rodadaId: 'r1', usuario })
    const depois = ler<Cartao | null>((cb) => observarCartao(cartao.id, cb)) as Cartao
    expect(depois.resolvidas).toBe(cartao.resolvidas + 1)
  })

  it('não fecha o cartão sozinho quando a última casa é resolvida', async () => {
    const cartao = ler<Cartao[]>(observarCartoes).find((c) => c.numero === '13') as Cartao
    const [quadra] = ler((cb: (q: import('@/domain/types').Quadra[]) => void) => observarQuadras(cartao.id, cb))
    const pendente = ler<Casa[]>((cb) => observarCasas(cartao.id, quadra.id, cb)).find((c) => c.status === 'pendente') as Casa
    await registrarVisita({ cartao, quadraId: quadra.id, casa: pendente, novoStatus: 'falado', rodada: 1, rodadaId: 'r1', usuario })
    const depois = ler<Cartao | null>((cb) => observarCartao(cartao.id, cb)) as Cartao
    expect(depois.estado).toBe('aberto')
    expect(depois.ciclo).toBe(cartao.ciclo)
  })

  it('não registra visita em cartão fechado', async () => {
    const cartao = ler<Cartao[]>(observarCartoes).find((c) => c.estado === 'fechado') as Cartao
    const [quadra] = ler((cb: (q: import('@/domain/types').Quadra[]) => void) => observarQuadras(cartao.id, cb))
    const casa = ler<Casa[]>((cb) => observarCasas(cartao.id, quadra.id, cb))[0]
    await expect(registrarVisita({ cartao, quadraId: quadra.id, casa, novoStatus: 'falado', rodada: 1, rodadaId: 'r1', usuario })).rejects.toThrow('Cartão fechado')
  })

  it('reiniciar o banco devolve os dados de exemplo', async () => {
    const cartao = ler<Cartao[]>(observarCartoes).find((c) => c.numero === '13') as Cartao
    const [quadra] = ler((cb: (q: import('@/domain/types').Quadra[]) => void) => observarQuadras(cartao.id, cb))
    const pendente = ler<Casa[]>((cb) => observarCasas(cartao.id, quadra.id, cb)).find((c) => c.status === 'pendente') as Casa
    await registrarVisita({ cartao, quadraId: quadra.id, casa: pendente, novoStatus: 'falado', rodada: 1, rodadaId: 'r1', usuario })
    reiniciarBanco()
    expect(ler<Cartao[]>(observarCartoes).find((c) => c.numero === '13')?.estado).toBe('aberto')
  })
})

describe('rodadas na demonstração', () => {
  beforeEach(reiniciarBanco)
  const cartaoQuadra = () => {
    const cartao = ler<Cartao[]>(observarCartoes).find((c) => c.numero === '12') as Cartao
    const quadras = () => ler<Quadra[]>((cb) => observarQuadras(cartao.id, cb))
    return { cartao, quadras }
  }

  it('a semente do cartão 13 traz uma rodada aberta e uma encerrada, com seus eventos', () => {
    const cartao = ler<Cartao[]>(observarCartoes).find((c) => c.numero === '13') as Cartao
    const [q] = ler((cb: (q: Quadra[]) => void) => observarQuadras(cartao.id, cb))
    expect(q).toMatchObject({ totalCasas: 4, faltam: 1, rodadasTotal: 2, rodadaAtual: { numero: 2, porNome: 'Bruno Alves' } })
    const rodadas = ler<Rodada[]>((cb) => observarRodadas(cartao.id, q.id, cb))
    expect(rodadas.map((r) => [r.numero, r.encerradaEm !== undefined])).toEqual([[2, false], [1, true]])
    const eventos = ler<EventoCartao[]>((cb) => observarEventos(cartao.id, cb))
    expect(eventos.filter((e) => e.tipo === 'rodada').map((e) => `${e.motivo}:${e.rodada}`).sort()).toEqual(['rodada_aberta:1', 'rodada_aberta:2', 'rodada_encerrada:1'])
  })

  it('abrir o cartão zera as voltas de todas as quadras', async () => {
    const cartao = ler<Cartao[]>(observarCartoes).find((c) => c.numero === '13') as Cartao
    const quadras = () => ler<Quadra[]>((cb) => observarQuadras(cartao.id, cb))
    expect(quadras()[0]).toMatchObject({ rodadasTotal: 2, rodadaAtual: { numero: 2 } })
    await abrirCartaoManual(cartao, usuario, quadras())
    for (const q of quadras()) {
      expect(q.rodadasTotal).toBe(0)
      expect(q.rodadaAtual).toBeUndefined()
    }
    const depois = ler<Cartao | null>((cb) => observarCartao(cartao.id, cb)) as Cartao
    expect(depois.estado).toBe('aberto')
    expect(ler<EventoCartao[]>((cb) => observarEventos(cartao.id, cb)).some((e) => e.motivo === 'abertura')).toBe(true)
    const [q] = quadras()
    await abrirRodada(cartao.id, q, usuario)
    expect(quadras()[0].rodadaAtual).toMatchObject({ numero: 1 })
  })

  it('a semente traz contadores das quadras coerentes com as casas', () => {
    const { cartao, quadras } = cartaoQuadra()
    const [a, b] = quadras()
    // a casa marcada "não visitar" fica fora das contas; a de estudo está Pendente
    expect(a).toMatchObject({ totalCasas: 9, faltam: 6, rodadasTotal: 0 })
    expect(b).toMatchObject({ totalCasas: 4, faltam: 3, rodadasTotal: 0 })
    expect(cartao).toMatchObject({ totalCasas: 13, resolvidas: 4 })
  })

  it('a semente usa marcas, só status novos e visitas com expiraEm', () => {
    const { cartao, quadras } = cartaoQuadra()
    const casas = ler<Casa[]>((cb) => observarCasas(cartao.id, quadras()[0].id, cb))
    expect(casas.find((c) => c.numero === '106')).toMatchObject({ status: 'pendente', estudo: true })
    expect(casas.find((c) => c.numero === '108')).toMatchObject({ status: 'pendente', naoVisitar: true })
    expect(casas.every((c) => ['pendente', 'falado', 'sem_resposta', 'nao_em_casa', 'carta'].includes(c.status))).toBe(true)
    for (const c of casas) {
      for (const v of ler<Visita[]>((cb) => observarVisitas(cartao.id, quadras()[0].id, c.id, cb))) expect(v.expiraEm).toBe(vencimentoDoRegistro(v.em))
    }
  })

  it('abrirRodada cria a rodada 1 com quem e quando', async () => {
    const { cartao, quadras } = cartaoQuadra()
    const antes = Date.now()
    await abrirRodada(cartao.id, quadras()[0], usuario)
    const q = quadras()[0]
    expect(q.rodadasTotal).toBe(1)
    expect(q.rodadaAtual).toMatchObject({ numero: 1, porNome: 'Visitante' })
    expect(q.rodadaAtual?.em).toBeGreaterThanOrEqual(antes)
    const [r] = ler<Rodada[]>((cb) => observarRodadas(cartao.id, q.id, cb))
    expect(r).toMatchObject({ id: q.rodadaAtual?.id, numero: 1, abertaPorUid: 'demo', abertaPorNome: 'Visitante' })
  })

  it('abrirRodada na quadra com rodada aberta lança erro', async () => {
    const { cartao, quadras } = cartaoQuadra()
    await abrirRodada(cartao.id, quadras()[0], usuario)
    await expect(abrirRodada(cartao.id, quadras()[0], usuario)).rejects.toThrow()
    expect(ler<Rodada[]>((cb) => observarRodadas(cartao.id, quadras()[0].id, cb))).toHaveLength(1)
  })

  it('encerrarRodada grava quem e quando e limpa rodadaAtual; a seguinte é a 2', async () => {
    const { cartao, quadras } = cartaoQuadra()
    await expect(encerrarRodada(cartao.id, quadras()[0], usuario)).rejects.toThrow()
    await abrirRodada(cartao.id, quadras()[0], usuario)
    await encerrarRodada(cartao.id, quadras()[0], { uid: 'outro', nome: 'Ana' })
    const q = quadras()[0]
    expect(q.rodadaAtual).toBeUndefined()
    expect(q.rodadasTotal).toBe(1)
    const [r1] = ler<Rodada[]>((cb) => observarRodadas(cartao.id, q.id, cb))
    expect(r1).toMatchObject({ numero: 1, encerradaPorUid: 'outro', encerradaPorNome: 'Ana' })
    expect(r1.encerradaEm).toBeGreaterThan(0)
    await abrirRodada(cartao.id, quadras()[0], usuario)
    expect(quadras()[0]).toMatchObject({ rodadasTotal: 2, rodadaAtual: { numero: 2 } })
    expect(ler<Rodada[]>((cb) => observarRodadas(cartao.id, q.id, cb)).map((r) => r.numero)).toEqual([2, 1])
  })

  it('observarRodadas ordena da mais recente para a mais antiga por data, não por número', async () => {
    const { cartao, quadras } = cartaoQuadra()
    vi.useFakeTimers()
    try {
      vi.setSystemTime(5000)
      await abrirRodada(cartao.id, quadras()[0], usuario)
      await encerrarRodada(cartao.id, quadras()[0], usuario)
      vi.setSystemTime(2000)
      await abrirRodada(cartao.id, quadras()[0], usuario)
    } finally {
      vi.useRealTimers()
    }
    const rodadas = ler<Rodada[]>((cb) => observarRodadas(cartao.id, quadras()[0].id, cb))
    expect(rodadas.map((r) => [r.numero, r.abertaEm])).toEqual([[1, 5000], [2, 2000]])
  })

  it('abrir e encerrar gravam eventos com quadra e número', async () => {
    const { cartao, quadras } = cartaoQuadra()
    await abrirRodada(cartao.id, quadras()[1], usuario)
    await encerrarRodada(cartao.id, quadras()[1], usuario)
    const ev = ler<EventoCartao[]>((cb) => observarEventos(cartao.id, cb)).filter((e) => e.tipo === 'rodada')
    expect(ev.map((e) => e.motivo).sort()).toEqual(['rodada_aberta', 'rodada_encerrada'])
    for (const e of ev) expect(e).toMatchObject({ quadraId: quadras()[1].id, quadraRotulo: 'B', rodada: 1, porUid: 'demo' })
  })

  it('criarQuadra nasce com contadores zerados e observarEventos respeita o limite', async () => {
    const { cartao, quadras } = cartaoQuadra()
    await criarQuadra(cartao.id, { rotulo: 'C', ruas: ['Rua X'] })
    expect(quadras().find((q) => q.rotulo === 'C')).toMatchObject({ totalCasas: 0, faltam: 0, rodadasTotal: 0 })
    expect(ler<EventoCartao[]>((cb) => observarEventos(cartao.id, cb, 2))).toHaveLength(2)
  })
})

describe('visitas, casas e fechamento na demonstração', () => {
  beforeEach(reiniciarBanco)
  const cenario = (numero = '12') => {
    const cartao = () => ler<Cartao[]>(observarCartoes).find((c) => c.numero === numero) as Cartao
    const quadras = () => ler<Quadra[]>((cb) => observarQuadras(cartao().id, cb))
    const casas = (quadraId: string) => ler<Casa[]>((cb) => observarCasas(cartao().id, quadraId, cb))
    return { cartao, quadras, casas }
  }

  it('mudar o status na mesma volta regrava a entrada em vez de criar outra; outra volta cria nova', async () => {
    const { cartao, quadras, casas } = cenario()
    const q = quadras()[0]
    const pendente = casas(q.id).find((c) => c.status === 'pendente') as Casa
    const visitas = () => ler<Visita[]>((cb) => observarVisitas(cartao().id, q.id, pendente.id, cb))
    const antes = visitas().length
    await registrarVisita({ cartao: cartao(), quadraId: q.id, rodada: 3, rodadaId: 'r3', casa: pendente, novoStatus: 'sem_resposta', usuario })
    const atual = casas(q.id).find((c) => c.id === pendente.id) as Casa
    await registrarVisita({ cartao: cartao(), quadraId: q.id, rodada: 3, rodadaId: 'r3', casa: atual, novoStatus: 'falado', usuario })
    expect(visitas()).toHaveLength(antes + 1)
    expect(visitas().find((v) => v.id === 'r3')).toMatchObject({ status: 'falado', rodada: 3 })
    await registrarVisita({ cartao: cartao(), quadraId: q.id, rodada: 4, rodadaId: 'r4', casa: casas(q.id).find((c) => c.id === pendente.id) as Casa, novoStatus: 'carta', usuario })
    expect(visitas()).toHaveLength(antes + 2)
  })

  it('registrarVisita grava a rodada na visita', async () => {
    const { cartao, quadras, casas } = cenario()
    const q = quadras()[0]
    const pendente = casas(q.id).find((c) => c.status === 'pendente') as Casa
    await registrarVisita({ cartao: cartao(), quadraId: q.id, rodada: 3, rodadaId: 'r3', casa: pendente, novoStatus: 'falado', usuario })
    const [v] = ler<Visita[]>((cb) => observarVisitas(cartao().id, q.id, pendente.id, cb))
    expect(v).toMatchObject({ status: 'falado', rodada: 3, ciclo: cartao().ciclo })
  })

  it('registrarVisita ajusta faltam da quadra', async () => {
    const { cartao, quadras, casas } = cenario()
    const q = quadras()[0]
    const pendente = casas(q.id).find((c) => c.status === 'pendente') as Casa
    await registrarVisita({ cartao: cartao(), quadraId: q.id, rodada: 1, rodadaId: 'r1', casa: pendente, novoStatus: 'falado', usuario })
    expect(quadras()[0].faltam).toBe(q.faltam - 1)
    await registrarVisita({ cartao: cartao(), quadraId: q.id, rodada: 1, rodadaId: 'r1', casa: { ...pendente, status: 'falado' }, novoStatus: 'sem_resposta', usuario })
    expect(quadras()[0].faltam).toBe(q.faltam)
  })

  it('criarCasa com resultado falado grava casa e visita, com resolvidas +1 e faltam inalterado', async () => {
    const { cartao, quadras, casas } = cenario()
    const q = quadras()[0]
    const antes = cartao()
    const id = await criarCasa(antes.id, q.id, { rua: 'Rua dos Ipês', numero: '99', resultado: { status: 'falado', usuario, ciclo: antes.ciclo, rodada: 2, rodadaId: 'r2' } }, casas(q.id))
    expect(casas(q.id).find((c) => c.id === id)).toMatchObject({ status: 'falado', ultimoPor: 'Visitante' })
    expect(ler<Visita[]>((cb) => observarVisitas(antes.id, q.id, id, cb))[0]).toMatchObject({ status: 'falado', rodada: 2, ciclo: antes.ciclo })
    expect(cartao()).toMatchObject({ totalCasas: antes.totalCasas + 1, resolvidas: antes.resolvidas + 1 })
    expect(quadras()[0]).toMatchObject({ totalCasas: q.totalCasas + 1, faltam: q.faltam })
  })

  it('criarCasa e excluirCasa respeitam a nova conta', async () => {
    const { cartao, quadras, casas } = cenario()
    const q = quadras()[0]
    const antes = cartao()
    const id = await criarCasa(antes.id, q.id, { rua: 'Rua dos Ipês', numero: '96', resultado: { status: 'carta', usuario, ciclo: antes.ciclo, rodada: 1, rodadaId: 'r1' } }, casas(q.id))
    const [v] = ler<Visita[]>((cb) => observarVisitas(antes.id, q.id, id, cb))
    expect(v).toMatchObject({ status: 'carta', rodada: 1, ciclo: antes.ciclo })
    expect(v.expiraEm).toBe(vencimentoDoRegistro(v.em))
    expect(cartao()).toMatchObject({ totalCasas: antes.totalCasas + 1, resolvidas: antes.resolvidas + 1 })
    expect(quadras()[0]).toMatchObject({ totalCasas: q.totalCasas + 1, faltam: q.faltam })
    const marcada = casas(q.id).find((c) => c.naoVisitar) as Casa
    const meio = { cartao: cartao(), quadra: quadras()[0] }
    await excluirCasa(antes.id, q.id, marcada)
    expect(cartao()).toMatchObject({ totalCasas: meio.cartao.totalCasas, resolvidas: meio.cartao.resolvidas })
    expect(quadras()[0]).toMatchObject({ totalCasas: meio.quadra.totalCasas, faltam: meio.quadra.faltam })
  })

  it('registrarVisita grava expiraEm dois anos depois e não aceita obs', async () => {
    const { cartao, quadras, casas } = cenario()
    const q = quadras()[0]
    const pendente = casas(q.id).find((c) => c.status === 'pendente' && !c.naoVisitar && !c.estudo) as Casa
    await registrarVisita({ cartao: cartao(), quadraId: q.id, rodada: 1, rodadaId: 'r1', casa: pendente, novoStatus: 'falado', usuario, obs: 'não deve ser gravada' } as Parameters<typeof registrarVisita>[0])
    const [v] = ler<Visita[]>((cb) => observarVisitas(cartao().id, q.id, pendente.id, cb))
    expect(v.status).toBe('falado')
    expect(v.expiraEm).toBe(vencimentoDoRegistro(v.em))
    expect(v.obs).toBeUndefined()
  })

  it('registrarVisita recusa casa marcada como não visitar', async () => {
    const { cartao, quadras, casas } = cenario()
    const q = quadras()[0]
    const antes = cartao()
    const marcada = casas(q.id).find((c) => c.naoVisitar) as Casa
    const visitasAntes = ler<Visita[]>((cb) => observarVisitas(antes.id, q.id, marcada.id, cb)).length
    await expect(registrarVisita({ cartao: antes, quadraId: q.id, rodada: 1, rodadaId: 'r1', casa: marcada, novoStatus: 'falado', usuario })).rejects.toThrow('Casa marcada como não visitar')
    expect(ler<Visita[]>((cb) => observarVisitas(antes.id, q.id, marcada.id, cb))).toHaveLength(visitasAntes)
    expect(casas(q.id).find((c) => c.id === marcada.id)?.status).toBe('pendente')
    expect(cartao()).toMatchObject({ totalCasas: antes.totalCasas, resolvidas: antes.resolvidas })
    expect(quadras()[0]).toMatchObject({ totalCasas: q.totalCasas, faltam: q.faltam })
  })

  it('registrarVisita com carta e conversado soma em resolvidas; não em casa não soma', async () => {
    const { cartao, quadras, casas } = cenario()
    const q = quadras()[1]
    const antes = cartao()
    const [c1, c2, c3] = casas(q.id).filter((c) => c.status === 'pendente')
    await registrarVisita({ cartao: cartao(), quadraId: q.id, rodada: 1, rodadaId: 'r1', casa: c1, novoStatus: 'carta', usuario })
    await registrarVisita({ cartao: cartao(), quadraId: q.id, rodada: 1, rodadaId: 'r1', casa: c2, novoStatus: 'falado', usuario })
    await registrarVisita({ cartao: cartao(), quadraId: q.id, rodada: 1, rodadaId: 'r1', casa: c3, novoStatus: 'nao_em_casa', usuario })
    expect(cartao()).toMatchObject({ totalCasas: antes.totalCasas, resolvidas: antes.resolvidas + 2 })
    expect(quadras()[1]).toMatchObject({ totalCasas: q.totalCasas, faltam: q.faltam - 2 })
  })

  describe('marcarCasa', () => {
    const marcar = (cartaoId: string, quadraId: string, casa: Casa, marca: 'naoVisitar' | 'estudo', ligada: boolean, op = {}) =>
      marcarCasa({ cartaoId, quadraId, casa, marca, ligada, usuario, ...op })

    it('marcarCasa naoVisitar numa casa Conversado tira da conta', async () => {
      const { cartao, quadras, casas } = cenario()
      const q = quadras()[0]
      const antes = cartao()
      const falada = casas(q.id).find((c) => c.status === 'falado') as Casa
      await marcar(antes.id, q.id, falada, 'naoVisitar', true)
      expect(cartao()).toMatchObject({ totalCasas: antes.totalCasas - 1, resolvidas: antes.resolvidas - 1 })
      expect(quadras()[0]).toMatchObject({ totalCasas: q.totalCasas - 1, faltam: q.faltam })
      const casa = casas(q.id).find((c) => c.id === falada.id) as Casa
      expect(casa).toMatchObject({ naoVisitar: true, naoVisitarPor: 'Visitante', status: 'falado' })
      expect(typeof casa.naoVisitarEm).toBe('number')
    })

    it('marcarCasa naoVisitar numa casa Pendente', async () => {
      const { cartao, quadras, casas } = cenario()
      const q = quadras()[0]
      const antes = cartao()
      const pendente = casas(q.id).find((c) => c.status === 'pendente' && !c.naoVisitar) as Casa
      await marcar(antes.id, q.id, pendente, 'naoVisitar', true)
      expect(cartao()).toMatchObject({ totalCasas: antes.totalCasas - 1, resolvidas: antes.resolvidas })
      expect(quadras()[0]).toMatchObject({ totalCasas: q.totalCasas - 1, faltam: q.faltam - 1 })
    })

    it('marcarCasa desmarcar devolve às contas', async () => {
      const { cartao, quadras, casas } = cenario()
      const q = quadras()[0]
      const antes = cartao()
      const falada = casas(q.id).find((c) => c.status === 'falado') as Casa
      const pendente = casas(q.id).find((c) => c.status === 'pendente' && !c.naoVisitar) as Casa
      await marcar(antes.id, q.id, falada, 'naoVisitar', true)
      await marcar(antes.id, q.id, pendente, 'naoVisitar', true)
      for (const id of [falada.id, pendente.id]) await marcar(antes.id, q.id, casas(q.id).find((c) => c.id === id) as Casa, 'naoVisitar', false)
      expect(cartao()).toMatchObject({ totalCasas: antes.totalCasas, resolvidas: antes.resolvidas })
      expect(quadras()[0]).toMatchObject({ totalCasas: q.totalCasas, faltam: q.faltam })
      for (const id of [falada.id, pendente.id]) {
        const c = casas(q.id).find((x) => x.id === id) as Casa
        expect('naoVisitar' in c || 'naoVisitarPor' in c || 'naoVisitarEm' in c).toBe(false)
      }
    })

    it('marcarCasa repetida não conta duas vezes', async () => {
      const { cartao, quadras, casas } = cenario()
      const q = quadras()[0]
      const antes = cartao()
      const marcada = casas(q.id).find((c) => c.naoVisitar) as Casa
      await marcar(antes.id, q.id, marcada, 'naoVisitar', true)
      await marcar(antes.id, q.id, casas(q.id).find((c) => !c.naoVisitar) as Casa, 'naoVisitar', false)
      expect(cartao()).toMatchObject({ totalCasas: antes.totalCasas, resolvidas: antes.resolvidas })
      expect(quadras()[0]).toMatchObject({ totalCasas: q.totalCasas, faltam: q.faltam })
    })

    it('desmarcar mantém o status; registrar visita mantém a marca de estudo', async () => {
      const { cartao, quadras, casas } = cenario()
      const q = quadras()[0]
      const alvo = casas(q.id).find((c) => c.status === 'pendente' && !c.naoVisitar && !c.estudo) as Casa
      await marcar(cartao().id, q.id, alvo, 'estudo', true)
      const marcada = casas(q.id).find((c) => c.id === alvo.id) as Casa
      await registrarVisita({ cartao: cartao(), quadraId: q.id, rodada: 1, rodadaId: 'r1', casa: marcada, novoStatus: 'falado', usuario })
      expect(casas(q.id).find((c) => c.id === alvo.id)).toMatchObject({ status: 'falado', estudo: true })
      await marcar(cartao().id, q.id, casas(q.id).find((c) => c.id === alvo.id) as Casa, 'estudo', false)
      expect(casas(q.id).find((c) => c.id === alvo.id)).toMatchObject({ status: 'falado' })
    })

    it('marcarCasa estudo só grava a marca', async () => {
      const { cartao, quadras, casas } = cenario()
      const q = quadras()[0]
      const antes = cartao()
      const falada = casas(q.id).find((c) => c.status === 'falado') as Casa
      await marcar(antes.id, q.id, falada, 'estudo', true)
      const casa = casas(q.id).find((c) => c.id === falada.id) as Casa
      expect(casa).toMatchObject({ estudo: true, estudoPor: 'Visitante', status: 'falado' })
      expect(typeof casa.estudoEm).toBe('number')
      expect(cartao()).toMatchObject({ totalCasas: antes.totalCasas, resolvidas: antes.resolvidas })
      expect(quadras()[0]).toMatchObject({ totalCasas: q.totalCasas, faltam: q.faltam })
      await marcar(antes.id, q.id, casa, 'estudo', false)
      const sem = casas(q.id).find((c) => c.id === falada.id) as Casa
      expect('estudo' in sem || 'estudoPor' in sem || 'estudoEm' in sem).toBe(false)
    })

    it('quadraSemContadores não toca na quadra em nenhuma marca', async () => {
      const { cartao, quadras, casas } = cenario()
      const q = quadras()[0]
      const antes = cartao()
      const op = { quadraSemContadores: true }
      const pendente = casas(q.id).find((c) => c.status === 'pendente' && !c.naoVisitar) as Casa
      await marcar(antes.id, q.id, pendente, 'naoVisitar', true, op)
      expect(cartao().totalCasas).toBe(antes.totalCasas - 1)
      await marcar(antes.id, q.id, casas(q.id).find((c) => c.id === pendente.id) as Casa, 'naoVisitar', false, op)
      await marcar(antes.id, q.id, pendente, 'estudo', true, op)
      expect(cartao().totalCasas).toBe(antes.totalCasas)
      expect(quadras()[0]).toMatchObject({ totalCasas: q.totalCasas, faltam: q.faltam })
    })
  })

  it('salvarObservacao grava visita sem status', async () => {
    const { cartao, quadras, casas } = cenario()
    const q = quadras()[0]
    const antes = cartao()
    const casa = casas(q.id).find((c) => c.status === 'pendente' && !c.naoVisitar && !c.estudo) as Casa
    const base = { cartaoId: antes.id, quadraId: q.id, casaId: casa.id, ciclo: antes.ciclo, usuario }
    await expect(salvarObservacao({ ...base, texto: '' })).rejects.toThrow('Observação vazia')
    await expect(salvarObservacao({ ...base, texto: '   ' })).rejects.toThrow('Observação vazia')
    await salvarObservacao({ ...base, texto: '  voltar à tarde ' })
    const visitas = ler<Visita[]>((cb) => observarVisitas(antes.id, q.id, casa.id, cb))
    expect(visitas).toHaveLength(1)
    expect(visitas[0]).toMatchObject({ obs: 'voltar à tarde', ciclo: antes.ciclo, porUid: 'demo', porNome: 'Visitante' })
    expect(visitas[0].status).toBeUndefined()
    expect(visitas[0].expiraEm).toBe(vencimentoDoRegistro(visitas[0].em))
    const depois = casas(q.id).find((c) => c.id === casa.id) as Casa
    expect(depois.status).toBe('pendente')
    expect(depois.ultimaVisitaEm).toBeUndefined()
    expect(cartao()).toMatchObject({ totalCasas: antes.totalCasas, resolvidas: antes.resolvidas })
    expect(quadras()[0]).toMatchObject({ totalCasas: q.totalCasas, faltam: q.faltam })
  })

  it('criarCasa com resultado pendente ou sem resultado não cria visita', async () => {
    const { cartao, quadras, casas } = cenario()
    const q = quadras()[0]
    const antes = cartao()
    const comPendente = await criarCasa(antes.id, q.id, { rua: 'Rua dos Ipês', numero: '95', resultado: { status: 'pendente', usuario, ciclo: antes.ciclo, rodada: 1, rodadaId: 'r1' } }, casas(q.id))
    const semResultado = await criarCasa(antes.id, q.id, { rua: 'Rua dos Ipês', numero: '94' }, casas(q.id))
    expect(ler<Visita[]>((cb) => observarVisitas(antes.id, q.id, comPendente, cb))).toEqual([])
    expect(ler<Visita[]>((cb) => observarVisitas(antes.id, q.id, semResultado, cb))).toEqual([])
    expect(cartao().resolvidas).toBe(antes.resolvidas)
  })

  it('criarCasa com resultado sem_resposta soma faltam; criarCasa pendente soma totalCasas e faltam', async () => {
    const { cartao, quadras, casas } = cenario()
    const q = quadras()[0]
    const antes = cartao()
    await criarCasa(antes.id, q.id, { rua: 'Rua dos Ipês', numero: '98', resultado: { status: 'sem_resposta', usuario, ciclo: antes.ciclo, rodada: 1, rodadaId: 'r1' } }, casas(q.id))
    expect(quadras()[0]).toMatchObject({ totalCasas: q.totalCasas + 1, faltam: q.faltam + 1 })
    expect(cartao().resolvidas).toBe(antes.resolvidas)
    await criarCasa(antes.id, q.id, { rua: 'Rua dos Ipês', numero: '97' }, casas(q.id))
    expect(quadras()[0]).toMatchObject({ totalCasas: q.totalCasas + 2, faltam: q.faltam + 2 })
    expect(cartao().totalCasas).toBe(antes.totalCasas + 2)
  })

  it('criarCasasEmFaixa soma o tamanho da faixa em totalCasas e faltam', async () => {
    const { cartao, quadras, casas } = cenario()
    const q = quadras()[0]
    await criarCasasEmFaixa(cartao().id, q.id, { rua: 'Rua dos Ipês', numeros: ['30', '32', '34'] }, casas(q.id))
    expect(quadras()[0]).toMatchObject({ totalCasas: q.totalCasas + 3, faltam: q.faltam + 3 })
  })

  it('excluirCasa de casa que falta reduz faltam e totalCasas; de casa resolvida reduz resolvidas', async () => {
    const { cartao, quadras, casas } = cenario()
    const q = quadras()[0]
    const antes = cartao()
    await excluirCasa(antes.id, q.id, casas(q.id).find((c) => c.status === 'pendente') as Casa)
    expect(quadras()[0]).toMatchObject({ totalCasas: q.totalCasas - 1, faltam: q.faltam - 1 })
    await excluirCasa(antes.id, q.id, casas(q.id).find((c) => c.status === 'falado') as Casa)
    expect(quadras()[0]).toMatchObject({ totalCasas: q.totalCasas - 2, faltam: q.faltam - 1 })
    expect(cartao()).toMatchObject({ totalCasas: antes.totalCasas - 2, resolvidas: antes.resolvidas - 1 })
  })

  it('fecharCartaoManual lança erro com rodada aberta e não sobe o ciclo', async () => {
    const { cartao, quadras } = cenario()
    const antes = cartao()
    await abrirRodada(antes.id, quadras()[0], usuario)
    await expect(fecharCartaoManual(antes, usuario, quadras())).rejects.toThrow('Rodada aberta')
    expect(cartao().estado).toBe('aberto')
    await encerrarRodada(antes.id, quadras()[0], usuario)
    await fecharCartaoManual(antes, usuario, quadras())
    expect(cartao()).toMatchObject({ estado: 'fechado', ciclo: antes.ciclo })
    expect(ler<EventoCartao[]>((cb) => observarEventos(antes.id, cb)).find((e) => e.motivo === 'fechamento_manual')).toMatchObject({ tipo: 'fechado' })
  })

  it('fecharEReiniciarCartao deixa o cartão fechado, ciclo +1, todas as casas Pendente com as marcas, contas sem Não visitar e um evento', async () => {
    const { cartao, quadras, casas } = cenario()
    const antes = cartao()
    const q = quadras()[0]
    // uma casa Conversado também pede para não ser visitada
    await marcarCasa({ cartaoId: antes.id, quadraId: q.id, casa: casas(q.id).find((c) => c.status === 'falado') as Casa, marca: 'naoVisitar', ligada: true, usuario })
    const todas = quadras().flatMap((x) => casas(x.id))
    const marcas = todas.map((c) => [c.id, !!c.naoVisitar, !!c.estudo])
    await fecharEReiniciarCartao(cartao(), todas, quadras(), usuario)
    const depois = quadras().flatMap((x) => casas(x.id))
    expect(cartao()).toMatchObject({ estado: 'fechado', ciclo: antes.ciclo + 1, resolvidas: 0, totalCasas: depois.filter((c) => !c.naoVisitar).length })
    expect(depois.every((c) => c.status === 'pendente')).toBe(true)
    expect(depois.map((c) => [c.id, !!c.naoVisitar, !!c.estudo])).toEqual(marcas)
    for (const x of quadras()) {
      const n = casas(x.id).filter((c) => !c.naoVisitar).length
      expect(x).toMatchObject({ totalCasas: n, faltam: n })
    }
    const ev = ler<EventoCartao[]>((cb) => observarEventos(antes.id, cb)).filter((e) => e.motivo === 'fechamento_reinicio')
    expect(ev).toHaveLength(1)
    expect(ev[0]).toMatchObject({ tipo: 'fechado', porNome: 'Visitante' })
  })

  it('fecharEReiniciarCartao lança erro com rodada aberta', async () => {
    const { cartao, quadras, casas } = cenario()
    const antes = cartao()
    await abrirRodada(antes.id, quadras()[1], usuario)
    await expect(fecharEReiniciarCartao(antes, quadras().flatMap((q) => casas(q.id)), quadras(), usuario)).rejects.toThrow('Rodada aberta')
    expect(cartao()).toMatchObject({ estado: 'aberto', ciclo: antes.ciclo })
  })

  it('com quadraSemContadores, criar, criar em faixa, registrar e excluir não mexem nos contadores da quadra, mas atualizam o cartão', async () => {
    const { cartao, quadras, casas } = cenario()
    const q = quadras()[0]
    const antes = cartao()
    const op = { quadraSemContadores: true }
    const id = await criarCasa(antes.id, q.id, { rua: 'Rua dos Ipês', numero: '90' }, casas(q.id), op)
    await criarCasasEmFaixa(antes.id, q.id, { rua: 'Rua dos Ipês', numeros: ['92', '94'] }, casas(q.id), op)
    expect(cartao().totalCasas).toBe(antes.totalCasas + 3)
    const nova = casas(q.id).find((c) => c.id === id) as Casa
    await registrarVisita({ cartao: cartao(), quadraId: q.id, rodada: 1, rodadaId: 'r1', casa: nova, novoStatus: 'falado', usuario, quadraSemContadores: true })
    expect(cartao().resolvidas).toBe(antes.resolvidas + 1)
    await excluirCasa(antes.id, q.id, casas(q.id).find((c) => c.id === id) as Casa, op)
    expect(cartao()).toMatchObject({ totalCasas: antes.totalCasas + 2, resolvidas: antes.resolvidas })
    expect(quadras()[0]).toMatchObject({ totalCasas: q.totalCasas, faltam: q.faltam })
  })

  it('fecharEReiniciarCartao grava totalCasas de cada quadra a partir das casas', async () => {
    const { cartao, quadras, casas } = cenario()
    const q = quadras()[0]
    // contador da quadra defasado de propósito (como numa quadra antiga)
    await criarCasasEmFaixa(cartao().id, q.id, { rua: 'Rua dos Ipês', numeros: ['92', '94'] }, casas(q.id), { quadraSemContadores: true })
    expect(quadras()[0].totalCasas).toBe(q.totalCasas)
    await fecharEReiniciarCartao(cartao(), quadras().flatMap((x) => casas(x.id)), quadras(), usuario)
    for (const x of quadras()) expect(x.totalCasas).toBe(casas(x.id).filter((c) => !c.naoVisitar).length)
  })

  it('recalcularContadores usa a mesma conta', async () => {
    const { cartao, quadras, casas } = cenario()
    const q = quadras()[0]
    // contadores defasados de propósito
    await criarCasasEmFaixa(cartao().id, q.id, { rua: 'Rua dos Ipês', numeros: ['92', '94'] }, casas(q.id), { quadraSemContadores: true })
    await recalcularContadores(cartao().id)
    const lista = casas(q.id)
    expect(lista.some((c) => c.naoVisitar)).toBe(true)
    expect(quadras()[0]).toMatchObject({ totalCasas: lista.filter((c) => !c.naoVisitar).length, faltam: lista.filter(faltaVisitar).length })
    const todas = quadras().flatMap((x) => casas(x.id))
    expect(cartao()).toMatchObject({ totalCasas: todas.filter((c) => !c.naoVisitar).length, resolvidas: todas.filter((c) => !c.naoVisitar && (c.status === 'falado' || c.status === 'carta')).length })
  })
})

describe('banco de demonstração: editar e excluir cartão', () => {
  beforeEach(reiniciarBanco)

  it('exclui cartão fechado e vazio', async () => {
    const id = await criarCartao({ numero: '99', titulo: 'Vazio' }, usuario)
    await excluirCartao(id)
    expect(ler<Cartao[]>(observarCartoes).some((c) => c.id === id)).toBe(false)
    expect(await cartaoTemCasas(id).catch(() => false)).toBe(false)
  })
  it('com casas rejeita com casas', async () => {
    const c = ler<Cartao[]>(observarCartoes).find((x) => x.estado === 'fechado') as Cartao
    expect(await cartaoTemCasas(c.id)).toBe(true)
    await expect(excluirCartao(c.id)).rejects.toMatchObject({ motivo: 'casas' })
    expect(ler<Cartao[]>(observarCartoes).some((x) => x.id === c.id)).toBe(true)
  })
  it('cartão aberto rejeita com aberto', async () => {
    const c = ler<Cartao[]>(observarCartoes).find((x) => x.estado === 'aberto') as Cartao
    await expect(excluirCartao(c.id)).rejects.toMatchObject({ motivo: 'aberto' })
  })
  it('mapsUrl null limpa o link', async () => {
    const id = await criarCartao({ numero: '98', titulo: 'Link', mapsUrl: 'https://x.test' }, usuario)
    await atualizarCartao(id, { mapsUrl: null })
    expect(ler<Cartao | null>((cb) => observarCartao(id, cb))?.mapsUrl).toBeUndefined()
  })
})

describe('banco de demonstração: quadras e ruas', () => {
  beforeEach(reiniciarBanco)
  const cenario = async () => {
    const cartao = await criarCartao({ numero: '97', titulo: 'Ruas' }, usuario)
    const quadra = await criarQuadra(cartao, { rotulo: 'Q', ruas: ['Rua A', 'Rua B'] })
    return { cartao, quadra }
  }
  const quadraDe = (cartao: string, id: string) => ler<Quadra[]>((cb) => observarQuadras(cartao, cb)).find((q) => q.id === id) as Quadra

  it('renomearRua muda a rua nas casas e na lista', async () => {
    const { cartao, quadra } = await cenario()
    await criarCasa(cartao, quadra, { rua: 'Rua A', numero: '1' }, [])
    await criarCasa(cartao, quadra, { rua: 'Rua B', numero: '2' }, [])
    expect(await renomearRua(cartao, quadra, 'Rua A', 'Rua C')).toEqual({ casas: 1 })
    expect(ler<Casa[]>((cb) => observarCasas(cartao, quadra, (c) => cb(c))).map((c) => c.rua).sort()).toEqual(['Rua B', 'Rua C'])
    expect(quadraDe(cartao, quadra).ruas).toEqual(['Rua C', 'Rua B'])
  })
  it('excluirQuadra vazia some; com casas rejeita com casas', async () => {
    const { cartao, quadra } = await cenario()
    await criarCasa(cartao, quadra, { rua: 'Rua A', numero: '1' }, [])
    expect(await quadraTemCasas(cartao, quadra)).toBe(true)
    await expect(excluirQuadra(cartao, quadra)).rejects.toMatchObject({ motivo: 'casas' })
    const vazia = await criarQuadra(cartao, { rotulo: 'V', ruas: [] })
    await excluirQuadra(cartao, vazia)
    expect(ler<Quadra[]>((cb) => observarQuadras(cartao, cb)).some((q) => q.id === vazia)).toBe(false)
  })
  it('trocarOrdemDeQuadras reflete em observarQuadras', async () => {
    const cartao = await criarCartao({ numero: '96', titulo: 'Ordem' }, usuario)
    const a = await criarQuadra(cartao, { rotulo: 'A', ruas: [] })
    const b = await criarQuadra(cartao, { rotulo: 'B', ruas: [] })
    await trocarOrdemDeQuadras(cartao, [{ id: a, ordem: 2 }, { id: b, ordem: 1 }])
    expect(ler<Quadra[]>((cb) => observarQuadras(cartao, cb)).map((q) => q.id)).toEqual([b, a])
  })
  it('removerRua reflete na lista; com casa rejeita com casas', async () => {
    const { cartao, quadra } = await cenario()
    await criarCasa(cartao, quadra, { rua: 'Rua A', numero: '1' }, [])
    await expect(removerRua(cartao, quadra, 'Rua A')).rejects.toMatchObject({ motivo: 'casas' })
    await removerRua(cartao, quadra, 'Rua B')
    expect(quadraDe(cartao, quadra).ruas).toEqual(['Rua A'])
  })
})

describe('banco de demonstração: remover membro', () => {
  beforeEach(reiniciarBanco)
  it('tira o membro da lista observada', async () => {
    await salvarMembro('  Zé@Gmail.com ', { nome: 'Zé', papel: 'publicador', ativo: true })
    expect(ler<{ email: string }[]>(observarMembros).some((m) => m.email === 'zé@gmail.com')).toBe(true)
    await removerMembro('ZÉ@gmail.com')
    expect(ler<{ email: string }[]>(observarMembros).some((m) => m.email === 'zé@gmail.com')).toBe(false)
  })
})

describe('relatórios na demonstração', () => {
  beforeEach(reiniciarBanco)
  const ler1 = () => ler<import('@/firebase/relatorios').Relatorio>((cb) => observarRelatorio(cb))

  it('entrega um resumo por cartão, com resultados', () => {
    const r = ler1()
    const cartoes = ler<Cartao[]>(observarCartoes)
    expect(r.resumos.map((x) => x.cartaoId).sort()).toEqual(cartoes.map((c) => c.id).sort())
    for (const resumo of r.resumos) expect(Object.values(resumo.dados.casas).some((c) => Object.keys(c.resultados).length > 0)).toBe(true)
  })

  it('atualizar só muda a hora', async () => {
    const antes = ler1()
    vi.useFakeTimers()
    vi.setSystemTime(Date.now() + 60_000)
    await atualizarRelatorio({ uid: 'demo', nome: 'Visitante' })
    vi.useRealTimers()
    const depois = ler1()
    expect(depois.atualizado?.em).toBeGreaterThan(antes.atualizado?.em as number)
    expect(depois.resumos.map((x) => x.dados)).toEqual(antes.resumos.map((x) => x.dados))
  })
})
