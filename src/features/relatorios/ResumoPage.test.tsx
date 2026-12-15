import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useOnline } from '@/app/useOnline'
import type { CasaResumo, ResumoCartao } from '@/domain/relatorio'
import type { Cartao, StatusVisita } from '@/domain/types'
import { observarCartoes } from '@/firebase/cards'
import { atualizarRelatorio, observarRelatorio, type Relatorio } from '@/firebase/relatorios'
import RelatoriosLayout from './RelatoriosLayout'
import ResumoPage from './ResumoPage'

vi.mock('@/firebase/cards', () => ({ observarCartoes: vi.fn() }))
vi.mock('@/firebase/relatorios', () => ({ observarRelatorio: vi.fn(), atualizarRelatorio: vi.fn() }))
vi.mock('@/app/useOnline', () => ({ useOnline: vi.fn() }))
vi.mock('@/features/auth/AuthProvider', () => ({ useSessao: () => ({ carregando: false, usuario: { uid: 'u1', email: 'a@x.com', nome: 'Ana Souza' }, membro: { papel: 'admin', ativo: true, nome: 'Ana S.' } }) }))
vi.mock('@/app/Topo', () => ({ default: ({ titulo }: { titulo: string }) => <h1>{titulo}</h1> }))

const em = (mes: number, dia: number, hora: number) => new Date(2026, mes - 1, dia, hora).getTime()
const cartao = (id: string, numero: string, titulo: string): Cartao => ({ id, numero, titulo, estado: 'aberto', ciclo: 1, totalCasas: 10, resolvidas: 0, atualizadoEm: 1 })
const cartoes = [cartao('c1', '7', 'Centro'), cartao('c2', '9', 'Jardim')]

function resumo(cartaoId: string, resultados: (i: number) => CasaResumo['resultados']): ResumoCartao {
  const casas = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`${cartaoId}h${i}`, { quadraId: 'q1', rua: 'Rua A', numero: String(i), resultados: resultados(i) }]))
  return { cartaoId, atualizadoEm: em(12, 13, 20), cartaoAtualizadoEm: 1, dados: { quadras: { q1: 'Quadra A' }, casas, voltasAbertas: [] } }
}
const r = (quando: number, status: StatusVisita): [number, StatusVisita] => [quando, status]
/** Cartão 7: sábado de manhã, 8 de 10 agora e 0 de 10 em julho. Cartão 9: terça à tarde, 2 de 10. */
const resumos = [
  resumo('c1', (i) => ({ v1: r(em(7, 4, 9), 'sem_resposta'), v2: r(em(12, 12, 9), i < 8 ? 'falado' : 'sem_resposta') })),
  resumo('c2', (i) => ({ v1: r(em(12, 8, 15), i < 2 ? 'falado' : 'sem_resposta') })),
]
const atualizado = { em: em(12, 13, 20), porNome: 'Ana S.' }

function preparar(relatorio: Relatorio = { resumos, atualizado }, semDados = false) {
  vi.mocked(observarRelatorio).mockImplementation((cb) => { cb(relatorio, semDados); return () => {} })
  vi.mocked(observarCartoes).mockImplementation((cb) => { cb(cartoes); return () => {} })
}
const renderPagina = () => render(
  <MemoryRouter initialEntries={['/admin/relatorios']}>
    <Routes><Route path="/admin/relatorios" element={<RelatoriosLayout />}><Route index element={<ResumoPage />} /></Route></Routes>
  </MemoryRouter>,
)
const bloco = (nome: string) => screen.getByRole('link', { name: new RegExp(`^${nome}`) })

