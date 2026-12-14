import { useEffect, useRef, useState } from 'react'
import { useOutletContext, useSearchParams } from 'react-router-dom'
import { useFalhaDeLeitura } from '@/app/useFalhaDeLeitura'
import type { Periodo, ResumoCartao } from '@/domain/relatorio'
import type { Cartao } from '@/domain/types'
import { useSessao } from '@/features/auth/AuthProvider'
import { atualizarRelatorio, observarRelatorio, type Relatorio } from '@/firebase/relatorios'

export type ContextoRelatorio = {
  resumos: ResumoCartao[]
  cartoes: Cartao[]
  periodo: Periodo
  setPeriodo: (p: Periodo) => void
  /** Instante em que os relatórios foram abertos: base dos períodos e dos 2 anos. */
  agora: number
  atualizado?: Relatorio['atualizado']
  atualizando: boolean
  falhou: boolean
  atualizar: (op: { tudo: boolean }) => void
}

export const useContextoRelatorio = (): ContextoRelatorio => useOutletContext<ContextoRelatorio>()

/** `null` enquanto carrega. `semDados`: nada guardado neste aparelho e o servidor ainda não respondeu. */
export function useRelatorio(): (Relatorio & { semDados: boolean }) | null {
  const [relatorio, setRelatorio] = useState<(Relatorio & { semDados: boolean }) | null>(null)
  const falhar = useFalhaDeLeitura()
  useEffect(() => observarRelatorio((r, semDados) => setRelatorio({ ...r, semDados: semDados === true }), falhar), [falhar])
  return relatorio
}

/** Uma atualização por vez: o `ref` segura o segundo toque antes mesmo de o botão ficar desativado. */
export function useAtualizacao(): Pick<ContextoRelatorio, 'atualizando' | 'falhou' | 'atualizar'> {
  const { usuario, membro } = useSessao()
  const [atualizando, setAtualizando] = useState(false)
  const [falhou, setFalhou] = useState(false)
  const emAndamento = useRef(false)

  function atualizar({ tudo }: { tudo: boolean }) {
    if (emAndamento.current || !usuario) return
    emAndamento.current = true
    setAtualizando(true)
    setFalhou(false)
    atualizarRelatorio({ uid: usuario.uid, nome: membro?.nome ?? usuario.nome }, { tudo })
      .catch(() => setFalhou(true))
      .finally(() => {
        emAndamento.current = false
        setAtualizando(false)
      })
  }
  return { atualizando, falhou, atualizar }
}

/** O cartão escolhido fica no endereço (`?cartao=`), para voltar de uma casa sem perder o filtro. */
export function useFiltroCartao(cartoes: Cartao[]): [string | undefined, (id: string) => void] {
  const [params, setParams] = useSearchParams()
  const pedido = params.get('cartao')
  const cartaoId = cartoes.find((c) => c.id === pedido)?.id
  return [cartaoId, (id) => setParams(id ? { cartao: id } : {}, { replace: true })]
}
