import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Icone } from '@/app/icones'
import type { LinhaCasa } from '@/domain/relatorio'
import type { Cartao } from '@/domain/types'
import { rotuloCasa } from '@/features/houses/rotuloCasa'

const PAGINA = 50
const tentativas = (n: number) => (n === 0 ? 'Sem tentativa' : n === 1 ? '1 tentativa' : `${n} tentativas`)
const conversa = (em?: number) => (em === undefined ? 'Nunca' : `Última conversa em ${new Date(em).toLocaleDateString('pt-BR')}`)

export default function ListaCasas({ linhas, cartoes, nome }: { linhas: LinhaCasa[]; cartoes: Cartao[]; nome?: string }) {
  const [quantas, setQuantas] = useState(PAGINA)
  if (linhas.length === 0) return <p className="rel-vazio">Nenhuma casa nesta lista.</p>
  return <>
    <ul className="rel-lista rel-casas" aria-label={nome}>
      {linhas.slice(0, quantas).map((l) => <li key={`${l.cartaoId}/${l.casaId}`}>
        <Link className="rel-linha" to={`/cartao/${l.cartaoId}/quadra/${l.quadraId}/casa/${l.casaId}`}>
          <b>{l.rua}, {rotuloCasa(l)}</b>
          <span>Cartão {cartoes.find((c) => c.id === l.cartaoId)?.numero} · {l.quadraRotulo}</span>
          <span>{conversa(l.ultimaConversa)} · {tentativas(l.tentativas)}</span>
          <Icone nome="chev" className="ic chev" />
        </Link>
      </li>)}
    </ul>
    {linhas.length > quantas && <button type="button" className="btn secundario medio rel-mais" onClick={() => setQuantas(quantas + PAGINA)}>Mostrar mais</button>}
  </>
}
