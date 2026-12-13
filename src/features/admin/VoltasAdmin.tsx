import { useEffect, useState } from 'react'
import { Icone } from '@/app/icones'
import { useOnline } from '@/app/useOnline'
import { motivoTotalDeVoltasInvalido, podeExcluirRodada, textoVoltasFeitas } from '@/domain/rodada'
import type { Cartao, Quadra, Rodada } from '@/domain/types'
import { useQuadrasCarregadas } from '@/features/cards/useCartao'
import { corrigirTotalDeVoltas, excluirRodada, observarRodadas } from '@/firebase/rodadas'
import { textoDeErro } from './erros'
import { diaEHora } from './textoEvento'

function useRodadas(cartaoId: string, quadraId: string): Rodada[] {
  const [atual, setAtual] = useState<{ chave: string; rodadas: Rodada[] } | null>(null)
  const chave = `${cartaoId}/${quadraId}`
  useEffect(() => observarRodadas(cartaoId, quadraId, (rodadas) => setAtual({ chave, rodadas })), [cartaoId, quadraId, chave])
  return atual?.chave === chave ? atual.rodadas : []
}

function CorrigirTotal({ cartaoId, quadra, onFechar }: { cartaoId: string; quadra: Quadra; onFechar: () => void }) {
  const [texto, setTexto] = useState(String(quadra.rodadasTotal))
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  async function salvar(e: React.FormEvent) {
    e.preventDefault()
    if (enviando) return
    const total = texto.trim() === '' ? Number.NaN : Number(texto)
    const motivo = motivoTotalDeVoltasInvalido(total, quadra)
    if (motivo) return setErro(motivo)
    setEnviando(true)
    setErro(null)
    try {
      await corrigirTotalDeVoltas(cartaoId, quadra, total)
      onFechar()
    } catch (e2) {
      setEnviando(false)
      setErro(textoDeErro(e2, 'Não foi possível salvar. Confira a conexão e tente de novo.'))
    }
  }

  return <div className="veu">
    <div className="folha" role="dialog" aria-label="Corrigir total de voltas">
      <h2>Total de voltas · {quadra.rotulo}</h2>
      <p>Hoje a quadra tem {textoVoltasFeitas(quadra.rodadasTotal)}. A próxima volta aberta recebe o número seguinte.</p>
      <form onSubmit={(e) => void salvar(e)}>
        <div className="campo">
          <label htmlFor="total-voltas">Total de voltas</label>
          <input id="total-voltas" className="entrada" inputMode="numeric" pattern="[0-9]*" autoComplete="off" value={texto} onChange={(e) => { setTexto(e.target.value.replace(/\D/g, '')); setErro(null) }} />
        </div>
        {erro && <div className="aviso erro" role="alert"><Icone nome="aviso" /><p>{erro}</p></div>}
        <div className="pilha">
          <button type="submit" className="btn primario" disabled={enviando}>{enviando ? 'Salvando…' : 'Salvar'}</button>
          <button type="button" className="btn secundario" onClick={onFechar}>Cancelar</button>
        </div>
      </form>
    </div>
  </div>
}

function ExcluirVolta({ cartao, quadra, rodada, onFechar }: { cartao: Cartao; quadra: Quadra; rodada: Rodada; onFechar: () => void }) {
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  async function confirmar() {
    if (enviando) return
    setEnviando(true)
    setErro(null)
    try {
      await excluirRodada(cartao, quadra, rodada)
      onFechar()
    } catch (e) {
      setEnviando(false)
      setErro(textoDeErro(e, 'Não foi possível excluir a volta. Confira a conexão e tente de novo.'))
    }
  }

  return <div className="veu">
    <div className="folha" role="dialog" aria-label="Confirmar exclusão da volta">
      <h2>Excluir a volta {rodada.numero}?</h2>
      <p>A volta {rodada.numero} de <b>{quadra.rotulo}</b> será apagada, junto com <b>todas as visitas registradas nela</b>. Cada casa volta ao resultado anterior. Não dá para desfazer.</p>
      {erro && <div className="aviso erro" role="alert"><Icone nome="aviso" /><p>{erro}</p></div>}
      <div className="pilha">
        <button type="button" className="btn perigo" disabled={enviando} onClick={() => void confirmar()}><Icone nome="lixeira" className="ic ic-20" />{enviando ? 'Excluindo…' : `Excluir volta ${rodada.numero}`}</button>
        <button type="button" className="btn secundario" disabled={enviando} onClick={onFechar}>Cancelar</button>
      </div>
    </div>
  </div>
}

function VoltasDaQuadra({ cartao, quadra }: { cartao: Cartao; quadra: Quadra }) {
  const online = useOnline()
  const rodadas = useRodadas(cartao.id, quadra.id)
  const [corrigindo, setCorrigindo] = useState(false)
  const [excluindo, setExcluindo] = useState<Rodada | null>(null)

  return <div style={{ marginBottom: 18 }}>
    <h3 style={{ fontSize: 18 }}>{quadra.rotulo} · {textoVoltasFeitas(quadra.rodadasTotal)}</h3>
    <ul style={{ listStyle: 'none' }}>
      {rodadas.map((r) => <li key={r.id} style={{ padding: '6px 0' }}>
        <b>Volta {r.numero}</b>
        <div className="quem">aberta por {r.abertaPorNome} em {diaEHora(r.abertaEm)}</div>
        {r.encerradaEm !== undefined ? <div className="quem">encerrada por {r.encerradaPorNome} em {diaEHora(r.encerradaEm)}</div> : <div className="quem">ainda aberta</div>}
        {podeExcluirRodada(quadra, r) && <button type="button" className="btn perigo auto" style={{ marginTop: 8 }} aria-label={`Excluir volta ${r.numero} de ${quadra.rotulo}`} aria-disabled={online ? undefined : true} onClick={() => { if (online) setExcluindo(r) }}><Icone nome="lixeira" className="ic ic-20" />Excluir</button>}
      </li>)}
    </ul>
    <button type="button" className="btn secundario auto" aria-label={`Corrigir total de voltas de ${quadra.rotulo}`} onClick={() => setCorrigindo(true)}>Corrigir total de voltas</button>
    {!online && <p style={{ color: 'var(--texto-suave)', marginTop: 8 }}>Excluir uma volta precisa de internet.</p>}
    {corrigindo && <CorrigirTotal cartaoId={cartao.id} quadra={quadra} onFechar={() => setCorrigindo(false)} />}
    {excluindo && <ExcluirVolta cartao={cartao} quadra={quadra} rodada={excluindo} onFechar={() => setExcluindo(null)} />}
  </div>
}

/** Administração: corrige o total de voltas de cada quadra e exclui uma volta encerrada (com as visitas dela). */
export default function VoltasAdmin({ cartao }: { cartao: Cartao }) {
  const quadras = useQuadrasCarregadas(cartao.id)
  if (!quadras || quadras.length === 0) return null
  return <section aria-labelledby="corrigir-voltas">
    <h2 className="titulo-secao" id="corrigir-voltas">Corrigir voltas</h2>
    <div className="aviso" role="note"><Icone nome="info" /><p>Use só para corrigir um engano. Excluir uma volta apaga as visitas registradas nela.</p></div>
    {quadras.map((q) => <VoltasDaQuadra key={q.id} cartao={cartao} quadra={q} />)}
  </section>
}
