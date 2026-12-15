import { expect, test, type Page } from '@playwright/test'
import {
  ADMIN,
  CARTAO_ABERTO,
  CARTAO_FECHADO,
  CARTAO_QUASE,
  DESCONHECIDO,
  PUBLICADOR,
  lerColecao,
  lerDoc,
  limparTudo,
  semear,
} from './seed'

type Pessoa = { email: string; nome: string }

/** Entra pelo popup do emulador de Auth (o app só tem "Entrar com Google"). */
async function entrar(page: Page, pessoa: Pessoa) {
  page.on('pageerror', (e) => console.log(`[erro na página] ${e.message}`))
  await page.goto('/')
  const [popup] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('button', { name: 'Entrar com Google' }).click(),
  ])
  const novaConta = popup.locator('#add-account-button')
  const email = popup.locator('#email-input')
  // Sem contas, o widget já abre o formulário; com contas, mostra a lista com "adicionar".
  // A tela troca de uma para outra enquanto carrega, então tenta de novo até o formulário aparecer.
  await expect(async () => {
    if (!(await email.isVisible()) && (await novaConta.isVisible())) await novaConta.click()
    await expect(email).toBeVisible({ timeout: 1_000 })
  }).toPass({ timeout: 15_000 })
  await email.fill(pessoa.email)
  await popup.locator('#display-name-input').fill(pessoa.nome)
  const fechou = popup.waitForEvent('close')
  await popup.locator('#sign-in').click()
  await fechou
  await expect(page.getByRole('button', { name: /Entrando|Entrar com Google/ })).toBeHidden()
}

/** As ruas da quadra começam recolhidas: abre a rua antes de mexer nas casas dela. */
async function abrirRua(page: Page, rua: string) {
  const titulo = page.getByRole('button', { name: new RegExp(rua) })
  if ((await titulo.getAttribute('aria-expanded')) !== 'true') await titulo.click()
  await expect(titulo).toHaveAttribute('aria-expanded', 'true')
}

const caminhoCasas = (cartao: string, quadra = 'q1') => `cards/${cartao}/blocks/${quadra}/houses`

test.beforeEach(async () => {
  await limparTudo()
  await semear()
})

test('(a) publicador registra visita e cadastra casa offline; ao voltar, tudo chega ao Firestore', async ({ page, context }) => {
  await entrar(page, PUBLICADOR)
  await page.getByRole('link', { name: /Centro/ }).click()
  await page.getByRole('link', { name: /Quadra A/ }).click()
  await abrirRua(page, 'Rua das Flores')
  await expect(page.getByRole('button', { name: /^10/ })).toBeVisible()

  await context.setOffline(true)
  await expect(page.getByText('Sem internet').first()).toBeVisible()

  await page.getByRole('button', { name: 'Conversado' }).click()
  await expect(page.getByText('0 de 3 resolvidas')).toBeHidden()
  await expect(page.getByText('1 de 3 resolvidas')).toBeVisible()

  await page.getByRole('button', { name: 'Sem número' }).click()
  await page.getByLabel('Descrição curta').fill('portão azul')
  await page.getByRole('button', { name: 'Adicionar', exact: true }).click()
  await page.getByRole('tab', { name: 'Todas' }).click()
  await expect(page.getByRole('button', { name: /^portão azul/ })).toBeVisible()
  await expect(page.getByText('1 de 4 resolvidas')).toBeVisible()

  await context.setOffline(false)

  await expect.poll(async () => (await lerDoc(`cards/${CARTAO_ABERTO}`))?.totalCasas, { timeout: 30_000 }).toBe(4)
  const cartao = await lerDoc(`cards/${CARTAO_ABERTO}`)
  expect(cartao?.resolvidas).toBe(1)
  expect(cartao?.estado).toBe('aberto')

  const visitas = await lerColecao(`${caminhoCasas(CARTAO_ABERTO)}/h10/visits`)
  expect(visitas).toHaveLength(1)
  expect(visitas[0]).toMatchObject({ status: 'falado', porNome: PUBLICADOR.nome, ciclo: 1, rodada: 1 })
  expect(await lerDoc(`cards/${CARTAO_ABERTO}/blocks/q1`)).toMatchObject({ totalCasas: 4, faltam: 3, rodadasTotal: 1 })
  expect((await lerDoc(`${caminhoCasas(CARTAO_ABERTO)}/h10`))?.status).toBe('falado')

  const casas = await lerColecao(caminhoCasas(CARTAO_ABERTO))
  const nova = casas.find((c) => c.descricao === 'portão azul')
  expect(nova).toBeDefined()
  expect(nova?.numero).toBeUndefined()
  expect(nova?.status).toBe('pendente')
})

