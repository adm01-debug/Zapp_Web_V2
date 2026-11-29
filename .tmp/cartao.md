Task t_153a0227: [refazer 1] fix(seguranca): bucket de avatares sem listagem e sem escrita aberta
  status:    running
  assignee:  semisenior
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_153a0227
  max-retries: 2 (default)
  created:   2026-10-13 03:24 by user
  started:   2026-10-14 21:34

Body:
REFAZER (rodada 1 de 2). A entrega anterior deste trabalho foi RECUSADA e nada entrou.

MOTIVO DA RECUSA: A remoção dos SELECTs de stickers e custom-emojis provavelmente quebra a gestão do catálogo pelo admin/supervisor: no Postgres, UPDATE/DELETE com WHERE sobre colunas exigem que a linha passe por uma policy de SELECT, e o próprio relato (B8) admite esse acoplamento só para avatars. O teste não cobre esse caso, porque is_admin_or_supervisor é um stub que retorna sempre false.

O QUE CORRIGIR: 1. Prove no teste (com is_admin_or_supervisor devolvendo true para um uid de admin) que o admin ainda consegue DELETE e UPDATE em stickers e custom-emojis após a migration. Se a operação afetar 0 linhas, adicione em stickers e custom-emojis uma policy de SELECT restrita a is_admin_or_supervisor(auth.uid()), sem abrir listagem para os demais authenticated, e inclua no Rollback o DROP dela. Prove também que um authenticated comum continua sem listar. 2. Prove que o dono consegue DELETE do próprio avatar (hoje só UPDATE e INSERT estão provados). 3. No relato, explique a decisão sobre DELETE/UPDATE de stickers e custom-emojis e ajuste a ressalva sobre o critério 'nenhum bucket listável' se uma policy de admin for adicionada.

TRABALHO ANTERIOR (aproveite, não recomece): branch `v2/storage-buckets-publicos-sem-listagem-2610130238235a` (commit a618d5234) no repositório; no workspace novo, traga os commits com `git cherry-pick` e corrija só o que foi apontado.

PEDIDO ORIGINAL:
ESPECIALISTA DA ÁREA: workersql (banco, migrations e RLS). Abra a skill de área do seu perfil antes de editar. A PRIMEIRA LINHA do `.tmp/relato.md` deve ser EXATAMENTE `Especialista: workersql`; o relato diz o que mudou, o comando de verificação rodado e a linha de resultado (ex.: `Test Files 3 passed, Tests 27 passed`), sem 'parcial'.
CONTEXTO: auditoria de paridade V3 -> V2 dos docs docs/estado 04 a 16 (auth, admin, inbox, settings, contacts, connections/dashboard) (plano em `docs/plans/PLANO_PARIDADE_V3_DOCS_04_A_16_2026-10-12.md`; enquanto não integrado: `~/hermes-workspaces/.assets/paridade-docs/`). A V3 é só REFERÊNCIA (repositório em `~/projetos/Zapp_Web_V3`, leia com `git -C ~/projetos/Zapp_Web_V3 show origin/main:<caminho>`); a V2 costuma estar melhor: NÃO devolva o que a V2 já faz melhor. FORA DE ESCOPO (decisões do dono): tags/etiquetas de contato ou conversa (função excluída do sistema), exportar/importar/edição em massa, ciclo de vida de negócios (criar/editar/ganhar/perder deal), SLA de Resolução, webhook externo de alerta, persistir QR no navegador. Os achados abaixo foram CONFERIDOS no código da branch viva e no banco real em 12/10/2026; antes de editar, confirme no código ATUAL (a branch do dia muda) e, se algo já estiver feito, prove no relato.
REGRAS: o cartão compila e passa sozinho (`zapp-verify . --rapido` verde); atualize ou crie testes dos arquivos que tocar e liste-os no relato; sem dependência nova; migrations só ADITIVAS, com `-- Rollback:` completo no topo, `SET search_path` e grants explícitos, e PROVA no banco LOCAL com o papel real (agent/anon/service_role) mostrando o que passa e o que é negado; NADA vai para produção (quem aplica é o Joaquim). Texto de interface em pt-BR; nada novo que exporte, baixe, copie ou imprima dados; sem log de telefone, token ou texto de mensagem.

PROBLEMA (evidência conferida)
Complemento do PD-66 no banco: `avatars` é público por design (a URL com token aleatório é a barreira), então NÃO pode haver política de SELECT/listagem em `storage.objects` para `anon`/`authenticated` que permita enumerar o conteúdo, nem INSERT/UPDATE/DELETE fora do dono da pasta ou do service role.

O QUE FAZER
1. Liste as políticas atuais de `storage.objects` do bucket `avatars` (e de `stickers` e `custom-emojis`, também públicos) e remova qualquer uma que permita listar ou escrever fora do dono; mantenha leitura por URL direta.
2. Prova no banco local com `anon` e `authenticated`: não lista; não sobrescreve arquivo alheio. `-- Rollback:`.

ARQUIVOS QUE PODE TOCAR
- supabase/migrations/<ts>_storage_buckets_publicos_sem_listagem.sql (novo)
- supabase/tests/

