import { Link } from 'react-router-dom'
import { Icone } from '@/app/icones'

export default function Bloco({ titulo, para, valor, detalhe }: { titulo: string; para: string; valor: string; detalhe?: string }) {
  return <Link className="rel-bloco" to={para}>
    <span className="rel-bloco-titulo">{titulo}</span>
    <b>{valor}</b>
    {detalhe && <span>{detalhe}</span>}
    <Icone nome="chev" className="ic chev" />
  </Link>
}
