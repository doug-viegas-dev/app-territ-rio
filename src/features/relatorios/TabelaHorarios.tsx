import { melhorEPior, porHorario, poucosDados, type Registro, type Turno } from '@/domain/relatorio'
import ListaTaxas from './ListaTaxas'
import { nomeHorario, percentual } from './textos'

/** Segunda a domingo, nos índices de `Date.getDay()`. */
const DIAS = [{ dia: 1, curto: 'Seg' }, { dia: 2, curto: 'Ter' }, { dia: 3, curto: 'Qua' }, { dia: 4, curto: 'Qui' }, { dia: 5, curto: 'Sex' }, { dia: 6, curto: 'Sáb' }, { dia: 0, curto: 'Dom' }]
const TURNOS: { id: Turno; rotulo: string }[] = [{ id: 'manha', rotulo: 'Manhã' }, { id: 'tarde', rotulo: 'Tarde' }, { id: 'noitinha', rotulo: 'Noitinha' }, { id: 'noite', rotulo: 'Noite' }]

/** Fundo em 4 intensidades, do menor ao maior valor da tela; o número está sempre escrito. */
function nivelDe(taxas: number[]): (taxa: number) => number {
  const menor = Math.min(...taxas)
  const maior = Math.max(...taxas)
  return (taxa) => (maior === menor ? 2 : Math.min(3, Math.floor(((taxa - menor) / (maior - menor)) * 4)))
}

/** Mapa de calor (dia × período) com uma frase e, embaixo, a lista do melhor ao pior. */
export default function TabelaHorarios({ registros }: { registros: Registro[] }) {
  if (registros.length === 0) return <p className="rel-vazio">Nenhum registro neste período.</p>
  const horarios = porHorario(registros)
  const doMelhorAoPior = [...horarios].sort((a, b) => Number(poucosDados(a)) - Number(poucosDados(b)) || b.atendeu / b.total - a.atendeu / a.total || b.total - a.total)

  const { melhor, pior } = melhorEPior(horarios)
  const nivel = nivelDe(horarios.filter((h) => !poucosDados(h)).map((h) => h.atendeu / h.total))
  return <>
    {melhor && <p className="rel-dica">Rendem mais: {nomeHorario(melhor.dia, melhor.turno)}.{pior && <> Rendem menos: {nomeHorario(pior.dia, pior.turno)}.</>}</p>}
    <table className="rel-tabela">
      <caption className="so-leitor">Atendimento por dia da semana e período do dia</caption>
      <thead><tr><td />{DIAS.map((d) => <th key={d.dia} scope="col">{d.curto}</th>)}</tr></thead>
      <tbody>
        {TURNOS.map((t) => <tr key={t.id}>
          <th scope="row">{t.rotulo}</th>
          {DIAS.map((d) => {
            const h = horarios.find((x) => x.dia === d.dia && x.turno === t.id)
            if (!h) return <td key={d.dia}>–</td>
            return <td key={d.dia} className={poucosDados(h) ? 'pouco' : `nivel-${nivel(h.atendeu / h.total)}`}>
              {poucosDados(h) ? <span>Poucos dados</span> : <b>{percentual(h)}</b>}
              <span>{h.atendeu} de {h.total}</span>
            </td>
          })}
        </tr>)}
      </tbody>
    </table>
    <p className="rel-legenda" aria-hidden="true"><span>menos</span><i className="nivel-0" /><i className="nivel-1" /><i className="nivel-2" /><i className="nivel-3" /><span>mais</span></p>
    <h3 className="titulo-secao">Do melhor ao pior</h3>
    <ListaTaxas nome="Horários do melhor ao pior" className="rel-horarios" linhas={doMelhorAoPior.map((h) => ({ chave: `${h.dia}-${h.turno}`, titulo: nomeHorario(h.dia, h.turno), taxa: h }))} />
  </>
}
