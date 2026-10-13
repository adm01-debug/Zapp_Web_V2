Especialista: worker

## O que mudou e por quê
- docs/plans/PLANO_PARIDADE_V3_DOC_11_SEGUNDA_PASSADA_2026-10-13.md (novo): plano da 2a passada da auditoria de paridade V3->V2 do doc 11 (inbox/components raiz M-Z), copiado de ~/hermes-workspaces/.assets/paridade-11/ e com a linha de relatórios atualizada para os nomes finais versionados em docs/audits/. Conteúdo técnico inalterado.
- docs/audits/AUDITORIA_PARIDADE_V3_DOC_11_2026-10-13_PARTE1_indicadores_paineis.md (novo): relatório de achados (indicadores/painéis).
- docs/audits/AUDITORIA_PARIDADE_V3_DOC_11_2026-10-13_PARTE2_ia_voz.md (novo): relatório de achados (IA/voz).

## Prova
- Conteúdo: `diff` dos docs x origem — só a linha de relatórios do plano foi editada; os 2 achados entraram byte a byte iguais à origem (relevante: preserva os trechos de SQL citados, sem "corrigir").
- Varredura de segredo/dado pessoal nos 3 arquivos: `grep -nE 'eyJ|sk-[A-Za-z0-9]|SERVICE_ROLE|bearer |api[_-]?key|senha|password|\+55 ...|[0-9]{3}\.[0-9]{3}\.[0-9]{3}-[0-9]{2}'` → nenhuma linha casada nos 3 arquivos.
- Verificação: `zapp-verify . --rapido` → `VERIFY: VERDE SEM BANCO (352s)`; `OK tipos`, `OK lint`, `OK migrations`, `OK dependencias`, `OK db_guard`.

## Critério de pronto — "os 5 arquivos entram versionados"
- Entregues 1: o plano + PARTE1 + PARTE2 (3 dos 5), neste cartão.
- Entregues 2 (PARTE3 + PARTE4, os outros 2): cartão-filho **t_5ab44a3f** (`docs(paridade): grava as partes 3-4 da auditoria do doc 11 (2a passada)`), criado com `parents=[t_0fc9edad]` — fica em `todo` e só despacha quando este cartão fechar. Foi separado porque, somados, os 5 arquivos passam de 90000 caracteres e o `hermes-tarefa-fechar` recusaria a entrega única (aviso do cartão-folha PH-00).
- As 2 partes do filho estão preservadas, byte a byte, em ~/hermes-workspaces/.assets/paridade-11/ (achados_3/achados_4), origem que já existe e não foi alterada.

## O que NÃO fiz e por quê
- Não toquei em código (o cartão proíbe).
- Não editei o conteúdo técnico dos achados: os trechos de SQL citados entram como estão.
