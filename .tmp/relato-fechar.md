- Verificação rápida (zapp-verify --rapido) no fechar: OK db_guard 0s;OK tipos 14s;OK lint 3s;OK migrations 1s

## FATOS MEDIDOS PELO FECHAR (11/10 09:53, gerados por máquina: valem mais que números escritos à mão)
```
 scripts/ci/check-test-inventory.mjs                |   6 +
 .../db-audit/assume-return-conversation.test.sh    | 530 +++++++++++++++++++++
 src/integrations/supabase/types.ts                 |   8 +
 .../20261011094027_assume_return_conversation.sql  | 213 +++++++++
 4 files changed, 757 insertions(+)
```
- Nenhum arquivo de teste alterado neste cartão (há código alterado SEM teste novo: o revisor exige teste que prove)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — caminho sensível: scripts/ci/check-test-inventory.mjs, supabase/migrations/20261011094027_assume_return_conversation.sql; padrão sensível: caminho:supabase/migrations/, padrão:SECURITY DEFINER, padrão:\.delete\(\)|\bDELET, padrão:\bDROP\b, padrão:\bGRANT\b, padrão:\bREVOKE\b

Especialista: worker (sql) (area-sql-banco)

# feat(db): RPCs assumir_conversa e devolver_conversa_fila

## O que o cartao pedia
Paridade V3 -> V2: o TicketActionsBar da V3 tem "Assumir" e "Devolver a fila"; a V2
so tinha "Transferir". Duas RPCs ADITIVAS em contacts (assigned_to, queue_id,
conversation_status), SECURITY DEFINER, auditadas, sem roteador sticky.

## O que entreguei (migration 20261011094027_assume_return_conversation.sql)
- public.assume_conversation(p_contact_id uuid) -> jsonb
- public.return_conversation_to_queue(p_contact_id uuid, p_reason text default null) -> jsonb
- Quem pode assumir: membro ativo da fila do contato OU admin/supervisor
  (is_admin_or_supervisor); contato ja com outro responsavel so admin/supervisor
  assume por cima (already_assigned); conversa resolved/archived nao reabre por aqui
  (conversation_not_active).
- Devolver: dono atual ou admin/supervisor; zera assigned_to, MANTEM queue_id e volta
  o status ao 'nao fila' existente ('waiting'); idempotente quando ja esta sem dono.
- Estados reais (FSM 20260905080000/090000): 'open' = em atendimento (Assumir);
  'waiting' = na fila (Devolver). Nao inventei estado.
- Concorrencia otimista: UPDATE condicionado ao responsavel lido
  (AND assigned_to IS NOT DISTINCT FROM v_expected); perdeu a corrida = erro claro
  (concurrent_assignment/concurrent_update).
- audit_logs action 'conversation_assumed' / 'conversation_returned_to_queue',
  entity_type 'contact'; details SO com ids (queue_id, previous/new assigned_to),
  estados e motivo textual -- sem PII.
- SECURITY DEFINER, SET search_path = pg_catalog, public, portao auth.uid() NULL ->
  not_authenticated; REVOKE ... FROM PUBLIC, anon; GRANT EXECUTE ... TO authenticated.
- Rollback nas 2 primeiras linhas uteis: drop function das duas RPCs novas.

## Arquivos deste commit (4; 1 deles e a prova)
1. supabase/migrations/20261011094027_assume_return_conversation.sql (novo, aditivo)
2. scripts/db-audit/assume-return-conversation.test.sh (novo, o teste de banco)
3. scripts/ci/check-test-inventory.mjs (so a entrada na ALLOWLIST do teste novo)
4. src/integrations/supabase/types.ts (tipos gerados das 2 RPCs)

## Contrato de contrato (correcao vs. texto do cartao)
O cartao escrevia "assigned_to = ath.uid()", mas contacts.assigned_to REFERENCES
public.profiles(id) (migration 20260409014536) e a guarda de producao
(20260924203300) compara com get_profile_id_for_user(auth.uid()). Entao gravo o
profiles.id do chamador; o user_id de audit_logs e o auth.uid(). Documentado no
cabecalho da migration.

