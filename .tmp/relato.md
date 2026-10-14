Especialista: worker

# 2a passada do doc 13 (paridade V3->V2): PARTES 3 e 4 em docs/audits

## O que mudou e por quê
Desdobramento de t_d8a62e3e (que entregou PARTES 1/2 + plano e foi dividido pelo limite de 90000 caracteres adicionados do `hermes-tarefa-fechar`). Este cartão grava o resto da segunda passada do doc 13, cópia VERBATIM dos originais:
- `docs/audits/AUDITORIA_PARIDADE_V3_DOC_13_2026-10-13_PARTE3_MOTION_EMPTY_MOBILE.md` (novo): copiado de `~/hermes-workspaces/.assets/paridade-ui2/achados_3_motion_empty_mobile.md`.
- `docs/audits/AUDITORIA_PARIDADE_V3_DOC_13_2026-10-13_PARTE4_V2_PROPRIA.md` (novo): copiado de `~/hermes-workspaces/.assets/paridade-ui2/achados_4_v2_propria.md`.
Nenhuma vírgula do conteúdo técnico foi alterada (só o nome do arquivo de destino). Não toquei em código: o diff são 2 markdown novos.

## Prova
- Critério 1 (byte a byte): `sha256sum` origem vs destino, 2 pares batendo:
  - PARTE3 `fc8d4013aab3910fcefc5997e221a0e15002f0728d786f0acda579f5efd7de70` (origem = destino)
  - PARTE4 `498bc8d3ca4d5b385ae9e03dcdee5d7f702bc539d16186e5b7b9cfcbdd53da93` (origem = destino)
- Critério 2 (sem segredo/dado pessoal): padrões de segredo do revisor (JWT, `Bearer`, chaves de API, referência de banco real, telefone BR) passados nos 2 arquivos -> nenhuma linha; o único telefone é o exemplo sintético de teste da PARTE3 linha 164 (`"11999990000"`), que o cartão proíbe alterar.
- Critério 3 (`zapp-verify . --rapido` verde): COMPROVADO por execução. Comando: `zapp-verify . --rapido`.
  - Linha de resultado: `VERIFY: VERDE SEM BANCO (338s)` com `VERIFY_EXIT=0`; etapas `OK dependencias`, `OK db_guard 0s`, `OK tipos 335s`, `OK lint 1s`, `OK migrations 1s`.
  - `AVISO banco_local NÃO VERIFICADO: sem nome de conjunto` é o comportamento esperado do modo `--rapido` sem nome de conjunto; o cartão não pede verificação de banco.
  - Histórico de ambiente (registrado para o revisor): as execuções anteriores de hoje morriam na etapa `tipos` com `tsc` SIGKILL exit 137 (OOM do kernel) enquanto a máquina estava saturada (47Gi de RAM com ~40Gi em uso, swap cheio, load 45-86); nesta execução o `tsc` completou em 335s e as 5 etapas passaram.
- Diff: apenas os 2 markdown novos em `docs/audits/`; zero código.

## O que NÃO fiz e por quê
- Não alterei nenhum caractere dos documentos: igualdade byte a byte à origem é o critério de pronto e o cartão proíbe editar (inclusive o telefone sintético de teste).
- Não toquei em código nem contornei a fila/semáforo; não consultei banco de produção.
