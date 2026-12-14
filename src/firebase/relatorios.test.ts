import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Cartao, Quadra, Rodada } from '@/domain/types'

type Ref = { path: string; id: string }
type Consulta = { path?: string; grupo?: string; desde?: number }

/** Firestore de mentira: caminho do documento → dados. */
let banco = new Map<string, Record<string, unknown>>()
const leituras: string[] = []
const consultas: Consulta[] = []
const gravados: { path: string; dados: Record<string, unknown> }[] = []
const apagados: string[] = []
let falharAoGravar: string | null = null

const ref = (path: string): Ref => ({ path, id: path.split('/').pop() as string })
const snapshot = (paths: string[]) => ({ docs: paths.map((p) => ({ id: ref(p).id, ref: ref(p), data: () => banco.get(p) as Record<string, unknown> })) })

vi.mock('firebase/firestore', async (original) => {
  const real = await original<typeof import('firebase/firestore')>()
  const caminho = (base: unknown, partes: string[]) => [(base as Ref | undefined)?.path, ...partes].filter(Boolean).join('/')
  return {
    Timestamp: real.Timestamp,
    collection: (base: unknown, ...partes: string[]) => ref(caminho(base, partes)),
    doc: (base: unknown, ...partes: string[]) => ref(caminho(base, partes)),
    collectionGroup: (_db: unknown, grupo: string) => ({ grupo }),
    where: (campo: string, op: string, valor: { toMillis: () => number }) => ({ campo, op, valor }),
    query: (base: Consulta, w: { valor: { toMillis: () => number } }) => ({ ...base, desde: w.valor.toMillis() }),
    getDocsFromServer: async (alvo: Consulta) => {
      consultas.push(alvo)
      if (alvo.grupo) {
        const desde = alvo.desde as number
        return snapshot([...banco.keys()].filter((p) => p.split('/').at(-2) === alvo.grupo && (banco.get(p)?.em as { toMillis: () => number }).toMillis() >= desde))
      }
      const path = alvo.path as string
      leituras.push(path)
      return snapshot([...banco.keys()].filter((p) => p.startsWith(`${path}/`) && p.split('/').length === path.split('/').length + 1))
    },
    setDoc: async (r: Ref, dados: Record<string, unknown>) => {
      if (r.path === falharAoGravar) throw new Error('sem rede')
      gravados.push({ path: r.path, dados })
      banco.set(r.path, dados)
    },
    deleteDoc: async (r: Ref) => { apagados.push(r.path); banco.delete(r.path) },
    writeBatch: () => ({ set: vi.fn(), update: vi.fn(), delete: vi.fn(), commit: async () => {} }),
    deleteField: () => null,
    orderBy: vi.fn(),
    updateDoc: vi.fn(),
  }
})
vi.mock('./app', () => ({ db: {} }))
vi.mock('./cache', () => ({ ouvirComCache: vi.fn() }))
vi.mock('./houses', () => ({ recalcularContadores: vi.fn() }))

import { Timestamp } from 'firebase/firestore'
import { ouvirComCache } from './cache'
import { atualizarRelatorio, observarRelatorio, type Relatorio } from './relatorios'
import { excluirRodada } from './rodadas'

const DIA = 86_400_000
const agora = Date.now()
const ts = (ms: number) => Timestamp.fromMillis(ms)
const usuario = { uid: 'u1', nome: 'Ana Admin' }
const marca = agora - 3 * DIA

const casaSalva = (resultados: Record<string, [number, string]>) => ({ quadraId: 'q1', rua: 'Rua A', numero: '1', resultados })
const resumoSalvo = (cartaoAtualizadoEm: number, resultados: Record<string, [number, string]> = {}, voltasAbertas: string[] = []) =>
  ({ atualizadoEm: ts(marca), cartaoAtualizadoEm, dados: JSON.stringify({ quadras: { q1: 'Quadra A' }, casas: { h1: casaSalva(resultados) }, voltasAbertas }) })
const visita = (em: number, status = 'falado') => ({ em: ts(em), status, porUid: 'u9', porNome: 'Publicador P.', ciclo: 1 })

