import { cleanup, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AGORA, abrir, cartao, casasCom, em, preparar, resumoDe } from './apoioTeste'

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
/** Sábado de manhã: 31 de 50 (cartão 7). Terça à tarde: 1 de 3 (cartão 9). Quarta à noite: 2 de 10 (cartão 9). */
const resumos = [
  resumoDe('c1', casasCom('a', 50, 31, em(12, 12, 9))),
  resumoDe('c2', { ...casasCom('b', 3, 1, em(12, 8, 15)), ...casasCom('c', 10, 2, em(12, 9, 20)) }),
]

const linha = (nome: string) => within(screen.getByRole('table')).getByRole('row', { name: new RegExp(`^${nome}`) })
const lista = () => within(screen.getByRole('list', { name: 'Horários do melhor ao pior' })).getAllByRole('listitem').map((i) => i.textContent)

describe('HorariosPage', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(AGORA); preparar(resumos, cartoes) })
  afterEach(() => { cleanup(); vi.useRealTimers() })

  it('tabela de segunda a domingo por manhã, tarde e noite', () => {
    abrir('/admin/relatorios/horarios')
    const tabela = screen.getByRole('table')
    expect(within(tabela).getAllByRole('columnheader').map((c) => c.textContent)).toEqual(['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'])
    expect(within(tabela).getAllByRole('rowheader').map((c) => c.textContent)).toEqual(['Manhã', 'Tarde', 'Noitinha', 'Noite'])
    const sabado = within(linha('Manhã')).getAllByRole('cell')[5]
    expect(sabado).toHaveTextContent('62%')
    expect(sabado).toHaveTextContent('31 de 50')
    expect(within(linha('Manhã')).getAllByRole('cell')[0]).toHaveTextContent('–')
    const terca = within(linha('Tarde')).getAllByRole('cell')[1]
    expect(terca).toHaveTextContent('Poucos dados')
    expect(terca).toHaveTextContent('1 de 3')
    expect(terca).not.toHaveTextContent('%')
  })

  it('uma frase diz quando rende mais e quando rende menos, sem eleger quem tem poucos dados', () => {
    abrir('/admin/relatorios/horarios')
    expect(screen.getByText('Rendem mais: Sábado de manhã. Rendem menos: Quarta à noite.')).toBeInTheDocument()
  })

  it('o mapa tem legenda e a lista mostra uma barra por horário com dados suficientes', () => {
    abrir('/admin/relatorios/horarios')
    expect(screen.getByText('menos')).toBeInTheDocument()
    expect(screen.getByText('mais')).toBeInTheDocument()
    const larguras = within(screen.getByRole('list', { name: 'Horários do melhor ao pior' })).getAllByRole('listitem').map((i) => (i.querySelector('.rel-barra > i') as HTMLElement | null)?.style.width)
    expect(larguras).toEqual(['62%', '20%', undefined])
  })

  it('a lista vai do melhor ao pior, com poucos dados no fim', () => {
    abrir('/admin/relatorios/horarios')
    expect(lista()).toEqual([
      'Sábado de manhã62% · 31 de 50 atenderam',
      'Quarta à noite20% · 2 de 10 atenderam',
      'Terça à tardePoucos dados · 1 de 3 atenderam',
    ])
  })

  it('o filtro de cartão restringe os registros', async () => {
    abrir('/admin/relatorios/horarios')
    const filtro = screen.getByRole('combobox', { name: 'Cartão' })
    expect(filtro).toHaveDisplayValue('Todos os cartões')
    await userEvent.setup().selectOptions(filtro, 'c1')
    expect(lista()).toEqual(['Sábado de manhã62% · 31 de 50 atenderam'])
  })

  it('abre já filtrado por ?cartao=', () => {
    abrir('/admin/relatorios/horarios?cartao=c2')
    expect(screen.getByRole('combobox', { name: 'Cartão' })).toHaveDisplayValue('Cartão 9 · Jardim')
    expect(lista()).toHaveLength(2)
  })

  it('sem registros no período, avisa sem tabela', () => {
    preparar([resumoDe('c1', {})], cartoes)
    abrir('/admin/relatorios/horarios')
    expect(screen.getByText('Nenhum registro neste período.')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })
})
