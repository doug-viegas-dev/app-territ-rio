import { registros } from '@/domain/relatorio'
import FiltroCartao from './FiltroCartao'
import SeletorPeriodo from './SeletorPeriodo'
import TabelaHorarios from './TabelaHorarios'
import { useContextoRelatorio, useFiltroCartao } from './useRelatorio'

export default function HorariosPage() {
  const { resumos, cartoes, periodo, setPeriodo, agora } = useContextoRelatorio()
  const [cartaoId, escolher] = useFiltroCartao(cartoes)
  return <>
    <h2 className="titulo-secao">Horários</h2>
    <SeletorPeriodo periodo={periodo} onMudar={setPeriodo} />
    <FiltroCartao cartoes={cartoes} cartaoId={cartaoId} onMudar={escolher} />
    <TabelaHorarios registros={registros(resumos, { agora, periodo, cartaoId })} />
  </>
}