test('(b) registrar a última casa pendente não fecha o cartão', async ({ page }) => {
  await entrar(page, PUBLICADOR)
  await page.getByRole('link', { name: /Jardim/ }).click()
  await page.getByRole('link', { name: /Quadra B/ }).click()
  await page.getByRole('button', { name: 'Abrir volta' }).click()
  await expect(page.getByText(`aberta por ${PUBLICADOR.nome}`)).toBeVisible()
  await page.getByRole('button', { name: 'Conversado' }).click()

  await expect.poll(async () => (await lerDoc(`cards/${CARTAO_QUASE}`))?.resolvidas).toBe(2)
  const cartao = await lerDoc(`cards/${CARTAO_QUASE}`)
  expect(cartao).toMatchObject({ estado: 'aberto', totalCasas: 2, ciclo: 1 })
  expect((await lerDoc(`cards/${CARTAO_QUASE}/blocks/q1`))?.faltam).toBe(0)
  const eventos = await lerColecao(`cards/${CARTAO_QUASE}/eventos`)
  expect(eventos.filter((e) => e.tipo === 'fechado' && e.motivo !== 'criacao')).toHaveLength(0)
  const visitas = await lerColecao(`${caminhoCasas(CARTAO_QUASE)}/h2/visits`)
  expect(visitas).toHaveLength(1)
  expect(visitas[0]).toMatchObject({ status: 'falado', porNome: PUBLICADOR.nome, ciclo: 1, rodada: 2 })

  await page.goto('/')
  await expect(page.getByRole('link', { name: /Jardim/ })).not.toContainText('Fechado')
})

test('(c) admin fecha e reinicia o território: casas voltam a pendente, mantêm a marca "Não visitar", e o cartão fica fechado', async ({ page }) => {
  await entrar(page, ADMIN)
  await page.getByRole('link', { name: 'Administração' }).click()
  await page.getByRole('tab', { name: 'Cartões' }).click()
  await page.getByRole('link', { name: /Cartão 3 ·/ }).click()
  await page.getByText('Manutenção', { exact: true }).click()
  await page.getByRole('button', { name: 'Fechar e reiniciar', exact: true }).click()
  const dialogo = page.getByRole('alertdialog')
  await dialogo.getByRole('checkbox', { name: /volta ao início/ }).click()
  const confirmar = dialogo.getByRole('button', { name: 'Fechar e reiniciar' })
  await expect(confirmar).not.toHaveAttribute('aria-disabled', 'true')
  await confirmar.click()

  await expect.poll(async () => (await lerDoc(`cards/${CARTAO_FECHADO}`))?.ciclo).toBe(3)
  const casas = Object.fromEntries((await lerColecao(caminhoCasas(CARTAO_FECHADO))).map((c) => [c._id, c.status]))
  expect(casas).toEqual({ h1: 'pendente', h2: 'pendente', h3: 'pendente', h4: 'pendente' })
  expect((await lerColecao(caminhoCasas(CARTAO_FECHADO))).find((c) => c._id === 'h3')).toMatchObject({ status: 'pendente', naoVisitar: true })
  expect(await lerDoc(`cards/${CARTAO_FECHADO}`)).toMatchObject({ estado: 'fechado', resolvidas: 0, totalCasas: 3, ciclo: 3 })
  expect((await lerDoc(`cards/${CARTAO_FECHADO}/blocks/q1`))?.faltam).toBe(3)
  const eventos = await lerColecao(`cards/${CARTAO_FECHADO}/eventos`)
  expect(eventos.filter((e) => e.motivo === 'fechamento_reinicio')).toHaveLength(1)
})

test('(d) quem não está em members vê "Aguardando liberação" e não lê dados', async ({ page }) => {
  await entrar(page, DESCONHECIDO)
  await expect(page.getByRole('heading', { name: 'Aguardando liberação' })).toBeVisible()
  await expect(page.getByText(DESCONHECIDO.email)).toBeVisible()
  await expect(page.getByText('Centro')).toBeHidden()
})

