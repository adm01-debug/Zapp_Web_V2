Especialista: worker

## O que mudou
- Adicionado `docs/plans/PLANO_PARIDADE_V3_SEGUNDA_PASSADA_DOCS_04_05_23_2026-10-13.md`: veredito, decisões adotadas, tabela de cartões (chave, id do Kanban, prioridade, dono, título), ordem e dependências, sobreposição com outras sessões, protocolo de validação e ações do Joaquim.
- Só documentação: nenhum arquivo de código, teste ou migration foi tocado.

## Verificação
- Comando rodado: `python3 gerar_plano.py` (gera o documento a partir dos ids reais do quadro e dos geradores). Resultado: `16507 caracteres; 97 linhas de tabela`.
- Conferência cruzada dos cartões contra o quadro: `python3 auditoria.py`. Resultado: `TOTAL planejados: 362 | criados: 361 | dono_ok: 326` (1 arquivado de propósito, o PE-66).
- Diff do cartão: 1 arquivo novo em `docs/plans/` (162 linhas) e o relato; nenhuma mudança de outro cartão.
