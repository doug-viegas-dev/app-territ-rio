# Relatórios para administradores (celular e computador)

Data: 2026-12-14. Status: aprovado, com o ajuste de voltas descrito abaixo.

## Para que serve

Ajudar os administradores a decidir **quando** sair, **onde** ir e **em quais lugares insistir**: horários em que as pessoas mais e menos atendem, cartões que mais e menos atendem, casas nunca conversadas e casas há mais tempo sem conversa.

Sucesso: um administrador abre a tela e responde essas perguntas sem precisar fazer contas. Abrir é rápido e custa poucas leituras no Firebase, porque o projeto precisa ficar dentro dos limites.

## Fora de escopo

- Ranking ou qualquer dado por publicador. O relatório não mostra quem registrou.
- Exportar, imprimir ou enviar relatórios.
- Cloud Functions ou cálculo agendado.
- Mudar a forma de gravar visitas. O comportamento do histórico e da aba Trabalho muda só como descrito em "Voltas, histórico e aba Trabalho".
- Layout largo nas demais telas.

O que faria isto falhar mesmo funcionando: gastar milhares de leituras a cada abertura, mostrar porcentagem de poucos registros como se fosse certeza, ou parecer cobrança sobre quem sai a campo.

## Voltas, histórico e aba Trabalho

Pedido do usuário na aprovação. Vale para o app, independentemente dos relatórios.

1. **Histórico só ao finalizar a volta.** O resultado marcado numa volta aberta não aparece no histórico da casa. Ao encerrar a volta, aparece, com a data e a hora do registro. Observações continuam aparecendo na hora. Decisão de como fazer: a visita continua sendo gravada no toque, como hoje, e o histórico esconde a da volta aberta. Assim não mudam as regras de segurança nem o registro sem internet, e a hora exata é preservada.
2. **Na tela da quadra**, durante a volta, a casa continua mostrando o que já foi marcado, para não ser visitada de novo.
3. **Aba Trabalho na volta seguinte:** só as casas ainda não faladas desde que o cartão foi aberto. **Carta fica resolvida**, como hoje.
4. **Abrir o cartão recomeça:** todas as casas voltam a Pendente e aparecem de novo em Trabalho, também depois de um fechamento simples (hoje só o "Fechar e reiniciar" faz isso). As marcas "Não visitar" e "Estudo" e o histórico ficam. Os contadores do cartão e das quadras são refeitos. A retomada de campanha continua restaurando o que estava guardado.

Custo: ao abrir, o app lê e regrava as casas do cartão que não estiverem Pendentes (no máximo uma leitura e uma gravação por casa). Abrir o cartão é pouco frequente.

## Telas (organização "resumo primeiro, detalhes depois")

Só administradores. Entrada: uma linha "Relatórios" no alto da Administração, no estilo da linha "Campanha", visível em todas as abas.

**Resumo** (`/admin/relatorios`)
- "Atualizado em <data e hora>" e botão **Atualizar** (desativado sem internet).
- Período: 3 meses, 12 meses (padrão), Tudo (até 2 anos).
- Blocos, cada um abrindo o detalhe: Melhor horário; Horário mais fraco; Cartão que mais atende; Cartão mais difícil; Casas sem nenhuma conversa.

**Horários** (`/admin/relatorios/horarios`)
- Dia da semana por período do dia, com porcentagem e "X de Y". Filtro por cartão.
- No computador, tabela 7 × 3 com cor de fundo por intensidade e o número sempre escrito. No celular, lista do melhor ao pior.

**Cartões** (`/admin/relatorios/cartoes`, e `/admin/relatorios/cartoes/:cartaoId`)
- Lista do que menos atende ao que mais atende.
- No detalhe do cartão: taxa de cada quadra, melhor e pior horário daquele cartão e as casas dele.

**Casas** (`/admin/relatorios/casas`)
- Duas listas, com filtro por cartão: **Nunca conversadas** (mais tentativas primeiro, depois as sem tentativa) e **Há mais tempo sem conversa** (conversa mais antiga primeiro).
- Cada linha: rua e número, cartão e quadra, última conversa e número de tentativas. Toca e abre a casa.

**Estados:** sem nenhum resumo ainda (convite para atualizar pela primeira vez, avisando que demora mais); carregando; sem internet (mostra o último resumo); erro ao atualizar (mantém o resumo anterior e permite tentar de novo); período sem registros.

**Computador:** a partir de 920px de largura, só as telas de relatório ocupam a janela (largura máxima de cerca de 1100px), com menu lateral Resumo, Horários, Cartões, Casas. As demais telas continuam como hoje.

Valem as regras do app: texto de 16px ou mais, alvos de 48px, contraste AA, tema claro e escuro, textos curtos e sem exclamações. Cor nunca é a única informação.

## Regras de cálculo

Funções puras em `src/domain/`.

