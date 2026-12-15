import { Route, Routes } from 'react-router-dom'
import { RequerMembro } from '@/features/auth/AuthProvider'
import CartaoPage from '@/features/cards/CartaoPage'
import CartoesPage from '@/features/cards/CartoesPage'
import CasaPage from '@/features/houses/CasaPage'
import AdminPage from '@/features/admin/AdminPage'
import CartaoAdminPage from '@/features/admin/CartaoAdminPage'
import HistoricoCartaoPage from '@/features/admin/HistoricoCartaoPage'
import RelatoriosLayout from '@/features/relatorios/RelatoriosLayout'
import ResumoPage from '@/features/relatorios/ResumoPage'
import HorariosPage from '@/features/relatorios/HorariosPage'
import CartoesRelPage from '@/features/relatorios/CartoesRelPage'
import CartaoRelPage from '@/features/relatorios/CartaoRelPage'
import CasasRelPage from '@/features/relatorios/CasasRelPage'
import QuadraPage from '@/features/houses/QuadraPage'
import InstalarPage from '@/pwa/InstalarPage'
import Layout from './Layout'

export default function AppRoutes() {
  return <Routes>
    <Route element={<Layout />}>
      <Route index element={<CartoesPage />} />
      <Route path="cartao/:cartaoId" element={<CartaoPage />} />
      <Route path="cartao/:cartaoId/quadra/:quadraId" element={<QuadraPage />} />
      <Route path="cartao/:cartaoId/quadra/:quadraId/casa/:casaId" element={<CasaPage />} />
      <Route path="instalar" element={<InstalarPage />} />
      <Route path="admin" element={<RequerMembro papel="admin"><AdminPage /></RequerMembro>} />
      <Route path="admin/relatorios" element={<RequerMembro papel="admin"><RelatoriosLayout /></RequerMembro>}>
        <Route index element={<ResumoPage />} />
        <Route path="horarios" element={<HorariosPage />} />
        <Route path="cartoes" element={<CartoesRelPage />} />
        <Route path="cartoes/:cartaoId" element={<CartaoRelPage />} />
        <Route path="casas" element={<CasasRelPage />} />
      </Route>
      <Route path="admin/cartao/:cartaoId" element={<RequerMembro papel="admin"><CartaoAdminPage /></RequerMembro>} />
      <Route path="admin/cartao/:cartaoId/historico" element={<RequerMembro papel="admin"><HistoricoCartaoPage /></RequerMembro>} />
    </Route>
  </Routes>
}