describe('ResumoPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(em(12, 14, 12))
    vi.mocked(useOnline).mockReturnValue(true)
    vi.mocked(atualizarRelatorio).mockResolvedValue()
    preparar()
  })
  afterEach(() => { cleanup(); vi.useRealTimers() })

  it('mostra os cinco blocos, cada um abrindo o detalhe', () => {
    renderPagina()
    expect(bloco('Melhor horário')).toHaveTextContent('Sábado de manhã')
    expect(bloco('Melhor horário')).toHaveTextContent('8 de 20 atenderam')
    expect(bloco('Melhor horário')).toHaveAttribute('href', '/admin/relatorios/horarios')
    expect(bloco('Horário mais fraco')).toHaveTextContent('Terça à tarde')
    expect(bloco('Horário mais fraco')).toHaveTextContent('2 de 10 atenderam')
    expect(bloco('Cartão que mais atende')).toHaveTextContent('Cartão 7 · Centro')
    expect(bloco('Cartão que mais atende')).toHaveAttribute('href', '/admin/relatorios/cartoes/c1')
    expect(bloco('Cartão mais difícil')).toHaveTextContent('Cartão 9 · Jardim')
    expect(bloco('Cartão mais difícil')).toHaveAttribute('href', '/admin/relatorios/cartoes/c2')
    expect(bloco('Casas sem nenhuma conversa')).toHaveTextContent('10 casas')
    expect(bloco('Casas sem nenhuma conversa')).toHaveAttribute('href', '/admin/relatorios/casas')
    expect(screen.getByText('Atualizado em 13/12 às 20:00')).toBeInTheDocument()
  })

  it('o melhor horário vem em destaque e os outros em blocos menores', () => {
    renderPagina()
    expect(bloco('Melhor horário')).toHaveClass('destaque')
    expect(bloco('Horário mais fraco')).not.toHaveClass('destaque')
  })

  it('o período de 3 meses muda o total dos registros', async () => {
    renderPagina()
    expect(screen.getByRole('button', { name: '12 meses' })).toHaveAttribute('aria-pressed', 'true')
    await userEvent.setup().click(screen.getByRole('button', { name: '3 meses' }))
    expect(bloco('Melhor horário')).toHaveTextContent('8 de 10 atenderam')
  })

  it('sem resumo nenhum, convida a atualizar', () => {
    preparar({ resumos: [] })
    renderPagina()
    expect(screen.getByText('Ainda não há relatório. Atualize para montar o primeiro. Na primeira vez demora um pouco mais.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Atualizar' })).toBeEnabled()
    expect(screen.queryByText('Melhor horário')).not.toBeInTheDocument()
  })

  it('sem registros no período, avisa sem mostrar contas quebradas', () => {
    preparar({ resumos: [resumo('c1', () => ({}))], atualizado })
    renderPagina()
    expect(screen.getByText('Nenhum registro neste período.')).toBeInTheDocument()
    expect(document.body.textContent).not.toContain('NaN')
    expect(screen.queryByText('Melhor horário')).not.toBeInTheDocument()
    expect(bloco('Casas sem nenhuma conversa')).toHaveTextContent('10 casas')
  })

  it('com menos de 10 resultados não elege melhor nem pior', () => {
    preparar({ resumos: [resumo('c1', (i): CasaResumo['resultados'] => (i < 3 ? { v1: r(em(12, 12, 9), 'falado') } : {}))], atualizado })
    renderPagina()
    expect(bloco('Melhor horário')).toHaveTextContent('Poucos dados')
    expect(bloco('Cartão mais difícil')).toHaveTextContent('Poucos dados')
  })

  it('não conta o resumo de um cartão que já foi excluído', () => {
    preparar({ resumos: [...resumos, resumo('sumiu', () => ({}))], atualizado })
    renderPagina()
    expect(bloco('Casas sem nenhuma conversa')).toHaveTextContent('10 casas')
  })

  it('dois toques em Atualizar fazem uma atualização só, com o botão desativado enquanto roda', async () => {
    let terminar: () => void = () => {}
    vi.mocked(atualizarRelatorio).mockReturnValue(new Promise<void>((ok) => { terminar = ok }))
    renderPagina()
    const user = userEvent.setup()
    const botao = screen.getByRole('button', { name: 'Atualizar' })
    await user.dblClick(botao)
    expect(atualizarRelatorio).toHaveBeenCalledTimes(1)
    expect(atualizarRelatorio).toHaveBeenCalledWith({ uid: 'u1', nome: 'Ana S.' }, { tudo: false })
    expect(botao).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Recalcular tudo' })).toBeDisabled()
    await act(async () => terminar())
    expect(screen.getByRole('button', { name: 'Atualizar' })).toBeEnabled()
  })

  it('"Recalcular tudo" remonta todos os resumos', async () => {
    renderPagina()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Recalcular tudo' }))
    expect(atualizarRelatorio).toHaveBeenCalledWith({ uid: 'u1', nome: 'Ana S.' }, { tudo: true })
  })

  it('sem internet desativa o botão e avisa que mostra o último resumo', () => {
    vi.mocked(useOnline).mockReturnValue(false)
    renderPagina()
    expect(screen.getByRole('button', { name: 'Atualizar' })).toBeDisabled()
    expect(screen.getByText('Sem internet. Mostrando o último resumo.')).toBeInTheDocument()
    expect(bloco('Melhor horário')).toBeInTheDocument()
  })

  it('sem internet e sem nada guardado, pede conexão em vez de convidar a atualizar', () => {
    vi.mocked(useOnline).mockReturnValue(false)
    preparar({ resumos: [] }, true)
    renderPagina()
    expect(screen.getByText('Sem internet. Conecte-se para ver os relatórios.')).toBeInTheDocument()
    expect(screen.queryByText(/Ainda não há relatório/)).not.toBeInTheDocument()
  })

  it('falha ao atualizar mostra o aviso e mantém os blocos', async () => {
    vi.mocked(atualizarRelatorio).mockRejectedValueOnce(new Error('sem rede'))
    renderPagina()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Atualizar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível atualizar. Confira a conexão e tente de novo.')
    expect(bloco('Melhor horário')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Atualizar' })).toBeEnabled()
  })
})
