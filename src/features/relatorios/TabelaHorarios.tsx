import { porHorario, poucosDados, type Registro, type Turno } from '@/domain/relatorio'
import ListaTaxas from './ListaTaxas'
import { nomeHorario, percentual } from './textos'

/** Segunda a domingo, nos índices de `Date.getDay()`. */
const DIAS = [{ dia: 1, curto: 'Seg' }, { dia: 2, curto: 'Ter' }, { dia: 3, curto: 'Qua' }, { dia: 4, curto: 'Qui' }, { dia: 5, curto: 'Sex' }, { dia: 6, curto: 'Sáb' }, { dia: 0, curto: 'Dom' }]
const TURNOS: { id: Turno; rotulo: string }[] = [{ id: 'manha', rotulo: 'Manhã' }, { id: 'tarde', rotulo: 'Tarde' }, { id: 'noitinha', rotulo: 'Noitinha' }, { id: 'noite', rotulo: 'Noite' }]

/** Fundo em 4 intensidades; o número está sempre escrito. */
const nivel = (atendeu: number, total: number) => Math.min(3, Math.floor((atendeu / total) * 4))

/** No computador a tabela 7 × 3; no celular a lista do melhor ao pior (o CSS escolhe). */
export default function TabelaHorarios({ registros }: { registros: Registro[] }) {
  if (registros.length === 0) return <p className="rel-vazio">Nenhum registro neste período.</p>
  const horarios = porHorario(registros)
  const doMelhorAoPior = [...horarios].sort((a, b) => Number(poucosDados(a)) - Number(poucosDados(b)) || b.atendeu / b.total - a.atendeu / a.total || b.total - a.total)

  return <>
    <table className="rel-tabela">
      <caption className="so-leitor">Atendimento por dia da semana e período do dia</caption>
      <thead><tr><td />{DIAS.map((d) => <th key={d.dia} scope="col">{d.curto}</th>)}</tr></thead>
      <tbody>
        {TURNOS.map((t) => <tr key={t.id}>
          <th scope="row">{t.rotulo}</th>
          {DIAS.map((d) => {
            const h = horarios.find((x) => x.dia === d.dia && x.turno === t.id)
            if (!h) return <td key={d.dia}>–</td>
            return <td key={d.dia} className={poucosDados(h) ? undefined : `nivel-${nivel(h.atendeu, h.total)}`}>
              {poucosDados(h) ? <span>Poucos dados</span> : <b>{percentual(h)}</b>}
              <span>{h.atendeu} de {h.total}</span>
            </td>
          })}
        </tr>)}
      </tbody>
    </table>
    <ListaTaxas nome="Horários do melhor ao pior" className="rel-horarios" linhas={doMelhorAoPior.map((h) => ({ chave: `${h.dia}-${h.turno}`, titulo: nomeHorario(h.dia, h.turno), taxa: h }))} />
  </>
}
