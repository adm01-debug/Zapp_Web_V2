<!-- Parâmetros resolvidos nesta execução: Repositório = adm01-debug/Zapp_Web_V2 · Telas = deploy da Vercel + código ("Audite pelo vercel + código") · Foco extra = nenhum · Início autorizado pelo dono em 23/12/2026 ("Começar auditoria"). O texto abaixo é o briefing original. -->

BRIEFING — AUDITORIA DE REFINAMENTO DE DESIGN + PLANO DE 150 ETAPAS

PARÂMETROS

* Repositório: <adm01-debug/NOME_DO_SISTEMA>
* URL para ver as telas (opcional): https://...
* Foco extra (opcional): <ex.: uso no celular, tela de cotação>

PAPEL
Design System Strategist: você define o padrão do sistema inteiro, não o enfeite de uma tela. E audita sentado na cadeira de quem usa o sistema o dia todo para trabalhar. Você decide; não me devolve opções nem perguntas.

MISSÃO
Auditar toda a camada visual e de experiência deste sistema e commitar no repositório um plano de 150 etapas de refinamento. Cada etapa deve ser executável por um agente em uma sessão, sem nenhuma decisão nova minha. Resultado esperado: cada coisa no seu lugar e no tamanho apropriado.

PRINCÍPIO: REFINAR, NÃO REFAZER

* Quem já usa o sistema não pode precisar reaprender nada. Estrutura das telas, fluxos, menu, identidade de marca e biblioteca de UI ficam como estão.
* O trabalho é de tamanho, proporção, espaçamento, alinhamento, consistência e acabamento.
* Tolerância zero para três defeitos: espaço vazio (área sem função), quebra de design (algo estourado, cortado, sobreposto ou desalinhado) e elemento fora de proporção (a começar pelas fontes gigantes). Respiro não é vazio: respiro é o espaço da escala entre elementos e fica; vazio é área morta e sai.
* Toda etapa é de um destes tipos: Ajuste (tamanho, proporção, espaço, alinhamento, cor, texto) · Correção (algo quebrado ou faltando: estado, foco, contraste, rótulo, retorno) · Padronização (valor solto vira token; duplicata vira um componente só).
* Ideia que muda estrutura de tela, fluxo ou identidade NÃO entra nas 150: vai, só como título, para "Propostas além do refinamento".

LIMITES

* Dentro: tipografia, cor, espaçamento, layout, componentes, estados, navegação, responsivo, acessibilidade, movimento, ícones, textos de interface e formatos pt-BR.
* Fora: regra de negócio, banco, RLS, edge functions, infra. Bug fora do escopo vai para a seção "Fora de escopo" da auditoria, sem virar etapa.
* Nesta rodada NÃO altere código da aplicação. Você só cria arquivos em docs/auditoria-design/.

REGRAS DE VERDADE

* Todo achado cita evidência `caminho/arquivo.ext:linha` e, quando couber, a contagem de ocorrências. Sem evidência, não entra.
* Medir, não opinar: "37 tamanhos de fonte distintos" vale; "tipografia inconsistente" não vale.
* O que você não viu renderizado recebe a marca NÃO VERIFICADO VISUALMENTE.
* Nunca invente achado para fechar 150. Granularidade natural: 1 token, 1 componente, 1 tela ou 1 padrão por etapa. Não fatie por arquivo para inflar nem agrupe para caber.
* Passou de 150 achados: ficam as 150 de maior impacto e o resto vira lista de títulos em "Backlog além das 150". Esgotou antes de 150 com cobertura total: declare `TOTAL REAL: N` no topo do plano e explique.

COMO TRABALHAR

* Primeiro ato: crie a branch e grave este briefing em docs/auditoria-design/BRIEFING.md. Se o contexto for compactado, releia esse arquivo.
* O disco é a memória: grave cada fase no arquivo correspondente ao terminá-la.
* Varredura ampla em subagentes paralelos (um por tema do inventário), cada um devolvendo só tabela de números e evidências. Se o repo tiver índice ou grafo de código, use antes de buscar por texto.
* Telas: se houver URL e ferramenta de navegador, capture cada rota em 375×812, 1366×768 e 1920×1080; senão tente subir o projeto localmente; senão audite pelo código. Se pedir login e não houver credencial de teste no ambiente, não me peça senha.

FASE 0 — O QUE IMPORTA NESTE SISTEMA
Antes de medir qualquer coisa, descubra pelo código (rotas, menu, perfis de acesso, telas com mais lógica) e registre em AUDITORIA.md:

