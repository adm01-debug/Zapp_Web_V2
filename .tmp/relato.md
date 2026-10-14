Especialista: iris
Especialista: Íris (area-front-componentes)

## O que mudou e por quê
- src/components/admin/AdminView.tsx — as 7 abas viraram o padrão ARIA: `role="tablist"` nomeado, cada `<Button>` com `role="tab"`, `aria-selected`, `aria-controls` e `tabIndex` móvel (só a ativa entra na ordem do Tab); `onKeyDown` com setas (←/→), Home e End seleciona e foca a aba; o conteúdo ficou num `div role="tabpanel"` rotulado pela aba ativa.
- src/components/admin/AdminView.tsx — a busca passou a aparecer só nas abas que listam dados (`usaDadosDeUsuario`: Usuários e Auditoria) e some nas demais; o placeholder continua "Buscar usuários..." / "Buscar logs...".
- src/components/admin/AdminView.tsx — `fetchData` agora só roda nas abas users/audit; trocar para CRM/Playbooks/Copilot/Treinamento/Crise não dispara mais o spinner de tela cheia.
- src/components/admin/AdminView.tsx — a URL do avatar (`URL.createObjectURL`) é criada uma vez ao escolher o arquivo e revogada no cleanup do efeito (troca de arquivo/desmontagem) e ao fechar/cancelar o diálogo; antes era recriada a cada render e nunca liberada.
- src/components/admin/AdminView.tsx — o campo "Limite de Chats" é normalizado a 1–50 no onChange, no onBlur e no envio (`normalizarLimiteChats`): vazio/NaN/Infinity → 5, abaixo de 1 → 1, acima de 50 → 50, nunca NaN.
- src/components/admin/__tests__/AdminView.a11y.test.tsx — testes novos das abas (tablist nomeado, 7 tabs, tabpanel rotulado, tabIndex móvel, setas/Home), da busca só onde vale e do fetchData só em users/audit.
- src/components/admin/__tests__/AdminView.avatarRevogaUrl.test.tsx (novo) — testes de revogação da URL do avatar (desmontar revoga, cancelar revoga, sem foto não cria URL).
- src/components/admin/__tests__/AdminView.limiteChats.test.tsx (novo) — testes 999→50, 0→1 e vazio→5, conferindo o valor exibido no campo e o valor recebido por handleSaveUser.
- src/components/admin/__tests__/AdminView.section-error-boundary.test.tsx — mesma asserção, trocando a consulta das abas de `role="button"` para `role="tab"`; o teste continua provando o mesmo (CRM quebrado não derruba o painel e o Playbooks segue renderizando).

## Prova
- vermelho antes (AdminView.tsx da base 338a420d1e posto no lugar do corrigido): `npx vitest run src/components/admin/__tests__/AdminView.a11y.test.tsx src/components/admin/__tests__/AdminView.avatarRevogaUrl.test.tsx src/components/admin/__tests__/AdminView.limiteChats.test.tsx` → `Test Files 3 failed (3); Tests 11 failed | 6 passed (17)`.
- verde depois (AdminView.tsx corrigido): `npx vitest run src/components/admin/__tests__/AdminView.a11y.test.tsx src/components/admin/__tests__/AdminView.avatarRevogaUrl.test.tsx src/components/admin/__tests__/AdminView.limiteChats.test.tsx src/components/admin/__tests__/AdminView.section-error-boundary.test.tsx` → `Test Files 4 passed (4); Tests 19 passed (19)`.
- verificação do cartão: `zapp-verify . --rapido` → `VERIFY: VERDE SEM BANCO`.

## Critério de pronto
1. Abas operáveis por teclado: `role="tablist"`/`role="tab"` + `onKeyDown` com setas/Home/End (seleciona e foca) em AdminView.tsx:177-202 — provado em AdminView.a11y.test.tsx:123-160.
2. Sem NaN em max_chats: `normalizarLimiteChats` (Number.isFinite → 5; senão Math.trunc + Math.min/Math.max) usada no onChange/onBlur/onSave — provado em AdminView.limiteChats.test.tsx:79-99.
3. Sem vazamento de memória: efeito com cleanup que revoga `editAvatarPreview` + `fecharEdicaoUsuario` — provado em AdminView.avatarRevogaUrl.test.tsx:70-90.
4. `zapp-verify . --rapido` verde (linha acima).

## O que NÃO fiz e por quê
- Não mexi em `useAdminData.ts`, `AdminUsersTable` nem no banco: a coluna `profiles.max_chats` e o update são do worker (sql)/hook; aqui a correção é só da tela (o valor que sai da tela nunca é inválido).
- Não mexi em `src/components/ui/**` nem adicionei dependência nova.
