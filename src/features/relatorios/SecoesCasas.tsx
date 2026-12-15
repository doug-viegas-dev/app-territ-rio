import { casasSemConversa, type ResumoCartao } from '@/domain/relatorio'
import type { Cartao } from '@/domain/types'
import ListaCasas from './ListaCasas'

/** As duas listas usam todo o histórico, sem o período das taxas. `key` volta às primeiras linhas quando o filtro muda. */
export default function SecoesCasas({ resumos, cartoes, agora, cartaoId }: { resumos: ResumoCartao[]; cartoes: Cartao[]; agora: number; cartaoId?: string }) {
  const { nunca, antigas } = casasSemConversa(resumos, agora, cartaoId)
  const secoes = [{ titulo: 'Nunca conversadas', linhas: nunca }, { titulo: 'Há mais tempo sem conversa', linhas: antigas }]
  return <div className="rel-secoes">
    {secoes.map((s) => <section key={`${s.titulo}/${cartaoId}`}>
      <h3 className="titulo-secao">{s.titulo}</h3>
      <ListaCasas linhas={s.linhas} cartoes={cartoes} nome={s.titulo} />
    </section>)}
  </div>
}