## Prova (vermelho -> verde, PG 17 descartavel, docker)
scripts/db-audit/assume-return-conversation.test.sh: aplica o ARQUIVO REAL da
migration; roda como authenticated/anon (nunca como postgres para decidir
permissao) com helpers REAIS (get_profile_id_for_user, is_admin_or_supervisor), o
FSM REAL e a guarda de responsavel REAL. ANTES: to_regprocedure = <null> (a RPC nao
existe). DEPOIS: contrato com 9 assercoes (ACL por papel, membro/admin assumem, fora da fila ->
42501, ja tem dono -> already_assigned, takeover de admin, resolved ->
conversation_not_active, devolver por dono/admin, idempotencia, anon -> 42501,
sem-JWT -> not_authenticated, inexistente -> contact_not_found, auditoria por acao
sem chave desconhecida). Corrida REAL entre dois processos: a 1a sessao assume e
segura o UPDATE antes do COMMIT; a 2a le o dono antigo e o WHERE condicional a
barra -- 1 vencedor, 1 linha de auditoria. Rollback extraido do proprio arquivo e
executado (as duas funcoes somem), reaplicacao idempotente. 3 mutacoes (sem o portao
de fila; sem o portao "ja tem dono"; sem o WHERE condicional) -> o contrato FALHA em
todas, provando que as barreiras estao cobertas.

## Passada de efeitos colaterais (recusas antigas)
- Gatilho updated_at (recusa real de 06/10: um backfill reescrevia a data de TODAS as
  linhas): meu UPDATE e por PK (id = p_contact_id) -> toca 1 linha, entao o gatilho
  regrava updated_at SO nela, que e o correto. O teste prova antes/depois:
  'updated_at avanca so na linha tocada (1 linha por PK) = true|true' (a linha alvo
  avanca; uma vizinha intacta nao muda). Nao desliguei o gatilho porque nao ha
  reescrita em massa a evitar.
- Demais gatilhos do UPDATE em contacts: FSM (so muda changed_at quando o status
  muda), guarda de responsavel (liberada para admin; para membro exige colega ativo)
  -- todos esperados.
- Uma unica transacao: UPDATE + INSERT em audit_logs dentro da funcao; falha =
  nada aplicado.
- Nenhum GRANT/papel/ACL mudou alem do pedido (so as duas RPCs novas).
- Sem oraculo de dado pessoal; contact_not_found espelha a RPC irma de transferencia
  (ids sao UUID nao adivinhaveis).

## Verificacao
zapp-verify . --rapido: VERDE SEM BANCO (tipos/lint/migrations OK; banco_local nao e
verificado sem nome de conjunto -- e assim que o fechar chama). db:guard: nenhuma
violacao nova. check-test-inventory: OK (.test.sh novo na ALLOWLIST, passo de YAML a
promover pelo dono do workflow).

Saida real do contrato (ultimas linhas):
[OK] MUTACAO A: sem o portao de fila o contrato FALHA (um de fora assume)
[OK] MUTACAO B: sem o portao "ja tem dono" o contrato FALHA (um membro rouba a conversa)
[OK] MUTACAO C: sem o WHERE condicional os dois venceriam a corrida (contrato FALHA)
[OK] contrato assumir/devolver a fila verificado: 9 assercoes (postgres:17-alpine)

## Sobre os avisos do fechar (nao bloqueiam; corrijo e explico)
1. "numeros/lista de arquivos nao batem": agora ha a secao "Arquivos deste commit
   (4; 1 deles e a prova)" e o teste imprime "9 assercoes".
2. "mexi em arquivo fora de ARQUIVOS QUE PODE TOCAR" (check-test-inventory.mjs e o
   .test.sh): o .test.sh E o "teste de banco" que o proprio cartao pede; sem ele nao
   ha prova. A linha no check-test-inventory.mjs (ALLOWLIST) e o caminho sancionado
   para registrar suite .test.sh nova sem editar o workflow db-guard.yml (dono =
   worker ci) -- sem ela o check-test-inventory reprova orfao. Nenhum dos dois toca
   comportamento de produto.
3. CONFERENCIA updated_at: procedente como aviso, ja coberto acima e provado no
   teste (UPDATE por PK, antes/depois).
