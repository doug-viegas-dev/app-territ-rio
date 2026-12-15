import FiltroCartao from './FiltroCartao'
import PainelCasas from './PainelCasas'
import { useContextoRelatorio, useFiltroCartao } from './useRelatorio'

export default function CasasRelPage() {
  const { resumos, cartoes, agora } = useContextoRelatorio()
  const [cartaoId, escolher] = useFiltroCartao(cartoes)
  return <>
    <h2 className="titulo-secao">Casas</h2>
    <PainelCasas resumos={resumos} cartoes={cartoes} agora={agora} cartaoId={cartaoId} filtroCartao={<FiltroCartao cartoes={cartoes} cartaoId={cartaoId} onMudar={escolher} />} />
  </>
}
