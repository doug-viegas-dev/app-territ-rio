import { ordenarPorTaxa, porCartao, registros } from '@/domain/relatorio'
import ListaCartoes from './ListaCartoes'
import SeletorPeriodo from './SeletorPeriodo'
import { useContextoRelatorio } from './useRelatorio'

export default function CartoesRelPage() {
  const { resumos, cartoes, periodo, setPeriodo, agora } = useContextoRelatorio()
  const rs = registros(resumos, { agora, periodo })
  const comRegistro = ordenarPorTaxa(porCartao(rs))
  const semRegistro = cartoes.filter((c) => !comRegistro.some((x) => x.id === c.id)).map((c) => ({ id: c.id, atendeu: 0, total: 0 }))
  return <>
    <h2 className="titulo-secao">Cartões</h2>
    <SeletorPeriodo periodo={periodo} onMudar={setPeriodo} />
    {rs.length === 0 && <p className="rel-vazio">Nenhum registro neste período.</p>}
    <ListaCartoes nome="Cartões do que menos atende ao que mais atende" cartoes={cartoes} linhas={[...comRegistro, ...semRegistro]} registros={rs} />
  </>
}
