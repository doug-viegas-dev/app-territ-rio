import type { Cartao } from '@/domain/types'
import { nomeCartao } from './textos'

export default function FiltroCartao({ cartoes, cartaoId, onMudar }: { cartoes: Cartao[]; cartaoId?: string; onMudar: (id: string) => void }) {
  return <div className="campo">
    <label htmlFor="rel-cartao">Cartão</label>
    <select id="rel-cartao" className="entrada" value={cartaoId ?? ''} onChange={(e) => onMudar(e.target.value)}>
      <option value="">Todos os cartões</option>
      {cartoes.map((c) => <option key={c.id} value={c.id}>{nomeCartao(cartoes, c.id)}</option>)}
    </select>
  </div>
}