test('(e) cartão fechado trava o publicador; admin abre e o histórico registra quem abriu', async ({ browser }) => {
  const publicador = await browser.newPage()
  await entrar(publicador, PUBLICADOR)
  await publicador.getByRole('link', { name: /Vila/ }).click()
  await expect(publicador.getByText(/Peça a um administrador/)).toBeVisible()
  await expect(publicador.getByRole('button', { name: 'Abrir cartão' })).toHaveCount(0)
  await publicador.getByRole('link', { name: /Quadra C/ }).click()
  await expect(publicador.getByText(/Só um administrador pode abrir o cartão/)).toBeVisible()
  const botoes = publicador.getByRole('region', { name: 'Registrar visita' }).getByRole('button')
  await expect(botoes).toHaveCount(4)
  for (const b of await botoes.all()) await expect(b).toHaveAttribute('aria-disabled', 'true')
  await abrirRua(publicador, 'Rua das Pedras')
  await expect(publicador.getByRole('button', { name: 'Adicionar', exact: true })).toHaveCount(0)
  await expect(publicador.getByRole('button', { name: 'Nova rua' })).toHaveCount(0)
  await publicador.close()

  const admin = await browser.newPage()
  await entrar(admin, ADMIN)
  await admin.getByRole('link', { name: /Vila/ }).click()
  await admin.getByRole('button', { name: 'Abrir cartão' }).click()
  await admin.getByRole('dialog', { name: 'Abrir cartão' }).getByRole('button', { name: 'Abrir cartão' }).click()
  await expect(admin.getByText(`Aberto por ${ADMIN.nome}`)).toBeVisible()

  await admin.goto(`/admin/cartao/${CARTAO_FECHADO}/historico`)
  const lista = admin.getByRole('list', { name: 'Aberturas e fechamentos do cartão' })
  await expect(lista.getByText('Aberto agora', { exact: true })).toBeVisible()
  await expect(lista.getByText('Abriu', { exact: true })).toBeVisible()
  await expect(lista.getByText(ADMIN.nome)).toBeVisible()
  await admin.close()
})

test('(f) publicador cria uma rua nova pelo chip "Nova rua" e cadastra uma casa nela', async ({ page }) => {
  await entrar(page, PUBLICADOR)
  await page.getByRole('link', { name: /Centro/ }).click()
  await page.getByRole('link', { name: /Quadra A/ }).click()
  await page.getByRole('button', { name: 'Nova rua' }).click()
  await page.getByLabel('Nome da rua').fill('Rua das Palmeiras')
  await page.getByRole('button', { name: 'Adicionar rua' }).click()
  await abrirRua(page, 'Rua das Palmeiras')
  await page.getByLabel('Número', { exact: true }).fill('77')
  await page.getByRole('button', { name: 'Adicionar', exact: true }).click()

  await expect.poll(async () => (await lerDoc(`cards/${CARTAO_ABERTO}/blocks/q1`))?.ruas).toContain('Rua das Palmeiras')
  await expect.poll(async () => (await lerColecao(caminhoCasas(CARTAO_ABERTO))).some((c) => c.rua === 'Rua das Palmeiras' && c.numero === '77')).toBe(true)
  expect((await lerDoc(`cards/${CARTAO_ABERTO}/blocks/q1`))?.ruas).toEqual(['Rua das Flores', 'Rua do Sol', 'Rua das Palmeiras'])
})

