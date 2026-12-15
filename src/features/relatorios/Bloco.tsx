import { Link } from 'react-router-dom'
import { Icone } from '@/app/icones'

export default function Bloco({ titulo, para, valor, detalhe, destaque }: { titulo: string; para: string; valor: string; detalhe?: string; destaque?: boolean }) {
  return <Link className={destaque ? 'rel-bloco destaque' : 'rel-bloco'} to={para}>
    <span className="rel-bloco-titulo">{titulo}</span>
    <b>{valor}</b>
    {detalhe && <span>{detalhe}</span>}
    <Icone nome="chev" className="ic chev" />
  </Link>
}
