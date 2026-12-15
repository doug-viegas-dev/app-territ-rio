import { Link } from 'react-router-dom'
import { Icone } from '@/app/icones'
import { poucosDados, type Taxa } from '@/domain/relatorio'
import { textoDetalhe } from './textos'

export type LinhaTaxa = { chave: string; titulo: string; taxa?: Taxa; para?: string }

export default function ListaTaxas({ nome, linhas, className }: { nome: string; linhas: LinhaTaxa[]; className?: string }) {
  return <ul className={className ? `rel-lista ${className}` : 'rel-lista'} aria-label={nome}>
    {linhas.map((l) => {
      const barra = l.taxa && l.taxa.total > 0 && !poucosDados(l.taxa) ? <i className="rel-barra" aria-hidden="true"><i style={{ width: `${Math.round((l.taxa.atendeu / l.taxa.total) * 100)}%` }} /></i> : null
      const texto = <><b>{l.titulo}</b><span>{textoDetalhe(l.taxa)}</span>{barra}</>
      return <li key={l.chave}>{l.para
        ? <Link className="rel-linha" to={l.para}>{texto}<Icone nome="chev" className="ic chev" /></Link>
        : <div className="rel-linha">{texto}</div>}</li>
    })}
  </ul>
}
