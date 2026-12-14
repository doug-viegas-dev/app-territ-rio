import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useSessao } from '@/features/auth/AuthProvider'
import { sairDaDemo, useDemo } from '@/demo/modo'
import { CampanhaProvider } from '@/features/campanha/CampanhaProvider'
import FaixaCampanha from '@/features/campanha/FaixaCampanha'
import ErroDeLeitura from './ErroDeLeitura'
import { Icone } from './icones'

export default function Layout() {
  const { membro } = useSessao()
  const demo = useDemo()
  const { pathname } = useLocation()
  const comNav = pathname === '/' || pathname === '/admin'
  // só os relatórios usam a janela inteira no computador
  const larga = pathname.startsWith('/admin/relatorios')
  return <CampanhaProvider><main className={larga ? 'app larga' : 'app'}>
    {demo && <div className="demo-faixa" role="status">
      <p>Demonstração com dados fictícios. Nada é salvo.</p>
      <button type="button" onClick={sairDaDemo}>Sair</button>
    </div>}
    <FaixaCampanha />
    <ErroDeLeitura key={pathname}><Outlet /></ErroDeLeitura>
    {comNav && <nav className="nav" aria-label="Principal">
      <NavLink to="/" end><Icone nome="cartoes" />Cartões</NavLink>
      {membro?.papel === 'admin' && <NavLink to="/admin"><Icone nome="admin" />Administração</NavLink>}
    </nav>}
  </main></CampanhaProvider>
}
