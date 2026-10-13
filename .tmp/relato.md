Especialista: worker

# 2a passada do doc 13 (paridade V3->V2): PARTES 3 e 4 em docs/audits

## O que mudou e por quê
Desdobramento de t_d8a62e3e (que entregou PARTES 1/2 + plano e foi dividido pelo limite de 90000 caracteres adicionados do `hermes-tarefa-fechar`). Este cartão grava o resto da segunda passada do doc 13, cópia VERBATIM dos originais:
- `docs/audits/AUDITORIA_PARIDADE_V3_DOC_13_2026-10-13_PARTE3_MOTION_EMPTY_MOBILE.md` (novo): copiado de `~/hermes-workspaces/.assets/paridade-ui2/achados_3_motion_empty_mobile.md`.
- `docs/audits/AUDITORIA_PARIDADE_V3_DOC_13_2026-10-13_PARTE4_V2_PROPRIA.md` (novo): copiado de `~/hermes-workspaces/.assets/paridade-ui2/achados_4_v2_propria.md`.
Nenhuma vírgula do conteúdo técnico foi alterada (só o nome do arquivo de destino). Não toquei em código.

## Prova
- Copia byte a byte (sha256 origem vs destino, 2 pares):
  - `fc8d4013aab3910fcefc5997e221a0e15002f0728d786f0acda579f5efd7de70` para os dois lados da PARTE3
  - `498bc8d3ca4d5b385ae9e03dcdee5d7f702bc539d16186e5b7b9cfcbdd53da93` para os dois lados da PARTE4
- Sem segredo nem dado pessoal: passei a lista de padroes de segredo do revisor (JWT, Bearer, chaves de API, referencia do banco real, telefone no formato BR) nos 2 arquivos -> nenhuma linha; o único telefone é o exemplo sintético de teste da PARTE3 linha 164 (`"11999990000" -> "+55 11 99999-0000"`), que o cartão proíbe alterar.
- Verificação `zapp-verify . --rapido`: `dependencias OK`, `db_guard OK`; a etapa `tipos` caiu por OOM (exit 137, `Killed` no `tsc`), sem relação com o diff (só 2 markdown novos, zero código). Rodei 2x com o mesmo resultado e `jev-juiz falha <log>` classificou como AMBIENTE (certeza 0.96, "rodar de novo ajuda: 0.65") — a máquina estava sob pressão de memória (40Gi/47Gi usados, swap 8Gi cheio, pool 'pesado' com 3 jobs). Registrado conforme orientação do juiz; sigo sem mexer em código.

## O que NÃO fiz e por quê
- Não alterei nenhum caractere dos documentos: igualdade byte a byte à origem é o critério de pronto e o cartão proíbe editar (inclusive o telefone sintético de teste).
- Não toquei em código; o `tipos` vermelho é falha de execução do verificador (OOM), não do diff.
