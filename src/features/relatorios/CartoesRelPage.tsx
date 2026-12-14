import { ordenarPorTaxa, porCartao, registros } from '@/domain/relatorio'
import ListaTaxas from './ListaTaxas'
import SeletorPeriodo from './SeletorPeriodo'
import { nomeCartao } from './textos'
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
    <ListaTaxas nome="Cartões do que menos atende ao que mais atende" linhas={[...comRegistro, ...semRegistro].map((c) => ({ chave: c.id, titulo: nomeCartao(cartoes, c.id), taxa: c, para: `/admin/relatorios/cartoes/${c.id}` }))} />
  </>
}
