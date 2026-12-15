# X003 — Base de demonstração das 17 telas

- **Estado**: ✅ ENTREGUE (reverificado em 02/12/2026)
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.1 Talk X — Fase 0 · Régua e governança (X001–X005: 2 concluídos, 3 pendentes)

## Descrição e origem

Base de demonstração das 17 telas.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.1 Talk X — Fase 0 · Régua e governança (X001–X005: 2 concluídos, 3 pendentes)).

## Reverificado em 02/12/2026: a lacuna não existe mais

O estado anterior deste item (`PARCIAL`) vinha da auditoria de 12/10/2026 e **não foi
reverificado desde então**. A entrega foi feita depois, por outra sessão, e o documento
ficou para trás.

- **Lacuna que o documento declarava**: Popular 16 fixtures (02–17 eram {} com 3 bytes)
- **Prova de hoje**: ls -la /home/user/Zapp_Web_V2/e2e/fixtures/talkx-demo/: nenhuma fixture é mais `{}` (3 bytes). 01=31795, 02=2263, 03=1213, 04=1105, 05=2186, 06=2960, 07=4254, 08=2507, 09=2507, 10=3240, 11=2900, 12=2584, 13=4469, 14=4753, 15=209, 16=1817, 17=608 bytes. A 15 traz decisão documentada em vez de dados (`{"tela": {"aplicavel": false, "motivo": "...importação e vinculação CRM360 não têm componente/rota no Zapp Web..."}}`). O contrato de fixture vazia é `{}` por /home/user/Zapp_Web_V2/scripts/talkx/lado-a-lado.mjs:38-40 (lerFixture) e scripts/talkx/lado-a-lado.unit.mjs:34.

Conferido com refutação adversarial: a afirmação "já está pronto" foi submetida a lentes
independentes (ligação ponta a ponta e cobertura do critério de aceite) e **nenhuma
conseguiu derrubá-la** (? voto(s), 0 refutação(ões)). Um item cujo componente
existisse sem estar ligado, ou cuja entrega cobrisse só parte do critério, teria voltado
para "ainda falta".

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Fixture determinística por tela
- **Existe hoje** (evidência da auditoria): e2e/fixtures/talkx-demo/01-campanhas-visao-geral.json (31 KB); 02–17 são {} (3 bytes)
- **Falta**: Popular 16 fixtures
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Só a tela 01 pode ser comparada com o desenho

## Dependências

telas faltantes

## Critério de aceite

- Fixture determinística por tela
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<!-- Linhas exclusivas de versoes anteriores, recuperadas de forma que nenhuma fique fora da main (consolidacao 2026-12-19). -->
- [r4062] conseguiu derrubá-la** (é voto(s), 0 refutação(ões)). Um item cujo componente
