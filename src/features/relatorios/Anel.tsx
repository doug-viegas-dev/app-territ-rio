import { poucosDados, type Taxa } from '@/domain/relatorio'
import { percentual } from './textos'

const RAIO = 18
const VOLTA = 2 * Math.PI * RAIO

/** Anel de porcentagem; o número está escrito dentro, então a cor não carrega o sentido. */
export default function Anel({ taxa }: { taxa?: Taxa }) {
  const valor = taxa && taxa.total > 0 && !poucosDados(taxa) ? taxa.atendeu / taxa.total : null
  return <svg className="rel-anel" viewBox="0 0 46 46" width="64" height="64" aria-hidden="true">
    <circle className="rel-anel-fundo" cx="23" cy="23" r={RAIO} fill="none" strokeWidth="6" />
    {valor !== null && <circle className="rel-anel-valor" cx="23" cy="23" r={RAIO} fill="none" strokeWidth="6" strokeLinecap="round" strokeDasharray={`${valor * VOLTA} ${VOLTA}`} transform="rotate(-90 23 23)" />}
    <text x="23" y="27.5" textAnchor="middle">{valor !== null && taxa ? percentual(taxa) : '–'}</text>
  </svg>
}
