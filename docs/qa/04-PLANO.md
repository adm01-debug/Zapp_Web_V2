# 04 · Plano de correção — 300 etapas

> Zapp Web V2 · derivado de `03-ACHADOS.md` · auditoria de 2026-11-22/23 UTC
> Commit-base da auditoria: `d19cc8d0` (`main`).

> ## ⚠️ Leia isto antes da etapa 001
>
> As 300 etapas foram escritas sobre o commit **`d19cc8d0`** (22/11/2026). Em **01/12/2026**, com a `main` em
> **`8f712299`** — **156 commits depois** —, **os 114 achados foram todos reconferidos** contra o código e o
> banco de hoje (ver o bloco de validade de `03-ACHADOS.md`). Resultado: 94 continuam valendo como descritos,
> 11 mudaram de forma, 4 acabaram, 3 seguem refutados, 1 ficou pela metade e 1 não pôde ser verificado.
>
> **56 das 300 etapas foram tocadas.** 55 receberam uma linha `> **Revalidado em 01/12/2026:**` logo abaixo
> do cabeçalho, dizendo o que mudou; dentre essas, **5 estão marcadas `ETAPA OBSOLETA`** (132, 133, 134, 186,
> 278) — não as execute, marque `[~]` no progresso com o motivo. A **56ª é a etapa 012**, cujo corpo foi
> **reescrito**: a auditoria errou o mecanismo (disse que a policy era permissiva; ela já é RESTRICTIVE desde
> `20260405230710`). A 012 e a **013** já têm **PR aberta aguardando o dono** —
> [#3526](https://github.com/adm01-debug/Zapp_Web_V2/pull/3526). Etapa sem essa linha é etapa cujo achado foi
> reconferido e continua valendo tal como está escrito.
>
> **Mesmo assim, a regra 2 abaixo não é formalidade: é a regra mais importante deste plano.** A revalidação é
> de 01/12 e este repositório recebe commits todos os dias; deslocamento de linha é comum. Releia a evidência
> no código de hoje antes de mudar qualquer coisa. Se não corresponder, marque a etapa como obsoleta no
> progresso e siga para a próxima independente — não adapte por conta própria.

## Instruções para o agente executor

Você vai executar este plano sozinho. Quem o escreveu não está mais disponível, e esta conversa não existe
mais. Tudo o que você precisa está neste arquivo e nos outros de `docs/qa/`. Leia estas regras uma vez e
siga-as em todas as etapas.

### As sete regras

1. **Uma etapa por vez, na ordem, respeitando as dependências.** Cada etapa em sua própria branch e sua
   própria PR, seguindo `AGENTS.md`: branch `claude/<fix|feat|chore|ci>-<slug>-<AAMMDD-HHMM>` saindo de
   `main` atualizado, um commit atômico em PT-BR com prefixo de tipo, PR com título do que muda e corpo com
   causa + o que foi verificado de verdade. Nunca commite em `main`. Nunca escreva em branch que você não
   criou nesta sessão.
2. **Antes de mudar qualquer coisa, releia a evidência da etapa no código atual.** O campo "Problema hoje"
   cita `arquivo:linha`. Abra, confirme que o código ainda é aquele. **Se já não corresponder** — outro
   agente corrigiu, o arquivo mudou de lugar, a linha é outra coisa — **pare a etapa**, escreva em
   `05-PROGRESSO.md` o que encontrou no lugar, marque a etapa como `[~] obsoleta` e siga para a próxima
   etapa que não dependa dela. Não adapte a etapa por conta própria.
3. **Corrija a causa raiz com a menor mudança possível.** Não refatore, não renomeie, não reorganize, não
   "melhore" e não comente o que a etapa não pede. Não reescreva arquivo inteiro para mudar três linhas.
   Dependência nova ou bump de versão maior só se for indispensável — e avise na PR.
4. **Problema novo encontrado no caminho não é corrigido na hora.** Anote em `05-PROGRESSO.md`, na seção
   "Achados novos", com `arquivo:linha` e uma linha de descrição. Siga a etapa que estava fazendo.
5. **Etapa marcada "Precisa de aprovação humana: sim" fica com a PR aberta, aguardando o dono.** Não
   mergeie. Avise o dono com o link e pare naquela trilha; siga para a próxima etapa independente.
   As demais você mergeia sozinho (squash, apagando a branch) quando a CI estiver verde e não houver
   conflito, como manda `AGENTS.md`.
6. **Uma etapa só é concluída com a verificação executada e a evidência anotada.** O campo "Como verificar"
   traz comando, consulta ou request concreto e o resultado esperado. Rode, cole o resultado real em
   `05-PROGRESSO.md`. **"Deveria funcionar" não conclui etapa.** Se a verificação não passar, a etapa
   continua aberta.
7. **Produção é produção.** Merge em `main` publica o front no Vercel na hora. Toda etapa de DDL/migration,
   CI/workflow, segredo, infraestrutura, deleção de dado, arquitetura ou custo está marcada com aprovação
   humana — é a regra 8 do `AGENTS.md`, não uma sugestão.

### O que você precisa saber sobre este sistema antes de começar

- **O dono não é desenvolvedor.** Ele decide negócio, você executa engenharia inteira. Nunca peça para ele
  rodar comando, revisar diff ou testar. Use os MCPs (GitHub, Supabase, Vercel).
- **Fonte de verdade em três lugares, cada fato com um dono** (`docs/contexto/00-INDEX.md` na branch
  `contexto`): regras de negócio → `regras/`; estado real do banco → `supabase/`; onde o código vive →
  `codigo/`. **Atenção:** a auditoria encontrou que as seções `storage.md` e `cron.md` desse contexto
  mentem (dizem "nenhum" com 9 buckets e 30 cron jobs em produção) — é a etapa 001. Até ela estar
  concluída, **confirme storage e cron no banco ao vivo, nunca no contexto gerado.**
- **Banco oficial: Supabase Cloud `tnnnlkbymytvtqngbbqh`**, via MCP `SUPABASE - ZAPP WEB V2 - MCP`.
  NÃO escreva em `uqysyzndkfiwfztbqvsl` nem `vpkmqeumtxhrwgawxdrl` (projetos Lovable, nomes de MCP quase
  idênticos — confira qual carregou). DDL só pelo fluxo de `docs/agentes/banco.md`.
- **Escrita no GitHub: MCP `GITHUB - MCP - FOREVER`** (`github_push_files`). O MCP padrão do GitHub
  devolve 403 em escrita neste repositório.
- **`bun`, não `npm`.** `bun install --frozen-lockfile` (o `npm ci` falha). Node 24.
- **O sistema é single-tenant por decisão do dono.** Não crie isolamento por empresa, não filtre por
  `company_id`, não crie tabela `companies`. RLS aqui significa **papel** (admin/supervisor/agent) e
  **propriedade** (`can_edit_contact`: atendente dono ou membro da fila).
- **O que já é bom e você não deve "consertar":** o banco não tem nenhuma tabela com RLS desligada, nenhuma
  função `SECURITY DEFINER` sem `search_path`, e `anon` só tem `INSERT` em `password_reset_requests`. O
  envio de mensagem já tem idempotência por `clientMessageId`, limitador de rajada, desduplicação entre
  abas e fila offline em IndexedDB. As transferências de conversa já têm compare-and-set. Typecheck passa
  limpo e 16.816 testes passam. **Não mexa nessas guardas** — várias etapas abaixo avisam exatamente isso
  no campo "Não tocar / armadilhas".

### Comandos de verificação deste repositório

```bash
npx tsc --noEmit -p tsconfig.app.json
```

```bash
npx vitest run <caminho/do/arquivo.test.ts>
```

```bash
npx eslint <arquivos que você tocou>
```

```bash
node --test scripts/ci/<guarda>.unit.mjs
```

### Como registrar o progresso

`05-PROGRESSO.md` tem uma linha por etapa. Ao concluir, troque `[ ]` por `[x]` e acrescente, na mesma
linha, a evidência curta (resultado do comando, contagem da consulta, link da PR). Ao abandonar por
obsolescência, use `[~]` e escreva o motivo. Nunca marque `[x]` sem evidência colada.

### Formato de cada etapa

Todas as etapas têm os mesmos campos. O mais importante é **Caminho recomendado**: quem escreveu este plano
viu o sistema inteiro e você não — esse campo diz por onde começar, que padrão já existente do repositório
seguir (com o arquivo de referência) e qual atalho tentador evitar. Leia-o antes de abrir o editor.

**Checklist de conclusão** (vale para todas as etapas, não se repete em cada uma):

- [ ] mudança aplicada só nos arquivos listados
- [ ] typecheck, lint e testes dos arquivos tocados passam
- [ ] verificação acima executada, com a evidência registrada
- [ ] deploy confirmado, quando se aplica
- [ ] etapa marcada em `05-PROGRESSO.md`

### Seis etapas que dependem de uma etapa posterior

A ordem geral é crescente, mas seis etapas precisam esperar uma que vem depois delas — porque a correção só
faz sentido depois de outra mudança. **Pule-as na primeira passada e volte quando a dependência estiver
concluída:**

| etapa | espera por | por quê |
|---|---|---|
| 014 (fechar leitura do bucket `avatars`) | **015** | não há como filtrar por dono antes de o caminho do arquivo carregar a conversa |
| 109 (`DEFAULT`/`NOT NULL` em `messages.status`) | **110** | a limpeza das 82 linhas vazias vem antes da restrição |
| 146 e 147 (ligar "digitando" e presença) | **190** | montar antes agrava o canal de tempo real compartilhado |
| 160 (remover edges mortas) | **264** | a lista de órfãs do `ESTADO.md` tem 5 falsos positivos, incluindo o back-end do Gmail |
| 211 (guarda de consulta sem teto) | **266** | a regra de lint só tem efeito depois de o ESLint rodar no CI |

### Ondas

| onda | tema | etapas |
|---|---|---|
| 1 | Segurança e risco de perda de dado | 001–046 |
| 2 | Fluxos principais quebrados | 047–086 |
| 3 | Integridade de dados e regras de negócio | 087–131 |
| 4 | Funcionalidades incompletas | 132–171 |
| 5 | Robustez: erros, estados, concorrência | 172–211 |
| 6 | Performance | 212–231 |
| 7 | Experiência de uso e consistência | 232–263 |
| 8 | Higiene: código morto, CI, observabilidade | 264–300 |

### Três coisas para fazer antes da etapa 001

1. `bun install --frozen-lockfile` (o `npm ci` falha neste repositório).
2. `git fetch origin contexto && git show origin/contexto:docs/contexto/00-INDEX.md` — mas **não confie** nas
   seções `storage.md` e `cron.md` até a etapa 001 estar concluída (elas mentem; veja A-107).
3. Confira as PRs abertas (`github_graphql`). Se alguma tocar os arquivos da sua etapa, **pare e avise o
   dono** — não trabalhe nela nem abra outra por cima.

---

# Onda 1 — Segurança e risco de perda de dado (001–046)

## Etapa 001 — Fazer o coletor de contexto registrar erro em vez de gravar "nenhum" para storage e cron
**Onda 1 · Alta · Documentação/automação** · Achados: A-107
**Problema hoje:** `git show origin/contexto:docs/contexto/supabase/storage.md` devolve "_nenhum_" e
`…/cron.md` também, enquanto produção tem **9 buckets** e **30 cron jobs ativos**. O `errors.md` da coleta
registra só a falha de `db_stats.auth` — as duas seções falharam em silêncio.
**Causa raiz:** o coletor trata resultado vazio e falha de permissão como a mesma coisa e grava "_nenhum_".
**Caminho recomendado:** em `scripts/supabase_snapshot/`, separe "consulta devolveu zero linhas" de "consulta
falhou". Siga o padrão que o próprio coletor já usa para `db_stats.auth`: a seção que falha entra em
`errors.md` e em `manifest.json` como erro, e o arquivo da seção passa a dizer "coleta falhou" em vez de
"_nenhum_". **Atalho tentador a evitar:** dar permissão de leitura ao papel do coletor e declarar resolvido —
isso conserta hoje e volta a mentir na próxima seção sem permissão. O defeito é o modo de falha silencioso,
não a permissão. Faça as duas coisas, nesta ordem: primeiro o erro aparecer, depois a permissão.
**Arquivos:** `scripts/supabase_snapshot/` (coletor e README).
**Não tocar / armadilhas:** não edite nada em `docs/contexto/` — é branch gerada; nunca abra PR da branch
`contexto`. Não mexa no gerador de `codigo/` (`scripts/ai-context/gerar.mjs`), que é outra fonte.
**Depende de:** — · **Libera:** 002, 003
**Risco e reversão:** baixo, só automação. Reverter = reverter a PR.
**Aprovação humana antes do merge:** não
**Como verificar:** rode o coletor localmente contra produção em modo leitura e confirme que `storage.md`
lista 9 buckets e `cron.md` lista 30 jobs; se a permissão faltar, confirme que o nome da seção aparece em
`errors.md`. Compare com `select count(*) from storage.buckets` (espera 9) e `select count(*) from cron.job`
(espera 30).

## Etapa 002 — Dar ao coletor permissão de leitura em `storage.buckets` e `cron.job`
**Onda 1 · Alta · Banco** · Achados: A-107
**Problema hoje:** mesmo com a etapa 001, a coleta continuará reportando erro se o papel não puder ler.
**Causa raiz:** o papel usado pelo snapshot não tem `USAGE`/`SELECT` nesses catálogos.
**Caminho recomendado:** conceda **somente leitura**, nominalmente nas duas relações, ao papel do coletor —
nunca um `GRANT` amplo de schema. Verifique antes qual papel o coletor usa (está no workflow `contexto.yml`).
**Atalho tentador a evitar:** usar `service_role` no coletor para "resolver de vez": isso dá escrita total a
um script de documentação.
**Arquivos:** nova migration em `supabase/migrations/`.
**Não tocar / armadilhas:** não altere os grants de `anon` nem de `authenticated` (hoje `anon` só tem
`INSERT` em `password_reset_requests`, e isso está certo).
**Depende de:** 001 · **Libera:** 003
**Risco e reversão:** baixo. Reverter = `REVOKE` correspondente.
**Aprovação humana antes do merge:** **sim** (DDL em produção).
**Como verificar:** após o deploy, o próximo run de `contexto.yml` deve publicar `storage.md` com 9 buckets e
`cron.md` com 30 jobs, e `errors.md` sem as duas seções.

## Etapa 003 — Avisar no `00-INDEX.md` quando uma seção do snapshot falhou
**Onda 1 · Média · Documentação/automação** · Achados: A-107
**Problema hoje:** o índice mostra "parcial" sem dizer que **o conteúdo da seção pode ser vazio por falha**.
**Causa raiz:** o índice lê `manifest.json` mas não propaga o nome da seção quebrada para o texto que o
agente lê primeiro.
**Caminho recomendado:** no gerador do índice, liste nominalmente as seções com erro na tabela "Onde está
cada coisa", na linha da fonte correspondente.
**Arquivos:** gerador do `00-INDEX.md` (em `scripts/`).
**Não tocar / armadilhas:** não edite `docs/contexto/00-INDEX.md` à mão.
**Depende de:** 001 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** force uma seção a falhar em ambiente local e confirme que o nome dela aparece no índice.

## Etapa 004 — Exigir admin em `delete_contacts` (exclusão em massa)
**Onda 1 · Crítica · Banco** · Achados: A-008
**Problema hoje:** `delete_contacts(p_ids uuid[])` autoriza linha a linha por
`public.can_edit_contact(c.assigned_to, c.queue_id, …)` dentro do `WHERE` do `UPDATE`. Qualquer um dos 6
atendentes apaga em lote todos os contatos da fila dele; a tela só responde "N contato(s) removido(s)"
(`src/components/contacts/BulkActionsBar.tsx:187,201`).
**Causa raiz:** a função de exclusão reusou a autorização de **edição**. `can_edit_contact` responde "pode
mexer neste contato", não "pode destruir dados".
**Caminho recomendado:** acrescente uma guarda de topo `IF NOT public.is_admin(auth.uid()) THEN RAISE
EXCEPTION … USING ERRCODE = 'insufficient_privilege'` **antes** de qualquer `UPDATE`, mantendo o resto do
corpo igual. Siga a forma de `merge_contacts_atomic` (7 guardas, a primeira `insufficient_privilege`):
verificação antes do efeito, nunca dentro do `WHERE`. Mantenha `can_edit_contact` no `WHERE` — ela continua
necessária para o admin não apagar fora do escopo esperado. **Atalho tentador a evitar:** esconder o botão
na tela e parar aí; a RPC segue chamável pelo PostgREST com o token do atendente (a etapa 005 é a tela, e
ela vem **depois**).
**Arquivos:** nova migration em `supabase/migrations/`; função `public.delete_contacts`.
**Não tocar / armadilhas:** não altere `can_edit_contact` (sustenta a policy de `contacts` e ~120 funções);
não mexa em `delete_contact` unitário (o atendente dono pode excluir um contato — é a etapa 006 que trata do
texto); não troque soft-delete por `DELETE` físico (isso é a etapa 030 e depende do dono).
**Depende de:** — · **Libera:** 005
**Risco e reversão:** baixo, confinado à função. Guarde o `pg_get_functiondef` atual no corpo da PR; reverter
= migration que restaura o corpo anterior.
**Aprovação humana antes do merge:** **sim** (DDL em produção).
**Como verificar:** com token de atendente, `select public.delete_contacts(array['<id da fila dele>']::uuid[])`
→ espera `insufficient_privilege`. Com token de admin, a mesma chamada → devolve `1`. Antes e depois:
`select count(*) from contacts where deleted_at is not null` (hoje **1.022**) para provar que nada mais foi
tocado.

## Etapa 005 — Mostrar a exclusão em massa só para admin
**Onda 1 · Alta · Interface** · Achados: A-008
**Problema hoje:** `src/components/contacts/BulkActionsBar.tsx:187` oferece a exclusão em lote a quem vê a
lista; a permissão vem de `src/components/contacts/contactPermissions.ts:5`, que usa a regra de edição.
**Causa raiz:** a mesma de 004, do lado da tela.
**Caminho recomendado:** condicione **apenas** o botão de exclusão em lote a `hasRole('admin')` de
`useUserRole()`. Siga `src/pages/admin/RolesPage.tsx`, que já libera ação por papel. **Atalho tentador a
evitar:** `disabled` em vez de esconder — botão cinza gera chamado de suporte, e o dono pediu que o atendente
não veja ação que não pode fazer.
**Arquivos:** `src/components/contacts/BulkActionsBar.tsx`, `src/components/contacts/contactPermissions.ts`.
**Não tocar / armadilhas:** não mude as outras ações em lote (atribuir, etiquetar, arquivar) — são do
atendente por decisão do dono.
**Depende de:** 004 · **Libera:** —
**Risco e reversão:** baixo, só interface.
**Aprovação humana antes do merge:** não
**Como verificar:** `npx vitest run src/components/contacts/__tests__/` com um teste novo que renderize a
barra com papel `agent` e afirme que o botão de excluir não está no documento.

## Etapa 006 — Dizer na tela que a exclusão de contato oculta, e não elimina
**Onda 1 · Alta · Interface** · Achados: A-020
**Problema hoje:** `src/components/contacts/ContactDialogs.tsx:199` pede confirmação de exclusão e
`src/components/contacts/BulkActionsBar.tsx:201` responde "N contato(s) removido(s)", mas
`delete_contact`/`delete_contacts` só fazem `UPDATE contacts SET deleted_at = now()`. Mensagens, mídia e
gravações em `calls` permanecem; **1.022 contatos** estão nesse estado.
**Causa raiz:** o verbo da interface descreve uma operação que o sistema não tem.
**Caminho recomendado:** troque o texto do diálogo e do aviso de sucesso para o que de fato acontece — o
contato sai das listas e o histórico é preservado — e acrescente uma linha dizendo que a eliminação
definitiva (LGPD) é um pedido à parte, apontando para a tela de privacidade. **Não** mude o comportamento
nesta etapa. **Atalho tentador a evitar:** implementar a eliminação definitiva aqui; ela é a etapa 030 e
exige decisão do dono sobre o que apagar junto (mensagens, mídia, gravações).
**Arquivos:** `src/components/contacts/ContactDialogs.tsx`, `src/components/contacts/BulkActionsBar.tsx`.
**Não tocar / armadilhas:** não mexa nas RPCs; não mude o filtro `deleted_at IS NULL` das listagens.
**Depende de:** — · **Libera:** 030
**Risco e reversão:** nenhum além de texto.
**Aprovação humana antes do merge:** não
**Como verificar:** `npx vitest run src/components/contacts/__tests__/` com asserção do novo texto.

## Etapa 007 — Separar leitura de escrita na policy de `whatsapp_connections`
**Onda 1 · Crítica · Banco** · Achados: A-009
> **Revalidado em 01/12/2026:** a parte de **exclusão** já foi fechada (policy `DELETE` = `is_admin` + gate
> estrito na Edge). Reduza esta etapa ao `UPDATE`, que o supervisor ainda tem inteiro sobre a tabela. Ver
> A-009.

**Problema hoje:** a policy concede `ALL` a `is_admin_or_supervisor(auth.uid())`
(`supabase/migrations/20260319134839_…sql:13,20`). Existe **uma única** conexão conectada em produção
("Promo Brindes WhatsApp", `is_default = true`); qualquer um dos 3 supervisores pode apagá-la e parar o
atendimento inteiro.
**Causa raiz:** uma policy `ALL` para dois papéis, onde a regra do dono separa leitura (admin+supervisor) de
escrita (só admin).
**Caminho recomendado:** troque a policy `ALL` por quatro explícitas: `SELECT` para `is_admin_or_supervisor`,
e `INSERT`/`UPDATE`/`DELETE` para `is_admin`. Copie a forma de `password_reset_requests`, que já tem uma
policy por comando com checagem própria. **Atalho tentador a evitar:** trocar `is_admin_or_supervisor` por
`is_admin` na policy `ALL` inteira — isso tira a **leitura** do supervisor, que ele precisa ter para saber
que a conexão caiu (a regra de alerta nível 1 manda avisar admin **e** supervisor).
**Arquivos:** nova migration; policies de `public.whatsapp_connections`.
**Não tocar / armadilhas:** não mexa em `get_connection_qr_code`/`get_connection_instance` (etapa 009); não
altere `set_instance_token`; **não remova a policy de `service_role`**, usada por `evolution-api`,
`evolution-sync` e `connection-health-check`.
**Depende de:** — · **Libera:** 008, 009
**Risco e reversão:** médio — se a nova policy de `SELECT` ficar mais estreita, o supervisor para de ver
conexões e o banner some para ele. Teste a leitura com token de supervisor antes de mergear.
**Aprovação humana antes do merge:** **sim** (DDL em produção, mexe no acesso de quem opera).
**Como verificar:** `select count(*) from whatsapp_connections` com token de supervisor → **2**. `delete` com
token de supervisor → erro de permissão (teste num backend descartável, nunca em produção).

## Etapa 008 — Esconder criar/apagar conexão de quem não é admin
**Onda 1 · Alta · Interface** · Achados: A-009
> **Revalidado em 01/12/2026:** apagar conexão já está bloqueado no banco e na Edge. Sobram **criar** e o
> botão de **desconectar** (ação `disconnect`, hoje liberada para admin e supervisor). Ver A-009.

**Problema hoje:** `src/components/connections/ConnectionCard.tsx:178,212,232,265` oferece as ações de
infraestrutura a supervisor.
**Causa raiz:** interface espelhando a policy larga de 007.
**Caminho recomendado:** condicione as ações de criar, editar e apagar a `hasRole('admin')`, mantendo
visíveis as de leitura e diagnóstico. Use o mesmo padrão da etapa 005.
**Arquivos:** `src/components/connections/ConnectionCard.tsx`, `src/components/connections/ConnectionsView.tsx`.
**Não tocar / armadilhas:** não esconda o estado de saúde nem o histórico — supervisor precisa ver.
**Depende de:** 007 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** teste de componente renderizando com papel `supervisor` e afirmando ausência dos botões
de apagar e criar.

## Etapa 009 — Restringir QR Code e instância ao admin
**Onda 1 · Média · Banco** · Achados: A-011
**Problema hoje:** `get_connection_qr_code` e `get_connection_instance` usam `is_admin_or_supervisor`; a
decisão do dono (2026-11-03, corrigida por ele) é **só admin**.
**Causa raiz:** as funções nasceram antes da correção da decisão.
**Caminho recomendado:** troque a checagem para `is_admin(auth.uid())` nas duas funções, mantendo a mensagem
de erro genérica que elas já usam (sem oráculo).
**Arquivos:** nova migration; as duas funções.
**Não tocar / armadilhas:** o bloqueio vermelho do atendente diz "avise o admin" e **não** deve passar a
oferecer o QR.
**Depende de:** 007 · **Libera:** —
**Risco e reversão:** baixo; reverter restaura a checagem anterior.
**Aprovação humana antes do merge:** **sim** (DDL em produção).
**Como verificar:** `select public.get_connection_qr_code('<id>')` com token de supervisor → erro de
permissão; com admin → devolve.

## Etapa 010 — Separar leitura de escrita em `queues`
**Onda 1 · Alta · Banco** · Achados: A-010
> **Revalidado em 01/12/2026:** inalterada — a policy `ALL` de `queues` segue idêntica. Ver A-010.

**Problema hoje:** mesmo padrão `ALL` + `is_admin_or_supervisor` (`supabase/migrations/20260410103359_…sql:21`).
Apagar uma fila tira a visibilidade de todos os contatos dela (hoje há **1 fila**, com 4 membros, e 317
contatos sem atendente dependem dela).
**Causa raiz:** idem 007.
**Caminho recomendado:** `SELECT` para `authenticated` (já é `USING true` hoje e é intencional),
`INSERT`/`UPDATE`/`DELETE` para `is_admin`. **Atalho tentador a evitar:** restringir o `SELECT` junto —
a caixa de entrada do atendente precisa ler a fila dele.
**Arquivos:** nova migration; policies de `public.queues`.
**Não tocar / armadilhas:** `queue_members` é outra tabela e tem regra própria; não mexa nela aqui.
**Depende de:** — · **Libera:** 011
**Risco e reversão:** médio: apagar a policy errada esconde filas de todo mundo. Teste leitura com os três
papéis.
**Aprovação humana antes do merge:** **sim** (DDL em produção).
**Como verificar:** `select count(*) from queues` com token de atendente → **1**; `delete` com supervisor →
erro.

## Etapa 011 — Separar leitura de escrita em `ip_whitelist`
**Onda 1 · Alta · Banco** · Achados: A-010
> **Revalidado em 01/12/2026:** inalterada — a policy `ALL` de `ip_whitelist` segue idêntica. Ver A-010.

**Problema hoje:** supervisor pode esvaziar a lista de IPs liberados e trancar todo mundo fora.
**Causa raiz:** idem 007.
**Caminho recomendado:** `SELECT` para `is_admin_or_supervisor` (supervisor precisa investigar bloqueio),
escrita só para `is_admin`.
**Arquivos:** nova migration; policies de `public.ip_whitelist`.
**Não tocar / armadilhas:** confirme antes se alguma edge depende de escrita nessa tabela com JWT de
supervisor; se depender, a etapa trava e você avisa o dono.
**Depende de:** 010 · **Libera:** —
**Risco e reversão:** **alto se errar** — esvaziar ou bloquear a tabela pode trancar o acesso. Teste em
backend descartável primeiro.
**Aprovação humana antes do merge:** **sim** (DDL em produção, risco de perda de acesso).
**Como verificar:** leitura com supervisor funciona; `delete` com supervisor → erro; `delete` com admin →
permitido (em descartável).

## Etapa 012 — Impedir que supervisor altere `is_active`, `role`, `access_level` e `permissions` de qualquer perfil
**Onda 1 · Crítica · Banco** · Achados: A-039
**Problema hoje:** a policy chamada **"Admins can update any profile"** é `UPDATE` com
`USING is_admin_or_supervisor(auth.uid())` e o mesmo em `WITH CHECK`. A policy "Block sensitive field changes
by non-admins" **é RESTRICTIVE** (desde a migration `20260405230710`), mas o primeiro ramo do seu `WITH CHECK`
é `is_admin_or_supervisor((SELECT auth.uid())) OR (…)` — ou seja, ela **isenta o supervisor** da verificação
de campo. E o gatilho `prevent_profile_privilege_escalation` vigia `role`/`permissions`/`access_level` e as 5
colunas operacionais, mas **não menciona `is_active`**. Com as três barreiras passando, um supervisor pode
desativar os 2 admins e, por `supabase/functions/auth-login/index.ts:347`, impedi-los de entrar.
**Causa raiz:** o nome da policy diz admin e o conteúdo diz admin-ou-supervisor; a guarda RESTRICTIVE tem um
ramo que isenta o supervisor; e nenhum gatilho cobre `is_active`.
**Caminho recomendado:** **já existe PR aberta para isto** —
[adm01-debug/Zapp_Web_V2#3526](https://github.com/adm01-debug/Zapp_Web_V2/pull/3526), aguardando o dono
(regra 8: DDL em produção). Ela usa o mecanismo que o repositório já escolheu para `can_download`
(`20261012032331`): a migration `20261130160000_profiles_is_active_so_admin.sql` recria
`prevent_profile_privilege_escalation` acrescentando um bloco que exige `is_admin` para `is_active`,
preservando `app.internal_role_sync` e `auth.uid() IS NULL` (service_role das edges) e deixando os blocos
(1) e (3) byte a byte como em `20261015232546`. Confira se a PR mergeou antes de escrever qualquer coisa.
**Se for refazer por policy** em vez de gatilho, o conserto correto é tirar o ramo
`OR is_admin_or_supervisor(...)` do `WITH CHECK` da policy RESTRICTIVE e estreitar a policy ampla para
`is_admin(auth.uid())` — e aí cuidado com **recursão**: o `WITH CHECK` dessa policy faz subselect em
`public.profiles`, e produção só escapa disso porque o caminho legítimo do próprio usuário passa pela RPC
`update_own_profile` (SECURITY DEFINER) e porque o `OR` curto-circuita antes do subselect. Antes de escrever,
confirme quais telas de supervisor fazem `update` em `profiles` (há pelo menos
`src/components/admin/useAdminData.ts`) e preserve o que for legítimo. **Atalho tentador a evitar:** só
renomear a policy — o nome não autoriza nada; e **não** repita o erro da auditoria de supor que a guarda é
permissiva: ela já é RESTRICTIVE, o furo está no ramo que isenta o supervisor.
**Arquivos:** nova migration; policies de `public.profiles`.
**Não tocar / armadilhas:** não remova "Users can update own profile" nem "Users can insert their own profile
safely" (essa última já impede o usuário de nascer admin). Verifique se o fluxo de convite
(`invite-user`) depende de `update` em `profiles` com JWT de supervisor.
**Depende de:** — · **Libera:** 013
**Risco e reversão:** **alto** — errar aqui pode travar a administração de usuários. Teste os três papéis em
backend descartável antes de mergear.
**Aprovação humana antes do merge:** **sim** (DDL em produção, mexe em privilégio).
**Como verificar:** em descartável, com token de supervisor: `update profiles set is_active=false where id='<id de admin>'` →
0 linhas afetadas ou erro; `update profiles set full_name='x' where user_id=auth.uid()` → funciona. Com token
de admin, desativar um perfil comum → funciona.

## Etapa 013 — Registrar em auditoria toda mudança de `is_active` e de papel
**Onda 1 · Alta · Banco** · Achados: A-039
> **Revalidado em 01/12/2026:** **já coberta pela mesma PR aberta** —
> [adm01-debug/Zapp_Web_V2#3526](https://github.com/adm01-debug/Zapp_Web_V2/pull/3526), aguardando o dono. A
> migration grava linha em `audit_logs` por `log_audit_event`, com ator, alvo e valores antes/depois e **sem
> dado pessoal**, dentro de bloco `EXCEPTION` para a trilha nunca derrubar a operação do admin. Cobre
> `role`, `permissions`, `access_level` e `is_active`. Confira se mergeou antes de escrever. Ver A-039.

**Problema hoje:** não há registro de quem desativou quem. `audit_logs` tem 89.363 linhas e nenhuma trilha
específica para isso.
**Causa raiz:** a mudança de privilégio não tem gatilho de auditoria próprio.
**Caminho recomendado:** gatilho `AFTER UPDATE` em `profiles` que grave em `audit_logs` quando `is_active`,
`role`, `access_level` ou `permissions` mudarem, usando a mesma função `log_audit_event` que o resto do
sistema usa. **Atalho tentador a evitar:** registrar toda alteração de `profiles` — isso inunda a tabela, que
já tem 89 mil linhas, e torna a trilha inútil (é o problema de A-103).
**Arquivos:** nova migration.
**Não tocar / armadilhas:** o gatilho roda com o papel de quem alterou; garanta `SECURITY DEFINER` e
`search_path` fixo, como todas as 510 funções do banco já têm.
**Depende de:** 012 · **Libera:** —
**Risco e reversão:** baixo; `DROP TRIGGER` reverte.
**Aprovação humana antes do merge:** **sim** (DDL em produção).
**Como verificar:** em descartável, desativar um perfil e conferir
`select * from audit_logs where action like '%profile_privilege%' order by created_at desc limit 1`.

## Etapa 014 — Fechar a leitura do bucket `avatars` por propriedade do contato
**Onda 1 · Alta · Banco/Storage** · Achados: A-040
**Problema hoje:** a policy `avatars authenticated read` é `SELECT USING (bucket_id = 'avatars')` para
`authenticated`, sem filtro nenhum. O bucket tem **4.291 objetos** nomeados
`avatars/<identificador-do-contato>_<timestamp>.jpg`. Qualquer atendente lista o bucket e extrai a relação de
identificadores de ~4 mil clientes — exatamente o que a RLS de `contacts` existe para impedir.
**Causa raiz:** o arquivo derivado do contato não herdou a regra de visibilidade do contato.
**Caminho recomendado:** **esta etapa depende da 015** (reorganizar o caminho), porque não há como filtrar
por dono enquanto o nome do arquivo não carregar a conversa. Feita a 015, troque a policy de `SELECT` por uma
que resolva o contato a partir do caminho e aplique `can_edit_contact`, no mesmo formato içado que a policy
de `contacts` já usa (`can_edit_contact(assigned_to, queue_id, (select array_agg…), (select get_profile_id_for_user…), (select is_admin_or_supervisor…))`).
**Atalho tentador a evitar:** tornar o bucket público para "simplificar" — isso transforma um vazamento
interno em vazamento aberto. E não tente filtrar por `storage.foldername(name)[1] = auth.uid()`: o avatar é
do **contato**, não do usuário.
**Arquivos:** nova migration; policies de `storage.objects` para `bucket_id = 'avatars'`.
**Não tocar / armadilhas:** o cron `avatars-refresh` e a edge `batch-fetch-avatars` escrevem no bucket com
`service_role` — não quebre esse caminho.
**Depende de:** 015 · **Libera:** —
**Risco e reversão:** médio: política errada esconde o avatar de todo mundo. Reverter = restaurar a policy
anterior.
**Aprovação humana antes do merge:** **sim** (DDL em produção).
**Como verificar:** com token de atendente que não é dono de um contato X, pedir o objeto do avatar de X →
negado; o avatar de um contato da fila dele → permitido.

## Etapa 015 — Reorganizar o caminho dos objetos de `avatars` para carregar o contato
**Onda 1 · Média · Banco/Storage** · Achados: A-042
**Problema hoje:** os 4.291 objetos estão em `avatars/<identificador>_<timestamp>.jpg`; as policies de
`UPDATE`/`DELETE` esperam `(storage.foldername(name))[1] = auth.uid()`, que **nunca casa** — só a leitura
larga está em vigor.
**Causa raiz:** o layout de caminho foi escolhido antes de existir regra de acesso por contato.
**Caminho recomendado:** passe a gravar em `avatars/<contact_id>/<timestamp>.jpg` na edge
`batch-fetch-avatars` e migre os objetos existentes **copiando** (não movendo) numa rotina idempotente, com
a URL antiga ainda válida até a 016 concluir. Faça a migração em lotes e registre o progresso — são 4.291
objetos.
**Atalho tentador a evitar:** mover tudo de uma vez e atualizar `contacts.avatar_url` no mesmo passo: se a
cópia falhar no meio, 3,3 mil contatos ficam sem foto e sem caminho de volta.
**Arquivos:** `supabase/functions/batch-fetch-avatars/index.ts`; script de migração em `scripts/`.
**Não tocar / armadilhas:** não apague os objetos antigos nesta etapa (é a 017, depois da verificação).
**Depende de:** — · **Libera:** 014, 016
**Risco e reversão:** médio; a cópia é aditiva, então reverter é parar e apagar as cópias novas.
**Aprovação humana antes do merge:** **sim** (mexe em arquivo de produção em massa).
**Como verificar:** `select count(*) from storage.objects where bucket_id='avatars' and name like 'avatars/%/%'`
cresce até ~4.291 e os objetos antigos continuam lá.

## Etapa 016 — Corrigir a URL de avatar gravada: assinada, não `/object/public/`
**Onda 1 · Alta · Backend** · Achados: A-041
**Problema hoje:** `supabase/functions/batch-fetch-avatars/index.ts:123` grava URL `/object/public/…` para o
bucket `avatars`, que é **privado**. Medição: **3.279 dos 3.282** contatos com `avatar_url` têm esse formato
— a foto não carrega em lugar nenhum.
**Causa raiz:** uso de `getPublicUrl` em bucket privado.
**Caminho recomendado:** pare de gravar URL absoluta. Grave **o caminho do objeto** e deixe a tela pedir uma
URL assinada na hora de renderizar (`createSignedUrl`), que é o único formato que respeita a policy da etapa
014. Corrija também `src/components/settings/AvatarUpload.tsx:79`, que tem o mesmo erro e hoje é latente (os
10 perfis estão com `avatar_url` nulo).
**Atalho tentador a evitar:** tornar o bucket público para a URL funcionar — desfaz a etapa 014 e piora
A-040.
**Arquivos:** `supabase/functions/batch-fetch-avatars/index.ts`,
`src/components/settings/AvatarUpload.tsx`, e o utilitário de renderização de avatar.
**Não tocar / armadilhas:** `src/components/inbox/NewConversationModal.tsx:90` e
`src/components/inbox/ForwardMessageDialog.tsx:166` renderizam `contact.avatar_url` cru — passam a precisar
do mesmo utilitário (etapa 018).
**Depende de:** 015 · **Libera:** 017, 018
**Risco e reversão:** médio.
**Aprovação humana antes do merge:** não
**Como verificar:** depois do próximo run do cron `avatars-refresh`,
`select count(*) from contacts where avatar_url like '%/object/public/%'` → **0** (hoje 3.279).

## Etapa 017 — Reescrever os 3.279 `avatar_url` quebrados e remover as cópias antigas
**Onda 1 · Alta · Banco** · Achados: A-041
**Problema hoje:** mesmo com a 016, os 3.279 registros antigos continuam com URL morta.
**Causa raiz:** dado histórico gravado no formato errado.
**Caminho recomendado:** script idempotente que converte `avatar_url` para o novo caminho quando o objeto
correspondente existir, e grava `NULL` quando não existir (melhor sem foto do que com link morto). Só depois
de a conversão fechar em 100%, apague os objetos do layout antigo.
**Atalho tentador a evitar:** `update contacts set avatar_url = replace(...)` em massa sem conferir a
existência do objeto — você troca 3.279 links mortos por 3.279 links mortos diferentes.
**Arquivos:** script em `scripts/`; sem mudança de schema.
**Não tocar / armadilhas:** não apague objeto antes de a conversão estar verificada.
**Depende de:** 016 · **Libera:** —
**Risco e reversão:** médio — é escrita em massa em produção. Faça por lotes, com contagem antes e depois.
**Aprovação humana antes do merge:** **sim** (escrita em massa em dado de produção).
**Como verificar:** `select count(*) from contacts where avatar_url like '%/object/public/%'` → 0; e uma
amostra de 10 contatos com avatar carregando a imagem na tela.

## Etapa 018 — Centralizar a renderização de avatar num utilitário com URL assinada
**Onda 1 · Média · Interface** · Achados: A-041
**Problema hoje:** `src/components/inbox/NewConversationModal.tsx:90` e
`src/components/inbox/ForwardMessageDialog.tsx:166` renderizam `contact.avatar_url` cru; qualquer mudança de
formato quebra cada lugar separadamente.
**Causa raiz:** não existe um ponto único que transforme caminho em URL exibível.
**Caminho recomendado:** crie um utilitário (ou hook) que receba o caminho e devolva a URL assinada, com
estados de carregando e de falha, e use-o nos dois lugares acima e no componente de avatar da lista.
**Atalho tentador a evitar:** fazer a assinatura dentro de cada componente — multiplica chamadas ao storage
numa lista de 3.999 contatos.
**Arquivos:** novo utilitário em `src/lib/`; os dois componentes citados.
**Não tocar / armadilhas:** a lista da caixa de entrada é virtualizada; não assine URL por linha sem cache.
**Depende de:** 016 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** `npx vitest run` nos testes dos dois componentes, com o utilitário simulado.

## Etapa 019 — Conferir `can_download` na edge `get-call-recording`
**Onda 1 · Alta · Backend** · Achados: A-012
**Problema hoje:** `supabase/functions/get-call-recording/index.ts:168` devolve o stream do áudio sem olhar
`profiles.can_download`. Medição: o campo está **`false` nos 10 perfis** — a empresa desligou download para
todos, e a proibição vale só no navegador.
**Causa raiz:** a política de download foi implementada na interface e nunca no servidor.
**Caminho recomendado:** carregue o perfil do chamador (a função já resolve o JWT) e recuse com `403` quando
`can_download` for falso, **antes** de abrir o upstream. Use a mesma forma de erro das outras edges
(`errorResponse(...)`). **Atalho tentador a evitar:** checar no front e manter a edge aberta — é exatamente o
estado atual.
**Arquivos:** `supabase/functions/get-call-recording/index.ts`.
**Não tocar / armadilhas:** não bloqueie o caminho de `service_role` (cron de sincronização de chamadas usa
a mesma função); confirme antes se algum job depende dela.
**Depende de:** — · **Libera:** 020
**Risco e reversão:** baixo. Reverter = reverter a PR e redeployar.
**Aprovação humana antes do merge:** não
**Como verificar:** chamar a edge com JWT de um dos 10 perfis (todos com `can_download = false`) → `403`.
Depois `update profiles set can_download = true` num perfil de teste em descartável → `200`.

## Etapa 020 — Conferir `can_download` na edge `recover-message-media`
**Onda 1 · Alta · Backend** · Achados: A-012
**Problema hoje:** `supabase/functions/recover-message-media/index.ts:143` tem o mesmo defeito de 019.
**Causa raiz:** idem.
**Caminho recomendado:** repita exatamente o que a 019 fez, reaproveitando o trecho de checagem (extraia-o
para `supabase/functions/_shared/` se as duas ficarem iguais — essa é a única extração autorizada aqui).
**Arquivos:** `supabase/functions/recover-message-media/index.ts`, possivelmente um helper em `_shared/`.
**Não tocar / armadilhas:** esta edge hoje **não tem chamador** (A-091); a etapa 157 vai ligá-la a um botão.
Corrigir a autorização antes de ligar é a ordem certa.
**Depende de:** 019 · **Libera:** 157
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** mesma verificação da 019, apontando para esta função.

## Etapa 021 — Exigir papel para a senha do tronco SIP
**Onda 1 · Alta · Backend** · Achados: A-013
**Problema hoje:** `supabase/functions/get-sip-password/index.ts:82` devolve
`{ server, user, wsPort, password, profileId }` a **qualquer** JWT válido. Todos os 11 usuários, inclusive
quem nunca usa telefone, recebem a senha do ramal — visível no DevTools.
**Causa raiz:** a função foi escrita como "quem está logado pode discar" e a empresa não tem todos discando.
**Caminho recomendado:** introduza o critério de quem pode discar e aplique na edge. O mais próximo do que já
existe é uma coluna/flag de perfil (há precedente em `can_download`) ou a presença de credencial própria em
`voip_profile_credentials` (tabela que já existe, com RLS ligada e sem policies — só `service_role`). Prefira
a segunda: quem não tem credencial cadastrada não recebe senha nenhuma. **Atalho tentador a evitar:** exigir
`is_admin_or_supervisor` — isso não resolve, porque atendente é justamente quem precisa discar; o critério é
"tem ramal", não "é chefe".
**Arquivos:** `supabase/functions/get-sip-password/index.ts`.
**Não tocar / armadilhas:** não registre o valor da senha em log nenhum; a função já devolve no corpo e isso
é inevitável — o que não pode é aparecer em log ou em mensagem de erro.
**Depende de:** — · **Libera:** 022
**Risco e reversão:** médio: errar o critério tira o telefone de quem usa. Confirme com o dono quem deve
discar antes de mergear.
**Aprovação humana antes do merge:** **sim** (muda quem consegue usar a telefonia; decisão de negócio).
**Como verificar:** chamar a edge com JWT de um perfil sem credencial → `403`; com credencial → `200`.

## Etapa 022 — Rotacionar a senha do tronco SIP depois de fechar o acesso
**Onda 1 · Alta · Infraestrutura** · Achados: A-013
**Problema hoje:** a senha atual já circulou para todos os 11 usuários; fechar a porta não invalida o que
saiu.
**Causa raiz:** credencial compartilhada, sem rotação.
**Caminho recomendado:** rotacionar no provedor de telefonia e atualizar o segredo da edge por
`supabase secrets set` (ou pelo painel). **Nunca** coloque o valor em código, commit, PR ou resposta.
**Atalho tentador a evitar:** rotacionar antes da etapa 021 — você derruba o telefone de todos e a senha nova
volta a circular para os 11.
**Arquivos:** nenhum no repositório (só segredo do serviço).
**Não tocar / armadilhas:** avise o dono antes: durante a troca, nenhuma chamada sai.
**Depende de:** 021 · **Libera:** —
**Risco e reversão:** alto no momento da troca (telefonia para). Combine janela com o dono.
**Aprovação humana antes do merge:** **sim** (segredo e infraestrutura).
**Como verificar:** uma chamada de teste real sai depois da troca, e a senha antiga deixa de registrar no
provedor.

## Etapa 023 — Tirar `group-invite-code` e `group-participants` da lista de ações de leitura livre
**Onda 1 · Média · Backend** · Achados: A-014
**Problema hoje:** `supabase/functions/_shared/evolution-control-authz.ts:183` inclui `group-invite-code`,
`group-participants`, `check-numbers` e `list-instances` em `READ_ACTIONS`, e
`supabase/functions/evolution-api/index.ts:239` exige só JWT para elas.
**Causa raiz:** "leitura" foi tratada como inofensiva; gerar convite de grupo não é leitura inofensiva.
**Caminho recomendado:** mova `group-invite-code` e `check-numbers` para o conjunto que exige
admin/supervisor (o arquivo já tem essa distinção para as ações de controle). Mantenha `list-instances` e
`status` livres — a tela do atendente precisa delas. **Atalho tentador a evitar:** mover todas as
`READ_ACTIONS` de uma vez: isso quebra o banner de conexão e a lista de instâncias do atendente.
**Arquivos:** `supabase/functions/_shared/evolution-control-authz.ts`.
**Não tocar / armadilhas:** há teste de contrato das edges no CI (`edge-contracts`); rode-o.
**Depende de:** — · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** `npx vitest run` nos testes de `evolution-control-authz`; e chamada da ação
`group-invite-code` com JWT de atendente → negada.

## Etapa 024 — Checar propriedade do contato no primeiro tick de `copilot-live`
**Onda 1 · Alta · Backend** · Achados: A-015
**Problema hoje:** `supabase/functions/copilot-live/index.ts:108,128` consulta `conversation_tasks`
(`select title, remind_at … eq contact_id, payload.contact_id`) com o cliente de **service_role**
(instanciado em `:41`) antes de qualquer checagem de propriedade. Um atendente informa o id de um contato de
outro e lê os compromissos marcados com aquele cliente.
**Causa raiz:** a função usa `service_role` para tudo e só valida propriedade depois de já ter lido.
**Caminho recomendado:** antes de qualquer leitura de dado do contato, chame
`public.is_contact_visible_to_user(contact_id, <uid do JWT>)` e recuse com `403` se não for verdadeiro. Essa
função existe, é `SECURITY DEFINER` e implementa exatamente a regra do dono. **Atalho tentador a evitar:**
trocar o cliente de `service_role` por um cliente com o JWT do usuário e confiar na RLS — a função precisa de
`service_role` para escrever a sessão do copiloto; a correção é a guarda, não o cliente.
**Arquivos:** `supabase/functions/copilot-live/index.ts`.
**Não tocar / armadilhas:** esta edge **não é a que executa** o copiloto hoje (quem executa é
`_shared/copilot-tick.ts` pelo worker — A-061). Corrija aqui de todo modo: a função está publicada e
chamável. A unificação das duas é a etapa 196.
**Depende de:** — · **Libera:** 196
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** chamar a edge com JWT de atendente e `contact_id` de contato de outro atendente → `403`;
com contato da fila dele → `200`.

## Etapa 025 — Criar o gatilho que bane no Auth quando o perfil é desativado
**Onda 1 · Alta · Banco** · Achados: A-016
**Problema hoje:** `supabase/functions/webauthn/index.ts:125` afirma em comentário que "conta desativada é
BANIDA no Auth (trigger `trg_profile_deactivate_ban`, PD-03)" e `isBanned()` só olha
`account.banned_until`. **O gatilho não existe em produção.** Hoje ninguém tem passkey (0 registros).
**Causa raiz:** a edge foi escrita contra uma guarda planejada que nunca foi criada.
**Caminho recomendado:** crie o gatilho que o código já pressupõe: `AFTER UPDATE OF is_active ON profiles`,
quando passa a falso, preenche `banned_until` do usuário correspondente em `auth.users`. Confirme primeiro se
o papel do banco pode escrever em `auth.users` neste projeto; se não puder, a alternativa é a edge consultar
`profiles.is_active` diretamente — nesse caso **mude também o comentário**, que hoje documenta algo falso.
**Atalho tentador a evitar:** apagar o comentário e deixar como está: a porta continua aberta para o primeiro
usuário que cadastrar passkey.
**Arquivos:** nova migration; eventualmente `supabase/functions/webauthn/index.ts`.
**Não tocar / armadilhas:** o snapshot registra que o papel usado não tem `USAGE` em `auth` — teste isso
antes de assumir que o gatilho é possível. Se não for, escolha a alternativa e diga no corpo da PR.
**Depende de:** — · **Libera:** 026
**Risco e reversão:** médio: errar pode banir usuário ativo. Teste em descartável.
**Aprovação humana antes do merge:** **sim** (DDL em produção, mexe em autenticação).
**Como verificar:** em descartável, desativar um perfil e conferir `banned_until` preenchido; tentar login por
passkey → negado.

## Etapa 026 — Fazer a edge `webauthn` recusar perfil inativo mesmo sem o banimento
**Onda 1 · Média · Backend** · Achados: A-016
**Problema hoje:** a edge depende exclusivamente de `banned_until`, um sinal que pode não ser preenchido.
**Causa raiz:** uma única fonte de verdade frágil para "pode entrar".
**Caminho recomendado:** acrescente a checagem de `profiles.is_active` em `isBanned()` (ou ao lado dela),
mantendo a de `banned_until` — defesa em duas camadas, que é o padrão que `auth-login/index.ts:347` já usa.
**Arquivos:** `supabase/functions/webauthn/index.ts`.
**Não tocar / armadilhas:** não altere o fluxo de registro de passkey nesta etapa.
**Depende de:** 025 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** teste de unidade da edge com perfil inativo e `banned_until` nulo → recusa.

## Etapa 027 — Criar um verificador compartilhado de perfil ativo para as edges
**Onda 1 · Média · Backend** · Achados: A-017
**Problema hoje:** 18 edges validam o JWT e seguem sem reconferir `profiles.is_active`; ao desligar alguém, a
pessoa continua por até uma hora (vida do JWT) enviando mensagens, disparando campanhas e consultando a base
externa.
**Causa raiz:** a checagem está implementada caso a caso nas edges novas e ausente nas antigas.
**Caminho recomendado:** escreva **um** helper em `supabase/functions/_shared/` que, dado o JWT já validado,
devolva o perfil e recuse se `is_active` for falso — no mesmo estilo dos helpers que já existem ali
(`cron-secret-auth.ts`, `evolution-control-authz.ts`). Esta etapa entrega **só o helper e seu teste**; as
edges entram nas etapas 028 e 029, em dois lotes, para que uma falha não derrube 18 funções de uma vez.
**Atalho tentador a evitar:** editar as 18 edges nesta mesma PR.
**Arquivos:** novo arquivo em `supabase/functions/_shared/` + teste.
**Não tocar / armadilhas:** não acrescente consulta extra ao banco em caminho de alta frequência sem cache
curto; `message-delivery` roda por mensagem.
**Depende de:** — · **Libera:** 028, 029
**Risco e reversão:** nenhum (código novo, sem consumidor).
**Aprovação humana antes do merge:** não
**Como verificar:** `npx vitest run` no teste novo do helper.

## Etapa 028 — Aplicar o verificador de perfil ativo nas 6 edges de maior risco
**Onda 1 · Alta · Backend** · Achados: A-017
**Problema hoje:** as seis que permitem agir em nome da empresa: `evolution-api/index.ts:94`,
`talkx-send/index.ts:194`, `multiplix-send/index.ts:209`, `external-db-proxy/index.ts:56`,
`external-db-bridge/index.ts:172`, `revoke-auth-sessions/index.ts:251`.
**Causa raiz:** idem 027.
**Caminho recomendado:** use o helper da 027 em cada uma, logo após a validação do JWT, antes de qualquer
efeito. Não altere mais nada nessas funções.
**Arquivos:** as 6 edges citadas.
**Não tocar / armadilhas:** `revoke-auth-sessions` pode ser chamada por admin para derrubar a sessão de
alguém já desativado — garanta que o **chamador** é checado, não o alvo.
**Depende de:** 027 · **Libera:** —
**Risco e reversão:** médio: erro aqui bloqueia operação legítima. Teste cada uma com perfil ativo antes de
mergear.
**Aprovação humana antes do merge:** não
**Como verificar:** para cada edge, chamada com JWT de perfil ativo → comportamento inalterado; com perfil
desativado em descartável → `403`.

## Etapa 029 — Aplicar o verificador de perfil ativo nas 12 edges restantes
**Onda 1 · Média · Backend** · Achados: A-017
**Problema hoje:** `copilot-live/index.ts:51`, `migrate-media-storage/index.ts:115`,
`bitrix-api/index.ts:115`, `talkx-report/index.ts:78`, `get-call-recording/index.ts:139`,
`invite-user/index.ts:89`, `connection-health-check/index.ts:648`, `evolution-sync`, `send-email`,
`talkx-ai`, `recover-corrupted-audios`, `cleanup-rate-limit-logs`.
**Causa raiz:** idem 027.
**Caminho recomendado:** igual à 028. Separe em uma PR própria para que a 028 possa ser mergeada e observada
antes.
**Arquivos:** as 12 edges citadas.
**Não tocar / armadilhas:** várias dessas também aceitam `x-cron-secret`; o helper **não** deve rodar no
caminho de cron (não há perfil). Trate os dois caminhos.
**Depende de:** 028 · **Libera:** —
**Risco e reversão:** médio.
**Aprovação humana antes do merge:** não
**Como verificar:** idem 028, e os jobs de cron correspondentes continuam passando (confira a próxima
execução de cada um em `cron.job_run_details`).

## Etapa 030 — Criar a função de eliminação definitiva de contato (LGPD)
**Onda 1 · Crítica · Banco** · Achados: A-020, A-103
**Problema hoje:** não existe eliminação física. `delete_contact`/`delete_contacts` só preenchem
`deleted_at`; mensagens, mídia e gravações ficam. **1.022 contatos** estão nesse estado, e a tela de
privacidade promete remoção permanente em 30 dias sem ter o que executar.
**Causa raiz:** a etapa final do ciclo de vida do dado nunca foi construída.
**Caminho recomendado:** **antes de escrever**, leve ao dono a lista do que será eliminado — ele precisa
decidir: contato, mensagens, mídia nos buckets (`whatsapp-media`, `audio-messages`), gravações em `calls`,
linhas em `_bkp_261023` (etapa 032), e o que fica como registro (o `contact_deletion_audit` deve guardar que
houve exclusão, sem o dado pessoal). Com a decisão em mãos, escreva uma função `SECURITY DEFINER` **só para
admin**, idempotente, que elimine na ordem das dependências e registre em `contact_deletion_audit`.
**Atalho tentador a evitar:** `DELETE FROM contacts` e confiar em `ON DELETE CASCADE` — as mídias em storage
não são linha de tabela e ficariam órfãs para sempre; e várias FKs do sistema não têm cascade.
**Arquivos:** nova migration.
**Não tocar / armadilhas:** não mexa em `delete_contact`/`delete_contacts` (continuam sendo a ocultação do
dia a dia, que é o certo). Não acione nada automaticamente.
**Depende de:** 006 · **Libera:** 031, 032
**Risco e reversão:** **o mais alto do plano** — exclusão definitiva não tem volta. Exija do dono a lista
aprovada por escrito na PR, e teste exclusivamente em backend descartável.
**Aprovação humana antes do merge:** **sim** (deleção de dado em produção, decisão de negócio).
**Como verificar:** em descartável, criar contato com mensagem, mídia e chamada, rodar a função e conferir
que as quatro contagens vão a zero e que `contact_deletion_audit` ganhou uma linha sem dado pessoal.

## Etapa 031 — Criar a fila de pedidos de exclusão e a tela do admin
**Onda 1 · Alta · Banco + Interface** · Achados: A-103
**Problema hoje:** `src/components/compliance/LGPDComplianceView.tsx:35-56` só chama
`log_audit_event({ p_action: 'gdpr_deletion_request' })` e responde "um administrador irá processar em até 30
dias". Não há tabela, fila, notificação nem tela. `audit_logs` tem **89.363 linhas** e **0** com essa ação (o
recurso nunca foi usado). O prazo da decisão do dono e da LGPD é **15** dias, não 30.
**Causa raiz:** o pedido foi registrado como evento de auditoria em vez de item de trabalho.
**Caminho recomendado:** tabela `data_deletion_requests` (solicitante, data, estado, quem atendeu, data de
atendimento), com RLS: o usuário vê e cria o próprio pedido; admin vê todos e muda o estado. Tela de admin
listando pendentes com o prazo restante, e o botão que chama a função da etapa 030. Corrija o texto para 15
dias. Siga o formato de `password_reset_requests`, que já é exatamente esse padrão (pedido do usuário →
revisão do admin), inclusive nas policies por comando.
**Atalho tentador a evitar:** filtrar `audit_logs` por ação e chamar isso de fila — 89 mil linhas, sem estado
e sem dono.
**Arquivos:** nova migration; nova tela em `src/components/admin/`;
`src/components/compliance/LGPDComplianceView.tsx`.
**Não tocar / armadilhas:** não acione a eliminação automaticamente ao criar o pedido — o dono decidiu
revisão humana.
**Depende de:** 030 · **Libera:** 033
**Risco e reversão:** baixo até o botão existir.
**Aprovação humana antes do merge:** **sim** (DDL em produção).
**Como verificar:** criar pedido como usuário comum, ver na tela do admin, e confirmar
`select count(*) from data_deletion_requests where status='pending'` = 1.

## Etapa 032 — Remover o schema `_bkp_261023`
**Onda 1 · Alta · Banco** · Achados: A-021
**Problema hoje:** o schema tem 9 tabelas, **todas com RLS desligado e 0 policies**.
`_bkp_261023.contacts` guarda **3.730 linhas** com telefone, e-mail, endereço e coordenadas — e **620 delas
são de contatos que hoje estão com `deleted_at`** na tabela viva. Alcance verificado: `anon` e
`authenticated` **não** têm `USAGE` no schema, e os grants são só de `postgres` — não é falha de acesso, é
retenção indevida.
**Causa raiz:** backup operacional de uma migration de 2026-10-23 que nunca foi removido e ficou fora do
inventário de dados pessoais.
**Caminho recomendado:** confirme com o dono que o backup não é mais necessário (a migration que o originou
foi aplicada há um mês e o sistema roda). Então `DROP SCHEMA _bkp_261023 CASCADE` numa migration própria,
com o `pg_dump` do schema anexado ao histórico da PR **fora do repositório** se o dono quiser guardar.
**Atalho tentador a evitar:** ligar RLS nas 9 tabelas e deixar o dado lá — não resolve a retenção, só esconde.
**Arquivos:** nova migration.
**Não tocar / armadilhas:** confirme que nenhuma função ou view referencia o schema
(`select ... from pg_depend` ou grep em `pg_get_functiondef` por `_bkp_261023`) antes do `DROP`.
**Depende de:** 030 · **Libera:** —
**Risco e reversão:** **alto e irreversível** — isso apaga 3.730 linhas de backup, sem volta. Pergunte ao
dono em uma linha e espere a resposta.
**Aprovação humana antes do merge:** **sim** (deleção de dado em produção).
**Como verificar:** `select count(*) from pg_namespace where nspname='_bkp_261023'` → **0**.

## Etapa 033 — Incluir `_bkp_261023` e os buckets na eliminação definitiva
**Onda 1 · Média · Banco** · Achados: A-021, A-020
**Problema hoje:** mesmo com a etapa 030, se o schema de backup existir, o dado volta a estar em dois lugares.
**Causa raiz:** a função de eliminação precisa conhecer todos os depósitos.
**Caminho recomendado:** se a etapa 032 removeu o schema, esta etapa só documenta a lista de depósitos na
função (comentário + README). Se o dono decidir **manter** o backup, a função de 030 passa a eliminar lá
também.
**Arquivos:** migration de ajuste da função de 030; `docs/agentes/banco.md`.
**Não tocar / armadilhas:** —
**Depende de:** 032 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** **sim** (DDL em produção).
**Como verificar:** em descartável, rodar a eliminação e conferir que nenhuma linha do contato sobra em
nenhum schema (`select ... from information_schema.tables` varrendo por `contact_id`).

## Etapa 034 — Trocar a autenticação do N8N em `sync-call-records` por um segredo dedicado
**Onda 1 · Crítica · Backend/Infraestrutura** · Achados: A-056
**Problema hoje:** `supabase/functions/sync-call-records/index.ts:156-160` compara o Bearer recebido com
`SUPABASE_SERVICE_ROLE_KEY` (`timingSafeStringEqual`). Isso significa que o N8N **guarda a chave que ignora
toda a RLS** só para chamar este endpoint. O comentário no código admite a escolha: "exige a service_role
(segredo que ja existe, nenhum novo)".
**Causa raiz:** reaproveitou-se um segredo existente como senha de entrada, em vez de criar um segredo com o
poder mínimo necessário.
**Caminho recomendado:** crie um segredo novo e exclusivo desta integração (ex.: `SYNC_CALLS_SHARED_SECRET`)
e passe a comparar com ele, mantendo `timingSafeStringEqual`. Dentro da função, continue usando
`SUPABASE_SERVICE_ROLE_KEY` para escrever no banco — ela só não pode mais ser **a senha de entrada**. O
repositório já tem exatamente esse padrão: `_shared/cron-secret-auth.ts` e os jobs que mandam
`x-cron-secret` do vault. **Atalho tentador a evitar:** aceitar os dois segredos "por compatibilidade" —
enquanto a `service_role` for aceita, ela continua tendo de estar no N8N.
**Arquivos:** `supabase/functions/sync-call-records/index.ts`; segredo novo por `supabase secrets set` (nunca
no repositório).
**Não tocar / armadilhas:** o cron `sync-call-records` (se houver) e o N8N precisam ser atualizados **na mesma
janela**; combine com o dono. Nenhum valor de segredo entra em código, commit, PR ou mensagem.
**Depende de:** — · **Libera:** 035
**Risco e reversão:** médio: durante a troca, a sincronização de chamadas para. Reverter = reaceitar o
segredo antigo temporariamente.
**Aprovação humana antes do merge:** **sim** (segredos e infraestrutura).
**Como verificar:** chamada com o segredo novo → `200`; chamada com a `service_role` → `401`. Depois,
`select count(*) from calls where created_at > now() - interval '1 day'` continua crescendo.

## Etapa 035 — Rotacionar a `service_role` depois que ela sair do N8N
**Onda 1 · Crítica · Infraestrutura** · Achados: A-056
**Problema hoje:** a chave já está guardada numa ferramenta de terceiro; trocar o modo de autenticação não
invalida a cópia que está lá.
**Causa raiz:** credencial de poder total compartilhada com sistema externo.
**Caminho recomendado:** depois da 034 estar em produção e verificada, rotacione a `service_role` no painel do
Supabase e atualize **todos** os consumidores legítimos: segredos das edge functions, segredos dos workflows
do GitHub e o que mais o dono apontar. Levante a lista de consumidores **antes** de rotacionar.
**Atalho tentador a evitar:** rotacionar primeiro e descobrir os consumidores pelos erros — isso derruba
webhook, cron e deploy ao mesmo tempo.
**Arquivos:** nenhum no repositório.
**Não tocar / armadilhas:** a chave aparece em `Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")` em várias edges e
provavelmente em segredos de Actions; mapeie tudo antes. Nunca imprima o valor.
**Depende de:** 034 · **Libera:** —
**Risco e reversão:** **alto** — rotação mal planejada para webhook, cron e deploy. Janela combinada com o
dono, com lista de consumidores pronta.
**Aprovação humana antes do merge:** **sim** (segredos e infraestrutura).
**Como verificar:** após a rotação, um job de cada tipo (cron, webhook, deploy) roda com sucesso; a chave
antiga passa a dar `401`.

## Etapa 036 — Exigir papel nas quatro rotas de supervisão
**Onda 1 · Média · Interface** · Achados: A-019
**Problema hoje:** `src/routes/AppRoutes.tsx:110-140` — `/queue/:id`, `/queues/comparison`, `/sla` e
`/sla/history` usam `<ProtectedRoute>` **sem** `requiredRoles`, enquanto as mesmas telas pelo menu (`?view=`)
exigem admin/supervisor. No banco, `queues` e `sla_configurations` têm `SELECT USING true` para
`authenticated`, então o dado carrega de verdade.
**Causa raiz:** o controle de papel vive no menu (`NavigationService.canAccess`) e não na rota.
**Caminho recomendado:** passe `requiredRoles={['admin','supervisor']}` nas quatro rotas, usando a mesma
forma de `/admin/roles`. Confirme no `NavigationService` qual é o papel exigido por `?view=` de cada uma e
use exatamente o mesmo — a inconsistência é o defeito, então as duas portas precisam concordar.
**Atalho tentador a evitar:** restringir a leitura de `queues`/`sla_configurations` no banco: a caixa de
entrada do atendente lê as duas (A-006 trata do caso legítimo).
**Arquivos:** `src/routes/AppRoutes.tsx`.
**Não tocar / armadilhas:** `/queue/:id` pode ser aberto por link de notificação; confirme que o atendente
não precisa dessa tela antes de fechá-la. Se precisar, o certo é um papel por rota, não deixar aberto.
**Depende de:** — · **Libera:** —
**Risco e reversão:** baixo; reverter = reverter a PR.
**Aprovação humana antes do merge:** não
**Como verificar:** `npx vitest run` no teste de rotas (ou um novo) afirmando redirecionamento para
`/access-denied` com papel `agent` nas quatro rotas.

## Etapa 037 — Decidir e aplicar a visibilidade dos três buckets públicos
**Onda 1 · Baixa · Banco/Storage** · Achados: A-043
**Problema hoje:** `audio-memes`, `custom-emojis` e `stickers` têm `public = true` — qualquer um com o link
baixa sem login. É conteúdo interno enviado por atendente, não conversa de cliente.
**Causa raiz:** buckets criados públicos para simplificar a renderização.
**Caminho recomendado:** leve ao dono a pergunta em uma linha ("áudio, figurinha e emoji internos podem ser
baixados por quem tem o link, sem login — fechar?"). Se ele fechar, troque para privado e passe a renderizar
com URL assinada usando o utilitário da etapa 018. Se mantiver, registre a decisão em
`docs/contexto/regras/manual/regras.md` para não reaparecer em auditoria futura.
**Atalho tentador a evitar:** fechar sem trocar a renderização — as figurinhas e emojis param de aparecer no
chat.
**Arquivos:** nova migration (se fechar); utilitário de renderização.
**Não tocar / armadilhas:** `stickers` e `custom-emojis` são usados dentro do compositor de mensagem; teste o
chat depois.
**Depende de:** 018 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** **sim** (decisão de negócio).
**Como verificar:** `select id, public from storage.buckets where public` devolve o resultado combinado; e
uma figurinha aparece no chat.

## Etapa 038 — Tornar a CSP de produção efetiva
**Onda 1 · Média · Infraestrutura** · Achados: A-050
**Problema hoje:** `vercel.json:50` define apenas `Content-Security-Policy-Report-Only`; **não existe** o
header `Content-Security-Policy`. A guarda `scripts/ci/vercel-config.unit.mjs:52` aprova a política sem
notar isso. Um script injetado executaria e apenas geraria relatório.
**Causa raiz:** a política foi publicada em modo observação para coletar violações e nunca promovida.
**Caminho recomendado:** antes de promover, **leia os relatórios** que a edge `csp-report` recebeu — a
política atual pode estar quebrando recursos legítimos (Mapbox, ElevenLabs, Supabase realtime, Vercel Speed
Insights). Se não houver relatório guardado, promova primeiro num deploy de preview e navegue pelas telas
principais. Só então acrescente `Content-Security-Policy` com o mesmo valor, **mantendo** o `Report-Only`
durante uma semana. **Atalho tentador a evitar:** renomear a chave direto em `vercel.json` e mergear — se a
política estiver errada, o aplicativo inteiro para de carregar em produção no mesmo minuto.
**Arquivos:** `vercel.json`; `scripts/ci/vercel-config.unit.mjs` (a guarda passa a exigir o header efetivo).
**Não tocar / armadilhas:** merge em `main` publica na hora. Faça por preview antes.
**Depende de:** — · **Libera:** 039
**Risco e reversão:** **alto** — CSP errada derruba a aplicação inteira. Reverter = remover o header efetivo e
redeployar.
**Aprovação humana antes do merge:** **sim** (infraestrutura, risco de indisponibilidade).
**Como verificar:** no deploy de preview, navegar por caixa de entrada, contatos, campanhas, mapa e chamada
de voz com o console aberto: nenhuma violação bloqueante. Em produção, `curl -I` mostra os dois headers.

## Etapa 039 — Fazer a guarda do `vercel.json` exigir CSP efetiva
**Onda 1 · Baixa · CI** · Achados: A-050
**Problema hoje:** `scripts/ci/vercel-config.unit.mjs:52` aceita `Report-Only` como se fosse política ativa —
o CI garante por escrito algo que não é verdade.
**Causa raiz:** a guarda verifica a presença de uma chave, não o efeito dela.
**Caminho recomendado:** a guarda passa a exigir a chave `Content-Security-Policy` e a tratar `Report-Only`
como complemento opcional.
**Arquivos:** `scripts/ci/vercel-config.unit.mjs`.
**Não tocar / armadilhas:** não mergeie esta etapa antes da 038, senão o CI fica vermelho na `main`.
**Depende de:** 038 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** **sim** (mexe em CI).
**Como verificar:** `node --test scripts/ci/vercel-config.unit.mjs` passa com o `vercel.json` novo e falha com
o antigo.

## Etapa 040 — Dar policy de `INSERT` a `department_audit_logs`
**Onda 1 · Média · Banco** · Achados: A-038
**Problema hoje:** a tabela só tem policy de `SELECT`; o front faz três `INSERT`
(`src/hooks/team-chat/useDepartmentManagement.ts:159,183,207`) e **descarta o erro**, então a auditoria de
departamento nunca grava. Hoje é latente (0 departamentos).
**Causa raiz:** o endurecimento da tabela removeu a escrita e a tela continuou tentando escrever.
**Caminho recomendado:** decida onde a escrita deve morar. O padrão do repositório para auditoria é
**gravar pelo servidor**: `log_audit_event` é `SECURITY DEFINER` e nenhuma tela escreve em `audit_logs` direto.
Siga isso: crie uma função `SECURITY DEFINER` que registre o evento de departamento e chame-a do front, em
vez de abrir `INSERT` na tabela. **Atalho tentador a evitar:** criar policy de `INSERT` para `authenticated` —
isso deixa qualquer um forjar linha de auditoria, o que é pior do que não ter auditoria.
**Arquivos:** nova migration; `src/hooks/team-chat/useDepartmentManagement.ts`.
**Não tocar / armadilhas:** a etapa 041 trata de qual coluna decide o papel nessa tabela; não misture.
**Depende de:** — · **Libera:** 041, 183
**Risco e reversão:** baixo (tabela vazia).
**Aprovação humana antes do merge:** **sim** (DDL em produção).
**Como verificar:** em descartável, adicionar alguém a um departamento e conferir
`select count(*) from department_audit_logs` = 1.

## Etapa 041 — Fazer a policy de `department_audit_logs` decidir papel por `user_roles`
**Onda 1 · Média · Banco** · Achados: A-059
> **Revalidado em 01/12/2026:** o achado foi **refutado**: `profiles.role` é projeção mantida pelo gatilho
> `sync_profile_role` e há **0 divergentes** em produção. Esta etapa deixa de ser correção e passa a ser
> endurecimento opcional — leve ao dono antes de gastar DDL. Ver A-059.

**Problema hoje:** a policy decide por `profiles.role` (coluna-sombra) em vez de `user_roles`
(`supabase/migrations/20261107143000_…sql:31`). Medição: há **1** divergência entre as duas fontes, e ela é
benigna (um perfil com `user_roles = agent,supervisor` e `profiles.role = supervisor`), mas promover ou
rebaixar alguém pelo caminho oficial não muda o que essa policy libera.
**Causa raiz:** duas fontes de verdade para papel.
**Caminho recomendado:** troque a condição da policy para `is_admin_or_supervisor(auth.uid())`, que já lê
`user_roles` e é o que ~120 funções usam. Faça o mesmo em `talkx_test_sends_owner_admin_read`.
**Atalho tentador a evitar:** sincronizar `profiles.role` com `user_roles` por gatilho — isso perpetua a
coluna-sombra; a etapa 120 trata de aposentá-la.
**Arquivos:** nova migration; as duas policies.
**Não tocar / armadilhas:** não remova `profiles.role` nesta etapa — várias telas ainda contam por ela
(A-059 lista quais).
**Depende de:** 040 · **Libera:** 120
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** **sim** (DDL em produção).
**Como verificar:** em descartável, promover alguém só em `user_roles` e confirmar que a leitura da auditoria
de departamento passa a funcionar para essa pessoa.

## Etapa 042 — Corrigir a policy de `talkx_test_sends` que compara `auth.uid()` com `profiles.id`
**Onda 1 · Baixa · Banco** · Achados: A-072
**Problema hoje:** o ramo de admin da policy compara id de usuário do Auth com id de perfil — nunca pode ser
verdadeiro. A tabela está vazia, então ninguém esbarrou nisso.
**Causa raiz:** confusão entre `auth.uid()` e `profiles.id`, que são identificadores diferentes.
**Caminho recomendado:** use `get_profile_id_for_user(auth.uid())` para a comparação de dono e
`is_admin(auth.uid())` para o ramo de admin — é o padrão que a policy de `copilot_sessions_own` já usa
(`profile_id IN (SELECT id FROM profiles WHERE user_id = auth.uid())`).
**Arquivos:** nova migration.
**Não tocar / armadilhas:** há outras duas policies com o mesmo erro (`vendor_own_sessions`,
`vendor_own_insights` em `copilot_sessions`/`copilot_insights`) — elas são tratadas na etapa 287, como
limpeza; aqui corrija só `talkx_test_sends`.
**Depende de:** — · **Libera:** 161
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** **sim** (DDL em produção).
**Como verificar:** em descartável, inserir uma linha e confirmar que o admin a lê.

## Etapa 043 — Levantar e documentar onde cada segredo de servidor está hoje
**Onda 1 · Média · Infraestrutura** · Achados: A-055, A-056
> **Revalidado em 01/12/2026:** inalterada. Ressalva nova: o inventário não pode ser fechado pelo lado da
> Vercel nesta sessão (o conector não alcança o projeto `zapp_web_v2`). Ver A-055.

**Problema hoje:** não existe um inventário de onde cada segredo vive. A auditoria encontrou 36 nomes lidos
por `Deno.env.get` nas edges, a `service_role` dentro do N8N (A-056) e um workflow de limpeza da Vercel que,
pela leitura, não tem permissão de escrever (A-055, **hipótese não verificada** — a conta Vercel desta
auditoria não via o projeto).
**Causa raiz:** segredos foram adicionados conforme a necessidade, sem registro central.
**Caminho recomendado:** produza um documento em `docs/agentes/` listando, **por nome e local** (nunca por
valor): os segredos das edge functions, os de Actions, os da Vercel e os de terceiros (N8N, Evolution). Use
`github_list_actions_secrets` e `supabase secrets list` para os dois primeiros; para a Vercel, peça ao dono o
acesso ou a lista. Marque cada um como "em uso por X" ou "não encontrado em uso".
**Atalho tentador a evitar:** imprimir valor de segredo em qualquer lugar — nem em log local.
**Arquivos:** novo documento em `docs/agentes/`.
**Não tocar / armadilhas:** não remova nenhum segredo nesta etapa; só inventarie.
**Depende de:** — · **Libera:** 044
**Risco e reversão:** nenhum (só documentação).
**Aprovação humana antes do merge:** não
**Como verificar:** o documento lista cada nome e onde ele vive, e a soma bate com `supabase secrets list` e
com a lista de segredos de Actions.

## Etapa 044 — Confirmar o escopo do token de limpeza de variáveis da Vercel
**Onda 1 · Alta · Infraestrutura** · Achados: A-055
> **Revalidado em 01/12/2026:** continua necessária e o bloqueio está medido com precisão. O conector Vercel
> desta sessão **está na equipe certa** (`juca` / slug `juca1` / `team_QyN41X0q8hrqhW80AwokbFLv`, a mesma do
> projeto), mas **não vê o projeto**: `GET /v9/projects/zapp_web_v2` → **404 not_found**,
> `GET /v10/projects/prj_J4wb…/env` → **404 not_found**, `list_projects` → **0 projetos**. Não é conta errada:
> é **escopo de projeto não concedido ao conector**. Primeiro passo desta etapa: pedir ao dono acesso do
> conector ao projeto `zapp_web_v2` (ou um token com esse acesso) — sem isso ela não fecha. Ver A-055.

**Problema hoje:** `.github/workflows/vercel-env-cleanup.yml:54` entrega ao
`scripts/ci/vercel-env-cleanup.mjs` um token que, pela leitura do workflow, não tem permissão de escrita.
**Esta etapa existe porque a auditoria não conseguiu verificar:** a conta Vercel disponível não enxergava o
projeto `zapp_web_v2`.
**Causa raiz:** não verificado.
**Caminho recomendado:** com acesso ao projeto correto, liste as variáveis de ambiente e tente a operação de
remoção em modo de teste. Se o token for somente leitura, troque-o por um com escopo de escrita **restrito
ao projeto** e rode a limpeza. Se já for de escrita, o achado cai e você registra isso no progresso.
**Atalho tentador a evitar:** criar um token de conta inteira para "garantir" — escopo mínimo por projeto.
**Arquivos:** `.github/workflows/vercel-env-cleanup.yml` (se o token mudar).
**Não tocar / armadilhas:** remover variável errada da Vercel derruba o front no próximo build.
**Depende de:** 043 · **Libera:** —
**Risco e reversão:** médio.
**Aprovação humana antes do merge:** **sim** (segredos e infraestrutura).
**Como verificar:** a execução do workflow lista as variáveis e, se houver segredo de servidor, remove e
reporta. Depois, um build de preview continua passando.

## Etapa 045 — Teste de contrato para as ações de leitura da Evolution
**Onda 1 · Baixa · Testes** · Achados: A-014
**Problema hoje:** a mudança da etapa 023 não tem teste que impeça alguém de reabrir `group-invite-code`.
**Causa raiz:** o conjunto de ações livres é uma lista literal sem teste de regressão.
**Caminho recomendado:** teste que afirma, nome por nome, quais ações são livres e quais exigem papel — no
formato dos testes que já existem para `edge-contracts`.
**Arquivos:** teste novo ao lado de `supabase/functions/_shared/evolution-control-authz.ts`.
**Não tocar / armadilhas:** o teste deve falhar se alguém **acrescentar** ação à lista livre, não só se
remover.
**Depende de:** 023 · **Libera:** —
**Risco e reversão:** nenhum.
**Aprovação humana antes do merge:** não
**Como verificar:** `npx vitest run` no teste novo; e ele falha ao mover `group-invite-code` de volta.

## Etapa 046 — Teste de regressão para as policies de papel corrigidas na onda 1
**Onda 1 · Média · Testes** · Achados: A-008, A-009, A-010, A-011, A-039
> **Revalidado em 01/12/2026:** ajuste os casos: `DELETE` em `whatsapp_connections` já está coberto (teste a
> ação `disconnect` e o `UPDATE`), e **não** gaste caso em `approve-password-reset`, que já exige
> `is_admin`. Ver A-009 e A-010.

**Problema hoje:** as etapas 004, 007, 010, 011 e 012 mudam autorização no banco e nada impede que uma
migration futura reabra.
**Causa raiz:** não há teste que verifique quem pode o quê.
**Caminho recomendado:** acrescente ao harness de banco descartável (`scripts/e2e-isolated/`, que já existe e
já cuida de dono de rotina) um conjunto de asserções por papel: para cada operação crítica (apagar contato em
massa, apagar conexão, apagar fila, desativar perfil), afirmar que atendente e supervisor são negados e admin
é permitido. Siga o formato de `scripts/ci/e2e-isolated-routine-ownership.unit.mjs`.
**Atalho tentador a evitar:** testar isso contra produção. Só backend descartável.
**Arquivos:** `scripts/e2e-isolated/` + unit test correspondente em `scripts/ci/`.
**Não tocar / armadilhas:** o job que roda esse harness é parte do E2E logado, que hoje está vermelho
(A-045) — a etapa 047 trata disso. Até ela, rode local.
**Depende de:** 004, 007, 010, 011, 012 · **Libera:** —
**Risco e reversão:** nenhum.
**Aprovação humana antes do merge:** não
**Como verificar:** `node --test scripts/ci/<novo>.unit.mjs` passa; e, revertendo uma das migrations em
descartável, o teste falha.

---

# Onda 2 — Fluxos principais quebrados (047–086)

## Etapa 047 — Descobrir quais são os 6 testes quebrados da suíte logada
**Onda 2 · Alta · CI/Testes** · Achados: A-045, A-046
**Problema hoje:** o run `45080771797` ("E2E logado", `main`, sha `d19cc8d0`) falhou com 6 testes, e a issue
automática [#3328](https://github.com/adm01-debug/Zapp_Web_V2/issues/3328) lista apenas hashes de 64
caracteres (`chromium-authenticated:1a713c503f9c…`). Nenhum título, arquivo ou erro.
**Causa raiz:** o passo de alerta publica o identificador interno do Playwright.
**Caminho recomendado:** baixe o artefato do run (`github_download_artifact`) e abra o relatório para mapear
cada hash ao arquivo e ao título. Esta etapa **não corrige nada** — ela produz a lista, que vira as etapas
048 e 049. Registre a lista no progresso. **Atalho tentador a evitar:** rodar a suíte localmente e consertar
o que falhar aqui: o ambiente local não é o backend descartável do CI, e você consertaria o teste errado.
**Arquivos:** nenhum (investigação).
**Não tocar / armadilhas:** não feche a issue #3328 — ela fecha sozinha quando a suíte voltar a passar.
**Depende de:** — · **Libera:** 048, 049, 050
**Risco e reversão:** nenhum.
**Aprovação humana antes do merge:** não
**Como verificar:** a lista no progresso tem 6 linhas no formato `arquivo:título`.

## Etapa 048 — Fazer o alerta da suíte logada publicar arquivo e título do teste
**Onda 2 · Média · CI** · Achados: A-046
**Problema hoje:** o corpo da issue é ilegível (6 hashes).
**Causa raiz:** o passo lê o id interno em vez do título.
**Caminho recomendado:** no `e2e-logado.yml`, extraia do relatório JSON do Playwright o par
`file` + `title` + primeira linha do erro, e monte o corpo da issue com isso. O repositório já gera relatório
público (`PUBLIC_REPORT` aparece no log do run).
**Arquivos:** `.github/workflows/e2e-logado.yml`.
**Não tocar / armadilhas:** não mexa na condição que abre/fecha a issue nem no grupo de testes.
**Depende de:** 047 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** **sim** (mexe em workflow).
**Como verificar:** forçar uma falha num teste logado em branch própria e conferir que a issue nasce com
arquivo e título.

## Etapa 049 — Corrigir os testes logados quebrados (primeiro lote)
**Onda 2 · Alta · Testes** · Achados: A-045
**Problema hoje:** 6 testes do grupo `authenticated-1-of-3` falham na `main`, então nenhum fluxo logado tem
prova automática. Isso é o que mantém 5 dos 9 fluxos críticos de `docs/PRONTO_PRODUCAO.md` como "NÃO
VERIFICADO".
**Causa raiz:** a determinar na etapa 047 — pode ser o teste, pode ser o sistema.
**Caminho recomendado:** para cada teste da lista, **primeiro descubra se o defeito é do teste ou do
sistema**. Se for do sistema, o teste está certo e o conserto é no código (abra etapa nova no progresso e
trate como achado). Se for do teste, conserte o teste. Trate no máximo 3 testes nesta PR. **Atalho tentador a
evitar:** `test.skip` para pintar de verde — proibido por `AGENTS.md` e pelas regras do dono.
**Arquivos:** os de `e2e/` que a etapa 047 apontar.
**Não tocar / armadilhas:** fixtures de E2E em produção **não podem ser apagadas** (a conexão
`[E2E] Conexão WhatsApp Teste` e as 10 campanhas `[E2E TalkX:…]` são fixtures).
**Depende de:** 047 · **Libera:** 050
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** o run de "E2E logado" na sua branch passa no grupo afetado; cole o link no progresso.

## Etapa 050 — Corrigir os testes logados quebrados (segundo lote) e confirmar a suíte verde
**Onda 2 · Alta · Testes** · Achados: A-045
**Problema hoje:** os testes restantes da lista de 047.
**Causa raiz:** idem.
**Caminho recomendado:** igual à 049, para os demais. Ao fim, confirme que a issue #3328 fechou sozinha.
**Arquivos:** os de `e2e/` restantes.
**Não tocar / armadilhas:** idem 049.
**Depende de:** 049 · **Libera:** 051, 085
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** run de "E2E logado" na `main` com `conclusion=success`, e issue #3328 fechada.

## Etapa 051 — Decidir se vale construir sonda de histórico para o sabor GO da Evolution
**Onda 2 · Alta · Backend** · Achados: A-029
**Problema hoje:** `supabase/functions/_shared/effect-reconcile.ts:356-358` tem guarda de sabor **antes** de
qualquer chamada: `if ((Deno.env.get("EVOLUTION_API_FLAVOR") ?? "go") !== "v2") { return { state: "unconfirmed",
detail: { reason: "provider_history_unsupported" } } }`. Com o padrão `go`, a consulta ao histórico da linha
374 é **código morto**. Consequência medida: `ai_jobs` com `kind='effect.reconcile'` tem **173 jobs, todos
`failed`** — e isso é o fallback desenhado, não defeito. Toda mensagem cujo recibo do webhook não chegar
depende de uma pessoa resolver à mão.
**Causa raiz:** o sabor GO não expõe (ou o sistema não usa) rota de consulta de histórico; a confirmação
primária é o recibo durável do webhook (`:425-437`).
**Caminho recomendado:** leia `docs/agentes/evolution-go.md` e descubra se a versão em uso **tem** rota de
consulta de mensagem. Se tiver, esta etapa entrega a rota confirmada (com resposta real colada no progresso) e
a 052 a implementa. Se não tiver, o achado fecha aqui como "limitação do provedor" e o esforço vai para as
etapas 054 e 055 (visão agregada e alerta), que é onde está o ganho real. **Atalho tentador a evitar:**
implementar a chamada da linha 374 "porque está escrita" — ela foi deixada para o sabor `v2`.
**Arquivos:** nenhum (investigação).
**Não tocar / armadilhas:** consulta de mensagem é leitura, mas faça contra a instância `PRINCIPAL` sem
enviar nada.
**Depende de:** — · **Libera:** 052
**Risco e reversão:** nenhum.
**Aprovação humana antes do merge:** não
**Como verificar:** ou a resposta 200 da rota correta, ou a confirmação documentada de que ela não existe no
sabor em uso — qualquer das duas, no progresso.

## Etapa 052 — Distinguir "fallback esperado" de "falha" nos jobs de reconciliação
**Onda 2 · Alta · Backend** · Achados: A-029
**Problema hoje:** os 173 jobs de reconciliação terminam em `failed`, embora o resultado seja o previsto
(`provider_history_unsupported`). Pelo indicador, é impossível separar um problema real de um fallback normal —
e foi exatamente isso que fez a primeira passada desta auditoria concluir, errado, que havia uma rota quebrada.
**Causa raiz:** um resultado esperado é gravado com o mesmo estado de um erro.
**Caminho recomendado:** quando a guarda de sabor devolver `provider_history_unsupported`, encerre o job num
estado próprio (por exemplo `skipped` ou `succeeded` com motivo), **não** `failed`. Se a 051 encontrar rota
válida, implemente-a aqui e mantenha a distinção. Os estados de `ai_jobs` já são tratados por
`claim_ai_jobs`/`reap_expired` — confirme que o estado novo não entra na fila de recuperação.
**Atalho tentador a evitar:** filtrar o painel para esconder esses `failed` — o estado continua errado no banco
e o próximo a investigar cai na mesma armadilha.
**Arquivos:** `supabase/functions/_shared/effect-reconcile.ts`; migration se houver `CHECK` no estado.
**Não tocar / armadilhas:** não altere a lógica de decisão do recibo (`:425-437`), que está correta.
**Depende de:** 051 · **Libera:** 053, 054
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** depois do deploy,
`select status, count(*) from ai_jobs where kind='effect.reconcile' and created_at > now() - interval '1 day' group by 1`
não mostra `failed` para o caso de sabor não suportado.

## Etapa 053 — Resolver a mensagem presa de 2026-11-14
**Onda 2 · Alta · Dados** · Achados: A-030
**Problema hoje:** a mensagem `11939628-5565-4ef8-9a8b-8b8307902838` está em `status='sending'` desde
2026-11-14 15:15, com `delivery_post_started_at` carimbado e `manually_resolved_at` nulo.
**Causa raiz:** o único mecanismo que resolveria (a reconciliação) nunca funcionou.
**Caminho recomendado:** com a 052 em produção, dê um empurrão na reconciliação dessa mensagem específica e
veja o resultado. Se ela for encontrada no WhatsApp, o sistema a marca como entregue; se não, como falha.
Só se a reconciliação ainda não conseguir decidir, use a tela de resolução manual
(`UnconfirmedMessagesPanel`, abrindo a conversa daquele contato) e marque conforme o que a Evolution
responder. **Atalho tentador a evitar:** `update messages set status='failed'` direto no banco — você perde a
chance de saber se o cliente recebeu, e é escrita manual em produção sem trilha.
**Arquivos:** nenhum.
**Não tocar / armadilhas:** é **uma** linha; não faça operação em massa.
**Depende de:** 052 · **Libera:** —
**Risco e reversão:** baixo (uma linha).
**Aprovação humana antes do merge:** **sim** (escrita em dado de produção).
**Como verificar:** `select count(*) from messages where status='sending'` → **0** (hoje 1).

## Etapa 054 — Criar a visão agregada de mensagens aguardando resolução
**Onda 2 · Alta · Interface + Banco** · Achados: A-030
**Problema hoje:** o painel de resolução manual existe e funciona
(`src/components/inbox/chat/UnconfirmedMessagesPanel.tsx:40` + RPC `resolve_unconfirmed_message`), mas é
**por conversa**: `src/hooks/delivery/useUnconfirmedMessages.ts:82` exige `conversationContactId` ou
`conversationGroupId` (`enabled: !!… || !!…`). Uma mensagem presa numa conversa que ninguém abre fica
invisível para sempre — foi o que aconteceu por nove dias.
**Causa raiz:** a descoberta do problema depende de alguém abrir exatamente a conversa certa.
**Caminho recomendado:** RPC que devolva todas as mensagens ambíguas visíveis ao chamador (admin/supervisor
veem todas; atendente vê as dele, por `can_edit_contact`), e uma seção na tela de monitoramento
(`src/components/monitoring/`) que a liste com o botão de resolver já existente. Reaproveite
`resolve_unconfirmed_message` — não crie segunda forma de resolver. **Atalho tentador a evitar:** abrir
`messages` para leitura ampla no front e filtrar no navegador; a lista tem 62 mil linhas.
**Arquivos:** nova migration (RPC); nova seção em `src/components/monitoring/`; reuso de
`src/hooks/delivery/useUnconfirmedMessages.ts`.
**Não tocar / armadilhas:** não altere o painel por conversa — ele é o caminho do atendente e está certo.
**Depende de:** 052 · **Libera:** 055
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** **sim** (DDL em produção).
**Como verificar:** com uma mensagem ambígua criada em descartável, a nova seção a lista e o botão resolve.

## Etapa 055 — Alertar quando houver mensagem aguardando resolução
**Onda 2 · Alta · Backend** · Achados: A-030, A-037
**Problema hoje:** `sweep_stuck_outbound_messages` devolve o contador `awaiting_manual` e **nada o lê**. Há
**911 mensagens `failed`** acumuladas e nenhum alerta agregado.
**Causa raiz:** o sweeper reporta para quem o chamou (o cron), e o cron descarta o retorno.
**Caminho recomendado:** faça o job do sweeper gravar o resultado e, acima de um limite, criar notificação
para admin/supervisor pelo caminho que já existe (`notifications`, com chave de idempotência por hora, como
`connection-health-check` faz com `conn-l1:v1:<tipo>:<id>`). **Atalho tentador a evitar:** mandar e-mail por
mensagem presa — numa rajada isso vira centenas de e-mails; agregue por hora.
**Arquivos:** nova migration (o comando do cron e/ou função auxiliar).
**Não tocar / armadilhas:** não altere a lógica de decisão do sweeper, que está correta e é delicada.
**Depende de:** 054 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** **sim** (DDL em produção).
**Como verificar:** em descartável, deixar 2 mensagens ambíguas e confirmar 1 notificação criada na hora.

## Etapa 056 — Dar prazo ao POST de entrega de mensagem
**Onda 2 · Crítica · Backend** · Achados: A-031
**Problema hoje:** `supabase/functions/message-delivery/index.ts:468` chama `send(...)` passando `undefined`
no 7º argumento, que é o `signal` — é o **único** caminho de envio sem `AbortController`. Com a conexão
`degraded` (estado de agora), o atendente clica em enviar e a mensagem trava em "enviando".
**Causa raiz:** o parâmetro de sinal existe na assinatura e nunca foi preenchido nesse chamador.
**Caminho recomendado:** crie um `AbortController` com prazo (comece com 20 s, abaixo do limite da função) e
passe o `signal`. Trate o aborto como falha **retentável**, não definitiva — o caminho de `fail_outbound_message`
já distingue os dois. Faça o mesmo no fetcher padrão de `_shared/effect-reconcile.ts:412`. **Atalho tentador
a evitar:** prazo muito curto (3–5 s): envio de mídia grande legitimamente demora, e você transformaria envio
bom em falha.
**Arquivos:** `supabase/functions/message-delivery/index.ts`,
`supabase/functions/_shared/effect-reconcile.ts`.
**Não tocar / armadilhas:** não mexa na idempotência por `clientMessageId` nem no claim — são as guardas que
impedem envio duplicado e estão corretas.
**Depende de:** — · **Libera:** 057
**Risco e reversão:** médio: prazo errado gera falha onde não havia. Reverter = reverter a PR e redeployar.
**Aprovação humana antes do merge:** não
**Como verificar:** teste de unidade com fetch que nunca responde → a função devolve falha retentável em ~20 s
em vez de pendurar. Em produção, enviar uma mensagem real e confirmar `status='sent'`.

## Etapa 057 — Dar prazo ao fetch de reconfiguração de webhook da Evolution
**Onda 2 · Alta · Backend** · Achados: A-032
**Problema hoje:** `supabase/functions/evolution-api/index.ts:1247` é o único `fetch` dessa função sem prazo —
e é o botão que religa o recebimento de mensagens, usado justamente quando a conexão está ruim.
**Causa raiz:** idem 056, neste chamador.
**Caminho recomendado:** mesmo padrão da 056 (prazo + aborto tratado como falha informativa na tela).
**Arquivos:** `supabase/functions/evolution-api/index.ts`.
**Não tocar / armadilhas:** as demais chamadas dessa função já têm prazo; não as altere.
**Depende de:** 056 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** teste de unidade com fetch pendurado → erro em segundos, com mensagem útil.

## Etapa 058 — Descobrir por que a fila do CRM não drena
**Onda 2 · Crítica · Backend** · Achados: A-035
**Problema hoje:** `crm_sync_outbox` tem **474 `pending`**, 6 `failed` e 1 `dead_letter`; o mais antigo é de
**2026-09-26 17:03 UTC**. O cron `crm-sync-outbox` roda **a cada 2 minutos** e **reporta sucesso** —
`supabase/migrations/20261016011302_crm_sync_outbox_cron.sql:73`. O plano B
(`.github/workflows/crm-sync-worker.yml:31-33`) está com o `schedule` comentado.
**Causa raiz:** não verificada. O job dispara a chamada HTTP e mede "a chamada saiu", não "a fila andou".
**Caminho recomendado:** leia os logs da edge `crm-integration` com `action=processOutbox`
(`supabase/functions/crm-integration/index.ts:971`) e o retorno de `claim_crm_sync_outbox`. Três hipóteses a
testar nesta ordem: (a) a edge recusa a chamada do cron (segredo ou autorização); (b) `claim_crm_sync_outbox`
não encontra linha elegível (filtro de estado ou de tentativas); (c) a chamada ao Bitrix falha e o estado não
muda. Esta etapa entrega **o diagnóstico com evidência**, não o conserto.
**Atalho tentador a evitar:** reprocessar a fila na mão antes de saber por que ela parou — 474 linhas podem
virar 474 falhas, ou 474 duplicatas no CRM.
**Arquivos:** nenhum (investigação).
**Não tocar / armadilhas:** não altere o estado de nenhuma linha de `crm_sync_outbox` nesta etapa.
**Depende de:** — · **Libera:** 059, 060, 061
**Risco e reversão:** nenhum.
**Aprovação humana antes do merge:** não
**Como verificar:** a causa, com a linha de log ou o retorno de RPC que a prova, colada no progresso.

## Etapa 059 — Corrigir a drenagem da fila do CRM
**Onda 2 · Crítica · Backend** · Achados: A-035
**Problema hoje:** 474 contatos esperam há quase dois meses e nunca vão entrar no CRM.
**Causa raiz:** a da etapa 058.
**Caminho recomendado:** conserte exatamente a causa encontrada, sem reescrever o worker. Se for
autorização, alinhe o segredo do cron com o que a edge espera (padrão `_shared/cron-secret-auth.ts`). Se for
o filtro do claim, ajuste o filtro. Se for o Bitrix, trate o erro e mova para `failed` com motivo, para que
pare de parecer `pending` eterno.
**Arquivos:** `supabase/functions/crm-integration/index.ts` e/ou migration do cron/da RPC.
**Não tocar / armadilhas:** a integração grava em sistema de terceiro; entregar 474 de uma vez pode estourar
limite do Bitrix. Vá por lote (a etapa 060 cuida disso).
**Depende de:** 058 · **Libera:** 060
**Risco e reversão:** médio — escrita em sistema externo. Teste com 1 linha antes.
**Aprovação humana antes do merge:** **sim** (escreve em sistema externo em nome da empresa).
**Como verificar:** uma linha sai de `pending` e aparece no CRM; depois
`select status, count(*) from crm_sync_outbox group by 1` começa a mudar.

## Etapa 060 — Drenar as 474 linhas acumuladas em lotes controlados
**Onda 2 · Alta · Dados** · Achados: A-035
**Problema hoje:** a fila acumulada precisa sair sem estourar o limite do Bitrix nem duplicar registro.
**Causa raiz:** acúmulo de dois meses.
**Caminho recomendado:** com a 059 em produção, deixe o cron drenar e **acompanhe**. Se o cron for lento
demais, rode lotes manuais pequenos (o `MULTIPLIX_BATCH_SIZE`/`TALKX_BATCH_SIZE` do repositório mostram que
tamanho de lote por variável é o padrão aqui). Antes de drenar, confirme com o dono que faz sentido mandar ao
CRM um contato de setembro.
**Arquivos:** nenhum (operação).
**Não tocar / armadilhas:** a idempotência do lado do Bitrix precisa ser verificada antes; se não houver,
cada reprocessamento duplica.
**Depende de:** 059 · **Libera:** 061
**Risco e reversão:** médio — o que entrou no CRM não sai facilmente.
**Aprovação humana antes do merge:** **sim** (escrita em massa em sistema externo, decisão de negócio).
**Como verificar:** `select count(*) from crm_sync_outbox where status='pending'` cai de 474 a 0, sem
aumentar `failed`.

## Etapa 061 — Fazer o job do CRM reprovar quando a fila não anda
**Onda 2 · Alta · Banco** · Achados: A-035
**Problema hoje:** o job de 2 em 2 minutos sempre sai verde enquanto a fila está parada desde setembro — o
painel de execuções mede a chamada HTTP, não o trabalho.
**Causa raiz:** o cron usa `net.http_post` e considera sucesso o envio da requisição.
**Caminho recomendado:** o job passa a verificar o **resultado**: se a profundidade da fila não diminuir em N
execuções seguidas, grave notificação para admin (mesmo caminho da etapa 055). Esta é a correção estrutural —
os outros 29 jobs têm o mesmo formato e a etapa 290 trata disso em geral; aqui resolva o do CRM, que é o que
já sangrou.
**Atalho tentador a evitar:** só olhar o código HTTP de retorno — a edge responde 200 mesmo quando não
drenou nada.
**Arquivos:** nova migration (comando do job e/ou função auxiliar).
**Não tocar / armadilhas:** evite alerta a cada 2 minutos; agregue.
**Depende de:** 060 · **Libera:** 290
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** **sim** (DDL em produção, mexe em cron).
**Como verificar:** em descartável, travar a drenagem e confirmar que a notificação nasce depois de N ciclos.

## Etapa 062 — Reativar ou remover o plano B do worker de CRM
**Onda 2 · Baixa · CI** · Achados: A-035, A-111
**Problema hoje:** `.github/workflows/crm-sync-worker.yml:31-33` tem o `schedule` comentado, e o comentário
em `:9-21` afirma que "`cron.job` tem 13 jobs ativos e nenhum chama" o drenador — ao vivo são **30** jobs e um
deles **é** o drenador. O diagnóstico escrito está desatualizado.
**Causa raiz:** o workflow foi criado como alternativa, desativado, e o comentário nunca foi corrigido.
**Caminho recomendado:** decida uma das duas: (a) o cron do banco é o caminho oficial → remova o workflow e o
comentário errado; (b) o workflow é o caminho → reative o `schedule` e desligue o cron. Não deixe os dois
meio-ligados. Corrija o comentário de qualquer forma.
**Arquivos:** `.github/workflows/crm-sync-worker.yml`.
**Não tocar / armadilhas:** dois drenadores ativos ao mesmo tempo podem duplicar no CRM.
**Depende de:** 061 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** **sim** (mexe em workflow).
**Como verificar:** só um drenador ativo; a fila continua andando por 24 h.

## Etapa 063 — Criar a RPC que diz ao atendente a saúde da conexão da conversa dele
**Onda 2 · Alta · Banco** · Achados: A-005
**Problema hoje:** `src/hooks/inbox/useConnectionHealthBanner.ts:49` consulta `whatsapp_connections` direto, e
a RLS (`supabase/migrations/20260401001811_…sql:15`) libera só admin/supervisor. Resultado: **o atendente
nunca vê o aviso de conexão caída**, embora o componente exista e esteja montado
(`src/components/inbox/chat/ConnectionHealthBanner.tsx`). Com a conexão `degraded` agora, ele digita, envia, o
banco recusa com `no_connected_whatsapp_connection` e o cliente fica sem resposta.
**Causa raiz:** a tela precisa de um pedaço do dado protegido e lê a tabela inteira em vez de pedir o pedaço.
**Caminho recomendado:** RPC `get_contact_connection_health(p_contact_id uuid)`, `SECURITY DEFINER`,
`search_path` fixo, que verifica `is_contact_visible_to_user(p_contact_id, auth.uid())` e devolve **apenas**
`{ status, health_status, health_reason }` da conexão daquela conversa — nada de token, instância ou QR. É o
mesmo desenho de `can_edit_contact` içado que a policy de `contacts` usa: expor o mínimo, decidido no
servidor. **Atalho tentador a evitar:** afrouxar a RLS de `whatsapp_connections` para `authenticated` — isso
entrega `instance_id`, `qr_code` e `instance_token_secret_id` para os 6 atendentes.
**Arquivos:** nova migration.
**Não tocar / armadilhas:** não inclua `qr_code` nem `instance_token_secret_id` no retorno, em nenhuma
hipótese.
**Depende de:** 007 · **Libera:** 064
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** **sim** (DDL em produção).
**Como verificar:** com token de atendente, `select * from public.get_contact_connection_health('<contato da fila dele>')`
→ devolve 1 linha; com contato de outro atendente → erro de permissão.

## Etapa 064 — Ligar o banner de conexão do atendente à nova RPC
**Onda 2 · Alta · Interface** · Achados: A-005
**Problema hoje:** o hook lê a tabela e recebe vazio para atendente, então o banner nunca aparece.
**Causa raiz:** idem 063, do lado da tela.
**Caminho recomendado:** troque a consulta de `src/hooks/inbox/useConnectionHealthBanner.ts:49` pela RPC da
063, mantendo intactos os três níveis de aviso que `useConnectionHealthBanner` já implementa (amarelo,
vermelho, texto por motivo). Trate "sem permissão" como erro visível, não como "tudo bem".
**Arquivos:** `src/hooks/inbox/useConnectionHealthBanner.ts`.
**Não tocar / armadilhas:** o componente `ConnectionHealthBanner.tsx` já existe e está correto; não o
reescreva. O bloqueio vermelho do atendente diz "avise o admin" e **não** deve passar a oferecer QR.
**Depende de:** 063 · **Libera:** 065
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** `npx vitest run src/hooks/inbox/__tests__/` (teste do hook com a RPC simulada devolvendo
`degraded` → banner amarelo). Em produção, com um atendente real, o banner aparece.

## Etapa 065 — Unificar `status` e `health_status` da conexão numa leitura só
**Onda 2 · Alta · Banco** · Achados: A-058
**Problema hoje:** a conexão padrão está com `status = 'connected'` **e** `health_status = 'degraded'` ao
mesmo tempo, com `health_reason = NULL` e `retry_count = 0`. São dois campos escritos por caminhos diferentes
(`status` pela sincronização com a Evolution; `health_status`/`health_reason` pela sonda) sem nenhuma regra
que os reconcilie.
**Causa raiz:** dois donos para o mesmo fato.
**Caminho recomendado:** **não apague nenhum dos dois campos** — eles têm donos diferentes e isso é
legítimo. Crie a função que deriva o estado único que as telas e os alertas devem usar
(`connection_effective_state(status, health_status, health_reason, retry_count, max_retries)`), com a regra do
dono: nível 0 enquanto há tentativa, nível 1 quando esgota ou é `phantom_session`, nível 2 depois de 1 h. A
RPC da etapa 063 passa a devolver esse estado derivado, e o banner usa um valor só.
**Atalho tentador a evitar:** fazer a sonda sobrescrever `status` — você perde a informação de que a Evolution
diz "conectado", que é justamente o sinal de que o problema é o webhook e não a sessão.
**Arquivos:** nova migration.
**Não tocar / armadilhas:** `connection-health-check` escreve `health_status`; não mude o que ele escreve
nesta etapa (é a 066).
**Depende de:** 064 · **Libera:** 066, 067
**Risco e reversão:** baixo (função nova).
**Aprovação humana antes do merge:** **sim** (DDL em produção).
**Como verificar:** `select public.connection_effective_state(...)` para a conexão atual devolve o nível
esperado; e os casos de borda têm teste no harness de banco.

## Etapa 066 — Fazer a sonda preencher sempre o motivo da degradação
**Onda 2 · Alta · Backend** · Achados: A-058
**Problema hoje:** a conexão está `degraded` com `health_reason = NULL`. Sem motivo, a escalada por motivo
(`phantom_session` / `stale_session` / `webhook_silent`) descrita nas regras do dono não tem o que classificar.
**Causa raiz:** há caminho na sonda que grava o estado sem gravar o motivo.
**Caminho recomendado:** em `supabase/functions/connection-health-check/index.ts`, encontre os caminhos que
definem `health_status` e garanta que **todos** definam `health_reason`; quando o motivo não for determinável,
grave um valor explícito (ex.: `indeterminado`) em vez de nulo — nulo é o que esconde o problema.
**Atalho tentador a evitar:** preencher o motivo na leitura (na RPC) — o motivo é fato observado pela sonda,
não dedução da tela.
**Arquivos:** `supabase/functions/connection-health-check/index.ts`.
**Não tocar / armadilhas:** essa função também decide escalada e manda push/e-mail; não mexa na escalada aqui.
**Depende de:** 065 · **Libera:** 067
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** após o próximo ciclo (cron `2-57/5 * * * *`),
`select health_status, health_reason from whatsapp_connections` não tem motivo nulo com estado diferente de
`connected`.

## Etapa 067 — Escalar `degraded` que durar mais de 30 minutos
**Onda 2 · Alta · Backend** · Achados: A-058, A-005
**Problema hoje:** a regra do dono diz que `degraded` (webhook mudo) por mais de 30 min vira nível 1 — "tão
grave quanto não enviar". A conexão está `degraded` **agora** e ninguém foi avisado.
**Causa raiz:** a escalada por tempo em `degraded` não está implementada (só a por tentativas esgotadas).
**Caminho recomendado:** em `decideEscalation` (dentro de `connection-health-check`), acrescente a regra de
tempo usando `last_health_check` e o histórico em `connection_health_logs` (a tabela existe, com
`checked_at`, `status`, `error_message`). Reaproveite as chaves de idempotência de notificação que a função já
usa (`conn-l1:v1:<tipo>:<id>`), para não repetir aviso.
**Atalho tentador a evitar:** contar tempo a partir de um campo que a própria sonda sobrescreve a cada ciclo —
use o log, que é histórico.
**Arquivos:** `supabase/functions/connection-health-check/index.ts`.
**Não tocar / armadilhas:** a regra do dono diz que o alerta de nível 1 **não é opt-out** para admin e
supervisor; preferência só adiciona gente.
**Depende de:** 066 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** em descartável, simular 35 min de `degraded` e confirmar notificação de nível 1 criada
uma vez.

## Etapa 068 — Permitir que o atendente leia as bandeiras de recurso que valem para ele
**Onda 2 · Alta · Banco** · Achados: A-004
**Problema hoje:** `src/hooks/system/useFeatureFlag.ts:42` lê `feature_flags` direto e a RLS
(`supabase/migrations/20261011150527_feature_flags_rollout.sql:101`) libera só admin/supervisor. Para os 6
atendentes **toda bandeira cai no padrão desligado**, sem erro visível. Consumidores afetados:
`src/components/inbox/RealtimeInboxView.tsx:154`, `src/hooks/system/useCRMIntegrationEnabled.ts:6`,
`src/hooks/contacts/useContactsV2Flags.ts:67`.
**Causa raiz:** a tabela de configuração de recurso foi tratada como dado administrativo.
**Caminho recomendado:** abra o `SELECT` para `authenticated` **apenas** das colunas necessárias (nome e
estado) — uma bandeira de recurso não é segredo; o que é administrativo é **escrever** nela. Se houver coluna
com detalhe de rollout que não deva vazar, crie uma view com as colunas públicas e aponte o hook para ela.
Mantenha a escrita só para admin. **Atalho tentador a evitar:** embutir a lista de bandeiras no código do
front para "resolver" — aí ligar um recurso passa a exigir deploy.
**Arquivos:** nova migration; eventualmente `src/hooks/system/useFeatureFlag.ts`.
**Não tocar / armadilhas:** confira se alguma bandeira revela nome de recurso não anunciado; se sim, fale com
o dono antes.
**Depende de:** — · **Libera:** 069
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** **sim** (DDL em produção).
**Como verificar:** com token de atendente, `select count(*) from feature_flags` → devolve as linhas; e o
Talk-me aparece na caixa de entrada dele se a bandeira estiver ligada.

## Etapa 069 — Fazer a bandeira de recurso distinguir "desligada" de "não consegui ler"
**Onda 2 · Média · Interface** · Achados: A-004, A-001
**Problema hoje:** `useFeatureFlag` devolve o padrão desligado tanto quando a bandeira está desligada quanto
quando a leitura falhou — mesmo sintoma, causas opostas.
**Causa raiz:** o hook não expõe estado de erro.
**Caminho recomendado:** o hook passa a devolver `{ enabled, isLoading, isError }`, e os consumidores tratam
`isError` explicitamente (registrando ou mostrando aviso), em vez de ler como desligado. É o mesmo princípio
das etapas 078–080.
**Arquivos:** `src/hooks/system/useFeatureFlag.ts` e os três consumidores citados na 068.
**Não tocar / armadilhas:** não transforme erro de bandeira em tela de erro — o recurso continua desligado,
mas o registro precisa existir.
**Depende de:** 068 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** `npx vitest run` no teste do hook com a consulta falhando → `isError` verdadeiro e
`enabled` falso.

## Etapa 070 — Reduzir o privilégio das contas de teste em produção
**Onda 2 · Alta · Banco** · Achados: A-007
**Problema hoje:** medição nominal (2026-11-23): **6 dos 10 perfis são fixtures de automação**, e duas delas
carregam privilégio de operação — `Administrador Teste` é **admin**, `Devin E2E` é `agent,supervisor`, e
`E2E Teste (CI)` é supervisor com **99 sessões, 885 mensagens enviadas e 218 contatos reais atribuídos**. Os
atendentes reais são dois (`ti Promo` e `Teste Design`, 1 fila e ~1.730 contatos cada, ativos).
**Causa raiz:** as fixtures foram criadas com o papel necessário para o teste mais amplo e nunca reduzidas.
**Caminho recomendado:** levante, **com a suíte logada verde** (etapas 047–050), qual é o papel **mínimo** que
cada fixture precisa para os testes passarem — a suíte é a especificação aqui. Depois reduza em `user_roles`,
uma fixture por PR, rodando a suíte entre cada uma. `Administrador Teste` com papel de admin é a mais urgente.
**Atalho tentador a evitar:** apagar as fixtures — o `AGENTS.md` proíbe explicitamente ("Fixtures de E2E em
produção: **não apagar**") e a suíte depende delas.
**Arquivos:** nenhum no repositório (dado em `user_roles`); eventualmente ajustes em `scripts/e2e-isolated/`.
**Não tocar / armadilhas:** **nunca** apague fixture; e não reduza papel antes de a suíte estar verde, senão
você não distingue a quebra que você causou da que já existia.
**Depende de:** 050 · **Libera:** 071, 072
**Risco e reversão:** médio — reduzir papel demais quebra a suíte. Reverter = recolocar a linha em
`user_roles`.
**Aprovação humana antes do merge:** **sim** (mexe em privilégio em produção).
**Como verificar:** para cada fixture, `select role from user_roles where user_id = …` mostra o papel mínimo, e
o run de "E2E logado" continua verde.

## Etapa 071 — Devolver à operação os 218 contatos atribuídos a uma conta de teste
**Onda 2 · Alta · Dados** · Achados: A-007
**Problema hoje:** a fixture `E2E Teste (CI)` tem **218 contatos reais atribuídos** — conversas de cliente sob
uma conta que nenhuma pessoa usa. Ninguém as atende, e elas não aparecem para os dois atendentes reais (a RLS
funciona como desenhada: contato é de quem é dono ou da fila).
**Causa raiz:** testes atribuíram contatos reais à conta de CI.
**Caminho recomendado:** levante os 218 e confirme com o dono se são conversas de cliente de verdade (pode
haver contato de teste entre elas). Para as reais, reatribua por `transfer_conversation` — que tem
compare-and-set e registra em `conversation_events` — e não por `update` direto. Combine com o dono para quem
vão.
**Atalho tentador a evitar:** `update contacts set assigned_to = …` em massa: você perde o registro e pode
roubar conversa de quem já estava atendendo.
**Arquivos:** nenhum (operação) ou script em `scripts/`.
**Não tocar / armadilhas:** contato de fixture de teste **não** deve ir para a operação; separe antes.
**Depende de:** 070 · **Libera:** 072
**Risco e reversão:** reversível por nova transferência, com registro.
**Aprovação humana antes do merge:** **sim** (mexe em carteira de atendimento em produção).
**Como verificar:** `select count(*) from contacts where assigned_to = '<id da fixture>' and deleted_at is null`
cai para o número combinado (idealmente 0 reais).

## Etapa 072 — Marcar as fixtures de forma consultável e tirá-las dos painéis
**Onda 2 · Alta · Dados + Interface** · Achados: A-007, A-037
**Problema hoje:** não há como distinguir fixture de pessoa real por consulta — foi o que fez esta auditoria
errar o diagnóstico de A-007 na primeira passada, e é o que faz 157 de 158 falhas finais de entrega
(`message_attempts`) serem de teste sem que nenhum painel diga isso.
**Causa raiz:** fixture e operação compartilham o mesmo banco, por desenho, sem marcador.
**Caminho recomendado:** acrescente um marcador explícito e consultável nos perfis de fixture (coluna
booleana em `profiles`, ou uma tabela de apoio — prefira a coluna, é mais simples de consultar em policy e em
painel) e passe a excluí-los das contagens de operação: painel de agentes, estatísticas do painel inicial,
fila do supervisor e os alertas das etapas 201/202. A conexão de fixture já tem
`instance_id = 'E2E_FIXTURE'` — use o mesmo espírito.
**Atalho tentador a evitar:** reconhecer fixture pelo nome (`like '%E2E%'`) — nome muda e o filtro silencia.
**Arquivos:** nova migration; painéis em `src/components/agents/`, `src/hooks/dashboard/useDashboardStats.ts`,
`src/hooks/admin/useSupervisorQueue.ts`.
**Não tocar / armadilhas:** o marcador **não** é autorização — ele não deve aparecer em policy de acesso, só em
contagem e relatório.
**Depende de:** 071 · **Libera:** 202
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** **sim** (DDL em produção).
**Como verificar:** os painéis passam a mostrar 2 atendentes, 1 supervisor e 1 admin (a operação real), e a
soma com fixtures bate com os 10 perfis.

## Etapa 073 — Marcar como lida a mensagem que chega com a conversa aberta
**Onda 2 · Média · Hooks** · Achados: A-063
**Problema hoje:** `src/hooks/inbox/useRealtimeInbox.ts:221` e `src/hooks/chat/useRealtimeMessages.ts:254` não
marcam como lida a mensagem que chega enquanto a conversa está aberta; o selo só zera se o atendente sair e
voltar. Medição: **20.259 mensagens de cliente com `is_read = false` em 1.683 conversas**, a mais antiga de
**2026-04-15**.
**Causa raiz:** a marcação de leitura acontece ao abrir a conversa e não no recebimento com a conversa aberta.
**Caminho recomendado:** no mesmo lugar em que o realtime insere a mensagem na lista, se a conversa for a
ativa **e** a aba estiver visível, dispare a marcação de leitura que já existe no caminho de abertura — não
crie segunda rotina. Respeite a visibilidade da aba (`document.visibilityState`): mensagem que chega com a
aba em segundo plano **não** é lida.
**Atalho tentador a evitar:** marcar tudo como lido ao montar o hook — isso zera o selo de conversa que o
atendente nunca abriu.
**Arquivos:** `src/hooks/inbox/useRealtimeInbox.ts`, `src/hooks/chat/useRealtimeMessages.ts`.
**Não tocar / armadilhas:** há duas rotas de marcação (inbox e chat); garanta que não disparem duas vezes
para a mesma mensagem.
**Depende de:** — · **Libera:** 074, 075
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** `npx vitest run` nos testes dos dois hooks, com cenário "mensagem chega com conversa
aberta e aba visível" → marcação chamada uma vez; "aba oculta" → não chamada.

## Etapa 074 — Decidir com o dono o que fazer com as 20.259 mensagens não lidas antigas
**Onda 2 · Média · Dados** · Achados: A-063
**Problema hoje:** mesmo com a 073, o acúmulo histórico continua marcando praticamente toda a base.
**Causa raiz:** sete meses de mensagens que nunca foram marcadas.
**Caminho recomendado:** pergunte ao dono em uma linha: "há 20.259 mensagens de cliente marcadas como não
lidas, a mais antiga de abril; marcar como lidas as anteriores a uma data de corte?" Se ele aprovar, faça
`update` por lotes com data de corte explícita, contando antes e depois. **Atalho tentador a evitar:**
`update messages set is_read = true` sem corte — você apaga a informação de conversas que de fato esperam
resposta.
**Arquivos:** script em `scripts/`.
**Não tocar / armadilhas:** escrita em massa em `messages` (62 mil linhas); faça por lote e fora de horário
de pico.
**Depende de:** 073 · **Libera:** 075
**Risco e reversão:** **não reversível** sem backup da coluna. Grave antes a lista de ids afetados.
**Aprovação humana antes do merge:** **sim** (escrita em massa em dado de produção).
**Como verificar:** `select count(*) from messages where sender='contact' and is_read=false` cai para o
esperado pela data de corte.

## Etapa 075 — Teste de regressão do selo de não lidas
**Onda 2 · Baixa · Testes** · Achados: A-063
**Problema hoje:** nada impede o defeito de voltar.
**Causa raiz:** falta teste do caminho "mensagem chega com conversa aberta".
**Caminho recomendado:** teste no formato dos que já existem em `src/hooks/inbox/__tests__/`.
**Arquivos:** teste novo.
**Não tocar / armadilhas:** —
**Depende de:** 073 · **Libera:** —
**Risco e reversão:** nenhum.
**Aprovação humana antes do merge:** não
**Como verificar:** `npx vitest run` no teste novo; ele falha ao reverter a 073.

## Etapa 076 — Dar ao atendente um botão para recuperar mídia vencida
**Onda 2 · Alta · Interface** · Achados: A-086
**Problema hoje:** **414 mensagens** têm `media_url` apontando para o CDN do WhatsApp
(`mmg.whatsapp.net` / `pps.whatsapp.net`), de 9.212 mensagens de mídia — essas URLs expiram. A edge
`supabase/functions/recover-message-media/index.ts` existe, está publicada e **ninguém a chama**;
`src/components/inbox/chat/MessageBubble.tsx` não oferece nenhuma ação.
**Causa raiz:** o conserto foi construído no servidor e a porta na tela nunca foi aberta.
**Caminho recomendado:** no `MessageBubble`, quando a mídia falhar ao carregar, mostre "Recuperar mídia" que
chama a edge e, no sucesso, atualiza a mensagem. Use `invokeEdge` (`src/lib/invokeEdge.ts`), que é o padrão do
repositório para chamar edge do front, com estados de carregando e de erro. **Atalho tentador a evitar:**
recuperar automaticamente toda mídia que falhar ao renderizar — numa conversa antiga isso dispara dezenas de
chamadas à Evolution de uma vez.
**Arquivos:** `src/components/inbox/chat/MessageBubble.tsx`.
**Não tocar / armadilhas:** a etapa 020 precisa estar pronta (a edge hoje não confere `can_download`); ligar
antes disso abre download para todos.
**Depende de:** 020 · **Libera:** 077
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** abrir uma das 414 mensagens, clicar em recuperar e ver a mídia carregar; conferir que
`media_url` daquela mensagem passou a apontar para o storage do projeto.

## Etapa 077 — Recuperar em lote as 414 mídias vencidas
**Onda 2 · Média · Dados** · Achados: A-086
**Problema hoje:** as 414 só se recuperam uma a uma, se alguém abrir cada conversa.
**Causa raiz:** acúmulo histórico.
**Caminho recomendado:** rotina em lotes pequenos que chama a mesma edge para cada mensagem, com pausa entre
chamadas (a Evolution GO já está `degraded`). Registre quantas recuperaram e quantas a URL já morreu de vez —
estas últimas devem ter `media_url` zerado para a tela parar de tentar.
**Atalho tentador a evitar:** rodar as 414 de uma vez.
**Arquivos:** script em `scripts/`.
**Não tocar / armadilhas:** não altere o conteúdo da mensagem, só a referência de mídia.
**Depende de:** 076 · **Libera:** —
**Risco e reversão:** médio (escrita em produção, por lote).
**Aprovação humana antes do merge:** **sim** (escrita em massa e carga sobre a Evolution).
**Como verificar:** `select count(*) from messages where media_url like '%whatsapp.net%'` cai de 414 para
perto de 0.

## Etapa 078 — Dar ramo de erro ao `ViewRouter`
**Onda 2 · Média · Interface** · Achados: A-001
**Problema hoje:** `src/pages/ViewRouter.tsx:118` desestrutura só `{ roles, permissions, loading,
permissionsLoading }` e **não lê `rolesLoadError`**, que `src/hooks/system/useUserRole.ts:126` expõe. Com a
consulta em erro, `rolesLoading` vira false, `roles` continua `[]` (`useUserRole.ts:43`) e `:134` decide
`authorized = false` → `:150` renderiza `<RestrictedView>`. O admin vê "Acesso restrito" nas 55 telas.
**Causa raiz:** "ainda não sei" e "erro" caem no mesmo caminho de "não pode".
**Caminho recomendado:** copie o que `ProtectedRoute` já faz: leia `rolesLoadError`, e quando for verdadeiro
renderize uma tela de erro de verificação com botão de tentar de novo — `ProtectedRoute.tsx:249-265` é o
arquivo de referência, com o texto e a forma já aprovados. **Atalho tentador a evitar:** liberar o conteúdo
quando a leitura falhar ("fail open") — o comportamento atual é seguro, só é mal explicado.
**Arquivos:** `src/pages/ViewRouter.tsx`.
**Não tocar / armadilhas:** não mude `NavigationService.canAccess` nem a negação por padrão enquanto carrega
(ela evita piscar a tela restrita, e é intencional).
**Depende de:** — · **Libera:** 079, 084
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** teste de componente com `rolesLoadError: true` → a tela de erro aparece e `RestrictedView`
não.

## Etapa 079 — Fazer o tempo de segurança de 7 s cair em erro, não em negação
**Onda 2 · Baixa · Interface** · Achados: A-002
**Problema hoje:** `src/components/auth/ProtectedRoute.tsx:81-89` dispara `setSafetyForced(true)` aos 7 s se
ainda estiver carregando; `loading` vira false com `roles` ainda `[]`, `hasRole` falha, e o componente manda
o usuário para `/access-denied` **e** grava `logAudit({ action: 'unauthorized_access' })`. Falha fechado
(seguro), mas expulsa usuário legítimo em rede lenta.
**Causa raiz:** o estouro de tempo é tratado como decisão de autorização.
**Caminho recomendado:** quando `safetyForced` for o motivo de sair do carregamento **e** os papéis ainda não
tiverem chegado, renderize a mesma tela de erro de verificação (a que `falhaCarregamentoPapeis` já usa) em vez
de decidir acesso. Isso remove a negação indevida e, de graça, o registro falso.
**Arquivos:** `src/components/auth/ProtectedRoute.tsx`.
**Não tocar / armadilhas:** não aumente o tempo para 30 s "para dar folga" — o estouro existe para o usuário
não ficar preso num spinner; o que muda é **o que acontece** quando ele dispara.
**Depende de:** 078 · **Libera:** 080
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** teste com relógio simulado: 7 s com papéis pendentes → tela de erro, **sem** chamada a
`logAudit` e **sem** redirecionamento.

## Etapa 080 — Limpar os registros falsos de acesso não autorizado já gravados
**Onda 2 · Baixa · Dados** · Achados: A-002
**Problema hoje:** `audit_logs` tem 89.363 linhas e alguma parte dos registros `unauthorized_access` em
`entityType = 'route'` vem do estouro de tempo, não de tentativa real — justamente a trilha que serve para
investigar invasão.
**Causa raiz:** a de 079.
**Caminho recomendado:** **não apague**. Conte quantos são
(`select count(*) from audit_logs where action='unauthorized_access'`), levante quantos pertencem a usuários
que **tinham** o papel exigido (esses são os falsos) e registre o número no progresso, para que quem analisar
a trilha saiba do ruído. Se o dono quiser, marque-os com uma anotação em vez de remover.
**Atalho tentador a evitar:** `delete from audit_logs` — apagar trilha de auditoria é pior que ruído nela.
**Arquivos:** nenhum (consulta e registro).
**Não tocar / armadilhas:** —
**Depende de:** 079 · **Libera:** —
**Risco e reversão:** nenhum.
**Aprovação humana antes do merge:** não
**Como verificar:** a contagem, com o recorte de quem tinha o papel, colada no progresso.

## Etapa 081 — Separar erro de vazio na comparação de filas
**Onda 2 · Baixa · Hooks** · Achados: A-003
**Problema hoje:** `src/hooks/business/useQueuesComparison.ts:150` faz a falha da consulta cair no mesmo
caminho do resultado vazio, e a tela diz "Nenhuma fila encontrada".
**Causa raiz:** erro engolido.
**Caminho recomendado:** propague o erro do react-query e trate `isError` na tela com a mensagem e o botão de
tentar de novo que o repositório já usa em outros painéis.
**Arquivos:** `src/hooks/business/useQueuesComparison.ts`, `src/pages/QueuesComparison.tsx`.
**Não tocar / armadilhas:** —
**Depende de:** — · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** teste do hook com consulta falhando → `isError` verdadeiro; teste da tela → mensagem de
erro, não "nenhuma fila".

## Etapa 082 — Esconder o botão "Configurar" da fila de quem não pode escrever
**Onda 2 · Baixa · Interface** · Achados: A-018
**Problema hoje:** `src/pages/QueueDetails.tsx:82` mostra "Configurar" para atendente e o banco recusa a
escrita — o servidor está certo, a tela promete o que não pode.
**Causa raiz:** interface sem checagem de papel.
**Caminho recomendado:** condicione a `hasRole('admin')` (depois da etapa 010, escrever em fila é só admin).
**Arquivos:** `src/pages/QueueDetails.tsx`.
**Não tocar / armadilhas:** o resto da tela continua visível para o atendente da fila.
**Depende de:** 010 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** teste de componente com papel `agent` → botão ausente.

## Etapa 083 — Fazer o botão "Testar entrega do webhook" funcionar
**Onda 2 · Alta · Interface + Backend** · Achados: A-075
**Problema hoje:** `src/components/monitoring/hooks/useMonitoringActions.ts:31` invoca `evolution-webhook`
pelo cliente do navegador; a edge exige o segredo de webhook e **não** o JWT do usuário, então o botão sempre
responde 401 — mesmo com tudo certo. É o botão que o admin usa quando desconfia que mensagens não chegam.
**Causa raiz:** a tela chama um endpoint feito para terceiro, com a credencial errada.
**Caminho recomendado:** não exponha o segredo do webhook ao navegador. Crie uma ação de diagnóstico própria
— há `supabase/functions/webhook-diagnostic/` já no repositório, publicada: verifique se ela cobre o caso e,
se cobrir, aponte o botão para ela; se não, acrescente a verificação lá. A edge de diagnóstico valida o JWT do
admin e, do lado servidor, exercita o caminho do webhook. **Atalho tentador a evitar:** mandar o segredo do
webhook para o front, por variável `VITE_*` ou por qualquer outro caminho.
**Arquivos:** `src/components/monitoring/hooks/useMonitoringActions.ts`;
`supabase/functions/webhook-diagnostic/index.ts`.
**Não tocar / armadilhas:** a etapa 193 trata do lixo que o teste atual deixa em `messages`; faça esta antes.
**Depende de:** — · **Libera:** 193
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** clicar no botão como admin → resposta de sucesso com o resultado do diagnóstico, sem 401.

## Etapa 084 — Teste do caminho "falha ao ler papel" nas duas portas
**Onda 2 · Média · Testes** · Achados: A-001, A-002
**Problema hoje:** as etapas 078 e 079 corrigem um comportamento que nada verifica.
**Causa raiz:** falta teste do estado de erro de autorização.
**Caminho recomendado:** testes de componente para `ProtectedRoute` e `ViewRouter` cobrindo os três estados
(carregando, erro, decidido) — o estado de erro é o que não existia.
**Arquivos:** testes novos em `src/components/auth/__tests__/` e `src/pages/__tests__/`.
**Não tocar / armadilhas:** —
**Depende de:** 078, 079 · **Libera:** —
**Risco e reversão:** nenhum.
**Aprovação humana antes do merge:** não
**Como verificar:** `npx vitest run` nos dois testes; cada um falha ao reverter a etapa correspondente.

## Etapa 085 — Rodar a suíte logada inteira e registrar o que cada fluxo crítico prova
**Onda 2 · Alta · Testes** · Achados: A-045
**Problema hoje:** `docs/PRONTO_PRODUCAO.md` tem 9 fluxos críticos, 5 deles "NÃO VERIFICADO" justamente por
falta de E2E logado terminando.
**Causa raiz:** a suíte quebrada (etapas 047–050).
**Caminho recomendado:** com a suíte verde, rode os três grupos e mapeie cada fluxo da lista de
`PRONTO_PRODUCAO.md` ao teste que o cobre. Onde não houver teste, registre a lacuna — **não** invente
cobertura.
**Arquivos:** nenhum (execução e registro).
**Não tocar / armadilhas:** fixtures de E2E em produção não podem ser apagadas.
**Depende de:** 050 · **Libera:** 086
**Risco e reversão:** nenhum.
**Aprovação humana antes do merge:** não
**Como verificar:** a tabela fluxo → teste, com o link do run, no progresso.

## Etapa 086 — Atualizar `docs/PRONTO_PRODUCAO.md` com o estado medido
**Onda 2 · Média · Documentação** · Achados: A-109
> **Revalidado em 01/12/2026:** o núcleo já foi feito pelo commit `a77d228e` (#3454): os fluxos 2, 3 e 4
> estão marcados **OK (reverificado 30/11)** com prova colada. Sobram dois itens: a "Nota — E2E logado"
> (`docs/PRONTO_PRODUCAO.md:26-29`) segue culpando o limite de 15 min/`CANCELLED` quando os runs falham com
> `conclusion=failure`, e A-030 continua não citado. Ver A-109.

**Problema hoje:** o documento (de 2026-11-01) marca os fluxos 2, 3 e 4 como **QUEBRADO**. Medição de
2026-11-22 23:42 UTC: conexão `connected` com `retry_count = 0`; 54.071 mensagens de contato (última
2026-11-21 16:06); 8.062 de atendente (última 2026-11-22 15:19); 8.636 nos últimos 7 dias. E os dois sinais
que **existem** hoje (dois estados contraditórios da conexão, mensagem presa) não estão nele; a explicação do
E2E logado também está errada (é falha de 6 testes, não corte por tempo).
**Causa raiz:** o documento é atualizado à mão e só quando alguém melhora algo.
**Caminho recomendado:** reescreva a tabela de estado com as medições desta auditoria e com os resultados das
etapas 085 e anteriores, **colando a prova em cada linha** como a própria regra do arquivo manda. Acrescente
uma linha para "mensagem presa em enviando" e outra para "dois estados da conexão", agora resolvidas.
**Atalho tentador a evitar:** marcar OK sem prova — a regra do arquivo exige query, request ou log com data.
**Arquivos:** `docs/PRONTO_PRODUCAO.md`.
**Não tocar / armadilhas:** não apague o histórico; acrescente a data da nova medição.
**Depende de:** 085 · **Libera:** —
**Risco e reversão:** nenhum.
**Aprovação humana antes do merge:** não
**Como verificar:** cada linha da tabela tem prova com data e hora.

---

# Onda 3 — Integridade de dados e regras de negócio (087–131)

## Etapa 087 — Corrigir o prazo de primeira resposta para 15 minutos na configuração padrão
**Onda 3 · Crítica · Banco** · Achados: A-023
**Problema hoje:** `sla_configurations` tem 3 linhas e a **default ativa é "Normal" com
`first_response_minutes = 5`** e `resolution_minutes = 60`. A decisão do dono é **15 min (amarelo) / 30 min
(vermelho)**. O indicador acusa violação em 5 minutos e marca como violada a maior parte das conversas.
**Causa raiz:** o valor foi semeado antes da decisão e nunca reconciliado.
**Caminho recomendado:** atualize a linha "Normal" para o prazo decidido. **Antes**, mostre ao dono as três
linhas atuais ("Normal 5/60", "Urgente 2/30", "Baixa Prioridade 15/120") e confirme os valores dos três, não
só do padrão — "Urgente" com 2 minutos também não tem como ser cumprido. Depois disso, atualize o
`coalesce(v_minutes, 5)` final de `resolve_applicable_first_response_minutes` para o mesmo padrão, para que o
fallback não contradiga a configuração.
**Atalho tentador a evitar:** mudar só o fallback da função e deixar a linha do banco em 5 — a linha ganha.
**Arquivos:** nova migration (dado + função).
**Não tocar / armadilhas:** não apague as outras duas configurações; elas podem estar em uso por regra.
**Depende de:** — · **Libera:** 088, 089
**Risco e reversão:** baixo; reverter restaura os valores anteriores (guarde-os na PR).
**Aprovação humana antes do merge:** **sim** (DDL/dado em produção e decisão de negócio).
**Como verificar:** `select name, first_response_minutes, resolution_minutes, is_default from sla_configurations`
devolve os valores aprovados; e `select public.resolve_applicable_first_response_minutes('<contato>')` devolve
15.

## Etapa 088 — Parar o relógio do SLA fora do horário comercial (no banco)
**Onda 3 · Alta · Banco** · Achados: A-024
**Problema hoje:** `register_first_response_internal` calcula o prazo com `make_interval` sobre tempo
corrido. Mensagem que chega sábado à noite já nasce violada na segunda de manhã.
**Causa raiz:** o cálculo ignora `talkx_settings.business_hours` (hoje seg–sex 08:00–18:00), que o único
leitor no sistema é `supabase/functions/talkx-send/index.ts:533`.
**Caminho recomendado:** crie uma função de banco que some minutos **úteis** (recebe início e minutos, devolve
o instante limite, pulando fora do horário e fim de semana) e use-a em
`register_first_response_internal`. Leia a janela de `talkx_settings.business_hours`, a mesma fonte que o
Talk X usa — não crie segunda configuração de horário. **Atalho tentador a evitar:** fazer o cálculo no front:
o status de violação é gravado pelo banco e lido por três telas; se o cálculo mora no navegador, cada tela
responde diferente.
**Arquivos:** nova migration.
**Não tocar / armadilhas:** feriado não está em nenhuma tabela hoje; trate só horário e dia da semana, e
registre a lacuna de feriado no progresso (não invente tabela de feriado sem o dono pedir).
**Depende de:** 087 · **Libera:** 089, 090
**Risco e reversão:** médio — o cálculo afeta o indicador de toda a operação. Teste a função isoladamente com
casos de borda (sábado 23:00, sexta 17:55, segunda 08:00).
**Aprovação humana antes do merge:** **sim** (DDL em produção).
**Como verificar:** chamadas diretas à função nova com os casos de borda acima, comparando com o resultado
esperado calculado à mão, no progresso.

## Etapa 089 — Fazer o front usar o mesmo cálculo de prazo do banco
**Onda 3 · Alta · Hooks** · Achados: A-024
**Problema hoje:** `src/hooks/sla/useSLACalculation.ts:70` calcula sobre tempo corrido, igual ao banco antes
da 088 — então, depois dela, a tela e o banco passariam a discordar.
**Causa raiz:** o mesmo cálculo em dois lugares.
**Caminho recomendado:** o front passa a **ler** o instante limite que o banco gravou, em vez de recalcular.
Se o banco ainda não o gravar, a etapa 088 deve acrescentar a coluna/retorno — resolva isso antes de tocar no
front. **Atalho tentador a evitar:** reimplementar a soma de minutos úteis em TypeScript "para ficar igual";
dois cálculos nunca ficam iguais por muito tempo (é a causa de A-062).
**Arquivos:** `src/hooks/sla/useSLACalculation.ts`, `src/hooks/sla/useApplicableSLA.ts`,
`src/components/inbox/VirtualizedRealtimeList.tsx`.
**Não tocar / armadilhas:** a lista da caixa de entrada é virtualizada e renderiza o indicador por linha; não
faça consulta por linha.
**Depende de:** 088 · **Libera:** 090
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** `npx vitest run src/hooks/sla/__tests__/`; e uma conversa real mostra o mesmo prazo na
tela e no banco.

## Etapa 090 — Fazer o SLA gravar evento em `sla_alert_events`
**Onda 3 · Alta · Banco** · Achados: A-025
> **Revalidado em 01/12/2026:** **parcialmente feita sozinha:** `sla_alert_events` já existe e tem 85
> linhas, e há escalonamento automático por cron em `sla_violations`. Reconfira o que falta gravar antes de
> escrever código. Ver A-025.

**Problema hoje:** as funções `record_sla_alert` e `resolve_sla_alert` existem no banco e **nunca são
chamadas**; `sla_alert_events` tem **0 linhas**. O aviso morre no toast da aba aberta
(`src/hooks/sla/useSLANotifications.ts:298`).
**Causa raiz:** a tabela e as funções foram criadas e o gatilho que as alimentaria não.
**Caminho recomendado:** chame `record_sla_alert` do lugar onde o estado de violação é decidido no banco (o
mesmo caminho de `register_first_response_internal`), com a severidade (`warning` no amarelo, `breached` no
vermelho) que a tabela já prevê, e `resolve_sla_alert` quando a conversa receber a primeira resposta.
**Atalho tentador a evitar:** gravar o evento do front — fecha a aba, não grava.
**Arquivos:** nova migration.
**Não tocar / armadilhas:** evite duplicar evento a cada reavaliação; use a chave de idempotência que a tabela
já tem (ou acrescente uma).
**Depende de:** 088 · **Libera:** 091, 092
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** **sim** (DDL em produção).
**Como verificar:** em descartável, deixar uma conversa estourar o amarelo e conferir
`select count(*) from sla_alert_events` = 1; responder e conferir o evento resolvido.

## Etapa 091 — Enviar push de SLA vermelho para atendente e supervisor
**Onda 3 · Alta · Backend** · Achados: A-025
> **Revalidado em 01/12/2026:** inalterada — zero push server-side hoje. Ver A-025.

**Problema hoje:** a regra do dono manda push para atendente **e** supervisor quando o SLA entra no vermelho;
hoje não há nenhum push.
**Causa raiz:** o canal de notificação existe (`notifications`, usado por `connection-health-check`) e o SLA
não o usa.
**Caminho recomendado:** reaproveite exatamente o caminho de notificação de `connection-health-check`
(inserção em `notifications` com chave de idempotência por evento), disparado pelo evento que a 090 passou a
gravar. Um job de 1 minuto lendo `sla_alert_events` sem notificação enviada é mais simples e mais testável que
um gatilho. **Atalho tentador a evitar:** mandar push a cada reavaliação do mesmo estouro.
**Arquivos:** nova migration (job + função) e/ou edge nova.
**Não tocar / armadilhas:** a regra do dono diz que preferência **só adiciona** gente; atendente e supervisor
da conversa recebem sempre.
**Depende de:** 090 · **Libera:** 092, 093
**Risco e reversão:** médio (volume de notificação). Comece com o limite alto e observe.
**Aprovação humana antes do merge:** **sim** (DDL em produção).
**Como verificar:** em descartável, um estouro gera exatamente 2 notificações (dono da conversa + supervisor)
e nenhuma na segunda avaliação do mesmo estouro.

## Etapa 092 — Enviar e-mail ao supervisor após 1 hora sem resposta
**Onda 3 · Alta · Backend** · Achados: A-025
> **Revalidado em 01/12/2026:** inalterada — zero e-mail hoje. Ver A-025.

**Problema hoje:** a regra do dono prevê e-mail ao supervisor em 1 h; não existe.
**Causa raiz:** idem 091.
**Caminho recomendado:** no mesmo job da 091, quando o evento tiver mais de 1 hora útil sem resolução, chame
`send-email` (edge que já existe) uma única vez por evento, com chave de idempotência.
**Arquivos:** migration do job; reuso de `supabase/functions/send-email/`.
**Não tocar / armadilhas:** "1 hora" é hora **útil**, pela função da etapa 088 — não tempo corrido.
**Depende de:** 091 · **Libera:** 093
**Risco e reversão:** médio (e-mail para pessoa real). Teste em descartável com endereço de teste.
**Aprovação humana antes do merge:** **sim** (DDL em produção e envio externo).
**Como verificar:** em descartável, um evento de 1 h útil gera 1 e-mail; dois ciclos seguidos não geram o
segundo.

## Etapa 093 — Avisar o admin quando a mesma fila tiver 3 ou mais conversas no vermelho
**Onda 3 · Alta · Backend** · Achados: A-025
> **Revalidado em 01/12/2026:** inalterada — zero alerta de fila hoje. Ver A-025.

**Problema hoje:** a regra do dono é explícita: admin é avisado quando **a mesma fila** tem 3 ou mais
conversas no vermelho ao mesmo tempo — "fila sem gente, não atendente lento". Não existe.
**Causa raiz:** idem 091.
**Caminho recomendado:** no mesmo job, agrupe os eventos não resolvidos por `queue_id` e, ao cruzar 3, gere
uma notificação para admin com a chave por fila e por hora (para não repetir).
**Arquivos:** migration do job.
**Não tocar / armadilhas:** hoje existe **1 fila** no sistema; o alerta vai disparar com facilidade. Combine o
limite com o dono antes de ligar.
**Depende de:** 092 · **Libera:** 094
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** **sim** (DDL em produção).
**Como verificar:** em descartável, 3 conversas no vermelho na mesma fila → 1 notificação para admin; 2 → 0.

## Etapa 094 — Ligar a tela de preferências de alerta de SLA à tabela que já existe
**Onda 3 · Média · Interface** · Achados: A-025
> **Revalidado em 01/12/2026:** inalterada. Ver A-025.

**Problema hoje:** a tabela de preferências criada em
`supabase/migrations/20261011180337_sla_alert_events_and_preferences.sql:97` não tem quem escreva nem quem
leia; `src/components/settings/sla/SLARuleFormDialog.tsx:267` não a usa.
**Causa raiz:** a tabela foi criada antes da tela.
**Caminho recomendado:** tela simples de preferência por usuário (quais alertas quer receber), lembrando que
pela regra do dono a preferência **só adiciona** destinatário — nunca remove admin e supervisor dos alertas
obrigatórios. Deixe isso explícito no texto da tela.
**Arquivos:** `src/components/settings/sla/`; hook novo.
**Não tocar / armadilhas:** não permita desmarcar o que é obrigatório.
**Depende de:** 093 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** salvar preferência, recarregar e ver persistida; e um alerta obrigatório continua chegando
com tudo desmarcado.

## Etapa 095 — Expor o prazo aplicável ao atendente por RPC (latente, mas vale fechar)
**Onda 3 · Baixa · Banco** · Achados: A-006
**Problema hoje:** `sla_rules` é legível só por admin/supervisor e os consumidores rodam na sessão do atendente
(`src/components/inbox/VirtualizedRealtimeList.tsx:340`, `src/components/inbox/chat/ChatPanelHeader.tsx:83`).
**Hoje isso não tem efeito:** `sla_rules` tem **0 linhas para todo mundo**, e `useApplicableSLA.ts:110-127` cai
em `sla_configurations`, que é legível por `authenticated`. Atendente e admin resolvem o mesmo prazo.
**Causa raiz:** a regra fica numa tabela protegida e a tela do atendente depende dela.
**Caminho recomendado:** o mesmo desenho da etapa 063: RPC que devolve **o número de minutos aplicável ao
contato**, decidido no servidor por `resolve_applicable_first_response_minutes`, com checagem de visibilidade do
contato. Isso fecha a lacuna antes de ela aparecer. **Atalho tentador a evitar:** abrir `sla_rules` para
`authenticated` — regra de SLA por cliente é informação comercial.
**Arquivos:** nova migration; `src/hooks/sla/useApplicableSLA.ts`.
**Não tocar / armadilhas:** não remova o fallback para `sla_configurations`; ele é o que faz funcionar hoje.
**Depende de:** 087 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** **sim** (DDL em produção).
**Como verificar:** com token de atendente, a RPC devolve o prazo do contato dele e erro para contato alheio; e
com uma regra cadastrada em descartável, atendente e admin veem o **mesmo** prazo.

## Etapa 096 — Fazer campanha nova nascer restrita ao horário comercial (banco)
**Onda 3 · Alta · Banco** · Achados: A-104
**Problema hoje:** `supabase/migrations/20260908120000_talkx_segments_templates_events.sql:74` define
`business_hours_only DEFAULT false`, e `multiplix_dispatches.business_hours_only` também nasce `false`. A
decisão do dono é **nascer `true`**: "quem quiser enviar fora do horário desliga de propósito".
**Causa raiz:** o padrão foi escolhido antes da decisão.
**Caminho recomendado:** `ALTER TABLE … ALTER COLUMN business_hours_only SET DEFAULT true` nas duas tabelas.
**Não** altere as linhas existentes nesta etapa (é a 098, com o dono).
**Arquivos:** nova migration.
**Não tocar / armadilhas:** as 10 campanhas atuais são fixtures de E2E; mexer nelas pode quebrar a suíte.
**Depende de:** — · **Libera:** 097, 098
**Risco e reversão:** baixo; reverter restaura o default.
**Aprovação humana antes do merge:** **sim** (DDL em produção).
**Como verificar:** `insert` de campanha sem informar o campo, em descartável, nasce com `true`.

## Etapa 097 — Fazer o formulário de campanha nascer com horário comercial ligado
**Onda 3 · Alta · Interface** · Achados: A-104
**Problema hoje:** `src/components/talkx/useCampaignEditor.ts:529` e
`src/components/talkx/TalkXCampaignScheduled.tsx:206,250` usam `?? false` — o formulário sobrepõe o default do
banco.
**Causa raiz:** o valor padrão está escrito em dois lugares e os dois dizem `false`.
**Caminho recomendado:** troque o `?? false` por `?? true` nos três pontos. Melhor ainda: deixe o campo
**sem** valor padrão no front e confie no default do banco para campanha nova, mantendo o valor carregado ao
editar campanha existente — um default só, no banco.
**Arquivos:** `src/components/talkx/useCampaignEditor.ts`,
`src/components/talkx/TalkXCampaignScheduled.tsx`.
**Não tocar / armadilhas:** ao **editar** campanha antiga (que é `false`), não force `true` — isso muda o
comportamento de campanha já aprovada pelo dono.
**Depende de:** 096 · **Libera:** 098
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** `npx vitest run src/components/talkx/__tests__/` com teste de campanha nova → campo
ligado; campanha antiga carregada → valor preservado.

## Etapa 098 — Decidir com o dono o que fazer com as campanhas já criadas em 24/7
**Onda 3 · Média · Dados** · Achados: A-104
**Problema hoje:** as 10 campanhas existentes estão com `business_hours_only = false` (todas são fixtures de
E2E, mas o padrão vale para as próximas reais).
**Causa raiz:** acúmulo com o padrão antigo.
**Caminho recomendado:** pergunte em uma linha: "as campanhas já criadas podem disparar de madrugada; ligar o
horário comercial nelas?" Se sim, `update` apenas nas que **não** são fixture de E2E (filtre pelo prefixo
`[E2E TalkX:` no nome).
**Arquivos:** nenhum (operação) ou script em `scripts/`.
**Não tocar / armadilhas:** **não altere as fixtures de E2E** — a suíte depende delas.
**Depende de:** 097 · **Libera:** —
**Risco e reversão:** reversível por `update`.
**Aprovação humana antes do merge:** **sim** (dado de produção e decisão de negócio).
**Como verificar:** `select business_hours_only, count(*) from talkx_campaigns where name not like '[E2E%' group by 1`.

## Etapa 099 — Fazer o Multiplix ler o horário comercial configurado
**Onda 3 · Baixa · Backend** · Achados: A-062
**Problema hoje:** `supabase/functions/multiplix-send/index.ts:371,578,892,1208` usam 08:00–18:00 **fixo no
código**; o Talk X lê `talkx_settings.business_hours`. Hoje coincide (o setting é exatamente 08:00–18:00, dias
1–5), então ninguém percebeu.
**Causa raiz:** a mesma regra escrita em dois lugares, um deles literal.
**Caminho recomendado:** o Multiplix passa a ler a mesma configuração que o Talk X lê, nos quatro pontos.
Melhor: extraia a avaliação de janela para `_shared/` e use nos dois motores — é a única extração autorizada
aqui. **Atalho tentador a evitar:** copiar os valores do setting para constantes do Multiplix "porque hoje
são iguais".
**Arquivos:** `supabase/functions/multiplix-send/index.ts`; possivelmente novo arquivo em
`supabase/functions/_shared/`.
**Não tocar / armadilhas:** o Talk X usa `talkx_engine_window_open`; verifique se ela serve ao Multiplix antes
de duplicar.
**Depende de:** — · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** teste de unidade do Multiplix com janela 09:00–19:00 → recusa às 08:30; com 08:00–18:00 →
aceita.

## Etapa 100 — Teste de regressão do padrão de horário comercial de campanha
**Onda 3 · Baixa · Testes** · Achados: A-104
**Problema hoje:** nada impede o default voltar a `false`.
**Causa raiz:** falta teste do default.
**Caminho recomendado:** teste de banco (no harness descartável) afirmando o default das duas colunas, e teste
de componente afirmando o estado inicial do formulário.
**Arquivos:** testes novos.
**Não tocar / armadilhas:** —
**Depende de:** 096, 097 · **Libera:** —
**Risco e reversão:** nenhum.
**Aprovação humana antes do merge:** não
**Como verificar:** os dois testes passam e falham ao reverter as etapas 096/097.

## Etapa 101 — Corrigir o executor de auto-fechamento para realmente fechar a conversa
**Onda 3 · Alta · Backend** · Achados: A-028
**Problema hoje:** `supabase/functions/auto-close-conversations/index.ts:185` apenas **retira o atendente**,
sem mudar `conversation_status`. Se alguém agendar a função achando que está pronta, 3.990 conversas perdem o
atendente de uma vez e voltam para a fila sem dono, sem sair da caixa de entrada.
**Causa raiz:** o executor implementa metade da operação que o nome promete.
**Caminho recomendado:** a função passa a chamar a RPC de fechamento que já existe
(`close_conversation_atomic`, 10 guardas, 1ª `authentication_required`) para cada conversa elegível, em vez de
escrever em `contacts` direto. Respeite as guardas: conversa `waiting` não pode ir para `archived`
(`conversation_waiting_cannot_be_archived`), e fechar de novo sem reabrir é recusado
(`conversation_closure_requires_reopen`) — o executor deve **pular** essas, não forçá-las.
**Atalho tentador a evitar:** `update contacts set conversation_status='resolved'` em lote — isso contorna o
gatilho de FSM e os registros de `conversation_events`.
**Arquivos:** `supabase/functions/auto-close-conversations/index.ts`.
**Não tocar / armadilhas:** **não agende a função nesta etapa.** Ligar o agendamento é a 103, depois da
decisão do dono.
**Depende de:** — · **Libera:** 102, 103
**Risco e reversão:** baixo enquanto não houver agendador.
**Aprovação humana antes do merge:** não
**Como verificar:** em descartável, com 3 conversas inativas, a chamada manual fecha as elegíveis e pula a
`waiting`, registrando o motivo.

## Etapa 102 — Dizer na tela de automações que o auto-fechamento está desligado
**Onda 3 · Média · Interface** · Achados: A-028
**Problema hoje:** `src/components/settings/AutomationSettings.tsx:101` e
`src/components/settings/AutoCloseSettings.tsx:94` salvam a configuração e respondem "Configuração salva",
embora `auto_close_config.is_enabled = false` e **nenhum dos 30 cron jobs** chame o executor — nada acontece.
**Causa raiz:** a tela confirma a gravação da configuração, e o usuário entende confirmação do comportamento.
**Caminho recomendado:** acrescente na tela o estado real do agendamento ("esta automação ainda não tem
agendamento ativo; a configuração fica guardada") até a etapa 103 estar concluída. Depois dela, troque pelo
estado verdadeiro.
**Arquivos:** `src/components/settings/AutoCloseSettings.tsx`,
`src/components/settings/AutomationSettings.tsx`.
**Não tocar / armadilhas:** não esconda a tela — o dono precisa poder configurar antes de ligar.
**Depende de:** 101 · **Libera:** 103
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** a tela mostra o aviso; teste de componente afirma o texto.

## Etapa 103 — Levar ao dono a decisão de ligar o auto-fechamento
**Onda 3 · Alta · Operação** · Achados: A-028, A-026
**Problema hoje:** `auto_close_config` está `is_enabled = false` com `inactivity_hours = 24`, e as regras do
dono dizem explicitamente que **o encerramento automático por inatividade de 24 h fica desligado** — o único
fechamento automático previsto é o arquivamento aos 30 dias.
**Causa raiz:** a configuração existe e contradiz a decisão escrita.
**Caminho recomendado:** **não ligue.** Confirme com o dono que a decisão continua valendo e, se continuar,
remova a promessa da tela (ou marque como indisponível) em vez de deixar um interruptor que não deve ser
usado. Se ele mudar de ideia, agende o executor da 101 com `x-cron-secret` do vault, como os outros 30 jobs.
**Atalho tentador a evitar:** agendar "para testar" — 3.990 conversas são afetadas no primeiro ciclo.
**Arquivos:** nenhum, ou migration do job se o dono mudar a decisão.
**Não tocar / armadilhas:** —
**Depende de:** 102 · **Libera:** —
**Risco e reversão:** **alto se ligado por engano.**
**Aprovação humana antes do merge:** **sim** (decisão de negócio e cron em produção).
**Como verificar:** a decisão registrada no progresso e em `docs/contexto/regras/manual/regras.md`.

## Etapa 104 — Construir o arquivamento automático aos 30 dias
**Onda 3 · Alta · Banco** · Achados: A-027, A-026
**Problema hoje:** a regra do dono prevê arquivamento após 30 dias sem interação. Verifiquei os **30 cron
jobs ativos** um por um: **nenhum faz isso**, e não há migration correspondente. Resultado: 3.990 conversas
`open`, das quais **2.015 sem alteração há mais de 30 dias**.
**Causa raiz:** a regra nunca foi implementada.
**Caminho recomendado:** função de banco que selecione conversas sem interação (sem mensagem e sem evento) há
mais de 30 dias e as arquive **pela RPC existente**, respeitando a proibição de arquivar `waiting`. Processe
por lote (`LIMIT` + `FOR UPDATE SKIP LOCKED`, como `sweep_stuck_outbound_messages` já faz) para não travar a
tabela. Agende só depois da 105.
**Atalho tentador a evitar:** rodar a primeira vez sem limite — 2.015 conversas mudando de estado de uma vez
disparam gatilhos, eventos e realtime para todos os usuários conectados.
**Arquivos:** nova migration.
**Não tocar / armadilhas:** a regra do dono diz que cliente que escrever depois **reabre** — o gatilho
`trg_conversation_reopen_on_inbound` já cuida disso e não deve ser alterado.
**Depende de:** 101 · **Libera:** 105, 106
**Risco e reversão:** a função sozinha não faz nada até ser agendada.
**Aprovação humana antes do merge:** **sim** (DDL em produção).
**Como verificar:** em descartável, com conversas de 31 e 29 dias, a função arquiva a primeira e não a
segunda.

## Etapa 105 — Arquivar o acúmulo de 2.015 conversas em lotes acompanhados
**Onda 3 · Alta · Dados** · Achados: A-026
**Problema hoje:** metade da base está `open` sem significado operacional; o atendente não distingue "cliente
esperando" de "conversa de seis meses atrás".
**Causa raiz:** ausência do arquivamento (etapa 104).
**Caminho recomendado:** com a 104 pronta, rode em lotes pequenos (comece com 50) **fora do horário de
atendimento**, acompanhando a fila do atendente e o realtime. Confirme com o dono o tamanho do primeiro lote.
**Atalho tentador a evitar:** rodar tudo numa chamada.
**Arquivos:** nenhum (operação).
**Não tocar / armadilhas:** o arquivamento dispara realtime para quem está com a caixa aberta; avise a equipe.
**Depende de:** 104 · **Libera:** 106
**Risco e reversão:** reversível (`archived` → `open`), mas gera eventos novos.
**Aprovação humana antes do merge:** **sim** (mudança de estado em massa em produção).
**Como verificar:** `select conversation_status, count(*) from contacts where deleted_at is null group by 1`
sai de `open 3.990` para a distribuição esperada; a contagem de `open` com mais de 30 dias vai a 0.

## Etapa 106 — Agendar o arquivamento automático
**Onda 3 · Média · Banco** · Achados: A-027
**Problema hoje:** sem agendamento, o acúmulo volta.
**Causa raiz:** idem.
**Caminho recomendado:** cron diário, fora do horário comercial, chamando a função da 104 com limite por
execução. Siga o formato dos 30 jobs existentes (`net.http_post` com `x-cron-secret` do vault, ou chamada
direta de função quando não houver edge).
**Arquivos:** nova migration.
**Não tocar / armadilhas:** não use intervalo curto; é operação de varredura.
**Depende de:** 105 · **Libera:** —
**Risco e reversão:** `update cron.job set active=false` reverte.
**Aprovação humana antes do merge:** **sim** (cron em produção).
**Como verificar:** `select jobname, schedule, active from cron.job where jobname like '%arquiv%'`; e no dia
seguinte a contagem de conversas antigas não cresceu.

## Etapa 107 — Alinhar o alvo de conflito do webhook com o índice único de `messages.external_id`
**Onda 3 · Alta · Backend** · Achados: A-068
**Problema hoje:** `supabase/functions/_shared/evolution-webhook-messages.ts:1045` faz `upsert` com alvo de
conflito mais estreito que o índice único global de `external_id`; o pré-check em `:948` usa o mesmo escopo
estreito e é **cego** para a linha conflitante.
`supabase/migrations/20260930230000_drop_redundant_messages_external_id_index.sql:6` documenta os três índices
convivendo. Medição: **0 pares de `external_id` com remetentes diferentes** hoje — risco latente.
**Causa raiz:** o índice e o `upsert` descrevem unicidades diferentes.
**Caminho recomendado:** decida **qual** é a unicidade correta e faça as duas pontas concordarem. Dado que
`external_id` vem do provedor e é global por mensagem, o alvo do `upsert` deve ser o mesmo do índice único
global. Ajuste o pré-check de `:948` para o mesmo escopo. **Atalho tentador a evitar:** remover o índice único
global para o `upsert` parar de conflitar — ele é o que impede mensagem duplicada no histórico.
**Arquivos:** `supabase/functions/_shared/evolution-webhook-messages.ts`.
**Não tocar / armadilhas:** essa função é o caminho de **recebimento** de mensagem; qualquer erro aqui perde
mensagem de cliente. Teste com os casos do próprio arquivo de teste antes.
**Depende de:** — · **Libera:** 108
**Risco e reversão:** **alto** — é o caminho de recebimento. Reverter = reverter a PR e redeployar.
**Aprovação humana antes do merge:** não
**Como verificar:** `npx vitest run` nos testes do webhook; e, em descartável, reenviar o mesmo evento duas
vezes → 1 mensagem, sem erro no log.

## Etapa 108 — Registrar a mensagem descartada por conflito em vez de engolir o erro
**Onda 3 · Média · Backend** · Achados: A-068
**Problema hoje:** quando o conflito acontece, o único registro é uma linha de log do servidor — a mensagem
não entra na conversa e o atendente nunca vê.
**Causa raiz:** o erro de duplicidade é tratado como ruído.
**Caminho recomendado:** no caminho de erro do `upsert`, grave em `webhook_failures` (tabela que já existe,
com policy de `service_role`) o evento e o motivo, para que exista inventário do que foi descartado.
**Arquivos:** `supabase/functions/_shared/evolution-webhook-messages.ts`.
**Não tocar / armadilhas:** não grave o conteúdo da mensagem em claro se ela contiver dado pessoal além do
necessário para reprocessar.
**Depende de:** 107 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** em descartável, forçar conflito → 1 linha em `webhook_failures`.

## Etapa 109 — Dar `DEFAULT` e `NOT NULL` a `messages.status`, e `CHECK` depois
**Onda 3 · Baixa · Banco** · Achados: A-069
**Problema hoje:** `messages.status` não tem `CHECK` (as constraints existentes são `delivery_attempt_count`,
`delivery_claim_state`, `message_type`, `sender` e `single_outbound_destination`) e há **82 linhas com valor
vazio**, mais 5 nulas nos últimos 30 dias.
**Correção à versão original desta etapa:** a verificação adversarial mostrou que (a)
`src/adapters/evolutionAdapter.ts:44` **não lê** `messages.status` — lê `evo.status`, o campo cru da Evolution,
e `:45` passa por `mapStatus()` (`:81-92`), que tem dicionário fechado e fallback `|| 'sent'`, já defendendo
contra grafia desconhecida; e (b) **`CHECK` não rejeita `NULL` no Postgres**, então ele não teria impedido
nenhuma das 82 linhas. O que resolve é `DEFAULT` + `NOT NULL`.
**Causa raiz:** caminhos de escrita que omitem a coluna.
**Caminho recomendado:** nesta ordem: (1) etapa 110 limpa as 82 linhas; (2) `ALTER COLUMN status SET DEFAULT`
com o valor correto para o caminho que omite; (3) `SET NOT NULL`; (4) só então, se ainda fizer sentido, o
`CHECK` com os valores medidos em produção, criado `NOT VALID` e validado depois para não travar a tabela de
62 mil linhas. **Atalho tentador a evitar:** criar enum e migrar o tipo da coluna — mudança de tipo em tabela
grande, em produção, por um problema que `DEFAULT`/`NOT NULL` resolve.
**Arquivos:** nova migration.
**Não tocar / armadilhas:** levante os valores **de produção**
(`select status, count(*) from messages group by 1`), não os do código; se faltar um valor na lista, o
recebimento de mensagem passa a falhar.
**Depende de:** 110 · **Libera:** —
**Risco e reversão:** médio. Reverter = `DROP CONSTRAINT` / `DROP NOT NULL`.
**Aprovação humana antes do merge:** **sim** (DDL em produção).
**Como verificar:** `insert` omitindo a coluna, em descartável, nasce com o padrão; recebimento normal continua
por 24 h; `select count(*) from messages where status is null` → 0.

## Etapa 110 — Decidir e aplicar o status das 82 mensagens com valor vazio
**Onda 3 · Média · Dados** · Achados: A-069
**Problema hoje:** 82 linhas com `status` vazio e 5 nulas — elas não aparecem corretamente nos contadores nem
no relatório.
**Causa raiz:** caminho de escrita que gravou vazio.
**Caminho recomendado:** inspecione uma amostra para descobrir o que elas são (remetente, direção, data) e
atribua o status correto por regra, não por chute. Se não for possível determinar, use um valor explícito
(ex.: `desconhecido`) e inclua-o no `CHECK` da 109.
**Arquivos:** script em `scripts/`.
**Não tocar / armadilhas:** não marque como `sent` sem prova de que saiu.
**Depende de:** — · **Libera:** 109
**Risco e reversão:** reversível se você guardar a lista de ids antes.
**Aprovação humana antes do merge:** **sim** (escrita em dado de produção).
**Como verificar:** `select count(*) from messages where coalesce(status,'')=''` → 0.

## Etapa 111 — Confirmar que a semântica de reação está alinhada entre banco e cliente
**Onda 3 · Baixa · Testes** · Achados: A-070
**Problema hoje:** o esquema tem duas unicidades do lado do agente e a limpeza do `UNIQUE` redundante virou a
etapa 119. O que falta aqui é **travar a regra com teste**, para ninguém reintroduzir a unicidade de três
colunas achando que o produto permite várias reações por agente.
**Causa raiz:** regra deliberada (uma reação por agente, semântica do WhatsApp, migration
`20261107121000_message_reactions_one_per_agent.sql`) sem teste que a declare.
**Caminho recomendado:** teste no harness de banco afirmando: agente troca de emoji → a linha é **substituída**
(o cliente usa `upsert ... onConflict: 'message_id,user_id'`, `src/hooks/reactions/useReactionMutations.ts:104-108`);
contato reage com dois emojis diferentes → **duas** linhas.
**Arquivos:** teste no harness de banco.
**Não tocar / armadilhas:** não altere nenhuma das constraints nesta etapa (é a 119).
**Depende de:** — · **Libera:** 119
**Risco e reversão:** nenhum.
**Aprovação humana antes do merge:** não
**Como verificar:** `node --test` no teste novo; ele falha se alguém trocar a regra.

## Etapa 112 — Registrar o drift aceito do índice de telefone onde o agente lê primeiro
**Onda 3 · Baixa · Documentação** · Achados: A-071
**Problema hoje:** `supabase/migrations/20261107122000_contacts_phone_search_digits.sql:7` cria
`contacts_phone_search_digits_trgm_idx`, e em produção o índice é `idx_contacts_phone_search_digits_trgm`
(416 kB, mesma definição GIN).
**Correção à versão original desta etapa:** o drift **já está registrado e aceito pelo repositório** —
`scripts/db-audit/migration-evidence.json:1252` descreve a divergência, inclusive a diferença de expressão, e
`supabase/schema-manifest.json:2999` rastreia o nome real. E o cenário de falha (reaplicar e duplicar o índice)
exige re-executar uma migration que já consta no ledger, o que o fluxo de `docs/agentes/banco.md` impede.
**Portanto: não altere a migration.**
**Caminho recomendado:** o que falta é visibilidade. Registre em `docs/agentes/banco.md` a lista de drifts
conhecidos e aceitos, apontando para `migration-evidence.json` — hoje um agente que encontra a divergência não
tem como saber que ela é conhecida, e vai "consertar".
**Atalho tentador a evitar:** renomear o índice em produção ou editar a migration aplicada.
**Arquivos:** `docs/agentes/banco.md`.
**Não tocar / armadilhas:** não toque na migration nem no índice.
**Depende de:** — · **Libera:** 113
**Risco e reversão:** nenhum.
**Aprovação humana antes do merge:** não
**Como verificar:** o documento lista o drift e aponta a evidência; `bun run db:guard` continua passando.

## Etapa 113 — Varrer o resto do schema por drift igual a este
**Onda 3 · Média · Banco** · Achados: A-071
**Problema hoje:** um drift encontrado significa que a comparação não é completa — podem haver outros.
**Causa raiz:** objetos criados fora do fluxo de migration.
**Caminho recomendado:** compare o conjunto de índices, constraints e funções do banco ao vivo com o que as
1.178 migrations criariam, listando o que existe num lado e não no outro. Os scripts de
`scripts/db-audit/` já fazem parte disso (`check-migration-drift.mjs`); verifique por que este caso passou e
amplie a checagem para cobri-lo.
**Arquivos:** `scripts/db-audit/check-migration-drift.mjs`.
**Não tocar / armadilhas:** não corrija os drifts encontrados nesta etapa; liste-os no progresso.
**Depende de:** 112 · **Libera:** —
**Risco e reversão:** nenhum.
**Aprovação humana antes do merge:** não
**Como verificar:** `bun run db:guard` (ou o script direto) aponta este caso antes da 112 e nenhum depois.

## Etapa 114 — Restringir o recibo de entrega à conexão correta
**Onda 3 · Média · Backend** · Achados: A-076
**Problema hoje:** `supabase/functions/_shared/evolution-webhook-messages.ts:1008` casa o recibo de envio sem
restringir pela conexão de origem. Hoje o risco está parado porque só uma linha está conectada.
**Causa raiz:** o casamento usa só o identificador da mensagem, que pode repetir entre instâncias.
**Caminho recomendado:** acrescente `whatsapp_connection_id` ao critério de casamento, usando a instância que
veio no próprio evento do webhook.
**Arquivos:** `supabase/functions/_shared/evolution-webhook-messages.ts`.
**Não tocar / armadilhas:** o caminho de `manually_resolved_at = is.null` (que impede o recibo sobrescrever
resolução manual) está correto e tem teste; não o altere.
**Depende de:** 107 · **Libera:** —
**Risco e reversão:** médio (caminho de recebimento).
**Aprovação humana antes do merge:** não
**Como verificar:** `npx vitest run` nos testes do webhook, com caso de duas conexões e mesmo id → só a
mensagem da conexão certa é atualizada.

## Etapa 115 — Uniformizar a policy de `department_audit_logs` para ler `user_roles`
**Onda 3 · Baixa · Banco** · Achados: A-041, A-059
> **Revalidado em 01/12/2026:** mesma situação da etapa 041: o achado foi refutado (projeção sincronizada, 0
> divergentes). Endurecimento opcional, não correção. Ver A-059.

**Problema hoje:** a policy `dept_audit_select_own_dept` testa `p.role = ANY (ARRAY['admin','supervisor'])`
lendo `profiles`. **Importante:** a verificação adversarial derrubou a tese de que isso é divergência — existe
o gatilho `sync_profile_role` em `user_roles`, que projeta o papel mais alto em `profiles.role`
(`admin > supervisor > agent`), e os 10 perfis estão **100% consistentes**. Então a policy devolve hoje a mesma
resposta que consultar `user_roles`.
**Causa raiz:** a policy lê a projeção em vez da fonte — correto por acidente, não por desenho.
**Caminho recomendado:** troque a condição por `is_admin_or_supervisor(auth.uid())`, que é o que ~120 funções
usam, para a regra não depender de o gatilho continuar existindo. É mudança de legibilidade e robustez, não
de comportamento. Faça o mesmo em `talkx_test_sends_owner_admin_read`.
**Atalho tentador a evitar:** remover o gatilho de sincronia ou a coluna `profiles.role` — várias telas a usam
para **listar nomes** num seletor, e a guarda `prevent_profile_privilege_escalation` depende dela.
**Arquivos:** nova migration; as duas policies.
**Não tocar / armadilhas:** não mexa em `sync_profile_role` nem em `prevent_profile_privilege_escalation`.
**Depende de:** 040 · **Libera:** —
**Risco e reversão:** baixo (comportamento idêntico).
**Aprovação humana antes do merge:** **sim** (DDL em produção).
**Como verificar:** em descartável, promover alguém só em `user_roles` e confirmar que a leitura da auditoria de
departamento responde igual antes e depois da mudança da policy.

## Etapa 116 — Documentar que `profiles.role` é projeção, não fonte
**Onda 3 · Baixa · Documentação** · Achados: A-059
> **Revalidado em 01/12/2026:** continua valendo e ficou mais útil, com a medição de hoje para colar na
> documentação: 11 linhas em `user_roles`, 10 perfis, **0 divergentes** — e a armadilha a registrar é que a
> chave é `profiles.user_id = user_roles.user_id`, **não** `profiles.id`. Ver A-059.

**Problema hoje:** duas auditorias (a varredura automática e a primeira passada desta) concluíram, erradamente,
que `profiles.role` era uma segunda fonte de verdade em divergência. O gatilho `sync_profile_role` não está
documentado em lugar nenhum que um agente leia antes de mexer em papel.
**Causa raiz:** comportamento correto e invisível.
**Caminho recomendado:** registre em `docs/agentes/banco.md` e em `docs/contexto/regras/manual/regras.md`:
`user_roles` é a fonte; `profiles.role` é **projeção do papel mais alto**, mantida pelo gatilho
`sync_profile_role` (`sync_profile_role_from_user_roles`), e serve para listar nomes, nunca para autorizar.
Cite a ordem `admin > supervisor > agent`.
**Arquivos:** `docs/agentes/banco.md`, `docs/contexto/regras/manual/regras.md`.
**Não tocar / armadilhas:** não edite o que é gerado em `docs/contexto/` fora de `manual/`.
**Depende de:** 115 · **Libera:** —
**Risco e reversão:** nenhum.
**Aprovação humana antes do merge:** não
**Como verificar:** os dois documentos citam o gatilho pelo nome.

## Etapa 117 — Resolver o papel duplo da fixture `Devin E2E`
**Onda 3 · Baixa · Dados** · Achados: A-007, A-059
> **Revalidado em 01/12/2026:** inalterada — a fixture `Devin E2E` segue com `agent,supervisor` (medido em
> 01/12). Ver A-007 e A-059.

**Problema hoje:** a fixture `Devin E2E` tem **duas** linhas em `user_roles` (`agent` **e** `supervisor`). Não
é inconsistência (a projeção em `profiles.role` dá `supervisor`, como esperado), mas é o único perfil com papel
duplo e foi o que confundiu duas leituras seguidas.
**Causa raiz:** o teste precisou dos dois papéis, ou a promoção acumulou.
**Caminho recomendado:** com a suíte logada verde, verifique se os testes usam essa fixture nos dois papéis. Se
usarem, **mantenha** e registre o motivo ao lado da fixture (comentário no harness). Se não, remova a linha
sobrando. Esta etapa é consequência da 070.
**Arquivos:** nenhum (dado) ou `scripts/e2e-isolated/`.
**Não tocar / armadilhas:** não apague a fixture.
**Depende de:** 070 · **Libera:** 118
**Risco e reversão:** reversível.
**Aprovação humana antes do merge:** **sim** (privilégio em produção).
**Como verificar:** a suíte continua verde e o perfil tem o conjunto de papéis justificado por escrito.

## Etapa 118 — Verificar se `admin_set_role` acumula ou substitui papel
**Onda 3 · Baixa · Banco** · Achados: A-059
> **Revalidado em 01/12/2026:** inalterada — é uma verificação, e o refute de A-059 não a dispensa.

**Problema hoje:** não se sabe se a promoção acrescenta papel sem remover o anterior — o caso de `Devin E2E`
sugere que pode acumular, mas pode ter sido criação manual de fixture.
**Causa raiz:** comportamento não verificado.
**Caminho recomendado:** em backend descartável, promova um `agent` a `supervisor` por `admin_set_role` e conte
as linhas em `user_roles`. Se acumular e o produto tratar papel como valor único, a correção é fazer a função
substituir na mesma transação, **mantendo** as 4 guardas que ela já tem e acrescentando a de "não remover o
último admin", se não existir.
**Arquivos:** nova migration (só se a verificação mostrar acúmulo).
**Não tocar / armadilhas:** o gatilho `sync_profile_role` reage a `user_roles`; qualquer mudança precisa
continuar passando por ele.
**Depende de:** 117 · **Libera:** —
**Risco e reversão:** médio (privilégio).
**Aprovação humana antes do merge:** **sim** (DDL em produção, privilégio).
**Como verificar:** o resultado da verificação no progresso; se houver correção, 1 linha em `user_roles` após
promover.

## Etapa 119 — Limpar o `UNIQUE` redundante de `message_reactions`
**Onda 3 · Baixa · Banco** · Achados: A-070
**Problema hoje:** `message_reactions_message_id_user_id_emoji_key UNIQUE(message_id,user_id,emoji)` é coberto
por `message_reactions_one_per_agent UNIQUE(message_id,user_id)` e nunca tem efeito — 8 kB e uma atualização de
índice por escrita. **A regra de produto está correta e deliberada:** uma reação por agente por mensagem
(migration `20261107121000_message_reactions_one_per_agent.sql`, semântica do WhatsApp), e o cliente está
alinhado (`src/hooks/reactions/useReactionMutations.ts:104-108` faz `upsert` com
`onConflict: 'message_id,user_id'`, então trocar de emoji substitui a linha).
**Causa raiz:** constraint antiga não removida ao estreitar a regra.
**Caminho recomendado:** remova **somente** o `UNIQUE` de três colunas do lado do agente. **Não** toque em
`message_reactions_message_id_contact_id_emoji_key`, que é do lado do contato e tem semântica própria (o
contato pode reagir com emojis diferentes).
**Atalho tentador a evitar:** remover o `one_per_agent` — ele é a regra escolhida.
**Arquivos:** nova migration.
**Não tocar / armadilhas:** o `upsert` do webhook (`_shared/evolution-helpers.ts:471`) mira o alvo com emoji no
lado do contato; confirme que ele continua funcionando.
**Depende de:** — · **Libera:** —
**Risco e reversão:** baixo (tabela vazia).
**Aprovação humana antes do merge:** **sim** (DDL em produção).
**Como verificar:** em descartável, agente troca de emoji → linha substituída; contato reage com dois emojis →
duas linhas.

## Etapa 120 — Levar ao dono a decisão sobre `number_reputation`
**Onda 3 · Média · Operação** · Achados: A-092
**Problema hoje:** `number_reputation` tem **0 linhas** e nenhum `INSERT` em código ou migration; só há um
`SELECT` (`src/components/connections/NumberReputationMonitor.tsx:44`) e um `UPDATE` (`:75`). A coluna
`daily_limit` **nunca é consultada** por `talkx-send/index.ts:545` nem `multiplix-send/index.ts:591` — o único
limite efetivo é `talkx_settings.daily_limit_per_connection = 500`. O componente **já avisa** o usuário disso
em `:127-136`, então a tela não engana ninguém.
**Causa raiz:** recurso de aquecimento de número começado e parado.
**Caminho recomendado:** pergunte em uma linha: "aquecimento de número (limite crescente por dia) é recurso
que você quer, ou removemos a tabela e o cartão?" Se ele quiser, isso é projeto novo (não entra neste plano).
Se não quiser, as etapas 121 e 122 removem.
**Arquivos:** nenhum.
**Não tocar / armadilhas:** —
**Depende de:** — · **Libera:** 121, 122
**Risco e reversão:** —
**Aprovação humana antes do merge:** **sim** (decisão de negócio e custo).
**Como verificar:** decisão registrada em `docs/contexto/regras/manual/regras.md`.

## Etapa 121 — Remover o cartão de reputação de números (se o dono decidir remover)
**Onda 3 · Baixa · Interface** · Achados: A-092
**Problema hoje:** `src/components/connections/NumberReputationMonitor.tsx` é mantido para um recurso que não
existe.
**Causa raiz:** idem 120.
**Caminho recomendado:** remova o componente, sua montagem em `ConnectionsView.tsx:284` e os testes dele.
Mantenha a decisão registrada.
**Arquivos:** `src/components/connections/NumberReputationMonitor.tsx`,
`src/components/connections/ConnectionsView.tsx`, testes.
**Não tocar / armadilhas:** só execute se a 120 decidir remover.
**Depende de:** 120 · **Libera:** 122
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** `npx tsc --noEmit -p tsconfig.app.json` e `npx vitest run` passam; a tela de Conexões
carrega sem o cartão.

## Etapa 122 — Remover a tabela `number_reputation` (se o dono decidir remover)
**Onda 3 · Baixa · Banco** · Achados: A-092
**Problema hoje:** tabela vazia mantida no schema, no inventário e nos lints.
**Causa raiz:** idem 120.
**Caminho recomendado:** `DROP TABLE` em migration própria, após confirmar que nada mais a referencia
(policies, funções, views).
**Arquivos:** nova migration.
**Não tocar / armadilhas:** confirme que a etapa 121 já removeu o `SELECT` do front.
**Depende de:** 121 · **Libera:** —
**Risco e reversão:** tabela vazia; reverter = recriar.
**Aprovação humana antes do merge:** **sim** (DDL em produção).
**Como verificar:** `select count(*) from information_schema.tables where table_name='number_reputation'` → 0.

## Etapa 123 — Registrar nas regras o limite de envio que realmente vale
**Onda 3 · Baixa · Documentação** · Achados: A-092
**Problema hoje:** as regras do dono já registram que `number_reputation.daily_limit` é coluna morta, mas não
em `docs/agentes/`, onde o agente que mexe em campanha procura.
**Causa raiz:** a informação está em um lugar e não no outro.
**Caminho recomendado:** registre em `docs/agentes/regras-dominio.md` que o único limite efetivo é
`talkx_settings.daily_limit_per_connection` (hoje 500) e que não há limite por hora — o ritmo vem do
`speed_profile`.
**Arquivos:** `docs/agentes/regras-dominio.md`.
**Não tocar / armadilhas:** —
**Depende de:** 120 · **Libera:** —
**Risco e reversão:** nenhum.
**Aprovação humana antes do merge:** não
**Como verificar:** o documento cita a fonte e o valor medido.

## Etapa 124 — Separar erro de vazio na leitura de reputação (enquanto o cartão existir)
**Onda 3 · Baixa · Interface** · Achados: A-092
**Problema hoje:** se o dono decidir **manter** o recurso, o cartão esconde-se por falta de dado e por erro de
leitura pelo mesmo caminho.
**Causa raiz:** erro e vazio no mesmo ramo.
**Caminho recomendado:** o componente já tem aviso próprio de erro (`:109-113` documenta isso); confirme que o
ramo de erro é distinto do de vazio e, se não for, separe. Execute só se a 120 decidir manter.
**Arquivos:** `src/components/connections/NumberReputationMonitor.tsx`.
**Não tocar / armadilhas:** —
**Depende de:** 120 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** teste de componente com consulta em erro → aviso de erro, não cartão oculto.

## Etapa 125 — Guarda de banco: toda tabela nova com dado de negócio precisa de policy por operação
**Onda 3 · Média · CI** · Achados: A-038, A-072
**Problema hoje:** `department_audit_logs` chegou à produção com policy só de `SELECT`, e o front tentava
`INSERT`; `talkx_test_sends` chegou com policy que nunca pode ser verdadeira. Nada no CI percebeu.
**Causa raiz:** não há verificação de cobertura de policy por operação.
**Caminho recomendado:** acrescente ao `db-guard` (offline) uma checagem que, para cada tabela com RLS ligada,
compare as operações que o **código** realiza (grep por `.from('<tabela>').insert/update/delete` em `src/` e
nas edges) com as policies existentes, e reprove quando o código escreve e não há policy daquela operação. O
repositório já tem `scripts/db-audit/supabase-usage-guard.mjs`, que faz análise parecida — estenda-o.
**Atalho tentador a evitar:** exigir as 4 policies em toda tabela — muitas são só leitura por desenho.
**Arquivos:** `scripts/db-audit/supabase-usage-guard.mjs` (ou guarda nova em `scripts/ci/`).
**Não tocar / armadilhas:** a guarda vai encontrar casos legítimos (escrita só por `service_role`); preveja
lista de exceções declarada, como `known-violations.json` já faz.
**Depende de:** 040 · **Libera:** 126
**Risco e reversão:** baixo (guarda nova pode reprovar; comece em modo aviso).
**Aprovação humana antes do merge:** **sim** (mexe em CI).
**Como verificar:** `node --test` na guarda nova: ela reprova o caso de `department_audit_logs` antes da etapa
040 e aprova depois.

## Etapa 126 — Guarda de banco: policy que compara `auth.uid()` com `profiles.id`
**Onda 3 · Baixa · CI** · Achados: A-072
**Problema hoje:** três policies cometem esse erro (`talkx_test_sends_owner_admin_read`,
`vendor_own_sessions`, `vendor_own_insights`) e ele é invisível — a policy simplesmente nunca casa.
**Causa raiz:** `auth.uid()` e `profiles.id` são identificadores diferentes e o erro não dá erro.
**Caminho recomendado:** guarda que varre `pg_policies` procurando comparação direta entre `auth.uid()` e
coluna cujo nome termina em `profile_id` (ou a inversa), e reprova. Lista de exceção declarada para os casos
legítimos.
**Arquivos:** nova guarda em `scripts/ci/`.
**Não tocar / armadilhas:** a guarda precisa rodar contra o banco ao vivo ou contra o snapshot; prefira o
snapshot para não depender de credencial no CI.
**Depende de:** 125 · **Libera:** 287
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** **sim** (mexe em CI).
**Como verificar:** a guarda aponta as três policies hoje e nenhuma depois das etapas 042 e 287.

## Etapa 127 — Teste de banco para as transições de estado da conversa
**Onda 3 · Média · Testes** · Achados: A-026, A-028
**Problema hoje:** as regras de transição (open/waiting/resolved/archived, `waiting` não arquiva, fechar exige
reabrir) estão no gatilho de FSM e nas RPCs, e o arquivamento automático novo (104) passa a usá-las. Não há
teste que cubra a matriz.
**Causa raiz:** falta teste de especificação das transições.
**Caminho recomendado:** no harness de banco descartável, teste cada transição permitida e cada proibida,
afirmando o código de erro esperado (`conversation_waiting_cannot_be_archived`,
`conversation_closure_requires_reopen`). Esse é o padrão "teste como especificação" que as regras de negócio
geradas já citam.
**Arquivos:** `scripts/e2e-isolated/` + unit test em `scripts/ci/`.
**Não tocar / armadilhas:** não rode contra produção.
**Depende de:** 104 · **Libera:** —
**Risco e reversão:** nenhum.
**Aprovação humana antes do merge:** não
**Como verificar:** `node --test` no teste novo cobre as 12 combinações de transição.

## Etapa 128 — Teste de banco para o cálculo de prazo em horário comercial
**Onda 3 · Média · Testes** · Achados: A-024
**Problema hoje:** a função nova da etapa 088 decide o indicador de toda a operação e não tem teste.
**Causa raiz:** —
**Caminho recomendado:** teste com os casos de borda: sexta 17:55 + 15 min, sábado 23:00 + 15 min, segunda
08:00 + 30 min, e um caso que atravessa o fim de semana.
**Arquivos:** teste no harness de banco.
**Não tocar / armadilhas:** fixe o fuso (America/Sao_Paulo) no teste.
**Depende de:** 088 · **Libera:** —
**Risco e reversão:** nenhum.
**Aprovação humana antes do merge:** não
**Como verificar:** `node --test` passa; mudar a janela no setting muda o resultado esperado.

## Etapa 129 — Teste de regressão dos prazos de SLA configurados
**Onda 3 · Baixa · Testes** · Achados: A-023
**Problema hoje:** nada impede o prazo voltar a 5 minutos.
**Causa raiz:** valor de configuração sem teste.
**Caminho recomendado:** teste no harness afirmando que a configuração default ativa tem o prazo aprovado pelo
dono, e que o fallback da função é o mesmo valor.
**Arquivos:** teste no harness de banco.
**Não tocar / armadilhas:** o teste não deve depender do nome "Normal", e sim de `is_default and is_active`.
**Depende de:** 087 · **Libera:** —
**Risco e reversão:** nenhum.
**Aprovação humana antes do merge:** não
**Como verificar:** `node --test` passa e falha ao reverter a 087.

## Etapa 130 — Alertar quando houver conversa `waiting` sem atendente por tempo demais
**Onda 3 · Média · Banco** · Achados: A-026
**Problema hoje:** existe **1** conversa `waiting` hoje, e nada avisa se ela ficar parada — a regra do dono é
explícita: "sem atendente, ela sumiria da fila sem ninguém atender".
**Causa raiz:** o estado `waiting` não tem vigilância.
**Caminho recomendado:** reuse o job de SLA da etapa 091: conversa `waiting` sem dono por mais de N minutos
úteis gera notificação para supervisor. Combine N com o dono (o SLA de primeira resposta é um bom ponto de
partida).
**Arquivos:** migration do job de SLA.
**Não tocar / armadilhas:** não transforme isso em atribuição automática — a regra do dono diz que `waiting` é
ação humana ou reabertura sem dono.
**Depende de:** 091 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** **sim** (DDL em produção).
**Como verificar:** em descartável, uma conversa `waiting` antiga gera 1 notificação para supervisor.

## Etapa 131 — Registrar nas regras geradas tudo que a onda 3 mudou
**Onda 3 · Baixa · Documentação** · Achados: A-023, A-024, A-025, A-104, A-027
> **Revalidado em 01/12/2026:** acrescente o que mudou sozinho entre 22/11 e 01/12 (`sla_alert_events`
> populada, escalonamento por cron), não só o que a onda 3 mudar. Ver A-025.

**Problema hoje:** as regras escritas pelo dono marcam SLA como "parcial", arquivamento aos 30 dias como
"pendente de implementação" e o padrão de horário comercial como "pendente" — depois desta onda isso muda.
**Causa raiz:** o documento é a fonte de verdade das regras e precisa acompanhar.
**Caminho recomendado:** atualize `docs/contexto/regras/manual/regras.md` (é escrito por humanos e nunca
sobrescrito pela automação) marcando cada regra como **existe**, com a evidência (migration, arquivo, link da
PR).
**Arquivos:** `docs/contexto/regras/manual/regras.md`.
**Não tocar / armadilhas:** não edite nada em `docs/contexto/regras/` fora de `manual/` — o resto é gerado.
**Depende de:** 087, 088, 090, 096, 104 · **Libera:** —
**Risco e reversão:** nenhum.
**Aprovação humana antes do merge:** não
**Como verificar:** cada linha alterada cita a evidência.

---

# Onda 4 — Funcionalidades incompletas (132–171)

> Regra desta onda: **cada item tem duas saídas — ligar ou remover.** Nunca deixe "quase". A primeira etapa de
> cada bloco é levar a decisão ao dono quando houver custo (IA, envio, armazenamento); onde não houver custo, a
> escolha é técnica e você decide: **se nada no sistema usa e nada aponta para um plano escrito, remova.**

## Etapa 132 — Comparar a aba "Jornada v2" com a que está no ar e levar a decisão ao dono
**Onda 4 · Baixa · Interface** · Achados: A-082
> **Revalidado em 01/12/2026:** **ETAPA OBSOLETA — marque `[~]` e não execute.** a Jornada v2 **já está no
> ar**: `ConversationTabs.tsx:28` oferece a aba e `ConversationTabContent.tsx:198-200` monta o `JourneyTab`
> (245 linhas) sobre os 4 componentes de `src/components/inbox/tabs/journey/`. Não há o que comparar nem
> decidir. Ver A-082.

**Problema hoje:** `src/components/inbox/tabs/JourneyTab.tsx:18` — 1.758 linhas em 4 componentes, construídas e
testadas, **nunca montadas**. A aba que roda é uma versão mais pobre.
**Causa raiz:** trabalho concluído no componente e parado antes da montagem.
**Caminho recomendado:** levante o que a v2 faz a mais, em linguagem de negócio (o que o atendente passa a
ver), e apresente ao dono. Só isso. A troca é a 133. **Atalho tentador a evitar:** montar a v2 direto — ela
pode depender de coluna ou RPC que não existe, e aí a aba quebra para todos.
**Arquivos:** nenhum.
**Não tocar / armadilhas:** antes de prometer, confirme que a v2 não lê tabela/coluna inexistente
(`grep` pelas tabelas que ela consulta e confronte com o banco ao vivo).
**Depende de:** — · **Libera:** 133, 134
**Risco e reversão:** nenhum.
**Aprovação humana antes do merge:** **sim** (decisão de produto).
**Como verificar:** a comparação, com a lista de dependências confirmadas no banco, no progresso.

## Etapa 133 — Montar a aba "Jornada v2" (se o dono aprovar)
**Onda 4 · Baixa · Interface** · Achados: A-082
> **Revalidado em 01/12/2026:** **ETAPA OBSOLETA — marque `[~]` e não execute.** já foi montada. Ver A-082.

**Problema hoje:** a versão melhor está no repositório sem ser usada.
**Causa raiz:** idem.
**Caminho recomendado:** monte com `lazy` + `Suspense`, como as outras vistas pesadas do repositório já são
montadas, e remova a versão antiga na mesma PR — não deixe as duas.
**Arquivos:** o ponto de montagem das abas da conversa; `src/components/inbox/tabs/`.
**Não tocar / armadilhas:** a aba vive dentro do painel da conversa, que é virtualizado; confira o peso do
pacote (`bun run build`) antes e depois.
**Depende de:** 132 · **Libera:** 135
**Risco e reversão:** reverter = reverter a PR.
**Aprovação humana antes do merge:** não
**Como verificar:** a aba aparece e funciona numa conversa real; `npx vitest run` nos testes dos 4
componentes.

## Etapa 134 — Remover a aba "Jornada v2" (se o dono recusar)
**Onda 4 · Baixa · Interface** · Achados: A-082
> **Revalidado em 01/12/2026:** **ETAPA OBSOLETA — marque `[~]` e não execute.** não se aplica — a aba foi
> mantida e ligada. Ver A-082.

**Problema hoje:** 1.758 linhas de manutenção sem uso.
**Caminho recomendado:** remova os 4 componentes e seus testes, numa PR só. Registre a decisão.
**Arquivos:** `src/components/inbox/tabs/JourneyTab.tsx` e os 3 relacionados, com testes.
**Não tocar / armadilhas:** execute **ou** a 133 **ou** a 134, nunca as duas.
**Depende de:** 132 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** typecheck e suíte passam; nenhuma referência órfã.

## Etapa 135 — Teste de montagem da aba de jornada
**Onda 4 · Baixa · Testes** · Achados: A-082
> **Revalidado em 01/12/2026:** **continua valendo e ficou mais urgente:** a aba está em produção sem teste
> de montagem. Ver A-082.

**Problema hoje:** os componentes têm teste de unidade e nada verifica que estão **montados**.
**Causa raiz:** falta teste de integração de montagem — a causa de toda esta onda.
**Caminho recomendado:** teste que renderize o painel da conversa e afirme a presença da aba. Esse formato
serve de modelo para as demais etapas desta onda.
**Arquivos:** teste novo.
**Não tocar / armadilhas:** —
**Depende de:** 133 · **Libera:** —
**Risco e reversão:** nenhum.
**Aprovação humana antes do merge:** não
**Como verificar:** `npx vitest run` no teste novo; ele falha ao desmontar a aba.

## Etapa 136 — Decidir o destino dos códigos de recuperação de MFA
**Onda 4 · Baixa · Segurança/Interface** · Achados: A-083
**Problema hoje:** `src/components/mfa/MFABackupCodes.tsx:41` gera os códigos **no navegador** e **nunca grava
no banco**; o componente também não está montado em tela nenhuma.
**Causa raiz:** metade do recurso (gerar e mostrar) existe; a metade que importa (guardar o hash e validar no
login) não.
**Caminho recomendado:** apresente ao dono: "hoje não existe código de recuperação de MFA; se alguém perder o
celular, só o admin resolve. Construir ou remover a tela?" **Atalho tentador a evitar:** montar o componente
como está — o usuário recebe uma lista de códigos que o servidor não conhece e descobre no pior momento
possível.
**Arquivos:** nenhum.
**Não tocar / armadilhas:** —
**Depende de:** — · **Libera:** 137, 138
**Risco e reversão:** nenhum.
**Aprovação humana antes do merge:** **sim** (decisão de produto e segurança).
**Como verificar:** decisão registrada.

## Etapa 137 — Construir o lado servidor dos códigos de recuperação (se aprovado)
**Onda 4 · Média · Banco + Backend** · Achados: A-083
**Problema hoje:** não há onde guardar nem como validar.
**Caminho recomendado:** tabela com o **hash** de cada código (nunca o código), uso único, associada ao
usuário, com RLS que não permita ao próprio usuário ler os hashes; validação na edge `webauthn` ou
`auth-login`, no mesmo lugar em que o segundo fator é verificado hoje. Siga o padrão de
`password_reset_requests` para o ciclo de vida (criado, usado, expirado).
**Atalho tentador a evitar:** guardar o código em claro para "poder mostrar de novo" — código de recuperação se
mostra uma vez.
**Arquivos:** nova migration; `supabase/functions/webauthn/index.ts` e/ou `auth-login`.
**Não tocar / armadilhas:** nenhum valor de código em log.
**Depende de:** 136 · **Libera:** 139
**Risco e reversão:** médio (mexe em autenticação).
**Aprovação humana antes do merge:** **sim** (DDL em produção, autenticação).
**Como verificar:** em descartável, gerar códigos, usar um para entrar, e confirmar que ele não serve de novo.

## Etapa 138 — Remover a tela de códigos de recuperação (se recusado)
**Onda 4 · Baixa · Interface** · Achados: A-083
**Caminho recomendado:** remova o componente e os testes, e registre em
`docs/contexto/regras/manual/regras.md` que não há código de recuperação — para ninguém reconstruir pela
metade outra vez.
**Arquivos:** `src/components/mfa/MFABackupCodes.tsx`, testes.
**Não tocar / armadilhas:** 137 **ou** 138.
**Depende de:** 136 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** typecheck e suíte passam.

## Etapa 139 — Montar a tela de códigos de recuperação (se construída)
**Onda 4 · Baixa · Interface** · Achados: A-083
**Caminho recomendado:** monte na tela de segurança do próprio usuário, mostrando os códigos **uma vez** e
avisando que não serão mostrados de novo.
**Arquivos:** `src/components/mfa/MFABackupCodes.tsx` + tela de segurança.
**Não tocar / armadilhas:** não permita regerar sem segundo fator.
**Depende de:** 137 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** fluxo completo em descartável: gerar, sair, entrar com um código.

## Etapa 140 — Decidir o destino dos relatórios agendados
**Onda 4 · Baixa · Interface** · Achados: A-084, A-091
**Problema hoje:** `src/components/reports/ScheduledReportsManager.tsx:12` é um gerenciador completo e **morto**
— a tela de Relatórios não tem seção que o use; o cabeçalho do arquivo descreve errado a versão que roda. Do
outro lado, a edge `talkx-report` está publicada e **sem chamador**, e existe o cron
`send-scheduled-report-trigger` entre os 30 ativos.
**Causa raiz:** a trilha de back-end foi concluída e a de tela não.
**Caminho recomendado:** levante o que está ligado de fato: o cron chama `send-scheduled-report`? A tabela
`scheduled_reports` tem linha? (Ela tem policy `ALL` para `is_admin_or_supervisor`.) Com isso, apresente ao
dono: "existe envio de relatório agendado pronto no servidor, sem tela para configurar — ligar ou remover?"
**Arquivos:** nenhum.
**Não tocar / armadilhas:** —
**Depende de:** — · **Libera:** 141, 142
**Risco e reversão:** nenhum.
**Aprovação humana antes do merge:** **sim** (decisão de produto; envio de e-mail tem custo).
**Como verificar:** o levantamento (cron, tabela, edges) no progresso.

## Etapa 141 — Montar o gerenciador de relatórios agendados (se aprovado)
**Onda 4 · Baixa · Interface** · Achados: A-084
**Caminho recomendado:** monte o componente na tela de Relatórios, corrija o cabeçalho do arquivo e confirme
que o cron existente consome o que a tela grava. Teste o ciclo completo com um relatório de teste.
**Arquivos:** tela de Relatórios; `src/components/reports/ScheduledReportsManager.tsx`.
**Não tocar / armadilhas:** relatório agendado manda e-mail; comece com um destinatário interno.
**Depende de:** 140 · **Libera:** 143
**Risco e reversão:** baixo (desligar o agendamento).
**Aprovação humana antes do merge:** não
**Como verificar:** criar agendamento, forçar a execução e receber o e-mail.

## Etapa 142 — Remover o gerenciador e a edge de relatório (se recusado)
**Onda 4 · Baixa · Interface + Backend** · Achados: A-084, A-091
**Caminho recomendado:** remova o componente, e **só então** desative o cron e remova a edge `talkx-report`,
em etapas separadas (a remoção de edge é a 160). Registre a decisão.
**Arquivos:** `src/components/reports/ScheduledReportsManager.tsx`, testes.
**Não tocar / armadilhas:** não remova a edge antes do componente, nem sem desativar o cron.
**Depende de:** 140 · **Libera:** 160
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** typecheck e suíte passam.

## Etapa 143 — Corrigir o cabeçalho do arquivo de relatórios agendados
**Onda 4 · Baixa · Documentação** · Achados: A-084
**Problema hoje:** o comentário no topo descreve uma versão diferente da que roda — é o tipo de texto que
`AGENTS.md` avisa que não prova nada e, pior, desinforma.
**Caminho recomendado:** reescreva o cabeçalho com o que o arquivo faz hoje, citando quem o monta.
**Arquivos:** `src/components/reports/ScheduledReportsManager.tsx`.
**Não tocar / armadilhas:** —
**Depende de:** 141 · **Libera:** —
**Risco e reversão:** nenhum.
**Aprovação humana antes do merge:** não
**Como verificar:** leitura do cabeçalho contra o código.

## Etapa 144 — Ligar a busca de mensagens do chat interno
**Onda 4 · Média · Interface** · Achados: A-089
**Problema hoje:** `src/hooks/team-chat/useTeamMessageSearch.ts:9` existe, está exportado em
`src/hooks/team-chat/index.ts` e **nenhuma tela o usa** — a equipe não consegue buscar mensagem antiga no chat
interno.
**Causa raiz:** hook pronto, entrada na interface ausente.
**Caminho recomendado:** acrescente o campo de busca no cabeçalho da conversa de equipe, usando o hook como
está. Verifique antes se ele pagina (a tabela de mensagens de equipe pode crescer) e, se não, limite o
resultado.
**Arquivos:** `src/components/team-chat/`.
**Não tocar / armadilhas:** não reimplemente a busca; o hook existe.
**Depende de:** — · **Libera:** 145
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** buscar um termo conhecido numa conversa de equipe devolve a mensagem.

## Etapa 145 — Ligar o painel de arquivos do chat interno
**Onda 4 · Média · Interface** · Achados: A-089
**Problema hoje:** `src/hooks/team-chat/useTeamFiles.ts:9` pronto e sem tela — a equipe não vê a lista de
arquivos trocados.
**Caminho recomendado:** painel lateral ou aba na conversa de equipe, com o hook existente. A mídia vive em
`team-chat-files` (bucket privado, confirmado); use URL assinada pelo utilitário da etapa 018.
**Arquivos:** `src/components/team-chat/`.
**Não tocar / armadilhas:** o bucket é privado por desenho; não o torne público.
**Depende de:** 018, 144 · **Libera:** 146
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** enviar um arquivo e vê-lo no painel; o link assinado abre.

## Etapa 146 — Ligar "está digitando" no chat interno
**Onda 4 · Baixa · Interface** · Achados: A-089, A-064
> **Revalidado em 01/12/2026:** inalterada. Ver A-064.

**Problema hoje:** `src/hooks/team-chat/useTeamTyping.ts:9` pronto e sem tela.
**Caminho recomendado:** monte o indicador na conversa de equipe. **Atenção:** `useTeamTyping.ts:28` usa nome
de canal fixo compartilhado — a etapa 190 corrige isso; faça a 190 **antes** ou junto, senão montar aqui
agrava A-064.
**Arquivos:** `src/components/team-chat/`.
**Não tocar / armadilhas:** idem acima.
**Depende de:** 190 · **Libera:** 147
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** dois usuários na mesma conversa veem o indicador.

## Etapa 147 — Ligar a presença (quem está online) no chat interno
**Onda 4 · Baixa · Interface** · Achados: A-089, A-064
> **Revalidado em 01/12/2026:** inalterada. Ver A-064.

**Problema hoje:** `src/hooks/team-chat/useTeamPresence.ts:6` pronto e sem tela.
**Caminho recomendado:** igual à 146, com a mesma dependência da etapa 190. Há cron
`expire-stale-agent-presence` ativo, então a expiração do lado do banco já existe.
**Arquivos:** `src/components/team-chat/`.
**Não tocar / armadilhas:** idem.
**Depende de:** 190 · **Libera:** 148
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** entrar com dois usuários e ver o estado mudar.

## Etapa 148 — Teste de montagem dos quatro recursos do chat interno
**Onda 4 · Baixa · Testes** · Achados: A-089
**Caminho recomendado:** um teste por recurso, afirmando presença na tela — o modelo é o da etapa 135.
**Arquivos:** testes novos.
**Depende de:** 144, 145, 146, 147 · **Libera:** —
**Não tocar / armadilhas:** —
**Risco e reversão:** nenhum.
**Aprovação humana antes do merge:** não
**Como verificar:** `npx vitest run` nos quatro testes.

## Etapa 149 — Mapear os dez comandos de voz da edge contra o que o front entende
**Onda 4 · Baixa · Investigação** · Achados: A-087
**Problema hoje:** `supabase/functions/voice-copilot-action/index.ts:271` implementa dez ações;
`src/hooks/communication/useVoiceAgent.ts:215` só sabe navegar e buscar. O atendente fala "atribui essa
conversa para o João" e o sistema responde "não entendi".
**Causa raiz:** a edge foi além do front e ninguém fechou a diferença.
**Caminho recomendado:** liste as dez ações e, para cada uma, diga o que ela faz e se é segura (há ações que
mudam dado). Entregue a lista; a ligação é a 150. Note que a edge **não tem chamador hoje** (A-091) — ou seja,
nem as duas que o front conhece passam por ela; confirme por onde o front faz navegação e busca.
**Arquivos:** nenhum.
**Não tocar / armadilhas:** —
**Depende de:** — · **Libera:** 150
**Risco e reversão:** nenhum.
**Aprovação humana antes do merge:** não
**Como verificar:** a lista, com o veredito de segurança por ação, no progresso.

## Etapa 150 — Ligar os comandos de voz seguros
**Onda 4 · Média · Interface + Backend** · Achados: A-087
**Problema hoje:** metade do copiloto de voz está desligada.
**Caminho recomendado:** ligue primeiro as ações de **leitura** (resumir, localizar, abrir) e só depois as que
escrevem (atribuir, criar nota), cada uma com confirmação falada antes de executar. A edge precisa da checagem
de propriedade do contato (mesmo princípio da etapa 024) antes de qualquer ação sobre conversa.
**Atalho tentador a evitar:** ligar as dez de uma vez, incluindo as que mudam dado, sem confirmação — comando
de voz entendido errado vira ação errada em conversa de cliente.
**Arquivos:** `src/hooks/communication/useVoiceAgent.ts`;
`supabase/functions/voice-copilot-action/index.ts`.
**Não tocar / armadilhas:** a edge usa o ElevenLabs; verifique custo por chamada com o dono antes de liberar
para todos.
**Depende de:** 149 · **Libera:** —
**Risco e reversão:** médio (ações que escrevem).
**Aprovação humana antes do merge:** **sim** (custo de IA e ações que mudam dado).
**Como verificar:** cada comando ligado executa a ação certa em descartável, e nenhum comando de escrita
executa sem confirmação.

## Etapa 151 — Inventariar os 37 hooks do copiloto de vendas e o que cada um faria
**Onda 4 · Média · Investigação** · Achados: A-088
**Problema hoje:** `src/hooks/copilot/` tem **37 hooks**, **36 sem tocar banco ou edge**, e nenhum componente
os usa (`usePdfExtraction.ts:28`, `useAudioTranscription.ts:23`, `useSupervisorDashboard.ts:8`,
`useCostDashboard.ts:2` entre eles). Há **7 tabelas `copilot_*` sem tela**. Na prática o atendente só tem o
que o RADAR mostra.
**Causa raiz:** fases 11–15 do copiloto entregues como código e nunca integradas; ninguém sabe o que falta
ligar.
**Caminho recomendado:** produza uma tabela: hook → o que entregaria para o usuário → o que falta (tela, edge,
coluna) → custo de IA envolvido. Cruze com as 7 tabelas `copilot_*`. Entregue só isso. Esta é a etapa que
destrava a decisão — sem ela o dono não consegue escolher.
**Atalho tentador a evitar:** ligar o que parece pronto; o RADAR já falha em 68% dos ticks (A-036) e ligar
mais consumo de IA agrava.
**Arquivos:** nenhum.
**Não tocar / armadilhas:** —
**Depende de:** — · **Libera:** 152, 153, 154
**Risco e reversão:** nenhum.
**Aprovação humana antes do merge:** não
**Como verificar:** a tabela, com as 7 tabelas de banco mapeadas, no progresso.

## Etapa 152 — Levar ao dono a decisão sobre o copiloto de vendas
**Onda 4 · Média · Operação** · Achados: A-088, A-036
**Problema hoje:** o copiloto consome IA, falha em 68% dos ticks por orçamento e disjuntor, e a maior parte do
que foi construído não está ligada.
**Causa raiz:** escopo maior que o orçamento.
**Caminho recomendado:** apresente três opções com custo: (a) manter só o RADAR e remover o resto; (b) ligar
um recurso por vez, com teto de gasto; (c) desligar o copiloto até decidir. Use os números medidos: 5.110
falhas contra 2.372 sucessos.
**Arquivos:** nenhum.
**Não tocar / armadilhas:** —
**Depende de:** 151 · **Libera:** 153, 154, 155
**Risco e reversão:** —
**Aprovação humana antes do merge:** **sim** (custo e produto).
**Como verificar:** decisão registrada em `docs/contexto/regras/manual/regras.md`.

## Etapa 153 — Remover os hooks do copiloto que a decisão descartou
**Onda 4 · Baixa · Hooks** · Achados: A-088
**Caminho recomendado:** remova em lotes de no máximo 10 arquivos por PR, com os testes, rodando typecheck
entre lotes. Mantenha o que a decisão aprovou.
**Arquivos:** `src/hooks/copilot/`.
**Não tocar / armadilhas:** vários hooks são exportados em barril; remova do índice também.
**Depende de:** 152 · **Libera:** 154
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** typecheck e suíte passam; `grep` pelos nomes removidos devolve vazio.

## Etapa 154 — Decidir o destino das 7 tabelas `copilot_*` sem tela
**Onda 4 · Baixa · Banco** · Achados: A-088
**Problema hoje:** sete tabelas mantidas no schema, nos lints e no inventário, sem leitor.
**Caminho recomendado:** para cada uma: se a decisão da 152 a descartou e ela está vazia, remova em migration
própria; se tem dado, pergunte ao dono antes. Verifique policies e funções dependentes antes do `DROP`.
**Arquivos:** nova migration.
**Não tocar / armadilhas:** `copilot_sessions`, `copilot_insights` e `copilot_presence` são usadas pelo RADAR
que **roda**; não as remova.
**Depende de:** 153 · **Libera:** —
**Risco e reversão:** médio se houver dado.
**Aprovação humana antes do merge:** **sim** (DDL em produção).
**Como verificar:** as tabelas removidas não aparecem mais em `information_schema.tables`.

## Etapa 155 — Dar teto e aviso ao consumo de IA do copiloto
**Onda 4 · Média · Backend** · Achados: A-036
**Problema hoje:** `copilot.tick` tem **5.110 jobs `failed`** contra 2.372 `succeeded` — 68% de falha por
orçamento e disjuntor (`supabase/functions/ai-jobs-worker/index.ts:287`,
`supabase/migrations/20261115010000_copilot_live_motor.sql:94`) — e **o gatilho continua enfileirando a cada
mensagem**. Ninguém é avisado: a tela simplesmente não mostra sugestão.
**Causa raiz:** o produtor não observa o consumidor.
**Caminho recomendado:** duas mudanças: (a) o gatilho para de enfileirar quando o disjuntor está aberto ou o
orçamento estourou — consultar o estado antes de enfileirar é barato e evita 5 mil jobs mortos; (b) quando o
copiloto for desligado por orçamento, a tela diz isso ("sugestões pausadas: limite de IA atingido"), em vez de
ficar vazia. As tabelas `ai_budget_reservations` e `ai_usage_logs` já existem para a consulta.
**Atalho tentador a evitar:** aumentar o orçamento sem o aviso — o problema volta no mês seguinte, calado.
**Arquivos:** migration do gatilho; `supabase/functions/ai-jobs-worker/index.ts`; componente do RADAR.
**Não tocar / armadilhas:** não remova o disjuntor; ele é a proteção de custo.
**Depende de:** 152 · **Libera:** 156
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** **sim** (DDL em produção e custo).
**Como verificar:** com orçamento esgotado em descartável, nenhum job novo é enfileirado e a tela mostra o
aviso; `select status, count(*) from ai_jobs where kind='copilot.tick'` para de crescer em `failed`.

## Etapa 156 — Limpar os 5.110 jobs falhos acumulados do copiloto
**Onda 4 · Baixa · Dados** · Achados: A-036, A-080
**Problema hoje:** `ai_jobs` tem 7.658 linhas, **5.283 `failed`**, e o recuperador relê a fila inteira a cada
tick (A-080).
**Caminho recomendado:** com o dono, defina retenção para `ai_jobs` (ex.: 30 dias para `failed`/`succeeded`) e
crie o expurgo como os outros de retenção que já existem (`reconnection-logs-retention-30d`,
`login-attempts-retention-90d`, `search-events-retention`). Faça o primeiro expurgo em lotes.
**Atalho tentador a evitar:** `delete from ai_jobs where status='failed'` de uma vez — 5 mil linhas com
gatilhos e índices.
**Arquivos:** nova migration (função + cron).
**Não tocar / armadilhas:** não expurgue job em andamento nem `outcome_unknown` (há 3) sem investigar.
**Depende de:** 155 · **Libera:** —
**Risco e reversão:** o dado apagado não volta; guarde a contagem por status antes.
**Aprovação humana antes do merge:** **sim** (deleção de dado e cron em produção).
**Como verificar:** `select status, count(*) from ai_jobs group by 1` depois do primeiro ciclo.

## Etapa 157 — Ligar a edge de recuperação de mídia ao botão da tela
**Onda 4 · Alta · Interface** · Achados: A-091, A-086
**Problema hoje:** `recover-message-media` está publicada e sem chamador; o botão foi criado na etapa 076.
**Caminho recomendado:** esta etapa é a conferência de ponta a ponta do que as etapas 020 e 076 fizeram:
autorização por `can_download`, botão, recuperação e atualização da mensagem. Atualize `ESTADO.md` tirando a
edge da lista de órfãs — a guarda `scripts/ci/docs-estado-registry-convention.unit.mjs` exige isso.
**Arquivos:** `ESTADO.md`.
**Não tocar / armadilhas:** a guarda falha se a âncora citada não contiver o nome da edge; use o arquivo e a
linha reais do chamador novo.
**Depende de:** 020, 076 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** `node --test scripts/ci/docs-estado-registry-convention.unit.mjs` passa com a edge no
grupo A.

## Etapa 158 — Decidir o destino da edge `multiplix-voices`
**Onda 4 · Baixa · Backend** · Achados: A-091, A-106
**Problema hoje:** a edge está publicada e sem chamador; a tela mostra "Caracteres de voz" na estimativa do
disparo (`src/components/multiplix/MultiplixMonitor.tsx:516`,
`src/hooks/integrations/useMultiplixDispatches.ts:363`) e **não existe tela para escolher voz**. Em produção há
0 blocos e 0 disparos de voz.
**Caminho recomendado:** pergunte ao dono se disparo com voz é recurso desejado. Se sim, é projeto (fora deste
plano) e a métrica fica. Se não, remova a métrica da tela (etapa 159) e a edge (etapa 160).
**Arquivos:** nenhum.
**Não tocar / armadilhas:** —
**Depende de:** — · **Libera:** 159, 160
**Risco e reversão:** nenhum.
**Aprovação humana antes do merge:** **sim** (produto e custo de IA de voz).
**Como verificar:** decisão registrada.

## Etapa 159 — Tirar a métrica de voz do Multiplix (se recusado)
**Onda 4 · Baixa · Interface** · Achados: A-106
**Problema hoje:** a tela exibe uma métrica que será sempre zero e sugere um recurso que o usuário não tem como
usar.
**Caminho recomendado:** remova o item da estimativa e o cálculo correspondente no hook.
**Arquivos:** `src/components/multiplix/MultiplixMonitor.tsx`,
`src/hooks/integrations/useMultiplixDispatches.ts`.
**Não tocar / armadilhas:** não remova as outras métricas da estimativa.
**Depende de:** 158 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** a estimativa não mostra mais o item; teste de componente afirma a ausência.

## Etapa 160 — Remover as edge functions mortas que a decisão descartou
**Onda 4 · Média · Backend** · Achados: A-091
**Problema hoje:** **onze** edges publicadas sem nenhum chamador: `recover-message-media` (ligada na 157),
`talkx-report`, `multiplix-voices`, `external-db-bridge`, `elevenlabs-agent-token`, `voice-copilot-action`,
`send-rate-limit-alert`, `cleanup-rate-limit-logs`, `recover-corrupted-audios`, `copilot-live` e mais uma. Cada
uma é superfície de autorização exposta na internet para manter.
**Causa raiz:** publicadas por `deploy-functions.yml` (que publica todas) e nunca ligadas.
**Caminho recomendado:** remova **somente** as que as decisões anteriores descartaram, uma PR por lote de no
máximo 3, atualizando `ESTADO.md` e `supabase/config.toml` na mesma PR. `copilot-live` só sai depois da 196
(unificação com o worker). **Atalho tentador a evitar:** remover tudo que `ESTADO.md` chama de órfã — a lista
tem **5 falsos positivos**, incluindo `gmail-send` e `gmail-sync`, que sustentam a caixa de e-mail inteira
(A-108). Corrija a guarda (etapa 264) **antes** de usar a lista como critério.
**Arquivos:** diretórios em `supabase/functions/`; `ESTADO.md`; `supabase/config.toml`.
**Não tocar / armadilhas:** veja a etapa 264. Nunca remova `gmail-send`, `gmail-sync` nem as outras 3 que a
guarda classifica errado.
**Depende de:** 264 · **Libera:** —
**Risco e reversão:** **alto se remover a errada** — a edge sai do ar no próximo deploy. Confirme chamador por
`grep` em `src/`, nas migrations (cron) e em `config.toml` antes de cada remoção.
**Aprovação humana antes do merge:** **sim** (remove função de produção).
**Como verificar:** para cada removida, `grep -rn "<nome>" src/ supabase/ scripts/` devolve vazio; e o deploy
seguinte passa.

## Etapa 161 — Remover o módulo de pagamentos
**Onda 4 · Baixa · Interface** · Achados: A-095
> **Revalidado em 01/12/2026:** o escopo caiu de 4 arquivos para **2**: `ContactPurchasesPanel.tsx`,
> `ContactPurchaseHistory.tsx` e `useContactPurchases.ts` já não existem, e as tabelas
> `payment_links`/`contact_purchases` já saíram de produção. Sobram `PaymentLinksView.tsx` e o stub
> `usePaymentLinks.ts:48-52`, hoje sem rota nem view que os monte. Ver A-095.

**Problema hoje:** `src/hooks/payments/usePaymentLinks.ts:48` é um stub que lança erro;
`src/components/inbox/ContactPurchasesPanel.tsx`, `src/components/contacts/ContactPurchaseHistory.tsx` e
`src/hooks/crm/useContactPurchases.ts` seguem no repositório. As tabelas `payment_links` e `contact_purchases`
**não existem** em produção. O dono decidiu em 2026-11-03 **remover o módulo**.
**Causa raiz:** decisão tomada e execução pendente.
**Caminho recomendado:** remova os quatro arquivos, a leitura em `src/hooks/crm/useContactCrm360.ts:181`, a
aba de vendas do inbox e os testes. Uma PR só, com typecheck entre as remoções.
**Atalho tentador a evitar:** deixar o painel "só escondido" — é o que mantém o módulo vivo no inventário.
**Arquivos:** os quatro acima + `useContactCrm360.ts` + testes.
**Não tocar / armadilhas:** `useContactCrm360` tem outras leituras; remova só a de compras.
**Depende de:** — · **Libera:** —
**Risco e reversão:** baixo (as tabelas não existem; nada funciona hoje).
**Aprovação humana antes do merge:** não (a decisão do dono já está registrada)
**Como verificar:** typecheck e suíte passam; `grep -rn "payment_links\|contact_purchases" src/` devolve vazio.

## Etapa 162 — Remover as células de tarefa não usadas
**Onda 4 · Baixa · Interface** · Achados: A-096
> **Revalidado em 01/12/2026:** continua valendo; o arquivo tem **248** linhas, não 264. Contexto novo: o
> `TasksListMode` já existe e está em produção, mas renderiza `WorkItemCard` — não usa nenhuma das 4
> células. Ver A-096.

**Problema hoje:** `src/components/tasks/list/taskRowCells.tsx:17` — 264 linhas que nenhuma tela usa, com TODO
apontando para um arquivo que nunca foi criado.
**Caminho recomendado:** confirme por `grep` que nada importa o arquivo (fora de testes) e remova-o com o
teste. Se alguma célula for melhor que a que roda, isso é uma anotação no progresso, não uma etapa aqui.
**Arquivos:** `src/components/tasks/list/taskRowCells.tsx` + teste.
**Não tocar / armadilhas:** a lista de tarefas que roda fica em outro arquivo; não a altere.
**Depende de:** — · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** typecheck e suíte passam.

## Etapa 163 — Resolver a duplicação do medidor BRINDE do copiloto
**Onda 4 · Baixa · Interface** · Achados: A-094
**Problema hoje:** três componentes testados e nunca montados, com a **mesma lógica reescrita à mão** em
`src/components/inbox/copilot/RadarPanel.tsx:391`.
**Causa raiz:** o componente foi extraído e o chamador manteve a cópia.
**Caminho recomendado:** se a decisão da 152 mantém o RADAR, monte os componentes no `RadarPanel` e **remova a
lógica duplicada** — uma implementação só. Se a decisão descartou, remova os três.
**Arquivos:** `src/components/inbox/copilot/`.
**Não tocar / armadilhas:** o `RadarPanel` roda em produção; qualquer troca precisa de teste antes.
**Depende de:** 152 · **Libera:** —
**Risco e reversão:** médio (o painel roda).
**Aprovação humana antes do merge:** não
**Como verificar:** `npx vitest run src/components/inbox/copilot/__tests__/`; o painel mostra o mesmo
resultado antes e depois.

## Etapa 164 — Triar os dez componentes da caixa de entrada nunca montados
**Onda 4 · Baixa · Interface** · Achados: A-093
**Problema hoje:** ~1.100 linhas nunca montadas, começando por
`src/components/inbox/SentimentIndicator.tsx:1`, incluindo prévia de link, selo de horário comercial e ajuda
de atalhos.
**Caminho recomendado:** para cada um, decida em uma linha: **monta** (se entrega algo claro ao atendente e não
depende de dado inexistente) ou **remove**. Prévia de link tem apoio no banco (`link_preview_cache` existe,
com cron de limpeza) — esse provavelmente monta. Faça em duas PRs: uma de montagens, uma de remoções.
**Atalho tentador a evitar:** montar os dez para "aproveitar" — cada montagem é uma superfície nova na tela
mais usada do sistema.
**Arquivos:** `src/components/inbox/`.
**Não tocar / armadilhas:** a caixa de entrada é o fluxo principal; não monte nada sem teste.
**Depende de:** — · **Libera:** 165
**Risco e reversão:** baixo por item.
**Aprovação humana antes do merge:** não
**Como verificar:** a decisão por componente no progresso; typecheck e suíte passam.

## Etapa 165 — Remover `src/components/effects/`
**Onda 4 · Baixa · Interface** · Achados: A-098
**Problema hoje:** 577 linhas de efeitos visuais com **zero referências** no repositório, duplicando botões que
já existem em `ui/`.
**Caminho recomendado:** `grep` para confirmar zero importações e remover a pasta com os testes.
**Arquivos:** `src/components/effects/`.
**Não tocar / armadilhas:** confirme que nenhum `index` de barril os reexporta.
**Depende de:** — · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** typecheck, suíte e `bun run build` passam.

## Etapa 166 — Resolver a colisão de nomes de `EmptyState`
**Onda 4 · Média · Interface** · Achados: A-097
**Problema hoje:** `src/components/ui/EmptyState.tsx` e `src/components/ui/empty-state.tsx` convivem (mais um
terceiro órfão e uma pasta homônima). Em sistema de arquivos que ignora maiúsculas, isso é colisão de build.
**Causa raiz:** duas convenções de nome na mesma pasta.
**Caminho recomendado:** descubra qual arquivo é importado de verdade (`grep` pelos dois caminhos), mantenha-o
no nome que a convenção do repositório manda (`convencoes.json` do contexto gerado diz PascalCase para
componente) e remova os outros, atualizando as importações.
**Atalho tentador a evitar:** renomear com um `git mv` que só muda maiúscula — em alguns sistemas o Git não
registra a mudança; faça por nome intermediário se necessário.
**Arquivos:** `src/components/ui/`.
**Não tocar / armadilhas:** rode `bun run build` no fim — colisão de nome quebra o empacotamento, não só o
typecheck.
**Depende de:** — · **Libera:** 167
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** typecheck, suíte e `bun run build` passam; só um arquivo com esse nome.

## Etapa 167 — Remover as cinco duplicatas mortas de UI
**Onda 4 · Baixa · Interface** · Achados: A-097
**Problema hoje:** `src/components/CommandPalette.tsx:36` está morta (a que roda é a de `ui/`), e há mais
quatro: preferências de alerta (`src/components/settings/ConnectionAlertPreferences.tsx:67`), o discador, o
`Form` do shadcn e `SkeletonList`.
**Caminho recomendado:** confirme por `grep` qual versão é importada, remova a morta e seus testes, uma PR por
par. **Atalho tentador a evitar:** unificar as duas versões "aproveitando o melhor de cada" — isso é
refatoração e não foi pedido.
**Arquivos:** os cinco pares.
**Não tocar / armadilhas:** a versão viva pode ter divergido; não a altere.
**Depende de:** 166 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** typecheck e suíte passam; `grep` pelo caminho removido devolve vazio.

## Etapa 168 — Resolver a tela de Calendário que não salva nada
**Onda 4 · Média · Interface** · Achados: A-090
**Problema hoje:** `src/components/integrations/GoogleCalendarIntegration.tsx:22` é uma tela de demonstração,
registrada no menu (`src/services/navigation.service.ts:147`, `src/pages/ViewRouter.tsx:74`) e **visível para
todo o staff**. O usuário configura sincronização e lembrete, sai da tela e perde tudo.
**Causa raiz:** protótipo publicado no menu.
**Caminho recomendado:** retire a entrada do menu e marque a tela como indisponível (ou remova-a), até existir
integração real. Registre a decisão. **Atalho tentador a evitar:** implementar a integração com o Google
Calendar aqui — é projeto, não etapa de correção.
**Arquivos:** `src/services/navigation.service.ts`, `src/pages/ViewRouter.tsx`,
`src/components/integrations/GoogleCalendarIntegration.tsx`.
**Não tocar / armadilhas:** há outro "Calendário" legítimo no menu (agendamentos); não remova o certo.
**Depende de:** — · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** **sim** (remove item de menu visível ao usuário).
**Como verificar:** o item some do menu; `FEATURE_REGISTRY.md` atualizado.

## Etapa 169 — Corrigir a vitrine de funcionalidades
**Onda 4 · Média · Documentação/Interface** · Achados: A-105
**Problema hoje:** `src/components/docs/featuresSectionsData.ts:371-372` lista como **ativos** dois recursos de
limite de requisição que nunca rodam. O dono lê essa tela e decide capacidade e segurança com base nela.
**Causa raiz:** a lista é escrita à mão e não é verificada contra o código.
**Caminho recomendado:** corrija as duas entradas e **varra a lista inteira** por amostragem: para cada item
marcado como ativo, confirme que existe caminho de código ou job que o sustente. Onde não houver, marque como
planejado. Esta é uma varredura de verdade, não só duas linhas.
**Atalho tentador a evitar:** remover a tela; ela é útil — o problema é o conteúdo.
**Arquivos:** `src/components/docs/featuresSectionsData.ts`.
**Não tocar / armadilhas:** cite a evidência de cada item que você mantiver como ativo, no corpo da PR.
**Depende de:** — · **Libera:** 170
**Risco e reversão:** nenhum.
**Aprovação humana antes do merge:** não
**Como verificar:** a lista de itens revisados, com evidência, no progresso.

## Etapa 170 — Guarda que compara a vitrine de funcionalidades com o código
**Onda 4 · Baixa · CI** · Achados: A-105
**Problema hoje:** nada impede a vitrine voltar a mentir.
**Caminho recomendado:** cada item marcado como ativo passa a declarar uma âncora (`arquivo:linha` ou nome de
job), e a guarda confirma que a âncora existe — é exatamente o modelo que
`scripts/ci/docs-estado-registry-convention.unit.mjs` já usa para `ESTADO.md`.
**Arquivos:** `src/components/docs/featuresSectionsData.ts`; nova guarda em `scripts/ci/`.
**Não tocar / armadilhas:** não exija âncora para item marcado como planejado.
**Depende de:** 169 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** **sim** (mexe em CI).
**Como verificar:** `node --test` na guarda nova; ela reprova quando uma âncora deixa de existir.

## Etapa 171 — Dar porta ou remover a rota `/install`
**Onda 4 · Baixa · Interface** · Achados: A-099
**Problema hoje:** `src/routes/AppRoutes.tsx:101` registra `/install` e **nada na interface leva até lá**.
**Caminho recomendado:** descubra para que ela serve (provavelmente instalação do aplicativo no celular). Se
for útil, acrescente a entrada onde faz sentido (menu do usuário, aviso no celular); se não, remova a rota e a
página.
**Arquivos:** `src/routes/AppRoutes.tsx`, `src/pages/Install.tsx`.
**Não tocar / armadilhas:** a rota pode ser aberta por link externo compartilhado; procure por ela em
documentação antes de remover.
**Depende de:** — · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** ou a entrada existe e leva à página, ou a rota não existe mais.

---

# Onda 5 — Robustez: erros, estados, concorrência (172–211)

## Etapa 172 — Criar o utilitário de `fetch` com prazo para as edge functions
**Onda 5 · Média · Backend** · Achados: A-032, A-033
**Problema hoje:** pelo menos dez chamadas a terceiros não têm `AbortController`:
`_shared/gmail-helpers.ts:145`, `gmail-send/index.ts:93`, `bitrix-api/index.ts:224`,
`connection-health-check/index.ts:374`, `send-email/index.ts:108`, `sentiment-alert/index.ts:173`,
`send-scheduled-report/index.ts:371`, `talkx-ai/index.ts:589`, `ai-proxy/index.ts:777`,
`_shared/effect-reconcile.ts:412`. Quando o terceiro fica lento, a ação do usuário fica pendurada sem erro.
**Causa raiz:** cada chamada decide por si, e a maioria não decidiu.
**Caminho recomendado:** um helper em `supabase/functions/_shared/` — `fetchComPrazo(url, init, ms)` — que
cria o `AbortController`, aplica o prazo e devolve erro tipado no aborto. Esta etapa entrega **só o helper e o
teste**; os consumidores vêm nas etapas 173–178, em lotes, para que uma falha não derrube dez funções.
**Atalho tentador a evitar:** editar as dez chamadas nesta PR.
**Arquivos:** novo arquivo em `supabase/functions/_shared/` + teste.
**Não tocar / armadilhas:** `message-delivery` e `evolution-api` já foram tratados nas etapas 056 e 057; use o
mesmo prazo para não ter dois padrões.
**Depende de:** 056 · **Libera:** 173, 174, 175, 176, 177, 178
**Risco e reversão:** nenhum (código novo sem consumidor).
**Aprovação humana antes do merge:** não
**Como verificar:** `npx vitest run` no teste do helper, com servidor que nunca responde → aborta no prazo.

## Etapa 173 — Dar prazo ao `ai-proxy`
**Onda 5 · Alta · Backend** · Achados: A-033
**Problema hoje:** `supabase/functions/ai-proxy/index.ts:777` chama o provedor de IA sem prazo no caminho de
produção — só o modo diagnóstico tem. Se o fornecedor travar, sugestão de resposta, resumo e transcrição ficam
pendurados em vez de falhar e cair no provedor de reserva; o botão gira sem fim e o custo de execução continua.
**Causa raiz:** o prazo foi implementado só no caminho de teste.
**Caminho recomendado:** use o helper da 172 e trate o aborto como falha **do provedor**, para que a cadeia de
reserva (`ai_providers`) seja acionada — é o comportamento que a função já tem para erro de provedor.
**Arquivos:** `supabase/functions/ai-proxy/index.ts`.
**Não tocar / armadilhas:** o prazo precisa caber dentro do limite da função; transcrição de áudio longo é
legitimamente demorada — use prazo por tipo de operação, não um só.
**Depende de:** 172 · **Libera:** 179
**Risco e reversão:** médio: prazo curto transforma operação boa em falha.
**Aprovação humana antes do merge:** não
**Como verificar:** teste com provedor que não responde → cai no reserva em vez de pendurar.

## Etapa 174 — Dar prazo às chamadas do Gmail
**Onda 5 · Média · Backend** · Achados: A-032
**Problema hoje:** `_shared/gmail-helpers.ts:145` (renovação do token no `oauth2.googleapis.com`) e
`gmail-send/index.ts:93` sem prazo — contrariando a regra escrita na própria função. Se o login do Google
demorar, a notificação de e-mail novo fica pendurada e o Google reentrega a mesma notificação.
**Caminho recomendado:** helper da 172 nas duas chamadas; no aborto, devolva erro que faça o webhook responder
rápido, para o Google reentregar depois em vez de esperar.
**Arquivos:** `supabase/functions/_shared/gmail-helpers.ts`, `supabase/functions/gmail-send/index.ts`.
**Não tocar / armadilhas:** `gmail-send` e `gmail-sync` **não são órfãs**, apesar do que `ESTADO.md` diz
(A-108) — elas sustentam 3.427 e-mails e 2.460 conversas. Não as remova.
**Depende de:** 172 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** teste com servidor de token que não responde → erro em segundos.

## Etapa 175 — Dar prazo às chamadas do Bitrix
**Onda 5 · Média · Backend** · Achados: A-032
**Problema hoje:** `supabase/functions/bitrix-api/index.ts:224` sem prazo.
**Caminho recomendado:** helper da 172. Como a fila do CRM já sofreu (A-035), registre o aborto em
`crm_sync_outbox` como falha com motivo, para não ficar `pending` eterno.
**Arquivos:** `supabase/functions/bitrix-api/index.ts`.
**Não tocar / armadilhas:** coordene com as etapas 058–061, que mexem no mesmo fluxo.
**Depende de:** 172, 059 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** teste com Bitrix simulado pendurado → falha com motivo registrado.

## Etapa 176 — Dar prazo ao envio de e-mail e ao alerta de sentimento
**Onda 5 · Média · Backend** · Achados: A-032
**Problema hoje:** `send-email/index.ts:108` e `sentiment-alert/index.ts:173` sem prazo.
**Caminho recomendado:** helper da 172.
**Arquivos:** as duas edges.
**Não tocar / armadilhas:** `send-email` passa a ser usada pelo alerta de SLA (etapa 092); não altere a
assinatura.
**Depende de:** 172 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** teste por edge com serviço pendurado → erro em segundos.

## Etapa 177 — Dar prazo ao relatório agendado e ao `talkx-ai`
**Onda 5 · Média · Backend** · Achados: A-032
**Problema hoje:** `send-scheduled-report/index.ts:371` e `talkx-ai/index.ts:589` sem prazo.
**Caminho recomendado:** helper da 172. `talkx-ai` chama `ai-proxy`, que ganhou prazo na 173 — o prazo daqui
deve ser **maior** que o de lá, senão você aborta antes de a reserva ser tentada.
**Arquivos:** as duas edges.
**Não tocar / armadilhas:** a hierarquia de prazos importa; documente os valores escolhidos no corpo da PR.
**Depende de:** 173 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** teste de cadeia: `talkx-ai` → `ai-proxy` com provedor pendurado → a reserva é tentada.

## Etapa 178 — Dar prazo à sonda de saúde da conexão
**Onda 5 · Média · Backend** · Achados: A-032
**Problema hoje:** `connection-health-check/index.ts:374` sem prazo — a sonda que roda a cada 5 minutos pode
ficar pendurada exatamente quando a Evolution está ruim, que é quando ela mais importa.
**Caminho recomendado:** helper da 172, com prazo bem curto (a sonda só precisa saber se responde). No aborto,
classifique como `degraded` com motivo explícito — isso alimenta a etapa 066.
**Arquivos:** `supabase/functions/connection-health-check/index.ts`.
**Não tocar / armadilhas:** o cron chama a cada 5 min; prazo maior que o intervalo empilha execuções.
**Depende de:** 172, 066 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** com a Evolution simulada pendurada, a sonda termina rápido e grava `degraded` com motivo.

## Etapa 179 — Respeitar o `Retry-After` do provedor de IA
**Onda 5 · Média · Backend** · Achados: A-034
**Problema hoje:** `supabase/functions/_shared/ai-providers.ts:235` repete um 429 em ~1,5 s, três vezes,
**ignorando** o `Retry-After` que o provedor manda. Isso costuma estender a punição e transformar lentidão
momentânea em IA indisponível para todos.
**Causa raiz:** espera fixa em vez da indicada pelo servidor.
**Caminho recomendado:** leia o cabeçalho `Retry-After` (segundos ou data) e espere o que ele pedir, com teto;
se ele não vier, use recuo exponencial com jitter, não 1,5 s fixo. Se a espera passar do limite da função,
**não tente de novo** — registre e falhe, deixando o trabalho para o job.
**Atalho tentador a evitar:** aumentar o número de tentativas.
**Arquivos:** `supabase/functions/_shared/ai-providers.ts`.
**Não tocar / armadilhas:** o disjuntor de IA existe e é proteção de custo; não o contorne.
**Depende de:** 173 · **Libera:** 180
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** teste com 429 + `Retry-After: 30` → espera 30 s ou falha, nunca 1,5 s × 3.

## Etapa 180 — Revisar o recuo das outras repetições de chamada externa
**Onda 5 · Baixa · Backend** · Achados: A-034
**Problema hoje:** o padrão de 1,5 s fixo pode estar replicado em outros caminhos.
**Caminho recomendado:** `grep` por espera fixa antes de nova tentativa em `supabase/functions/` e aplique o
mesmo padrão da 179 onde houver. Liste no progresso o que encontrou e o que mudou.
**Arquivos:** os que o `grep` apontar.
**Não tocar / armadilhas:** não transforme repetição com limite em repetição infinita.
**Depende de:** 179 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** teste por caminho alterado.

## Etapa 181 — Distinguir credencial errada de conexão caída
**Onda 5 · Baixa · Backend** · Achados: A-057
**Problema hoje:** erro de autenticação na Evolution é mostrado ao operador como "Desconectado". O admin tenta
religar com QR quando o problema é a chave da API — conserto errado e tentativas repetidas contra o provedor.
**Causa raiz:** todos os erros do provedor caem no mesmo estado.
**Caminho recomendado:** no mapeamento de erro da Evolution, trate 401/403 como motivo próprio
(`credencial_invalida`) e mostre na tela "a chave de acesso da Evolution está inválida — avise quem administra
a VPS", em vez de oferecer QR. O campo `health_reason` da etapa 066 é onde isso vive.
**Arquivos:** `supabase/functions/evolution-api/index.ts` e/ou `_shared/evolution-helpers.ts`; componente do
banner.
**Não tocar / armadilhas:** não registre a chave em log ao tratar o erro.
**Depende de:** 066 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** teste com 401 simulado → motivo `credencial_invalida` e texto específico na tela.

## Etapa 182 — Investigar se o lote da Meta grava parte dos eventos antes do 400
**Onda 5 · Média · Investigação** · Achados: A-077
**Problema hoje:** `supabase/functions/whatsapp-webhook/index.ts:256` devolve `400 Unknown WhatsApp account`
para o lote inteiro. **Este achado é hipótese:** não foi possível confirmar se há gravação parcial antes do
400 nem o comportamento de reentrega da Meta, porque confirmar exigiria invocar a função com lote misto, o que
escreveria em produção.
**Causa raiz:** não verificada.
**Caminho recomendado:** reproduza em backend descartável: monte um lote com um número conhecido e um
desconhecido, invoque a função e veja (a) quantas mensagens foram gravadas e (b) qual foi o código de resposta.
Com isso, decida entre a 183 e descartar o achado.
**Arquivos:** nenhum.
**Não tocar / armadilhas:** **não invoque em produção.**
**Depende de:** — · **Libera:** 183
**Risco e reversão:** nenhum.
**Aprovação humana antes do merge:** não
**Como verificar:** o resultado do experimento no progresso.

## Etapa 183 — Fazer o webhook da Meta aceitar o lote e sinalizar o número desconhecido
**Onda 5 · Média · Backend** · Achados: A-077
**Problema hoje (se a 182 confirmar):** um número não cadastrado faz a Meta reenviar o mesmo lote
indefinidamente, gastando execução e enchendo o log, sem nunca dizer qual número falta cadastrar.
**Caminho recomendado:** responda `200` ao lote (a Meta só precisa saber que você recebeu), processe os eventos
que dá para processar e registre em `webhook_failures` o número desconhecido, com um alerta agregado por dia
para o admin. É o mesmo princípio da etapa 108.
**Atalho tentador a evitar:** ignorar o evento desconhecido em silêncio — aí ninguém descobre o número que
falta cadastrar.
**Arquivos:** `supabase/functions/whatsapp-webhook/index.ts`.
**Não tocar / armadilhas:** o caminho de recebimento é crítico; mantenha os testes existentes passando.
**Depende de:** 182, 040 · **Libera:** —
**Risco e reversão:** médio (caminho de recebimento).
**Aprovação humana antes do merge:** não
**Como verificar:** em descartável, lote misto → `200`, eventos conhecidos gravados, 1 linha em
`webhook_failures`.

## Etapa 184 — Dar teto de tentativas à enquete de QR Code
**Onda 5 · Baixa · Hooks** · Achados: A-065
**Problema hoje:** `src/hooks/inbox/useConnectionsManager.ts:224-239` cria `setInterval(..., 3000)` chamando a
edge `evolution-api`. Ele **para** quando a conexão abre (`:237`), quando a geração muda (`:233`) e ao
desmontar (`:151-153`), mas **não** tem limite de tentativas. O corte de 30 s em `:88-97` cobre só o status
`loading`: depois que o QR aparece (`pending`), a enquete roda sem fim — ~1.200 chamadas por hora, por aba,
contra a Evolution que já está `degraded`.
**Causa raiz:** falta limite no estado `pending`.
**Caminho recomendado:** conte as tentativas e, ao cruzar o tempo de validade do QR (a Evolution expira o
código; use o mesmo tempo), pare a enquete e mostre "o código expirou — gerar novo", que é o botão que a tela
já tem. **Atalho tentador a evitar:** aumentar o intervalo de 3 s para 10 s e parar aí — a enquete continua
infinita, só mais lenta.
**Arquivos:** `src/hooks/inbox/useConnectionsManager.ts`.
**Não tocar / armadilhas:** a identidade por geração (`qrSessionRef`) existe para evitar enquete zumbi e está
correta; não a remova.
**Depende de:** — · **Libera:** 185
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** teste do hook com relógio simulado: depois do limite, nenhuma chamada nova e o estado vira
expirado.

## Etapa 185 — Pausar enquetes quando a aba não está visível
**Onda 5 · Baixa · Hooks** · Achados: A-065, A-066
**Problema hoje:** três enquetes ignoram a visibilidade da aba: a do QR (3 s), a do banner de conexão
(`src/hooks/inbox/useConnectionHealthBanner.ts:70`) e a de pedidos de senha
(`src/hooks/security/usePasswordResetRequests.ts:44`, 30 s). Consulta ao banco em toda aba esquecida aberta,
sem ninguém olhando.
**Causa raiz:** nenhuma delas consulta `document.visibilityState`.
**Caminho recomendado:** o react-query já tem `refetchIntervalInBackground: false` como padrão — para as
enquetes que usam react-query, basta remover a sobreposição, se houver. Para as de `setInterval`, acrescente a
pausa por `visibilitychange`. Crie um hook pequeno (`useIntervaloVisivel`) e use nos três lugares.
**Arquivos:** os três hooks; novo hook em `src/hooks/ui/`.
**Não tocar / armadilhas:** a enquete do QR precisa continuar enquanto o diálogo está aberto **e** a aba
visível — não pause pelo diálogo.
**Depende de:** 184 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** teste simulando `visibilitychange` → nenhuma chamada com a aba oculta.

## Etapa 186 — Dar nome único ao canal de tempo real das conexões
**Onda 5 · Média · Hooks** · Achados: A-064
> **Revalidado em 01/12/2026:** **ETAPA OBSOLETA — marque `[~]` e não execute.** este canal **já foi
> corrigido** (era o de maior alcance, com 3 consumidores). Ver A-064.

**Problema hoje:** `src/hooks/inbox/useConnectionsManager.ts:120` usa o nome fixo
`'whatsapp-connections-changes'` e tem **3 consumidores** (`ConnectionsView.tsx:44`,
`ScheduleSettings.tsx:54`, `MessagesSettings.tsx:27`). O primeiro a desmontar chama `removeChannel` e derruba
o canal dos outros, em silêncio.
**Causa raiz:** nome de canal literal compartilhado entre instâncias do mesmo hook.
**Caminho recomendado:** inclua um identificador por instância no nome do canal (`useId()` do React é
suficiente), para que cada consumidor tenha o seu e o `removeChannel` só derrube o próprio. **Atalho tentador a
evitar:** contar referências à mão num módulo — é o caminho mais curto para vazar canal.
**Arquivos:** `src/hooks/inbox/useConnectionsManager.ts`.
**Não tocar / armadilhas:** três telas dependem disso; teste as três.
**Depende de:** — · **Libera:** 187, 188
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** teste que monta dois consumidores, desmonta um e afirma que o outro continua recebendo.

## Etapa 187 — Dar nome único aos canais do chat interno
**Onda 5 · Média · Hooks** · Achados: A-064
> **Revalidado em 01/12/2026:** inalterada — os três canais de team-chat seguem com nome fixo. Ver A-064.

**Problema hoje:** `src/hooks/team-chat/useTeamTyping.ts:28`, `useTeamPresence.ts:15` e
`useTeamReadState.ts:105` usam o mesmo padrão de nome fixo.
**Caminho recomendado:** igual à 186. Faça **antes** das etapas 146 e 147, que montam esses hooks na tela —
montar primeiro agravaria o problema.
**Arquivos:** os três hooks.
**Não tocar / armadilhas:** presença e "digitando" são canais de broadcast; confirme que o nome único não quebra
o pareamento entre usuários (o canal precisa ser o mesmo **entre pessoas** e diferente **entre instâncias
locais** — use sala fixa + identificador de instância na inscrição, não no nome da sala).
**Depende de:** 186 · **Libera:** 146, 147
**Risco e reversão:** médio (pode quebrar o pareamento se o nome da sala mudar).
**Aprovação humana antes do merge:** não
**Como verificar:** dois navegadores na mesma conversa de equipe veem presença e "digitando" um do outro.

## Etapa 188 — Dar nome único ao canal das sugestões do copiloto
**Onda 5 · Média · Hooks** · Achados: A-064
> **Revalidado em 01/12/2026:** inalterada — `useLiveSuggestions.ts:121` segue com nome fixo, e é o cenário
> de impacto do achado (fechar a aba de IA derruba o RADAR do compositor). Ver A-064.

**Problema hoje:** `src/hooks/copilot/useLiveSuggestions.ts:121` tem o mesmo defeito. Efeito observado: o
atendente fecha a aba de IA do painel e o RADAR do compositor **para de receber sugestões em silêncio** — sem
erro, parece que a IA não tem nada a dizer. Só volta recarregando a página.
**Caminho recomendado:** igual à 186.
**Arquivos:** `src/hooks/copilot/useLiveSuggestions.ts`.
**Não tocar / armadilhas:** o RADAR roda em produção.
**Depende de:** 186 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** teste com dois consumidores; e, na tela, fechar a aba de IA não cala o RADAR.

## Etapa 189 — Guarda contra nome de canal de tempo real literal e compartilhado
**Onda 5 · Baixa · CI** · Achados: A-064
> **Revalidado em 01/12/2026:** inalterada. Ver A-064.

**Problema hoje:** o defeito apareceu em 6 hooks; nada impede o sétimo.
**Caminho recomendado:** regra de lint própria (o repositório já tem `scripts/eslint/` com regra local) que
reprove `supabase.channel('<literal>')` sem parte dinâmica. Comece como aviso, para não reprovar a `main` antes
das etapas 186–188.
**Arquivos:** `scripts/eslint/`; `eslint.config.js`.
**Não tocar / armadilhas:** ESLint hoje **não roda no CI** (A-047) — esta guarda só tem efeito depois da etapa
266.
**Depende de:** 186, 187, 188 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** `npx eslint src/hooks/` aponta o caso antes das correções e nada depois.

## Etapa 190 — Varrer os canais de tempo real que não são encerrados
**Onda 5 · Média · Hooks** · Achados: A-064
> **Revalidado em 01/12/2026:** inalterada, com um canal a menos para varrer (o de conexões já foi). Ver
> A-064.

**Problema hoje:** além do nome compartilhado, pode haver inscrição sem `removeChannel` no cleanup.
**Caminho recomendado:** `grep -rn "supabase.channel(" src/` e, para cada ocorrência, confirme que existe
`removeChannel` no retorno do `useEffect`. Liste no progresso o que estava faltando e corrija em lotes de até 5
arquivos por PR.
**Arquivos:** os que a varredura apontar.
**Não tocar / armadilhas:** não troque o padrão de inscrição; só acrescente o encerramento que falta.
**Depende de:** 186 · **Libera:** 146, 147
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** a lista antes/depois no progresso; teste de desmontagem nos hooks corrigidos.

## Etapa 191 — Unificar as duas implementações do copiloto
**Onda 5 · Média · Backend** · Achados: A-061
**Problema hoje:** os jobs apontam para a edge `copilot-live`
(`supabase/functions/copilot-live/index.ts:2`), mas **quem executa é o worker**
(`supabase/functions/_shared/copilot-tick.ts` via `ai-jobs-worker`). Ao investigar uma falha, o registro leva
ao código que não roda; e qualquer correção precisa ser feita em dois arquivos ou vira divergência silenciosa.
**Causa raiz:** duas trilhas do mesmo recurso entregues em paralelo.
**Caminho recomendado:** mantenha **uma** implementação: a do worker, que é a que roda. Faça a edge
`copilot-live` chamar a mesma função compartilhada (ou remova a edge, se nada a chama — ela está na lista de
órfãs). Corrija o comentário dos jobs para apontar o executor real. **Atalho tentador a evitar:** manter as
duas "porque uma pode ser usada depois".
**Arquivos:** `supabase/functions/copilot-live/index.ts`, `supabase/functions/_shared/copilot-tick.ts`,
migration do gatilho (comentário).
**Não tocar / armadilhas:** a etapa 024 corrigiu a autorização da edge; se ela for removida aqui, registre que
a correção foi absorvida.
**Depende de:** 024, 152 · **Libera:** 160
**Risco e reversão:** médio (o copiloto roda).
**Aprovação humana antes do merge:** não
**Como verificar:** um tick em descartável executa pelo caminho único; `grep` não encontra mais duas
implementações da mesma lógica.

## Etapa 192 — Fazer o teste de webhook do monitoramento não deixar lixo
**Onda 5 · Média · Interface + Banco** · Achados: A-074
**Problema hoje:** `src/components/monitoring/hooks/useMonitoringActions.ts:43` injeta uma mensagem
"[TESTE MONITOR]" numa conversa de produção e tenta removê-la **sem checar o resultado**; `messages` não tem
policy de `DELETE`, então a limpeza falha em silêncio. Medição: **0 mensagens** com `external_id`
`MONITOR_TEST_` — o botão aparentemente nunca foi usado.
**Causa raiz:** o teste escreve no dado real e conta com uma exclusão que não é permitida.
**Caminho recomendado:** com a etapa 083, o diagnóstico passa a rodar no servidor e **não precisa gravar
mensagem** — remova a injeção e a tentativa de exclusão. Se algum caminho ainda precisar gravar, faça-o na
conexão de fixture de E2E, nunca na conexão de produção. **Atalho tentador a evitar:** criar policy de
`DELETE` em `messages` para a limpeza funcionar — abrir exclusão de mensagem é pior que o lixo.
**Arquivos:** `src/components/monitoring/hooks/useMonitoringActions.ts`.
**Não tocar / armadilhas:** não crie policy de `DELETE` em `messages`.
**Depende de:** 083 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** clicar no botão e conferir `select count(*) from messages where external_id like 'MONITOR_TEST_%'`
→ continua 0.

## Etapa 193 — Aposentar uma das duas funções de visibilidade de contato
**Onda 5 · Baixa · Banco** · Achados: A-060
**Problema hoje:** `can_edit_contact` (duas sobrecargas) e `is_contact_visible_to_user` implementam **os mesmos
três ramos** (admin/supervisor · agente visível · membro de fila ativo) com código independente. Comparei ramo
a ramo: **hoje concordam**. A policy de `contacts` usa a primeira; `reopen_conversation` usa a segunda.
**Causa raiz:** a versão com parâmetros içados foi criada para desempenho de RLS sem aposentar a versão por id.
**Caminho recomendado:** mantenha as duas assinaturas (elas recebem coisas diferentes e as duas têm chamadores),
mas faça **uma delegar para a outra**, para existir uma só implementação da regra —
`can_edit_contact(assigned_to, queue_id)` já delega para a versão içada, use o mesmo recurso.
`is_contact_visible_to_user(contact_id, user_id)` passa a resolver o contato e chamar `can_edit_contact`.
**Atalho tentador a evitar:** remover uma das funções — há chamadores dos dois lados, inclusive em policies.
**Arquivos:** nova migration.
**Não tocar / armadilhas:** `is_contact_visible_to_user` começa com `_user_id = auth.uid()`, que é uma guarda
importante (impede consultar a visibilidade de outra pessoa); preserve-a.
**Depende de:** — · **Libera:** —
**Risco e reversão:** **médio-alto** — essas funções sustentam a RLS de contatos e ~120 funções. Teste com os
três papéis em descartável antes.
**Aprovação humana antes do merge:** **sim** (DDL em produção, mexe em autorização).
**Como verificar:** no harness de banco, as duas funções devolvem o mesmo resultado para a mesma entrada, nos
três papéis e nos casos de borda (contato sem dono, sem fila, excluído).

## Etapa 194 — Fazer `fetchConnections` trazer o campo que o tipo promete
**Onda 5 · Baixa · Hooks** · Achados: A-102
**Problema hoje:** `src/hooks/inbox/useConnectionsManager.ts:161` não traz `qr_code` na consulta, mas o tipo e
o `cast` afirmam que traz — `undefined` onde o tipo garante `string | null`. O diálogo de QR aberto a partir da
lista sempre nasce sem o código em cache.
**Causa raiz:** `select` com colunas explícitas e tipo escrito à mão.
**Caminho recomendado:** decida: se o diálogo precisa do `qr_code` em cache, acrescente a coluna ao `select`;
se não precisa (ele busca na hora), **corrija o tipo** para não prometer o que não vem. A segunda é melhor:
`qr_code` é dado volátil e grande, e carregá-lo na lista é desperdício.
**Atalho tentador a evitar:** acrescentar a coluna só para o tipo ficar verdadeiro.
**Arquivos:** `src/hooks/inbox/useConnectionsManager.ts`.
**Não tocar / armadilhas:** o tipo gerado (`src/integrations/supabase/types.ts`) não deve ser editado à mão —
ele é regenerado pelo `types-sync`; o ajuste é no tipo local do hook.
**Depende de:** — · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** `npx tsc --noEmit -p tsconfig.app.json` passa e o diálogo de QR continua funcionando.

## Etapa 195 — Remover o hook morto de status de mensagem
**Onda 5 · Baixa · Hooks** · Achados: A-067
**Problema hoje:** `src/hooks/chat/useMessageStatus.ts:12` não tem consumidor (`grep` só acha a declaração e o
próprio teste). Por isso **nunca monta**, e o canal de tempo real (`:66-68`) e o `select` sem limite (`:26-31`)
jamais executam — não há cenário de falha alcançável. O valor de remover é impedir que alguém o monte como
está e traga de volta o `statement timeout` que já derrubou o histórico do chat uma vez (SL-099).
**Caminho recomendado:** remova o hook e o teste.
**Arquivos:** `src/hooks/chat/useMessageStatus.ts` + teste.
**Não tocar / armadilhas:** não remova `useMessages.ts`, que é o que roda.
**Depende de:** — · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** typecheck e suíte passam; `grep` devolve vazio.

## Etapa 196 — Varrer `src/` por erro engolido em `catch`
**Onda 5 · Média · Hooks** · Achados: A-003, A-038
**Problema hoje:** o padrão apareceu em pelo menos dois lugares confirmados (comparação de filas tratando erro
como vazio; três `INSERT` de auditoria de departamento com a falha descartada). A varredura dirá o tamanho real.
**Causa raiz:** `catch` que só registra em console, ou vazio, ou que devolve valor neutro.
**Caminho recomendado:** `grep -rn "catch" src/ --include=*.ts --include=*.tsx` e classifique cada ocorrência:
(a) legítima (o erro é esperado e tratado), (b) engolida. Para as engolidas, propague o erro para o react-query
ou registre com `log.error` **e** mostre estado de erro na tela. Entregue a lista nesta etapa e corrija em
lotes nas 197 e 198 — a varredura inteira numa PR é grande demais para revisar.
**Atalho tentador a evitar:** trocar todo `catch` vazio por `log.error` e declarar resolvido: registrar sem
mostrar deixa o usuário no mesmo escuro.
**Arquivos:** nenhum nesta etapa (levantamento).
**Não tocar / armadilhas:** há `catch` deliberadamente vazio e **documentado** — por exemplo
`src/services/outbound-message.service.ts:170-172` ("este catch só marca como adotado"); não o altere.
**Depende de:** — · **Libera:** 197, 198
**Risco e reversão:** nenhum.
**Aprovação humana antes do merge:** não
**Como verificar:** a lista classificada no progresso, com o total por categoria.

## Etapa 197 — Corrigir os erros engolidos nos fluxos críticos
**Onda 5 · Média · Hooks** · Achados: A-003
**Problema hoje:** os engolidos que a 196 encontrar em caixa de entrada, chat, contatos e conexões.
**Caminho recomendado:** um lote por módulo, com estado de erro na tela. Siga o padrão que o repositório já
usa: react-query devolvendo `isError` e a tela mostrando aviso com "tentar de novo".
**Arquivos:** os do lote.
**Não tocar / armadilhas:** não introduza tela de erro em caminho onde o vazio é legítimo.
**Depende de:** 196 · **Libera:** 198
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** teste por hook corrigido, com a consulta falhando → `isError`.

## Etapa 198 — Corrigir os erros engolidos nos fluxos secundários
**Onda 5 · Baixa · Hooks** · Achados: A-003
**Problema hoje:** o restante da lista da 196.
**Caminho recomendado:** igual à 197, em lotes.
**Arquivos:** os do lote.
**Não tocar / armadilhas:** —
**Depende de:** 197 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** idem 197.

## Etapa 199 — Varrer as atualizações otimistas sem desfazimento
**Onda 5 · Média · Hooks** · Achados: A-003
**Problema hoje:** não foi medido quantas mutações fazem atualização otimista sem `onError` que desfaça — a
auditoria confirmou o padrão de erro engolido, e este é o parente próximo.
**Causa raiz:** `onMutate` que escreve no cache e `onError` ausente ou incompleto.
**Caminho recomendado:** `grep` por `onMutate` em `src/hooks/` e, para cada um, confirme que há `onError`
restaurando o valor anterior (o padrão do react-query é devolver o contexto no `onMutate` e usá-lo no
`onError`). Liste e corrija em lote.
**Atalho tentador a evitar:** remover a atualização otimista para "simplificar" — ela existe porque a caixa de
entrada precisa responder rápido.
**Arquivos:** os que a varredura apontar.
**Não tocar / armadilhas:** o envio de mensagem tem idempotência e fila offline; não mexa nesse caminho (ele
está correto).
**Depende de:** 196 · **Libera:** 200
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** teste por mutação corrigida: erro na chamada → o cache volta ao valor anterior.

## Etapa 200 — Varrer as invalidações de cache que nunca acontecem
**Onda 5 · Média · Hooks** · Achados: A-003
**Problema hoje:** com 606 hooks e react-query em tudo, há risco de chave de consulta que ninguém invalida
(dado velho na tela) e de invalidação ampla demais (recarrega tudo a cada ação). Não foi medido.
**Caminho recomendado:** levante as chaves de consulta usadas (`queryKey`) e as invalidadas
(`invalidateQueries`), e cruze: chave consultada e nunca invalidada é candidata a dado velho; invalidação sem
chave (que limpa tudo) é candidata a desperdício. Entregue a lista e corrija os casos dos fluxos críticos.
**Atalho tentador a evitar:** acrescentar `invalidateQueries()` sem chave para "garantir" — é o que torna a
caixa de entrada lenta.
**Arquivos:** os dos casos críticos.
**Não tocar / armadilhas:** o realtime já atualiza parte do cache; invalidar também duplica requisição.
**Depende de:** 199 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** a lista no progresso; e, nos casos corrigidos, teste afirmando a invalidação esperada.

## Etapa 201 — Alertar quando o número de mensagens com falha crescer
**Onda 5 · Média · Banco** · Achados: A-037
**Problema hoje:** há **911 mensagens `failed`** acumuladas e **nenhum alerta agregado**. Pior: o histórico de
tentativas (`message_attempts`, 188 linhas) é quase todo de teste — **157 de 158 falhas finais** são
`conexao_de_teste` (fixture de E2E) — então não existe medida real da taxa de falha de envio.
**Causa raiz:** não há observação do indicador.
**Caminho recomendado:** reuse o job da etapa 055: contar falhas por hora e notificar admin acima de um limite,
**excluindo a conexão de fixture** (`instance_id = 'E2E_FIXTURE'`) da contagem — senão o alerta mede teste.
**Atalho tentador a evitar:** alertar por mensagem com falha; uma rajada vira centenas de avisos.
**Arquivos:** migration do job.
**Não tocar / armadilhas:** não apague as 911; elas são histórico.
**Depende de:** 055 · **Libera:** 202
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** **sim** (DDL em produção).
**Como verificar:** em descartável, 3 falhas reais numa hora → 1 notificação; 3 falhas de fixture → 0.

## Etapa 202 — Separar métricas de fixture das métricas reais
**Onda 5 · Média · Dados** · Achados: A-037
**Problema hoje:** as fixtures de E2E em produção (a conexão `[E2E] Conexão WhatsApp Teste` e as 10 campanhas
`[E2E TalkX:…]`) entram nos mesmos contadores do atendimento real — 157 das 158 falhas finais de entrega são
fixture.
**Causa raiz:** o teste vive no mesmo banco que a produção, por desenho (e as fixtures **não podem ser
apagadas**).
**Caminho recomendado:** marque a fixture de forma consultável (a conexão já tem `instance_id = 'E2E_FIXTURE'`;
as campanhas têm prefixo no nome) e exclua-a de **todos** os painéis e alertas de operação. Liste os painéis
afetados e corrija um por um.
**Atalho tentador a evitar:** apagar as fixtures.
**Arquivos:** painéis em `src/components/monitoring/`, `src/components/dashboard/` e os jobs de alerta.
**Não tocar / armadilhas:** **nunca** apague as fixtures de E2E de produção.
**Depende de:** 201 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** os painéis mostram contagens sem fixture; a soma com fixture bate com o total do banco.

## Etapa 203 — Dar prazo e limite ao polling de pedidos de senha
**Onda 5 · Baixa · Hooks** · Achados: A-066
**Problema hoje:** `src/hooks/security/usePasswordResetRequests.ts:44` consulta a cada 30 s em toda aba de
admin aberta.
**Caminho recomendado:** depois da etapa 185 (pausa por visibilidade), aumente o intervalo e considere trocar
por tempo real (a tabela é pequena e tem policy de admin), que é o padrão do repositório para dado que muda
pouco.
**Arquivos:** `src/hooks/security/usePasswordResetRequests.ts`.
**Não tocar / armadilhas:** o admin precisa ver pedido novo em tempo razoável; não aumente para minutos sem
tempo real.
**Depende de:** 185 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** teste do hook; e um pedido novo aparece para o admin.

## Etapa 204 — Confirmar que a correção da `effect-reconcile` cobre a repetição
**Onda 5 · Média · Backend** · Achados: A-029
**Problema hoje:** antes da etapa 052, cada um dos 173 jobs falhou **depois de 8 tentativas** — custo
desperdiçado. Com a rota certa, as 8 tentativas passam a ser úteis, mas convém confirmar que elas param no
sucesso.
**Caminho recomendado:** teste a cadeia completa: mensagem ambígua → reconciliação encontra → job termina em
`succeeded` na primeira tentativa. E o caso de não encontrar → falha final sem repetir além do limite.
**Arquivos:** teste em `supabase/functions/_shared/`.
**Não tocar / armadilhas:** não reduza o número de tentativas sem medir.
**Depende de:** 052 · **Libera:** —
**Risco e reversão:** nenhum.
**Aprovação humana antes do merge:** não
**Como verificar:** `npx vitest run` no teste novo; e em produção
`select status, count(*) from ai_jobs where kind='effect.reconcile' and created_at > now() - interval '7 days' group by 1`
mostra `succeeded` > 0.

## Etapa 205 — Teste de prazo para os caminhos de terceiro
**Onda 5 · Baixa · Testes** · Achados: A-032, A-033
**Problema hoje:** as etapas 172–178 dão prazo a dez chamadas e nada impede a próxima nascer sem.
**Caminho recomendado:** teste por edge corrigida, com servidor simulado que nunca responde, afirmando que a
função termina no prazo. Mais barato: um teste de contrato que varra `supabase/functions/**` procurando
`fetch(` sem `signal` e reprove — no formato das guardas de `scripts/ci/`.
**Arquivos:** nova guarda em `scripts/ci/`; testes por edge.
**Não tocar / armadilhas:** há `fetch` legítimo sem prazo (requisição interna já limitada pela própria
função); preveja lista de exceção declarada.
**Depende de:** 172 · **Libera:** —
**Risco e reversão:** nenhum.
**Aprovação humana antes do merge:** não
**Como verificar:** `node --test` na guarda; ela aponta as dez ocorrências antes das correções e nenhuma depois.

## Etapa 206 — Teste de concorrência do envio de mensagem
**Onda 5 · Média · Testes** · Achados: A-031
**Problema hoje:** o envio tem idempotência por `clientMessageId`, limitador de rajada (mín. 500 ms, 5 em 3 s),
desduplicação entre abas por `BroadcastChannel` (janela 2 s) e fila offline em IndexedDB — tudo correto e
**sem teste de ponta a ponta** dos quatro ao mesmo tempo.
**Causa raiz:** as guardas têm teste de unidade isolado.
**Caminho recomendado:** teste que simule duplo clique, duas abas e rede caindo no meio, afirmando **uma**
mensagem no banco. Use o harness de backend descartável, não produção.
**Arquivos:** `scripts/e2e-isolated/` ou teste de integração em `src/services/__tests__/`.
**Não tocar / armadilhas:** não altere as guardas; o objetivo é provar que funcionam.
**Depende de:** 056 · **Libera:** —
**Risco e reversão:** nenhum.
**Aprovação humana antes do merge:** não
**Como verificar:** o teste passa e falha ao desligar qualquer uma das quatro guardas.

## Etapa 207 — Teste de desmontagem para os canais de tempo real corrigidos
**Onda 5 · Baixa · Testes** · Achados: A-064
> **Revalidado em 01/12/2026:** inalterada. Ver A-064.

**Caminho recomendado:** um teste por hook corrigido nas etapas 186–188 e 190: monta dois consumidores,
desmonta um, afirma que o outro continua inscrito.
**Arquivos:** testes novos.
**Não tocar / armadilhas:** —
**Depende de:** 186, 187, 188, 190 · **Libera:** —
**Risco e reversão:** nenhum.
**Aprovação humana antes do merge:** não
**Como verificar:** `npx vitest run` nos testes novos.

## Etapa 208 — Fazer o alerta de falha na `main` cobrir cancelamento e estouro de tempo
**Onda 5 · Média · CI** · Achados: A-052
**Problema hoje:** `.github/workflows/notifica-falha-main.yml:35` só dispara em `failure`. Run `cancelled` ou
cortado por tempo não abre issue nenhuma — foi exatamente o cenário que `docs/PRONTO_PRODUCAO.md` descreveu
por semanas sem ninguém ser avisado.
**Causa raiz:** a condição cobre um dos três estados ruins.
**Caminho recomendado:** inclua `cancelled` e `timed_out` na condição. Mantenha `skipped` fora (é normal).
**Arquivos:** `.github/workflows/notifica-falha-main.yml`.
**Não tocar / armadilhas:** evite abrir issue duplicada; a lógica de idempotência do workflow precisa cobrir os
estados novos.
**Depende de:** — · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** **sim** (mexe em workflow).
**Como verificar:** cancelar um run em branch própria → issue aberta; `skipped` → nenhuma issue.

## Etapa 209 — Fazer o aviso de conexão do atendente tratar o estado de erro
**Onda 5 · Baixa · Hooks** · Achados: A-005, A-001
**Problema hoje:** depois da etapa 064 o banner passa a usar RPC; se a RPC falhar, o hook não deve concluir
"conexão saudável".
**Causa raiz:** a mesma família de G1 — erro tratado como estado bom.
**Caminho recomendado:** o hook devolve `isError` e o banner mostra aviso neutro ("não foi possível verificar a
conexão"), nunca silêncio. Fail closed na informação: na dúvida, avise.
**Arquivos:** `src/hooks/inbox/useConnectionHealthBanner.ts`,
`src/components/inbox/chat/ConnectionHealthBanner.tsx`.
**Não tocar / armadilhas:** não bloqueie o envio por falha de leitura do estado — quem decide isso é o banco
(`no_connected_whatsapp_connection`).
**Depende de:** 064 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** teste com a RPC falhando → aviso neutro aparece.

## Etapa 210 — Varrer os `select('*')` sem limite nas telas de lista
**Onda 5 · Média · Hooks** · Achados: A-078
**Problema hoje:** a leitura de contatos é paginada e explícita (`src/services/contact.service.ts:119-137`,
`:310` com `.limit(200)`), mas não foi medido se **todas** as listas são. Com `messages` em 62 mil linhas e
`contacts` em 5.021, uma lista sem teto é incidente esperando acontecer — e já aconteceu uma vez (SL-099).
**Causa raiz:** o padrão correto existe e não é garantido.
**Caminho recomendado:** `grep -rn "select('\\*')" src/` e, para cada caso em tela de lista, confirme
`.range()` ou `.limit()`. Entregue a lista; corrija os casos de tabela grande. O arquivo de referência de como
paginar certo é `src/services/contact.service.ts:119-137`.
**Atalho tentador a evitar:** acrescentar `.limit(1000)` em tudo — isso troca "lento" por "incompleto em
silêncio"; use paginação real onde a lista pode crescer.
**Arquivos:** os que a varredura apontar.
**Não tocar / armadilhas:** a lista da caixa de entrada é virtualizada; mexer na consulta pode quebrar o
cálculo de altura.
**Depende de:** — · **Libera:** 211
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** a lista no progresso; e `EXPLAIN` de cada consulta corrigida mostrando limite aplicado.

## Etapa 211 — Guarda contra consulta sem teto em tabela grande
**Onda 5 · Baixa · CI** · Achados: A-078
**Problema hoje:** nada impede a próxima consulta sem limite.
**Caminho recomendado:** regra de lint própria que reprove `.from('<tabela da lista grande>')` com `select`
sem `range`/`limit`, para um conjunto declarado de tabelas (`messages`, `contacts`, `audit_logs`,
`email_attachments`, `ai_jobs`). Comece como aviso.
**Arquivos:** `scripts/eslint/`; `eslint.config.js`.
**Não tocar / armadilhas:** depende de o ESLint rodar no CI (etapa 266).
**Depende de:** 210, 266 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** `npx eslint src/` aponta um caso proposital e nada no código corrigido.

---

# Onda 6 — Performance (212–231)

## Etapa 212 — Levantar o uso real dos 783 índices
**Onda 6 · Média · Banco** · Achados: A-078
**Problema hoje:** **389 dos 783 índices têm `idx_scan = 0`** (excluindo os de constraint). Em contrapartida,
**nenhuma** tabela acima de 1.000 linhas faz mais varredura sequencial que busca por índice (a consulta
`seq_scan > idx_scan` voltou vazia) — a leitura está saudável e esses índices são peso morto de escrita.
`messages` recebeu 8.636 mensagens em 7 dias; cada inserção paga a manutenção de todos.
**Causa raiz:** 1.178 migrations criaram índice por precaução, sem medir uso depois.
**Caminho recomendado:** entregue a lista completa com nome, tabela, tamanho e definição, separando em três
grupos: (a) índice de constraint — **não mexer**; (b) índice criado nos últimos 30 dias — pode ser novo e ainda
sem uso, **não mexer** nesta rodada; (c) o resto, candidato a remoção. **Atalho tentador a evitar:** remover
pelo `idx_scan = 0` sem olhar a data: as estatísticas de uso deste banco são suspeitas (ver A-081), então
confirme também por `pg_stat_statements`/`EXPLAIN` nas consultas reais antes de remover qualquer um.
**Arquivos:** nenhum (levantamento).
**Não tocar / armadilhas:** o campo `n_live_tup` deste banco é inconfiável (A-081); não conclua nada a partir
dele.
**Depende de:** — · **Libera:** 213, 214, 215
**Risco e reversão:** nenhum.
**Aprovação humana antes do merge:** não
**Como verificar:** a lista com os três grupos e os tamanhos somados, no progresso.

## Etapa 213 — Confirmar o `idx_scan` com estatísticas confiáveis antes de remover índice
**Onda 6 · Média · Banco** · Achados: A-078, A-081
**Problema hoje:** `pg_stat_user_tables.n_live_tup` é **0** para `email_attachments` (84.790 linhas reais) e
**39** para `audit_logs` (89.363 reais), e `pg_stat_database.stats_reset` é **NULL** — ou seja, o coletor de
estatísticas deste banco está em estado estranho, e `idx_scan` vem do mesmo coletor.
**Causa raiz:** não verificada (ver A-081).
**Caminho recomendado:** antes de remover índice, estabeleça uma base confiável: rode `ANALYZE` nas tabelas
grandes, anote `idx_scan` de todas, espere um período de operação normal (uma semana) e compare. Índice que
continuar com `idx_scan = 0` depois disso é candidato de verdade. **Atalho tentador a evitar:** confiar no
número de hoje — você pode remover um índice que é usado e o coletor não registrou.
**Arquivos:** nenhum (operação) ou script de coleta em `scripts/db-audit/`.
**Não tocar / armadilhas:** `ANALYZE` é leitura intensa; rode fora do horário de atendimento.
**Depende de:** 212 · **Libera:** 214
**Risco e reversão:** nenhum (`ANALYZE` não altera dado).
**Aprovação humana antes do merge:** **sim** (operação em banco de produção).
**Como verificar:** as duas coletas (antes e depois de uma semana) no progresso, com a lista de índices que
permaneceram em zero.

## Etapa 214 — Remover os quatro índices redundantes já identificados
**Onda 6 · Baixa · Banco** · Achados: A-079
**Problema hoje:** quatro são redundantes por cobertura de chave e podem sair com segurança:
`public.idx_contacts_assigned_to`, `public.idx_messages_read_sender`, `public.idx_dept_invites_code`,
`public.idx_copilot_retention_profile_date`.
**Causa raiz:** índice criado depois de outro que já cobre o mesmo prefixo.
**Caminho recomendado:** confirme a cobertura (`pg_indexes` + definição) e remova um por PR, com
`DROP INDEX CONCURRENTLY` para não travar a tabela. `messages` é a mais movimentada — faça-a por último e
fora do horário.
**Atalho tentador a evitar:** `DROP INDEX` sem `CONCURRENTLY` em `messages` ou `contacts`.
**Arquivos:** nova migration por índice.
**Não tocar / armadilhas:** `DROP INDEX CONCURRENTLY` não pode rodar dentro de transação — confirme como o
fluxo de migration do repositório lida com isso antes.
**Depende de:** 213 · **Libera:** 215
**Risco e reversão:** recriar o índice (também `CONCURRENTLY`).
**Aprovação humana antes do merge:** **sim** (DDL em produção).
**Como verificar:** antes e depois, `EXPLAIN` da consulta que usava o índice coberto mostra o mesmo plano; e o
tempo de resposta das telas de contato e de conversa não muda.

## Etapa 215 — Remover os índices sem uso confirmado, em lotes
**Onda 6 · Média · Banco** · Achados: A-078
**Problema hoje:** o grosso dos 389 — peso de escrita em toda inserção de mensagem e contato.
**Causa raiz:** idem 212.
**Caminho recomendado:** com a lista confirmada da 213, remova em lotes de no máximo 10 por PR,
`CONCURRENTLY`, acompanhando o tempo de resposta das telas principais entre lotes. Comece pelas tabelas de
pouco movimento; `messages` e `contacts` por último.
**Atalho tentador a evitar:** remover todos de uma vez — se alguma consulta piorar, você não sabe qual índice
era.
**Arquivos:** uma migration por lote.
**Não tocar / armadilhas:** nunca remova índice de constraint nem índice de FK que a etapa 219 vai precisar.
**Depende de:** 213 · **Libera:** —
**Risco e reversão:** recriar. Guarde a definição de cada índice removido no corpo da PR.
**Aprovação humana antes do merge:** **sim** (DDL em produção).
**Como verificar:** por lote: `select count(*) from pg_indexes where schemaname='public'` desce o esperado, e
`EXPLAIN` das consultas das telas principais não muda de plano.

## Etapa 216 — Corrigir o índice parcial do recuperador de `ai_jobs`
**Onda 6 · Alta · Banco** · Achados: A-080
**Problema hoje:** `supabase/migrations/20261002371230_…sql:88` cria índice parcial que **não inclui** o status
`partial`; `supabase/functions/ai-jobs-worker/index.ts:151` chama `ai_jobs.reap_expired` a cada tick, e
`public.claim_ai_jobs` repete o mesmo `WHERE` no mesmo tick — dobrando a varredura. A tabela tem 7.658 linhas,
**5.283 `failed`** acumuladas, e cresce.
**Causa raiz:** o `WHERE` do índice e o das funções divergiram quando o status `partial` foi acrescentado.
**Caminho recomendado:** recrie o índice parcial `CONCURRENTLY` com o conjunto de status que as duas funções
realmente filtram (leia as duas antes; o `WHERE` do índice precisa **conter** o das consultas). Confirme com
`EXPLAIN` que a varredura passa a usar o índice.
**Atalho tentador a evitar:** trocar por índice total — a tabela é de fila, e índice total encarece toda
inserção de job.
**Arquivos:** nova migration.
**Não tocar / armadilhas:** não altere as funções nesta etapa; o alvo é o índice.
**Depende de:** — · **Libera:** 217
**Risco e reversão:** recriar o índice anterior.
**Aprovação humana antes do merge:** **sim** (DDL em produção).
**Como verificar:** `EXPLAIN (ANALYZE, BUFFERS) select … ` do `WHERE` de `reap_expired` mostra
`Index Scan` em vez de `Seq Scan`.

## Etapa 217 — Evitar a varredura dobrada no mesmo tick do trabalhador de IA
**Onda 6 · Média · Backend** · Achados: A-080
**Problema hoje:** `reap_expired` e `claim_ai_jobs` rodam o mesmo `WHERE` no mesmo tick.
**Causa raiz:** duas rotinas independentes com o mesmo critério.
**Caminho recomendado:** faça o recuperador rodar com frequência menor que o `claim` (o job é de 1 minuto;
recuperar a cada 5 é suficiente) ou unifique as duas numa chamada que devolva os dois conjuntos. A primeira é
menor e reversível — prefira-a.
**Arquivos:** `supabase/functions/ai-jobs-worker/index.ts` e/ou migration do cron.
**Não tocar / armadilhas:** não aumente o intervalo do `claim`; é ele que atende o copiloto.
**Depende de:** 216 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** o tempo de execução do tick cai; `cron.job_run_details` mostra duração menor.

## Etapa 218 — Descobrir por que as estatísticas das tabelas grandes estão zeradas
**Onda 6 · Média · Investigação** · Achados: A-081
**Problema hoje:** fatos medidos: `pg_stat_database.stats_reset` é **NULL**; **205 de 214** tabelas têm
`last_vacuum` **e** `last_autovacuum` nulos; **200** têm `last_analyze` e `last_autoanalyze` nulos;
`n_live_tup` é **0** para `email_attachments` (84.790 linhas reais) e **39** para `audit_logs` (89.363 reais).
Atenuante: `pg_class.reltuples` está razoável (71.546 e 89.129), então o planejador **tem** estimativa
utilizável hoje.
**Causa raiz:** não verificada. **Hipótese não confirmada:** o gatilho do autovacuum compara `n_dead_tup` com
`n_live_tup`; com `n_live_tup` em 0 numa tabela de 84.790 linhas, ele tende a nunca disparar. Confirmar
exigiria escrever e rodar `VACUUM` em produção, o que a auditoria não fez.
**Caminho recomendado:** investigue em descartável com massa equivalente: carregue uma tabela por `COPY` (que
é como um restore popula), confira `n_live_tup`, gere linhas mortas e veja se o autovacuum dispara. Em
paralelo, confirme com a documentação do Supabase se o plano em uso tem autovacuum habilitado e qual é a
configuração (`select * from pg_settings where name like 'autovacuum%'`).
**Arquivos:** nenhum.
**Não tocar / armadilhas:** não rode `VACUUM FULL` em produção.
**Depende de:** — · **Libera:** 219, 220
**Risco e reversão:** nenhum.
**Aprovação humana antes do merge:** não
**Como verificar:** a conclusão com evidência (resultado do experimento + `pg_settings`) no progresso.

## Etapa 219 — Rodar `ANALYZE` nas tabelas grandes e medir o efeito
**Onda 6 · Média · Banco** · Achados: A-081
**Problema hoje:** as duas maiores tabelas (`email_attachments` 139 MB, `email_messages` 58 MB) e `audit_logs`
(39 MB) nunca tiveram `ANALYZE` registrado.
**Caminho recomendado:** `ANALYZE` nominal nessas três mais `messages`, `contacts` e `ai_jobs`, fora do
horário de atendimento, comparando `n_live_tup` e `reltuples` antes e depois. Isso também dá a base confiável
que a etapa 213 precisa.
**Atalho tentador a evitar:** `ANALYZE` no banco inteiro de uma vez em horário de pico.
**Arquivos:** nenhum (operação) ou script.
**Não tocar / armadilhas:** `ANALYZE` é leitura intensa.
**Depende de:** 218 · **Libera:** 220
**Risco e reversão:** nenhum.
**Aprovação humana antes do merge:** **sim** (operação em produção).
**Como verificar:** `select relname, n_live_tup, last_analyze from pg_stat_user_tables where relname in (…)`
mostra valores coerentes com as contagens reais.

## Etapa 220 — Garantir manutenção periódica das tabelas grandes
**Onda 6 · Média · Banco** · Achados: A-081
**Problema hoje:** só `contacts` tem rotina própria (`vacuum-contacts-daily` entre os 30 cron jobs); as maiores
tabelas do sistema não têm nenhuma.
**Caminho recomendado:** com a conclusão da 218, decida: se o autovacuum funciona, ajuste os parâmetros por
tabela (`ALTER TABLE … SET (autovacuum_analyze_scale_factor = …)`) para as grandes; se não funciona, crie um
cron semanal de `ANALYZE` nelas, no formato dos outros 30 jobs.
**Atalho tentador a evitar:** `VACUUM FULL` agendado — ele trava a tabela.
**Arquivos:** nova migration.
**Não tocar / armadilhas:** não duplique a rotina de `contacts`.
**Depende de:** 219 · **Libera:** —
**Risco e reversão:** `update cron.job set active=false`.
**Aprovação humana antes do merge:** **sim** (cron/DDL em produção).
**Como verificar:** após um ciclo, `last_analyze` preenchido nas tabelas grandes.

## Etapa 221 — Criar índice nas oito chaves estrangeiras sem índice
**Onda 6 · Baixa · Banco** · Achados: A-078
**Problema hoje:** os lints do banco (`docs/contexto/supabase/lints.md`) listam FK sem índice em
`away_message_log.whatsapp_connection_id`, `message_favorites.message_id`, `message_pins.message_id`,
`message_reports.reporter_id`, `talkx_campaign_segments.segment_id`,
`talkx_campaigns.ab_winner_decided_by`, `talkx_campaigns.ab_winner_variant_id`,
`team_message_receipts.profile_id`. Sem índice, `DELETE`/`UPDATE` na tabela pai varre a filha.
**Causa raiz:** FK criada sem o índice de apoio.
**Caminho recomendado:** crie os índices `CONCURRENTLY`, um por PR ou em lote pequeno. **Mas antes**, confirme
que a tabela pai tem volume de exclusão/atualização que justifique — índice sem uso é o problema das etapas
212–215. Para as de `talkx_campaigns` (0 campanhas reais) e `message_reports`, provavelmente **não vale**;
registre a decisão em vez de criar por obrigação.
**Atalho tentador a evitar:** criar os oito "porque o lint pediu" — você troca um problema de leitura
inexistente por custo de escrita real.
**Arquivos:** nova migration.
**Não tocar / armadilhas:** coordene com a etapa 215, que está removendo índices sem uso; não crie e remova na
mesma semana.
**Depende de:** 215 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** **sim** (DDL em produção).
**Como verificar:** para cada índice criado, `EXPLAIN` de um `DELETE` na tabela pai mostra uso do índice na
filha; e o lint correspondente desaparece.

## Etapa 222 — Decidir a retenção das tabelas de e-mail
**Onda 6 · Média · Operação** · Achados: A-081
**Problema hoje:** `email_attachments` (139 MB, **84.790 linhas**) e `email_messages` (58 MB, 3.427 linhas) são
as duas maiores tabelas do banco — juntas, **59% dos 333 MB**. Nenhuma tem retenção. As regras do dono só
definem retenção para logs técnicos e para o histórico do Talk X.
**Causa raiz:** a integração do Gmail acumula anexos sem prazo.
**Caminho recomendado:** pergunte ao dono em uma linha: "os anexos de e-mail de mais de X meses podem ser
descartados?" Note que **84.790 anexos para 3.427 mensagens** são ~25 anexos por e-mail, o que merece uma
conferência: pode ser normal (threads com imagens embutidas) ou duplicação. Levante isso antes de perguntar.
**Atalho tentador a evitar:** apagar antes de entender a proporção.
**Arquivos:** nenhum.
**Não tocar / armadilhas:** e-mail pode ter valor legal; não é log técnico.
**Depende de:** 219 · **Libera:** 223
**Risco e reversão:** —
**Aprovação humana antes do merge:** **sim** (deleção de dado e custo).
**Como verificar:** a proporção medida e a decisão no progresso.

## Etapa 223 — Implementar a retenção decidida para e-mail
**Onda 6 · Média · Banco** · Achados: A-081
**Problema hoje:** sem retenção, as duas tabelas seguem crescendo e puxando o custo de backup e de
manutenção.
**Caminho recomendado:** função de expurgo + cron, no formato dos quatro de retenção que já existem
(`reconnection-logs-retention-30d`, `login-attempts-retention-90d`, `search-events-retention`,
`cron-historico-retencao-7d`), com o prazo decidido na 222 e lotes pequenos. Execute o primeiro expurgo
acompanhado.
**Arquivos:** nova migration.
**Não tocar / armadilhas:** anexo pode ter arquivo em storage; apague os dois lados ou nenhum.
**Depende de:** 222 · **Libera:** —
**Risco e reversão:** **não reversível** — guarde a contagem antes.
**Aprovação humana antes do merge:** **sim** (deleção de dado e cron em produção).
**Como verificar:** depois do primeiro ciclo, `pg_total_relation_size` das duas tabelas cai e a contagem bate
com o prazo.

## Etapa 224 — Tirar `analise-prs/` do repositório
**Onda 6 · Média · Infraestrutura** · Achados: A-049
> **Revalidado em 01/12/2026:** continua valendo pelo custo (45 MB versionados inflando clone e cache); o
> commit `51918129` já tirou 1.029 arquivos. Ver A-049.

**Problema hoje:** `analise-prs/` tem **3.663 arquivos e 65 MB** versionados — código de outras branches
commitado no repositório. Infla clone, cache de CI e a varredura do CodeQL, onde **9 dos 10 alertas altos
abertos** vêm de lá.
**Causa raiz:** material de análise de PRs antigas commitado em vez de ficar fora do repositório.
**Caminho recomendado:** confirme com o dono que o conteúdo não é necessário (é cópia de branches que existem
no Git). Então remova a pasta e acrescente ao `.gitignore`. **Importante:** remover no `HEAD` não reduz o
tamanho do histórico — o clone continua baixando os 65 MB. Se o dono quiser o ganho de clone, isso exige
reescrita de histórico, que é mudança de arquitetura e **não** deve ser feita por iniciativa do agente; ofereça
e deixe a decisão.
**Atalho tentador a evitar:** `git filter-repo` por conta própria — reescrever histórico de repositório público
com outros agentes trabalhando nele quebra todas as branches abertas.
**Arquivos:** `analise-prs/` (remoção), `.gitignore`, `.graphifyignore`.
**Não tocar / armadilhas:** verifique antes se algum script ou guarda lê de `analise-prs/`
(`grep -rn "analise-prs" scripts/ .github/`).
**Depende de:** — · **Libera:** 225
**Risco e reversão:** reverter = restaurar a pasta (ela continua no histórico).
**Aprovação humana antes do merge:** **sim** (remoção em massa de arquivos versionados).
**Como verificar:** `du -sh analise-prs` falha (pasta não existe) e `find . -type f | wc -l` cai ~3.663.

## Etapa 225 — Excluir `analise-prs/` da varredura do CodeQL
**Onda 6 · Média · CI** · Achados: A-049
> **Revalidado em 01/12/2026:** continua valendo como configuração, mas **deixou de ser urgente**: hoje o
> único alerta CodeQL aberto é o de produção — o soterramento descrito no achado acabou. Ver A-049.

**Problema hoje:** `.github/codeql/codeql-config.yml:9` não exclui a pasta; quem abre a aba de segurança vê
uma pilha de alertas de arquivo que não roda e desiste — o alerta real de um script de CI fica no meio do
ruído.
**Caminho recomendado:** acrescente `paths-ignore` para `analise-prs/`, `resgate-online/`, `analise/`,
`supabase-export/` e `inventario/` — confirme antes quais dessas pastas são material de análise e não código de
produção. Se a etapa 224 removeu a pasta, esta etapa ainda vale para as outras.
**Arquivos:** `.github/codeql/codeql-config.yml`.
**Não tocar / armadilhas:** não exclua `scripts/` — é lá que está o alerta real.
**Depende de:** 224 · **Libera:** 226
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** **sim** (mexe em CI de segurança).
**Como verificar:** o próximo run do CodeQL mostra a contagem de alertas altos caindo de 10 para ~1, e o alerta
de `scripts/` continua lá.

## Etapa 226 — Resolver o alerta real de segurança do CodeQL e revisar a frequência
**Onda 6 · Média · Segurança** · Achados: A-049, A-051
> **Revalidado em 01/12/2026:** o alerta real já é o único aberto; a parte "desenterrar o alerta real" está
> resolvida. Reduza à resolução do alerta e à frequência. Ver A-049.

**Problema hoje:** há um alerta alto num script de CI, aberto há mais de uma semana, escondido pelo ruído.
**Caminho recomendado:** com a 225 feita, abra o alerta restante
(`github_list_code_scanning_alerts`), leia o trecho e corrija a causa. Se for falso positivo, marque como tal
**com justificativa**, não ignore. **Na mesma PR, trate A-051:** `.github/workflows/codeql.yml:17` roda a
varredura **1×/dia na `main`** e o alerta não chega a nenhuma issue — ou seja, falha detectável fica em
produção por até um dia e depois dorme na aba de segurança. Com o ruído removido pela 225, passe a rodar
também em PR (o custo cai muito sem os 65 MB) e ligue a abertura de issue para alerta novo de severidade alta,
no mesmo formato de `notifica-falha-main.yml`. Corrija também o comentário de `:68`, que afirma falsamente que
o check é obrigatório (ver A-111).
**Arquivos:** o que o alerta apontar (em `scripts/`).
**Não tocar / armadilhas:** não dispense alerta sem justificativa escrita.
**Depende de:** 225 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** o alerta fecha, ou fica dispensado com justificativa registrada.

## Etapa 227 — Medir o tamanho do pacote do front e estabelecer o orçamento
**Onda 6 · Baixa · Performance** · Achados: A-078
**Problema hoje:** existe `performance-budget.json` no repositório, e esta auditoria **não mediu** se ele é
respeitado nem se algum job o verifica.
**Causa raiz:** não verificado.
**Caminho recomendado:** rode `bun run build` e compare com `performance-budget.json`; descubra se algum
workflow checa. Se não checar, isso é um item para a onda 8 (etapa 271). Entregue a medição.
**Arquivos:** nenhum (medição).
**Não tocar / armadilhas:** o build de produção precisa das variáveis `VITE_*`; use o mesmo modo do CI.
**Depende de:** — · **Libera:** 271
**Risco e reversão:** nenhum.
**Aprovação humana antes do merge:** não
**Como verificar:** os números do build contra o orçamento, no progresso.

## Etapa 228 — Remover as cinco tabelas residuais de migration
**Onda 6 · Baixa · Banco** · Achados: A-073
> **Revalidado em 01/12/2026:** **deixou de ser um `DROP` trivial:** `_zapp_fn_before` acumulou **354
> linhas** (é a tabela sem PK e com RLS ligada sem policy) e há 13 linhas nas outras três. Inspecione o
> conteúdo e descubra quem escreve em `_zapp_fn_before` antes de apagar. Ver A-073.

**Problema hoje:** `_zapp_fn_before` (sem chave primária, RLS ligada sem policy), `_zapp_mig133_log`,
`_rb_message_reactions_contato_20261007001008`, `_rb_message_reactions_one_per_agent_20261107121000` e
`team_chat_media_acl_r2_db_020_rb` — **todas com 0 linhas**. São ruído permanente nos lints e no inventário, e
cada agente que audita gasta tempo decidindo se pode mexer.
**Causa raiz:** tabelas de apoio a rollback de migration, nunca removidas.
**Caminho recomendado:** confirme as 0 linhas no momento da remoção, confirme que nenhuma função/view as
referencia, e remova em uma migration só, nomeada de forma a deixar claro que é limpeza de resíduo.
**Atalho tentador a evitar:** ligar policy nelas para calar o lint — mantém o ruído e cria policy para nada.
**Arquivos:** nova migration.
**Não tocar / armadilhas:** `_rb_*` são backups de rollback de reação; se as etapas 111/119 ainda não
estiverem concluídas, espere.
**Depende de:** 119 · **Libera:** —
**Risco e reversão:** tabelas vazias; reverter = recriar (sem dado a perder).
**Aprovação humana antes do merge:** **sim** (DDL em produção).
**Como verificar:** `select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname like '\\_%'`
→ 0; e os lints correspondentes desaparecem.

## Etapa 229 — Medir as consultas mais custosas do banco
**Onda 6 · Média · Banco** · Achados: A-078
**Problema hoje:** esta auditoria confirmou que **não há** tabela grande com mais varredura sequencial que
busca por índice, mas não mediu tempo de consulta — `pg_stat_statements` não foi consultado.
**Causa raiz:** não verificado.
**Caminho recomendado:** verifique se `pg_stat_statements` está habilitado (as 8 extensões do banco estão em
`docs/contexto/supabase/extensions.md`); se estiver, levante as 20 consultas mais custosas por tempo total e
por chamadas. Entregue a lista com a tela/edge de origem identificada. Isso dá a base para as etapas 230 e 231
e para fechar a dívida de performance com dado, não com impressão.
**Arquivos:** nenhum (medição).
**Não tocar / armadilhas:** `pg_stat_statements` pode estar sem dado se foi reiniciado; registre a janela.
**Depende de:** 219 · **Libera:** 230, 231
**Risco e reversão:** nenhum.
**Aprovação humana antes do merge:** não
**Como verificar:** a lista das 20, com origem, no progresso.

## Etapa 230 — Corrigir a consulta mais custosa identificada
**Onda 6 · Média · Banco/Hooks** · Achados: A-078
**Problema hoje:** a definir pela 229.
**Caminho recomendado:** uma etapa, uma consulta. Use `EXPLAIN (ANALYZE, BUFFERS)` antes e depois e registre os
dois planos. Prefira índice ou reescrita de consulta a mudança de schema.
**Arquivos:** os que a 229 apontar.
**Não tocar / armadilhas:** se a consulta vier de policy de RLS, qualquer mudança afeta autorização — trate com
o cuidado da etapa 193.
**Depende de:** 229 · **Libera:** —
**Risco e reversão:** médio se envolver policy.
**Aprovação humana antes do merge:** **sim** se envolver DDL ou policy; não, se for só consulta no front.
**Como verificar:** os dois planos no progresso, com a diferença de tempo.

## Etapa 231 — Corrigir a segunda consulta mais custosa identificada
**Onda 6 · Média · Banco/Hooks** · Achados: A-078
**Problema hoje:** a definir pela 229.
**Caminho recomendado:** igual à 230.
**Arquivos:** os que a 229 apontar.
**Não tocar / armadilhas:** idem.
**Depende de:** 230 · **Libera:** —
**Risco e reversão:** idem.
**Aprovação humana antes do merge:** idem 230.
**Como verificar:** idem 230.

---

# Onda 7 — Experiência de uso e consistência (232–263)

> Nota de honestidade: esta onda é a menor em achados próprios. A auditoria **não** encontrou uma lista longa
> de defeitos de acabamento — encontrou um punhado de itens concretos (abaixo) e um padrão transversal
> (confundir "carregando", "erro" e "vazio") que as ondas 2 e 5 já atacam nos fluxos críticos. As etapas aqui
> fecham os itens concretos e estendem o padrão ao resto do sistema, por módulo, com medição antes de mexer.

## Etapa 232 — Mostrar a seção "Avançado" no menu de computador
**Onda 7 · Baixa · Interface** · Achados: A-100
**Problema hoje:** `src/components/layout/Sidebar.tsx:81` nunca renderiza a seção "Avançado" — **9 telas de
administração só existem pelo Ctrl+K**. No celular elas aparecem.
**Causa raiz:** o menu de computador filtra o grupo `advanced` e o do celular não.
**Caminho recomendado:** inclua o grupo no menu de computador respeitando o filtro de papel que
`NavigationService.filterNavItems` já aplica — a fonte de verdade dos itens é
`src/services/navigation.service.ts` (53 itens: 10 principais + 34 em 6 grupos + 9 avançados). Mantenha a
seção recolhida por padrão, para não crescer o menu de todo mundo.
**Atalho tentador a evitar:** acrescentar os 9 itens à mão no `Sidebar` — eles já existem no metadata; duplicar
cria a terceira lista de menu.
**Arquivos:** `src/components/layout/Sidebar.tsx`, `src/components/layout/sidebarNavConfig.ts`.
**Não tocar / armadilhas:** o menu do celular (`MobileDrawerMenu.tsx`) já mostra; não mexa nele.
**Depende de:** — · **Libera:** 233
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** teste de componente com papel `admin` → os 9 itens aparecem; com `agent` → nenhum deles.

## Etapa 233 — Teste de paridade entre o menu de computador e o do celular
**Onda 7 · Baixa · Testes** · Achados: A-100
**Problema hoje:** as duas listas divergiram em silêncio e ninguém percebeu.
**Caminho recomendado:** teste que, para cada papel, compare o conjunto de itens visíveis nas duas montagens e
afirme que são iguais (ou que a diferença é declarada explicitamente numa lista de exceção).
**Arquivos:** teste novo em `src/components/layout/__tests__/`.
**Não tocar / armadilhas:** a barra inferior do celular tem 5 itens fixos; declare-a como exceção.
**Depende de:** 232 · **Libera:** —
**Risco e reversão:** nenhum.
**Aprovação humana antes do merge:** não
**Como verificar:** `npx vitest run` no teste novo; ele falha ao esconder um item de um lado só.

## Etapa 234 — Tornar alcançáveis (ou remover) os estados de tela sem caminho
**Onda 7 · Baixa · Interface** · Achados: A-101
**Problema hoje:** `src/pages/ViewRouter.tsx:90` — ids de vista fora do menu nunca chegam à própria tela, então
o aviso de "API desativada" e o estado "Em construção" são **inalcançáveis**. Dos 55 ids do `VIEW_MAP`, dois
não têm item de menu (`public-api`, `talkx-kit`).
**Causa raiz:** o bloqueio por papel acontece antes de a vista decidir o próprio estado.
**Caminho recomendado:** para `public-api`: se a tela deve existir, dê-lhe item de menu com o papel certo; se
não, remova o id do `VIEW_MAP`. Para `talkx-kit`: ela é a prancha de desenvolvimento, com trava própria
(`src/components/talkx/kit/forcedState.ts`) — **está correto** que não tenha menu; documente isso em vez de
"consertar". Remova os estados que ficarem comprovadamente inalcançáveis.
**Atalho tentador a evitar:** criar item de menu para a prancha de desenvolvimento.
**Arquivos:** `src/pages/ViewRouter.tsx`, `src/services/navigation.service.ts`.
**Não tocar / armadilhas:** não remova a trava da prancha.
**Depende de:** — · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** o diff entre `VIEW_MAP` e os itens de menu fica vazio ou documentado (o script dessa
comparação já foi usado nesta auditoria e pode virar guarda — ver etapa 272).

## Etapa 235 — Ligar ou remover a barra de progresso de navegação
**Onda 7 · Baixa · Interface** · Achados: A-101
**Problema hoje:** `src/pages/Index.tsx:127` passa `loading` fixo em `false` para o shell, então a
`RouteLoadingBar` do `AppShell` é interface morta.
**Caminho recomendado:** ligue ao estado real de transição de vista (há `useNavigationHistory` e as vistas são
`lazy`, então existe um momento de carregamento de verdade) ou remova a barra. Prefira ligar: a troca de vista
carrega um pacote e hoje o usuário não tem sinal nenhum.
**Arquivos:** `src/pages/Index.tsx`, `src/components/layout/AppShell.tsx`.
**Não tocar / armadilhas:** não transforme a barra em indicador de consulta de dado; ela é de navegação.
**Depende de:** — · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** trocar de vista mostra a barra; teste de componente com `loading` verdadeiro afirma a
presença.

## Etapa 236 — Fazer o atalho da tela de acesso negado funcionar
**Onda 7 · Baixa · Interface** · Achados: A-101
**Problema hoje:** `src/pages/AccessDenied.tsx:38` diz "Pressione Esc para ir ao início" e **não há** ouvinte
de teclado.
**Caminho recomendado:** acrescente o ouvinte (com remoção no cleanup) ou remova a frase. Ligar é melhor: a
tela é um beco sem saída.
**Arquivos:** `src/pages/AccessDenied.tsx`.
**Não tocar / armadilhas:** —
**Depende de:** — · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** teste de componente disparando `keydown` `Escape` → navegação chamada.

## Etapa 237 — Medir os estados de carregando, erro e vazio por módulo
**Onda 7 · Média · Investigação** · Achados: A-001, A-003, A-004
**Problema hoje:** o padrão "erro tratado como vazio" ou "carregando tratado como sem permissão" foi confirmado
em quatro lugares (`ViewRouter`, `ProtectedRoute`, `useQueuesComparison`, `useFeatureFlag`). **Não foi medido**
quantos dos 149 módulos têm o problema.
**Causa raiz:** o padrão correto existe no repositório e não é garantido.
**Caminho recomendado:** para cada módulo com tela de lista ou painel, verifique se há três ramos distintos
(carregando, erro com ação, vazio explicativo). Entregue a planilha por módulo; as etapas 238–247 corrigem por
grupo. **Atalho tentador a evitar:** corrigir enquanto mede — a medição é o que torna o resto proporcional.
**Arquivos:** nenhum.
**Não tocar / armadilhas:** não conte como defeito o vazio que é legítimo e explicativo.
**Depende de:** — · **Libera:** 238, 239, 240, 241, 242, 243, 244, 245, 246, 247
**Risco e reversão:** nenhum.
**Aprovação humana antes do merge:** não
**Como verificar:** a planilha módulo × três ramos, no progresso, com o total que falta.

## Etapa 238 — Corrigir os três ramos no módulo de contatos
**Onda 7 · Média · Interface** · Achados: A-003
**Problema hoje:** o que a 237 apontar em `src/components/contacts/` (53 arquivos).
**Caminho recomendado:** siga o componente de estado vazio que o repositório já padronizou
(`src/components/ui/EmptyState.tsx`, depois da etapa 166) e o padrão de erro com "tentar de novo" que
`ProtectedRoute.tsx:251-266` usa.
**Arquivos:** os do módulo que faltarem ramo.
**Não tocar / armadilhas:** a lista de contatos é paginada; não mexa na paginação.
**Depende de:** 237, 166 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** teste por tela corrigida, nos três estados.

## Etapa 239 — Corrigir os três ramos no módulo de caixa de entrada
**Onda 7 · Média · Interface** · Achados: A-003, A-007
**Problema hoje:** o que a 237 apontar em `src/components/inbox/` (267 arquivos — o maior módulo).
**Caminho recomendado:** igual à 238. Inclua aqui o estado vazio que distingue "não há conversa" de "você não
está em fila nenhuma" (etapa 070 trata do caso real; aqui é a mensagem).
**Arquivos:** os do módulo.
**Não tocar / armadilhas:** a lista é virtualizada; estado vazio não pode quebrar o cálculo de altura.
**Depende de:** 237 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** teste por tela, nos três estados.

## Etapa 240 — Corrigir os três ramos no módulo de conexões
**Onda 7 · Baixa · Interface** · Achados: A-003, A-057
**Problema hoje:** o que a 237 apontar em `src/components/connections/` (15 arquivos). Inclui o aviso de
credencial inválida da etapa 181.
**Caminho recomendado:** igual à 238.
**Arquivos:** os do módulo.
**Não tocar / armadilhas:** `NumberReputationMonitor` tem guarda deliberada (esconde-se sem dado) e **aviso
próprio de erro** — não a trate como defeito.
**Depende de:** 237, 181 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** teste por tela.

## Etapa 241 — Corrigir os três ramos nos painéis de filas e SLA
**Onda 7 · Baixa · Interface** · Achados: A-003
**Problema hoje:** o que a 237 apontar em `src/components/queues/` e nas telas de SLA. O caso confirmado é
`useQueuesComparison.ts:150` (etapa 081).
**Caminho recomendado:** igual à 238.
**Arquivos:** os do módulo.
**Não tocar / armadilhas:** —
**Depende de:** 237, 081 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** teste por tela.

## Etapa 242 — Corrigir os três ramos no módulo de campanhas (Talk X)
**Onda 7 · Baixa · Interface** · Achados: A-003, A-085
> **Revalidado em 01/12/2026:** **escopo reduzido.** Já fecharam: bucket `talkx-media` (criado em 30/11, com
> 4 policies em `storage.objects`), as colunas `interactive`/`media_url` e o upload real no wizard. Sobram
> três: (1) `TalkXTemplateEditor.tsx:682` ainda é URL digitada, sem upload; (2)
> `talkx_templates.interactive` existe no banco e nenhum código escreve nela — coluna morta; (3) cabeçalhos
> obsoletos em `TalkXMediaDropzone`. Ver A-085.

**Problema hoje:** o que a 237 apontar em `src/components/talkx/` (105 arquivos).
**Caminho recomendado:** igual à 238. O Talk X tem kit de estados próprio
(`src/components/talkx/kit/`) — use-o em vez do genérico, para não criar um terceiro padrão.
**Arquivos:** os do módulo.
**Não tocar / armadilhas:** não mexa nos diálogos de confirmação; as regras do dono são específicas sobre
quais pedem confirmação e quais não. **E não monte `TalkXMediaDropzone` nem `TalkXInteractiveEditor`** (A-085):
os próprios arquivos declaram que esperam a trilha de banco (bucket `talkx-media` e coluna `interactive`, que
não existem) — é dívida planejada e sinalizada, não estado vazio para corrigir.
**Depende de:** 237 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** teste por tela.

## Etapa 243 — Corrigir os três ramos no módulo de administração
**Onda 7 · Baixa · Interface** · Achados: A-001, A-003
**Problema hoje:** o que a 237 apontar em `src/components/admin/` (25 arquivos) e nas duas páginas de
`/admin/*`.
**Caminho recomendado:** igual à 238.
**Arquivos:** os do módulo.
**Não tocar / armadilhas:** —
**Depende de:** 237 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** teste por tela.

## Etapa 244 — Corrigir os três ramos no módulo de relatórios e painel inicial
**Onda 7 · Baixa · Interface** · Achados: A-003
**Problema hoje:** o que a 237 apontar em `src/components/reports/` e `src/components/dashboard/`
(74 arquivos).
**Caminho recomendado:** igual à 238.
**Arquivos:** os dos módulos.
**Não tocar / armadilhas:** o painel inicial tem contagens que a etapa 072 vai filtrar (fixtures); coordene.
**Depende de:** 237, 072 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** teste por tela.

## Etapa 245 — Corrigir os três ramos no chat interno
**Onda 7 · Baixa · Interface** · Achados: A-003
**Problema hoje:** o que a 237 apontar em `src/components/team-chat/` (27 arquivos), incluindo os quatro
recursos ligados nas etapas 144–147.
**Caminho recomendado:** igual à 238.
**Arquivos:** os do módulo.
**Não tocar / armadilhas:** —
**Depende de:** 237, 148 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** teste por tela.

## Etapa 246 — Corrigir os três ramos nos módulos de monitoramento e segurança
**Onda 7 · Baixa · Interface** · Achados: A-003
**Problema hoje:** o que a 237 apontar em `src/components/monitoring/` (23) e `src/components/security/` (23).
**Caminho recomendado:** igual à 238. Inclui a seção nova da etapa 054.
**Arquivos:** os dos módulos.
**Não tocar / armadilhas:** —
**Depende de:** 237, 054 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** teste por tela.

## Etapa 247 — Corrigir os três ramos nos módulos restantes
**Onda 7 · Baixa · Interface** · Achados: A-003
**Problema hoje:** o que sobrar da planilha da 237.
**Caminho recomendado:** igual à 238, em lotes por módulo.
**Arquivos:** os que sobrarem.
**Não tocar / armadilhas:** —
**Depende de:** 237 · **Libera:** 248
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** a planilha da 237 fecha em 100%.

## Etapa 248 — Guarda que exige os três ramos em tela de lista
**Onda 7 · Baixa · CI** · Achados: A-003
**Problema hoje:** o padrão volta se nada o exigir.
**Caminho recomendado:** teste de convenção que, para cada componente que usa `useQuery` e renderiza lista,
afirme a existência dos três ramos. É difícil de fazer por análise estática — a alternativa honesta é exigir
teste dos três estados por tela nova, verificado por uma guarda que cruze componentes de lista com arquivos de
teste. Se a complexidade não se justificar, **documente a convenção** em
`docs/agentes/mapa-repo.md` e feche a etapa assim, dizendo isso.
**Arquivos:** nova guarda em `scripts/ci/` ou `docs/agentes/mapa-repo.md`.
**Não tocar / armadilhas:** não crie guarda que reprove sem conseguir explicar o que falta.
**Depende de:** 247 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** **sim** se virar guarda de CI; não, se virar documentação.
**Como verificar:** a guarda reprova um componente proposital sem ramo de erro; ou o documento registra a
convenção.

## Etapa 249 — Medir a cobertura real de acessibilidade
**Onda 7 · Baixa · Investigação** · Achados: A-101
**Problema hoje:** o repositório tem `@axe-core/react` e `vitest-axe` instalados e
`docs/PRONTO_PRODUCAO.md` registra que o fluxo de administração de usuários "não tem E2E funcional (só
acessibilidade)". Ou seja: existe ferramenta e existe alguma cobertura — **esta auditoria não mediu quanta**.
**Causa raiz:** não verificado.
**Caminho recomendado:** levante quantos testes usam `vitest-axe` e sobre quais telas, e rode-os. Entregue a
lista de telas cobertas e descobertas. Sem essa medição, qualquer etapa de acessibilidade é chute.
**Arquivos:** nenhum.
**Não tocar / armadilhas:** não acrescente teste de acessibilidade antes de saber o que já existe.
**Depende de:** — · **Libera:** 250, 251
**Risco e reversão:** nenhum.
**Aprovação humana antes do merge:** não
**Como verificar:** `grep -rln "vitest-axe\|toHaveNoViolations" src/ | wc -l` e a lista de telas, no progresso.

## Etapa 250 — Cobrir com acessibilidade as telas dos fluxos críticos
**Onda 7 · Baixa · Testes** · Achados: A-101
**Problema hoje:** as telas que a 249 mostrar descobertas, entre as dos 9 fluxos críticos de
`docs/PRONTO_PRODUCAO.md`.
**Caminho recomendado:** acrescente teste `vitest-axe` por tela, no formato dos que já existem. Comece pela
caixa de entrada e pelo chat, que são onde o atendente passa o dia.
**Arquivos:** testes novos.
**Não tocar / armadilhas:** violação de contraste em tema escuro é achado separado; registre, não conserte aqui.
**Depende de:** 249 · **Libera:** 251
**Risco e reversão:** nenhum.
**Aprovação humana antes do merge:** não
**Como verificar:** `npx vitest run` nos testes novos, sem violações.

## Etapa 251 — Corrigir as violações de acessibilidade que os testes novos apontarem
**Onda 7 · Baixa · Interface** · Achados: A-101
**Problema hoje:** o que a 250 encontrar.
**Caminho recomendado:** corrija por tela, começando pelas violações que impedem uso por teclado — o sistema é
usado o dia inteiro por atendente, e teclado é mais rápido que mouse. `ProtectedRoute` já usa
`role="status"`, `aria-busy` e `aria-live` na tela de verificação; é o padrão a seguir.
**Arquivos:** os que os testes apontarem.
**Não tocar / armadilhas:** não troque componente do Radix por elemento próprio para "resolver" — o Radix já é
acessível; o defeito costuma estar no rótulo.
**Depende de:** 250 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** os testes da 250 passam sem violações.

## Etapa 252 — Uniformizar o verbo de exclusão em toda a interface
**Onda 7 · Baixa · Interface** · Achados: A-020
**Problema hoje:** a etapa 006 corrige o texto na tela de contatos, mas o verbo "excluir" para operação que
**oculta** aparece em outros lugares (exclusão em lote, exclusão de campanha, exclusão de playbook).
**Causa raiz:** o verbo foi escolhido por tela.
**Caminho recomendado:** levante onde o sistema diz "excluir"/"remover" e, para cada caso, confirme no banco se
a operação é física ou lógica. Onde for lógica, use o verbo honesto ("ocultar", "arquivar", "remover da lista")
e diga o que acontece com o histórico. Entregue a lista e corrija em lote.
**Atalho tentador a evitar:** trocar todos os "excluir" por "ocultar" sem conferir — algumas exclusões **são**
físicas.
**Arquivos:** os que a varredura apontar.
**Não tocar / armadilhas:** não mude o comportamento, só o texto.
**Depende de:** 006 · **Libera:** —
**Risco e reversão:** nenhum além de texto.
**Aprovação humana antes do merge:** não
**Como verificar:** a lista com verbo × operação real, no progresso.

## Etapa 253 — Conferir os diálogos de confirmação contra as regras do dono
**Onda 7 · Baixa · Interface** · Achados: A-104
**Problema hoje:** as regras do dono são explícitas sobre **quais** ações pedem confirmação: no Talk X, o
primeiro disparo pede ("Confirmar disparo?"), pausar pede (motivo opcional), cancelar pede (irreversível) e
**retomar não pede** (um clique, decisão de 2026-11-13); no Multiplix, retomar não pede e iniciar pede. Esta
auditoria confirmou o caminho de retomar (`useTalkXLifecycle.tsx:331`,
`useCampaignRowActions.tsx:152`, `MultiplixMonitor.tsx:442-444`), mas **não** varreu as outras ações do
sistema.
**Causa raiz:** a regra é por ação e vive em um documento.
**Caminho recomendado:** liste todas as ações destrutivas ou irreversíveis da interface e confronte com as
regras; onde a regra não disser nada, use o critério "irreversível pede, reversível não pede" e **registre a
decisão nas regras**, para a próxima auditoria não reabrir.
**Arquivos:** os que divergirem; `docs/contexto/regras/manual/regras.md`.
**Não tocar / armadilhas:** **não** acrescente confirmação onde o dono decidiu que não tem.
**Depende de:** — · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** **sim** (muda interação decidida pelo dono).
**Como verificar:** a tabela ação × confirmação × regra, no progresso.

## Etapa 254 — Conferir o retorno visual de toda ação que grava
**Onda 7 · Baixa · Interface** · Achados: A-003
**Problema hoje:** o padrão de erro engolido (A-003) tem um parente: ação que grava e não dá retorno. Não foi
medido.
**Caminho recomendado:** para cada mutação levantada na etapa 199, confirme que há retorno de sucesso **e** de
erro visível (o repositório usa `sonner` para isso). Corrija as que faltarem.
**Arquivos:** os que a varredura apontar.
**Não tocar / armadilhas:** não acrescente aviso em ação de alta frequência (enviar mensagem já tem retorno
pelo próprio balão).
**Depende de:** 199 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** teste por mutação corrigida: sucesso e erro produzem retorno.

## Etapa 255 — Medir o comportamento das telas principais em largura de celular
**Onda 7 · Baixa · Investigação** · Achados: A-101
**Problema hoje:** existe shell próprio de celular (`src/components/mobile/`, 9 arquivos) e esta auditoria
**não** navegou em navegador real (o MCP de navegador caiu nesta sessão) — nenhuma afirmação sobre quebra em
celular foi verificada.
**Causa raiz:** não verificado.
**Caminho recomendado:** com Playwright (que está instalado no ambiente), tire captura das telas dos fluxos
críticos em largura de celular e de computador, e liste o que quebra. Entregue a lista com as capturas.
**Atalho tentador a evitar:** corrigir pelo que "parece" quebrar no código; meça.
**Arquivos:** nenhum (medição); capturas como artefato.
**Não tocar / armadilhas:** use ambiente de preview, não produção, para não gerar sessão e dado.
**Depende de:** 050 · **Libera:** 256, 257
**Risco e reversão:** nenhum.
**Aprovação humana antes do merge:** não
**Como verificar:** a lista com captura por tela, no progresso.

## Etapa 256 — Corrigir as quebras de celular dos fluxos críticos
**Onda 7 · Baixa · Interface** · Achados: A-101
**Problema hoje:** o que a 255 encontrar na caixa de entrada, no chat e em contatos.
**Caminho recomendado:** corrija por tela, usando os pontos de quebra que o Tailwind já define no projeto; não
crie novos.
**Arquivos:** os que a 255 apontar.
**Não tocar / armadilhas:** o shell de celular tem barra inferior de 5 itens fixos; não a altere sem a etapa
233.
**Depende de:** 255 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** nova captura da mesma tela, sem a quebra.

## Etapa 257 — Corrigir as quebras de celular das telas restantes
**Onda 7 · Baixa · Interface** · Achados: A-101
**Problema hoje:** o restante da lista da 255.
**Caminho recomendado:** igual à 256, em lotes por módulo.
**Arquivos:** os que sobrarem.
**Não tocar / armadilhas:** —
**Depende de:** 256 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** idem 256.

## Etapa 258 — Dar à tela de privacidade o texto e o prazo corretos
**Onda 7 · Média · Interface** · Achados: A-103
**Problema hoje:** `src/components/compliance/LGPDComplianceView.tsx` promete "um administrador irá processar em
até **30 dias**" (`:49`) — a decisão do dono e a LGPD falam em **15**; e lista "Eliminação" como
`available: true` (`:87`) quando a eliminação não existia.
**Causa raiz:** texto escrito antes da regra e nunca reconciliado.
**Caminho recomendado:** depois das etapas 030 e 031, ajuste o prazo para 15 dias, mantenha "Eliminação" como
disponível (agora é verdade) e marque corretamente "Portabilidade" — que está `available: false` e continua
sem implementação. Diga ao usuário onde acompanhar o pedido.
**Arquivos:** `src/components/compliance/LGPDComplianceView.tsx`.
**Não tocar / armadilhas:** não marque como disponível o que não existe; foi o que criou o problema.
**Depende de:** 031 · **Libera:** 259
**Risco e reversão:** nenhum além de texto.
**Aprovação humana antes do merge:** **sim** (texto com efeito legal).
**Como verificar:** a tela mostra 15 dias e o estado real de cada direito.

## Etapa 259 — Levar ao dono a decisão sobre portabilidade de dados
**Onda 7 · Baixa · Operação** · Achados: A-103
**Problema hoje:** a tela marca "Portabilidade" como indisponível
(`src/components/compliance/LGPDComplianceView.tsx:86`) — é honesto, mas é obrigação da LGPD (art. 18, V).
**Caminho recomendado:** pergunte ao dono se quer construir a exportação. Se sim, é projeto (fora deste plano);
se não, registre a decisão e o risco nas regras, para não reaparecer como achado.
**Arquivos:** `docs/contexto/regras/manual/regras.md`.
**Não tocar / armadilhas:** —
**Depende de:** 258 · **Libera:** —
**Risco e reversão:** —
**Aprovação humana antes do merge:** **sim** (decisão de negócio e risco legal).
**Como verificar:** decisão registrada.

## Etapa 260 — Padronizar o formato de resposta das edge functions
**Onda 7 · Baixa · Backend** · Achados: A-032
**Problema hoje:** a varredura das 93 edges apontou formatos diferentes de erro entre funções. Há helpers
(`errorResponse`, `jsonResponse`) usados por parte delas; não foi medido quantas fogem do padrão.
**Causa raiz:** helpers criados depois de várias funções.
**Caminho recomendado:** levante quais edges **não** usam os helpers e padronize-as, em lotes de 5 por PR. O
contrato de resposta é verificado pelo job `edge-contracts` do CI — estenda-o para exigir o formato, o que
impede regressão.
**Atalho tentador a evitar:** mudar o formato do helper — você quebra todos os consumidores do front de uma vez.
**Arquivos:** as edges fora do padrão; teste de contrato.
**Não tocar / armadilhas:** o front trata erro por formato em vários lugares; mude a edge, não o front.
**Depende de:** — · **Libera:** —
**Risco e reversão:** médio por lote.
**Aprovação humana antes do merge:** não
**Como verificar:** `npx vitest run` nos testes de contrato; e uma chamada com erro em cada edge alterada
devolve o formato padrão.

## Etapa 261 — Uniformizar a mensagem de erro de autorização
**Onda 7 · Baixa · Backend** · Achados: A-019, A-036
**Problema hoje:** o banco já é cuidadoso em não dar oráculo (`reopen_conversation` e `transfer_conversation`
devolvem a mesma mensagem para "não existe" e "sem permissão"). Não foi medido se as edges fazem o mesmo.
**Caminho recomendado:** levante as mensagens de erro de autorização das 93 edges e padronize para não
distinguir "não existe" de "sem permissão" em recurso de outro usuário — é o padrão que o banco já usa.
**Arquivos:** as edges fora do padrão.
**Não tocar / armadilhas:** não uniformize erro de **validação** (campo faltando) com erro de autorização; o
usuário precisa saber o que corrigir no primeiro caso.
**Depende de:** 260 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** por edge, chamada sem permissão e chamada para recurso inexistente devolvem a mesma
resposta.

## Etapa 262 — Revisar os textos em português do sistema
**Onda 7 · Baixa · Interface** · Achados: A-105
**Problema hoje:** o projeto tem `i18next` e `react-i18next` instalados e esta auditoria **não** mediu se há
texto fora do padrão de idioma ou de tom. O que foi confirmado é conteúdo **falso** na vitrine de
funcionalidades (etapa 169) e verbo errado na exclusão (etapa 252).
**Caminho recomendado:** depois das etapas 169 e 252, faça uma passada de consistência de tom nas telas dos
fluxos críticos: mesma palavra para a mesma coisa (conversa × atendimento × ticket; atendente × agente ×
operador). Entregue o glossário e aplique.
**Atalho tentador a evitar:** reescrever textos por gosto; o alvo é **uma palavra por conceito**.
**Arquivos:** os das telas críticas; glossário em `docs/agentes/`.
**Não tocar / armadilhas:** não mexa em texto que a suíte E2E usa como seletor sem atualizar o teste.
**Depende de:** 169, 252 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** o glossário no repositório e as telas críticas usando os termos dele.

## Etapa 263 — Fechar a onda 7 com a planilha de estados preenchida
**Onda 7 · Baixa · Documentação** · Achados: A-001, A-003
**Problema hoje:** a onda só termina quando a medição da etapa 237 estiver zerada e o padrão estiver escrito.
**Caminho recomendado:** registre em `docs/agentes/mapa-repo.md` a convenção dos três ramos, com o arquivo de
referência de cada um (carregando, erro com ação, vazio explicativo), e marque a planilha como fechada.
**Arquivos:** `docs/agentes/mapa-repo.md`.
**Não tocar / armadilhas:** —
**Depende de:** 247, 248 · **Libera:** —
**Risco e reversão:** nenhum.
**Aprovação humana antes do merge:** não
**Como verificar:** a convenção documentada com os três arquivos de referência citados.

---

# Onda 8 — Higiene: código morto, CI, observabilidade (264–300)

## Etapa 264 — Corrigir os cinco falsos positivos de "edge órfã" no `ESTADO.md`
**Onda 8 · Alta · Documentação** · Achados: A-108
> **Revalidado em 01/12/2026:** são **3** falsos positivos, não 5: `gmail-send` e `gmail-sync` saíram das
> órfãs pelo commit `06d10c80` (#3365). Valem `copilot-live`, `talkx-scheduler` e `talkx-storage-purge`
> (`ESTADO.md:67/119/121` e `:141/153/154`). As linhas citadas no achado (140,143,144,154,155) **não
> correspondem mais** ao arquivo. Ver A-108.

**Problema hoje:** `ESTADO.md:140,143,144,154,155` marca como órfãs cinco edges que **têm chamador** — entre
elas **`gmail-send` e `gmail-sync`**, que sustentam a caixa de e-mail inteira (**3.427 e-mails e 2.460
conversas** medidos em produção). `ESTADO.md` é o inventário que o dono e os agentes usam para decidir o que é
código morto; apagar ou parar de publicar essas duas derruba o e-mail.
**Causa raiz:** a guarda `scripts/ci/docs-estado-registry-convention.unit.mjs:62` não reconhece a forma de
chamada usada por esses chamadores (o repositório tem PRs abertas justamente sobre `invokeEdge` com genérico —
#3322 e #3309).
**Caminho recomendado:** **antes de escrever**, confira as PRs #3322 e #3309: elas tocam exatamente esta guarda.
Se alguma estiver pronta, o conserto pode já existir — nesse caso avise o dono e **não** abra PR por cima
(regra 3 do fluxo Git). Se não, corrija o reconhecimento de chamador na guarda para cobrir `invokeEdge` com
tipo genérico e qualquer outra forma que os cinco casos usem, e regenere a tabela.
**Atalho tentador a evitar:** editar o `ESTADO.md` à mão — a guarda recalcula e reprova; e o próximo agente
voltaria a ler a lista errada.
**Arquivos:** `scripts/ci/docs-estado-registry-convention.unit.mjs`, `ESTADO.md`.
**Não tocar / armadilhas:** **nunca** remova `gmail-send` nem `gmail-sync`. Esta etapa precisa estar concluída
**antes** da etapa 160 (remoção de edges órfãs).
**Depende de:** — · **Libera:** 160
**Risco e reversão:** baixo (documentação e guarda).
**Aprovação humana antes do merge:** **sim** (mexe em guarda de CI; e há PR aberta nos mesmos arquivos).
**Como verificar:** `node --test scripts/ci/docs-estado-registry-convention.unit.mjs` passa, e as cinco edges
saem do grupo E no `ESTADO.md`.

## Etapa 265 — Conferir o portão de lint do CI (já existe) e fechar o que sobrou
**Onda 8 · Média · CI** · Achados: A-047, A-114
> **Revalidado em 01/12/2026:** o portão **já existe e bloqueia**: job `🧵 Lint ratchet` (`ci.yml:211`) no
> `needs` do `ci-gate` (`:458`), reprovando em `:473` sem exceção para rascunho. Reduza esta etapa ao que
> sobrou. Ver A-047 e A-114.

**Problema hoje:** **esta etapa foi resolvida na `main` entre a auditoria e a publicação.** Medição de
01/12/2026 em `6f10751a`: existe o job **`lint-ratchet`** (`.github/workflows/ci.yml:211`), que roda
`node scripts/ci/lint-ratchet.mjs --base "${BASE_SHA:-HEAD^}"` (`:248`) e **está no `needs` do `ci-gate`**
(`:458`) — dívida nova de lint reprova o PR. O `--base` também resolveu A-114: o `pre-push` deixou de
reprovar commit que não tocou o arquivo violado.
**Causa raiz:** era a ausência do job; não é mais.
**Caminho recomendado:** **não reimplemente nada.** Esta etapa virou conferência: confirme os três pontos
acima no `ci.yml` atual, confirme que `.husky/pre-push` usa o mesmo `--base` (se não usar, alinhe — é o único
resíduo), e corrija o comentário de `.husky/pre-push`, que citava um job "Lint & TypeCheck" inexistente (se
ainda citar). Registre no progresso que o portão já existia, com as linhas medidas. **Atalho tentador a
evitar:** abrir PR acrescentando um job de lint — você criaria o segundo.
**Arquivos:** `.husky/pre-push` (só o comentário e, se preciso, o `--base`).
**Não tocar / armadilhas:** não mexa no job `lint-ratchet` nem no `ci-gate`; estão corretos.
**Depende de:** — · **Libera:** 267
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** **sim** se tocar o hook ou o CI; não, se for só conferência.
**Como verificar:** `grep -n 'lint-ratchet' .github/workflows/ci.yml` mostra o job e a entrada no `needs`; e
um PR com erro de lint novo proposital fica vermelho.

## Etapa 266 — Confirmar que o lint obrigatório está mesmo bloqueando
**Onda 8 · Baixa · CI** · Achados: A-047
> **Revalidado em 01/12/2026:** continua necessária e **não foi possível medir nesta sessão**:
> `branches/main/protection` responde 403 ao token disponível e `rules/branches/main` volta `[]`. Precisa de
> token com acesso a settings ou do dono. Ver A-047.

**Problema hoje:** **já resolvido na `main`** (ver etapa 265): `lint-ratchet` está no `needs` do `ci-gate`,
e `ci-gate` é contexto obrigatório na proteção da `main`. Falta a prova de que bloqueia de fato.
**Causa raiz:** —
**Caminho recomendado:** prove: abra uma branch com uma violação de lint nova e proposital, abra PR e
confirme que o `ci-gate` fica vermelho e o merge não é oferecido. Depois descarte a branch. É a única forma
de saber que o portão fecha, e não só que existe. **Atalho tentador a evitar:** confiar no `needs` sem
testar — foi assim que `codeql.yml:68` passou meses afirmando ser obrigatório sem ser.
**Arquivos:** nenhum (branch descartável).
**Não tocar / armadilhas:** não mergeie a branch de teste; apague-a.
**Depende de:** 265 · **Libera:** 189, 211, 267
**Risco e reversão:** nenhum.
**Aprovação humana antes do merge:** não (nada é mergeado)
**Como verificar:** o link do PR de teste, com `ci-gate` vermelho, colado no progresso.

## Etapa 267 — Reduzir o baseline de lint em lotes
**Onda 8 · Média · Qualidade** · Achados: A-047, A-114
> **Revalidado em 01/12/2026:** **continua valendo** — medido em 01/12: `baseline=538, atual=531, novas=0`.
> Acrescente ao escopo as **7 ocorrências do baseline que já não existem no código** (o próprio run avisa),
> que mantêm o baseline inflado. Ver A-047.

**Problema hoje:** **542 ocorrências em 319 arquivos**, todas de severidade de erro, nunca descem. A amostra
inspecionada é da regra própria `local/no-secret-compare` ("use `timingSafeStringEqual`"), que é exatamente o
tipo de erro que importa.
**Causa raiz:** ratchet sem campanha de redução.
**Caminho recomendado:** a violação de A-114 **já não bloqueia ninguém** (o `--base` do ratchet resolveu
isso), mas ela continua no baseline e vale como primeiro item por ser pequena e exemplar: mova o acesso ao
Supabase de `src/components/contacts/ContactKanbanView.tsx:11` para um hook em `src/hooks` ou um serviço em
`src/services`, que é exatamente o que a mensagem da regra manda — e é o padrão do repositório
(`src/services/contact.service.ts`). Depois disso, levante a distribuição por regra
(`python3 -c` sobre `scripts/ci/eslint-baseline.json`, campo `ruleId`) e ataque **por regra**, da mais
perigosa para a mais cosmética — `local/no-secret-compare`, depois as de hook
(`react-hooks/exhaustive-deps`), depois o resto. Um lote por PR, atualizando o baseline no mesmo commit.
**Atalho tentador a evitar:** `--fix` em massa no repositório inteiro: 319 arquivos num diff ninguém revisa, e
`--fix` de regra de hook muda comportamento.
**Arquivos:** os do lote; `scripts/ci/eslint-baseline.json`.
**Não tocar / armadilhas:** cada lote precisa de typecheck e suíte verdes; regra de hook pode alterar
comportamento de verdade.
**Depende de:** 266 · **Libera:** —
**Risco e reversão:** médio por lote.
**Aprovação humana antes do merge:** não
**Como verificar:** a contagem no baseline desce lote a lote; registre o número no progresso a cada PR.

## Etapa 268 — Levar ao dono a decisão sobre o perímetro de checks obrigatórios
**Onda 8 · Média · Operação** · Achados: A-044
> **Revalidado em 01/12/2026:** atualize o número antes de levar ao dono: o perímetro **já é 4 checks**, não
> 3 — entrou `Replay local das migrations`, e o `ci-gate` ganhou `lint-ratchet` no `needs`. A decisão de
> fundo não muda (Playwright e mutação do mapa seguem informativos; a suíte logada só roda pós-merge). Ver
> A-044.

**Problema hoje:** a proteção da `main` exige **três** contextos — `🏗️ Build`, `🔎 TypeCheck` e
`✅ CI Gate (required check)` — com `strict: true`, `enforce_admins: true`, histórico linear, sem force-push e
**sem revisão obrigatória**. O `ci-gate` agrega typecheck, testes de unidade, scripts Node, contratos de edge,
build, segurança e lint de workflow; **não agrega `e2e` nem `mutation-mapa`**. O perímetro **confere** com
`scripts/ci/github-settings-baseline.json`, isto é: é decisão registrada, não regressão.
**Causa raiz:** decisão de "CI mínimo" do dono, tomada antes de a suíte logada existir.
**Caminho recomendado:** apresente ao dono o que **não** bloqueia hoje e o custo de incluir: o E2E público leva
até 45 min, o logado roda depois do merge. Opções: (a) manter; (b) incluir o E2E público no `ci-gate`;
(c) mover a suíte logada para antes do merge. Se ele mudar algo, atualize
`scripts/ci/github-settings-baseline.json` **na mesma PR** — é a regra do `AGENTS.md`.
**Arquivos:** possivelmente `.github/workflows/ci.yml` e o baseline.
**Não tocar / armadilhas:** nunca mexa no `strict` da proteção de branch (regra do `AGENTS.md`).
**Depende de:** 050 · **Libera:** 269
**Risco e reversão:** —
**Aprovação humana antes do merge:** **sim** (CI e proteção de branch).
**Como verificar:** decisão registrada; se houver mudança, `github_get_branch_protection` reflete o baseline.

## Etapa 269 — Fazer o E2E público bloquear merge (se o dono aprovar)
**Onda 8 · Média · CI** · Achados: A-044
> **Revalidado em 01/12/2026:** inalterada. Ver A-044.

**Problema hoje:** o job `e2e` roda em todo PR, com 45 min de limite, e não está no `needs` do `ci-gate` — uma
quebra de tela pega pelo Playwright aparece vermelha e o merge segue.
**Caminho recomendado:** acrescente `e2e` ao `needs` do `ci-gate`. Antes, meça a duração média dos últimos 20
runs: se estiver perto dos 45 min, a fila de PRs vai sofrer e a decisão muda.
**Arquivos:** `.github/workflows/ci.yml`.
**Não tocar / armadilhas:** a guarda `scripts/ci/ci-gate.unit.mjs` trava a **exclusão** de jobs do gate;
confirme que ela aceita a inclusão.
**Depende de:** 268 · **Libera:** —
**Risco e reversão:** tirar do `needs`.
**Aprovação humana antes do merge:** **sim** (mexe em CI e passa a bloquear merge).
**Como verificar:** PR com E2E vermelho não mergeia; e a duração média medida no progresso.

## Etapa 270 — Fazer o deploy das edges validar antes de publicar
**Onda 8 · Média · CI** · Achados: A-054
**Problema hoje:** o run `45045688848` ("Deploy Edge Functions (all)", `main`, sha `1f71f25d`, 2026-11-22
16:46) falhou no passo 22, "Executar smoke positivo e negativo por funcao" — ou seja, **publicou e depois
testou**. O run seguinte (sha `7a351f77`, 17:09) passou; a correção veio por acaso, no próximo push, com ~23
min de versão no ar sem verificação.
**Causa raiz:** o smoke é o passo 22, depois do deploy, e não há reversão.
**Caminho recomendado:** duas melhorias, nesta ordem de valor: (a) rode o smoke **negativo** (o que não deve
funcionar sem autorização) contra a versão já publicada e, se falhar, **reverta** publicando a versão anterior
— o workflow já guarda `DEPLOYED_GIT_SHA`, então a versão anterior é conhecida; (b) rode o que for possível
antes do deploy (contrato, tipos, assinatura das funções), que o job `edge-contracts` do `ci.yml` já faz em
parte. **Atalho tentador a evitar:** só marcar o job como obrigatório — ele falha **depois** de publicar; o
problema é a ordem, não a visibilidade.
**Arquivos:** `.github/workflows/deploy-functions.yml`.
**Não tocar / armadilhas:** nunca faça deploy manual de edge (regra do `AGENTS.md`); a correção é no workflow.
**Depende de:** — · **Libera:** —
**Risco e reversão:** médio — errar aqui pode impedir deploy legítimo. Teste em branch própria com
`workflow_dispatch`.
**Aprovação humana antes do merge:** **sim** (mexe em workflow de deploy).
**Como verificar:** forçar um smoke vermelho em branch própria → o workflow reverte e termina vermelho.

## Etapa 271 — Verificar o orçamento de desempenho no CI
**Onda 8 · Baixa · CI** · Achados: A-078
**Problema hoje:** existe `performance-budget.json` e, pela medição da etapa 227, não há job que o verifique.
**Caminho recomendado:** acrescente a verificação ao job `build` (que já roda e já é obrigatório), comparando o
resultado do `bun run build` com o orçamento. Comece como aviso.
**Arquivos:** `.github/workflows/ci.yml`; script de verificação em `scripts/ci/`.
**Não tocar / armadilhas:** o orçamento pode estar desatualizado; recalibre com a medição da 227 antes de
reprovar.
**Depende de:** 227 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** **sim** (mexe em CI).
**Como verificar:** o job imprime o tamanho e o orçamento; um aumento proposital o deixa vermelho.

## Etapa 272 — Guarda que compara as vistas do menu com o `VIEW_MAP`
**Onda 8 · Baixa · CI** · Achados: A-101, A-100
**Problema hoje:** esta auditoria rodou essa comparação à mão e encontrou **2 ids sem item de menu**
(`public-api`, `talkx-kit`) e 0 itens de menu sem componente. Nada no CI faz isso.
**Caminho recomendado:** guarda que cruza `VIEW_MAP` (`src/pages/ViewRouter.tsx`) com os itens de
`src/services/navigation.service.ts` e reprova divergência não declarada — com lista de exceção para a prancha
de desenvolvimento.
**Arquivos:** nova guarda em `scripts/ci/`.
**Não tocar / armadilhas:** a guarda precisa ler as duas fontes por análise estática; se ficar frágil, prefira
um teste de unidade que importe os dois módulos.
**Depende de:** 234 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** **sim** (mexe em CI).
**Como verificar:** `node --test` na guarda; ela aponta uma divergência proposital.

## Etapa 273 — Guarda que detecta componente nunca montado
**Onda 8 · Média · CI** · Achados: A-082, A-083, A-084, A-093, A-094, A-098
> **Revalidado em 01/12/2026:** continua valendo — a guarda não existe; o caso que a motivou (Jornada v2)
> foi resolvido à mão. Ver A-082.

**Problema hoje:** a onda 4 inteira existe porque **nada** no processo reprova componente construído e nunca
montado — o `ci-gate` não olha isso e não há revisão humana obrigatória
(`required_approving_review_count = 0`). A varredura encontrou 44 candidatos em `src/`, 29 confirmados.
**Causa raiz:** ausência de verificação de alcance.
**Caminho recomendado:** guarda que, para cada componente exportado em `src/components/`, confirme pelo menos
uma importação fora de testes; reprova os novos e tolera os existentes por lista declarada (padrão ratchet, que
o repositório já usa em `lint-ratchet.mjs` e `implicit-any-ratchet.mjs` — copie a forma). A lista inicial é a
dos 29 confirmados, que as etapas da onda 4 vão esvaziando.
**Atalho tentador a evitar:** reprovar tudo de uma vez — 29 arquivos travariam a `main`.
**Arquivos:** nova guarda em `scripts/ci/` + baseline.
**Não tocar / armadilhas:** componente de UI genérico pode ser usado só por outro componente genérico; conte
importação indireta.
**Depende de:** 164 · **Libera:** 274
**Risco e reversão:** baixo (começa em ratchet).
**Aprovação humana antes do merge:** **sim** (mexe em CI).
**Como verificar:** `node --test` na guarda; um componente novo sem importação reprova.

## Etapa 274 — Guarda que detecta hook nunca chamado
**Onda 8 · Baixa · CI** · Achados: A-088, A-089
**Problema hoje:** o mesmo problema do lado dos hooks: **37 hooks de copiloto, 36 sem tocar banco ou edge e
nenhum usado**; quatro hooks do chat interno prontos e sem tela.
**Caminho recomendado:** igual à 273, para `src/hooks/` (606 hooks), com baseline.
**Arquivos:** nova guarda + baseline.
**Não tocar / armadilhas:** hook exportado em barril conta como usado só se o barril for importado.
**Depende de:** 273 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** **sim** (mexe em CI).
**Como verificar:** `node --test`; hook novo sem chamador reprova.

## Etapa 275 — Guarda que detecta edge function sem chamador
**Onda 8 · Baixa · CI** · Achados: A-091, A-108
> **Revalidado em 01/12/2026:** inalterada. Ver A-108.

**Problema hoje:** a guarda que existe (`docs-estado-registry-convention.unit.mjs`) tem a intenção certa e
**erra cinco casos** (A-108). Corrigida na etapa 264, ela passa a ser exatamente esta verificação.
**Caminho recomendado:** depois da 264, confirme que a guarda cobre as quatro formas de chamada
(`invokeEdge`, `supabase.functions.invoke`, `net.http_post` em migration de cron, entrada em
`supabase/config.toml`) e acrescente teste para cada forma — foi a falta disso que produziu os falsos
positivos.
**Arquivos:** `scripts/ci/docs-estado-registry-convention.unit.mjs` + testes.
**Não tocar / armadilhas:** não relaxe a guarda para "parar de errar"; corrija o reconhecimento.
**Depende de:** 264 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** **sim** (mexe em CI).
**Como verificar:** teste por forma de chamada; e as 93 edges classificadas sem falso positivo.

## Etapa 276 — Corrigir os três comentários de workflow que afirmam fatos falsos
**Onda 8 · Média · Documentação** · Achados: A-111
**Problema hoje:** `.github/workflows/crm-sync-worker.yml:9-21` diz que "`cron.job` tem 13 jobs ativos e
nenhum chama" o drenador — ao vivo são **30** jobs e um deles **é** o drenador.
`.github/workflows/codeql.yml:68` diz que o check `analyze` é obrigatório — **não é** (os obrigatórios são
Build, TypeCheck e CI Gate). `.husky/pre-push:2` diz "Mesmos gates do job 'Lint & TypeCheck' do CI" — esse job
**não existe**.
**Causa raiz:** comentários escritos a partir de um estado que mudou, e nunca verificados.
**Caminho recomendado:** corrija os três com o estado medido, citando como verificar (a consulta ou o comando).
Comentário que afirma fato sobre o sistema deve dizer **como conferir**, não só o fato.
**Arquivos:** os três citados.
**Não tocar / armadilhas:** a etapa 062 pode remover o `crm-sync-worker.yml`; coordene para não corrigir um
arquivo que vai sair.
**Depende de:** 062, 265, 268 · **Libera:** —
**Risco e reversão:** nenhum.
**Aprovação humana antes do merge:** **sim** (mexe em workflows).
**Como verificar:** os três comentários conferem com o estado medido.

## Etapa 277 — Atualizar as regras escritas pelo dono onde a auditoria mediu outra coisa
**Onda 8 · Baixa · Documentação** · Achados: A-110, A-059
> **Revalidado em 01/12/2026:** acrescente a correção do próprio A-059 às regras: `profiles.role` é projeção
> do gatilho `sync_profile_role`, com 0 divergentes medidos — não é segunda fonte de verdade. Ver A-059.

**Problema hoje:** `docs/contexto/regras/manual/regras.md:19,22,29` afirma que `special_agent` ainda está no
enum `app_role` e que há PR pendente para removê-lo. **Medição: o enum tem exatamente
`['admin','supervisor','agent']`** — a migration já foi aplicada. A contagem de usuários do documento também
está desatualizada (ele diz 4 admins / 3 supervisores / 4 agentes; a medição nominal dá **1 admin, 1
supervisor e 2 atendentes reais**, mais 6 fixtures).
**Causa raiz:** documento escrito em 2026-11-03 e não revisado.
**Caminho recomendado:** atualize os três trechos com a medição desta auditoria, **com a data**, e acrescente a
distinção entre perfis reais e fixtures (que é o que fez duas leituras errarem). Aproveite para registrar o
gatilho `sync_profile_role` (etapa 116).
**Arquivos:** `docs/contexto/regras/manual/regras.md`.
**Não tocar / armadilhas:** `manual/` é escrito por humanos e **nunca** sobrescrito pela automação — é o lugar
certo; não edite o resto de `docs/contexto/`.
**Depende de:** 116 · **Libera:** —
**Risco e reversão:** nenhum.
**Aprovação humana antes do merge:** não
**Como verificar:** os três trechos conferem com `select enumlabel from pg_enum …` e com a contagem nominal.

## Etapa 278 — Fechar as issues de CI já resolvidas
**Onda 8 · Baixa · Operação** · Achados: A-112
> **Revalidado em 01/12/2026:** **ETAPA OBSOLETA — marque `[~]` e não execute.** as duas issues citadas
> foram fechadas em 24/11 (#2985 e #2967, ambas `state_reason=completed`). **Achado novo, de sentido
> inverso, para o lugar de "Achados novos":** a #3328 está fechada desde 24/11 com `state_reason=completed`,
> mas o `e2e-logado` continua vermelho na `main` (5 runs seguidos em 01/12, todos `failure`) — issue fechada
> com problema vivo. Ver A-112.

**Problema hoje:** a issue #2985 ("[types-sync] Falha ao propor sincronizacao", de 2026-11-12) aponta `TS2345`
em `TalkXRecipientRowActions.tsx:144` porque `talkx_block_recipient` não estaria nos tipos. Medição: a função
**existe** no banco, **está** em `src/integrations/supabase/types.ts` e
`npx tsc --noEmit -p tsconfig.app.json` passa com **exit 0**. A issue #2967 (RADAR) descreve estado anterior ao
motor atual.
**Causa raiz:** issues abertas por automação e nunca reavaliadas.
**Caminho recomendado:** comente em cada uma com a evidência de que o problema não existe mais (comando e
resultado) e feche. Para #2967, confronte com a etapa 151 antes: parte do que ela pede pode continuar válido.
**Arquivos:** nenhum.
**Não tocar / armadilhas:** **não** feche a #3328 — ela fecha sozinha quando a suíte logada voltar a passar.
**Depende de:** 151 · **Libera:** —
**Risco e reversão:** reabrir.
**Aprovação humana antes do merge:** não
**Como verificar:** as duas issues fechadas, com a evidência no comentário.

## Etapa 279 — Limpar o `.env.example` das variáveis que o código não lê
**Onda 8 · Baixa · Documentação** · Achados: A-113
**Problema hoje:** `.env.example` declara `VITE_SENTRY_DSN`, `VITE_ENABLE_ANALYTICS`, `VITE_ENABLE_DEBUG`,
`VITE_ENABLE_GAMIFICATION`, `VITE_ENABLE_GMAIL_INTEGRATION`, `VITE_SUPABASE_URL` e
`VITE_SUPABASE_PUBLISHABLE_KEY`, e **nenhuma é lida** — as únicas `import.meta.env` usadas em `src/` são `DEV`,
`MODE`, `PROD`, `VITE_APP_VERSION`, `VITE_CRM_INTEGRATION_ENABLED` e `VITE_SEARCHBOX_MONTHLY_SESSION_LIMIT`.
As duas de Supabase são **deliberadamente** não lidas (`src/integrations/supabase/client.ts:7-13` explica: são
auto-injetadas pelo ambiente apontando para o projeto errado).
**Caminho recomendado:** remova as cinco que não têm uso nem motivo, e **mantenha** as duas de Supabase com um
comentário explicando que existem para documentar o que **não** usar — é informação valiosa. Acrescente as duas
que faltam (`VITE_APP_VERSION`, `VITE_SEARCHBOX_MONTHLY_SESSION_LIMIT`) com o valor padrão e o efeito.
**Atalho tentador a evitar:** remover as de Supabase — o comentário do cliente existe porque alguém já caiu
nessa armadilha.
**Arquivos:** `.env.example`.
**Não tocar / armadilhas:** não mexa em `.env.production` sem conferir o que o build usa.
**Depende de:** — · **Libera:** 280
**Risco e reversão:** nenhum.
**Aprovação humana antes do merge:** não
**Como verificar:** cada chave do `.env.example` tem um leitor em `src/` ou um comentário dizendo por que não
tem.

## Etapa 280 — Corrigir o comentário do teto de custo do Mapbox
**Onda 8 · Baixa · Documentação** · Achados: A-113
**Problema hoje:** `src/lib/mapboxCostGuard.ts:19-22` afirma que "mudar o teto não exige recarregar o app" —
falso para qualquer `VITE_*` (exige novo build). O resto da guarda está **correto**: `:26-27` trata a ausência
da variável devolvendo `DEFAULT_MONTHLY_SESSION_LIMIT = 450` (`:13`), abaixo das 500 sessões gratuitas da
Mapbox.
**Caminho recomendado:** corrija o comentário dizendo que trocar o teto exige variável na Vercel **e** novo
deploy, e documente o padrão de 450 e por quê.
**Arquivos:** `src/lib/mapboxCostGuard.ts`.
**Não tocar / armadilhas:** não mude a lógica — ela está certa.
**Depende de:** 279 · **Libera:** —
**Risco e reversão:** nenhum.
**Aprovação humana antes do merge:** não
**Como verificar:** leitura do comentário contra o código.

## Etapa 281 — Levar ao dono a decisão sobre monitoramento de erro em produção
**Onda 8 · Alta · Observabilidade** · Achados: A-113
**Problema hoje:** não existe monitoramento de erro de execução no front. `.env.example` declara
`VITE_SENTRY_DSN` e `VITE_SENTRY_ENVIRONMENT`, e **o código nunca lê nenhuma das duas** (as únicas
`import.meta.env` em `src/` são `DEV`, `MODE`, `PROD`, `VITE_APP_VERSION`, `VITE_CRM_INTEGRATION_ENABLED` e
`VITE_SEARCHBOX_MONTHLY_SESSION_LIMIT`). Há `@vercel/speed-insights` instalado, que mede desempenho, **não**
erro. Consequência prática: um erro de JavaScript na tela do atendente não chega a ninguém — e esta auditoria
só soube dos defeitos de tela por leitura de código, nunca por relato de erro real.
**Causa raiz:** a variável foi prevista e a integração nunca foi feita.
**Caminho recomendado:** apresente ao dono: "hoje, se a tela do atendente der erro, ninguém fica sabendo;
colocar monitoramento de erro custa X por mês". Note que o repositório já tem `ErrorBoundaryView` por vista
(`ViewRouter`), então existe o ponto de captura — falta o destino. Se ele aprovar, a implementação é a 282.
**Atalho tentador a evitar:** instalar um SDK de monitoramento sem decisão — tem custo recorrente e manda dado
para fora.
**Arquivos:** nenhum.
**Não tocar / armadilhas:** dado de conversa não pode sair no relatório de erro; isso entra na decisão.
**Depende de:** — · **Libera:** 282
**Risco e reversão:** —
**Aprovação humana antes do merge:** **sim** (custo e dado saindo do sistema).
**Como verificar:** decisão registrada em `docs/contexto/regras/manual/regras.md`.

## Etapa 282 — Ligar o monitoramento de erro (se aprovado)
**Onda 8 · Média · Observabilidade** · Achados: A-113
**Problema hoje:** nenhum erro de tela é reportado.
**Caminho recomendado:** ligue no ponto que já existe (`ErrorBoundaryView` e o `window.onerror`), lendo as
variáveis já declaradas no `.env.example`, com **redação de dado pessoal** antes de enviar: sem conteúdo de
mensagem, sem telefone, sem e-mail. Comece só em produção (`import.meta.env.PROD`).
**Atalho tentador a evitar:** enviar o estado completo do componente no relatório — é onde o dado de conversa
vaza.
**Arquivos:** `src/main.tsx` ou provedor equivalente; `src/components/.../ErrorBoundaryView`.
**Não tocar / armadilhas:** a CSP (etapa 038) precisa permitir o destino; coordene as duas.
**Depende de:** 281, 038 · **Libera:** 283
**Risco e reversão:** reverter = remover a inicialização.
**Aprovação humana antes do merge:** **sim** (segredo e dado saindo do sistema).
**Como verificar:** erro proposital em preview aparece no painel do serviço, **sem** dado pessoal no corpo.

## Etapa 283 — Publicar um painel único de saúde operacional
**Onda 8 · Média · Observabilidade** · Achados: A-035, A-036, A-037, A-058
**Problema hoje:** os quatro alertas que este plano cria (fila do CRM parada, copiloto estourando orçamento,
mensagens com falha, conexão degradada) nascem como notificação pontual. Não existe **um lugar** que responda
"o sistema está bem agora?" — e foi essa ausência que deixou 474 contatos parados por dois meses com o painel
de execuções verde.
**Causa raiz:** cada indicador foi criado junto com o recurso, nenhum foi reunido.
**Caminho recomendado:** reúna na tela de monitoramento (que já existe,
`src/components/monitoring/`, 23 arquivos) os indicadores medidos por este plano, cada um com o número e a
hora da última medição: profundidade da fila do CRM, mensagens em `sending`/`failed` (sem fixture), taxa de
falha de `ai_jobs` por tipo, estado efetivo da conexão, conversas abertas há mais de 30 dias, e eventos de SLA
abertos. Nada de inventar indicador novo — são os que o plano já mede.
**Atalho tentador a evitar:** construir painel novo; estenda o que existe.
**Arquivos:** `src/components/monitoring/`; RPCs de agregação se necessário.
**Não tocar / armadilhas:** exclua fixtures das contagens (etapa 072).
**Depende de:** 055, 061, 072, 155 · **Libera:** 284
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** **sim** se criar RPC (DDL); não, se só ler.
**Como verificar:** cada indicador do painel bate com a consulta direta no banco.

## Etapa 284 — Fazer o painel de saúde ser olhado
**Onda 8 · Baixa · Observabilidade** · Achados: A-035
**Problema hoje:** painel que ninguém abre é igual a painel que não existe — foi o caso do painel de execuções
de cron.
**Caminho recomendado:** resumo diário por e-mail ou notificação para o admin, com os números do painel e **só
o que mudou para pior**. Reuse `send-email` e o canal de `notifications`.
**Atalho tentador a evitar:** resumo com tudo todos os dias — vira ruído e ninguém lê.
**Arquivos:** migration do job; reuso de `send-email`.
**Não tocar / armadilhas:** um e-mail por dia, no máximo.
**Depende de:** 283 · **Libera:** —
**Risco e reversão:** desativar o job.
**Aprovação humana antes do merge:** **sim** (cron em produção e envio externo).
**Como verificar:** um resumo chega; com tudo estável, ele diz "sem mudanças" ou não é enviado.

## Etapa 285 — Decidir a retenção de `audit_logs`
**Onda 8 · Baixa · Banco** · Achados: A-022, A-002
**Problema hoje:** `audit_logs` tem **89.363 linhas** e **39 MB**, sem retenção. É onde o pedido de exclusão da
LGPD se perdia (A-103) e onde entram os registros falsos de acesso não autorizado (A-002).
**Caminho recomendado:** pergunte ao dono o prazo. Trilha de auditoria de segurança costuma ter prazo longo
(1 ano ou mais) — e, ao contrário dos logs técnicos, apagar tem custo de conformidade. Depois da decisão,
implemente no formato dos quatro expurgos de retenção que já existem.
**Atalho tentador a evitar:** aplicar o prazo dos logs técnicos (7 a 90 dias) a uma trilha de auditoria.
**Arquivos:** nova migration (depois da decisão).
**Não tocar / armadilhas:** não apague registro de mudança de privilégio (etapa 013).
**Depende de:** 013 · **Libera:** —
**Risco e reversão:** **não reversível.**
**Aprovação humana antes do merge:** **sim** (deleção de dado e conformidade).
**Como verificar:** decisão registrada; após o primeiro ciclo, a contagem bate com o prazo.

## Etapa 286 — Levantar o que fazer com os 1.022 contatos ocultos
**Onda 8 · Baixa · Dados** · Achados: A-022
**Problema hoje:** **1.022 contatos** estão com `deleted_at` preenchido — ocultos, não excluídos. Com a função
da etapa 030 pronta, eles passam a ser elimináveis de verdade.
**Caminho recomendado:** pergunte ao dono: "há 1.022 contatos marcados como excluídos, alguns desde o início;
eliminar de verdade os mais antigos que X meses?" Note que **620 deles também estão no backup `_bkp_261023`**
(etapa 032) — a resposta precisa cobrir os dois lugares.
**Atalho tentador a evitar:** eliminar em massa sem a decisão; exclusão definitiva não volta.
**Arquivos:** nenhum.
**Não tocar / armadilhas:** —
**Depende de:** 030, 032 · **Libera:** —
**Risco e reversão:** —
**Aprovação humana antes do merge:** **sim** (deleção de dado).
**Como verificar:** decisão registrada com o prazo.

## Etapa 287 — Remover as duas policies mortas de `copilot_sessions` e `copilot_insights`
**Onda 8 · Baixa · Banco** · Achados: A-072
**Problema hoje:** `vendor_own_sessions` e `vendor_own_insights` comparam `profile_id = auth.uid()` — e
`profile_id` referencia `profiles.id`, não o id do usuário do Auth (medição: **0 de 10** perfis têm
`id = user_id`). As policies nunca casam. As corretas convivem ao lado
(`copilot_sessions_own`, `copilot_insights_own`, que usam
`profile_id IN (SELECT id FROM profiles WHERE user_id = auth.uid())`).
**Causa raiz:** confusão entre `auth.uid()` e `profiles.id`, igual a A-072.
**Caminho recomendado:** remova as duas mortas. Como policies permissivas são somadas, remover uma que nunca
casa **não muda acesso nenhum** — mas confirme isso em descartável antes, com os três papéis.
**Atalho tentador a evitar:** "corrigir" as duas — isso cria policy duplicada da que já funciona.
**Arquivos:** nova migration.
**Não tocar / armadilhas:** não remova `copilot_sessions_own`, `copilot_insights_own` nem as de
`service_role` (o worker do copiloto depende delas).
**Depende de:** 126 · **Libera:** —
**Risco e reversão:** recriar.
**Aprovação humana antes do merge:** **sim** (DDL em produção).
**Como verificar:** em descartável, antes e depois, o conjunto de linhas visíveis a cada papel é idêntico.

## Etapa 288 — Fazer a geração de contexto registrar frescor por fonte
**Onda 8 · Média · Documentação/automação** · Achados: A-107, A-109
> **Revalidado em 01/12/2026:** inalterada. Ver A-109.

**Problema hoje:** o `00-INDEX.md` mostra "parcial" e a idade da coleta, mas foi possível duas seções
(`storage.md`, `cron.md`) mentirem por tempo indeterminado sem ninguém notar. Os outros documentos de estado
(`ESTADO.md`, `docs/PRONTO_PRODUCAO.md`, `regras/manual/regras.md`) também envelheceram em silêncio.
**Causa raiz:** não há medida de frescor por documento, só por coleta.
**Caminho recomendado:** para cada documento de estado mantido à mão (`PRONTO_PRODUCAO.md`, `ESTADO.md`,
`regras/manual/regras.md`, `FEATURE_REGISTRY.md`), acrescente no topo a data da última verificação **e** uma
guarda que reprove se a data passar de N dias sem atualização — igual ao que `contexto.yml` já faz pelo lado
gerado. Isso é o que evita que esta auditoria precise ser refeita por inteiro para descobrir que um documento
mentia.
**Atalho tentador a evitar:** guarda que reprova sem dar o que fazer; a mensagem precisa dizer qual documento e
qual consulta refaz a verificação.
**Arquivos:** nova guarda em `scripts/ci/`; cabeçalho dos quatro documentos.
**Não tocar / armadilhas:** o prazo precisa caber na rotina real do dono; combine antes.
**Depende de:** 086, 264, 277 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** **sim** (mexe em CI).
**Como verificar:** `node --test` na guarda; um documento com data velha reprova com a mensagem certa.

## Etapa 289 — Documentar o fluxo de fixtures em produção
**Onda 8 · Média · Documentação** · Achados: A-007
**Problema hoje:** **6 dos 10 perfis** são fixtures, duas com privilégio de admin ou supervisor, e **nada no
repositório explica quem é fixture, por que existe e qual papel precisa**. Foi o que fez duas leituras seguidas
desta auditoria errarem o diagnóstico, e é o que faz toda contagem por pessoa misturar teste com operação.
**Caminho recomendado:** documento em `docs/agentes/` com: a lista nominal das fixtures, o papel mínimo de cada
uma, o que elas seguram (a conexão `[E2E] Conexão WhatsApp Teste`, as 10 campanhas `[E2E TalkX:…]`, os contatos
de teste), e a regra do `AGENTS.md` de **não apagar**. Aponte o marcador criado na etapa 072.
**Arquivos:** novo documento em `docs/agentes/`.
**Não tocar / armadilhas:** não liste credencial nem e-mail completo das fixtures.
**Depende de:** 072 · **Libera:** —
**Risco e reversão:** nenhum.
**Aprovação humana antes do merge:** não
**Como verificar:** o documento lista as 6 fixtures e o papel de cada uma, conferindo com `user_roles`.

## Etapa 290 — Fazer os 30 cron jobs reportarem trabalho, não só chamada
**Onda 8 · Média · Banco** · Achados: A-035
**Problema hoje:** o caso do CRM (etapa 061) não é isolado: o formato dos jobs é
`net.http_post(...)`, e `cron.job_run_details` registra que a **requisição saiu**, não que o trabalho andou. Com
30 jobs ativos nesse formato, qualquer um pode estar parado há meses mostrando verde.
**Causa raiz:** o agendador mede a chamada.
**Caminho recomendado:** levante os 30 e classifique: quais têm indicador de progresso observável (profundidade
de fila, carimbo de última execução na tabela de destino) e quais não. Para os que têm, acrescente a
verificação no formato da etapa 061. Para os que não têm, registre a lacuna — não invente indicador.
**Atalho tentador a evitar:** trocar os 30 de uma vez.
**Arquivos:** migrations por job.
**Não tocar / armadilhas:** não altere o segredo nem o horário de nenhum job nesta etapa.
**Depende de:** 061 · **Libera:** 291
**Risco e reversão:** baixo por job.
**Aprovação humana antes do merge:** **sim** (cron em produção).
**Como verificar:** a classificação dos 30 no progresso, e a verificação ativa nos que a receberam.

## Etapa 291 — Alertar quando um cron job parar de rodar
**Onda 8 · Média · Banco** · Achados: A-035
**Problema hoje:** se um job deixar de executar (desativado por engano, erro no vault, mudança de segredo),
ninguém é avisado — `cron.job_run_details` simplesmente para de ganhar linha.
**Caminho recomendado:** job de vigilância que compara, para cada um dos 30, a última execução com o intervalo
esperado e notifica o admin quando passar de N intervalos. É o mesmo canal de `notifications`.
**Atalho tentador a evitar:** vigiar o vigilante com outro job; aceite que esse único precisa ser observado pelo
resumo diário da etapa 284.
**Arquivos:** nova migration.
**Não tocar / armadilhas:** jobs com horário raro (semanal) precisam de limite próprio.
**Depende de:** 290 · **Libera:** —
**Risco e reversão:** desativar.
**Aprovação humana antes do merge:** **sim** (cron em produção).
**Como verificar:** desativar um job em descartável → notificação depois de N intervalos.

## Etapa 292 — Conferir o inventário de segredos contra o que está em uso
**Onda 8 · Baixa · Infraestrutura** · Achados: A-055, A-056
> **Revalidado em 01/12/2026:** inalterada, com a mesma ressalva da etapa 044: o lado Vercel não fecha sem
> acesso à conta que hospeda o projeto. Ver A-055.

**Problema hoje:** a etapa 043 produz o inventário; nada garante que ele continue certo.
**Caminho recomendado:** guarda que compara os nomes lidos por `Deno.env.get` nas edges (36 nomes medidos nesta
auditoria) com os segredos configurados, e reprova quando o código ler um segredo que não existe — falha que
hoje só aparece em produção, na hora da chamada.
**Arquivos:** nova guarda em `scripts/ci/`.
**Não tocar / armadilhas:** a guarda **não** pode imprimir valor; só nome.
**Depende de:** 043 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** **sim** (mexe em CI).
**Como verificar:** `node --test`; a guarda aponta um `Deno.env.get` proposital de segredo inexistente.

## Etapa 293 — Revisar o que o `.gitleaks.toml` ignora de propósito
**Onda 8 · Baixa · Segurança** · Achados: A-056
**Problema hoje:** existe `.gitleaks.toml` no repositório e esta auditoria **não** auditou a lista de exceções
dele. Uma exceção larga demais esconde segredo de verdade.
**Causa raiz:** não verificado.
**Caminho recomendado:** leia o arquivo e, para cada exceção, confirme por que existe. A ANON KEY fixada em
`src/integrations/supabase/client.ts:16` é legítima (chave pública por desenho, com a justificativa escrita no
próprio arquivo) e provavelmente está entre as exceções; o resto precisa de justificativa igual.
**Arquivos:** `.gitleaks.toml`.
**Não tocar / armadilhas:** não remova exceção sem entender; o CI fica vermelho por achado legítimo-mas-aceito.
**Depende de:** 043 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** **sim** (mexe em guarda de segredo).
**Como verificar:** cada exceção com uma linha de justificativa no próprio arquivo.

## Etapa 294 — Reduzir a dívida de `any` implícito
**Onda 8 · Baixa · Qualidade** · Achados: A-047
> **Revalidado em 01/12/2026:** inalterada — este é o ratchet de `any` implícito, não o de lint; o portão
> criado em #3377 não o cobre. Ver A-047.

**Problema hoje:** existe `scripts/ci/implicit-any-ratchet.mjs` e `tsconfig.strict.json` — ou seja, há campanha
de tipagem em andamento. Esta auditoria **não** mediu o tamanho da dívida.
**Caminho recomendado:** rode `bun run implicit-any-check`, registre o número e ataque por lotes nos arquivos
dos fluxos críticos — os mesmos que a onda 2 tocou, para o esforço se somar.
**Arquivos:** os do lote.
**Não tocar / armadilhas:** não troque `any` por `unknown` sem tratar; isso só move o erro.
**Depende de:** 266 · **Libera:** —
**Risco e reversão:** baixo.
**Aprovação humana antes do merge:** não
**Como verificar:** o número do ratchet desce lote a lote, registrado no progresso.

## Etapa 295 — Conferir se o grafo de código está atualizado e documentar como usá-lo
**Onda 8 · Baixa · Documentação** · Achados: A-107
**Problema hoje:** o `AGENTS.md` manda usar o grafo (`graphify-out/`) antes de buscar por texto, e nesta
sessão o grafo **não estava gerado** (só `graphify-out/cache/`). Um agente que siga a instrução não encontra o
grafo e não sabe se deve esperar ou seguir sem ele.
**Caminho recomendado:** documente em `docs/agentes/mapa-repo.md` como saber se o grafo está pronto
(`graphify-out/graph.json` existe e é do `HEAD` atual) e o que fazer quando não está (seguir com `grep`, sem
esperar). Se o `session-start.sh` gera em segundo plano, diga quanto tempo leva.
**Arquivos:** `docs/agentes/mapa-repo.md`.
**Não tocar / armadilhas:** não transforme o grafo em pré-requisito obrigatório; ele não está sempre lá.
**Depende de:** — · **Libera:** —
**Risco e reversão:** nenhum.
**Aprovação humana antes do merge:** não
**Como verificar:** o documento diz como checar e o que fazer nos dois casos.

## Etapa 296 — Fechar a dívida de `TODO`/`FIXME` em caminho de produção
**Onda 8 · Baixa · Qualidade** · Achados: A-096, A-091
> **Revalidado em 01/12/2026:** inalterada. Ver A-096.

**Problema hoje:** a varredura encontrou `TODO` apontando para arquivo que nunca foi criado
(`src/components/tasks/list/taskRowCells.tsx:17`) e um `TODO` dentro de `sweep_stuck_outbound_messages`
("cartão na PR #3037: ligar o dispatch de agendadas à message-delivery") — este último é uma lacuna real de
produto, escondida num comentário de função SQL.
**Causa raiz:** anotação de trabalho pendente usada como registro de pendência.
**Caminho recomendado:** levante os `TODO`/`FIXME`/`WIP` em `src/` e `supabase/` e classifique: (a) já feito —
remova; (b) pendência real — vire linha em `PENDENCIAS.md` ou issue, e remova o comentário; (c) nota de
desenho — reescreva como comentário explicativo. **O caso das mensagens agendadas (b) merece etapa própria:**
hoje `scheduled_messages` enfileira e nada chama a entrega, e o sweeper as exclui da varredura de propósito.
**Atalho tentador a evitar:** apagar os `TODO` sem registrar a pendência em outro lugar.
**Arquivos:** os que a varredura apontar; `PENDENCIAS.md`.
**Não tocar / armadilhas:** não remova o `TODO` do sweeper sem registrar a pendência das agendadas.
**Depende de:** — · **Libera:** 297
**Risco e reversão:** nenhum.
**Aprovação humana antes do merge:** não
**Como verificar:** a lista classificada e as pendências registradas, no progresso.

## Etapa 297 — Investigar as mensagens agendadas que ninguém entrega
**Onda 8 · Alta · Backend** · Achados: A-030, A-096
> **Revalidado em 01/12/2026:** inalterada. Ver A-096.

**Problema hoje:** o corpo de `sweep_stuck_outbound_messages` exclui de propósito as mensagens de
`scheduled_messages` da varredura, com o comentário: "Agendadas (`scheduled_messages.message_id`) ficam FORA:
hoje o servidor enfileira mas **não chama a entrega**; marcá-las 'failed' aos 10 min seria errado. TODO (cartão
na PR #3037): ligar o dispatch de agendadas à message-delivery." Existe o cron
`dispatch-scheduled-messages` entre os 30 ativos.
**Causa raiz:** a função de banco documenta uma lacuna de entrega que esta auditoria **não** fechou — faltou
medir se o cron existente entrega de fato.
**Caminho recomendado:** meça primeiro: quantas linhas há em `scheduled_messages`, quantas já passaram da hora
e qual o estado das mensagens correspondentes; e o que o cron `dispatch-scheduled-messages` realmente chama. Se
ele entrega, o comentário está velho e a correção é o comentário. Se não entrega, **mensagem agendada nunca
sai** — e isso é um fluxo de produto quebrado, com etapa própria a abrir no progresso.
**Atalho tentador a evitar:** ligar a entrega sem medir — se o cron já entrega, você duplica envio ao cliente.
**Arquivos:** nenhum nesta etapa (medição).
**Não tocar / armadilhas:** não altere o sweeper até saber a resposta.
**Depende de:** 296 · **Libera:** —
**Risco e reversão:** nenhum.
**Aprovação humana antes do merge:** não
**Como verificar:** as contagens e o conteúdo do comando do cron, no progresso, com a conclusão explícita
("entrega" ou "não entrega").

## Etapa 298 — Revisar as dependências fixadas sem intervalo
**Onda 8 · Baixa · Infraestrutura** · Achados: A-048
> **Revalidado em 01/12/2026:** inalterada — independe do refute de A-048. Ver A-048.

**Problema hoje:** `package.json` fixa `sip.js: "0.21.2"`, `@paper-design/shaders: "0.0.82"`,
`vitest-axe: "0.1.0"`, `yaml: "2.9.1"` e `@vitest/coverage-v8: "4.1.12"` sem `^` — nenhuma correção de
segurança entra automaticamente nelas. Há ainda `overrides` para `postcss`, `ws` e
`postcss-selector-parser`, que normalmente indicam correção de vulnerabilidade transitiva.
**Causa raiz:** fixação para estabilidade, sem revisão periódica.
**Caminho recomendado:** para cada fixada, descubra **por que** está fixada (procure em commits e PRs) e se há
versão nova com correção de segurança. Decida por item: subir, manter com justificativa escrita no
`package.json`, ou trocar. `sip.js` e `@paper-design/shaders` são as de maior risco (voz e efeitos visuais, com
versões antigas).
**Atalho tentador a evitar:** trocar todas por `^` — a fixação costuma ter motivo, e `sip.js` mexe em telefonia.
**Arquivos:** `package.json`, `bun.lock`.
**Não tocar / armadilhas:** bump maior só se indispensável, e avise na PR (regra do `AGENTS.md`).
**Depende de:** — · **Libera:** —
**Risco e reversão:** médio por dependência.
**Aprovação humana antes do merge:** **sim** (dependência e possível mudança de comportamento).
**Como verificar:** por item, a justificativa ou o bump, com `bun install --frozen-lockfile`, typecheck e suíte
verdes.

## Etapa 299 — Repetir as medições desta auditoria e comparar
**Onda 8 · Média · Verificação** · Achados: todos
**Problema hoje:** o plano inteiro foi construído sobre medições de 2026-11-22/23. Sem repetir, não há como
provar que ele funcionou.
**Caminho recomendado:** rode de novo as consultas de referência e compare com os valores desta auditoria, numa
tabela antes/depois: conversas por estado (era 3.990 `open` / 1 `waiting` / 8 `resolved`); conversas abertas há
mais de 30 dias (2.015); mensagens não lidas de cliente (20.259 em 1.683 conversas); mensagens em `sending`
(1) e `failed` (911); `crm_sync_outbox` pendente (474); `ai_jobs` por tipo e estado (`copilot.tick` 5.110
falhas / 2.372 sucessos; `effect.reconcile` 173/173 falhas); contatos com `avatar_url` público inválido
(3.279); mídias com URL do CDN do WhatsApp (414); contatos com `deleted_at` (1.022); índices com `idx_scan=0`
(389); tabelas sem `ANALYZE` (200 de 214); `sla_alert_events` (0 linhas); perfis de fixture com papel de
operação (3). Todas estão em `03-ACHADOS.md` com a consulta ao lado.
**Arquivos:** nenhum (medição); resultado em `05-PROGRESSO.md`.
**Não tocar / armadilhas:** some leitura; nada de escrita.
**Depende de:** as etapas de cada indicador · **Libera:** 300
**Risco e reversão:** nenhum.
**Aprovação humana antes do merge:** não
**Como verificar:** a tabela antes/depois completa, com a data da nova medição.

## Etapa 300 — Entregar ao dono o resumo do que mudou
**Onda 8 · Média · Comunicação** · Achados: todos
**Problema hoje:** o dono não é desenvolvedor e precisa de uma leitura em linguagem de negócio do que foi
corrigido, do que ficou de fora e do que segue aguardando decisão dele.
**Caminho recomendado:** reescreva `docs/qa/00-RESUMO.md` com: o estado antes e depois (números da etapa 299),
a lista de decisões que ele tomou ao longo do plano e quando, o que ficou **sem** resolver e por quê, e as
etapas que ainda estão com PR aberta aguardando aprovação. Sem jargão. Uma página.
**Atalho tentador a evitar:** listar as 300 etapas; ele quer saber o que mudou para o negócio, não o diário de
obra — o diário é o `05-PROGRESSO.md`.
**Arquivos:** `docs/qa/00-RESUMO.md`.
**Não tocar / armadilhas:** não declare pronto o que não tem prova registrada no progresso.
**Depende de:** 299 · **Libera:** —
**Risco e reversão:** nenhum.
**Aprovação humana antes do merge:** não
**Como verificar:** o resumo cita, para cada afirmação de melhoria, a etapa e a evidência que a sustenta.