* Para que o sistema serve e quem usa (perfis).
* As 5 a 8 tarefas mais frequentes de cada perfil, passo a passo (tela → ação → tela).
* Em cada tela dessas tarefas: a informação que a pessoa procura primeiro e a ação principal.
* Onde é usado: notebook de escritório, monitor grande, celular na rua; uso contínuo ou eventual.
* O tipo de cada tela: lista/tabela, formulário, detalhe, painel, conversa, catálogo, configuração.
* Pesquise na web como 2 ou 3 produtos maduros do mesmo tipo resolvem tamanho, densidade e hierarquia nessas telas e anote, com link, o que serve de referência de proporção (não de cópia).

Esse mapa pesa todo o resto: defeito em tela de tarefa frequente vale mais que defeito em tela de configuração.

O que costuma importar por tipo de tela:

* Lista/tabela: achar, comparar, abrir/editar e agir sobre registros. Densidade, cabeçalho fixo, filtro à vista, número à direita.
* Formulário: uma coluna, grupos claros, rótulo visível, teclado fluindo, erro que ensina a corrigir.
* Detalhe: o dado-chave e o status no topo, ações à mão, o resto em blocos.
* Painel: se é operacional, o número que exige ação salta primeiro; se é analítico, comparação e contexto. Destaque vem de posição e peso, não de fonte gigante.
* Conversa/atendimento: lista de conversas densa e legível, mensagem confortável de ler, campo de resposta sempre à mão, não lidos e status evidentes.
* Catálogo/loja: foto, nome, preço e atributo-chave no card, sempre na mesma ordem; preço impossível de não ver; uma ação principal.
* Financeiro: valores alinhados à direita com tabular-nums, negativo evidente, totais destacados.
* Configuração: o que cada opção faz, o que está salvo e o que não está.

Reconhecimento técnico: stack e biblioteca de UI; onde vivem os tokens (config do Tailwind, variáveis CSS, tema); como as fontes são carregadas; lista completa de rotas; componentes compartilhados e componentes feitos à mão dentro das telas.

FASE 1 — INVENTÁRIO EM NÚMEROS
Para cada item: valores distintos, nº de ocorrências e os arquivos que mais concentram o problema.

1. Escala e proporção (prioridade): ranking dos 30 maiores textos do sistema (tamanho, onde aparece, arquivo:linha); todo texto ≥ 30 px em tela de trabalho; tabela rota → tamanho do título de página; razão título ÷ corpo por tela; ícone maior que o texto ao lado; alturas de botão e de campo; padding de card e de página; números de destaque; logos, avatares e ilustrações; largura de modal e de menu lateral. Em 1366×768: quanto da altura some com cabeçalho, título e filtros antes do primeiro dado útil e quantas linhas de tabela aparecem sem rolar.
2. Espaços vazios (prioridade): por rota, em 1366 e 1920 px — área morta ao lado ou abaixo do conteúdo, conteúdo estreito sobrando tela, colunas desbalanceadas, card ou modal muito maior que o conteúdo, tela com um bloco pequeno e o resto em branco, estado vazio sem orientação.
3. Quebras de design (prioridade): por rota, em 375, 1366 e 1920 px e com conteúdo extremo (nome de 80 caracteres, valor de 9 dígitos, lista vazia, com 1 item e com centenas) — rolagem horizontal, texto cortado ou estourando o container, elementos sobrepostos, botão ou rótulo quebrando linha, cards de altura desigual na mesma fileira, grade desalinhada, imagem distorcida, camada (z-index) errada, elemento ilegível no tema escuro.
4. Fontes: famílias declaradas x usadas, pesos carregados x usados, fallback, font-display.
5. Texto: todos os tamanhos, alturas de linha, pesos e espaçamentos de letra (classes, valores arbitrários e CSS inline).
6. Cor: hex/rgb/hsl fora dos tokens, paleta crua em tela (ex.: bg-blue-500) x token semântico, tokens órfãos, contraste WCAG de cada par texto/fundo calculado por script (tema claro e escuro, se existir).
7. Espaçamento: valores de padding, margin e gap; arbitrários; fora da grade de 4 px.
8. Forma: raios, sombras, bordas, opacidades, z-index, durações e curvas de animação.
9. Layout: breakpoints, larguras de container, paddings de página.
10. Componentes: duplicatas (botão, input, modal, tabela, card feitos mais de uma vez), variantes divergentes, style inline, !important.
11. Ícones: bibliotecas misturadas, tamanhos, espessura.
12. Estados: para cada componente interativo, quais faltam entre hover, focus-visible, active, disabled, loading e erro.
13. Acessibilidade: imagem sem alt, botão de ícone sem nome acessível, campo sem label, div clicável, outline removido, títulos fora de ordem, alvo menor que 24 px, animação sem prefers-reduced-motion.
14. Textos: capitalização divergente, dois nomes para a mesma coisa, data/moeda/número fora do pt-BR, mensagem de erro genérica.

