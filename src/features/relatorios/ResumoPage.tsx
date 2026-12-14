import { Link } from 'react-router-dom'
import { Icone } from '@/app/icones'
import { useOnline } from '@/app/useOnline'
import { casasSemConversa, melhorEPior, porCartao, porHorario, registros } from '@/domain/relatorio'
import SeletorPeriodo from './SeletorPeriodo'
import { nomeCartao, nomeHorario, textoAtualizado, textoCasas, textoTaxa } from './textos'
import { useContextoRelatorio } from './useRelatorio'

function Bloco({ titulo, para, valor, detalhe }: { titulo: string; para: string; valor: string; detalhe?: string }) {
  return <Link className="rel-bloco" to={para}>
    <span className="rel-bloco-titulo">{titulo}</span>
    <b>{valor}</b>
    {detalhe && <span>{detalhe}</span>}
    <Icone nome="chev" className="ic chev" />
  </Link>
}

export default function ResumoPage() {
  const { resumos, cartoes, periodo, setPeriodo, agora, atualizado, atualizando, falhou, atualizar } = useContextoRelatorio()
  const online = useOnline()
  const semResumo = resumos.length === 0
  const rs = registros(resumos, { agora, periodo })
  const horario = melhorEPior(porHorario(rs))
  const cartao = melhorEPior(porCartao(rs))
  const POUCOS = 'Poucos dados'
  const blocoHorario = (titulo: string, h: typeof horario.melhor) =>
    <Bloco titulo={titulo} para="/admin/relatorios/horarios" valor={h ? nomeHorario(h.dia, h.turno) : POUCOS} detalhe={h && textoTaxa(h)} />
  const blocoCartao = (titulo: string, c: typeof cartao.melhor) =>
    <Bloco titulo={titulo} para={c ? `/admin/relatorios/cartoes/${c.id}` : '/admin/relatorios/cartoes'} valor={c ? nomeCartao(cartoes, c.id) : POUCOS} detalhe={c && textoTaxa(c)} />

  return <>
    {!online && !semResumo && <div className="aviso" role="status"><Icone nome="offline" /><p>Sem internet. Mostrando o último resumo.</p></div>}
    {falhou && <div className="aviso erro" role="alert"><Icone nome="aviso" /><p>Não foi possível atualizar. Confira a conexão e tente de novo.</p></div>}
    <div className="rel-atualizar">
      {atualizado && <p>{textoAtualizado(atualizado.em)}</p>}
      <button type="button" className="btn primario medio auto" disabled={!online || atualizando} onClick={() => atualizar({ tudo: false })}>{atualizando ? 'Atualizando…' : 'Atualizar'}</button>
    </div>
    {semResumo
      ? <p className="rel-vazio">Ainda não há relatório. Atualize para montar o primeiro. Na primeira vez demora um pouco mais.</p>
      : <>
        <SeletorPeriodo periodo={periodo} onMudar={setPeriodo} />
        {rs.length === 0 && <p className="rel-vazio">Nenhum registro neste período.</p>}
        <div className="rel-blocos">
          {rs.length > 0 && <>
            {blocoHorario('Melhor horário', horario.melhor)}
            {blocoHorario('Horário mais fraco', horario.pior)}
            {blocoCartao('Cartão que mais atende', cartao.melhor)}
            {blocoCartao('Cartão mais difícil', cartao.pior)}
          </>}
          <Bloco titulo="Casas sem nenhuma conversa" para="/admin/relatorios/casas" valor={textoCasas(casasSemConversa(resumos, agora).nunca.length)} />
        </div>
        <button type="button" className="btn link rel-recalcular" disabled={!online || atualizando} onClick={() => atualizar({ tudo: true })}>Recalcular tudo</button>
      </>}
  </>
}
