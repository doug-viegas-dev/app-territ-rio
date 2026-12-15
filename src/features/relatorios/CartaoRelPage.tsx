import { useParams } from 'react-router-dom'
import { melhorEPior, ordenarPorTaxa, porHorario, porQuadra, registros } from '@/domain/relatorio'
import Bloco from './Bloco'
import ListaTaxas from './ListaTaxas'
import PainelCasas from './PainelCasas'
import SeletorPeriodo from './SeletorPeriodo'
import { nomeCartao, nomeHorario, textoTaxa } from './textos'
import { useContextoRelatorio } from './useRelatorio'

export default function CartaoRelPage() {
  const { cartaoId = '' } = useParams()
  const { resumos, cartoes, periodo, setPeriodo, agora } = useContextoRelatorio()
  if (!cartoes.some((c) => c.id === cartaoId)) return <div className="sem-casas"><h2 style={{ fontSize: 22 }}>Cartão não encontrado</h2></div>

  const rs = registros(resumos, { agora, periodo, cartaoId })
  const quadras = resumos.find((r) => r.cartaoId === cartaoId)?.dados.quadras ?? {}
  const comRegistro = ordenarPorTaxa(porQuadra(rs))
  const semRegistro = Object.keys(quadras).filter((id) => !comRegistro.some((x) => x.id === id)).map((id) => ({ id, atendeu: 0, total: 0 }))
  const horario = melhorEPior(porHorario(rs))
  const bloco = (titulo: string, h: typeof horario.melhor) =>
    <Bloco titulo={titulo} para={`/admin/relatorios/horarios?cartao=${cartaoId}`} valor={h ? nomeHorario(h.dia, h.turno) : 'Poucos dados'} detalhe={h && textoTaxa(h)} />

  return <>
    <h2 className="titulo-secao">{nomeCartao(cartoes, cartaoId)}</h2>
    <SeletorPeriodo periodo={periodo} onMudar={setPeriodo} />
    {rs.length === 0
      ? <p className="rel-vazio">Nenhum registro neste período.</p>
      : <>
        <div className="rel-blocos">
          {bloco('Melhor horário', horario.melhor)}
          {bloco('Horário mais fraco', horario.pior)}
        </div>
        <h3 className="titulo-secao">Quadras</h3>
        <ListaTaxas nome="Quadras" linhas={[...comRegistro, ...semRegistro].map((q) => ({ chave: q.id, titulo: quadras[q.id] ?? 'Quadra', taxa: q }))} />
      </>}
    <PainelCasas resumos={resumos} cartoes={cartoes} agora={agora} cartaoId={cartaoId} />
  </>
}