- **O que conta:** um resultado por casa em cada volta **encerrada** (decisão já tomada pelo usuário: o resultado fica permanente ao finalizar a volta). A volta aberta não entra.
- **Atendeu:** Conversado (e o status antigo "Estudo"). **Não atendeu:** Não atendeu, Não em casa e Carta. Observações sem resultado não contam.
- **Campanha:** os registros entram normalmente.
- **Hora:** a do registro do resultado, no horário do aparelho. Manhã: antes das 12h. Tarde: 12h até antes das 18h. Noite: a partir das 18h.
- **Poucos dados:** horário ou cartão com menos de 10 resultados aparece com o aviso "poucos dados" e não é eleito melhor nem pior. Empate: ganha o que tem mais registros.
- **Casas "Não visitar":** ficam fora de tudo.
- **Casas com a marca Estudo:** contam nas taxas, mas não aparecem nas duas listas de casas, pois já são acompanhadas.
- **Período:** vale para as taxas. As listas de casas usam sempre todo o histórico disponível (2 anos). "Nunca conversada" significa sem conversa nesse prazo.

## Dados: resumo salvo e atualização incremental

### Onde fica

- `relatorios/{cartaoId}`: um documento por cartão, com `atualizadoEm`, `cartaoAtualizadoEm` (o `atualizadoEm` do cartão quando foi lido) e `dados`, um texto JSON com as casas (quadra e rótulo, rua, número ou descrição, marcas), os resultados de cada casa indexados pelo id da volta (hora, status) e os ids das voltas abertas. Sem nomes de publicadores.
- `relatorios/_meta`: `marcaVisitas` (até quando as visitas já foram lidas), quando e por quem foi atualizado.

`dados` é texto para não esbarrar no limite de entradas de índice por documento. Tamanho estimado: perto de 100 KB para um cartão com 100 casas e 20 voltas (limite de 1 MB).

### Abrir

Lê só `relatorios`: um documento por cartão mais o `_meta`. Sem internet, usa o cache.

### Atualizar

1. Busca as visitas novas com uma consulta de grupo `visits` com `em` maior que `marcaVisitas` menos 7 dias (margem para registros feitos sem internet e enviados depois).
2. Para cada cartão cujo `atualizadoEm` seja diferente de `cartaoAtualizadoEm`, relê as quadras e casas dele. É assim que entram casas novas e saem as excluídas. O mesmo vale para todo cartão que tinha volta aberta no último resumo, porque encerrar uma volta não muda o `atualizadoEm` do cartão. Resumo de cartão que não existe mais é apagado.
3. Junta as visitas novas. A mesma casa e volta substitui o valor anterior, então repetir não duplica.
4. Cartão sem documento de resumo é montado do zero: quadras, casas e visitas de cada casa.
5. Grava só os resumos que mudaram e o `_meta`.

Há também **Recalcular tudo**, discreto, que remonta todos os resumos. Serve para o que a atualização não percebe: número ou rua editados sem outra mudança no cartão, marca Estudo e registros que ficaram mais de 7 dias sem internet.

Excluir uma volta (`excluirRodada`) apaga o resumo daquele cartão, para ser remontado na próxima atualização.

### Custo esperado

Estimativas, com um exemplo de 20 cartões e 1.000 casas:

| Momento | Leituras |
|---|---|
| Abrir | cerca de 21 |
| Atualizar | visitas dos últimos 7 dias, mais quadras e casas dos cartões trabalhados desde a última vez |
| Primeira vez e Recalcular tudo | o território inteiro (cerca de 6 mil com 5 visitas por casa) |

A cota gratuita do Firestore é de 50 mil leituras por dia. Registrar visitas não passa a custar nada a mais.

### Regras de segurança e índice

- `relatorios/{doc}`: leitura e escrita só para administradores.
- Consulta de grupo `visits`: `match /{path=**}/visits/{visitId} { allow read: if ehAdmin(); }`.
- Índice de grupo de coleção para `visits.em`.

Publicar regras e índice no Firebase é um passo do usuário. Os testes de regras nos emuladores fazem parte do trabalho.

### Demonstração

O modo demonstração calcula os relatórios direto dos dados fictícios, sem Firebase.

## Abordagens consideradas

| Abordagem | Troca |
|---|---|
| Calcular lendo todo o histórico ao atualizar | Simples, mas cada atualização custa o histórico inteiro |
| Somar totais a cada visita | Abre na hora, mas mexe no registro offline, gasta gravações e complica correções |
| Função no servidor toda noite | Leve no celular, mas dados atrasados e mais infraestrutura |
| **Resumo salvo com atualização incremental (escolhida)** | Abre rápido e lê pouco sem mudar o registro; os números são os da última atualização |

Escolhida porque o usuário pediu velocidade e o menor número de leituras possível.

## Fica para quem implementar

Nomes de funções e componentes, desenho interno das telas dentro das regras acima, textos finais (no tom do protótipo) e a divisão em tarefas. O acesso ao Firebase fica em `src/firebase/`.
