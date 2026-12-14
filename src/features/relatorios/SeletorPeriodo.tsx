import type { Periodo } from '@/domain/relatorio'

const PERIODOS: { id: Periodo; rotulo: string }[] = [
  { id: '3m', rotulo: '3 meses' },
  { id: '12m', rotulo: '12 meses' },
  { id: 'tudo', rotulo: 'Tudo' },
]

export default function SeletorPeriodo({ periodo, onMudar }: { periodo: Periodo; onMudar: (p: Periodo) => void }) {
  return <div className="segmento rel-periodo" role="group" aria-label="Período">
    {PERIODOS.map((p) => <button key={p.id} type="button" aria-pressed={periodo === p.id} className={periodo === p.id ? 'ativo' : ''} onClick={() => onMudar(p.id)}>{p.rotulo}</button>)}
  </div>
}
