# Cartão t_5c87e35b — [T12] KPI + barra: testes de integração das etapas 029, 030, 046 e 047 (repasse do complexo)

Título: [T12] KPI + barra: testes de integração das etapas 029, 030, 046 e 047
Tipo: testes. Nível: complexo (repasse; falhou 2 tentativas no workertestes por teto do portão).

O QUE FAZER: escrever testes de integração cobrindo os KPIs interativos (etapas 029/030)
e a barra de ferramentas com filtros (etapas 046/047) do módulo de Tarefas.

ARQUIVOS QUE PODE TOCAR (exclusivo):
- src/components/tasks/__tests__/**

CRITÉRIO DE PRONTO:
- Testes de integração dos KPIs + barra verdes (vitest).
- Prova de mutação: teste falha sem a correção / sem o código que exercita.

DEPENDENCIA (não rebaixar, não linkar como parents no grafo):
- t_0c220fdd (KPIs clicáveis, faixa compacta) — status: em revisão (não integrado ao dia).
- t_2a65fbc1 (barra com busca, prioridade, contato, popover Filtros e chips) — status: rejeitado (não integrado ao dia).
- A faixa de código dos pais foi trazida ao workspace por cherry-pick para os testes rodarem;
  enquanto os pais não forem integrados ao dia, o diff total estoura o teto do portão (90.000 chars).

COMANDO FIXO (jev-entrada): concluir o cartão conforme este arquivo e o CRITÉRIO DE PRONTO,
rodar vitest do arquivo de teste + deno dos testes de Edge da faixa quando houver,
só editar testes em src/components/tasks/__tests__/, sem push/merge/deploy/produção.

ESTADO EM 12/10/2026 (sessão workertestes anterior, herdado no workspace):
- Teste criado: src/components/tasks/__tests__/kpiBarraEtapas029a047.test.tsx (353 linhas, 6 grupos).
- Resultado: 6/6 verdes; mutação 6/6 (falham sem o código). Testes herdados fora do escopo
  foram retirados da faixa para enxugar o diff.
- Bloqueio: patch total 141.548 chars vs teto 90.000 (medido contra dia/2026-10-11).
