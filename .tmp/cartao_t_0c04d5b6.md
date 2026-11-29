id = 't_0c04d5b6'
title = 'fix(talkx): N-102 banco corrige cast, fuso, rollback e acesso da janela de envio'
status = 'running'
assignee = 'worker'
workspace_path = 'C:\\Users\\Joaquim Ataides\\AppData\\Local\\hermes\\kanban\\boards\\zapp-web-v2\\workspaces\\t_0c04d5b6'
created_at = 1791640186
=== BODY ===
Continua trabalho RECUSADO (rodada 1 de 2, nada entrou). A queda do senior foi INFRA (credencial 401 no provedor), nao defeito de escopo.

MOTIVO DO REVISOR (literal, parte banco):
1. Cast invalido: `(p_payload -> 'send_weekdays')::smallint[]` e `(p_limits -> 'send_weekdays')::smallint[]` (linhas ~106 e ~345) e cast direto de jsonb para smallint[] e falha em runtime. Converta via texto ou valide elemento a elemento, rejeitando valor fora de 0..6 ou nao-inteiro com 22023.
2. Fuso: a window usa `p_at` cru e mistura `ISODOW % 7` com `DOW`. Converta `p_at` com `AT TIME ZONE` do fuso da campanha antes de extrair weekday e DND.
3. Prova ausente: os 3 testes Deno usam mocks e nao provam a RPC. Exijo `.test.sh` em Postgres descartavel com papel real (insert/update/select como usuario autenticado e anonimo) mais o `.test.sh` registrado em `.github/workflows/db-guard.yml` (o check-test-inventory reprova se faltar).
4. Rollback nao executavel: comentarios com delimitadores trocados (`$$` abre e `$function$` fecha). E reversibilidade: `ON CONFLICT (key) DO UPDATE` sobrescreve `dnd_hours` de outro dono. O rollback precisa ser executavel de verdade e reversivel, restaurando schema e preservando valor alheio.
5. Seguranca: `GRANT EXECUTE ... window_open TO authenticated` sem checagem de ator. Ou `service_role`, ou checagem de ator dentro da funcao.

TRABALHO ANTERIOR (aproveite, nao recomeca): branch `v2/t-ef683815-2610091734ab0c` (commits d050faeed + 004dd0e05). No workspace novo, traga com `git cherry-pick` e corrija so o apontado.

PROBLEMA
A migration 20261009203548 cria `talkx_campaign_window_open` com 4 defeitos: cast jsonb->smallint[] que falha em runtime; `p_at` usado cru sem AT TIME ZONE do fuso da campanha (ISODOW%7 misturado com DOW); GRANT a authenticated sem checagem de ator; rollback em comentario com delimitadores trocados e ON CONFLICT que sobrescreve `dnd_hours` alheio.

ARQUIVOS QUE PODE TOCAR
- supabase/migrations/<HOJE>_talkx_n102_window_fixes.sql (nova; versao AAAAMMDDHHMMSS de hoje, maior que o maximo do ledger e >= generated_at de supabase/schema-catalog.json)
- scripts/db-audit/talkx-n102-window.test.sh (novo; usa retry-disposable-postgres-test.sh como os demais)
- .github/workflows/db-guard.yml (so a linha de registro do .test.sh novo)
- supabase/migrations/20261009203548_talkx_campaigns_send_weekdays_dnd.sql (leitura: vem no cherry-pick, nao editar; a correcao vai na migration nova)
Fora desta lista: nao tocar. Scheduler e hook estao no cartao-irmao. Achado em outro arquivo vira comentario no cartao.

CRITERIO DE PRONTO
1. Cast convertido via texto ou validado elemento a elemento; valor fora de 0..6 ou nao-inteiro rejeitado com 22023 (o .test.sh falha sem a correcao e passa com ela).
2. `p_at` convertido com AT TIME ZONE do fuso da campanha antes de weekday e DND; ISODOW e DOW consistentes (caso America/Sao_Paulo coberto no teste).
3. `window_open` sem GRANT a authenticated (so service_role) ou com checagem de ator; check-secdef-public-execute verde.
4. Rollback executavel em Postgres descartavel e reversivel: ida e volta restauram o schema e preservam `dnd_hours` pre-existente de outro dono.
5. `.test.sh` registrado no db-guard.yml, vermelho sem a correcao e verde com ela, com o log da execucao no relato.

· área migrations ·

O QUE NAO MUDAR: scheduler, hook e teste Deno (cartao-irmao); nomes das colunas; default de `dnd_hours`. Relato lista so o que o diff contem, com numeros conferidos.