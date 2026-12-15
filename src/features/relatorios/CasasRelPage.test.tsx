import { cleanup, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AGORA, abrir, cartao, casaResumo, casasCom, em, preparar, resumoDe } from './apoioTeste'

vi.mock('@/firebase/cards', () => ({ observarCartoes: vi.fn() }))
vi.mock('@/firebase/relatorios', () => ({ observarRelatorio: vi.fn(), atualizarRelatorio: vi.fn() }))
vi.mock('@/app/useOnline', () => ({ useOnline: () => true }))
vi.mock('@/features/auth/AuthProvider', () => ({
  useSessao: () => ({ carregando: false, usuario: { uid: 'u1', email: 'a@x.com', nome: 'Ana' }, membro: { papel: 'admin', ativo: true, nome: 'Ana' } }),
  RequerMembro: ({ children }: { children: React.ReactNode }) => children,
}))
vi.mock('@/features/campanha/CampanhaProvider', () => ({ CampanhaProvider: ({ children }: { children: React.ReactNode }) => children, useCampanha: () => null, useCampanhaAtiva: () => null }))
vi.mock('@/features/campanha/FaixaCampanha', () => ({ default: () => null }))
vi.mock('@/app/Topo', () => ({ default: ({ titulo }: { titulo: string }) => <h1>{titulo}</h1> }))

const cartoes = [cartao('c1', '7', 'Centro'), cartao('c2', '9', 'Jardim')]
const resumos = [
  resumoDe('c1', {
    h1: casaResumo({ rua: 'Rua das Flores', numero: '10', resultados: { v1: [em(10, 1, 9), 'sem_resposta'], v2: [em(11, 1, 9), 'carta'] } }),
    h2: casaResumo({ rua: 'Rua das Flores', numero: undefined, descricao: 'casa azul', quadraId: 'q2' }),
    h3: casaResumo({ rua: 'Rua das Flores', numero: '12', resultados: { v1: [em(11, 20, 9), 'falado'] } }),
  }),
  resumoDe('c2', { h4: casaResumo({ rua: 'Rua do Sol', numero: '5', resultados: { v1: [em(3, 5, 9), 'falado'] } }) }),
]
const itens = (nome: string) => within(screen.getByRole('list', { name: nome })).getAllByRole('listitem').map((i) => i.textContent)

describe('CasasRelPage', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(AGORA); preparar(resumos, cartoes) })
  afterEach(() => { cleanup(); vi.useRealTimers() })

  it('duas seções: nunca conversadas e há mais tempo sem conversa', () => {
    abrir('/admin/relatorios/casas')
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['Nunca conversadas', 'Há mais tempo sem conversa'])
    expect(itens('Nunca conversadas')).toEqual([
      'Rua das Flores, 10Cartão 7 · Quadra ANunca · 2 tentativas',
      'Rua das Flores, casa azulCartão 7 · Quadra BNunca · Sem tentativa',
    ])
    expect(itens('Há mais tempo sem conversa')).toEqual([
      'Rua do Sol, 5Cartão 9 · Quadra AÚltima conversa em 05/03/2026 · 1 tentativa',
      'Rua das Flores, 12Cartão 7 · Quadra AÚltima conversa em 20/11/2026 · 1 tentativa',
    ])
  })

  it('cada linha abre a casa', () => {
    abrir('/admin/relatorios/casas')
    expect(screen.getByRole('link', { name: /casa azul/ })).toHaveAttribute('href', '/cartao/c1/quadra/q2/casa/h2')
  })

  it('filtra por cartão', async () => {
    abrir('/admin/relatorios/casas')
    await userEvent.setup().selectOptions(screen.getByRole('combobox', { name: 'Cartão' }), 'c2')
    expect(screen.getByText('Nenhuma casa nesta lista.')).toBeInTheDocument()
    expect(itens('Há mais tempo sem conversa')).toHaveLength(1)
    expect(screen.queryByRole('link', { name: /casa azul/ })).not.toBeInTheDocument()
  })

  it('listas vazias', () => {
    preparar([resumoDe('c1', {})], cartoes)
    abrir('/admin/relatorios/casas')
    expect(screen.getAllByText('Nenhuma casa nesta lista.')).toHaveLength(2)
  })

  it('mostra 50 linhas e "Mostrar mais"', async () => {
    preparar([resumoDe('c1', casasCom('a', 60, 0, em(12, 12, 9)))], cartoes)
    abrir('/admin/relatorios/casas')
    expect(itens('Nunca conversadas')).toHaveLength(50)
    await userEvent.setup().click(screen.getByRole('button', { name: 'Mostrar mais' }))
    expect(itens('Nunca conversadas')).toHaveLength(60)
    expect(screen.queryByRole('button', { name: 'Mostrar mais' })).not.toBeInTheDocument()
  })

  it('o detalhe do cartão traz as casas dele', () => {
    abrir('/admin/relatorios/cartoes/c2')
    expect(itens('Há mais tempo sem conversa')).toHaveLength(1)
    expect(screen.queryByRole('link', { name: /casa azul/ })).not.toBeInTheDocument()
  })
})