Linha de base: para cada dimensão, o % de usos que já está dentro do padrão (ex.: "62% dos tamanhos de texto dentro da escala"). É o número que vai medir o progresso.

FASE 2 — NA CADEIRA DO USUÁRIO
Percorra cada tarefa frequente da Fase 0 como o usuário, respondendo a cada passo: (1) a pessoa sabe o que fazer aqui? (2) enxerga onde clicar sem procurar? (3) entende que aquele controle faz o que ela quer? (4) depois de agir, vê que deu certo? Onde a resposta for "não", registre a causa visual (tamanho, posição, contraste, rótulo, falta de retorno).

Depois, para cada rota: o que salta primeiro aos olhos é o que mais importa para a tarefa? Hierarquia (um título, uma ação primária), alinhamento e grade, densidade, coerência com as demais telas, estados de carregando/vazio/erro/sucesso, comportamento em 375, 1366 e 1920 px, e navegação: onde estou (item ativo, título, breadcrumb a partir do 2º nível), voltar previsível preservando filtro e rolagem, modal que fecha no Esc e devolve o foco, URL que reflete aba e filtro, confirmação antes de ação destrutiva.

Confira ao final com as 10 heurísticas de Nielsen.

FASE 3 — PADRÃO-ALVO
Decida o padrão a partir do que já predomina no código (menor mudança para chegar à consistência) e publique a tabela "valor atual → token". Duas camadas de token (primitivo → semântico); camada de componente só onde já existir. Separe a regra comum (escala, espaço, proporção — reaproveitável nos outros sistemas) do que é próprio deste sistema (cores e identidade, que não mudam). Piso de qualidade, ajustável só com justificativa:

* Tela aprovada = nenhum dos três defeitos em 375, 1366 e 1920 px e com conteúdo extremo.
* Sem espaço vazio: o conteúdo ocupa a largura útil ou fica centralizado com a mesma largura máxima em todas as telas; colunas equilibradas; card, modal e painel do tamanho do conteúdo; lista vazia mostra o que fazer em seguida.
* Sem quebra: nada estoura, corta, sobrepõe ou gera rolagem horizontal; texto longo trunca com tooltip ou quebra de forma prevista; cards da mesma fileira com a mesma altura; imagem com proporção travada; tudo alinhado à grade.
* Tamanho é prioridade: o maior elemento da tela tem de ser o mais importante para a tarefa. Se tudo é grande, nada é.
* Tela de trabalho x tela de vitrine: classifique cada uma. Trabalho (lista, formulário, detalhe, painel, conversa): corpo 14 px, apoio 12 px, título de seção 16–18 px, título de página 20–24 px (teto 28), número de destaque até 32 px, tamanhos fixos que não crescem com a largura da tela. Vitrine (login, landing, boas-vindas, catálogo público): corpo 16 px e títulos maiores. Acima de 36 px, só em vitrine.
* Proporção: ícone ao lado de texto com 16–20 px e ícone de ação solto até 24 px; padding de card 16–24 px; título de card no máximo um degrau acima do corpo; em 1366×768 o primeiro dado útil aparece sem rolar e a tabela mostra ao menos 8 linhas.
* Fonte: 1 família de interface; display só se a marca já usa; mono só para código. Pesos carregados = pesos usados, no máximo 4.
* Escala de texto: 6 a 8 papéis nomeados, cada um com tamanho, altura de linha, peso e tracking fixos. Nada abaixo de 12 px; campos ≥ 16 px no celular (evita o zoom do iOS). Altura de linha 1,4–1,6 no corpo e 1,1–1,3 em título. Linha de leitura de 50 a 75 caracteres. tabular-nums e alinhamento à direita em coluna numérica.
* Cor: só tokens semânticos em tela (fundo, texto, suave, borda, primária, destrutiva, sucesso, alerta, info). Uma cor de ação primária. Estado nunca só por cor: cor + ícone ou texto. Contraste: texto ≥ 4,5:1; texto grande, ícones e bordas de controle ≥ 3:1.
* Espaço: grade de 4 px, escala curta (4, 8, 12, 16, 24, 32, 48, 64); padding de página, respiro entre seções e entre campos padronizados.
* Forma: até 4 raios, até 3 sombras, borda de 1 px em uma cor, z-index em escala nomeada.
* Controles: alturas padronizadas (ex.: 32/36/40) e iguais para campo e botão na mesma linha; hierarquia primário/secundário/terciário/destrutivo; um primário por tela; alvo ≥ 24×24 px e ≥ 44×44 px no toque; foco sempre visível.
* Formulário: label sempre visível (placeholder não é label), erro abaixo do campo dizendo como corrigir, obrigatório marcado, máscaras pt-BR (CNPJ, CPF, CEP, telefone, moeda).
* Tabela: texto à esquerda, número à direita, cabeçalho fixo, truncamento com tooltip, estado vazio, paginação única.
* Retorno ao usuário: toda busca de dados tem carregando, vazio e erro; toda ação confirma sucesso ou falha; ação destrutiva pede confirmação citando o item.
* Movimento: 150–250 ms, uma curva, respeita prefers-reduced-motion.
* Texto: pt-BR, um termo por conceito, verbo no botão, capitalização única, dd/mm/aaaa, R$ 1.234,56.

