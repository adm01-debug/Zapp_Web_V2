# Anexos da auditoria técnica de 2026-12-25

Detalhe de [`AUDITORIA_TECNICA_20_DIMENSOES_2026-12-25.md`](../AUDITORIA_TECNICA_20_DIMENSOES_2026-12-25.md): o item a item de cada dimensão, as métricas e o cartão de cada ação (impacto, esforço, arquivos e critério de aceite).

| Anexo | Dimensões | Códigos de ação |
|---|---|---|
| [A](A-arquitetura-manutenibilidade-qualidade.md) | 1 Arquitetura · 12 Manutenibilidade · 15 Qualidade de código | A1–A10 · M1–M13 · Q1–Q11 |
| [B](B-tipagem-validacao-negocio.md) | 18 Tipagem · 19 Validação · 11 Lógica de negócio | T1–T10 · V1–V9 · L1–L10 |
| [C](C-autenticacao-autorizacao-seguranca.md) | 2 Autenticação · 3 Autorização · 16 Segurança | A1–A13 · B1–B12 · S1–S13 |
| [D](D-testes-cicd-operacoes.md) | 17 Testes · 5 CI/CD · 20 Operações | T1–T14 · C1–C15 · O1–O10 |
| [E](E-integridade-logs-observabilidade-operacionalidade.md) | 6 Integridade de dados · 9 Logging · 10 Observabilidade · 13 Operacionalidade | A6-x · A9-x · A10-x · A13-x |
| [F](F-performance-documentacao-infraestrutura.md) | 14 Performance · 7 Documentação · 8 Infraestrutura | P1–P11 · D1–D13 · I1–I14 |
| [G](G-banco-de-dados-ao-vivo.md) | 4 Banco de dados e a conferência ao vivo | B1–B9 |

Os códigos se repetem entre anexos (há um A1 no A e outro no C). Cite sempre com o anexo: "A1 do Anexo C".

## Como ler

- **A nota que vale é a do relatório principal.** Os anexos A a F trazem a nota proposta por cada frente de leitura; o cabeçalho de cada um diz a nota final e o que a conferência ao vivo corrigiu.
- **Código lido em `d85cd2f7`.** As linhas citadas valem para esse commit.
- **Medições ao vivo de 25/12/2026**, só leitura (`SELECT` no banco, API do GitHub e da Vercel).
- **Scripts em `/tmp/...`** citados nos comandos foram auxiliares da medição e não estão versionados.
- **Sem valor de segredo e sem dado pessoal.** Segredo aparece por nome, arquivo e linha.
