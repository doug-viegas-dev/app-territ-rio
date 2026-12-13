import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Cartao, Quadra, Rodada } from '@/domain/types'
import { observarQuadras } from '@/firebase/blocks'
import { corrigirTotalDeVoltas, excluirRodada, observarRodadas } from '@/firebase/rodadas'
import VoltasAdmin from './VoltasAdmin'

vi.mock('@/firebase/blocks', () => ({ observarQuadras: vi.fn() }))
vi.mock('@/firebase/rodadas', () => ({ observarRodadas: vi.fn(), corrigirTotalDeVoltas: vi.fn(), excluirRodada: vi.fn() }))
const online = vi.hoisted(() => ({ valor: true }))
vi.mock('@/app/useOnline', () => ({ useOnline: () => online.valor }))

const cartao: Cartao = { id: 'c12', numero: '12', titulo: 'Centro', estado: 'aberto', ciclo: 1, totalCasas: 0, resolvidas: 0, atualizadoEm: 0 }
const quadra: Quadra = { id: 'q3', rotulo: 'Quadra 3', ruas: [], ordem: 1, totalCasas: 0, faltam: 0, rodadasTotal: 3, rodadaAtual: { id: 'r3', numero: 3, porNome: 'Ana', em: 1 } }
const rodadas: Rodada[] = [
  { id: 'r3', numero: 3, abertaPorUid: 'u', abertaPorNome: 'Ana', abertaEm: 3000 },
  { id: 'r2', numero: 2, abertaPorUid: 'u', abertaPorNome: 'Ana', abertaEm: 2000, encerradaPorUid: 'u', encerradaPorNome: 'Ana', encerradaEm: 2500 },
]

function abrir() {
  vi.mocked(observarQuadras).mockImplementation((_c, cb) => { cb([quadra]); return () => {} })
  vi.mocked(observarRodadas).mockImplementation((_c, _q, cb) => { cb(rodadas); return () => {} })
  render(<VoltasAdmin cartao={cartao} />)
  return userEvent.setup()
}

describe('VoltasAdmin', () => {
  beforeEach(() => { vi.clearAllMocks(); online.valor = true; vi.mocked(corrigirTotalDeVoltas).mockResolvedValue(); vi.mocked(excluirRodada).mockResolvedValue() })
  afterEach(cleanup)

  it('mostra o total da quadra e só oferece Excluir nas voltas encerradas', () => {
    abrir()
    expect(screen.getByRole('heading', { name: 'Quadra 3 · 3 voltas' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Excluir volta 2 de Quadra 3' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Excluir volta 3 de Quadra 3' })).not.toBeInTheDocument()
  })

  it('corrige o total de voltas', async () => {
    const user = abrir()
    await user.click(screen.getByRole('button', { name: 'Corrigir total de voltas de Quadra 3' }))
    const folha = screen.getByRole('dialog', { name: 'Corrigir total de voltas' })
    const campo = within(folha).getByLabelText('Total de voltas')
    await user.clear(campo)
    await user.type(campo, '4')
    await user.click(within(folha).getByRole('button', { name: 'Salvar' }))
    expect(corrigirTotalDeVoltas).toHaveBeenCalledWith('c12', quadra, 4)
  })

  it('recusa total abaixo da volta aberta', async () => {
    const user = abrir()
    await user.click(screen.getByRole('button', { name: 'Corrigir total de voltas de Quadra 3' }))
    const folha = screen.getByRole('dialog', { name: 'Corrigir total de voltas' })
    const campo = within(folha).getByLabelText('Total de voltas')
    await user.clear(campo)
    await user.type(campo, '1')
    await user.click(within(folha).getByRole('button', { name: 'Salvar' }))
    expect(within(folha).getByRole('alert')).toHaveTextContent('A volta 3 está aberta')
    expect(corrigirTotalDeVoltas).not.toHaveBeenCalled()
  })

  it('só exclui a volta depois de confirmar, avisando que as visitas somem', async () => {
    const user = abrir()
    await user.click(screen.getByRole('button', { name: 'Excluir volta 2 de Quadra 3' }))
    const folha = screen.getByRole('dialog', { name: 'Confirmar exclusão da volta' })
    expect(folha).toHaveTextContent('todas as visitas registradas nela')
    expect(excluirRodada).not.toHaveBeenCalled()
    await user.click(within(folha).getByRole('button', { name: 'Excluir volta 2' }))
    expect(excluirRodada).toHaveBeenCalledWith(cartao, quadra, rodadas[1])
    expect(screen.queryByRole('dialog', { name: 'Confirmar exclusão da volta' })).not.toBeInTheDocument()
  })

  it('cancelar não exclui', async () => {
    const user = abrir()
    await user.click(screen.getByRole('button', { name: 'Excluir volta 2 de Quadra 3' }))
    await user.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(excluirRodada).not.toHaveBeenCalled()
  })

  it('falha ao excluir mostra o erro e mantém a folha aberta', async () => {
    vi.mocked(excluirRodada).mockRejectedValue(new Error('x'))
    const user = abrir()
    await user.click(screen.getByRole('button', { name: 'Excluir volta 2 de Quadra 3' }))
    await user.click(screen.getByRole('button', { name: 'Excluir volta 2' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível excluir a volta')
  })

  it('sem internet, Excluir fica indisponível', async () => {
    online.valor = false
    const user = abrir()
    await user.click(screen.getByRole('button', { name: 'Excluir volta 2 de Quadra 3' }))
    expect(screen.queryByRole('dialog', { name: 'Confirmar exclusão da volta' })).not.toBeInTheDocument()
    expect(screen.getByText('Excluir uma volta precisa de internet.')).toBeInTheDocument()
  })
})