function cartaoCom(id: string, atualizadoEm: number) {
  banco.set(`cards/${id}`, { numero: id, titulo: id, estado: 'aberto', atualizadoEm: ts(atualizadoEm) })
  banco.set(`cards/${id}/blocks/q1`, { rotulo: 'Quadra A', ruas: ['Rua A'], totalCasas: 1, faltam: 1 })
  banco.set(`cards/${id}/blocks/q1/houses/h1`, { rua: 'Rua A', numero: '1', status: 'pendente' })
}
const comMeta = () => banco.set('relatorios/_meta', { marcaVisitas: ts(marca), atualizadoEm: ts(marca), porNome: 'Ana Admin' })
const resumoGravado = (id: string) => JSON.parse(gravados.find((g) => g.path === `relatorios/${id}`)?.dados.dados as string)

describe('atualizarRelatorio', () => {
  beforeEach(() => {
    banco = new Map()
    leituras.length = consultas.length = gravados.length = apagados.length = 0
    falharAoGravar = null
  })

  it('não lê nem regrava o cartão sem mudança e sem volta aberta', async () => {
    cartaoCom('c1', 1000)
    cartaoCom('c2', 2000)
    comMeta()
    banco.set('relatorios/c1', resumoSalvo(1000))
    banco.set('relatorios/c2', resumoSalvo(1999))
    await atualizarRelatorio(usuario)
    expect(leituras.filter((p) => p.startsWith('cards/c1'))).toEqual([])
    expect(gravados.map((g) => g.path)).toEqual(['relatorios/c2', 'relatorios/_meta'])
  })

  it('relê o cartão mudado, junta as visitas novas desde a marca menos 7 dias e não lê as visitas casa por casa', async () => {
    cartaoCom('c1', 2000)
    comMeta()
    banco.set('relatorios/c1', resumoSalvo(1000, { antiga: [agora - 100 * DIA, 'falado'] }))
    banco.set('cards/c1/blocks/q1/houses/h1/visits/r2', visita(agora - DIA, 'carta'))
    await atualizarRelatorio(usuario)
    expect(consultas.find((c) => c.grupo)).toMatchObject({ grupo: 'visits', desde: marca - 7 * DIA })
    expect(leituras).toContain('cards/c1/blocks/q1/houses')
    expect(leituras.filter((p) => p.endsWith('/visits'))).toEqual([])
    expect(resumoGravado('c1').casas.h1.resultados).toEqual({ antiga: [agora - 100 * DIA, 'falado'], r2: [agora - DIA, 'carta'] })
    expect(gravados.find((g) => g.path === 'relatorios/c1')?.dados.cartaoAtualizadoEm).toBe(2000)
  })

  it('não faz a consulta de grupo quando nenhum cartão precisa ser relido', async () => {
    cartaoCom('c1', 1000)
    comMeta()
    banco.set('relatorios/c1', resumoSalvo(1000))
    await atualizarRelatorio(usuario)
    expect(consultas.filter((c) => c.grupo)).toEqual([])
    expect(gravados.map((g) => g.path)).toEqual(['relatorios/_meta'])
  })

  it('relê quem tinha volta aberta mas não regrava o que não mudou', async () => {
    cartaoCom('c1', 1000)
    comMeta()
    banco.set('cards/c1/blocks/q1', { rotulo: 'Quadra A', ruas: ['Rua A'], rodadaAtual: { id: 'r1', numero: 1 } })
    banco.set('relatorios/c1', resumoSalvo(1000, {}, ['r1']))
    await atualizarRelatorio(usuario)
    expect(leituras).toContain('cards/c1/blocks')
    expect(gravados.map((g) => g.path)).toEqual(['relatorios/_meta'])
  })

  it('na primeira vez lê as visitas de cada casa, sem consulta de grupo', async () => {
    cartaoCom('c1', 1000)
    banco.set('cards/c1/blocks/q1/houses/h1/visits/r1', visita(agora - 400 * DIA))
    await atualizarRelatorio(usuario)
    expect(consultas.filter((c) => c.grupo)).toEqual([])
    expect(leituras).toContain('cards/c1/blocks/q1/houses/h1/visits')
    expect(resumoGravado('c1').casas.h1.resultados).toEqual({ r1: [agora - 400 * DIA, 'falado'] })
    expect(gravados.at(-1)?.path).toBe('relatorios/_meta')
    expect(gravados.at(-1)?.dados.porNome).toBe('Ana Admin')
  })

  it('"tudo" remonta todos, sem consulta de grupo, e não mantém resultado que já não existe', async () => {
    cartaoCom('c1', 1000)
    comMeta()
    banco.set('relatorios/c1', resumoSalvo(1000, { sumiu: [agora - DIA, 'falado'] }))
    await atualizarRelatorio(usuario, { tudo: true })
    expect(consultas.filter((c) => c.grupo)).toEqual([])
    expect(leituras).toContain('cards/c1/blocks/q1/houses/h1/visits')
    expect(resumoGravado('c1').casas.h1.resultados).toEqual({})
  })

  it('remonta por completo o cartão com "dados" ilegível', async () => {
    cartaoCom('c1', 1000)
    comMeta()
    banco.set('relatorios/c1', { atualizadoEm: ts(marca), cartaoAtualizadoEm: 1000, dados: '{quebrado' })
    await atualizarRelatorio(usuario)
    expect(leituras).toContain('cards/c1/blocks/q1/houses/h1/visits')
    expect(resumoGravado('c1').casas.h1).toBeDefined()
  })

  it('apaga o resumo de cartão que não existe mais', async () => {
    cartaoCom('c1', 1000)
    comMeta()
    banco.set('relatorios/c1', resumoSalvo(1000))
    banco.set('relatorios/velho', resumoSalvo(1))
    await atualizarRelatorio(usuario)
    expect(apagados).toEqual(['relatorios/velho'])
  })

  it('se um resumo não grava, rejeita e não avança a marca', async () => {
    cartaoCom('c1', 2000)
    comMeta()
    banco.set('relatorios/c1', resumoSalvo(1000))
    falharAoGravar = 'relatorios/c1'
    await expect(atualizarRelatorio(usuario)).rejects.toThrow('sem rede')
    expect(gravados.map((g) => g.path)).not.toContain('relatorios/_meta')
    expect(banco.get('relatorios/_meta')?.marcaVisitas).toEqual(ts(marca))
  })

  it('ignora visita fora de cards/*/blocks/*/houses/*/visits/*', async () => {
    cartaoCom('c1', 2000)
    comMeta()
    banco.set('relatorios/c1', resumoSalvo(1000))
    banco.set('outros/c1/blocks/q1/houses/h1/visits/x', visita(agora))
    banco.set('cards/c1/houses/h1/visits/y', visita(agora))
    await atualizarRelatorio(usuario)
    expect(resumoGravado('c1').casas.h1.resultados).toEqual({})
  })
})

