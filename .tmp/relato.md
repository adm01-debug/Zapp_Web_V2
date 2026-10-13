Especialista: worker

## O que mudou e por quê
- docs/audits/AUDITORIA_PARIDADE_V3_DOC_07_2026-10-13_PARTE4_INVENTARIO.md (novo): cópia byte a byte de `~/hermes-workspaces/.assets/paridade-07/achados_4_inventario.md` (recorte INVENTÁRIO ESTRUTURAL da 2ª passada do doc 07), conforme o cartão. Único arquivo tocado.

## Prova
- identidade byte a byte: `md5sum <origem> <destino>` → `d40d7071f0fcac35268177995c246384` nos dois; `diff -q <origem> <destino>` → `IDENTICO` (sem saída).
- tamanho: `wc -c` do destino = 29159 (= bytes gravados).
- segredo/dado pessoal: `grep -nEi` por JWT/Bearer/sk_live/AKIA/PRIVATE KEY/telefone BR/CPF/e-mail → exit 1 (nenhum casamento). O único texto sensível é descrição de código (`apikey`), já conhecida pelo cartão-pai.
- `zapp-verify . --rapido`: ver bloco FATOS MEDIDOS PELO FECHAR abaixo.

## O que NÃO fiz e por quê
- Não alterei o plano nem nenhum outro arquivo (nem código): o cartão determina só a PARTE4; o plano e as PARTES 1–3 vieram no cartão-pai t_43560f34.
