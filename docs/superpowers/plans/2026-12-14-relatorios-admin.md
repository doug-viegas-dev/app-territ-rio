# Relatórios para administradores: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Relatórios só para administradores (celular e computador) com melhores horários, cartões que mais e menos atendem e casas sem conversa, gastando poucas leituras; e o resultado de uma volta aberta fora do histórico da casa.

**Architecture:** Cálculos em funções puras (`src/domain/`). Um resumo por cartão na coleção `relatorios`, atualizado por botão com leitura incremental das visitas. As telas leem só o resumo e calculam no aparelho.

**Tech Stack:** React 18, react-router 7, Firebase 12 (Firestore), Vitest, Testing Library, Playwright, CSS próprio em `src/app/styles.css`.

**Spec:** `docs/superpowers/specs/2026-12-14-relatorios-admin-design.md`

## Global Constraints

- Português do Brasil, tom calmo e curto, sem gíria e sem exclamações. Status com cor + forma + nome.
- Alvos de toque de 48px ou mais, texto de 16px ou mais, contraste AA, tema claro e escuro (usar as variáveis CSS existentes). Âmbar só como fundo. Fonte 400, 500 e 600, nunca 700.
- Acesso ao SDK do Firebase só em `src/firebase/` (`tests/arquitetura.test.ts`). Regras de negócio puras em `src/domain/`.
- Nenhum nome de publicador nos relatórios nem no resumo salvo (só em `_meta.porNome`, quem atualizou).
- Atendeu: `falado` e `estudo` (antigo). Não atendeu: `sem_resposta`, `nao_em_casa`, `carta`. Outros não contam.
- Manhã: hora < 12. Tarde: 12 a 17. Noite: 18 em diante. Hora local do aparelho.
- Menos de 10 resultados: "Poucos dados", fora de melhor e pior. Empate: ganha o de mais registros.
- Casas "Não visitar" fora de tudo. Casas com Estudo contam nas taxas, fora das listas de casas.
- Só voltas encerradas. Histórico de 2 anos (`aindaNoHistorico` / `vencimentoDoRegistro`).
- Período: `3 meses`, `12 meses` (padrão), `Tudo`. Vale para as taxas, não para as listas de casas.
- Largura de 920px ou mais: só `/admin/relatorios*` ocupa a janela (máximo 1100px).
- Não mudar: forma de gravar visitas, aba Trabalho, abrir e fechar cartão.
- Commits terminam com `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.

## Review Focus

1. Atualização que falha no meio (rede cai): o resumo anterior continua e `marcaVisitas` não avança (Tarefa 4).
2. Toque repetido em Atualizar: uma atualização só, botão desativado enquanto roda (Tarefa 5).
3. Território sem nenhuma volta encerrada, ou período sem registros: "Nenhum registro neste período.", nunca `NaN%` (Tarefas 2 e 5).
4. Resumo salvo com `dados` ilegível: tratado como inexistente e remontado (Tarefa 4).
5. Casa sem número, só com descrição, nas listas: aparece a descrição (Tarefa 7).

## Arquivos

| Arquivo | Papel |
|---|---|
| `src/domain/relatorio.ts` | Taxas, períodos, turnos, rankings, listas de casas |
| `src/domain/relatorioResumo.ts` | Montar e juntar o resumo; decidir o que reler |
| `src/firebase/relatorios.ts` | Ler o resumo e atualizar |
| `src/features/relatorios/` | Telas |
| `firestore.rules`, `firestore.indexes.json` | Permissão e índice |

---

### Task 1: Histórico esconde o resultado da volta aberta

**Files:**
- Modify: `src/features/houses/CasaPage.tsx`, `src/demo/banco.ts` (semente)
- Test: `src/features/houses/CasaPage.test.tsx`, `src/demo/banco.test.ts`

**Interfaces:**
- Consumes: `Quadra.rodadaAtual.id`; o id da visita com resultado é o id da volta.
- Produces: na demonstração, visitas semeadas com volta usam o id da volta.

- [ ] **Step 1: Write the failing tests** em `CasaPage.test.tsx` (a fixture `quadra` tem volta aberta `r2`):

```tsx
it('não mostra no histórico o resultado da volta aberta', () => {
  preparar(casaComNumero, { visitas: [
    { id: 'r2', status: 'nao_em_casa', em: Date.now(), porUid: 'u1', porNome: 'Maria S.', ciclo: 2, rodada: 2 },
    { id: 'r1', status: 'falado', em: Date.now() - 86_400_000, porUid: 'u8', porNome: 'Ana P.', ciclo: 2, rodada: 1 },
  ] })
  renderPagina()
  expect(screen.getAllByRole('listitem')).toHaveLength(1)
  expect(screen.queryByText(/Volta 2/)).toBeNull()
})
it('mostra o resultado depois de encerrada a volta', () => {
  // mesmas visitas, opcoes.quadra = { ...quadra, rodadaAtual: undefined } → 2 itens
})
it('mostra observação mesmo com volta aberta', () => {
  // visitas: [{ id: 'o1', obs: 'voltar à tarde', ... }] → texto visível
})
```

Em `banco.test.ts`: no cartão "13", a casa "14" da volta aberta tem uma visita com `id === quadra.rodadaAtual.id`.

- [ ] **Step 2:** `npx vitest run src/features/houses/CasaPage.test.tsx src/demo/banco.test.ts` → FAIL.
- [ ] **Step 3: Implement.** Em `CasaPage`, passar a `HistoricoVisitas` só `visitas.filter((v) => v.id !== quadra?.rodadaAtual?.id)`. Na semente, `casa()` usa `e.rodadas[...]` pelo número `extra.rodada` para o id da visita; `rodada()` já é chamada antes das casas no cartão 13. O selo de status no alto da casa e a tela da quadra não mudam.
- [ ] **Step 4:** mesmo comando → PASS.
- [ ] **Step 5: Commit** `feat(casa): histórico só mostra o resultado depois de encerrada a volta`

---

### Task 2: Cálculos dos relatórios

**Files:**
- Create: `src/domain/relatorio.ts`
- Test: `src/domain/relatorio.test.ts`

**Interfaces:**
- Consumes: `Status`, `StatusVisita`, `aindaNoHistorico`.
- Produces:

```ts
export type CasaResumo = { quadraId: string; rua: string; numero?: string; descricao?: string; naoVisitar?: boolean; estudo?: boolean; resultados: Record<string, [em: number, status: StatusVisita]> } // chave: id da volta
export type DadosCartao = { quadras: Record<string, string>; casas: Record<string, CasaResumo>; voltasAbertas: string[] } // quadras: id → rótulo
export type ResumoCartao = { cartaoId: string; atualizadoEm: number; cartaoAtualizadoEm: number; dados: DadosCartao }
export type Periodo = '3m' | '12m' | 'tudo'
export type Turno = 'manha' | 'tarde' | 'noite'
export type Registro = { cartaoId: string; quadraId: string; casaId: string; em: number; atendeu: boolean }
export type Taxa = { atendeu: number; total: number }
export type LinhaCasa = { cartaoId: string; quadraId: string; casaId: string; quadraRotulo: string; rua: string; numero?: string; descricao?: string; ultimaConversa?: number; tentativas: number }
export const MINIMO_DE_REGISTROS = 10
export function atendimento(s: StatusVisita): boolean | null
export function turnoDe(em: number): Turno
export function poucosDados(t: Taxa): boolean
export function registros(resumos: ResumoCartao[], f: { agora: number; periodo: Periodo; cartaoId?: string }): Registro[]
export function porHorario(rs: Registro[]): (Taxa & { dia: number; turno: Turno })[] // dia = Date.getDay()
export function porCartao(rs: Registro[]): (Taxa & { id: string })[] // id = cartaoId
export function porQuadra(rs: Registro[]): (Taxa & { id: string })[] // id = quadraId
export function ordenarPorTaxa<T extends Taxa>(itens: T[]): T[] // menor taxa primeiro; "poucos dados" no fim
export function melhorEPior<T extends Taxa>(itens: T[]): { melhor?: T; pior?: T }
export function casasSemConversa(resumos: ResumoCartao[], agora: number, cartaoId?: string): { nunca: LinhaCasa[]; antigas: LinhaCasa[] }
```

- [ ] **Step 1: Write the failing tests** (datas com `new Date(ano, mês, dia, hora)`):
  - `atendimento`: `falado`, `estudo` → `true`; `sem_resposta`, `nao_em_casa`, `carta` → `false`; `pendente`, `nao_visitar` → `null`.
  - `turnoDe`: 11:59 → `manha`; 12:00 → `tarde`; 17:59 → `tarde`; 18:00 → `noite`.
  - `registros`: exclui o id em `voltasAbertas`, casa `naoVisitar`, registro com mais de 2 anos; inclui casa `estudo`; `3m` exclui registro de 4 meses atrás e `12m` o inclui; `cartaoId` filtra.
  - `registros([])` → `[]`; `porHorario([])` → `[]`; `melhorEPior([])` → `{}`.
  - `melhorEPior`: com `{1/1}`, `{6/10}`, `{2/10}`, `{12/20}` → melhor `12/20` (empate de taxa, mais registros), pior `2/10`. Com um só elegível → `melhor` definido e `pior` `undefined`.
  - `ordenarPorTaxa`: `{5/10}`, `{0/3}`, `{1/10}` → `1/10`, `5/10`, `0/3`.
  - `casasSemConversa`: `nunca` ordenada por `tentativas` decrescente e inclui casa sem nenhum resultado (0 tentativas); `antigas` com a `ultimaConversa` mais velha primeiro; `estudo` e `naoVisitar` fora das duas; resultado de volta aberta não conta como tentativa nem conversa.
- [ ] **Step 2:** `npx vitest run src/domain/relatorio.test.ts` → FAIL.
- [ ] **Step 3: Implement** as funções acima. Períodos por mês de calendário (`setMonth(-3)`, `setMonth(-12)`); `tudo` = 2 anos.
- [ ] **Step 4:** mesmo comando → PASS.
- [ ] **Step 5: Commit** `feat(relatorios): cálculos de horários, cartões e casas sem conversa`

---

### Task 3: Montagem do resumo, regras e índice

**Files:**
- Create: `src/domain/relatorioResumo.ts`, `firestore.indexes.json`
- Modify: `firestore.rules`, `firebase.json`, `package.json` (`deploy:regras`), `README.md`
- Test: `src/domain/relatorioResumo.test.ts`, `tests/rules/firestore.rules.test.ts`

**Interfaces:**
- Consumes: tipos da Tarefa 2; `Quadra`, `Casa`, `Cartao`, `Visita`.
- Produces:

```ts
export type VisitaDaCasa = { casaId: string; visita: Visita }
export function montarDados(quadras: Quadra[], casas: Casa[], anterior?: DadosCartao): DadosCartao
export function juntarVisitas(dados: DadosCartao, visitas: VisitaDaCasa[], agora: number): DadosCartao
export function lerDados(texto: unknown): DadosCartao | null
export function planoDeLeitura(cartoes: Pick<Cartao, 'id' | 'atualizadoEm'>[], resumos: ResumoCartao[]): { completos: string[]; reler: string[]; apagar: string[] }
```

- [ ] **Step 1: Write the failing tests:**
  - `montarDados`: mantém `resultados` das casas que continuam; casa excluída some; casa nova entra com `{}`; `voltasAbertas` vem de `rodadaAtual.id`; copia `naoVisitar` e `estudo`; nenhum campo com nome de pessoa (`JSON.stringify` sem `ultimoPor`).
  - `juntarVisitas`: mesma casa e volta substitui; observação sem status, casa desconhecida e visita vencida são ignoradas; aplicar duas vezes dá o mesmo resultado.
  - `lerDados`: `'{'`, `undefined`, `'[]'` → `null`; JSON de `montarDados` → igual.
  - `planoDeLeitura`: sem resumo → `completos`; `atualizadoEm` diferente → `reler`; igual mas com `voltasAbertas` → `reler`; igual e sem volta aberta → nenhuma lista; resumo de cartão inexistente → `apagar`.
  - Regras: administrador lê e grava `relatorios/c1` e faz `getDocs(collectionGroup(db, 'visits'))`; publicador falha nas duas; publicador continua lendo `cards/c1/blocks/b1/houses/h1/visits`.
- [ ] **Step 2:** `npx vitest run src/domain/relatorioResumo.test.ts` e `npx firebase emulators:exec --only firestore,storage "npx vitest run tests/rules"` → FAIL.
- [ ] **Step 3: Implement.** Regras, dentro de `match /databases/{database}/documents`:

```
match /relatorios/{docId} { allow read, write: if ehAdmin(); }
match /{path=**}/visits/{visitId} { allow read: if ehAdmin(); }
```

`firestore.indexes.json` (o escopo `COLLECTION` é o que o histórico da casa já usa; o `ttl` preserva a política de `docs/ttl-historico.md`):

```json
{ "indexes": [], "fieldOverrides": [
  { "collectionGroup": "visits", "fieldPath": "em", "indexes": [
    { "order": "ASCENDING", "queryScope": "COLLECTION" },
    { "order": "DESCENDING", "queryScope": "COLLECTION" },
    { "order": "ASCENDING", "queryScope": "COLLECTION_GROUP" } ] },
  { "collectionGroup": "visits", "fieldPath": "expiraEm", "ttl": true, "indexes": [
    { "order": "ASCENDING", "queryScope": "COLLECTION" },
    { "order": "DESCENDING", "queryScope": "COLLECTION" } ] }
] }
```

`firebase.json`: `"indexes": "firestore.indexes.json"` em `firestore`. `deploy:regras`: `firestore:rules,firestore:indexes,storage`. No README, anotar que a publicação dos índices é do usuário e que o arquivo liga o TTL de `visits.expiraEm`.
- [ ] **Step 4:** os dois comandos → PASS.
- [ ] **Step 5: Commit** `feat(relatorios): montagem do resumo, permissões e índice`

---

### Task 4: Ler e atualizar o resumo

**Files:**
- Create: `src/firebase/relatorios.ts`
- Modify: `src/demo/banco.ts`, `src/firebase/rodadas.ts` (`excluirRodada`)
- Test: `src/firebase/relatorios.test.ts`, `src/demo/banco.test.ts`

**Interfaces:**
- Consumes: Tarefas 2 e 3; `ouvirComCache`, `casaDe`, `quadraDe`, `visitaDe`, `cartaoDe`, `paraTimestamp`, `demoAtivo`.
- Produces:

```ts
export type Relatorio = { resumos: ResumoCartao[]; atualizado?: { em: number; porNome: string } }
export function observarRelatorio(cb: (r: Relatorio, semDados?: boolean) => void, onErro?: (e: Error) => void): () => void
export function atualizarRelatorio(usuario: { uid: string; nome: string }, op?: { tudo?: boolean }): Promise<void>
```

Documentos: `relatorios/{cartaoId}` = `{ atualizadoEm: Timestamp, cartaoAtualizadoEm: number, dados: string }`; `relatorios/_meta` = `{ marcaVisitas: Timestamp, atualizadoEm: Timestamp, porNome: string }`.

- [ ] **Step 1: Write the failing tests** (mock de `firebase/firestore` e `./app`, no estilo de `members.test.ts`, registrando cada coleção lida):
  - cartão sem mudança e sem volta aberta: nenhuma leitura de `blocks`, `houses` ou `visits` dele, e nenhum `setDoc` do resumo dele;
  - cartão com `atualizadoEm` novo: lê quadras e casas, junta o resultado da consulta de grupo, grava um resumo;
  - a consulta de grupo usa `em >= marcaVisitas - 7 dias`;
  - primeira vez e `{ tudo: true }`: não faz consulta de grupo; lê `visits` de cada casa;
  - `dados` ilegível: o cartão é remontado por completo;
  - `setDoc` de um resumo rejeita → `atualizarRelatorio` rejeita e `_meta` não é gravado;
  - visita com caminho fora de `cards/*/blocks/*/houses/*/visits/*` é ignorada.
  - Em `banco.test.ts`: `observarRelatorio` na demonstração entrega um resumo por cartão, com resultados.
- [ ] **Step 2:** `npx vitest run src/firebase/relatorios.test.ts src/demo/banco.test.ts` → FAIL.
- [ ] **Step 3: Implement.** Ordem em `atualizarRelatorio`: `inicio = Date.now()`; `getDocsFromServer` de `cards` e `relatorios`; `planoDeLeitura` (com `tudo`, todos são completos); consulta de grupo (só se houver `_meta` e não for `tudo`); para cada cartão a ler, `montarDados` + `juntarVisitas`; `setDoc` dos resumos e `deleteDoc` dos órfãos com `Promise.all`; só então `_meta` com `marcaVisitas = inicio`. `observarRelatorio` separa `_meta` dos resumos e ignora os ilegíveis; `semDados` quando vazio e do cache. Demonstração: `observarRelatorio` calcula do estado; `atualizarRelatorio` só muda a hora. `excluirRodada` faz `deleteDoc(doc(db, 'relatorios', cartao.id))` depois dos lotes.
- [ ] **Step 4:** mesmo comando e `npx vitest run tests/arquitetura.test.ts` → PASS.
- [ ] **Step 5: Commit** `feat(relatorios): resumo salvo com atualização incremental`

---

### Task 5: Tela Resumo, rota e entrada

**Files:**
- Create: `src/features/relatorios/RelatoriosLayout.tsx`, `ResumoPage.tsx`, `useRelatorio.ts`, `textos.ts`
- Modify: `src/app/routes.tsx`, `src/app/Layout.tsx`, `src/app/styles.css`, `src/features/admin/AdminPage.tsx`
- Test: `src/features/relatorios/ResumoPage.test.tsx`, `src/features/admin/AdminPage.test.tsx`

**Interfaces:**
- Consumes: `observarRelatorio`, `atualizarRelatorio`, `useCartoes`, `useOnline`, `useSessao`, funções da Tarefa 2.
- Produces:

```ts
export type ContextoRelatorio = { resumos: ResumoCartao[]; cartoes: Cartao[]; periodo: Periodo; setPeriodo: (p: Periodo) => void } // via <Outlet context>
export const useContextoRelatorio: () => ContextoRelatorio
export const textoTaxa: (t: Taxa) => string        // "31 de 50 atenderam"
export const nomeHorario: (dia: number, turno: Turno) => string // "Sábado de manhã", "Terça à tarde", "Quarta à noite"
export const nomeCartao: (cartoes: Cartao[], id: string) => string // "Cartão 7 · Centro"
```

Rotas: `admin/relatorios` (layout, `RequerMembro papel="admin"`) com índice `ResumoPage`; as filhas `horarios`, `cartoes`, `cartoes/:cartaoId`, `casas` entram nas Tarefas 6 e 7.

Textos: título "Relatórios"; botões "Atualizar", "Recalcular tudo" (link discreto no fim); "Atualizado em {dd/mm} às {hh:mm}"; períodos "3 meses", "12 meses", "Tudo"; blocos "Melhor horário", "Horário mais fraco", "Cartão que mais atende", "Cartão mais difícil", "Casas sem nenhuma conversa" (valor "{n} casas"); "Poucos dados"; "Nenhum registro neste período."; "Ainda não há relatório. Atualize para montar o primeiro. Na primeira vez demora um pouco mais."; "Não foi possível atualizar. Confira a conexão e tente de novo."; "Sem internet. Mostrando o último resumo."

- [ ] **Step 1: Write the failing tests** (mock de `@/firebase/relatorios` e `@/firebase/cards`): mostra os cinco blocos com os valores de um resumo de fixture; sem resumos mostra o convite; resumo sem resultados mostra "Nenhum registro neste período." e nenhum texto com `NaN`; trocar para "3 meses" muda o "de Y"; dois cliques em "Atualizar" chamam `atualizarRelatorio` uma vez e o botão fica desativado; offline desativa o botão; rejeição mostra o aviso e mantém os blocos; "Recalcular tudo" chama com `{ tudo: true }`. Em `AdminPage.test.tsx`: link "Relatórios" para `/admin/relatorios` visível nas três abas.
- [ ] **Step 2:** `npx vitest run src/features/relatorios src/features/admin/AdminPage.test.tsx` → FAIL.
- [ ] **Step 3: Implement.** Cada bloco é um `Link` para o detalhe. `Layout.tsx` acrescenta a classe `larga` ao `.app` quando o caminho começa com `/admin/relatorios`; CSS: a partir de 920px `.app.larga { width: min(1100px, calc(100% - 48px)); max-width: none }`. No computador, menu lateral Resumo, Horários, Cartões, Casas e blocos em duas colunas; no celular, o menu vira segmento no alto (estilo `.segmento`) e os blocos empilham.
- [ ] **Step 4:** mesmo comando → PASS.
- [ ] **Step 5: Commit** `feat(relatorios): tela de resumo para administradores`

---

### Task 6: Horários e Cartões

**Files:**
- Create: `src/features/relatorios/HorariosPage.tsx`, `CartoesRelPage.tsx`, `CartaoRelPage.tsx`, `TabelaHorarios.tsx`
- Modify: `src/app/routes.tsx`, `src/app/styles.css`
- Test: `src/features/relatorios/HorariosPage.test.tsx`, `CartoesRelPage.test.tsx`

**Interfaces:**
- Consumes: `useContextoRelatorio`, `textos.ts`, Tarefa 2.
- Produces: `TabelaHorarios({ registros }: { registros: Registro[] })`.

- [ ] **Step 1: Write the failing tests:**
  - Horários: tabela com colunas Seg a Dom e linhas Manhã, Tarde, Noite; cada célula com dados mostra "62%" e "31 de 50"; célula sem dados mostra "–"; célula com menos de 10 mostra "Poucos dados"; o filtro "Cartão" (opção "Todos os cartões") restringe; a lista ordenada vem do melhor ao pior.
  - Cartões: ordem do que menos atende ao que mais atende, "poucos dados" no fim, cada linha é link para `/admin/relatorios/cartoes/:id`.
  - Detalhe: taxa de cada quadra pelo rótulo, "Melhor horário" e "Horário mais fraco" só daquele cartão; id desconhecido mostra "Cartão não encontrado".
- [ ] **Step 2:** `npx vitest run src/features/relatorios` → FAIL.
- [ ] **Step 3: Implement.** A tabela e a lista são o mesmo componente; o CSS mostra a tabela a partir de 920px e a lista abaixo disso. Intensidade do fundo em 4 níveis com `color-mix` sobre `--cor-principal`, mantendo contraste AA nos dois temas; o número sempre escrito. O filtro de Horários usa `?cartao=`.
- [ ] **Step 4:** mesmo comando → PASS.
- [ ] **Step 5: Commit** `feat(relatorios): horários e cartões`

---

### Task 7: Casas sem conversa e verificação final

**Files:**
- Create: `src/features/relatorios/CasasRelPage.tsx`, `ListaCasas.tsx`, `tests/e2e/relatorios.spec.ts`
- Modify: `src/app/routes.tsx`, `src/features/relatorios/CartaoRelPage.tsx`, `README.md`
- Test: `src/features/relatorios/CasasRelPage.test.tsx`

**Interfaces:**
- Consumes: `casasSemConversa`, `rotuloCasa`, `useContextoRelatorio`, `entrar` e `semear` dos e2e.
- Produces: `ListaCasas({ linhas, cartoes }: { linhas: LinhaCasa[]; cartoes: Cartao[] })`, usada também no detalhe do cartão.

Textos: seções "Nunca conversadas" e "Há mais tempo sem conversa"; por linha: rua e número, "Cartão {n} · {quadra}", "Nunca" ou "Última conversa em {dd/mm/aaaa}", "{n} tentativas" / "1 tentativa" / "Sem tentativa"; vazio "Nenhuma casa nesta lista."

- [ ] **Step 1: Write the failing tests:** duas seções na ordem de `casasSemConversa`; casa sem número mostra a descrição; cada linha é link para `/cartao/:c/quadra/:q/casa/:h`; filtro por cartão (`?cartao=`); listas vazias mostram o texto de vazio; com mais de 50 linhas mostra 50 e o botão "Mostrar mais".
- [ ] **Step 2:** `npx vitest run src/features/relatorios` → FAIL.
- [ ] **Step 3: Implement**, e usar `ListaCasas` no detalhe do cartão.
- [ ] **Step 4:** mesmo comando → PASS.
- [ ] **Step 5: e2e.** Em `relatorios.spec.ts`: administrador abre Administração → Relatórios → "Atualizar" → aparece "Atualizado em"; publicador em `/admin/relatorios` vê "Só para administradores" (ou o texto que `RequerMembro` já mostra).
- [ ] **Step 6: Verificação completa.** `npm test`, `npm run lint`, `npm run build`, `npx firebase emulators:exec --only firestore,storage "npx vitest run tests/rules"`, `npm run e2e` → sem falhas. Conferir no modo demonstração as telas em 375px e 1280px, temas claro e escuro.
- [ ] **Step 7:** README: como usar os relatórios e o que publicar (`npm run deploy:regras` e o app).
- [ ] **Step 8: Commit** `feat(relatorios): casas sem conversa e teste de ponta a ponta`
