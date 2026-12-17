# S46 — Lição no CLAUDE.md
- **Estado**: ✅ IMPLEMENTADO (13/12/2026)
- **Prioridade**: P3
- **Anexo**: 04 · **Seção**: 3.4 SalesView + Journey 50 (02/10)
## Descrição e origem
Lição no CLAUDE.md.
> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/04-contatos-crm-email.md` (3.4 SalesView + Journey 50 (02/10)).
## Estado real conferido
- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Lição correta
- **Existe hoje** (evidência da auditoria): CLAUDE.md "Lição de UI (2026-10-02)" diz "sem série histórica — não reintroduzir %", mas #1640 já usa % real
- **Falta**: Atualizar texto — ~~fechado~~
## Conferido em 13/12/2026 (main)
A lição existe hoje em `docs/agentes/regras-dominio.md:44` e **já traz a condição que faltava**: "Estatísticas de contato não têm série histórica → não reintroduzir % de variação **sem query real**". O texto original proibia % incondicionalmente; o vigente permite quando há query real — que é o caso do #1640 (`4ff779380437`, "estatísticas com variação real").
O `CLAUDE.md` deixou de ser o dono desse texto: virou ponteiro `@AGENTS.md` no commit `effd6b0bb987` (07/11/2026, #2762, "instruções enxutas para agentes"), que reduziu o arquivo de 380 para 1 linha. Não há mais nenhuma ocorrência da lição "sem série histórica → não reintroduzir %" no `CLAUDE.md`, e a versão vigente do texto não engana agente nenhum.
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
## Camadas afetadas
UI
## Regras de negócio aplicáveis
Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.
## Raio de impacto
Agentes podem remover % legítimo
## Dependências
Joaquim (arquivo protegido)
## Critério de aceite
- Lição correta
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: PARCIAL
<!-- origem 3844 --> - **Falta**: Atualizar texto
<main perdedor> - **Estado**: IMPLEMENTADO
<main perdedor> - **Falta**: nada
<main perdedor> ## Entrega (12/12/2026)
<main perdedor> - `CLAUDE.md` hoje tem 11 bytes, conteúdo `@AGENTS.md`: a "Lição de UI (2026-10-02)" não existe mais
<main perdedor>   nesse arquivo, ela vive em `docs/agentes/regras-dominio.md` (seção `## UI`), que o `AGENTS.md` cita e
<main perdedor>   que o guard `scripts/ci/check-claude-md-integrity.mjs` valida (seções obrigatórias + proibição de
<main perdedor>   encolhimento >30%). Não há arquivo protegido do dono no caminho: a dependência "Joaquim (arquivo
<main perdedor>   protegido)" citada na auditoria deixou de existir.
<main perdedor> - Texto corrigido em `docs/agentes/regras-dominio.md`: a lição antiga ("estatísticas de contato não têm
<main perdedor>   série histórica — não reintroduzir % de variação sem query real") virou falso-negativo depois da
<main perdedor>   #1640 (SalesView/Journey passou a mostrar % real por janelas). O texto novo mantém a proibição do que
<main perdedor>   era o problema real — derivar % de série inexistente ou hardcodar o número — e autoriza o % quando a
<main perdedor>   janela anterior vier de query real no banco, citando `#1640` como precedente.
<main perdedor> - Efeito: o agente que lê `AGENTS.md` → `docs/agentes/regras-dominio.md` não remove mais variação
<main perdedor>   legítima do painel; e não reintroduz variação inventada.
## Entrega (12/12/2026)
- `CLAUDE.md` hoje tem 11 bytes, conteúdo `@AGENTS.md`: a "Lição de UI (2026-10-02)" não existe mais
  nesse arquivo, ela vive em `docs/agentes/regras-dominio.md` (seção `## UI`), que o `AGENTS.md` cita e
  que o guard `scripts/ci/check-claude-md-integrity.mjs` valida (seções obrigatórias + proibição de
  encolhimento >30%). Não há arquivo protegido do dono no caminho: a dependência "Joaquim (arquivo
  protegido)" citada na auditoria deixou de existir.
- Texto corrigido em `docs/agentes/regras-dominio.md`: a lição antiga ("estatísticas de contato não têm
  série histórica — não reintroduzir % de variação sem query real") virou falso-negativo depois da
  #1640 (SalesView/Journey passou a mostrar % real por janelas). O texto novo mantém a proibição do que
  era o problema real — derivar % de série inexistente ou hardcodar o número — e autoriza o % quando a
  janela anterior vier de query real no banco, citando `#1640` como precedente.
- Efeito: o agente que lê `AGENTS.md` → `docs/agentes/regras-dominio.md` não remove mais variação
  legítima do painel; e não reintroduz variação inventada.
<!-- origem 3963 --> - **Estado**: PARCIAL
<!-- origem 3963 --> - **Falta**: Atualizar texto
<!-- origem 4013 --> - **Estado**: IMPLEMENTADO
<!-- origem 4013 --> - **Falta**: nada
