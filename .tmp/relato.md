Especialista: worker

## O que mudou e por quê

- `docs/plans/PLANO_PARIDADE_V3_DOC_16_SEGUNDA_PASSADA_2026-10-13.md` (NOVO): cópia byte a byte de `~/hermes-workspaces/.assets/paridade-16/PLANO_PARIDADE_V3_DOC_16_SEGUNDA_PASSADA_2026-10-13.md` — plano da auditoria de paridade V3→V2 do doc 16 (components/connections e components/dashboard), segunda passada.
- `docs/audits/AUDITORIA_PARIDADE_V3_DOC_16_2026-10-13_PARTE1_CONEXOES_CARTAO_QR.md` (NOVO): cópia de `achados_1_conexoes_cartao_qr.md`.
- `docs/audits/AUDITORIA_PARIDADE_V3_DOC_16_2026-10-13_PARTE2_CONEXOES_CONFIG.md` (NOVO): cópia de `achados_2_conexoes_config.md`.
- `docs/audits/AUDITORIA_PARIDADE_V3_DOC_16_2026-10-13_PARTE3_DASHBOARD_GERAL.md` (NOVO): cópia de `achados_3_dashboard_geral.md`.
- `docs/audits/AUDITORIA_PARIDADE_V3_DOC_16_2026-10-13_PARTE4_DASHBOARD_SLA_SENTIMENTO.md` (NOVO): cópia de `achados_4_dashboard_sla_sentimento.md`.

Conteúdo não foi reescrito nem recebeu prosa nova: os arquivos são idênticos aos originais. Nada de código foi tocado.

## Entrega dividida (regra do fechar)

O cartão pede 6 arquivos (~101 mil caracteres somados). O `hermes-tarefa-fechar` recusa diff de um único cartão acima de 90000 caracteres adicionados ("divida a entrega"). Este cartão fica com o plano + PARTE1..PARTE4 (5 arquivos, ~75,6 mil caracteres medidos com `wc -m`); a PARTE5 (INVENTARIO_TESTES, ~25,8 mil caracteres) foi para o cartão filho **t_5b587a52**, com os mesmos nomes exatos, para os 6 arquivos entrarem versionados na `dia` sem estourar o limite. Mesmo desdobramento já usado no cartão irmão t_87779b15 (doc 06). Resultado combinado: 6/6 arquivos entram versionados na `dia` — 5 neste cartão e o 6º (PARTE5) no filho t_5b587a52, com os nomes exatos pedidos pelo cartão.

## Prova

- cópia idêntica: `diff -q <origem> <destino>` para os 6 pares → sem saída (byte a byte iguais), seguido de `plano OK / p1 OK / p2 OK / p3 OK / p4 OK / p5 OK`. Faço isso antes da divisão; a PARTE5 continua idêntica à origem no arquivo de origem.
- arquivos que entram neste commit existem e têm os nomes exatos: `wc -m` nos 5 arquivos → `75617 total`.
- varredura de segredo/dado real nos 6 arquivos: procurei JWT (`eyJ`), chaves `sb_`/`sk_`, `service_role`, atribuição de credencial e atribuição de senha — nenhum resultado (rc=1 em todas); a referência do banco de produção não aparece (grep sem resultado); nenhum CPF e nenhum e-mail. A única ocorrência parecida com telefone é o placeholder de UI `"+55 11 99999-0000"` citado em `PARTE1` (linha 19), que é string de exemplo do próprio código, não dado pessoal.
- verificação rápida (`zapp-verify --rapido`) e demais FATOS MEDIDOS: no bloco gerado pelo fechar abaixo.

## O que NÃO fiz e por quê

- Não alterei o conteúdo técnico nem escrevi prosa nova nos relatórios: o cartão proíbe.
- Não abri cartões para as lacunas apontadas na auditoria: este cartão é só publicar o documento.
- Não toquei em código nem em arquivo fora de `docs/plans/` e `docs/audits/`.
