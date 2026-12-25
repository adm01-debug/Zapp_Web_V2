# Plano de execução em 200 etapas — Zapp Web V2

> **Só planejamento.** Nenhuma etapa foi executada, e nada mudou em código, banco ou infraestrutura.

## 1. Cabeçalho

| Campo | Valor |
|---|---|
| Sistema | Zapp Web V2 (o V3 foi aposentado e está fora) |
| Auditoria usada | `docs/audits/funcionalidades-pendentes-2026-11-28/`: README e 12 anexos, 13 arquivos, 431.446 bytes, lidos por inteiro; base `30bb871` (28/11/2026) |
| Complemento | Ledger `docs/pendencias/` (1.100 cartões, lidos por script no campo Estado) |
| HEAD de referência | `5c74bde0` (25/12/2026), onde o código foi reconferido por leitura; na gravação a main estava em `9d44599d` |
| Data | 25/12/2026 |
| Itens em aberto | 982: 877 pendências e 105 fachadas ou órfãos |
| Cobertos por etapa | 410: 308 pendências e 102 fachadas. P0: 18 de 18. P1: 79 de 97 |
| Fora das etapas | 572 em aberto, cada um com motivo, e 628 já fechados |
| Etapas | 200, em 10 ondas mais preparação e fechamento; 42 de risco R3; 28 decisões suas |
| Arquivos | `etapas/` (texto completo das 200), [MATRIZ_RASTREABILIDADE.md](MATRIZ_RASTREABILIDADE.md) e [plano_200_etapas.csv](plano_200_etapas.csv) |

**Arquivos lidos (bytes):** README 10.514 · 01 Talk X 46.268 · 02 Multiplix 22.200 · 03 IA 32.973 · 04 Dashboard 27.980 · 05 Telefonia e Team Chat 36.697 · 06 Contatos, CRM e e-mail 30.409 · 07 Tarefas, Catálogo, GO e Filas 35.655 · 08 Inbox, arquivos e design 26.589 · 09 Infra, CI, banco e LGPD 34.728 · 10 Legado e fachadas 32.297 · 11 Paridade com o V3 19.474 · 12 Planos novos 75.662.

**Limites desta fonte**