CRITÉRIO DE PRONTO
1. Nenhum bucket público listável.
2. Prova com anon e authenticated.
3. `zapp-verify . --rapido` verde.

Feche com hermes-tarefa-fechar "<tipo>(<escopo>): <título>" .tmp/relato.md, dizendo no relato como resolveu cada ponto da recusa.

Latest summary:
Refazer pronto e provado (commit a7963c693a), mas hermes-tarefa-fechar está congelado (modo V1 suspenso); decisão 20261014-214123-198f pede ao operador mover o cartão à fila do integrador.

Comments (3):
  [2026-10-13 03:27] default: [jev-entrada] rota=complexo (conf 0.88 → coordenador, p_humano=0.06), faixa=migrations, injeção=0.31, ação externa=0.08 — REFAZER: complexo → senior
  [2026-10-14 21:41] semisenior: Refazer 1 pronto no workspace, aguardando operador (fechamento V1 congelado).

O que foi feito (commit a7963c693a, branch v2/storage-buckets-publicos-sem-listagem-2610130238235a, diff total 28.346 chars / 3 arquivos):
1. Ponto 1 (admin no catálogo): migration ganhou 2 SELECT restritos a admin — "Stickers: admin le o catalogo" e "Emojis: admin le o catalogo" — + DROP das duas no Rollback. Sonda mediu: admin UPDATE catálogo 1 linha antes → 0 com a migration antiga → 1 com o fix. Teste bloco C: C1/C2 admin UPDATE catálogo = 1 (C1 FALHA com migration antiga = vermelho provado), C3 admin DELETE pasta própria = 1, C3b topo do catálogo = 0 igual a antes (DELETE é owner-only, sem regressão), C4 comum = 0, C5 anon = 0.
2. Ponto 2 (dono DELETE avatar): só prova nova, bloco D — D1 = 1, D2 = 0 (sem mudança de policy).
3. Ponto 3: relato explica a decisão e ajusta a ressalva do critério (comum/anon = 0 linhas; só admin enxerga o catálogo).

Provas: teste PG17 descartável 30 [PASS], zero FALHOU, [OK] final; rollback executado de verdade (4 abertas de volta, 3 novas sumiram); `zapp-verify . --rapido` = VERDE SEM BANCO (7s), OK db_guard/tipos/lint/migrations. Relato em .tmp/relato.md (1a linha `Especialista: workersql`).

Bloqueio: `hermes-tarefa-fechar` recusou com CONGELADO (modo V1 suspenso). Decisão registrada: 20261014-214123-198f-storage-buckets-publicos-sem-listagem (pedido: operador mover o cartão p/ fila do integrador). Ignorar a decisão 20261014-214110-717a (criada por engano com `--help`, sem conteúdo).
  [2026-10-15 14:11] default: UNBLOCK: desbloqueio em lote: estava preso por infra (MODO_V2 ausente na guarda, exit 75), flag reposta em 15/10

Events (34):
  [2026-10-14 21:40] [run 18011] heartbeat {'note': 'Fix + testes verdes (30 PASS) + rollback provado. Rodando zapp-verify --rapido.'}
  [2026-10-14 21:41] [run 18011] heartbeat
  [2026-10-14 21:41] commented {'author': 'semisenior', 'len': 1523}
  [2026-10-14 21:41] [run 18011] blocked {'reason': 'Refazer pronto e provado (commit a7963c693a), mas hermes-tarefa-fechar está congelado (modo V1 suspenso); decisão 20261014-214123-198f pede ao operador mover o cartão à fila do integrador.', 'kind': 'needs_input', 'recurrences': 1, 'source_status': 'ready'}
  [2026-10-15 14:11] commented {'author': 'default', 'len': 112}
  [2026-10-15 14:11] unblocked
  [2026-10-15 18:27] reprioritized {'priority': 9}
  [2026-10-15 18:29] [run 18649] claimed {'lock': 'Joaquim:38172', 'expires': 1792100683, 'run_id': 18649}
  [2026-10-15 18:29] [run 18649] spawned {'pid': 29192, 'started_at': '|179209978363'}
  [2026-10-15 18:29] [run 18649] heartbeat
  [2026-10-15 18:30] [run 18649] heartbeat
  [2026-10-15 18:31] [run 18649] heartbeat {'note': 'Retomando refazer 1: trabalho pronto (a7963c693a), reverificando provas para fechar.'}
  [2026-10-15 18:32] [run 18649] heartbeat
  [2026-10-15 18:33] [run 18649] heartbeat
  [2026-10-15 18:34] [run 18649] heartbeat
  [2026-10-15 18:35] [run 18649] heartbeat
  [2026-10-15 18:36] [run 18649] heartbeat
  [2026-10-15 18:37] [run 18649] heartbeat
  [2026-10-15 18:38] [run 18649] heartbeat
  [2026-10-15 18:39] [run 18649] heartbeat

Runs (2):
  #18011 blocked      @semisenior  408s  2026-10-14 21:34
        → Refazer pronto e provado (commit a7963c693a), mas hermes-tarefa-fechar está congelado (modo V1 suspenso); decisão 20261014-214123-198f pede ao operador mover o 
  #18649 running      @semisenior  active  2026-10-15 18:29
