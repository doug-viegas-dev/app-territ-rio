import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Cartao, EventoCartao } from '@/domain/types'
import { AuthProvider, RequerMembro } from '@/features/auth/AuthProvider'
import { observarUsuario } from '@/firebase/auth'
import { editarEvento, excluirEvento, observarCartoes, observarEventos } from '@/firebase/cards'
import { observarMembro } from '@/firebase/members'
import HistoricoCartaoPage from './HistoricoCartaoPage'

vi.mock('@/firebase/auth', () => ({ entrarComGoogle: vi.fn(), sair: vi.fn(), observarUsuario: vi.fn() }))
vi.mock('@/firebase/members', () => ({ observarMembro: vi.fn() }))
// sem quadras: o bloco "Corrigir voltas" não aparece e tem teste próprio (VoltasAdmin.test.tsx)
vi.mock('@/firebase/blocks', () => ({ observarQuadras: (_id: string, cb: (q: never[]) => void) => { cb([]); return () => {} } }))
vi.mock('@/firebase/rodadas', () => ({ observarRodadas: vi.fn(), corrigirTotalDeVoltas: vi.fn(), excluirRodada: vi.fn() }))
vi.mock('@/firebase/cards', () => ({ observarCartoes: vi.fn(), observarEventos: vi.fn(), editarEvento: vi.fn(), excluirEvento: vi.fn() }))

const cartao = (id: string, numero: string, titulo: string): Cartao => ({ id, numero, titulo, estado: 'aberto', ciclo: 1, totalCasas: 0, resolvidas: 0, atualizadoEm: 0 })
const cartoes = [cartao('c12', '12', 'Jardim das Acácias'), cartao('c5', '5', 'Parque Ipê')]

const em = (dia: number, h: number, m: number) => new Date(2026, 9, dia, h, m).getTime()
const dezEventos: EventoCartao[] = Array.from({ length: 10 }, (_, i) => ({
  id: `e${i}`,
  tipo: i % 2 === 0 ? 'aberto' : 'fechado',
  motivo: i % 2 === 0 ? 'abertura' : 'fechamento_manual',
  em: em(30 - i, 9, 14),
  porUid: 'u1',
  porNome: 'Maria S.',
}))

