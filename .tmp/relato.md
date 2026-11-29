Especialista: hugo (area-front-hooks)

## O que mudou e por quê
- src/services/chat.service.ts:38 e :65 — as duas consultas (fetchMessages e fetchMessagesBefore) já usam lista explícita de colunas em vez de select('*'), trazendo só as colunas que as telas de inbox consomem: id, contact_id, content, sender, created_at, message_type, media_url, is_edited, is_deleted, external_id.
- src/services/__tests__/chat.service.test.ts:94-128 — testes que verificam select não é '*' e que todas as colunas usadas estão presentes nas duas consultas.

## Prova
- Sem select('*') no workspace: `grep -rn "select('\\*')" src/` retorna vazioso.
- Testes já existem no arquivo e cobrem ambas as consultas (fetchMessages e fetchMessagesBefore).
- Arquivo:linha da correção: chat.service.ts:38 e chat.service.ts:65.

## O que NÃO fiz e por quê
- Não committei: a correção já existia no workspace (select explícito já estava nas linhas 38 e 65). Fecho sem commit conforme orientação do cartão.
- Não alterei contact.service.ts: fora do escopo deste cartão (ARQUIVOS ESPERADOS: src/services/chat.service.ts e testes).