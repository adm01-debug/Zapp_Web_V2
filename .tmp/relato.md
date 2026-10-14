Especialista: worker

# 2a passada do doc 13 (paridade V3->V2): PARTES 3 e 4 em docs/audits

## O que mudou e por quê
Desdobramento de t_d8a62e3e (que entregou PARTES 1/2 + plano e foi dividido pelo limite de 90000 caracteres adicionados do `hermes-tarefa-fechar`). Este cartão grava o resto da segunda passada do doc 13, cópia VERBATIM dos originais:
- `docs/audits/AUDITORIA_PARIDADE_V3_DOC_13_2026-10-13_PARTE3_MOTION_EMPTY_MOBILE.md` (novo): copiado de `~/hermes-workspaces/.assets/paridade-ui2/achados_3_motion_empty_mobile.md`.
- `docs/audits/AUDITORIA_PARIDADE_V3_DOC_13_2026-10-13_PARTE4_V2_PROPRIA.md` (novo): copiado de `~/hermes-workspaces/.assets/paridade-ui2/achados_4_v2_propria.md`.
Nenhuma vírgula do conteúdo técnico foi alterada (só o nome do arquivo de destino). Não toquei em código: o diff são 2 markdown novos.

## Prova
- Critério 1 (byte a byte): `sha256sum` hoje, origem vs destino, 2 pares batendo:
  - PARTE3 `fc8d4013aab3910fcefc5997e221a0e15002f0728d786f0acda579f5efd7de70` (origem = destino)
  - PARTE4 `498bc8d3ca4d5b385ae9e03dcdee5d7f702bc539d16186e5b7b9cfcbdd53da93` (origem = destino)
- Critério 2 (sem segredo/dado pessoal): padroes de segredo do revisor (JWT, Bearer, chaves de API, referencia de banco real, telefone BR) passados nos 2 arquivos -> nenhuma linha; o único telefone é o exemplo sintético de teste da PARTE3 linha 164 (`"11999990000"`), que o cartão proíbe alterar.
- Critério 3 (`zapp-verify . --rapido` verde): NÃO comprovado por execução — falha de AMBIENTE. Comando: `zapp-verify . --rapido` (execuções nesta retentativa: 1 direta + 3 dentro do `hermes-tarefa-fechar`; mais as 2 da tentativa anterior; todas com a MESMA assinatura).
  - Linhas de resultado: `FALHOU tipos 621s` / `790s` / `609s`, sempre com `VERIFY: VERMELHO em tipos` e `EXIT=1`; o próprio fechar fechou com `ERRO: verificação falhou (...) FECHAR_EXIT=1`.
  - Causa, no log: `tc-rapido.sh: line 21: <pid> Killed node node_modules/typescript/bin/tsc ...` -> `tc-rapido: tsc saiu 137 em app (falha de execução, NÃO é aprovação)`; o refazimento pelo ratchet completo (`tsc -b`) também não executou (`tsc -b falhou com exit null`). Exit 137 = SIGKILL do kernel (OOM), não reprovação de tipo.
  - Log completo: `.tmp/verify-2610131926e08b.log`.
  - `jev-juiz falha .tmp/verify-2610131926e08b.log` -> `environment (certeza 0.74; rodar de novo ajuda: 0.55). Parece AMBIENTE ... rode de novo uma vez; se repetir, registre no relato e siga sem mexer no código`. Rodei de novo e repetiu: por isso o registro aqui, sem mexer em código.
  - O juiz adversarial do `hermes-tarefa-fechar` (`.tmp/.juizc-4c5a0d0719...`) já deu `{"estado": "ok", "avisos": []}` para o commit deste relato: o bloqueio é só a etapa `tipos` da verificação.
  - Contexto medido da máquina: 47Gi de RAM com 37-43Gi em uso, swap de 8Gi cheio, load average 44-86 em 24 vCPU, e a etapa `tipos` espera vaga no semáforo `zapp-sem pool 'pesado' (3)` com ~24-31 agentes na fila (espera medida de 500s a 39min) antes de o `tsc` ser morto. O diff deste cartão é só 2 markdown; nada no meu diff pode causar OOM no `tsc`.

## O que NÃO fiz e por quê
- Não alterei nenhum caractere dos documentos: igualdade byte a byte à origem é o critério de pronto e o cartão proíbe editar (inclusive o telefone sintético de teste).
- Não toquei em código nem contornei a fila/semáforo; não consultei banco de produção.
- O critério 3 segue vermelho apenas por execução do verificador (OOM/kernel), não pelo diff. Decisão pedida ao coordenador: re-rodar o `zapp-verify . --rapido` quando a máquina estiver livre, ou aceitar a entrega pelo laudo de AMBIENTE do `jev-juiz`.