describe('observarRelatorio', () => {
  it('separa o _meta, ignora resumo ilegível e avisa quando veio vazio só do cache', () => {
    let emitir: (s: unknown) => void = () => {}
    vi.mocked(ouvirComCache).mockImplementation((_chave, _alvo, cb) => { emitir = cb as (s: unknown) => void; return () => {} })
    const cb = vi.fn<(r: Relatorio, semDados?: boolean) => void>()
    observarRelatorio(cb)
    const d = (id: string, dados: Record<string, unknown>) => ({ id, data: () => dados })
    emitir({ empty: false, metadata: { fromCache: false }, docs: [d('_meta', { atualizadoEm: ts(marca), porNome: 'Ana' }), d('c1', resumoSalvo(5)), d('c2', { dados: 'x' })] })
    expect(cb.mock.calls[0][0].resumos.map((r) => [r.cartaoId, r.cartaoAtualizadoEm, r.atualizadoEm])).toEqual([['c1', 5, marca]])
    expect(cb.mock.calls[0][0].atualizado).toEqual({ em: marca, porNome: 'Ana' })
    expect(cb.mock.calls[0][1]).toBe(false)
    emitir({ empty: true, metadata: { fromCache: true }, docs: [] })
    expect(cb.mock.calls[1]).toEqual([{ resumos: [] }, true])
  })
})

describe('excluirRodada', () => {
  it('apaga o resumo do cartão, para ser remontado', async () => {
    apagados.length = 0
    const cartao = { id: 'c1', ciclo: 1 } as Cartao
    const quadra = { id: 'q1' } as Quadra
    const volta = { id: 'r1', encerradaEm: agora } as Rodada
    await excluirRodada(cartao, quadra, volta)
    expect(apagados).toEqual(['relatorios/c1'])
  })
})