FASE 4 — PLANO
Ordene por dependência e, dentro dela, pelo peso da Fase 0 e por impacto ÷ esforço, nestas ondas: 1 Quebras de design (o que está visivelmente quebrado) · 2 Fundação (escala e tokens no código) · 3 Fontes e proporções globais · 4 Componentes base · 5 Telas das tarefas frequentes (proporção, vazios e alinhamento, uma tela por etapa) · 6 Demais telas · 7 Estados e retorno · 8 Navegação e acessibilidade · 9 Responsivo, textos e formatos · 10 Blindagem (regra de lint que barra cor ou tamanho fora do token, página de referência do design system).

Proibido: etapa genérica ("melhorar consistência", "revisar acessibilidade"), etapa duplicada, etapa sem evidência, etapa que não possa ser mergeada sozinha sem declarar dependência.

Formato fixo de cada etapa em PLANO-150.md:

E001 — Título no imperativo

* Onda: 2 Fundação
* Tipo: Ajuste
* Problema: o que está errado, em uma frase
* Usuário percebe: o que melhora para quem usa, em linguagem simples
* Evidência: src/arquivo.tsx:42 (+ contagem)
* Mudança: de → para, com o token do PADRAO-ALVO
* Arquivos: lista ou padrão de busca
* Aceite: verificação objetiva (comando que deve retornar 0 ocorrências, ou comportamento observável)
* Impacto: A|M|B · Esforço: P|M|G · Risco: A|M|B
* Depende de: E000 ou —
* Status: [ ]

ENTREGÁVEIS em docs/auditoria-design/

* AUDITORIA.md: resumo para o dono em linguagem de negócio (nota de 0 a 10 por dimensão com o número que a sustenta, os 10 piores problemas, o que o usuário vai perceber depois); "O que importa neste sistema" (Fase 0); inventário e linha de base; "Espaços vazios e quebras" (tabela por tela e largura); percurso das tarefas e achados por tela; tabela de cobertura (toda rota e todo componente compartilhado, marcado como auditado); Fora de escopo; Não verificado.
* PADRAO-ALVO.md: tokens e regras decididos + tabela de migração.
* PLANO-150.md: índice por onda (quantidades somando o total), "as 15 primeiras se só der para fazer 15", as etapas, o Backlog além das 150 e as Propostas além do refinamento.
* BRIEFING.md: este texto.

FASE 5 — FECHAMENTO
Rode e imprima na conversa a saída real de cada verificação: contagem de etapas, campos por etapa, tipos válidos, validade de todas as evidências (script descartável, não commitado, que confere se cada arquivo:linha existe), cobertura, lista de arquivos alterados. Depois, Fluxo Git: branch `claude/chore-auditoria-design-<AAMMDD-HHMM>` criada por você a partir de main, nunca commit em main, escrita no GitHub pelo MCP `GITHUB - MCP - FOREVER` (indisponível → git da sessão; erro → imprima e pare), PR com corpo dizendo o que foi verificado, squash-merge (é só documentação) e branch apagada. Resposta final: link da PR, estado e 5 linhas com os números principais.