test('fluxo: abrir volta, cadastrar casa já falada, encerrar volta, ver no Histórico', async ({ browser }) => {
  const publicador = await browser.newPage()
  await entrar(publicador, PUBLICADOR)
  await publicador.getByRole('link', { name: /Jardim/ }).click()
  await publicador.getByRole('link', { name: /Quadra B/ }).click()
  await expect(publicador.getByText('Nenhuma volta aberta')).toBeVisible()
  await publicador.getByRole('button', { name: 'Abrir volta' }).click()
  await expect(publicador.getByText(`aberta por ${PUBLICADOR.nome}`)).toBeVisible()

  await abrirRua(publicador, 'Rua das Acácias')
  await publicador.getByRole('button', { name: 'Mais opções' }).click()
  await publicador.getByRole('radio', { name: 'Conversado' }).click()
  await publicador.getByRole('dialog', { name: 'Nova casa' }).getByLabel(/Número/).fill('3')
  await publicador.getByRole('button', { name: 'Salvar', exact: true }).click()
  await expect(publicador.getByRole('dialog', { name: 'Nova casa' })).toBeHidden()

  await expect.poll(async () => (await lerDoc(`cards/${CARTAO_QUASE}`))?.totalCasas).toBe(3)
  expect(await lerDoc(`cards/${CARTAO_QUASE}`)).toMatchObject({ resolvidas: 2, estado: 'aberto' })
  expect(await lerDoc(`cards/${CARTAO_QUASE}/blocks/q1`)).toMatchObject({ totalCasas: 3, faltam: 1, rodadasTotal: 2 })
  const casas = await lerColecao(caminhoCasas(CARTAO_QUASE))
  const nova = casas.find((c) => c.numero === '3')
  expect(nova?.status).toBe('falado')
  const visitas = await lerColecao(`${caminhoCasas(CARTAO_QUASE)}/${nova?._id}/visits`)
  expect(visitas).toHaveLength(1)
  expect(visitas[0]).toMatchObject({ status: 'falado', porNome: PUBLICADOR.nome, ciclo: 1, rodada: 2 })

  await publicador.getByRole('button', { name: 'Encerrar volta' }).click()
  await expect(publicador.getByText('Nenhuma volta aberta')).toBeVisible()
  await expect.poll(async () => (await lerDoc(`cards/${CARTAO_QUASE}/blocks/q1`))?.rodadaAtual).toBeUndefined()
  const rodadas = await lerColecao(`cards/${CARTAO_QUASE}/blocks/q1/rodadas`)
  expect(rodadas.find((r) => r.numero === 2)).toMatchObject({ abertaPorNome: PUBLICADOR.nome, encerradaPorNome: PUBLICADOR.nome })
  await publicador.close()

  const admin = await browser.newPage()
  await entrar(admin, ADMIN)
  await admin.getByRole('link', { name: 'Administração' }).click()
  await admin.getByRole('tab', { name: 'Histórico' }).click()
  const geral = admin.getByRole('list', { name: 'Eventos de todos os cartões' })
  await expect(geral.getByText(`${PUBLICADOR.nome} abriu a volta 2 da Quadra B`, { exact: true })).toBeVisible()
  await expect(geral.getByText(`${PUBLICADOR.nome} encerrou a volta 2 da Quadra B`, { exact: true })).toBeVisible()

  await admin.goto(`/admin/cartao/${CARTAO_QUASE}/historico`)
  const porQuadra = admin.getByRole('region', { name: 'Voltas por quadra' })
  await expect(porQuadra.getByText('Volta 2')).toBeVisible()
  await expect(porQuadra.getByText(/encerrada por Paulo Publicador/).first()).toBeVisible()
  await admin.close()
})

test('fluxo: fechar e reiniciar deixa o cartão fechado e aparece no Histórico', async ({ page }) => {
  await entrar(page, ADMIN)

  // Com uma volta aberta em qualquer quadra, não dá para fechar.
  await page.goto(`/admin/cartao/${CARTAO_ABERTO}`)
  await page.getByText('Manutenção', { exact: true }).click()
  const reiniciar = page.getByRole('button', { name: 'Fechar e reiniciar', exact: true })
  await expect(reiniciar).toHaveAttribute('aria-disabled', 'true')
  await expect(page.getByText('Encerre as voltas abertas antes de fechar.').first()).toBeVisible()

  await page.goto(`/admin/cartao/${CARTAO_QUASE}`)
  await page.getByText('Manutenção', { exact: true }).click()
  await expect(reiniciar).not.toHaveAttribute('aria-disabled', 'true')
  await reiniciar.click()
  const dialogo = page.getByRole('alertdialog')
  await dialogo.getByRole('checkbox', { name: /volta ao início/ }).click()
  const confirmar = dialogo.getByRole('button', { name: 'Fechar e reiniciar' })
  await expect(confirmar).not.toHaveAttribute('aria-disabled', 'true')
  await confirmar.click()

  await expect.poll(async () => (await lerDoc(`cards/${CARTAO_QUASE}`))?.estado).toBe('fechado')
  expect(await lerDoc(`cards/${CARTAO_QUASE}`)).toMatchObject({ ciclo: 2, resolvidas: 0, totalCasas: 2 })
  const casas = Object.fromEntries((await lerColecao(caminhoCasas(CARTAO_QUASE))).map((c) => [c._id, c.status]))
  expect(casas).toEqual({ h1: 'pendente', h2: 'pendente' })
  expect((await lerDoc(`cards/${CARTAO_QUASE}/blocks/q1`))?.faltam).toBe(2)
  await expect(page.getByText(/Fechado · 0 de 2 casas/)).toBeVisible()

  await page.goto(`/admin/cartao/${CARTAO_QUASE}/historico`)
  const lista = page.getByRole('list', { name: 'Aberturas e fechamentos do cartão' })
  await expect(lista.getByText(`${ADMIN.nome} · fechou ao reiniciar o território`, { exact: true })).toBeVisible()
})
