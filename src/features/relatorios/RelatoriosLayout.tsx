import { useMemo, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import Carregando from '@/app/Carregando'
import { Icone } from '@/app/icones'
import Topo from '@/app/Topo'
import { useOnline } from '@/app/useOnline'
import type { Periodo } from '@/domain/relatorio'
import { useCartoes } from '@/features/cards/useCartoes'
import { useAtualizacao, useRelatorio, type ContextoRelatorio } from './useRelatorio'

const BASE = '/admin/relatorios'
const MENU = [
  { para: BASE, rotulo: 'Resumo' },
  { para: `${BASE}/horarios`, rotulo: 'Horários' },
  { para: `${BASE}/cartoes`, rotulo: 'Cartões' },
  { para: `${BASE}/casas`, rotulo: 'Casas' },
]

export default function RelatoriosLayout() {
  const relatorio = useRelatorio()
  const cartoes = useCartoes()
  const online = useOnline()
  const { pathname } = useLocation()
  const [periodo, setPeriodo] = useState<Periodo>('12m')
  const [agora] = useState(() => Date.now())
  const { atualizando, falhou, atualizar } = useAtualizacao()
  // resumo de cartão excluído fica salvo até a próxima atualização: já não aparece
  const resumos = useMemo(() => (relatorio?.resumos ?? []).filter((r) => cartoes?.some((c) => c.id === r.cartaoId)), [relatorio, cartoes])

  const noResumo = pathname === BASE
  // sem nada guardado e sem resposta ainda: com internet é só demora
  const carregando = relatorio === null || cartoes === null || (relatorio.semDados && online)
  const contexto: ContextoRelatorio | null = carregando ? null : { resumos, cartoes, periodo, setPeriodo, agora, atualizado: relatorio.atualizado, atualizando, falhou, atualizar }

  return <>
    <Topo titulo="Relatórios" voltarPara={noResumo ? '/admin' : BASE} voltarRotulo={noResumo ? 'Voltar para a Administração' : 'Voltar para o resumo'} faixaOffline={false} />
    <div className="rel">
      <nav className="segmento rel-menu" aria-label="Relatórios">
        {MENU.map((m) => <NavLink key={m.para} to={m.para} end={m.para === BASE} className={({ isActive }) => (isActive ? 'ativo' : '')}>{m.rotulo}</NavLink>)}
      </nav>
      <div className="rolagem">
        {!contexto || !relatorio ? <Carregando />
          : relatorio.semDados ? <div className="aviso" role="status"><Icone nome="offline" /><p>Sem internet. Conecte-se para ver os relatórios.</p></div>
          : <Outlet context={contexto} />}
      </div>
    </div>
  </>
}
