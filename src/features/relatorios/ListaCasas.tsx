import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Icone } from '@/app/icones'
import type { LinhaCasa } from '@/domain/relatorio'
import type { Cartao } from '@/domain/types'
import { rotuloCasa } from '@/features/houses/rotuloCasa'

const PAGINA = 50
const tentativas = (n: number) => (n === 0 ? 'Sem tentativa' : n === 1 ? '1 tentativa' : `${n} tentativas`)

type Props = { linhas: LinhaCasa[]; cartoes: Cartao[]; nome?: string; semResultado?: string; mostrarUltima?: boolean }

/** Cada casa em uma linha com o endereço, onde fica e etiquetas; a data da última conversa só aparece na lista das antigas. */
export default function ListaCasas({ linhas, cartoes, nome, semResultado = 'Nenhuma casa nesta lista.', mostrarUltima = false }: Props) {
  const [quantas, setQuantas] = useState(PAGINA)
  if (linhas.length === 0) return <p className="rel-vazio">{semResultado}</p>
  return <>
    <ul className="rel-lista rel-casas" aria-label={nome}>
      {linhas.slice(0, quantas).map((l) => <li key={`${l.cartaoId}/${l.casaId}`}>
        <Link className="rel-linha" to={`/cartao/${l.cartaoId}/quadra/${l.quadraId}/casa/${l.casaId}`}>
          <b>{l.rua}, {rotuloCasa(l)}</b>
          <span>Cartão {cartoes.find((c) => c.id === l.cartaoId)?.numero} · {l.quadraRotulo}</span>
          <span className="rel-etiquetas">
            {mostrarUltima && l.ultimaConversa !== undefined && <span className="rel-etiqueta">Última conversa em {new Date(l.ultimaConversa).toLocaleDateString('pt-BR')}</span>}
            <span className="rel-etiqueta">{tentativas(l.tentativas)}</span>
          </span>
          <Icone nome="chev" className="ic chev" />
        </Link>
      </li>)}
    </ul>
    {linhas.length > quantas && <button type="button" className="btn secundario medio rel-mais" onClick={() => setQuantas(quantas + PAGINA)}>Mostrar mais</button>}
  </>
}