- Não há neste repositório uma auditoria com o nome “Planejado × Não executado”. O inventário de 28/11 é o equivalente mais novo que cobre o sistema todo. O predecessor de 11/10 não foi relido.
- O anexo 11 (paridade com o V3) é amostral, como ele mesmo declara.
- Produção não foi consultada. O que depende dela está como `⚠ confirmar na execução`.
- Entre 28/11 e 25/12 muita coisa foi entregue: 256 itens saíram pelo campo Estado do ledger, e a E002 os reconfere. Ao reler o código em 25/12, 26 etapas foram trocadas por itens ainda abertos e 3 (E030, E036 e E038) viraram prova em produção.
- A E006 reconfere 44 itens em bloco; 41 deles não têm outra etapa.
- Em 24/12 entrou outro plano, de outra auditoria: `docs/plans/PLANO_PENDENCIAS_300_ETAPAS_2026-12-23.md` (PR #4494), com a PR #4495 aberta. Os dois se sobrepõem; ver D01 e E003.

## 2. Resumo para o dono

- **Onda 1 (E006–E029):** nenhuma tela promete ao atendente o que o sistema não faz.
- **Onda 2 (E030–E050):** o que o sistema grava, conta e envia passa a ser verdadeiro e não se perde sem aviso.
- **Onda 3 (E051–E069):** fica provado o que está de fato em produção: banco, funções, rotinas e segredos.
- **Ondas 4 e 5 (E070–E102):** ajustes rápidos de tela e limpeza do que sobrou de módulos cancelados.
- **Onda 6 (E103–E119):** a conversa chega a quem deve, com filas, transferência e Team Chat completos.
- **Onda 7 (E120–E140):** Talk X, Multiplix e copiloto com relatório, voz e sugestão feitos de dado real.
- **Onda 8 (E141–E157):** carteira de contatos protegida, e-mail completo e indicadores confiáveis.
- **Onda 9 (E158–E168):** publicação mais barata, avisos que chegam e pedidos de privacidade com processo.
- **Onda 10 (E169–E190):** 21 etapas que só andam com resposta sua. As respostas que mais destravam são D02, D10, D03, D08 e D04.
- **Depende de você:** as decisões da seção 3 e a aprovação das 42 etapas de risco R3, uma a uma.

## 3. Decisões pendentes

Cada etapa bloqueada só começa com a sua resposta registrada na E004. O custo só aparece onde a fonte informa; o resto está como `⚠ a cotar`.

### D01 — Qual plano manda quando os dois cobrem o mesmo assunto

- **Itens afetados:** Fora da auditoria: em 24/12 entrou o `docs/plans/PLANO_PENDENCIAS_300_ETAPAS_2026-12-23.md` (PR #4494), feito de outra auditoria, e a PR #4495 (etapas E301–E755) segue aberta.
- **Opções:** (a) o plano de 23/12 manda na sobreposição e este cobre só o que ele não tem; (b) este manda; (c) fundir os dois em um.
- **Custo, prazo e risco:** (a) sem custo e vale já; (b) refaz trabalho entregue em 24/12; (c) gasta uma rodada só para fundir e atrasa o início.
- **Recomendação:** (a): o de 23/12 é mais novo e leu o código de 23/12; este aqui vem do inventário de 28/11.
- **Etapas bloqueadas:** nenhuma; a E003 aplica a recomendação.
- **Se não houver resposta:** Vale (a): antes de cada etapa o executor confere a E003 e pula a que já tiver etapa equivalente no plano de 23/12, registrando no CSV.

### D02 — Qual número de WhatsApp usar para as provas reais

- **Itens afetados:** A10·PP-2 (dono pediu para não reconectar o `PRINCIPAL`); sem conexão, nenhum envio real é provado.
- **Opções:** (a) reconectar o `PRINCIPAL` numa janela combinada; (b) conectar um número só de teste; (c) manter desligado.
- **Custo, prazo e risco:** (a) sem custo, com risco no número principal; (b) custa um chip, risco baixo; (c) sem custo, e nenhum envio fica provado.
- **Recomendação:** (b): prova receber e enviar sem expor o número principal.
- **Etapas bloqueadas:** E162, E169 a E173.
- **Se não houver resposta:** Ficam paradas E169–E173 e a E162; nada é conectado.

### D03 — Números da equipe e janela para os ensaios e pilotos

- **Itens afetados:** A01·TL-096 (N04), A01·X035, A02·F95 / TL-020, A02·F96 / TL-021.
- **Opções:** (a) lista de 50 números internos e operadores dos pilotos agora; (b) começar com lista menor; (c) adiar.
- **Custo, prazo e risco:** (a) sem custo, depende da sua lista e de uma janela; (b) não fecha o critério de 50 números; (c) pilotos e campanha esperam.
- **Recomendação:** (a): é o que o plano do Talk X exige para o ensaio (≥ 50) e o Multiplix para os pilotos.
- **Etapas bloqueadas:** E170, E171 e E172.
- **Se não houver resposta:** Ficam paradas E170–E172.

### D04 — A ordem de 12/10 de remover as tags ainda vale

- **Itens afetados:** A07·TG-A a TG-I; em 26/11 o Talk X ganhou de novo segmentação por tag (OBS-A07-01).
- **Opções:** (a) vale para tudo, inclusive Talk X; (b) vale para Inbox e Contatos e o Talk X mantém até ter substituto; (c) a ordem caiu.
- **Custo, prazo e risco:** (a) quebra a segmentação de 26/11, e coluna apagada só volta por backup; (b) duas PRs, risco médio; (c) sem trabalho, as telas ficam como estão.
- **Recomendação:** (b): tira a tag de onde a ordem pediu sem quebrar a segmentação entregue em 26/11.
- **Etapas bloqueadas:** E178 e E179.
- **Se não houver resposta:** Ficam paradas E178 e E179; nenhuma tag é removida.

### D05 — Troca dos segredos expostos e do token do GitHub

- **Itens afetados:** A09·M-E29 / SEC-ROT, A09·V043–V067, A09·TL-099, A07·MIG-97 (detalhe só nos anexos 09 e 07).
- **Opções:** (a) o dono troca agora com o agente preparando o passo a passo; (b) agendar janela; (c) aceitar o risco por escrito.
- **Custo, prazo e risco:** (a) sem custo, uma sessão sua nos painéis, com parada curta possível na troca; (b) igual, com o risco aberto até a data; (c) o risco continua.
- **Recomendação:** (a): a auditoria lista como P0 e só o dono tem os painéis.
- **Etapas bloqueadas:** E174.
- **Se não houver resposta:** Fica parada a E174; o item continua P0 aberto no relatório final.

### D06 — LGPD: encarregado, relatório de impacto e retenção dos dados do copiloto

- **Itens afetados:** A09·LGPD-3, A09·LGPD-2 / L-37, A12·CV-019. Em 06/12 você decidiu guardar mensagens, contatos e notas para sempre (cartão LGPD-1).
- **Opções:** (a) nomear encarregado e aprovar a fila de pedidos do titular, com os dados do copiloto seguindo a mesma regra de 06/12; (b) definir prazo próprio para o copiloto; (c) adiar.
- **Custo, prazo e risco:** (a) sem custo de software, pede a sua nomeação; (b) exclusão automática não tem volta; (c) pedido de titular segue sem processo.
- **Recomendação:** (a): mantém uma regra só de retenção e dá processo ao pedido do titular.
- **Etapas bloqueadas:** E164 e a parte de limpeza da E185.
- **Se não houver resposta:** E164 fica parada; a limpeza do copiloto (parte da E185) não é feita.

### D07 — Pedido ao administrador do Singu (CRM externo)

- **Itens afetados:** A02·F97 (GATE C), A06·SB-08–SB-23, A06·CT-111/CT-112, A06·CT-006/CT-007, A06·CT-012–CT-017.
- **Opções:** (a) enviar os pedidos já escritos em `docs/crm-integration/PEDIDO-SINGU-CT-111-112.md` e aguardar; (b) dar a um agente acesso de escrita ao Singu; (c) desistir dos campos do Singu nas telas.
- **Custo, prazo e risco:** (a) sem custo, no prazo do administrador do Singu; (b) mais rápido, com risco para outro sistema; (c) as telas seguem sem os campos.
- **Recomendação:** (a): o banco do Singu é somente leitura para este sistema.
- **Etapas bloqueadas:** E188; a E067 segue só com leitura.
- **Se não houver resposta:** E188 fica parada; a E067 registra só o que dá para ler.

### D08 — O ZAPP pode gravar no CRM 360

- **Itens afetados:** Ledger `_ESTADO_REAL.md` (481 itens parados na fila de sincronização) e A10·C-20, A02·F85 / TL-014, OBS-A01-05.
- **Opções:** (a) sim, só pela fila de sincronização; (b) sim, também importação e edição; (c) não.
- **Custo, prazo e risco:** (a) menor risco, com amostra da fila antes; (b) mais alcance e mais risco de duplicar cadastro; (c) sem risco novo, e a fila segue parada.
- **Recomendação:** (a): destrava a fila parada desde outubro com o menor alcance de escrita.
- **Etapas bloqueadas:** E177 e E189; a E062 é a pergunta.
- **Se não houver resposta:** Ficam paradas E177 e E189; a fila continua parada.

### D09 — Ligações de áudio pelo WhatsApp: qual caminho

- **Itens afetados:** A05·WA-00, A05·WA-A, A05·E001–E100 (governança G0/G1).
- **Opções:** (a) caminho A, API oficial da Meta; (b) caminho B, motor próprio com os portões G0/G1; (c) não fazer agora.
- **Custo, prazo e risco:** (a) custo por uso ⚠ a cotar; (b) servidor e manutenção próprios, sujeito aos portões G0/G1; (c) sem custo.
- **Recomendação:** (a): é o que a própria auditoria e o ADR-008 marcam como recomendado.
- **Etapas bloqueadas:** E184.
- **Se não houver resposta:** E184 fica parada; os blocos E011–E100 do anexo 05 seguem adiados.

### D10 — Segredos que faltam no cofre

- **Itens afetados:** A05·OP-01 (telefone), A05·OP-02 (gravação), A10·C-20 (fila do CRM), A07·E91 (alerta de custo).
- **Opções:** (a) o dono cadastra os valores e o agente só confere os nomes; (b) adiar telefonia e gravação.
- **Custo, prazo e risco:** (a) sem custo para cadastrar; (b) sem custo, e telefone e gravação seguem desligados.
- **Recomendação:** (a): os valores nunca passam por agente; a E056 diz quais nomes faltam.
- **Etapas bloqueadas:** E175, E176 e E177; a E056 segue.
- **Se não houver resposta:** Ficam paradas E175–E177.

### D11 — Backup: confirmar recuperação pontual e autorizar um restore de teste

- **Itens afetados:** A09·M-E21 / C-E33 / SL-029, A09·BKP-1, A09·CI-PEND-C, A10·E-05.
- **Opções:** (a) confirmar no painel e autorizar restore em projeto descartável; (b) só confirmar no painel; (c) adiar.
- **Custo, prazo e risco:** (a) custo de um projeto temporário ⚠ a cotar, sem tocar produção; (b) sem custo e sem prova de restore; (c) o risco continua.
- **Recomendação:** (a): hoje o guarda fica verde sem provar que existe backup restaurável.
- **Etapas bloqueadas:** E180.
- **Se não houver resposta:** Fica parada a E180.

### D12 — Monitor de erros e de disponibilidade (tem custo)

- **Itens afetados:** A09·SL-037, A11·031/032, A09·SL-003 / SL-102, A07·CT-93.
- **Opções:** (a) contratar serviço de erros e monitor externo; (b) só o monitor externo gratuito; (c) manter só os registros internos.
- **Custo, prazo e risco:** (a) assinatura ⚠ a cotar; (b) sem custo, avisa só queda; (c) sem custo, a queda aparece quando alguém reclama.
- **Recomendação:** (b) primeiro: avisa queda sem custo novo; erros ficam para depois.
- **Etapas bloqueadas:** E181.
- **Se não houver resposta:** Fica parada a E181.

### D13 — Nome do funil de vendas no Bitrix24

- **Itens afetados:** A01·TL-097 (N36), A01·X039.
- **Opções:** (a) informar o funil e confirmar o webhook; (b) adiar.
- **Custo, prazo e risco:** (a) sem custo, depende de um dado seu; (b) o relatório segue sem a venda.
- **Recomendação:** (a): sem isso o Talk X não sabe quem comprou.
- **Etapas bloqueadas:** nenhuma.
- **Se não houver resposta:** A01·X039 segue adiado.

### D14 — Canal de ajuda do Talk X

- **Itens afetados:** A01·TL-098 (N40), A01·X191.
- **Opções:** (a) indicar suporte, especialista e vídeos; (b) ajuda só com os guias escritos.
- **Custo, prazo e risco:** (a) tempo da equipe para gravar vídeos; (b) sem custo.
- **Recomendação:** (b): fecha a ajuda sem depender de terceiros.
- **Etapas bloqueadas:** nenhuma.
- **Se não houver resposta:** A01·X191 e A01·T16 seguem adiados.

### D15 — Copiloto RADAR: as 5 decisões do registro CV-009

- **Itens afetados:** A12·CV-009: teto de custo, quem entra no piloto, alçada de desconto, grupo de controle e gravação de texto.
- **Opções:** Uma resposta por item do registro `docs/adr/CV-009-decisoes-D1-D5.md`.
- **Custo, prazo e risco:** uso de IA cobrado por chamada; sem teto, o custo fica aberto.
- **Recomendação:** Responder primeiro piloto e teto de custo: o motor já roda para todos os responsáveis.
- **Etapas bloqueadas:** E185.
- **Se não houver resposta:** E185 fica parada; CV-075, CV-145, CV-147 e CV-148 seguem adiados.

### D16 — Chave e crédito do serviço de voz

- **Itens afetados:** A12·AP-D2 e A12·CV-070 (erro de crédito em 14/11).
- **Opções:** (a) repor crédito e conferir a chave; (b) desligar voz e transcrição até decidir.
- **Custo, prazo e risco:** (a) recarga ⚠ a cotar; (b) sem custo, com voz e transcrição paradas.
- **Recomendação:** (a): voz e transcrição dependem disso.
- **Etapas bloqueadas:** E128.
- **Se não houver resposta:** E128 fica parada.

### D17 — Segundo fator para administradores

- **Itens afetados:** A09·PEND-MFA e A12·AP-D3.
- **Opções:** (a) obrigar para administrador; (b) obrigar para todos; (c) manter opcional.
- **Custo, prazo e risco:** (a) sem custo, cada administrador cadastra o celular antes; (b) igual, para toda a equipe; (c) o risco continua.
- **Recomendação:** (a): protege as contas com mais poder com o menor atrito.
- **Etapas bloqueadas:** E182.
- **Se não houver resposta:** Fica parada a E182.

### D18 — Um conceito só de satisfação (CSAT)

- **Itens afetados:** A04·DASH-061.
- **Opções:** (a) média das notas; (b) percentual de satisfeitos.
- **Custo, prazo e risco:** sem custo nas duas; muda o número da tela que hoje usa o outro conceito.
- **Recomendação:** (b): é como o POP de atendimento cobra a meta (CSAT > 90%).
- **Etapas bloqueadas:** nenhuma; a E118 segue.
- **Se não houver resposta:** E118 usa o conceito atual das telas; DASH-061 segue aberto.

### D19 — Telas sem motor: construir ou tirar da vitrine

- **Itens afetados:** A10·L-16 (idioma), L-31 (Flows), L-28 (Google Calendar), L-29 (n8n), L-30 (Sentry), L-27 (Meta CAPI), C-06 (vídeo), L-34 (canais), L-35 (API pública).
- **Opções:** (a) tirar ou marcar como demonstração agora e construir depois, um por decisão; (b) construir todos; (c) deixar como está.
- **Custo, prazo e risco:** (a) uma PR por tela, reversível; (b) frente grande, com contas externas; (c) a promessa falsa continua.
- **Recomendação:** (a): é reversível e acaba com a promessa falsa; cada construção vira etapa nova.
- **Etapas bloqueadas:** nenhuma; E008, E009, E011 e E013 usam a forma reversível.
- **Se não houver resposta:** Vale (a) só na forma reversível: faixa de demonstração ou ocultar, sem apagar código (E008, E009, E011 e E013).

### D20 — Dados podem sair do sistema por exportação

- **Itens afetados:** A10·L-03, A02·F83 / TL-013, A05·TEL-050, A01·X183, A01·X169 (regra atual: “nada sai do sistema”).
- **Opções:** (a) manter a regra; (b) liberar exportação só para administrador; (c) liberar por módulo.
- **Custo, prazo e risco:** (a) sem custo; (b) risco de a carteira sair por quem tem acesso; (c) uma análise por módulo.
- **Recomendação:** (a) até haver trilha de quem exportou; reavaliar depois da E144.
- **Etapas bloqueadas:** nenhuma.
- **Se não houver resposta:** Os itens seguem adiados; nenhum botão de exportar é criado.

### D21 — Gateway de SMS: seguir com o plano de 102 etapas

- **Itens afetados:** A12·SMS-001 a SMS-102 (nenhuma executada; dependem de conta e crédito).
- **Opções:** (a) abrir a conta e seguir; (b) adiar.
- **Custo, prazo e risco:** (a) conta e crédito ⚠ a cotar, mais 102 etapas; (b) sem custo.
- **Recomendação:** (b): nenhuma outra frente deste plano depende do SMS.
- **Etapas bloqueadas:** nenhuma.
- **Se não houver resposta:** As 102 linhas seguem adiadas.

### D22 — Preencher o contador “Aguardando” com o histórico

- **Itens afetados:** A08·Arquivar: ADR passo 4 (hoje mostra 0).
- **Opções:** (a) aprovar o preenchimento; (b) deixar contar só daqui para frente.
- **Custo, prazo e risco:** (a) sem custo, escrita em lote com simulação antes; (b) sem custo, o contador demora a ser útil.
- **Recomendação:** (a): 0 pode ser lido como fila vazia.
- **Etapas bloqueadas:** E187.
- **Se não houver resposta:** Fica parada a E187.

### D23 — Vendedor vê só os próprios contatos: e os contatos sem dono

- **Itens afetados:** A06·CT-021.
- **Opções:** (a) sem dono visível para todos; (b) sem dono só para supervisor; (c) manter a regra atual por fila.
- **Custo, prazo e risco:** (a) contato sem dono vira atalho; (b) o supervisor passa a distribuir; (c) nada muda.
- **Recomendação:** (b): evita que contato sem dono vire atalho.
- **Etapas bloqueadas:** E183.
- **Se não houver resposta:** Fica parada a E183.

### D24 — Multi-conexão: filas por conexão e número reserva

- **Itens afetados:** A07·E38/E39, A07·E04, A07·E49/E50, A07·“Vincular Filas”.
- **Opções:** (a) cada conexão entrega na fila vinculada; (b) uma fila única para todas; (c) adiar.
- **Custo, prazo e risco:** (a) uma PR, com teste de fila errada; (b) perde a separação por número; (c) a tela segue sem efeito.
- **Recomendação:** (a): é o que a tela “Vincular Filas” já promete.
- **Etapas bloqueadas:** E186.
- **Se não houver resposta:** Fica parada a E186; E49/E50 seguem adiados.

### D25 — Banco Único: unificar o ZAPP no banco do Singu

- **Itens afetados:** A09·BU-Fases 0–10 (175 etapas bloqueadas).
- **Opções:** (a) seguir com a unificação; (b) cancelar o plano; (c) adiar.
- **Custo, prazo e risco:** (a) mudança de arquitetura, risco alto; (b) e (c) sem custo.
- **Recomendação:** (c): é mudança de arquitetura e nada deste plano depende dela.
- **Etapas bloqueadas:** nenhuma.
- **Se não houver resposta:** As 175 etapas seguem adiadas.

### D26 — Custo e teto de voz do Multiplix

- **Itens afetados:** A02·F66 / TL-019.
- **Opções:** (a) definir teto mensal; (b) sem teto, só estimativa na tela.
- **Custo, prazo e risco:** (a) custo previsível; (b) custo aberto por uso.
- **Recomendação:** (a): voz gerada tem custo por uso.
- **Etapas bloqueadas:** nenhuma; limita a E128.
- **Se não houver resposta:** A02·F66 segue adiado; a E128 não liga envio de voz em massa sem teto.

### D27 — Ações de painel que só o dono faz (GitHub e Vercel)

- **Itens afetados:** A09·N10, E94, E89, E34 / E36, SL-129 / SL-142 / SL-146, N07, N01, E80, E100 / SL-120, PEND-SEC2, N11, PEND-FRT, V138, V170, V175 / V176, V167 / V186 / V187.
- **Opções:** Uma resposta por linha (proteger ou apagar ambientes, revisor obrigatório, firewall, projeto legado).
- **Custo, prazo e risco:** poucos cliques por item; proteção de ambiente e firewall podem exigir plano pago ⚠ confirmar.
- **Recomendação:** Começar por A09·N10, o único P1 da lista.
- **Etapas bloqueadas:** nenhuma.
- **Se não houver resposta:** As linhas seguem adiadas.

### D28 — Decisões de produto menores

- **Itens afetados:** A07·Res-1 (delegar tarefa), A03·IA-015 e B10 (perfil só leitura), A05·B8 / SL-016, A05·TEL-051, A05·SL-018, A08·360-resíduo / SL-207, A08·CP2 e CP6, A03·IA-010, IA-191 e IA-193.
- **Opções:** Uma resposta por linha: fazer, não fazer ou adiar.
- **Custo, prazo e risco:** fazer vira etapa nova; adiar não custa nada.
- **Recomendação:** Adiar todas até o fim da Onda 8.
- **Etapas bloqueadas:** nenhuma.
- **Se não houver resposta:** As linhas seguem adiadas.

## 4. Regras globais de execução

1. Uma etapa por vez por agente. Marque a etapa como “em andamento — <agente> — <data/hora>” antes de começar; não pegue etapa já marcada por outro.
2. Antes de começar: liste PRs abertas no repositório. Se existir PR aberta tocando os mesmos arquivos, **pare e reporte** — não trabalhe em cima dela.
3. Branch nova a partir da base atualizada, nome único: `<prefixo>/<tipo>-E<NNN>-<slug>-<AAMMDD-HHMM>` (tipo = fix | feat | chore | infra | docs). Nunca commit na branch base. Nunca escrever em branch de outro agente.
4. Diff mínimo: só o que a etapa pede. Achou outro problema? Anote em “Achados fora de escopo” do plano. Não corrija.
5. Commits curtos com prefixo do tipo. PR com: etapa (`E<NNN>`), IDs da auditoria, o que mudou, o que foi verificado de verdade.
6. Risco R3 (DDL, deleção, RLS, segredo, CI, infra, custo, arquitetura): abrir PR e **não mergear** sem aprovação humana registrada.
7. Nunca afirmar que testou/validou algo que não rodou. Se não conseguiu verificar, marque o item como `não verificado — motivo`.
8. Ao concluir: marque os checkboxes, anexe evidências, atualize o inventário e o status da etapa (`✅ concluída` / `⛔ bloqueada — motivo` / `↩️ revertida`).
9. Respeite as RESTRIÇÕES DO DONO declaradas nos parâmetros; elas prevalecem sobre este plano.

**Restrições do dono neste repositório**

- O prefixo de branch é `claude/`, e a branch leva a marca `p200` no slug, porque o plano de 23/12 também numera etapas com `E`. Exemplo: `claude/fix-p200-E030-<slug>-<AAMMDD-HHMM>`.
- Nunca commit na `main`. Um assunto por branch e por PR; squash; a branch é apagada depois.
- Merge na `main` publica em produção. Depois dele, confirme que o deploy subiu.
- PR comum com CI verde e sem conflito entra sem aprovação. Etapa R3 espera a aprovação do dono, mesmo com CI verde.
- Segredo nunca entra em código, commit, PR ou resposta. O repositório é público: cite o ID do item, sem descrever falha de segurança aberta.
- Escrita no GitHub pelo conector GITHUB - MCP - FOREVER. Valem também as regras de `AGENTS.md`.

**Convenções deste plano**

- **Arquivo de evidência:** `docs/plano-execucao-2026-12-25/evidencias/E<NNN>.md`, criado pela própria etapa, sem dado de cliente.
- **Inventário atualizado:** o cartão do item em `docs/pendencias/`, quando existir, e a coluna `status` do CSV.
- **Primeiro passo de toda etapa (🔄):** reler o código do dia. Se o item já estiver resolvido, registrar a prova e encerrar sem PR.
- **Etapa R3 em dois tempos:** PR pronta com teste e rollback; depois a aprovação registrada; só então aplicar.
- **Mesmo arquivo, ondas diferentes:** E131 a E136 só começam com E041 e E044 encerradas; a E186, com a E117; a E189, com a E125. Na Onda 8, a E146 não roda junto com a E144.
- **Riscos:** R0 leitura, documento ou código sem uso · R1 tela reversível · R2 função, dado ou regra de negócio · R3 exige aprovação. **Esforço:** P · M · G.

## 5. Mapa de ondas

| Onda | Objetivo | Etapas | Depende de | Em fila (o resto roda em paralelo) | Verificação |
|---|---|---|---|---|---|
| Preparação | Fixar o ponto de partida e reconciliar o inventário com o que já foi entregue. | [E001–E005](etapas/E001-E005_preparacao.md) | — | E001 antes; E004 depois de E002 e E003 | — |
| 1 · O que a tela promete e mostra | Nenhuma tela promete, mostra ou sugere ao atendente algo que não é verdade para o cliente. | [E006–E029](etapas/E006-E029_onda-01.md) | Prep. | E012 → E014; E019 → E024 → E027 | E029 |
| 2 · Dado errado e perda silenciosa | O que o sistema grava, conta e envia para fora é verdadeiro e não se perde sem aviso. | [E030–E050](etapas/E030-E050_onda-02.md) | Prep. | E031 → E035 → E037 → E041 → E044; E032 → E033 | E050 |
| 3 · Dependências-raiz | Saber o que está de fato em produção (migrations, edges, jobs, segredos) antes de construir em cima. | [E051–E069](etapas/E051-E069_onda-03.md) | Prep. | E051 → E052 → E053; E051 → E053; E055 → E058; E059 → E060 | E069 |
| 4 · Ganhos rápidos | Pequenos ajustes reversíveis, quase todos de tela, que destravam o uso diário. | [E070–E088](etapas/E070-E088_onda-04.md) | Prep., 1, 3 | E070 → E071 → E073; E075 → E076; E080 → E081 | E088 |
| 5 · Limpeza e documentos rápidos | Tirar código morto e restos de módulos cancelados; alinhar regras dos agentes. | [E089–E102](etapas/E089-E102_onda-05.md) | Prep., 1, 3, 4 | E089 → E090; E094 → E095 | E102 |
| 6 · Atendimento: Inbox, Filas, Team Chat e conexão | O atendente roteia, acompanha e resolve conversas sem atalhos manuais. | [E103–E119](etapas/E103-E119_onda-06.md) | Prep., 1, 2, 3, 4 | E103 → E104 → E108 → E109 → E117; E112 → E114 | E119 |
| 7 · Vendas: Talk X, Multiplix e Copiloto | Campanhas e copiloto entregam relatório, voz e sugestão com dado real. | [E120–E140](etapas/E120-E140_onda-07.md) | Prep., 1, 2, 4 | E120 → E121 → E122 → E127; E128 → E129; E131 → E132 → E133 → E134 → E136; E135 → E137 → E138 | E140 |
| 8 · Gestão: Contatos, E-mail, Dashboard, IA e Tarefas | Proteção de contatos, e-mail completo e indicadores confiáveis. | [E141–E157](etapas/E141-E157_onda-08.md) | Prep., 2, 4 | E141 → E142 → E143 → E144 → E145; E143 → E146; E147 → E148 → E149; E153 → E154 | E157 |
| 9 · Infra, CI, segurança e LGPD | Esteira mais barata e avisos que chegam; pedidos do titular com processo. | [E158–E168](etapas/E158-E168_onda-09.md) | Prep., 1, 2, 3 | E158 → E159 → E160 → E161 → E162; E166 → E167 | E168 |
| 10 · Bloqueadas por decisão do dono | Executar o que só anda depois de uma resposta sua (D02–D24). | [E169–E190](etapas/E169-E190_onda-10.md) | Prep., 2, 3, 6, 8 | E169 → E170 → E171; E169 → E172; E169 → E173; E175 → E176; E178 → E179 | E190 |
| Fechamento | Corrigir documentos, reconciliar o inventário e provar o que foi feito. | [E191–E200](etapas/E191-E200_fechamento.md) | Prep., 1, 7, 10 | E191 a E195 entre si; depois E196 → E197 → E198 → E199 → E200 | — |

### Diagrama de dependências por onda

A seta sai da etapa que vem antes. A etapa entre chaves é a verificação da onda e espera todas as outras.

**Preparação**

```mermaid
graph LR
  E001
  E001 --> E002 & E003 & E005
  E002 & E003 --> E004
```

**Onda 1 · O que a tela promete e mostra**

```mermaid
graph LR
  E002 --> E006 & E007 & E008 & E009 & E010 & E011 & E012 & E013 & E015 & E016 & E017 & E018 & E019 & E020 & E021 & E022 & E023 & E025 & E026 & E028
  E012 --> E014
  E019 --> E024
  E024 --> E027
  F1[E006 a E028] --> E029{{E029 verificação}}
```

**Onda 2 · Dado errado e perda silenciosa**

```mermaid
graph LR
  E005 --> E030 & E036 & E038
  E002 --> E031 & E032 & E034 & E039 & E040 & E042 & E043 & E045 & E046 & E047 & E048 & E049
  E032 --> E033
  E031 --> E035
  E035 --> E037
  E037 --> E041
  E041 --> E044
  F2[E030 a E049] --> E050{{E050 verificação}}
```

**Onda 3 · Dependências-raiz**

```mermaid
graph LR
  E005 --> E051 & E054 & E055 & E056 & E057 & E063 & E064 & E066 & E067
  E051 --> E052
  E051 & E052 --> E053
  E055 --> E058
  E001 --> E059 & E065
  E059 --> E060
  E002 --> E061 & E068
  E004 --> E062
  F3[E051 a E068] --> E069{{E069 verificação}}
```

**Onda 4 · Ganhos rápidos**

```mermaid
graph LR
  E002 --> E070 & E072 & E075 & E077 & E078 & E079 & E082 & E083 & E085 & E087
  E070 --> E071
  E071 --> E073
  E026 --> E074
  E061 & E075 --> E076
  E027 --> E080
  E080 --> E081
  E028 --> E084
  E014 --> E086
  F4[E070 a E087] --> E088{{E088 verificação}}
```

**Onda 5 · Limpeza e documentos rápidos**

```mermaid
graph LR
  E002 --> E089 & E096 & E097 & E099 & E100 & E101
  E089 --> E090
  E051 --> E091 & E098
  E080 --> E092
  E006 --> E093
  E054 --> E094
  E094 --> E095
  F5[E089 a E101] --> E102{{E102 verificação}}
```

**Onda 6 · Atendimento: Inbox, Filas, Team Chat e conexão**

```mermaid
graph LR
  E002 --> E103 & E106 & E107 & E113 & E116 & E118
  E046 & E103 --> E104
  E052 --> E105
  E104 --> E108
  E108 --> E109
  E047 & E076 --> E110
  E045 --> E111
  E073 --> E112
  E112 --> E114
  E006 & E086 --> E115
  E109 --> E117
  F6[E103 a E118] --> E119{{E119 verificação}}
```

**Onda 7 · Vendas: Talk X, Multiplix e Copiloto**

```mermaid
graph LR
  E002 --> E120 & E123 & E124 & E125 & E126 & E128
  E120 --> E121
  E121 --> E122
  E122 --> E127
  E017 & E128 --> E129
  E017 --> E130
  E037 --> E131
  E034 & E131 --> E132
  E132 --> E133
  E133 --> E134
  E081 --> E135
  E134 --> E136
  E135 --> E137
  E137 --> E138
  E036 --> E139
  F7[E120 a E139] --> E140{{E140 verificação}}
```

**Onda 8 · Gestão: Contatos, E-mail, Dashboard, IA e Tarefas**

```mermaid
graph LR
  E002 & E084 --> E141
  E141 --> E142
  E142 --> E143
  E143 --> E144
  E144 --> E145
  E084 & E143 --> E146
  E002 --> E147 & E151 & E152 & E153 & E155
  E147 --> E148
  E148 --> E149
  E050 --> E150
  E153 --> E154
  E083 --> E156
  F8[E141 a E156] --> E157{{E157 verificação}}
```

**Onda 9 · Infra, CI, segurança e LGPD**

```mermaid
graph LR
  E001 --> E158
  E158 --> E159
  E159 --> E160
  E160 --> E161
  E161 --> E162
  E066 --> E163
  E010 --> E164
  E063 --> E165
  E050 --> E166
  E166 --> E167
  F9[E158 a E167] --> E168{{E168 verificação}}
```

**Onda 10 · Bloqueadas por decisão do dono**

```mermaid
graph LR
  E004 --> E169 & E174 & E178 & E180 & E182 & E184 & E187
  E169 --> E170 & E172 & E173
  E170 --> E171
  E056 --> E175 & E177
  E175 --> E176
  E178 --> E179
  E005 --> E181
  E144 --> E183
  E038 --> E185
  E103 --> E186
  E067 --> E188
  E062 --> E189
  F10[E169 a E189] --> E190{{E190 verificação}}
```

**Fechamento**

```mermaid
graph LR
  E006 --> E191 & E193
  E140 --> E192
  E003 --> E194
  E176 --> E195
  E190 --> E196
  E196 --> E197
  E197 --> E198
  E198 --> E199
  E199 --> E200
```

## 6. As 200 etapas

O texto completo de cada etapa, com checklist, evidência e rollback, fica no arquivo da onda. Aqui vai o índice: título, tipo, risco e decisão que a segura.

**[Preparação](etapas/E001-E005_preparacao.md)**

- E001 Fixar o ponto de partida: HEAD, CI da main e regras do repositório · verificação · R0
- E002 Reconciliar o inventário com o ledger e o código de hoje · doc · R0
- E003 Mapear a sobreposição com o plano de 300 etapas e as PRs abertas · verificação · R0
- E004 Levar as decisões D01–D28 ao dono e registrar as respostas · decisão · R0
- E005 Tirar a linha de base de produção, somente leitura · verificação · R0

**[Onda 1 · O que a tela promete e mostra](etapas/E006-E029_onda-01.md)**

- E006 Reconfirmar 44 itens sem etapa própria: resolvida, já honesta ou ainda aberta · verificação · R0
- E007 Chatbot IA L1: a tela avisa quando a resposta automática está desligada no servidor · front · R1
- E008 Idioma: tirar o seletor EN/ES que não traduz nada · front · R1
- E009 WhatsApp Flows: faixa de demonstração no lugar do “Flow criado!” · front · R1
- E010 LGPD: pedido de exclusão sem prazo que ninguém cumpre · front · R1
- E011 Google Calendar: fim do “desconectado” para quem nunca conectou · front · R1
- E012 Journey: nomes de pessoas e filas no lugar de código · front · R1
- E013 Videochamada: tirar o botão que só responde “em breve” · front · R1
- E014 Journey: filtro e autor de cada evento com foto e nome · front · R1
- E015 Talk X: abas de Segmentos sem conteúdo saem da tela · front · R1
- E016 RADAR: lista de promessas proibidas, editável, barra a sugestão antes de aparecer · edge · R2
- E017 Multiplix: descartar um disparo salvo como rascunho · front · R1
- E018 Copiloto do Supervisor: tirar as perguntas que ele não consegue responder · front · R1
- E019 RADAR: alerta de prazo impossível no painel · front · R1
- E020 Inbox: ver e conferir o modelo com variáveis antes de enviar · front · R1
- E021 Dashboard do agente: cartão “Fila” passa a dizer o que mostra · front · R1
- E022 Ranking: bolinha “online” deixa de significar conta ativa · front · R1
- E023 Telefonia: esconder “Enviar toque no WhatsApp” enquanto a rota não existe · front · R1
- E024 RADAR: alerta de primeira resposta lenta montado no painel · front · R1
- E025 Arquivos: “Baixar” do menu respeita a permissão de quem pode baixar · front · R1
- E026 RADAR: chips de tom aplicam o tom ou saem do cartão · front · R1
- E027 RADAR: cartão “Produtos sugeridos” não fica “aguardando” para sempre · front · R1
- E028 Contatos: busca que falha mostra erro, não “nenhum contato” · front · R1
- E029 Verificação da Onda 1: nenhuma promessa falsa restante nas telas tocadas · verificação · R0

**[Onda 2 · Dado errado e perda silenciosa](etapas/E030-E050_onda-02.md)**

- E030 Encerramento automático: provar em produção que a rotina roda e só fecha conversa parada · verificação · R0
- E031 RADAR: cada sugestão registra a versão do prompt que a gerou · edge · R2
- E032 Conferir as outras travas do perfil do atendente · verificação · R0
- E033 Travar os campos do perfil que ainda aceitam alteração do próprio atendente · banco · R3
- E034 Recomendação de produto lê o catálogo em vez de inventar preço · edge · R2
- E035 RADAR: mascarar dados sensíveis antes de enviar ao modelo · edge · R2
- E036 Custo de IA: provar em produção que os preços dos modelos estão cadastrados · verificação · R0
- E037 RADAR: “não perturbe” para o gasto no servidor · edge · R2
- E038 RADAR entra na política de retenção, com a prova de que excluir o contato apaga os dados · doc · R0
- E039 Sentimento enviado ao CRM deixa de ser sempre “neutro” · front · R2
- E040 IA: conclusão da análise só vale com a mensagem de origem conferida · edge · R2
- E041 RADAR: áudio do cliente entra na análise pela transcrição · edge · R2
- E042 Dashboard ao vivo: contador por minuto não perde eventos · front · R1
- E043 Chatbot IA L1: teste de ponta a ponta com a chave ligada · ci · R1
- E044 RADAR: sugestão fora do formato do WhatsApp é barrada antes de aparecer · edge · R2
- E045 Distribuição: só atendente online e carga de conversas abertas · banco · R3
- E046 Número derrubado gera alerta em vez de silêncio · edge · R2
- E047 Excluir uma conexão apaga o segredo dela do cofre · edge · R2
- E048 Talk X: mensagem de campanha aparece no histórico da conversa · edge · R2
- E049 Áudios de meme deixam de ficar em pasta pública · banco · R3
- E050 Verificação da Onda 2: dados e envios conferidos em produção · verificação · R0

**[Onda 3 · Dependências-raiz](etapas/E051-E069_onda-03.md)**

- E051 Listar as migrations do repositório que não estão em produção · verificação · R0
- E052 Aplicar a migration do “Responder depois” · banco · R3
- E053 Aplicar as demais migrations pendentes listadas na E051 · banco · R3
- E054 Comparar as funções edge do código com as que rodam em produção · verificação · R0
- E055 Conferir os jobs agendados ativos contra os esperados · verificação · R0
- E056 Conferir quais segredos existem no cofre, sem ler valores · verificação · R0
- E057 Confirmar que o cadastro público está desligado · verificação · R0
- E058 Provar uma execução real do relatório agendado por e-mail · verificação · R0
- E059 Ler os alertas abertos de análise de código · verificação · R0
- E060 Corrigir os alertas de análise de código confirmados na E059 · ci · R3
- E061 Conferir se excluir conexão está restrito a administrador · verificação · R0
- E062 Obter com o dono a especificação da importação com vínculo ao CRM 360 · decisão · R0
- E063 Rodar os conselheiros do banco e conferir permissões pendentes · verificação · R0
- E064 Rodar a verificação de acessibilidade logada nas telas pendentes · verificação · R0
- E065 Ler o estado da esteira: qualidade, validade de segredos e duração do db-migrate · verificação · R0
- E066 Rodar a fase de monitoramento da Vercel com o token de leitura · verificação · R0
- E067 Conferir no Singu a função da barra lateral e a contenção de segurança · verificação · R0
- E068 Conferir o cache de sugestão por mensagem e as três pendências de fila e abas · verificação · R0
- E069 Verificação da Onda 3: mapa de produção fechado e pendências reclassificadas · verificação · R0

**[Onda 4 · Ganhos rápidos](etapas/E070-E088_onda-04.md)**

- E070 Team Chat: voz escolhida para leitura fica salva · front · R1
- E071 Team Chat: administrador e supervisor abrem qualquer canal · front · R1
- E072 Team Chat: mensagem apagada aparece como “Mensagem apagada” · front · R1
- E073 Team Chat: erro no painel não derruba a tela inteira · front · R1
- E074 RADAR: lembrar se o vendedor prefere um balão ou mensagens picadas · front · R1
- E075 Conexões: botão “Conectar por código” · front · R1
- E076 Conexões: excluir só para administrador, se a E061 confirmar a falha · front · R1
- E077 Inbox: ação “Resolver” separada de Encerrar e Arquivar · front · R1
- E078 Filas: rótulos de “Metas e Alertas” ligados aos campos · front · R1
- E079 Menu lateral ocupa a altura certa da tela · front · R1
- E080 RADAR: clicar no insight leva até a mensagem que o gerou · front · R1
- E081 RADAR: aviso de “sugestão de IA” em todos os cartões · front · R1
- E082 Permissões: aba do agente especial na matriz · front · R1
- E083 Tarefas: “Lembretes” no lugar de “Alarmes” · front · R1
- E084 Contatos: clicar no indicador filtra a lista · front · R1
- E085 Inbox: sentimento da conversa visível na lista · front · R1
- E086 Journey: linha do tempo carrega mais ao rolar · front · R1
- E087 Inbox: link com ?contact= abre a conversa certa · front · R1
- E088 Verificação da Onda 4: telas tocadas conferidas em produção · verificação · R0

**[Onda 5 · Limpeza e documentos rápidos](etapas/E089-E102_onda-05.md)**

- E089 Componentes sem uso: decidir por arquivo entre ligar e apagar · limpeza · R0
- E090 Apagar as cópias já substituídas · limpeza · R0
- E091 Team Chat: remover a tabela antiga de convites depois de conferir que está vazia · banco · R3
- E092 Cartões do copiloto prontos e não montados: ligar ou apagar · limpeza · R0
- E093 Apagar o código morto de Contatos e Journey · limpeza · R0
- E094 Funções edge sem chamador: lista com recomendação ligar ou remover · decisão · R0
- E095 Remover as funções edge que o dono aprovar na E094 · infra · R3
- E096 Tirar os brilhos fora do padrão e o selo de canal legado · front · R1
- E097 Trocar os tamanhos fixos do CSS de componentes por tokens · front · R1
- E098 Multiplix: remover as funções antigas de destinatário que ninguém chama · banco · R3
- E099 Fechar as issues que o código já resolveu · doc · R0
- E100 Regras dos agentes: seções de Telefonia, Contatos e tipografia · doc · R0
- E101 IA: refazer o mapa dos fluxos de IA no código de hoje · doc · R0
- E102 Verificação da Onda 5: nada apagado fazia falta · verificação · R0

**[Onda 6 · Atendimento: Inbox, Filas, Team Chat e conexão](etapas/E103-E119_onda-06.md)**

- E103 Regras de roteamento passam a rotear de verdade · edge · R2
- E104 Boas-vindas e encerramento automáticos · edge · R2
- E105 Inbox: painel de mensagens fixadas · front · R1
- E106 Transferência: resumo da conversa segue junto para quem recebe · edge · R2
- E107 Inbox: filtro de falhas de envio guardado no endereço · front · R1
- E108 Webhook: mensagem de conexão desconhecida não gera erro repetido · edge · R2
- E109 Webhook: limite de chamadas por conexão, não por IP · edge · R2
- E110 Conexão: trocar o token de uma instância pela tela · edge · R3
- E111 Filas: painel da distribuição e alerta de transbordo · front · R1
- E112 Team Chat: revogar convite pela lista · front · R2
- E113 Team Chat: teste de permissões com os três papéis rodando na esteira · ci · R1
- E114 Team Chat: lista de conversas com Arquivadas, busca por atalho e espera ao digitar · front · R1
- E115 Journey: clique abre e-mail, ligação, nota, tarefa e arquivo · front · R1
- E116 Contato: ver todos os lembretes e tarefas dele em um lugar · front · R1
- E117 Enquete: registrar os votos que chegam · edge · R2
- E118 NPS periódico · edge · R2
- E119 Verificação da Onda 6: roteamento e mensagens automáticas provados · verificação · R0

**[Onda 7 · Vendas: Talk X, Multiplix e Copiloto](etapas/E120-E140_onda-07.md)**

- E120 Talk X: relatório de campanha com comparativo, período e funil no servidor · banco · R3
- E121 Talk X: tela de relatório com seletor de período e abas · front · R1
- E122 Talk X: mapa de calor e listas vindos do servidor · front · R1
- E123 Talk X: campanha pausada com abas, anel e linha do tempo · front · R1
- E124 Talk X: campanha em andamento com conteúdo do servidor nas abas · front · R1
- E125 Talk X: revisão final decide “tudo pronto” pelas checagens do servidor · front · R1
- E126 Talk X: ritmo de envio e resumo real na campanha agendada · front · R1
- E127 Talk X: insights aplicam a ação sugerida · front · R1
- E128 Multiplix: fila de preparo de voz · edge · R2 · 🔒 D16
- E129 Multiplix: blocos de voz e arquivo na composição · front · R1
- E130 Multiplix: teste de ponta a ponta sem simular as funções · ci · R2
- E131 RADAR: só chamar o modelo caro quando há alguém olhando · banco · R3
- E132 RADAR: resposta factual com fonte, ou “confirmar com produção” · edge · R2
- E133 RADAR: motor lê o perfil e o playbook do assistente · edge · R2
- E134 RADAR: toda sugestão traz fonte e jogada · edge · R2
- E135 RADAR: cartões de prazo, proposta e upsell recebem dados reais · front · R1
- E136 RADAR: sugestão segue o jeito de escrever do cliente · edge · R2
- E137 RADAR: painel aparece no celular · front · R1
- E138 RADAR: polegar e medição de edição das sugestões · front · R1
- E139 RADAR: painel de custos · front · R1
- E140 Verificação da Onda 7: relatório, voz e copiloto com dado real · verificação · R0

**[Onda 8 · Gestão: Contatos, E-mail, Dashboard, IA e Tarefas](etapas/E141-E157_onda-08.md)**

- E141 Contatos: a política de proteção passa a valer nas telas · front · R1
- E142 Contatos: agir sem copiar — tirar botões de copiar e o e-mail do endereço · front · R1
- E143 Contatos: bloquear copiar, imprimir e arrastar conforme a política · front · R1
- E144 Contatos: máscara no servidor, registro de revelação e limite por hora · banco · R3
- E145 Contatos: painel de quem viu e revelou · front · R1
- E146 Contatos: tirar a edição em massa e limitar a seleção a 3 · front · R1
- E147 E-mail: tela de assinatura e uso no envio · front · R1
- E148 E-mail: campos Cc e Cco no compositor · front · R1
- E149 E-mail: modelos de e-mail · banco · R3
- E150 Dashboard: ciclo de atendimento separado do contato e histórico por autoria · banco · R3
- E151 Dashboard: testes de ponta a ponta das 9 abas · ci · R2
- E152 IA: medir se a sugestão foi aceita, editada ou descartada · banco · R3
- E153 IA: análises longas em fila durável · edge · R2
- E154 IA: conversas com mais de 200 mensagens analisadas em lotes · edge · R2
- E155 Base de conhecimento: documentos com versão e validade · banco · R3
- E156 Tarefas: lista em tabela nas telas largas · front · R1
- E157 Verificação da Onda 8: proteção de contatos, e-mail e indicadores provados · verificação · R0

**[Onda 9 · Infra, CI, segurança e LGPD](etapas/E158-E168_onda-09.md)**

- E158 Esteira: testes de tela em PR só no Chromium · ci · R3
- E159 Esteira: fila única nos 3 fluxos que ainda rodam em paralelo · ci · R3
- E160 Esteira: versão do Playwright fixa nos fluxos · ci · R3
- E161 Esteira: trava de tamanho de PR · ci · R3
- E162 Falha na main avisa o dono por WhatsApp · ci · R3 · 🔒 D02
- E163 Política de segurança de conteúdo passa de aviso para bloqueio · infra · R3
- E164 LGPD: fila de pedidos do titular, tela do administrador e execução · banco · R3 · 🔒 D06
- E165 Segurança do banco: fechar os itens restantes do rascunho 2A · banco · R3
- E166 Segurança das funções de IA e voz: revisar os 11 itens do rascunho 2B · edge · R2
- E167 Função de passkey: fechar os itens 04, 08, 09 e 10 · edge · R2
- E168 Verificação da Onda 9: esteira, bloqueio de conteúdo e LGPD conferidos · verificação · R0

**[Onda 10 · Bloqueadas por decisão do dono](etapas/E169-E190_onda-10.md)**

- E169 Conectar o número definido e provar receber e enviar · infra · R3 · 🔒 D02
- E170 Talk X: ensaio real com 50 números da equipe e queda provocada · verificação · R3 · 🔒 D03
- E171 Talk X: primeira campanha para clientes, 7 dias de acompanhamento e aceite · verificação · R3 · 🔒 D03
- E172 Multiplix: pilotos de Compras e Logística e 72 h de acompanhamento · verificação · R3 · 🔒 D03
- E173 Catálogo: primeiro envio real de produto e fechamentos que dependem dele · verificação · R3 · 🔒 D02
- E174 Trocar os segredos expostos e limpar o ambiente de prévia · infra · R3 · 🔒 D05
- E175 Linha de telefone: cadastrar o segredo, fazer uma ligação real e homologar · infra · R3 · 🔒 D10
- E176 Gravação de chamadas: segredo e agendador da sincronização · infra · R3 · 🔒 D10
- E177 CRM: religar a fila de sincronização parada · infra · R3 · 🔒 D08
- E178 Tags: tirar das telas de Inbox, Contatos e Talk X conforme a resposta · front · R1 · 🔒 D04
- E179 Tags: remover a função de IA e as colunas do banco · banco · R3 · 🔒 D04
- E180 Backup: confirmar a recuperação pontual e fazer um restore de teste · infra · R3 · 🔒 D11
- E181 Monitor de erros e de disponibilidade · infra · R3 · 🔒 D12
- E182 Segundo fator obrigatório para administrador · infra · R3 · 🔒 D17
- E183 Vendedor vê só os próprios contatos · banco · R3 · 🔒 D23
- E184 Ligações de áudio pelo WhatsApp: escrever o plano do caminho escolhido · doc · R0 · 🔒 D09
- E185 RADAR: piloto fechado e limpeza dos dados por prazo · banco · R3 · 🔒 D15
- E186 “Vincular Filas”: a conversa que chega vai para a fila da conexão · edge · R2 · 🔒 D24
- E187 Preencher o contador “Aguardando” com o histórico · banco · R3 · 🔒 D22
- E188 Contatos: campos e filtros comerciais do Singu no card, na lista e na ficha · edge · R2 · 🔒 D07
- E189 Talk X: importação com vínculo ao CRM 360 · banco · R3 · 🔒 D08
- E190 Verificação da Onda 10: cada decisão respondida virou entrega ou adiamento registrado · verificação · R0

**[Fechamento](etapas/E191-E200_fechamento.md)**

- E191 Corrigir README e POP nos pontos que a auditoria apontou como falsos · doc · R0
- E192 Talk X: documentação refeita por evidência · doc · R0
- E193 Lista de funcionalidades: tirar o “pronto” do que não está · doc · R0
- E194 Planos antigos: marcar como substituídos ou cancelados · doc · R0
- E195 Telefonia: fechar as fases 8 e 9 e o documento de capacidades · doc · R0
- E196 Reconciliar o ledger de pendências com o resultado das ondas · doc · R0
- E197 Relatório final de cobertura: item, etapa, PR e deploy · doc · R0
- E198 Mini-auditoria dos itens tocados · verificação · R0
- E199 Devolver ao dono o que ficou adiado e as decisões ainda abertas · doc · R0
- E200 Encerramento: aceite do dono e arquivamento do plano · decisão · R0

## 7. Matriz de rastreabilidade

A matriz completa, com cada ID da auditoria e a etapa que o cobre, está em [MATRIZ_RASTREABILIDADE.md](MATRIZ_RASTREABILIDADE.md), parte 1. Um script conferiu que os 1.613 itens lidos aparecem nela uma vez e que nenhum item aberto ficou sem etapa e sem motivo.

| Prioridade | Pendências em aberto | Com etapa | Sem etapa, com motivo |
|---|---|---|---|
| P0 | 18 | 18 | 0 |
| P1 | 97 | 79 | 18 |
| P2 | 347 | 130 | 217 |
| P3 | 413 | 81 | 332 |
| Sem prioridade | 2 | 0 | 2 |
| Fachadas e órfãos | 105 | 102 | 3 |
| **Total** | **982** | **410** | **572** |

## 8. Excluídos

A lista de IDs de cada grupo está na parte 2 da matriz.

| Motivo | Linhas |
|---|---|
| Decidido pelo dono — não fazer | 2 |
| ✅ Concluído ou implementado segundo a própria auditoria | 363 |
| ⬛ Cancelado ou substituído (não ressuscitar) | 8 |
| ✅ Entregue depois de 28/11 segundo o ledger `docs/pendencias/` (🔄 reconferência em bloco na E002) | 256 |
| 🔒 Aguarda decisão do dono, sem etapa de execução neste plano | 174 |
| 🔒 Bloqueado por ação ou aceite do dono descrito na linha da auditoria (sem decisão catalogada) | 33 |
| ⚠ Fora do repositório (máquina do dono ou outro sistema) — agente não consegue verificar | 11 |
| Adiado P1 com motivo próprio | 3 |
| Adiado P2 — fora do corte de 200 etapas | 78 |
| Adiado P3 ou fachada de baixo impacto — fora do corte de 200 etapas | 272 |
| **Total** | **1.200** |

Critério de corte: todos os P0 e P1 executáveis entraram primeiro; depois as fachadas; depois os P2 e P3 que destravam outros ou que o usuário vê. O que passou de 200 ficou adiado, e não juntado em etapa genérica.

## 9. Achados fora de escopo

_Vazio na entrega. O executor registra aqui: data, etapa, o que viu e onde._
