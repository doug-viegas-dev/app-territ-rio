import { collection, deleteDoc, deleteField, doc, getDocsFromServer, orderBy, query, updateDoc, writeBatch } from 'firebase/firestore'
import { motivoTotalDeVoltasInvalido, podeAbrirRodada, podeEncerrarRodada, podeExcluirRodada, proximoNumeroRodada, ultimaVisitaDoCiclo } from '@/domain/rodada'
import type { Cartao, Quadra, Rodada } from '@/domain/types'
import { db } from './app'
import * as demo from '@/demo/banco'
import { demoAtivo } from '@/demo/modo'
import { ouvirComCache } from './cache'
import { casaDe, paraTimestamp, rodadaDe, visitaDe } from './converters'
import { recalcularContadores } from './houses'

type Usuario = { uid: string; nome: string }

export function observarRodadas(cartaoId: string, quadraId: string, cb: (r: Rodada[]) => void, onErro?: (e: Error) => void): () => void {
  if (demoAtivo()) return demo.observarRodadas(cartaoId, quadraId, cb)
  const q = query(collection(db, 'cards', cartaoId, 'blocks', quadraId, 'rodadas'), orderBy('abertaEm', 'desc'))
  return ouvirComCache(`cards/${cartaoId}/blocks/${quadraId}/rodadas`, q, (snap) => cb(snap.docs.map((d) => rodadaDe(d.id, d.data()))), onErro)
}

/** `campanha`: nome da campanha ativa. Nela cada quadra tem uma volta só e a volta leva o nome da campanha. */
export async function abrirRodada(cartaoId: string, quadra: Quadra, usuario: Usuario, campanha?: string): Promise<void> {
  if (demoAtivo()) return demo.abrirRodada(cartaoId, quadra, usuario, campanha)
  if (!podeAbrirRodada(quadra, !!campanha)) throw new Error('A quadra não pode abrir outra volta')
  const numero = proximoNumeroRodada(quadra)
  const agora = paraTimestamp(Date.now())
  const quadraRef = doc(db, 'cards', cartaoId, 'blocks', quadra.id)
  const rodadaRef = doc(collection(quadraRef, 'rodadas'))
  const batch = writeBatch(db)
  batch.set(rodadaRef, { numero, abertaPorUid: usuario.uid, abertaPorNome: usuario.nome, abertaEm: agora, ...(campanha && { campanha }) })
  batch.update(quadraRef, { rodadaAtual: { id: rodadaRef.id, numero, porNome: usuario.nome, em: agora.toMillis() }, rodadasTotal: numero })
  batch.set(doc(collection(db, 'cards', cartaoId, 'eventos')), {
    tipo: 'rodada', motivo: 'rodada_aberta', quadraId: quadra.id, quadraRotulo: quadra.rotulo, rodada: numero,
    em: agora, porUid: usuario.uid, porNome: usuario.nome,
  })
  await batch.commit()
}

export async function encerrarRodada(cartaoId: string, quadra: Quadra, usuario: Usuario): Promise<void> {
  if (demoAtivo()) return demo.encerrarRodada(cartaoId, quadra, usuario)
  const atual = quadra.rodadaAtual
  if (!podeEncerrarRodada(quadra) || !atual) throw new Error('A quadra não tem rodada aberta')
  const agora = paraTimestamp(Date.now())
  const quadraRef = doc(db, 'cards', cartaoId, 'blocks', quadra.id)
  const batch = writeBatch(db)
  batch.update(doc(quadraRef, 'rodadas', atual.id), { encerradaPorUid: usuario.uid, encerradaPorNome: usuario.nome, encerradaEm: agora })
  batch.update(quadraRef, { rodadaAtual: deleteField() })
  batch.set(doc(collection(db, 'cards', cartaoId, 'eventos')), {
    tipo: 'rodada', motivo: 'rodada_encerrada', quadraId: quadra.id, quadraRotulo: quadra.rotulo, rodada: atual.numero,
    em: agora, porUid: usuario.uid, porNome: usuario.nome,
  })
  await batch.commit()
}

/** Administrador: corrige o total de voltas da quadra (o número que a próxima volta usa como base). Não mexe nas voltas já registradas. */
export async function corrigirTotalDeVoltas(cartaoId: string, quadra: Quadra, total: number): Promise<void> {
  if (demoAtivo()) return demo.corrigirTotalDeVoltas(cartaoId, quadra, total)
  const motivo = motivoTotalDeVoltasInvalido(total, quadra)
  if (motivo) throw new Error(motivo)
  await updateDoc(doc(db, 'cards', cartaoId, 'blocks', quadra.id), { rodadasTotal: total })
}

/** Quantas casas cabem num lote: cada casa gera até 2 escritas e o limite do Firestore é 500 por lote. */
const CASAS_POR_LOTE = 200

/**
 * Administrador: apaga uma volta encerrada e as visitas feitas nela, em todas as casas da quadra.
 * A casa volta ao status da visita anterior do ciclo (ou Pendente). Lê do servidor e exige internet. Não dá para desfazer.
 */
export async function excluirRodada(cartao: Cartao, quadra: Quadra, rodada: Rodada): Promise<void> {
  if (demoAtivo()) return demo.excluirRodada(cartao, quadra, rodada)
  if (!podeExcluirRodada(quadra, rodada)) throw new Error('Só uma volta encerrada pode ser excluída')
  const quadraRef = doc(db, 'cards', cartao.id, 'blocks', quadra.id)
  const casas = await getDocsFromServer(collection(quadraRef, 'houses'))
  let batch = writeBatch(db)
  let casasNoLote = 0
  const lotes = [batch]
  for (const c of casas.docs) {
    const visitas = await getDocsFromServer(collection(c.ref, 'visits'))
    const todas = visitas.docs.map((v) => visitaDe(v.id, v.data()))
    const apagada = todas.find((v) => v.id === rodada.id)
    if (!apagada) continue
    if (casasNoLote >= CASAS_POR_LOTE) { batch = writeBatch(db); lotes.push(batch); casasNoLote = 0 }
    casasNoLote++
    batch.delete(doc(c.ref, 'visits', rodada.id))
    if (apagada.ciclo === cartao.ciclo) {
      const anterior = ultimaVisitaDoCiclo(todas.filter((v) => v.id !== rodada.id), cartao.ciclo)
      const casa = casaDe(c.id, quadra.id, c.data())
      if (!casa.naoVisitar) batch.update(c.ref, {
        status: anterior?.status ?? 'pendente',
        ultimaVisitaEm: anterior ? paraTimestamp(anterior.em) : deleteField(),
        ultimoPor: anterior ? anterior.porNome : deleteField(),
      })
    }
  }
  lotes[lotes.length - 1].delete(doc(quadraRef, 'rodadas', rodada.id))
  for (const l of lotes) await l.commit()
  // o resumo dos relatórios guarda o resultado desta volta: sai, para ser remontado na próxima atualização
  await deleteDoc(doc(db, 'relatorios', cartao.id))
  // os contadores da quadra e do cartão dependem do status das casas: refaz tudo do servidor
  await recalcularContadores(cartao.id)
}
