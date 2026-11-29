ESPECIALISTA DA ÁREA: workersql (banco de dados, migrations e RLS). Abra a skill de área do seu perfil antes de editar. Comece o relato com a linha `Especialista: workersql`.
Origem: auditoria de paridade V3 -> V2 (docs/audits/AUDITORIA_PARIDADE_V3_CHAT_UI_PARTE1_2026-10-11.md) e decisão do Joaquim em 11/10/2026 (faixa C aprovada: tudo será implementado). Antes de mexer, confira no código ATUAL (dia/2026-10-11) o que já existe; reaproveite o que houver e relate. Se o defeito/lacuna já estiver resolvido, escreva isso em .tmp/relato.md com a prova e feche sem commit de código.

REGRAS DE BANCO: migration ADITIVA em supabase/migrations/ (timestamp posterior ao último). RLS ligada em toda tabela nova, com política explícita (nada de USING (true)). Funções SECURITY DEFINER com SET search_path = pg_catalog, public e checagem de auth.uid(); GRANT só ao papel necessário (REVOKE do público). Papéis: usar is_admin(), is_admin_or_supervisor() ou has_role(). Nenhum dado pessoal (telefone, texto de mensagem) em log ou auditoria. Siga o fluxo de banco do repositório (docs/hermes/FLUXO-HERMES.md, scripts/db-audit, db:guard, ledger de migrations) e atualize os tipos gerados no mesmo cartão. Teste de permissão obrigatório: quem pode, quem não pode e anônimo.

PROBLEMA
A V2 só guarda o último status e a contagem (messages.status, status_updated_at, delivery_attempt_count). O erro do provedor de cada tentativa se perde, então o Histórico de envio não consegue dizer por que falhou.

O QUE FAZER
1. Criar public.message_attempts(id uuid pk default gen_random_uuid(), message_id uuid not null references public.messages(id) on delete cascade, attempt_no int not null, outcome text not null check (outcome in ('claimed','sent','failed_retryable','failed_final')), error_code text, error_message text (máx. 500 caracteres, já sanitizado), provider_status int, provider_response jsonb (sanitizado), duration_ms int, created_at timestamptz not null default now(), unique (message_id, attempt_no, outcome)) com índice em (message_id, created_at).
2. RLS: SELECT direto na tabela SÓ para is_admin() (o payload do provedor pode ter dado pessoal). Nenhum INSERT/UPDATE/DELETE direto para authenticated.
3. Criar função public.log_message_attempt(p_message_id uuid, p_attempt_no int, p_outcome text, p_error_code text, p_error_message text, p_provider_status int, p_provider_response jsonb, p_duration_ms int) SECURITY DEFINER, executável SÓ pelo service_role (a Edge). Idempotente pela chave única.
4. Criar função public.list_message_attempts(p_message_id uuid) que devolve attempt_no, outcome, error_code, error_message e created_at (SEM provider_response) para quem consegue ler a mensagem pela RLS de messages; admin pode pedir também provider_response por uma segunda função list_message_attempts_admin(p_message_id) restrita a is_admin().
5. Testes de permissão: agente com acesso lê o resumo; agente sem acesso à conversa não lê; só admin lê provider_response; authenticated não insere; anônimo nada.

ARQUIVOS QUE PODE TOCAR
- supabase/migrations/<timestamp>_message_attempts.sql
- testes de banco na pasta que o repositório usa (supabase/tests/ ou equivalente)
- src/integrations/supabase/types.ts (gerado, conforme o fluxo)

CRITÉRIO DE PRONTO
1. Tabela, funções e RLS criadas e registradas no ledger.
2. Testes de permissão verdes (acesso, sem acesso, admin, anônimo).
3. db:guard e zapp-verify . --rapido verde.
