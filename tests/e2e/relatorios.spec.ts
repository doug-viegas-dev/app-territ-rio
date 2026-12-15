import { expect, test, type Page } from '@playwright/test'
import { ADMIN, PUBLICADOR, lerColecao, limparTudo, semear } from './seed'

type Pessoa = { email: string; nome: string }

/** Mesmo fluxo de entrada do offline.spec.ts (popup do emulador de Auth). */
async function entrar(page: Page, pessoa: Pessoa) {
  page.on('pageerror', (e) => console.log(`[erro na página] ${e.message}`))
  await page.goto('/')
  const [popup] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('button', { name: 'Entrar com Google' }).click(),
  ])
  const novaConta = popup.locator('#add-account-button')
  const email = popup.locator('#email-input')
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

test.beforeEach(async () => {
  await limparTudo()
  await semear()
})

test('administrador monta o relatório, atualiza de novo e vê as casas sem conversa', async ({ page }) => {
  await entrar(page, ADMIN)
  await page.getByRole('link', { name: 'Administração' }).click()
  await page.getByRole('link', { name: /Relatórios/ }).click()
  await expect(page.getByText(/Ainda não há relatório/)).toBeVisible()

  await page.getByRole('button', { name: 'Atualizar' }).click()
  await expect(page.getByText(/Atualizado em/)).toBeVisible()
  const resumos = await lerColecao('relatorios')
  expect(resumos.map((r) => r._id).sort()).toEqual(['_meta', 'c-aberto', 'c-fechado', 'c-quase'])

  // a segunda vez usa a consulta de grupo das visitas (há volta aberta para reler)
  const marca = resumos.find((r) => r._id === '_meta')?.marcaVisitas
  await page.getByRole('button', { name: 'Atualizar' }).click()
  await expect.poll(async () => (await lerColecao('relatorios')).find((r) => r._id === '_meta')?.marcaVisitas).not.toBe(marca)
  await expect(page.getByText(/Não foi possível atualizar/)).toBeHidden()

  await page.getByRole('link', { name: /Casas sem nenhuma conversa/ }).click()
  await expect(page.getByRole('list', { name: 'Nunca conversadas' })).toContainText('Rua das Flores, 10')
})

test('publicador não abre os relatórios', async ({ page }) => {
  await entrar(page, PUBLICADOR)
  await page.goto('/admin/relatorios')
  await expect(page.getByRole('heading', { name: 'Só para administradores' })).toBeVisible()
})
