Especialista: Íris (area-front-componentes)

## O que mudou e por quê
- src/components/automations/AutomationEditorDialog.tsx: o editor ganhou a seção de configuração do gatilho.
  Cada tipo com condição mostra seu campo logo abaixo do seletor "Gatilho": `keyword` → palavras-chave
  (`keywords`, lista separada por vírgula), `time_inactive` → minutos (`minutes`, número inteiro ≥ 1),
  `tag_added` → tag (`tag_id`, texto). `new_message` e `business_hours` disparam por si e exibem o aviso
  "Este gatilho não tem configuração adicional." — nenhum campo inventado.
- src/components/automations/AutomationEditorDialog.tsx (handleSave): antes gravava `trigger_config: automation?.trigger_config ?? {}`
  (o gatilho era opaco). Agora grava o gatilho editado (`nextTriggerConfig`) e BLOQUEIA o save com
  `toast.error` antes de chamar `onSave` quando o campo obrigatório do tipo está vazio.
- src/components/automations/automationConstants.ts: `TRIGGER_CONFIG_FIELDS` (campo por tipo),
  `filterTriggerConfig` e `validateTriggerConfig`. Mesmo critério do `ACTION_CONFIG_OWNERS`: chave sem dono
  declarado (ex.: `match`) é PRESERVADA; só sai a chave exclusiva de outro gatilho (`keywords`, `minutes`, `tag_id`).
- src/components/automations/__tests__/AutomationEditorDialog.test.tsx: 5 casos novos (R2-MOD-004). Os 10 casos
  anteriores (R2-MOD-001/002) continuam no arquivo, sem alteração.

## Prova
- vermelho antes (testes novos sobre o código anterior, sem a correção): `npx vitest run src/components/automations/__tests__/AutomationEditorDialog.test.tsx`
  → `Tests  5 failed | 10 passed (15)` (falha em `getByPlaceholderText` dos campos do gatilho e no toast de validação inexistente).
- verde depois: mesmo comando → `Test Files  1 passed (1)` / `Tests  15 passed (15)`.
- arquivos que também exercitam o diálogo: `npx vitest run src/components/automations/__tests__/AutomationsManager.persistencia.test.tsx src/components/__tests__/CT70_reduzirMovimentoAutomacaoIa.test.tsx`
  → `Test Files  2 passed (2)` / `Tests  17 passed (17)`.

## Critério de pronto
- "1/3 — teste renderiza o editor e abre gatilho `keyword`; o segundo, `time_inactive`/`tag_added`; o terceiro prova que tipo sem campo não inventa campo":
  AutomationEditorDialog.test.tsx — `edita e salva as palavras-chave do gatilho keyword sem perder os outros campos`;
  `bloqueia salvar o gatilho de tempo inativo sem os minutos e libera depois de informá-los`; `exige a tag do gatilho tag_added (nova automação)`;
  `gatilho sem campo próprio não inventa campo e preserva a configuração existente`.
- "Salvar não perde os dados já existentes dos outros gatilhos quando a UI não os edita": o primeiro teste prova
  `match` preservado junto das palavras-chave novas; o quarto prova `channel: 'internal'` preservado.
- "Validação bloqueia salvar sem os campos obrigatórios": segundo e terceiro testes provam `onSave` NÃO chamado
  (`expect(onSave).not.toHaveBeenCalled()`) com a mensagem certa.
- "Critério 3 — diff ≤ 25 mil caracteres": `git diff $B...HEAD | wc -c` abaixo do teto (valor no bloco FATOS do fechar).

## O que NÃO fiz e por quê
- Não toquei no executor nem no banco: `trigger_config` é `jsonb` (`zapp-esquema automations`) e não há executor
  no repositório que leia essas chaves (`git grep trigger_config -- src supabase`), então o formato segue o que o
  card de persistência (R2-MOD-002) já validou (`keywords`); nenhuma DDL, Edge Function ou dependência nova.
- Não criei seletor para `match`: a UI não o edita e ele é preservado como chave sem dono — inventar controle que o
  cartão não pede seria regra a mais.
- Não encostei em `AutomationCard.tsx`/`AutomationsManager.tsx`: o cartão cita o editor, os IDs e os testes; estes
  dois apenas repassam `trigger_config`.
