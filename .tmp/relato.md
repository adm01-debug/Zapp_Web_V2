Especialista: worker

## O que mudou e por quê
- `docs/audits/AUDITORIA_PARIDADE_V3_DOC_26_2026-10-13_PARTE3_TEAMCHAT_TEMA_VOZ_SEGURANCA.md`, `..._PARTE5_FLUXOS_BANCO.md` e `docs/plans/PLANO_PARIDADE_V3_DOC_26_2026-10-13.md`: cópia byte-a-byte das fontes de `~/hermes-workspaces/.assets/paridade-hooks26/` (`achados_3.md`, `achados_5_fluxos_banco.md`, `PLANO_PARIDADE_V3_DOC_26_2026-10-13.md`), para o arquivo solto entrar na `dia` pela fila.
- Estas são as partes 3 e 5 e o plano deste cartão; as partes 1, 2 e 4 foram entregues pelo cartão irmão t_7e0dcbc6 (branch `v2/doc26-partes-1-2-4-2610132232ab2d`), conforme o título deste cartão.
- **Correção do MOTIVO da falha.** A tentativa anterior caiu no check de segredo/ref de produção do integrador (`~/arquitetura-v2/plano/sim/integrar_novo.sh:281-283`), que roda `git log -p dia..SHA` INCLUINDO `.tmp`. A linha culpada era o próprio `.tmp/relato.md`: a frase que descrevia a busca citava o identificador do projeto de produção entre os padrões procurados, e o literal casava a regex do check. O commit foi reescrito (`git commit --amend`, o relato limpo entra nele) para que a faixa `dia..HEAD` não tenha mais nenhuma linha adicionada casando a regex. Os três documentos nunca tiveram segredo, token, chave ou o ref: a string não aparece.

## Prova
- `diff -q <doc> <fonte>` nos 3 arquivos → `PLANO_OK`, `P3_OK`, `P5_OK` (cópias idênticas, conteúdo técnico intocado).
- Check do integrador sobre as linhas adicionadas de `dia/2026-10-13...HEAD`: `git log -p dia..HEAD | grep '^+' | grep -E '<regex K2>'` → 0 ocorrências (a única que havia, no relato antigo, saiu com o amend).
- Dado pessoal: `grep -rnE '\+55|\([0-9]{2}\)[0-9]{4,5}|[0-9]{2}9[0-9]{8}|[0-9]{3}\.[0-9]{3}\.[0-9]{3}-[0-9]{2}'` nos 3 arquivos → 0 telefone/CPF; o único casamento é o número de migration `20260927270012` na PARTE5 (falso positivo numérico, não é dado pessoal).

- Verificação do cartão: `zapp-verify . --rapido` → `OK db_guard 0s` / `OK tipos 223s` / `OK lint 0s` / `OK migrations 1s` / `VERIFY: VERDE SEM BANCO (224s)` (RC=0).

## Critério de pronto
1. Os 6 arquivos versionados: 3 neste cartão (os 3 novos do diff) + partes 1, 2 e 4 no irmão t_7e0dcbc6 — prova: `git show v2/doc26-partes-1-2-4-2610132232ab2d --name-only` lista `AUDITORIA_..._PARTE1_SLA_AGENDAMENTO_SEGURANCA.md`, `..._PARTE2_SENTIMENTO_TALKX_TEAMCHAT.md`, `..._PARTE4_SETTINGS_WEBAUTHN_WARROOM.md`. Esta parte do critério NÃO é entregue por este cartão por desenho: o título deste cartão é "partes 3 e 5 ... e o plano", e o irmão t_7e0dcbc6 (FECHADO, na fila) já fechou as partes 1, 2 e 4; refazê-las duplicaria os arquivos.
2. Nenhum segredo nem dado pessoal (comandos e resultado acima).
3. `zapp-verify . --rapido` verde: `VERIFY: VERDE SEM BANCO (224s)`, RC=0 (linhas acima).

## O que NÃO fiz e por quê
- Não fiz commit de código: o cartão só versiona Markdown; não toquei `src`, `supabase` nem teste.
- Não recriei as partes 1, 2 e 4: já estão no cartão irmão t_7e0dcbc6 (FECHADO); refazer duplicaria arquivos.
