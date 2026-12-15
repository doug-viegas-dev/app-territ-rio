import { useState, type ReactNode } from 'react'
import { casasSemConversa, filtrarCasas, type FiltroCasas, type LinhaCasa, type ResumoCartao } from '@/domain/relatorio'
import type { Cartao } from '@/domain/types'
import ListaCasas from './ListaCasas'

type Aba = 'nunca' | 'antigas'
const ABAS: { id: Aba; rotulo: string }[] = [{ id: 'nunca', rotulo: 'Nunca conversadas' }, { id: 'antigas', rotulo: 'Há mais tempo sem conversa' }]
const TEMPOS = [{ meses: 0, rotulo: 'Qualquer tempo' }, { meses: 3, rotulo: 'Mais de 3 meses' }, { meses: 6, rotulo: 'Mais de 6 meses' }, { meses: 12, rotulo: 'Mais de 1 ano' }]

/** As duas listas usam todo o histórico, sem o período das taxas. */
export default function PainelCasas({ resumos, cartoes, agora, cartaoId, filtroCartao }: { resumos: ResumoCartao[]; cartoes: Cartao[]; agora: number; cartaoId?: string; filtroCartao?: ReactNode }) {
  const [escolhida, setEscolhida] = useState<Aba | null>(null)
  const [escolhido, setFiltro] = useState<FiltroCasas>({})
  const { nunca, antigas } = casasSemConversa(resumos, agora, cartaoId)

  // as quadras oferecidas são as que têm casas nas listas; sem cartão escolhido, o rótulo leva o número do cartão
  const quadras = new Map<string, string>()
  for (const l of [...nunca, ...antigas]) {
    const chave = `${l.cartaoId}/${l.quadraId}`
    if (!quadras.has(chave)) quadras.set(chave, cartaoId ? l.quadraRotulo : `Cartão ${cartoes.find((c) => c.id === l.cartaoId)?.numero} · ${l.quadraRotulo}`)
  }

  // trocar de cartão pode deixar escolhida uma quadra que não existe mais na lista
  const filtro: FiltroCasas = { ...escolhido, quadra: escolhido.quadra && quadras.has(escolhido.quadra) ? escolhido.quadra : undefined }
  const naAba: Record<Aba, LinhaCasa[]> = {
    nunca: filtrarCasas(nunca, { ...filtro, semConversaHaMeses: undefined }, agora),
    antigas: filtrarCasas(antigas, filtro, agora),
  }
  const aba = escolhida ?? (nunca.length === 0 && antigas.length > 0 ? 'antigas' : 'nunca')
  const rotuloAba = ABAS.find((a) => a.id === aba)?.rotulo
  const filtrando = !!(filtro.quadra || filtro.busca?.trim() || (aba === 'antigas' && filtro.semConversaHaMeses))
  const mudar = (parte: FiltroCasas) => setFiltro({ ...filtro, ...parte })

  return <>
    <div className="segmento" role="tablist" aria-label="Lista de casas">
      {ABAS.map((a) => <button key={a.id} type="button" role="tab" aria-selected={aba === a.id} className={aba === a.id ? 'ativo' : ''} onClick={() => setEscolhida(a.id)}>
        {a.rotulo} <b>{naAba[a.id].length}</b>
      </button>)}
    </div>
    <div className="rel-filtros">
      <div className="campo rel-busca">
        <label htmlFor="rel-busca">Buscar</label>
        <input id="rel-busca" type="search" className="entrada" aria-label="Buscar rua, número ou descrição" placeholder="Rua, número ou descrição" autoComplete="off" value={filtro.busca ?? ''} onChange={(e) => mudar({ busca: e.target.value })} />
      </div>
      {filtroCartao}
      {quadras.size > 1 && <div className="campo">
        <label htmlFor="rel-quadra">Quadra</label>
        <select id="rel-quadra" className="entrada" value={filtro.quadra ?? ''} onChange={(e) => mudar({ quadra: e.target.value || undefined })}>
          <option value="">Todas as quadras</option>
          {[...quadras].map(([chave, rotulo]) => <option key={chave} value={chave}>{rotulo}</option>)}
        </select>
      </div>}
      {aba === 'antigas' && <div className="campo">
        <label htmlFor="rel-tempo">Sem conversa há</label>
        <select id="rel-tempo" className="entrada" value={filtro.semConversaHaMeses ?? 0} onChange={(e) => mudar({ semConversaHaMeses: Number(e.target.value) || undefined })}>
          {TEMPOS.map((t) => <option key={t.meses} value={t.meses}>{t.rotulo}</option>)}
        </select>
      </div>}
    </div>
    {filtrando && <button type="button" className="btn link rel-limpar" onClick={() => setFiltro({})}>Limpar filtros</button>}
    <ListaCasas key={`${aba}/${JSON.stringify(filtro)}`} linhas={naAba[aba]} cartoes={cartoes} nome={rotuloAba} semResultado={filtrando ? 'Nenhuma casa com esses filtros.' : 'Nenhuma casa nesta lista.'} mostrarUltima={aba === 'antigas'} />
  </>
}
