import { Link } from 'react-router-dom'
import { Icone } from '@/app/icones'
import type { Taxa } from '@/domain/relatorio'
import { textoDetalhe } from './textos'

export type LinhaTaxa = { chave: string; titulo: string; taxa?: Taxa; para?: string }

export default function ListaTaxas({ nome, linhas, className }: { nome: string; linhas: LinhaTaxa[]; className?: string }) {
  return <ul className={className ? `rel-lista ${className}` : 'rel-lista'} aria-label={nome}>
    {linhas.map((l) => {
      const texto = <><b>{l.titulo}</b><span>{textoDetalhe(l.taxa)}</span></>
      return <li key={l.chave}>{l.para
        ? <Link className="rel-linha" to={l.para}>{texto}<Icone nome="chev" className="ic chev" /></Link>
        : <div className="rel-linha">{texto}</div>}</li>
    })}
  </ul>
}
