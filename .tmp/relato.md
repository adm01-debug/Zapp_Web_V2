Especialista: worker (sql) (area-sql-banco)

## O que mudou e por quê (4 arquivos no diff, 1 deles de teste)
- supabase/migrations/20261011155015_contact_tags_atomic.sql — cria as RPCs
  public.add_contact_tag(p_contact_id uuid, p_tag text) returns text[] e
  public.remove_contact_tag(uuid, text) returns text[], SECURITY DEFINER,
  SET search_path = pg_catalog, public, EXECUTE só para authenticated/service_role
  (REVOKE de PUBLIC/anon). A leitura-escrita de contacts.tags roda DENTRO de um único
  UPDATE (append + teste de idempotência na MESMA sentença): sob READ COMMITTED a linha é
  travada e a sentença é reavaliada sobre a versão mais nova, então duas sessões que
  adicionam tags diferentes não perdem escrita (lost update) e a repetida não duplica.
  Autorização pela MESMA régua do contato (require_contact_edit_permission; anon barrado
  antes). Normalização: btrim, teto de 40 caracteres, vazio recusado. Mudança real grava
  um evento em audit_logs com apenas a tag (sem dado pessoal); no-op (tag já presente/
  ausente) NÃO audita. Migration aditiva: nenhuma tabela, coluna, gatilho ou RLS mudou.
- src/integrations/supabase/types.ts — entradas geradas add_contact_tag / remove_contact_tag.
- scripts/db-audit/wa-tag-and-status-authorization.test.sh — BLOCO C no mesmo container
  descartável, sobre as migrations REAIS (a 20260930090000, que traz
  require_contact_edit_permission, e a nova), como authenticated, anon e service_role —
  nunca como postgres. C0 é o contra-exemplo (leitura-depois-escrita PERDE a tag da
  corrida); C3/C4 são a concorrência de verdade (duas conexões; a segunda espera o lock e
  reavalia): as duas tags sobrevivem e a duplicata entra uma vez.
- .tmp/relato.md — este relato.

## Por que toquei um teste que o cartão não nomeia
O cartão lista "testes de banco" (genérico) e há 112 .test.sh no repositório. Estendi o
teste JÁ registrado em .github/workflows/db-guard.yml (linha 294) em vez de criar um
arquivo novo porque um .test.sh novo exigiria passo no db-guard.yml (área do worker ci) e
entrada na ALLOWLIST de scripts/ci/check-test-inventory.mjs — sem isso o db:guard reprova
o teste como órfão. O assunto é o mesmo (autorização das RPCs de contato), então o BLOCO C
reusa o container, a fixture e os helpers existentes. A migration nova entra no mesmo
container, aplicada com psql_file, exatamente como as demais.

## Efeito colateral do UPDATE em contacts (ponto 3 do juiz)
Existe o gatilho update_contacts_updated_at (20251215024517) que regrava updated_at em
BEFORE UPDATE. Aqui NÃO há o caso do backfill de 06/10: meu UPDATE toca UMA linha e só
quando a tag realmente muda (o WHERE tem NOT EXISTS/EXISTS). Quando muda, updated_at
avançar é o comportamento correto (o UPDATE direto do cliente já o disparava). A sentença
grava updated_at = now() explicitamente, então o efeito vale também sem o gatilho (é o
caso do container do teste). Provado no próprio run:
  - C2: no-op (repetir a MESMA tag em outra caixa) NÃO atualiza → updated_at fica em 2020.
  - C2b: tag NOVA avança updated_at (antes/depois) → 1.

## Convenção de caixa (divergência explicada)
O cartão diz "minúsculas". A convenção REAL de tags do repositório é comparação INSENSÍVEL
à caixa com armazenamento PRESERVANDO a caixa (src/lib/tags.ts → normalizeTag = só trim;
useContactQuickActions.hasTag compara em minúsculas; as tags vivas são VIP, Bloqueado,
wa:<id>:<Nome>). Rebaixar a caixa ao gravar mudaria VIP para vip e quebraria o nome
exibido das etiquetas de WhatsApp. Aplico minúsculas SÓ na COMPARAÇÃO de idempotência/
remoção (lower(t) = lower(p_tag)), preservando a caixa gravada — que é o que "convenção
existente de tags" significa no código. Provado no C2 (adiciona CLIENTE_VIP sobre
cliente_vip → 1 ocorrência) e no C4.

## Prova (saída real colada)
- vermelho antes → no mesmo run, o contra-exemplo C0 mostra a leitura-depois-escrita
  perdendo a tag da corrida:
  [PASS] C0 (contra-exemplo) a leitura-depois-escrita PERDEU a tag concorrente
- verde depois → bash scripts/db-audit/wa-tag-and-status-authorization.test.sh:
  [PASS] C3 concorrencia: as DUAS tags sobrevivem
  [PASS] C4 concorrencia: a duplicata entra UMA vez
  [PASS] C6 agent sem carteira -> add em contato ALHEIO recusado
  [PASS] C7 anon -> add negado
  [PASS] C10 detalhes sem nenhuma outra chave (sem dado pessoal)
  [OK] contrato de autorizacao L1/L2 + RPCs atomicas de tag verificados
- zapp-verify . --rapido → VERIFY: VERDE SEM BANCO (113s)  [sem nome de conjunto: o banco
  local não entra nessa etapa, é assim que o fechar chama].

## O que NÃO fiz e por quê
- Não liguei as RPCs ao cliente (src/hooks/inbox/useContactQuickActions.ts e
  src/services/contact-bulk.service.ts são do worker hooks): deixei kanban_comment com o
  contrato para ele trocar o writeTags direto pela chamada às RPCs.
- Não editei supabase/schema-manifest.json (gerado do banco oficial pelo CI; regra do
  repositório é não editar à mão). O db_guard passou.
