/** Dados e montagem comuns aos testes das telas de relatório. Os `vi.mock` ficam em cada arquivo de teste. */
import { render } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { vi } from 'vitest'
import type { CasaResumo, ResumoCartao } from '@/domain/relatorio'
import type { Cartao, StatusVisita } from '@/domain/types'
import { observarCartoes } from '@/firebase/cards'
import { observarRelatorio } from '@/firebase/relatorios'
import AppRoutes from '@/app/routes'

export const em = (mes: number, dia: number, hora: number) => new Date(2026, mes - 1, dia, hora).getTime()
export const AGORA = em(12, 14, 12)
export const cartao = (id: string, numero: string, titulo: string): Cartao => ({ id, numero, titulo, estado: 'aberto', ciclo: 1, totalCasas: 10, resolvidas: 0, atualizadoEm: 1 })

export const casaResumo = (d: Partial<CasaResumo> = {}): CasaResumo => ({ quadraId: 'q1', rua: 'Rua A', numero: '1', resultados: {}, ...d })
export const resumoDe = (cartaoId: string, casas: Record<string, CasaResumo>, quadras: Record<string, string> = { q1: 'Quadra A', q2: 'Quadra B' }): ResumoCartao =>
  ({ cartaoId, atualizadoEm: em(12, 13, 20), cartaoAtualizadoEm: 1, dados: { quadras, casas, voltasAbertas: [] } })

/** `total` casas com um resultado cada no instante `quando`; as `atendeu` primeiras conversaram. */
export function casasCom(prefixo: string, total: number, atendeu: number, quando: number, quadraId = 'q1'): Record<string, CasaResumo> {
  return Object.fromEntries(Array.from({ length: total }, (_, i) => {
    const status: StatusVisita = i < atendeu ? 'falado' : 'sem_resposta'
    return [`${prefixo}${i}`, casaResumo({ quadraId, numero: String(i + 1), resultados: { [`${prefixo}v`]: [quando, status] } })]
  }))
}

export function preparar(resumos: ResumoCartao[], cartoes: Cartao[]) {
  vi.mocked(observarRelatorio).mockImplementation((cb) => { cb({ resumos, atualizado: { em: em(12, 13, 20), porNome: 'Ana S.' } }, false); return () => {} })
  vi.mocked(observarCartoes).mockImplementation((cb) => { cb(cartoes); return () => {} })
}

export const abrir = (caminho: string) => render(<MemoryRouter initialEntries={[caminho]}><Routes><Route path="/*" element={<AppRoutes />} /></Routes></MemoryRouter>)
