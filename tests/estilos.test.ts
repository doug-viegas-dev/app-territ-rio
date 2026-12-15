import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

const css = readFileSync('src/app/styles.css', 'utf8')

test('a altura do select dos relatórios não muda o das outras telas', () => {
  const seletores = [...css.matchAll(/([^{}]*select\.entrada[^{}]*)\{/g)].map((m) => m[1].trim().split('\n').pop())
  expect(seletores).toEqual(['.rel select.entrada'])
})
