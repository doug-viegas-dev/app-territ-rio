import { collection, collectionGroup, deleteDoc, doc, getDocsFromServer, query, setDoc, where, type QueryDocumentSnapshot } from 'firebase/firestore'
import type { ResumoCartao } from '@/domain/relatorio'
import { juntarVisitas, lerDados, montarDados, planoDeLeitura, type VisitaDaCasa } from '@/domain/relatorioResumo'
import { db } from './app'
import * as demo from '@/demo/banco'
import { demoAtivo } from '@/demo/modo'
import { ouvirComCache } from './cache'
import { cartaoDe, casaDe, paraMs, paraTimestamp, quadraDe, visitaDe } from './converters'

type Usuario = { uid: string; nome: string }
export type Relatorio = { resumos: ResumoCartao[]; atualizado?: { em: number; porNome: string } }

const META = '_meta'
/** Registros feitos sem internet chegam depois, com a hora antiga: relê uma semana antes da marca. */
const MARGEM = 7 * 24 * 60 * 60 * 1000

type Documento = { id: string; data: () => Record<string, unknown> }

function separar(docs: Documento[]) {
  const meta = docs.find((d) => d.id === META)?.data()
  const resumos: ResumoCartao[] = []
  const textos = new Map<string, string>()
  for (const d of docs) {
    if (d.id === META) continue
    const x = d.data()
    const dados = lerDados(x.dados)
    if (!dados) continue // ilegível: é como se não existisse
    textos.set(d.id, x.dados as string)
    resumos.push({ cartaoId: d.id, atualizadoEm: paraMs(x.atualizadoEm) ?? 0, cartaoAtualizadoEm: Number(x.cartaoAtualizadoEm ?? -1), dados })
  }
  return { meta, resumos, textos }
}

export function observarRelatorio(cb: (r: Relatorio, semDados?: boolean) => void, onErro?: (e: Error) => void): () => void {
  if (demoAtivo()) return demo.observarRelatorio(cb)
  return ouvirComCache('relatorios', collection(db, 'relatorios'), (snap) => {
    const { meta, resumos } = separar(snap.docs)
    const em = paraMs(meta?.atualizadoEm)
    cb({ resumos, ...(em !== undefined && { atualizado: { em, porNome: String(meta?.porNome ?? '') } }) }, snap.empty && snap.metadata.fromCache)
  }, onErro)
}

/** `cards/{c}/blocks/{b}/houses/{h}/visits/{v}`; qualquer outra coleção "visits" fica de fora. */
function caminhoDaVisita(d: QueryDocumentSnapshot): { cartaoId: string; casaId: string } | null {
  const p = d.ref.path.split('/')
  return p.length === 8 && p[0] === 'cards' && p[2] === 'blocks' && p[4] === 'houses' && p[6] === 'visits' ? { cartaoId: p[1], casaId: p[5] } : null
}

async function visitasDesde(marca: number): Promise<Map<string, VisitaDaCasa[]>> {
  const snap = await getDocsFromServer(query(collectionGroup(db, 'visits'), where('em', '>=', paraTimestamp(marca - MARGEM))))
  const porCartao = new Map<string, VisitaDaCasa[]>()
  for (const d of snap.docs) {
    const c = caminhoDaVisita(d)
    if (!c) continue
    const lista = porCartao.get(c.cartaoId) ?? []
    lista.push({ casaId: c.casaId, visita: visitaDe(d.id, d.data()) })
    porCartao.set(c.cartaoId, lista)
  }
  return porCartao
}

/** `visitas`: as novas, já consultadas. Sem elas, o cartão é lido por completo, casa por casa. */
async function lerCartao(cartaoId: string, visitas?: VisitaDaCasa[]) {
  const blocos = await getDocsFromServer(collection(db, 'cards', cartaoId, 'blocks'))
  const porBloco = await Promise.all(blocos.docs.map(async (b) => ({ bloco: b, casas: (await getDocsFromServer(collection(b.ref, 'houses'))).docs })))
  const quadras = blocos.docs.map((b) => quadraDe(b.id, b.data()))
  const casas = porBloco.flatMap(({ bloco, casas }) => casas.map((c) => casaDe(c.id, bloco.id, c.data())))
  const todas = visitas ?? (await Promise.all(porBloco.flatMap(({ casas }) => casas.map(async (c) =>
    (await getDocsFromServer(collection(c.ref, 'visits'))).docs.map((v) => ({ casaId: c.id, visita: visitaDe(v.id, v.data()) })))))).flat()
  return { quadras, casas, visitas: todas }
}

/**
 * Administrador, com internet: relê só o que mudou desde a última vez. A marca das visitas só avança depois de todos os resumos gravados,
 * então uma falha no meio é refeita na próxima. `tudo` remonta o território inteiro.
 */
export async function atualizarRelatorio(usuario: Usuario, op: { tudo?: boolean } = {}): Promise<void> {
  if (demoAtivo()) return demo.atualizarRelatorio(usuario)
  const inicio = Date.now()
  const [cartoesSnap, salvosSnap] = await Promise.all([getDocsFromServer(collection(db, 'cards')), getDocsFromServer(collection(db, 'relatorios'))])
  const cartoes = cartoesSnap.docs.map((d) => cartaoDe(d.id, d.data()))
  const { meta, resumos, textos } = separar(salvosSnap.docs)
  const plano = planoDeLeitura(cartoes, resumos)
  const completos = new Set(op.tudo ? cartoes.map((c) => c.id) : plano.completos)
  const reler = new Set(op.tudo ? [] : plano.reler)
  const marca = paraMs(meta?.marcaVisitas)
  // sem marca não há de onde continuar: os cartões a reler são lidos por completo
  if (marca === undefined) for (const id of reler) { reler.delete(id); completos.add(id) }
  const novas = reler.size && marca !== undefined ? await visitasDesde(marca) : new Map<string, VisitaDaCasa[]>()
  const anteriores = new Map(resumos.map((r) => [r.cartaoId, r]))

  const gravacoes = cartoes.filter((c) => completos.has(c.id) || reler.has(c.id)).map(async (c) => {
    const completo = completos.has(c.id)
    const anterior = anteriores.get(c.id)
    const lido = await lerCartao(c.id, completo ? undefined : (novas.get(c.id) ?? []))
    const texto = JSON.stringify(juntarVisitas(montarDados(lido.quadras, lido.casas, completo ? undefined : anterior?.dados), lido.visitas, inicio))
    if (anterior && anterior.cartaoAtualizadoEm === c.atualizadoEm && textos.get(c.id) === texto) return
    await setDoc(doc(db, 'relatorios', c.id), { atualizadoEm: paraTimestamp(inicio), cartaoAtualizadoEm: c.atualizadoEm, dados: texto })
  })
  await Promise.all([...gravacoes, ...plano.apagar.map((id) => deleteDoc(doc(db, 'relatorios', id)))])
  await setDoc(doc(db, 'relatorios', META), { marcaVisitas: paraTimestamp(inicio), atualizadoEm: paraTimestamp(inicio), porNome: usuario.nome })
}
