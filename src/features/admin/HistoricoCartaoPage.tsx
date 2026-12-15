import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Icone } from '@/app/icones'
import Topo from '@/app/Topo'
import { duracaoEmDias, periodosDoCartao } from '@/domain/historico'
import type { EventoCartao } from '@/domain/types'
import { useSessao } from '@/features/auth/AuthProvider'
import { useCartoes } from '@/features/cards/useCartoes'
import { observarEventos } from '@/firebase/cards'
import { EditarEvento } from './EditarEvento'
import VoltasAdmin from './VoltasAdmin'
import { ExcluirEvento } from './ExcluirEvento'
import { dataHora, diaEHora, tituloEvento } from './textoEvento'

/** `undefined` enquanto carrega. */
function useEventos(cartaoId: string): EventoCartao[] | undefined {
  const [atual, setAtual] = useState<{ id: string; eventos: EventoCartao[] } | null>(null)
  useEffect(() => observarEventos(cartaoId, (eventos) => setAtual({ id: cartaoId, eventos })), [cartaoId])
  return atual?.id === cartaoId ? atual.eventos : undefined
}

const detalheDoMotivo: Partial<Record<EventoCartao['motivo'], string>> = {
  fechamento_manual: 'fechado manualmente',
  fechamento_automatico: 'fechou ao registrar a última casa',
  fechamento_reinicio: 'fechou ao reiniciar o território',
  fechamento_campanha: 'fechou por causa da campanha',
  retomada_campanha: 'reabriu ao encerrar a campanha',
}

function Registro({ rotulo, evento, onEditar, onExcluir }: { rotulo: string; evento: EventoCartao; onEditar: (e: EventoCartao) => void; onExcluir: (e: EventoCartao) => void }) {
  const detalhe = detalheDoMotivo[evento.motivo]
  const nome = `${tituloEvento(evento)}, ${dataHora(evento.em)}`
  return <div className="registro">
    <div className="registro-texto">
      <span className="registro-rotulo">{rotulo}</span>
      <b>{dataHora(evento.em)}</b>
      <span className="quem">{evento.porNome}{detalhe ? ` · ${detalhe}` : ''}</span>
    </div>
    <div className="registro-acoes">
      <button type="button" className="btn secundario auto" aria-label={`Editar registro: ${nome}`} onClick={() => onEditar(evento)}>Editar</button>
      <button type="button" className="btn perigo auto" aria-label={`Excluir registro: ${nome}`} onClick={() => onExcluir(evento)}>Excluir</button>
    </div>
  </div>
}

function Eventos({ cartaoId }: { cartaoId: string }) {
  const eventos = useEventos(cartaoId)
  const [editando, setEditando] = useState<EventoCartao | null>(null)
  const [excluindo, setExcluindo] = useState<EventoCartao | null>(null)

  if (eventos === undefined) return <div role="status" aria-label="Carregando" style={{ marginTop: 14 }}>
    {[0, 1, 2, 3].map((i) => <div key={i} className="esqueleto" style={{ height: 56, marginBottom: 14 }} />)}
  </div>

  if (eventos.length === 0) return <div className="sem-casas">
    <h2 style={{ fontSize: 20, marginBottom: 8 }}>Nenhum registro ainda</h2>
    <p style={{ color: 'var(--texto-suave)', maxWidth: '30ch', margin: '0 auto' }}>Este cartão ainda não foi aberto nem fechado.</p>
  </div>

  const periodos = periodosDoCartao(eventos)
  return <>
    {periodos.length === 0 ? <div className="sem-casas"><p style={{ color: 'var(--texto-suave)' }}>Ainda não há aberturas nem fechamentos neste cartão.</p></div> : <ol className="periodos" aria-label="Aberturas e fechamentos do cartão">
      {periodos.map((p) => {
        const principal = (p.aberto ?? p.fechado)!
        const aberto = p.aberto !== undefined && p.fechado === undefined
        const criacao = p.aberto === undefined && p.fechado?.motivo === 'criacao'
        return <li key={principal.id} className="periodo">
          <div className="periodo-topo">
            <span className="marca"><Icone nome={aberto ? 'cadeado-aberto' : 'cadeado'} /></span>
            <b>{aberto ? 'Aberto agora' : criacao ? 'Cartão criado' : 'Fechado'}</b>
            {p.aberto && p.fechado && <span className="periodo-duracao">Ficou aberto {duracaoEmDias(p.aberto.em, p.fechado.em)}</span>}
            {aberto && <span className="periodo-duracao">Desde {diaEHora(p.aberto!.em)}</span>}
          </div>
          {p.aberto && <Registro rotulo="Abriu" evento={p.aberto} onEditar={setEditando} onExcluir={setExcluindo} />}
          {p.fechado && <Registro rotulo={criacao ? 'Criado' : 'Fechou'} evento={p.fechado} onEditar={setEditando} onExcluir={setExcluindo} />}
        </li>
      })}
    </ol>}
    {editando && <EditarEvento cartaoId={cartaoId} evento={editando} onFechar={() => setEditando(null)} />}
    {excluindo && <ExcluirEvento cartaoId={cartaoId} evento={excluindo} onFechar={() => setExcluindo(null)} />}
  </>
}

export default function HistoricoCartaoPage() {
  const { cartaoId = '' } = useParams()
  const { membro } = useSessao()
  const cartoes = useCartoes()
  const cartao = cartoes?.find((c) => c.id === cartaoId)

  return <>
    <Topo titulo="Histórico" voltarPara={`/admin/cartao/${cartaoId}`} voltarRotulo="Voltar para o cartão" sub="Quando cada cartão foi aberto ou fechado" />
    {membro?.papel !== 'admin'
      ? <div className="rolagem"><div className="sem-casas" style={{ paddingTop: 56 }}>
        <Icone nome="cadeado" className="ic ic-32" />
        <h2 style={{ fontSize: 22, margin: '12px 0 8px' }}>Só para administradores</h2>
        <p style={{ color: 'var(--texto-suave)', maxWidth: '30ch', margin: '0 auto' }}>Peça a um administrador da congregação para consultar este histórico.</p>
      </div></div>
      : <div className="rolagem com-nav">
        <div className="aviso" role="note" style={{ marginTop: 14 }}>
          <Icone nome="info" />
          <p>Mostra quem abriu ou fechou o cartão e quando. Você pode corrigir a data e o nome, ou excluir um registro.</p>
        </div>
        {cartao && <h2 className="titulo-secao">Cartão {cartao.numero} · {cartao.titulo}</h2>}
        <Eventos key={cartaoId} cartaoId={cartaoId} />
        {cartao && <VoltasAdmin key={`voltas-${cartaoId}`} cartao={cartao} />}
      </div>}
  </>
}
