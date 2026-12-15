import { Link } from 'react-router-dom'
import { Icone } from '@/app/icones'
import { melhorEPior, porHorario, poucosDados, type Registro, type Taxa } from '@/domain/relatorio'
import type { Cartao } from '@/domain/types'
import Anel from './Anel'
import { nomeCartao, nomeHorario, textoDetalhe } from './textos'

/** Abaixo disto a taxa pede atenção. */
const LIMITE_DE_ATENCAO = 0.25

/** Um cartão por bloco: anel com a porcentagem, quanto atendeu e o melhor horário dele. */
export default function ListaCartoes({ nome, cartoes, linhas, registros }: { nome: string; cartoes: Cartao[]; linhas: (Taxa & { id: string })[]; registros: Registro[] }) {
  return <ul className="rel-lista rel-cartoes" aria-label={nome}>
    {linhas.map((l) => {
      const { melhor, pior } = melhorEPior(porHorario(registros.filter((r) => r.cartaoId === l.id)))
      const atencao = l.total > 0 && !poucosDados(l) && l.atendeu / l.total < LIMITE_DE_ATENCAO
      return <li key={l.id}>
        <Link className="rel-cartao" to={`/admin/relatorios/cartoes/${l.id}`}>
          <Anel taxa={l} />
          <span className="rel-cartao-texto">
            <b>{nomeCartao(cartoes, l.id)}</b>
            <span>{l.total > 0 && !poucosDados(l) ? `${l.atendeu} de ${l.total} atenderam` : textoDetalhe(l)}</span>
            {atencao && <span className="rel-etiqueta atencao">Precisa de atenção</span>}
            {melhor && pior && <span className="rel-etiqueta">Melhor: {nomeHorario(melhor.dia, melhor.turno)}</span>}
          </span>
          <Icone nome="chev" className="ic chev" />
        </Link>
      </li>
    })}
  </ul>
}
