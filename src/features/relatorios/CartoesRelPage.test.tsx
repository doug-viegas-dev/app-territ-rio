import { cleanup, screen, within } from '@testing-library/react'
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

const cartoes = [cartao('c1', '7', 'Centro'), cartao('c2', '9', 'Jardim'), cartao('c3', '11', 'Vila'), cartao('c4', '15', 'Alto')]
const sabado = em(12, 12, 9)
const terca = em(12, 8, 15)
const resumos = [
  resumoDe('c1', { ...casasCom('a', 10, 8, sabado), ...casasCom('b', 10, 2, terca, 'q2') }),
  resumoDe('c2', casasCom('c', 10, 2, terca)),
  resumoDe('c3', casasCom('d', 3, 0, sabado)),
]
const itens = (nome: string) => within(screen.getByRole('list', { name: nome })).getAllByRole('listitem').map((i) => i.textContent)

describe('relatório por cartão', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(AGORA); preparar(resumos, cartoes) })
  afterEach(() => { cleanup(); vi.useRealTimers() })

  it('lista do que menos atende ao que mais atende, com poucos dados e sem registros no fim', () => {
    abrir('/admin/relatorios/cartoes')
    expect(itens('Cartões do que menos atende ao que mais atende')).toEqual([
      '20%Cartão 9 · Jardim2 de 10 atenderamPrecisa de atenção',
      '50%Cartão 7 · Centro10 de 20 atenderamMelhor: Sábado de manhã',
      '–Cartão 11 · VilaPoucos dados · 0 de 3 atenderam',
      '–Cartão 15 · AltoSem registros',
    ])
    expect(screen.getByRole('link', { name: /^Cartão 9/ })).toHaveAttribute('href', '/admin/relatorios/cartoes/c2')
  })

  it('cada cartão tem um anel com a porcentagem proporcional', () => {
    abrir('/admin/relatorios/cartoes')
    const anel = screen.getByRole('link', { name: /^Cartão 9/ }).querySelector('.rel-anel-valor')
    expect(anel?.getAttribute('stroke-dasharray')?.split(' ').map(Number).map((n) => Math.round(n))).toEqual([23, 113])
  })

  it('o detalhe mostra cada quadra pelo rótulo e os horários só daquele cartão', () => {
    abrir('/admin/relatorios/cartoes/c1')
    expect(screen.getByRole('heading', { name: 'Cartão 7 · Centro' })).toBeInTheDocument()
    expect(itens('Quadras')).toEqual(['Quadra B20% · 2 de 10 atenderam', 'Quadra A80% · 8 de 10 atenderam'])
    const barras = within(screen.getByRole('list', { name: 'Quadras' })).getAllByRole('listitem').map((i) => (i.querySelector('.rel-barra > i') as HTMLElement | null)?.style.width)
    expect(barras).toEqual(['20%', '80%'])
    expect(screen.getByRole('link', { name: /^Melhor horário/ })).toHaveTextContent('Sábado de manhã')
    expect(screen.getByRole('link', { name: /^Melhor horário/ })).toHaveAttribute('href', '/admin/relatorios/horarios?cartao=c1')
    expect(screen.getByRole('link', { name: /^Horário mais fraco/ })).toHaveTextContent('Terça à tarde')
  })

  it('cartão que não existe', () => {
    abrir('/admin/relatorios/cartoes/nao-existe')
    expect(screen.getByRole('heading', { name: 'Cartão não encontrado' })).toBeInTheDocument()
  })

  it('cartão sem registros no período não mostra contas quebradas', () => {
    abrir('/admin/relatorios/cartoes/c4')
    expect(screen.getByText('Nenhum registro neste período.')).toBeInTheDocument()
    expect(document.body.textContent).not.toContain('NaN')
  })
})