function renderPagina(papel: 'admin' | 'publicador' = 'admin', protegido = true) {
  vi.mocked(observarMembro).mockImplementation((_email, cb) => { cb({ papel, ativo: true, nome: 'Maria S.' }); return () => {} })
  const pagina = <HistoricoCartaoPage />
  return render(
    <MemoryRouter initialEntries={['/admin/cartao/c12/historico']}>
      <AuthProvider>
        <Routes>
          <Route path="/admin/cartao/:cartaoId/historico" element={protegido ? <RequerMembro papel="admin">{pagina}</RequerMembro> : pagina} />
          <Route path="/admin/cartao/:cartaoId" element={<p>Tela do cartão</p>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  )
}

describe('HistoricoCartaoPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(observarUsuario).mockImplementation((cb) => { cb({ uid: 'u1', email: 'maria@example.com', nome: 'Maria Souza' }); return () => {} })
    vi.mocked(observarCartoes).mockImplementation((cb) => { cb(cartoes); return () => {} })
    vi.mocked(observarEventos).mockImplementation((_id, cb) => { cb(dezEventos); return () => {} })
  })
  afterEach(cleanup)

  const lista = () => screen.getByRole('list', { name: 'Aberturas e fechamentos do cartão' })

  it('mostra o título, o aviso e cada abertura emparelhada com o fechamento', () => {
    renderPagina()
    expect(screen.getByRole('heading', { name: 'Histórico', level: 1 })).toBeInTheDocument()
    expect(screen.getByText(/Mostra quem abriu ou fechou o cartão e quando\./)).toBeInTheDocument()
    const periodos = within(lista()).getAllByRole('listitem')
    expect(periodos).toHaveLength(6)
    // mais recente primeiro: o cartão aberto agora
    expect(within(periodos[0]).getByText('Aberto agora')).toBeInTheDocument()
    expect(within(periodos[0]).getByText('30/10/2026 · 09:14')).toBeInTheDocument()
    // abriu dia 28, fechou dia 29
    expect(within(periodos[1]).getByText('Fechado')).toBeInTheDocument()
    expect(within(periodos[1]).getByText('Ficou aberto 1 dia')).toBeInTheDocument()
    expect(within(periodos[1]).getByText('28/10/2026 · 09:14')).toBeInTheDocument()
    expect(within(periodos[1]).getByText('29/10/2026 · 09:14')).toBeInTheDocument()
    expect(within(periodos[1]).getByText(/fechado manualmente/)).toBeInTheDocument()
  })

  it('não mostra mais chips de cartão', () => {
    renderPagina()
    expect(observarEventos).toHaveBeenLastCalledWith('c12', expect.any(Function))
    expect(screen.getByRole('heading', { name: 'Cartão 12 · Jardim das Acácias' })).toBeInTheDocument()
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()
  })

  it('eventos de volta não aparecem no histórico', () => {
    vi.mocked(observarEventos).mockImplementation((_id, cb) => {
      cb([
        { id: 'r2', tipo: 'rodada', motivo: 'rodada_encerrada', quadraId: 'qa', quadraRotulo: 'Quadra A', rodada: 2, em: em(25, 18, 30), porUid: 'u2', porNome: 'João P.' },
        { id: 'r1', tipo: 'rodada', motivo: 'rodada_aberta', quadraId: 'qa', quadraRotulo: 'Quadra A', rodada: 2, em: em(24, 9, 5), porUid: 'u1', porNome: 'Maria S.' },
        { id: 'a', tipo: 'aberto', motivo: 'abertura', em: em(20, 9, 0), porUid: 'u1', porNome: 'Maria S.' },
      ])
      return () => {}
    })
    renderPagina()
    expect(within(lista()).getAllByRole('listitem')).toHaveLength(1)
    expect(screen.queryByText(/Volta/)).not.toBeInTheDocument()
    expect(screen.queryByText(/Quadra A/)).not.toBeInTheDocument()
  })

  it('fechamento do mesmo dia diz "no mesmo dia" e cada ciclo vira um período', () => {
    vi.mocked(observarEventos).mockImplementation((_id, cb) => {
      cb([
        { id: 'f2', tipo: 'fechado', motivo: 'fechamento_automatico', em: em(27, 18, 0), porUid: 'u2', porNome: 'Bia' },
        { id: 'a2', tipo: 'aberto', motivo: 'abertura', em: em(27, 9, 0), porUid: 'u1', porNome: 'Ana' },
        { id: 'f1', tipo: 'fechado', motivo: 'fechamento_manual', em: em(10, 18, 0), porUid: 'u2', porNome: 'Caio' },
        { id: 'a1', tipo: 'aberto', motivo: 'abertura', em: em(1, 9, 0), porUid: 'u1', porNome: 'Dani' },
        { id: 'c', tipo: 'fechado', motivo: 'criacao', em: em(1, 8, 0), porUid: 'u1', porNome: 'Dani' },
      ])
      return () => {}
    })
    renderPagina()
    const periodos = within(lista()).getAllByRole('listitem')
    expect(periodos).toHaveLength(3)
    expect(within(periodos[0]).getByText('Ficou aberto no mesmo dia')).toBeInTheDocument()
    expect(within(periodos[0]).getByText(/fechou ao registrar a última casa/)).toBeInTheDocument()
    expect(within(periodos[1]).getByText('Ficou aberto 9 dias')).toBeInTheDocument()
    expect(within(periodos[2]).getByText('Cartão criado')).toBeInTheDocument()
  })

  it('fechou e reiniciou o território aparece como motivo do fechamento', () => {
    vi.mocked(observarEventos).mockImplementation((_id, cb) => {
      cb([{ id: 'f', tipo: 'fechado', motivo: 'fechamento_reinicio', em: em(26, 10, 0), porUid: 'u1', porNome: 'Maria S.' }])
      return () => {}
    })
    renderPagina()
    const item = within(lista()).getByRole('listitem')
    expect(within(item).getByText('Fechado')).toBeInTheDocument()
    expect(within(item).getByText(/fechou ao reiniciar o território/)).toBeInTheDocument()
  })

  it('voltar leva à tela do cartão', async () => {
    renderPagina()
    await userEvent.setup().click(screen.getByRole('link', { name: 'Voltar para o cartão' }))
    expect(screen.getByText('Tela do cartão')).toBeInTheDocument()
  })

  it('lista vazia mostra o texto de vazio', () => {
    vi.mocked(observarEventos).mockImplementation((_id, cb) => { cb([]); return () => {} })
    renderPagina()
    expect(screen.getByText('Nenhum registro ainda')).toBeInTheDocument()
    expect(screen.getByText('Este cartão ainda não foi aberto nem fechado.')).toBeInTheDocument()
  })

  it('edita a data e o nome de um registro', async () => {
    const user = userEvent.setup()
    vi.mocked(editarEvento).mockResolvedValue()
    renderPagina()
    await user.click(screen.getAllByRole('button', { name: /^Editar registro/ })[0])
    const quem = screen.getByLabelText('Quem fez')
    await user.clear(quem)
    await user.type(quem, 'Ana Souza')
    fireEvent.change(screen.getByLabelText('Data e hora'), { target: { value: '2026-10-20T08:30' } })
    await user.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(editarEvento).toHaveBeenCalledWith('c12', 'e0', { em: new Date(2026, 9, 20, 8, 30).getTime(), porNome: 'Ana Souza' })
    expect(screen.queryByRole('dialog', { name: 'Editar registro' })).not.toBeInTheDocument()
  })

  it('não salva a edição sem nome', async () => {
    const user = userEvent.setup()
    renderPagina()
    await user.click(screen.getAllByRole('button', { name: /^Editar registro/ })[0])
    await user.clear(screen.getByLabelText('Quem fez'))
    await user.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Informe o nome de quem fez.')
    expect(editarEvento).not.toHaveBeenCalled()
  })

  it('exclui um registro só depois de confirmar', async () => {
    const user = userEvent.setup()
    vi.mocked(excluirEvento).mockResolvedValue()
    renderPagina()
    await user.click(screen.getAllByRole('button', { name: /^Excluir registro/ })[2])
    expect(excluirEvento).not.toHaveBeenCalled()
    expect(screen.getByRole('heading', { name: 'Excluir este registro?' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Excluir registro' }))
    expect(excluirEvento).toHaveBeenCalledWith('c12', 'e1')
  })

  it('cancelar a exclusão não apaga nada', async () => {
    const user = userEvent.setup()
    renderPagina()
    await user.click(screen.getAllByRole('button', { name: /^Excluir registro/ })[0])
    await user.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(excluirEvento).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('carregando mostra o esqueleto', () => {
    vi.mocked(observarEventos).mockImplementation(() => () => {})
    renderPagina()
    expect(screen.getByRole('status', { name: 'Carregando' })).toBeInTheDocument()
    expect(screen.queryByText('Nenhum registro ainda')).not.toBeInTheDocument()
  })

  it('publicador fora de RequerMembro não vê a página', () => {
    renderPagina('publicador', false)
    expect(screen.getByText('Só para administradores')).toBeInTheDocument()
    expect(observarEventos).not.toHaveBeenCalled()
  })
})
