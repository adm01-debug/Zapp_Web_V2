# Auditoria de UX de Navegação — Zapp Web V2

> 329 achados com evidência `arquivo:linha` lida no código. Cada achado passou por um verificador adversarial que reabriu o arquivo citado antes de aprovar. Base: commit `9ef7d36`, 06/12/2026.

## O que foi auditado

O app não é um site de páginas: é **um shell com 56 telas internas** trocadas pelo parâmetro `?view=` (`src/pages/ViewRouter.tsx:46-103`), e só **21 endereços reais** de URL (`src/routes/AppRoutes.tsx`). Quase todo problema abaixo nasce dessa escolha: o navegador acha que o usuário nunca saiu da mesma página, então Voltar, favoritar, compartilhar link, recarregar e abrir em nova aba não funcionam pelo mecanismo padrão — funcionam só pelo que o app reimplementou à mão.

| | |
|---|---|
| Achados confirmados | 329 |
| Quebrado hoje (bug de UX) | 148 |
| Não existe (lacuna) | 99 |
| Inconsistência entre telas | 37 |
| Melhoria | 45 |
| Impacto alto | 132 |
| Esforço pequeno | 184 |
| **Alto impacto + esforço pequeno** | **57** |

## Matriz impacto × esforço

| | Esforço P | Esforço M | Esforço G |
|---|---|---|---|
| **Impacto alto** | 57 | 73 | 2 |
| **Impacto medio** | 101 | 66 | 1 |
| **Impacto baixo** | 26 | 3 | 0 |

## Plano priorizado (ordem de execução)

### ONDA 1 — Agora (alto impacto, esforço pequeno) — 57 itens

| # | Melhoria | Tipo | Área |
|---|---|---|---|
| [2](#a2) | No celular não existe nenhum botão Voltar | Não existe | Modelo de historico e botao Voltar |
| [4](#a4) | Esc em Contatos fecha o painel do contato E sai do módulo | Quebrado hoje | Modelo de historico e botao Voltar |
| [21](#a21) | A mesma tela de SLA exige cargo por um caminho e não exige pelo outro | Quebrado hoje | URL, deep link e compartilhamento |
| [30](#a30) | O aviso de nova mensagem do WhatsApp não leva à conversa | Não existe | URL, deep link e compartilhamento |
| [38](#a38) | No celular não existe botão Voltar no topo — só o gesto de borda | Não existe | Mobile, tablet e gestos |
| [39](#a39) | A barra inferior cobre o fim do conteúdo (60px de barra para 56px de folga) | Quebrado hoje | Mobile, tablet e gestos |
| [40](#a40) | O cabeçalho do celular tapa o topo do conteúdo em aparelhos com notch | Quebrado hoje | Mobile, tablet e gestos |
| [42](#a42) | Dois botões flutuantes sobrepostos na tela de Conversas no celular | Quebrado hoje | Mobile, tablet e gestos |
| [45](#a45) | A seta de Voltar da conversa tem 32x32 — abaixo do mínimo de toque | Quebrado hoje | Mobile, tablet e gestos |
| [52](#a52) | Pegar o próximo da fila (TalkX/Talk Me) não aparece no celular quando nenhuma conversa está aberta | Não existe | Mobile, tablet e gestos |
| [54](#a54) | Telas fora da casca (SLA, histórico de SLA) mostram o menu lateral de 256px no celular e não têm saída | Inconsistência | Mobile, tablet e gestos |
| [58](#a58) | Esc fecha a janela E volta de tela ao mesmo tempo (sobreposições feitas à mão) | Quebrado hoje | Modais, sheets, drawers e sobreposicoes |
| [59](#a59) | A guarda do Esc não reconhece diálogos de confirmação (alertdialog) | Quebrado hoje | Modais, sheets, drawers e sobreposicoes |
| [62](#a62) | Arrastar da borda no celular troca de tela mesmo com painel aberto | Quebrado hoje | Modais, sheets, drawers e sobreposicoes |
| [76](#a76) | Campanha sem nome perde tudo em silêncio ao sair | Quebrado hoje | Fluxos multi-etapas, wizards e trabalho inacabado |
| [103](#a103) | No detalhe da fila, clicar em 'Filas' na trilha nao volta para Filas | Quebrado hoje | Orientacao: onde estou, breadcrumbs e hierarquia |
| [119](#a119) | O cabeçalho padrão já tem botão Voltar pronto e 12 de 13 telas não ligam | Não existe | Consistencia e padronizacao dos controles de navegacao |
| [121](#a121) | No assistente de campanha dois botões "Voltar" fazem coisas diferentes na mesma tela | Quebrado hoje | Consistencia e padronizacao dos controles de navegacao |
| [123](#a123) | Botões "Voltar" que não fazem nada quando a tela foi aberta por link direto | Quebrado hoje | Consistencia e padronizacao dos controles de navegacao |
| [133](#a133) | Ao trocar de tela o foco do teclado não vai para o conteúdo novo | Quebrado hoje | Acessibilidade e inclusao na navegacao |
| [134](#a134) | Esc fecha o diálogo de confirmação e, no mesmo toque, navega para a tela anterior | Quebrado hoje | Acessibilidade e inclusao na navegacao |
| [136](#a136) | Alt+← e Alt+→ são capturados até dentro de campos de texto | Quebrado hoje | Acessibilidade e inclusao na navegacao |
| [144](#a144) | O botão 'Reduzir Movimento' do próprio app não desliga a animação de troca de telas | Quebrado hoje | Acessibilidade e inclusao na navegacao |
| [152](#a152) | A rolagem volta sempre para o topo, até quando o usuário clica em Voltar | Quebrado hoje | Preservacao de estado e contexto ao navegar |
| [170](#a170) | A barra de progresso de navegacao existe no codigo mas nunca aparece na tela | Quebrado hoje | Feedback visual, transicoes e percepcao de velocidade |
| [173](#a173) | A tela antiga tem que acabar de sumir antes de a nova comecar a carregar | Quebrado hoje | Feedback visual, transicoes e percepcao de velocidade |
| [175](#a175) | O 'Reduzir Movimento' do painel de Acessibilidade nao desliga a animacao de troca de tela | Quebrado hoje | Feedback visual, transicoes e percepcao de velocidade |
| [191](#a191) | Ctrl+1 anuncia "Inbox" mas não troca a tela | Quebrado hoje | Busca global, paleta de comandos e saltos entre telas |
| [192](#a192) | Busca sem acento não encontra nada | Quebrado hoje | Busca global, paleta de comandos e saltos entre telas |
| [210](#a210) | Todo erro e toda metrica de desempenho sao atribuidos a tela '/' | Quebrado hoje | Metricas, telemetria e validacao das mudancas |
| [213](#a213) | Abandono do assistente de campanha por etapa ja e mensuravel sem evento novo | Melhoria | Metricas, telemetria e validacao das mudancas |
| [216](#a216) | Volta rapida: o sinal mais barato de clique errado, e ele ja esta meio pronto | Melhoria | Metricas, telemetria e validacao das mudancas |
| [225](#a225) | Transferir no chat não tira o atendente da conversa transferida | Quebrado hoje | Jornada: Fim do atendimento (encerrar ou transferir) não tem transição |
| [226](#a226) | Encerrar pelo cabeçalho do chat não avisa a Inbox: o diálogo fecha e nada mais acontece | Quebrado hoje | Jornada: Fim do atendimento (encerrar ou transferir) não tem transição |
| [232](#a232) | No celular, encerrar deixa o atendente preso na conversa em tela cheia | Quebrado hoje | Jornada: Fim do atendimento (encerrar ou transferir) não tem transição |
| [233](#a233) | A primeira conversa do turno abre na aba que o colega deixou escolhida | Quebrado hoje | Jornada: Troca de turno no mesmo computador: o rastro de navegação do  |
| [234](#a234) | Sair do sistema não apaga as preferências de navegação do atendente que saiu | Não existe | Jornada: Troca de turno no mesmo computador: o rastro de navegação do  |
| [241](#a241) | No celular não existe como entrar em pausa | Não existe | Jornada: Pausa e volta da pausa não existem como momento do sistema —  |
| [253](#a253) | A tela de login aparece sem uma linha dizendo o que aconteceu | Quebrado hoje | Jornada: Sessão caindo no meio do turno: a tela de login aparece sem e |
| [265](#a265) | Rascunho digitado e não enviado é apagado no clique de sair, sem aviso | Quebrado hoje | Jornada: Fim de turno: "Sair" é imediato e deixa as conversas do atend |
| [273](#a273) | Falha ao ler o cargo vira "Acesso restrito" nas 56 telas internas | Quebrado hoje | Jornada: Falha ao ler papel/permissão aparece como "Acesso restrito" — |
| [274](#a274) | A tela de bloqueio não tem "Tentar de novo", embora o sistema já saiba repetir a consulta | Não existe | Jornada: Falha ao ler papel/permissão aparece como "Acesso restrito" — |
| [281](#a281) | Passo "Conecte seu WhatsApp" joga o atendente numa tela de Acesso restrito | Quebrado hoje | Jornada: O checklist de boas-vindas manda o atendente para duas telas  |
| [282](#a282) | "Complete seu perfil" aponta para a tela de gestão de Equipe, não para onde o perfil se edita | Quebrado hoje | Jornada: O checklist de boas-vindas manda o atendente para duas telas  |
| [290](#a290) | A primeira tela de quem acabou de entrar é a conversa real de cliente, sem qualquer verificação de cargo | Não existe | Jornada: Quem ainda não tem papel nenhum (convidado recém-criado, pape |
| [295](#a295) | Telas de supervisor (SLA, detalhe de fila) abrem por endereço direto para qualquer pessoa logada | Quebrado hoje | Jornada: Quem ainda não tem papel nenhum (convidado recém-criado, pape |
| [297](#a297) | Perda de papel no meio da sessão não gera nenhum aviso na tela | Não existe | Jornada: Ganhar ou perder papel no meio da sessão acontece em silêncio |
| [298](#a298) | A tela de bloqueio trata 'acabou de perder o acesso' igual a 'nunca teve', e não oferece caminho para pedir acesso | Quebrado hoje | Jornada: Ganhar ou perder papel no meio da sessão acontece em silêncio |
| [305](#a305) | Alt+N joga o atendente numa tela de "sem permissão" porque o atalho não consulta o papel | Quebrado hoje | Jornada: Atalhos de teclado não respeitam papel: Alt+N leva o atendent |
| [310](#a310) | Quem cai na tela de bloqueio de Campanhas não tem como voltar para onde estava | Quebrado hoje | Jornada: Atalhos de teclado não respeitam papel: Alt+N leva o atendent |
| [313](#a313) | Falha ao ler o papel do usuário é exibida como "Acesso restrito" em qualquer das 56 telas | Quebrado hoje | Jornada: Falha ao ler papel/permissão vira "Acesso restrito" em todas  |
| [314](#a314) | A tela "Acesso restrito" não oferece "Tentar de novo" — só "Voltar ao Chat" | Não existe | Jornada: Falha ao ler papel/permissão vira "Acesso restrito" em todas  |
| [320](#a320) | A tela de erro mostra a frase crua do servidor, em inglês, contrariando a regra que o próprio produto já criou | Quebrado hoje | Jornada: A tela de erro de módulo mostra o texto técnico do banco ao o |
| [321](#a321) | Erro de permissão é anunciado como "Erro ao carregar X", sem dizer que o problema é acesso | Quebrado hoje | Jornada: A tela de erro de módulo mostra o texto técnico do banco ao o |
| [322](#a322) | A tela de erro não oferece nenhum caminho de navegação, nem para o Chat nem para a tela anterior | Não existe | Jornada: A tela de erro de módulo mostra o texto técnico do banco ao o |
| [323](#a323) | Falta "recarregar a página": o único botão apenas remonta a tela e repete a mesma falha | Não existe | Jornada: A tela de erro de módulo mostra o texto técnico do banco ao o |
| [324](#a324) | Quebra de qualquer uma das 56 áreas não é registrada em lugar nenhum — o time só sabe se o operador avisar | Não existe | Jornada: A tela de erro de módulo mostra o texto técnico do banco ao o |

### ONDA 2 — Em seguida — 174 itens

| # | Melhoria | Tipo | Área |
|---|---|---|---|
| [1](#a1) | Voltar interno não volta no navegador: ele reescreve a entrada atual | Quebrado hoje | Modelo de historico e botao Voltar |
| [5](#a5) | Voltar e Esc saem do assistente de campanha sem avisar do rascunho pendente | Quebrado hoje | Modelo de historico e botao Voltar |
| [12](#a12) | No celular, abrir uma conversa não conta como passo: o botão do sistema sai do Inbox | Quebrado hoje | Modelo de historico e botao Voltar |
| [20](#a20) | A conversa aberta no Chat não tem endereço próprio | Não existe | URL, deep link e compartilhamento |
| [22](#a22) | O botão Voltar de dentro do app desliga o Voltar do navegador | Quebrado hoje | URL, deep link e compartilhamento |
| [27](#a27) | Busca, filtros, ordenação e página de Contatos não ficam no endereço | Não existe | URL, deep link e compartilhamento |
| [31](#a31) | Comparar Filas e as páginas de Admin são becos sem saída: sem menu e sem voltar | Quebrado hoje | URL, deep link e compartilhamento |
| [43](#a43) | O gesto de arrastar da borda briga com o gesto nativo de voltar do celular | Quebrado hoje | Mobile, tablet e gestos |
| [46](#a46) | Com uma conversa aberta, tocar 'Chat' na barra inferior não faz nada | Quebrado hoje | Mobile, tablet e gestos |
| [51](#a51) | No celular não dá para filtrar conversas por fila, status ou tipo de contato | Não existe | Mobile, tablet e gestos |
| [56](#a56) | A altura do teclado virtual é medida e nunca usada — o campo de digitar pode ficar coberto | Não existe | Mobile, tablet e gestos |
| [60](#a60) | Cadastro de contato perde o formulário inteiro no Esc ou clique no fundo | Quebrado hoje | Modais, sheets, drawers e sobreposicoes |
| [61](#a61) | Proteção de fechamento existe, mas só em 5 arquivos dos 173 com modal | Não existe | Modais, sheets, drawers e sobreposicoes |
| [66](#a66) | Modal não tem endereço: recarregar a página perde onde o operador estava | Não existe | Modais, sheets, drawers e sobreposicoes |
| [75](#a75) | Sair do wizard de campanha pelo menu lateral não pergunta nada | Quebrado hoje | Fluxos multi-etapas, wizards e trabalho inacabado |
| [80](#a80) | Fechar a tela do envio em massa não cancela o envio | Quebrado hoje | Fluxos multi-etapas, wizards e trabalho inacabado |
| [81](#a81) | Envio em massa dispara sem confirmação e termina sem resumo | Não existe | Fluxos multi-etapas, wizards e trabalho inacabado |
| [95](#a95) | A trilha de navegacao e calculada, trafega por tres componentes e nunca aparece na tela | Quebrado hoje | Orientacao: onde estou, breadcrumbs e hierarquia |
| [96](#a96) | No desktop nao existe nenhuma faixa fixa dizendo em que tela o usuario esta | Não existe | Orientacao: onde estou, breadcrumbs e hierarquia |
| [97](#a97) | So 9 das 56 telas passam trilha para o cabecalho; as outras 47 nao tem nenhuma | Inconsistência | Orientacao: onde estou, breadcrumbs e hierarquia |
| [105](#a105) | Seis telas de URL propria abrem sem menu, sem trilha e sem botao de voltar | Quebrado hoje | Orientacao: onde estou, breadcrumbs e hierarquia |
| [107](#a107) | Configuracoes tem dois niveis de abas, mas o topo nunca diz em qual o usuario esta | Quebrado hoje | Orientacao: onde estou, breadcrumbs e hierarquia |
| [115](#a115) | Existem 19 maneiras diferentes de "voltar" no produto | Inconsistência | Consistencia e padronizacao dos controles de navegacao |
| [116](#a116) | Componente único BackControl com 4 variantes (proposta) | Melhoria | Consistencia e padronizacao dos controles de navegacao |
| [120](#a120) | No celular não existe nenhum botão de voltar: só o gesto de arrastar a borda | Não existe | Consistencia e padronizacao dos controles de navegacao |
| [127](#a127) | "Voltar", "Cancelar" e "Fechar" usados como sinônimos, e um diálogo inverte os dois | Inconsistência | Consistencia e padronizacao dos controles de navegacao |
| [146](#a146) | No celular, voltar só existe como gesto de borda — e o gesto não funciona com leitor de tela | Não existe | Acessibilidade e inclusao na navegacao |
| [151](#a151) | Toda tela é destruída e reconstruída a cada troca de view | Quebrado hoje | Preservacao de estado e contexto ao navegar |
| [153](#a153) | A conversa aberta no Inbox se fecha quando o atendente visita outra tela | Quebrado hoje | Preservacao de estado e contexto ao navegar |
| [156](#a156) | Busca digitada e filtros de Contatos somem a cada navegação | Quebrado hoje | Preservacao de estado e contexto ao navegar |
| [159](#a159) | Telas apagam a identidade da entrada do histórico, e o Voltar pode cair na view errada | Quebrado hoje | Preservacao de estado e contexto ao navegar |
| [160](#a160) | Gravação de áudio em andamento é descartada em silêncio ao trocar de tela | Quebrado hoje | Preservacao de estado e contexto ao navegar |
| [161](#a161) | Upload de arquivo em andamento é interrompido ao trocar de tela, sem aviso | Quebrado hoje | Preservacao de estado e contexto ao navegar |
| [167](#a167) | Não existe política de 'o que sobrevive à navegação': cada tela escolheu um mecanismo diferente | Não existe | Preservacao de estado e contexto ao navegar |
| [169](#a169) | O wizard do Talk X já resolve 'trabalho não salvo' — o padrão não foi levado para as outras telas | Melhoria | Preservacao de estado e contexto ao navegar |
| [174](#a174) | Duas animacoes diferentes rodam empilhadas na mesma troca de tela | Inconsistência | Feedback visual, transicoes e percepcao de velocidade |
| [176](#a176) | Todas as 56 telas carregam com o mesmo esqueleto de painel — que nao parece com a maioria delas | Melhoria | Feedback visual, transicoes e percepcao de velocidade |
| [178](#a178) | Nenhuma tela e pre-carregada quando o mouse passa pelo item do menu | Não existe | Feedback visual, transicoes e percepcao de velocidade |
| [188](#a188) | No celular, o unico jeito de voltar e um gesto invisivel que so se revela depois de comecar | Não existe | Feedback visual, transicoes e percepcao de velocidade |
| [190](#a190) | A busca dentro das mensagens existe no código mas está inalcançável no produto | Quebrado hoje | Busca global, paleta de comandos e saltos entre telas |
| [193](#a193) | Escolher um produto do catálogo recarrega o sistema inteiro | Quebrado hoje | Busca global, paleta de comandos e saltos entre telas |
| [208](#a208) | Nenhuma navegacao e registrada: nao ha como saber por onde as pessoas andam | Não existe | Metricas, telemetria e validacao das mudancas |
| [212](#a212) | Acesso negado so e medido nas poucas telas com endereco proprio — as 56 telas internas negam em silencio | Melhoria | Metricas, telemetria e validacao das mudancas |
| [214](#a214) | Evento novo nav_view_opened: a base de tudo, com molde pronto no repositorio | Melhoria | Metricas, telemetria e validacao das mudancas |
| [215](#a215) | Os quatro jeitos de voltar sao indistinguiveis: nao da para saber se o Voltar serve | Não existe | Metricas, telemetria e validacao das mudancas |
| [218](#a218) | KPI prioritario sem dado: tempo ate abrir a primeira conversa na sessao | Não existe | Metricas, telemetria e validacao das mudancas |
| [220](#a220) | Teste A/B e liberacao por partes ja sao possiveis: a infraestrutura esta pronta e subutilizada | Melhoria | Metricas, telemetria e validacao das mudancas |
| [221](#a221) | A varredura automatizada de 42 telas prova que abrem, nao que a navegacao funciona | Não existe | Metricas, telemetria e validacao das mudancas |
| [222](#a222) | Faltam 7 cenarios automatizados de navegacao; hoje existe exatamente um | Não existe | Metricas, telemetria e validacao das mudancas |
| [227](#a227) | O campo de digitar continua ativo em conversa encerrada ou já transferida | Não existe | Jornada: Fim do atendimento (encerrar ou transferir) não tem transição |
| [228](#a228) | Não existe "próxima conversa": nem automática, nem por atalho | Não existe | Jornada: Fim do atendimento (encerrar ou transferir) não tem transição |
| [242](#a242) | Marcar-se "Ausente" não para a chegada de novas conversas | Não existe | Jornada: Pausa e volta da pausa não existem como momento do sistema —  |
| [243](#a243) | A conversa que ficou com quem saiu só é devolvida depois de 30 minutos, pela rotina do servidor | Quebrado hoje | Jornada: Pausa e volta da pausa não existem como momento do sistema —  |
| [245](#a245) | A volta da pausa não responde "o que chegou enquanto eu estive fora?" | Não existe | Jornada: Pausa e volta da pausa não existem como momento do sistema —  |
| [248](#a248) | Ficar com a aba aberta conta como estar presente | Quebrado hoje | Jornada: Pausa e volta da pausa não existem como momento do sistema —  |
| [254](#a254) | Expiração de sessão é tratada como logout voluntário e apaga todos os rascunhos na hora | Quebrado hoje | Jornada: Sessão caindo no meio do turno: a tela de login aparece sem e |
| [255](#a255) | Mensagens que o atendente já enviou e estavam esperando rede são apagadas quando a sessão cai | Quebrado hoje | Jornada: Sessão caindo no meio do turno: a tela de login aparece sem e |
| [256](#a256) | A renovação da sessão na volta da aba falha em silêncio e só vira log | Quebrado hoje | Jornada: Sessão caindo no meio do turno: a tela de login aparece sem e |
| [260](#a260) | Clicar em Sair encerra o turno na hora, sem uma única pergunta | Não existe | Jornada: Fim de turno: "Sair" é imediato e deixa as conversas do atend |
| [261](#a261) | Sair não devolve nem repassa as conversas atribuídas ao atendente | Não existe | Jornada: Fim de turno: "Sair" é imediato e deixa as conversas do atend |
| [262](#a262) | O resgate automático só funciona se houver outro atendente "recente" — no fim do dia não há, e a conversa fica parada | Quebrado hoje | Jornada: Fim de turno: "Sair" é imediato e deixa as conversas do atend |
| [263](#a263) | O relógio dos 30 minutos conta desde o login, não desde a última ação do atendente | Quebrado hoje | Jornada: Fim de turno: "Sair" é imediato e deixa as conversas do atend |
| [264](#a264) | O sistema sabe no ato que o atendente saiu, mas o resgate ignora essa informação | Melhoria | Jornada: Fim de turno: "Sair" é imediato e deixa as conversas do atend |
| [266](#a266) | Mensagem que o atendente já mandou (esperando a internet voltar) é descartada no logout em silêncio | Quebrado hoje | Jornada: Fim de turno: "Sair" é imediato e deixa as conversas do atend |
| [275](#a275) | Falha na permissão nomeada (Multiplix) não é tratada em nenhum lugar e não tem como ser repetida | Não existe | Jornada: Falha ao ler papel/permissão aparece como "Acesso restrito" — |
| [276](#a276) | Sessão expirada é apresentada como falta de permissão, sem o caminho "entrar de novo" | Quebrado hoje | Jornada: Falha ao ler papel/permissão aparece como "Acesso restrito" — |
| [277](#a277) | O menu encolhe sem avisar quando a leitura de cargos falha | Quebrado hoje | Jornada: Falha ao ler papel/permissão aparece como "Acesso restrito" — |
| [285](#a285) | O onboarding inteiro ignora cargo, enquanto o tour guiado já resolve isso — o padrão existe e não foi aplicado ao checklist | Não existe | Jornada: O checklist de boas-vindas manda o atendente para duas telas  |
| [289](#a289) | Conta sem papel nenhum navega igual a um atendente pleno | Quebrado hoje | Jornada: Quem ainda não tem papel nenhum (convidado recém-criado, pape |
| [291](#a291) | O banco recusa dar papel a quem tem e-mail de fora, e a tela libera tudo igual | Quebrado hoje | Jornada: Quem ainda não tem papel nenhum (convidado recém-criado, pape |
| [299](#a299) | Recurso de supervisor continua à vista depois do rebaixamento porque o perfil em memória não é relido | Quebrado hoje | Jornada: Ganhar ou perder papel no meio da sessão acontece em silêncio |
| [315](#a315) | Quando a leitura falha, o menu lateral aparece encurtado sem nenhum aviso | Quebrado hoje | Jornada: Falha ao ler papel/permissão vira "Acesso restrito" em todas  |
| [319](#a319) | Sessão expirada também cai em "Acesso restrito" em vez de pedir novo login | Quebrado hoje | Jornada: Falha ao ler papel/permissão vira "Acesso restrito" em todas  |
| [3](#a3) | Esc dispara duas ações ao mesmo tempo (sai do modo zen E troca de tela) | Quebrado hoje | Modelo de historico e botao Voltar |
| [14](#a14) | Avançar existe no motor e nos gestos, mas não tem nenhum controle visível | Inconsistência | Modelo de historico e botao Voltar |
| [16](#a16) | Voltar pode cair em tela sem permissão ou inexistente, e 'Em construção' não tem saída | Inconsistência | Modelo de historico e botao Voltar |
| [24](#a24) | Endereço com nome de tela errado acusa falta de permissão em vez de tela inexistente | Quebrado hoje | URL, deep link e compartilhamento |
| [25](#a25) | Fora da tela principal, a aba do navegador perde o nome da tela | Não existe | URL, deep link e compartilhamento |
| [26](#a26) | Telas avançadas mostram o apelido técnico no título da aba, e o grupo errado na tela | Quebrado hoje | URL, deep link e compartilhamento |
| [28](#a28) | A aba escolhida em Configurações e em Admin não vai para o endereço | Não existe | URL, deep link e compartilhamento |
| [32](#a32) | No detalhe de uma fila, a trilha diz "Filas" mas leva ao Chat | Quebrado hoje | URL, deep link e compartilhamento |
| [33](#a33) | "Acesso negado" não oferece pedir acesso nem repetir a tentativa | Melhoria | URL, deep link e compartilhamento |
| [34](#a34) | Atalhos de Voltar e o gesto de arrastar na borda não funcionam fora da tela principal | Não existe | URL, deep link e compartilhamento |
| [41](#a41) | A proteção de notch e indicador de home é desligada acima de 767px (tablet e celular deitado) | Quebrado hoje | Mobile, tablet e gestos |
| [47](#a47) | A barra inferior cobre 4 áreas de 56 — nas outras 52 ela fica sem nada aceso | Melhoria | Mobile, tablet e gestos |
| [48](#a48) | No primeiro instante o celular desenha o layout de desktop e depois pula | Quebrado hoje | Mobile, tablet e gestos |
| [50](#a50) | Os controles rápidos do menu lateral têm 36x36 — pequenos para dedo em tablet | Quebrado hoje | Mobile, tablet e gestos |
| [53](#a53) | 'Abrir conversa em janela' aparece no celular, onde os controles de janela não fazem nada | Quebrado hoje | Mobile, tablet e gestos |
| [63](#a63) | Painel inferior (bottom sheet) sem botão de fechar e com alça que não funciona | Quebrado hoje | Modais, sheets, drawers e sobreposicoes |
| [65](#a65) | Painéis laterais com largura fixa estouram em telas estreitas | Quebrado hoje | Modais, sheets, drawers e sobreposicoes |
| [70](#a70) | O painel de ferramentas de IA se declara modal, mas cobre só o chat | Quebrado hoje | Modais, sheets, drawers e sobreposicoes |
| [71](#a71) | Compositor de e-mail: Esc não fecha a caixinha | Quebrado hoje | Modais, sheets, drawers e sobreposicoes |
| [74](#a74) | Menus e popovers continuam flutuando quando o item que os abriu sai da tela | Melhoria | Modais, sheets, drawers e sobreposicoes |
| [77](#a77) | Etapas à frente parecem clicáveis mas não fazem nada | Quebrado hoje | Fluxos multi-etapas, wizards e trabalho inacabado |
| [82](#a82) | Voltar no envio em massa apaga o contato já escolhido | Quebrado hoje | Fluxos multi-etapas, wizards e trabalho inacabado |
| [86](#a86) | Importar templates: sobrescrita em lote sem revisão explícita | Melhoria | Fluxos multi-etapas, wizards e trabalho inacabado |
| [88](#a88) | Passo de playbook sem título é descartado em silêncio | Quebrado hoje | Fluxos multi-etapas, wizards e trabalho inacabado |
| [90](#a90) | O checklist de configuração se fecha sozinho em 8 segundos | Quebrado hoje | Fluxos multi-etapas, wizards e trabalho inacabado |
| [91](#a91) | Dispensar o checklist é definitivo e não há como trazê-lo de volta | Não existe | Fluxos multi-etapas, wizards e trabalho inacabado |
| [98](#a98) | As trilhas escritas a mao citam grupos que nao existem no menu ('Gestao', 'Configuracoes') | Quebrado hoje | Orientacao: onde estou, breadcrumbs e hierarquia |
| [100](#a100) | Oito telas sao rotuladas com o grupo errado: 'Comunicacao', que nao existe no menu | Quebrado hoje | Orientacao: onde estou, breadcrumbs e hierarquia |
| [101](#a101) | Nove telas administrativas aparecem com o codigo interno no lugar do nome | Quebrado hoje | Orientacao: onde estou, breadcrumbs e hierarquia |
| [102](#a102) | Nove telas administrativas nao tem entrada no menu do computador — so no celular e no Ctrl+K | Não existe | Orientacao: onde estou, breadcrumbs e hierarquia |
| [104](#a104) | Na tela de historico de SLA nenhum item do menu fica aceso | Quebrado hoje | Orientacao: onde estou, breadcrumbs e hierarquia |
| [106](#a106) | Nas telas de URL propria o titulo da aba do navegador nao muda | Quebrado hoje | Orientacao: onde estou, breadcrumbs e hierarquia |
| [108](#a108) | A unica trilha realmente visivel (Campanhas/Talk X) e texto morto: nao da para clicar | Quebrado hoje | Orientacao: onde estou, breadcrumbs e hierarquia |
| [110](#a110) | A busca de telas so encontra pelo nome oficial — sem sinonimos nem o nome que aparece na tela | Não existe | Orientacao: onde estou, breadcrumbs e hierarquia |
| [112](#a112) | Duas telas comecam a hierarquia de titulos no meio: nao tem titulo principal | Quebrado hoje | Orientacao: onde estou, breadcrumbs e hierarquia |
| [113](#a113) | A tela de acesso negado nao diz o que foi negado e so oferece 'Voltar ao Chat' | Melhoria | Orientacao: onde estou, breadcrumbs e hierarquia |
| [117](#a117) | Duas flechas diferentes para a mesma ação de voltar | Inconsistência | Consistencia e padronizacao dos controles de navegacao |
| [118](#a118) | O chevron da esquerda tem 4 significados diferentes no produto | Inconsistência | Consistencia e padronizacao dos controles de navegacao |
| [122](#a122) | Botão de voltar ocupando o lugar da ação principal | Inconsistência | Consistencia e padronizacao dos controles de navegacao |
| [124](#a124) | Área de toque dos controles de voltar varia de 28px a 44px e algumas encolhem no celular | Quebrado hoje | Consistencia e padronizacao dos controles de navegacao |
| [125](#a125) | Só um botão de voltar no produto ensina o atalho de teclado | Melhoria | Consistencia e padronizacao dos controles de navegacao |
| [135](#a135) | No modo zen, um único Esc sai do modo zen E volta de tela | Quebrado hoje | Acessibilidade e inclusao na navegacao |
| [138](#a138) | O painel de ajuda anuncia três atalhos que não existem | Quebrado hoje | Acessibilidade e inclusao na navegacao |
| [139](#a139) | Existem três implementações de 'pular para o conteúdo', e duas aparecem ao mesmo tempo | Inconsistência | Acessibilidade e inclusao na navegacao |
| [142](#a142) | O anúncio de troca de tela dispara ao abrir o app e lê o código interno em telas fora do menu | Quebrado hoje | Acessibilidade e inclusao na navegacao |
| [143](#a143) | Quando a tela é negada por permissão, o anúncio diz que a pessoa chegou lá | Quebrado hoje | Acessibilidade e inclusao na navegacao |
| [145](#a145) | A tela de 'página não encontrada' anima tudo mesmo com movimento reduzido e não tem landmark | Quebrado hoje | Acessibilidade e inclusao na navegacao |
| [147](#a147) | O botão Voltar desaparece debaixo do foco e o teclado cai no vazio | Quebrado hoje | Acessibilidade e inclusao na navegacao |
| [148](#a148) | A estrela de favoritar tem alvo de 20px, abaixo do mínimo e sobreposta ao item do menu | Quebrado hoje | Acessibilidade e inclusao na navegacao |
| [155](#a155) | Existe um cache de 30 minutos das conversas, mas ele só é usado quando falta internet | Melhoria | Preservacao de estado e contexto ao navegar |
| [157](#a157) | A busca digitada do Inbox é zerada, embora chips e fila sejam lembrados | Inconsistência | Preservacao de estado e contexto ao navegar |
| [158](#a158) | Filtros de uma tela vazam para outra pela barra de endereço | Quebrado hoje | Preservacao de estado e contexto ao navegar |
| [165](#a165) | Chat de Equipe duplica notificação em cada aba aberta | Inconsistência | Preservacao de estado e contexto ao navegar |
| [166](#a166) | Sair em uma aba apaga o texto não enviado das outras, sem nenhum aviso | Não existe | Preservacao de estado e contexto ao navegar |
| [168](#a168) | Conversa com rascunho não é sinalizada na lista — o texto fica invisível até reabrir | Não existe | Preservacao de estado e contexto ao navegar |
| [171](#a171) | O sinal de 'estou carregando' do React e calculado e jogado no lixo | Não existe | Feedback visual, transicoes e percepcao de velocidade |
| [172](#a172) | A animacao de troca de tela e sempre igual — nao mostra se o usuario esta entrando ou voltando | Melhoria | Feedback visual, transicoes e percepcao de velocidade |
| [177](#a177) | O esqueleto pisca: aparece e sai em menos de 100 ms nas telas que ja estao pre-carregadas | Melhoria | Feedback visual, transicoes e percepcao de velocidade |
| [182](#a182) | Clicar num item do menu nao mostra que aquele item especifico esta carregando | Melhoria | Feedback visual, transicoes e percepcao de velocidade |
| [183](#a183) | Durante a checagem de permissao, a tela promete um painel que pode nunca vir | Quebrado hoje | Feedback visual, transicoes e percepcao de velocidade |
| [187](#a187) | A vibracao no mobile e inconsistente e falta exatamente onde mais ajudaria: no gesto de voltar | Inconsistência | Feedback visual, transicoes e percepcao de velocidade |
| [189](#a189) | A tela de abertura do app anima duas manchas desfocadas gigantes em loop, no pior momento possivel | Melhoria | Feedback visual, transicoes e percepcao de velocidade |
| [194](#a194) | Os atalhos "Contatos" e "Configurações" existem pela metade: sem tecla e com o mesmo defeito do Inbox | Não existe | Busca global, paleta de comandos e saltos entre telas |
| [195](#a195) | A cessão do Ctrl+K para a tela de Ajuda do Talk X é furada por um segundo escutador | Quebrado hoje | Busca global, paleta de comandos e saltos entre telas |
| [199](#a199) | O atalho de cada módulo não aparece na paleta, só no menu lateral aberto | Melhoria | Busca global, paleta de comandos e saltos entre telas |
| [200](#a200) | Alt+T está anunciado para Telefonia e faz outra coisa | Inconsistência | Busca global, paleta de comandos e saltos entre telas |
| [211](#a211) | Pagina nao encontrada nao deixa rastro nenhum | Não existe | Metricas, telemetria e validacao das mudancas |
| [217](#a217) | Nao jogar evento de navegacao na tabela de auditoria: ela cresce para sempre | Quebrado hoje | Metricas, telemetria e validacao das mudancas |
| [219](#a219) | Saida do sistema nao e registrada: nao ha duracao de sessao nem comparacao por papel | Não existe | Metricas, telemetria e validacao das mudancas |
| [224](#a224) | Das 56 telas do sistema, nao se sabe quais estao mortas | Não existe | Metricas, telemetria e validacao das mudancas |
| [229](#a229) | A conversa encerrada ou transferida sai da lista mas continua aberta no painel | Quebrado hoje | Jornada: Fim do atendimento (encerrar ou transferir) não tem transição |
| [230](#a230) | Reabrir conversa leva a lista para o lugar certo; encerrar e transferir não levam a lugar nenhum | Inconsistência | Jornada: Fim do atendimento (encerrar ou transferir) não tem transição |
| [231](#a231) | "Devolver à fila" é o terceiro fim de atendimento e também para no toast — sem nem recarregar a lista | Não existe | Jornada: Fim do atendimento (encerrar ou transferir) não tem transição |
| [235](#a235) | A busca rápida (Ctrl+K) mostra os 'Recentes' do colega | Quebrado hoje | Jornada: Troca de turno no mesmo computador: o rastro de navegação do  |
| [236](#a236) | No celular compartilhado, o menu abre com os 'Recentes' do turno anterior | Quebrado hoje | Jornada: Troca de turno no mesmo computador: o rastro de navegação do  |
| [238](#a238) | Os grupos abertos/fechados da barra lateral também são herdados do colega | Inconsistência | Jornada: Troca de turno no mesmo computador: o rastro de navegação do  |
| [240](#a240) | Nenhum teste cobre 'trocar de atendente não herda preferência de navegação' | Não existe | Jornada: Troca de turno no mesmo computador: o rastro de navegação do  |
| [246](#a246) | A pausa nunca termina sozinha e ninguém lembra o atendente | Não existe | Jornada: Pausa e volta da pausa não existem como momento do sistema —  |
| [247](#a247) | Transferir conversa oferece colega em pausa como se estivesse disponível | Quebrado hoje | Jornada: Pausa e volta da pausa não existem como momento do sistema —  |
| [259](#a259) | O botão Sair é um clique só e apaga rascunhos e fila sem perguntar | Quebrado hoje | Jornada: Sessão caindo no meio do turno: a tela de login aparece sem e |
| [268](#a268) | O atendente não tem onde ver "quantas conversas estão no meu nome" antes de sair | Não existe | Jornada: Fim de turno: "Sair" é imediato e deixa as conversas do atend |
| [272](#a272) | O produto já tem a trava certa para saída com pendência — só não no fim do turno | Inconsistência | Jornada: Fim de turno: "Sair" é imediato e deixa as conversas do atend |
| [279](#a279) | A mesma confusão se repete dentro do CRM 360° (e no mesmo molde de outras telas de staff) | Inconsistência | Jornada: Falha ao ler papel/permissão aparece como "Acesso restrito" — |
| [280](#a280) | Nenhum teste cobre a falha de leitura nas telas internas — os testes atuais fingem que ela não existe | Não existe | Jornada: Falha ao ler papel/permissão aparece como "Acesso restrito" — |
| [284](#a284) | "Configure horário de atendimento" leva o atendente para Configurações, onde a aba Horário não existe para ele | Quebrado hoje | Jornada: O checklist de boas-vindas manda o atendente para duas telas  |
| [286](#a286) | A faixa de boas-vindas nunca sai sozinha para o atendente, e dispensá-la é irreversível | Quebrado hoje | Jornada: O checklist de boas-vindas manda o atendente para duas telas  |
| [287](#a287) | O passo do WhatsApp olha a empresa inteira, não a conta do usuário — e pode ficar aberto por falta de permissão de leitura | Melhoria | Jornada: O checklist de boas-vindas manda o atendente para duas telas  |
| [292](#a292) | A lista de usuários do Admin mostra "Atendente" para quem não tem cargo nenhum | Quebrado hoje | Jornada: Quem ainda não tem papel nenhum (convidado recém-criado, pape |
| [293](#a293) | A aba Identidades afirma que quem não tem papel "não tem permissão alguma" — e isso é falso | Quebrado hoje | Jornada: Quem ainda não tem papel nenhum (convidado recém-criado, pape |
| [296](#a296) | Nenhum teste cobre a pessoa com lista de papéis vazia | Não existe | Jornada: Quem ainda não tem papel nenhum (convidado recém-criado, pape |
| [302](#a302) | O conteúdo da tela recarrega do zero na troca de papel, sem dizer por quê | Quebrado hoje | Jornada: Ganhar ou perder papel no meio da sessão acontece em silêncio |
| [303](#a303) | Nas rotas de administração o rebaixado cai em 'Acesso negado' com o endereço técnico e nenhuma pista do que mudou | Inconsistência | Jornada: Ganhar ou perder papel no meio da sessão acontece em silêncio |
| [306](#a306) | Alt+N existe, funciona, e não é anunciado em nenhum lugar do produto | Não existe | Jornada: Atalhos de teclado não respeitam papel: Alt+N leva o atendent |
| [308](#a308) | O painel de ajuda anuncia três atalhos (G H, G I, G S) que não existem no sistema | Quebrado hoje | Jornada: Atalhos de teclado não respeitam papel: Alt+N leva o atendent |
| [311](#a311) | O atalho de navegação dispara com diálogo aberto e troca a tela por baixo do modal | Quebrado hoje | Jornada: Atalhos de teclado não respeitam papel: Alt+N leva o atendent |
| [312](#a312) | Nada no projeto impede que o mapa de atalhos volte a apontar para uma tela restrita | Não existe | Jornada: Atalhos de teclado não respeitam papel: Alt+N leva o atendent |
| [317](#a317) | Bloqueio nas 56 telas não deixa nenhum rastro: suporte não consegue distinguir falha de restrição | Não existe | Jornada: Falha ao ler papel/permissão vira "Acesso restrito" em todas  |
| [318](#a318) | Um botão "Tentar de novo" funcionaria pela metade: a nova tentativa só recarrega papéis, não as permissões | Não existe | Jornada: Falha ao ler papel/permissão vira "Acesso restrito" em todas  |
| [325](#a325) | A tela de erro não é anunciada para quem usa leitor de tela | Não existe | Jornada: A tela de erro de módulo mostra o texto técnico do banco ao o |
| [326](#a326) | O aviso de tentativas usa jargão de programa ("Tentativas automáticas esgotadas (2)") | Melhoria | Jornada: A tela de erro de módulo mostra o texto técnico do banco ao o |
| [328](#a328) | As repetições automáticas fazem o operador esperar em branco mesmo quando o erro nunca vai se resolver | Melhoria | Jornada: A tela de erro de módulo mostra o texto técnico do banco ao o |

### ONDA 3 — Projeto — 68 itens

| # | Melhoria | Tipo | Área |
|---|---|---|---|
| [11](#a11) | O histórico guarda só o nome da tela, não o item aberto: Voltar não reabre a conversa/contato | Não existe | Modelo de historico e botao Voltar |
| [154](#a154) | Voltar ao Inbox recarrega conversas e mensagens do zero, com esqueleto na tela | Quebrado hoje | Preservacao de estado e contexto ao navegar |
| [6](#a6) | Atalhos de Voltar/Avançar não existem no painel de atalhos e não podem ser desligados | Não existe | Modelo de historico e botao Voltar |
| [7](#a7) | Nenhuma das 56 telas internas tem Voltar no topo; o único uso do recurso ignora o histórico | Não existe | Modelo de historico e botao Voltar |
| [8](#a8) | A trilha de navegação é calculada e repassada por três camadas, mas nunca desenhada | Não existe | Modelo de historico e botao Voltar |
| [9](#a9) | Recarregar a página mantém a tela, mas apaga o histórico e o botão Voltar desaparece | Quebrado hoje | Modelo de historico e botao Voltar |
| [10](#a10) | Voltar sempre joga a rolagem para o topo da tela anterior | Quebrado hoje | Modelo de historico e botao Voltar |
| [13](#a13) | Diálogos e painéis não entram no histórico: o botão do sistema não fecha modal | Não existe | Modelo de historico e botao Voltar |
| [17](#a17) | Sem histórico (deep link, notificação, busca global) não existe nenhuma saída 'para cima' | Melhoria | Modelo de historico e botao Voltar |
| [18](#a18) | Voltar cronológico é o certo para 56 telas, mas sem o complemento hierárquico ele perde em loop e em link direto | Melhoria | Modelo de historico e botao Voltar |
| [29](#a29) | Parâmetros de um módulo ficam pendurados ao trocar de tela e contaminam o próximo | Quebrado hoje | URL, deep link e compartilhamento |
| [37](#a37) | Não há endereços curtos e legíveis para mandar por WhatsApp ou e-mail | Melhoria | URL, deep link e compartilhamento |
| [44](#a44) | O gesto de borda não é desligado dentro de carrossel, diálogo ou painel aberto | Quebrado hoje | Mobile, tablet e gestos |
| [49](#a49) | Tablet é tratado como desktop: iPad em pé recebe o menu lateral de 256px | Inconsistência | Mobile, tablet e gestos |
| [64](#a64) | O bottom sheet do celular existe, mas só duas telas usam — o resto empurra painel lateral de 75% | Não existe | Modais, sheets, drawers e sobreposicoes |
| [67](#a67) | No celular o modal parece um cartão flutuante, não uma tela | Melhoria | Modais, sheets, drawers e sobreposicoes |
| [72](#a72) | Faixas de camada (z-index) sem padrão: cada sobreposição escolheu a sua | Inconsistência | Modais, sheets, drawers e sobreposicoes |
| [73](#a73) | Botão Voltar da sidebar troca a tela sem perceber que há painel aberto | Quebrado hoje | Modais, sheets, drawers e sobreposicoes |
| [79](#a79) | Botão Continuar bloqueado sem dizer o que falta (nas etapas 1 e 2) | Quebrado hoje | Fluxos multi-etapas, wizards e trabalho inacabado |
| [85](#a85) | Importar templates: clicar fora joga fora toda a revisão do arquivo | Quebrado hoje | Fluxos multi-etapas, wizards e trabalho inacabado |
| [89](#a89) | Editor de playbooks fecha sem perguntar e não deixa reordenar passos | Não existe | Fluxos multi-etapas, wizards e trabalho inacabado |
| [92](#a92) | Seguir um passo do checklist faz o próprio checklist desaparecer | Quebrado hoje | Fluxos multi-etapas, wizards e trabalho inacabado |
| [93](#a93) | Fechar o tour de boas-vindas no primeiro passo encerra o tour para sempre | Quebrado hoje | Fluxos multi-etapas, wizards e trabalho inacabado |
| [99](#a99) | O nome da tela, o nome no menu e o titulo da aba do navegador sao tres textos diferentes | Inconsistência | Orientacao: onde estou, breadcrumbs e hierarquia |
| [111](#a111) | A lista 'Recentes' da busca so registra o que foi aberto pela propria busca | Quebrado hoje | Orientacao: onde estou, breadcrumbs e hierarquia |
| [126](#a126) | O atalho de voltar não está na lista de atalhos e disputa o Esc com outra função | Não existe | Consistencia e padronizacao dos controles de navegacao |
| [128](#a128) | Tamanhos, raios e espaçamentos dos controles de navegação escritos à mão, fora do tema | Inconsistência | Consistencia e padronizacao dos controles de navegacao |
| [129](#a129) | As telas recebem o comando de voltar do app, mas ninguém usa | Não existe | Consistencia e padronizacao dos controles de navegacao |
| [130](#a130) | O produto sabe de onde o atendente veio, mas quase nunca mostra | Não existe | Consistencia e padronizacao dos controles de navegacao |
| [137](#a137) | Voltar, avançar e ir para o início não são remapeáveis — nem aparecem na lista de atalhos | Não existe | Acessibilidade e inclusao na navegacao |
| [140](#a140) | Dois dos quatro atalhos de 'pular para' nunca podem aparecer | Não existe | Acessibilidade e inclusao na navegacao |
| [141](#a141) | O app mantém quatro 'canais de aviso' para leitor de tela e três não têm ninguém falando | Inconsistência | Acessibilidade e inclusao na navegacao |
| [162](#a162) | Áudio de mensagem para de tocar ao sair da tela; chamada de voz continua | Inconsistência | Preservacao de estado e contexto ao navegar |
| [163](#a163) | Mesma conversa aberta na janela avulsa e no Inbox: os dois rascunhos se sobrescrevem | Quebrado hoje | Preservacao de estado e contexto ao navegar |
| [164](#a164) | A janela avulsa não avisa que a conversa está aberta, e o alerta soa em cima de quem está lendo | Quebrado hoje | Preservacao de estado e contexto ao navegar |
| [180](#a180) | Quando sai uma versao nova, a tela recarrega sozinha sem avisar (mas a tela de erro NAO mostra mensagem tecnica) | Quebrado hoje | Feedback visual, transicoes e percepcao de velocidade |
| [181](#a181) | A recarga automatica joga fora a tela em que o usuario estava e o que ele havia rolado | Melhoria | Feedback visual, transicoes e percepcao de velocidade |
| [186](#a186) | Voltar sempre joga a tela para o topo, mesmo quando o usuario estava no meio da lista | Melhoria | Feedback visual, transicoes e percepcao de velocidade |
| [196](#a196) | A paleta não lembra o que o usuário já buscou | Não existe | Busca global, paleta de comandos e saltos entre telas |
| [197](#a197) | Os módulos entram na paleta sem sinônimos: só o nome exato e o apelido técnico | Melhoria | Busca global, paleta de comandos e saltos entre telas |
| [198](#a198) | A paleta de comandos não tem comandos — só pula entre módulos | Não existe | Busca global, paleta de comandos e saltos entre telas |
| [201](#a201) | Os favoritos do menu não aparecem na paleta | Não existe | Busca global, paleta de comandos e saltos entre telas |
| [202](#a202) | Abrir um resultado substitui a tela e não há caminho de volta para a busca | Melhoria | Busca global, paleta de comandos e saltos entre telas |
| [203](#a203) | O sistema sempre abre no Chat, sem lembrar a última tela nem considerar o papel | Não existe | Busca global, paleta de comandos e saltos entre telas |
| [204](#a204) | As listas longas de conversas e contatos não andam pelo teclado | Não existe | Busca global, paleta de comandos e saltos entre telas |
| [205](#a205) | A Atividade Recente do Dashboard não leva a nada e o "Ver todas" perde o item | Não existe | Busca global, paleta de comandos e saltos entre telas |
| [209](#a209) | A tela chamada Telemetria mede o banco externo, nao a pessoa — e quem grava e uma funcao de servidor, nao o navegador | Inconsistência | Metricas, telemetria e validacao das mudancas |
| [223](#a223) | O painel do dono cabe como aba nova na Telemetria, mas o item de menu precisa mudar de nome e de porta | Melhoria | Metricas, telemetria e validacao das mudancas |
| [237](#a237) | Não existe um único lugar que monte as chaves 'por dono' — cada tela repete a convenção à mão | Não existe | Jornada: Troca de turno no mesmo computador: o rastro de navegação do  |
| [239](#a239) | O modo das Tarefas (Lista/Quadro/Agenda) vem do turno anterior | Inconsistência | Jornada: Troca de turno no mesmo computador: o rastro de navegação do  |
| [244](#a244) | Não existe estado de pausa na tela: a escolha só troca a cor de uma bolinha | Não existe | Jornada: Pausa e volta da pausa não existem como momento do sistema —  |
| [249](#a249) | Status escolhido vale só naquele navegador e os dispositivos brigam entre si | Quebrado hoje | Jornada: Pausa e volta da pausa não existem como momento do sistema —  |
| [250](#a250) | Não existe histórico de pausa: ninguém consegue medir tempo em pausa | Não existe | Jornada: Pausa e volta da pausa não existem como momento do sistema —  |
| [257](#a257) | Depois do novo login o atendente volta ao módulo certo, mas não à conversa que estava aberta | Não existe | Jornada: Sessão caindo no meio do turno: a tela de login aparece sem e |
| [258](#a258) | Não existe nenhum aviso de que a sessão está perto de acabar | Não existe | Jornada: Sessão caindo no meio do turno: a tela de login aparece sem e |
| [267](#a267) | "Devolver à fila" só existe dentro de cada conversa, uma por uma | Não existe | Jornada: Fim de turno: "Sair" é imediato e deixa as conversas do atend |
| [269](#a269) | A saída de turno não deixa rastro nenhum para o supervisor | Não existe | Jornada: Fim de turno: "Sair" é imediato e deixa as conversas do atend |
| [270](#a270) | Depois do Sair, a sessão do atendente continua marcada como ativa no servidor até a madrugada | Quebrado hoje | Jornada: Fim de turno: "Sair" é imediato e deixa as conversas do atend |
| [271](#a271) | Sessão expirada ou revogada derruba o atendente pelo mesmo caminho seco | Não existe | Jornada: Fim de turno: "Sair" é imediato e deixa as conversas do atend |
| [278](#a278) | Bloqueio nas telas internas não deixa registro, então o suporte não sabe se houve falha ou negação | Não existe | Jornada: Falha ao ler papel/permissão aparece como "Acesso restrito" — |
| [283](#a283) | Não existe nenhuma tela que permita trocar o nome do perfil, embora o passo exija nome preenchido | Não existe | Jornada: O checklist de boas-vindas manda o atendente para duas telas  |
| [294](#a294) | A tela que detecta "sem papel" não oferece nenhum botão para liberar o acesso | Não existe | Jornada: Quem ainda não tem papel nenhum (convidado recém-criado, pape |
| [300](#a300) | Promoção também é silenciosa: as telas novas aparecem no menu sem ninguém dizer | Não existe | Jornada: Ganhar ou perder papel no meio da sessão acontece em silêncio |
| [301](#a301) | Voltar (botão, Alt+← e Esc) continua apontando para telas que a pessoa acabou de perder | Quebrado hoje | Jornada: Ganhar ou perder papel no meio da sessão acontece em silêncio |
| [304](#a304) | A mudança de papel pode levar minutos para chegar — ou não chegar — em quem não sai da tela | Não existe | Jornada: Ganhar ou perder papel no meio da sessão acontece em silêncio |
| [307](#a307) | O painel de ajuda de atalhos não lista nenhum dos 10 atalhos de navegação Alt+letra | Não existe | Jornada: Atalhos de teclado não respeitam papel: Alt+N leva o atendent |
| [316](#a316) | A mesma regra de "esconder o que não pode" está repetida em quatro lugares, e três ignoram erro e carregamento | Inconsistência | Jornada: Falha ao ler papel/permissão vira "Acesso restrito" em todas  |
| [327](#a327) | A tela não dá nenhuma referência que o operador possa passar ao suporte | Melhoria | Jornada: A tela de erro de módulo mostra o texto técnico do banco ao o |

### ONDA 4 — Acabamento — 30 itens

| # | Melhoria | Tipo | Área |
|---|---|---|---|
| [206](#a206) | Resultado de mensagem abre a conversa mas não para na mensagem encontrada | Não existe | Busca global, paleta de comandos e saltos entre telas |
| [15](#a15) | Botão Voltar fantasma: o espaço é reservado só com a barra recolhida | Quebrado hoje | Modelo de historico e botao Voltar |
| [23](#a23) | A tela ?view=public-api está no sistema mas é impossível de abrir | Quebrado hoje | URL, deep link e compartilhamento |
| [35](#a35) | A tela pedida antes do login é perdida se a pessoa passar por recuperar senha | Quebrado hoje | URL, deep link e compartilhamento |
| [36](#a36) | Ao abrir o app, o endereço não diz em que tela a pessoa está | Melhoria | URL, deep link e compartilhamento |
| [57](#a57) | Telas de carregamento e erro usam altura fixa de tela, não a altura visível do celular | Melhoria | Mobile, tablet e gestos |
| [69](#a69) | Janelas empilhadas sem sinal de camada: o zoom de imagem abre dentro do painel de produto | Melhoria | Modais, sheets, drawers e sobreposicoes |
| [78](#a78) | No celular a trilha de etapas vira só quatro bolinhas numeradas (mas o nome da etapa aparece na trilha de navegação) | Não existe | Fluxos multi-etapas, wizards e trabalho inacabado |
| [83](#a83) | Os diálogos de envio do catálogo não dizem em que etapa a pessoa está | Não existe | Fluxos multi-etapas, wizards e trabalho inacabado |
| [84](#a84) | Botão Enviar bloqueado durante a verificação, sem explicação | Quebrado hoje | Fluxos multi-etapas, wizards e trabalho inacabado |
| [87](#a87) | O rascunho do envio de produto guarda pouco e por pouco tempo | Melhoria | Fluxos multi-etapas, wizards e trabalho inacabado |
| [94](#a94) | O tour conta passos que não existem na tela | Inconsistência | Fluxos multi-etapas, wizards e trabalho inacabado |
| [109](#a109) | O grupo do menu que contem a tela atual nao pode ser recolhido e anuncia o estado errado | Quebrado hoje | Orientacao: onde estou, breadcrumbs e hierarquia |
| [114](#a114) | Uma tela existe no roteador sem entrada no menu e por isso e sempre negada | Quebrado hoje | Orientacao: onde estou, breadcrumbs e hierarquia |
| [131](#a131) | Resposta ao clique e ao toque diferente entre os botões de navegação | Melhoria | Consistencia e padronizacao dos controles de navegacao |
| [132](#a132) | Dois visuais de foco concorrentes no mesmo tipo de botão | Inconsistência | Consistencia e padronizacao dos controles de navegacao |
| [149](#a149) | O menu lateral declara áreas de navegação aninhadas — mais do que quatro | Inconsistência | Acessibilidade e inclusao na navegacao |
| [150](#a150) | Cada tela acrescenta uma parada de teclado chamada 'Conteúdo da página' | Melhoria | Acessibilidade e inclusao na navegacao |
| [179](#a179) | Sobrou no codigo um pre-carregamento por hover que nunca funcionou e nunca foi removido | Inconsistência | Feedback visual, transicoes e percepcao de velocidade |
| [184](#a184) | O container das 56 telas fica permanentemente marcado como 'vai animar', mesmo parado | Melhoria | Feedback visual, transicoes e percepcao de velocidade |
| [185](#a185) | Regras conflitantes da transicao nativa: ha duas definicoes diferentes e uma e codigo morto | Inconsistência | Feedback visual, transicoes e percepcao de velocidade |
| [207](#a207) | Existem duas paletas e dois painéis de ajuda no código; metade está morta | Inconsistência | Busca global, paleta de comandos e saltos entre telas |
| [251](#a251) | Entrar em pausa não aparece na paleta de comandos | Melhoria | Jornada: Pausa e volta da pausa não existem como momento do sistema —  |
| [252](#a252) | O atendente pode se ver "Online" quando a operação já o marcou como offline | Inconsistência | Jornada: Pausa e volta da pausa não existem como momento do sistema —  |
| [288](#a288) | O checklist se recolhe sozinho em 8 segundos e esconde os botões — inclusive os que seriam a saída do passo | Quebrado hoje | Jornada: O checklist de boas-vindas manda o atendente para duas telas  |
| [309](#a309) | A busca Ctrl+K lista os módulos mas nunca mostra a tecla de atalho, mesmo sabendo desenhá-la | Melhoria | Jornada: Atalhos de teclado não respeitam papel: Alt+N leva o atendent |
| [329](#a329) | Não há teste automatizado cobrindo o que a tela de erro de módulo mostra e oferece | Melhoria | Jornada: A tela de erro de módulo mostra o texto técnico do banco ao o |
| [19](#a19) | Travessia do navegador para passo antigo descarta o caminho de avanço | Quebrado hoje | Modelo de historico e botao Voltar |
| [55](#a55) | Puxar para atualizar existe só na lista de conversas | Melhoria | Mobile, tablet e gestos |
| [68](#a68) | Devolver o foco ao fechar é feito à mão, caso a caso | Inconsistência | Modais, sheets, drawers e sobreposicoes |

## Índice por área

- [Modelo de historico e botao Voltar](#modelo-de-historico-e-botao-voltar) — 19 achados
- [URL, deep link e compartilhamento](#url-deep-link-e-compartilhamento) — 18 achados
- [Mobile, tablet e gestos](#mobile-tablet-e-gestos) — 20 achados
- [Modais, sheets, drawers e sobreposicoes](#modais-sheets-drawers-e-sobreposicoes) — 17 achados
- [Fluxos multi-etapas, wizards e trabalho inacabado](#fluxos-multi-etapas-wizards-e-trabalho-inacabado) — 20 achados
- [Orientacao: onde estou, breadcrumbs e hierarquia](#orientacao-onde-estou-breadcrumbs-e-hierarquia) — 20 achados
- [Consistencia e padronizacao dos controles de navegacao](#consistencia-e-padronizacao-dos-controles-de-navegacao) — 18 achados
- [Acessibilidade e inclusao na navegacao](#acessibilidade-e-inclusao-na-navegacao) — 18 achados
- [Preservacao de estado e contexto ao navegar](#preservacao-de-estado-e-contexto-ao-navegar) — 19 achados
- [Feedback visual, transicoes e percepcao de velocidade](#feedback-visual-transicoes-e-percepcao-de-velocidade) — 20 achados
- [Busca global, paleta de comandos e saltos entre telas](#busca-global-paleta-de-comandos-e-saltos-entre-telas) — 18 achados
- [Metricas, telemetria e validacao das mudancas](#metricas-telemetria-e-validacao-das-mudancas) — 17 achados
- [Jornada real: momentos do turno sem transição](#jornada-real) — 105 achados em 12 situações

---

## Modelo de historico e botao Voltar

19 achados · 6 de impacto alto.

<a id="a2"></a>

#### 2. No celular não existe nenhum botão Voltar

`Não existe` · **Impacto alto** · **Esforço Pequeno** · ONDA 1

**O que é.** O único Voltar visível do app vive no cabeçalho da barra lateral, e a barra lateral só é desenhada fora do celular. No celular o usuário fica com duas saídas: o gesto de arrastar da borda esquerda (invisível, ninguém ensina) e o botão/gesto do sistema, que hoje não é confiável. Quem usa o app pelo celular não tem como voltar de uma tela de relatório, configuração ou campanha a não ser trocando de módulo pela barra de baixo.

**Como está hoje.** A Sidebar (dona do SidebarBackButton) só é renderizada quando !isMobile. O MobileShell desenha cabeçalho, gaveta, FAB e barra inferior — e nem recebe canGoBack/goBack nas props; busca por ArrowLeft/Voltar/onBack em toda a pasta src/components/mobile/ não retorna nada.

**Evidência.** `src/components/layout/AppShell.tsx:108-120 (Sidebar só se !isMobile), src/components/layout/Sidebar.tsx:110 (único consumidor do botão), src/components/layout/SidebarBackButton.tsx:15-45, src/components/mobile/MobileShell.tsx:11-20 e :66-119 (nenhum Voltar, nenhuma prop de histórico), grep 'ArrowLeft|Voltar|onBack|goBack' em src/components/mobile/: vazio`

**Como fica na prática.** Setinha Voltar à esquerda do título no cabeçalho fixo do celular (MobileHeader), com área de toque de 44x44 px, aparecendo sempre que houver passo anterior; quando não houver, a setinha dá lugar ao ícone do módulo (sem buraco no layout). Rótulo de leitor de tela: 'Voltar à tela anterior'.

**Benefício.** Operador no celular deixa de ficar preso em telas internas e para de usar a barra inferior como gambiarra de saída.

**Implementação.** Passar canGoBack/goBack de AppShell.tsx para MobileShell e desenhar o botão no MobileHeader, reutilizando a mesma ação do SidebarBackButton (não duplicar lógica de histórico).

**Referência.** Material Design 3 - Top app bar com navigation icon (back); Apple HIG - Navigation bars

<a id="a4"></a>

#### 4. Esc em Contatos fecha o painel do contato E sai do módulo

`Quebrado hoje` · **Impacto alto** · **Esforço Pequeno** · ONDA 1

**O que é.** Na tela de Contatos o Esc tem função própria: fechar a ficha aberta, depois limpar a seleção, depois limpar a busca. Esse tratamento não marca a tecla como já usada, então o atalho global de Voltar roda logo depois no mesmo toque. O usuário fecha a ficha e descobre que também saiu da lista de contatos — e a seleção/filtro que ele tinha montado vai embora junto. O guarda que deveria impedir isso procura um diálogo com marca de 'aberto', e a ficha de contato não tem essa marca.

**Como está hoje.** O handler de Contatos trata Escape (fecha detalhe / limpa seleção / limpa busca) e retorna, sem preventDefault nem stopPropagation; está registrado em captura na janela. O handler de navegação, na fase de bolha, roda em seguida e chama goBack(), porque a ficha (motion.div com role=dialog, sem data-state) não casa com o seletor [data-state=open][role=dialog].

**Evidência.** `src/components/contacts/useContactsViewState.ts:78-84 (ramo do Escape, sem preventDefault) e :100-101 (window keydown em captura), src/components/contacts/ContactDetailPanel.tsx:507-510 (role=dialog sem data-state), src/hooks/ui/useKeyboardNavigation.ts:27-31`

**Como fica na prática.** Vendedor filtra 40 contatos, seleciona 12, abre a ficha de um deles e aperta Esc para voltar à lista. Esperado: a ficha fecha e os 12 continuam marcados. Hoje: a ficha fecha e o app pula para a tela anterior; ao voltar, filtro e seleção sumiram.

**Benefício.** Nenhum trabalho de triagem é perdido por um toque de Esc; o atalho fecha uma camada por vez.

**Implementação.** Adicionar event.preventDefault() nos ramos de Escape de useContactsViewState.ts:78-84 (o hook já respeita e.defaultPrevented na linha 79, então a convenção existe) e fazer useKeyboardNavigation.ts ignorar eventos com defaultPrevented. Complementarmente, dar data-state="open" ao painel em ContactDetailPanel.tsx:507 para que o guarda de diálogo também o reconheça.

**Referência.** Nielsen - prevenção de erro e controle do usuário

<a id="a1"></a>

#### 1. Voltar interno não volta no navegador: ele reescreve a entrada atual

`Quebrado hoje` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** O app tem o próprio histórico em memória, mas ele grava na barra de endereços e no histórico do navegador. O problema é COMO grava: quando o usuário clica no Voltar do app, o endereço da entrada atual do navegador é sobrescrito com a tela de destino, em vez de o navegador realmente recuar uma casa. Resultado: as duas pilhas se desencontram. Depois de usar o Voltar do app, apertar o Voltar DO NAVEGADOR (ou o gesto do sistema no Android) pode não fazer nada visível, pode levar o usuário PARA FRENTE na jornada dele, ou pode jogar fora do app de uma vez.

**Como está hoje.** goBack() chama syncView(target.viewId, true, target.id) com replace=true, que executa window.history.replaceState. Nenhum ponto da navegação do app chama window.history.back(). O popstate reconcilia por identidade de entrada, então a entrada do navegador reescrita com o id de destino faz a travessia virar no-op (reconcileById devolve o mesmo índice) ou pular para a frente.

**Evidência.** `src/hooks/system/useNavigationHistory.ts:402-415 (goBack com replace=true), :184-188 (replaceState), :71-76 (reconcileById), :268-302 (popstate), src/hooks/system/useNavigationHistory.repetida.test.tsx:77-83 (browserGo simula travessia; nenhum teste cobre Voltar-do-app seguido de Voltar-do-navegador)`

**Como fica na prática.** Chat -> Contatos -> Dashboard. O operador clica no Voltar do app duas vezes e está de volta no Chat. Agora ele aperta o Voltar do navegador esperando sair do app ou ir mais para trás: a tela salta para Contatos (uma tela que ele JÁ tinha deixado) ou simplesmente nada acontece e, no clique seguinte, o app fecha. Com o comportamento correto, cada Voltar do navegador desfaz exatamente um passo, igual ao Voltar do app.

**Benefício.** O Voltar do navegador, o Backspace do teclado e o gesto do Android passam a fazer exatamente o que o usuário espera; acaba a sensação de app travado ou de tela que pula sozinha.

**Implementação.** Em useNavigationHistory.ts, trocar a semântica: goBack/goForward devem delegar ao navegador (window.history.back()/forward()) e deixar o listener de popstate ser o único ponto que muda o índice interno; o estado interno vira espelho da pilha do navegador em vez de uma segunda pilha. Manter o entryId em history.state (já existe) para reconciliar. Teste: estender useNavigationHistory.repetida.test.tsx com um caso Voltar-do-app + browserGo.

**Referência.** Nielsen - consistência e padrões do sistema; MDN History API

<a id="a5"></a>

#### 5. Voltar e Esc saem do assistente de campanha sem avisar do rascunho pendente

`Quebrado hoje` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** O assistente de campanha tem proteção de saída: se houver alteração não salva, ele abre uma confirmação com Salvar rascunho / Descartar. Essa proteção cobre o botão de sair do próprio assistente e o fechamento da aba do navegador, mas não cobre a navegação do app. Clicar no Voltar da barra lateral, apertar Esc, Alt+seta esquerda ou arrastar da borda no celular desmonta o assistente direto, sem pergunta nenhuma — e o usuário não volta para a lista de campanhas, sai do módulo todo, levando na URL um pedaço do endereço do assistente.

**Como está hoje.** O código registra beforeunload (só cobre fechar/recarregar) e requestExit() (só o botão do cabeçalho do wizard). O próprio comentário no arquivo diz que a navegação interna não dispara beforeunload. Não existe nenhum guarda de navegação no projeto (busca por registerNavigationGuard/navigationGuard em src/: vazia), e nenhum caminho de Voltar do shell consulta hasUnsavedChanges(). Além disso o wizard empilha entrada de navegador por conta própria, fora do histórico do app.

**Evidência.** `src/components/talkx/TalkXCampaignWizard.tsx:74-86 (comentário + beforeunload), :157-164 (requestExit), :196 (único botão que o chama), :280-296 (diálogo existente), src/components/talkx/talkxWizardRoute.ts:101-103 (pushState sem avisar o histórico do app), src/components/layout/SidebarBackButton.tsx:26-27 (onGoBack direto), src/hooks/ui/useKeyboardNavigation.ts:21-31, grep 'registerNavigationGuard|navigationGuard' em src/: vazio`

**Como fica na prática.** Supervisor monta uma campanha (público, texto, mídia), aperta Esc por reflexo para fechar um menu e a tela inteira troca: a confirmação 'Salvar rascunho antes de sair?' nunca aparece e ele cai fora do módulo de Campanhas, não na lista de campanhas. Correto: qualquer saída — botão, Esc, Alt+seta, swipe — passa pela mesma confirmação.

**Benefício.** Acaba a perda de trabalho em telas de edição longa, que hoje depende de o usuário não encostar no Esc.

**Implementação.** Criar um guard de saída registrável (contexto no shell, ex.: registerNavigationGuard(() => boolean|Promise<boolean>)) consultado por goBack/goForward/setCurrentView em src/pages/Index.tsx:46-63 antes de trocar a view; o wizard registra ed.hasUnsavedChanges e abre o AlertDialog que já existe (TalkXCampaignWizard.tsx:280). Mesmo guard serve para TalkXSegmentBuilder e TalkXTemplateEditor. Em paralelo, limpar o parâmetro 'wizard' quando a view de destino não for talkx.

**Referência.** Nielsen - prevenção de erro; padrão de unsaved-changes guard

**Nota do verificador.** O achado se sustenta, mas duas linhas citadas estão erradas e o efeito é PIOR do que descrito. Confirmado: TalkXCampaignWizard.tsx:74-86 tem o comentário dizendo que 'nada protegia a navegação interna (Voltar/histórico), que não dispara beforeunload' e registra só beforeunload; requestExit está em :157-164 (não em 152-158) e é usado apenas no botão do cabeçalho em :196 (não em 189-196); o diálogo de confirmação está em :280-296. Grep por registerNavigationGuard/navigationGuard em todo o src: vazio — não existe nenhum guarda de saída. O wizard é um conteúdo inline (raiz é um div comum, :181), então Esc/Alt+seta/Voltar da barra lateral trocam a view e o desmontam direto. Agravante que encontrei: o wizard empilha a própria entrada de navegador com history.pushState sem avisar o histórico do app (talkxWizardRoute.ts:101-103), e setViewParam preserva os parâmetros existentes, então o Voltar do app sai do TalkX inteiro e ainda deixa '?wizard=' pendurado na URL da tela nova.

<a id="a12"></a>

#### 12. No celular, abrir uma conversa não conta como passo: o botão do sistema sai do Inbox

`Quebrado hoje` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** No celular, tocar numa conversa substitui a lista pela conversa em tela cheia — pelo olhar do usuário, um passo adiante. Mas isso é apenas estado interno da tela: não entra no histórico. Quando ele usa o gesto/botão Voltar do sistema, que no Android é o jeito natural, o app não fecha a conversa: ele sai do Inbox inteiro (ou não reage). A única saída correta é a setinha dentro do cabeçalho da conversa.

**Como está hoje.** A seleção de conversa é estado local (inbox.selectedContactId); o onBack do cabeçalho grava um mini-player (setPipContact) e limpa a seleção, sem tocar no histórico. A lista é apenas escondida por classe CSS quando há conversa selecionada. O listener de popstate do app só sabe trocar de view, não conhece esse nível intermediário.

**Evidência.** `src/components/inbox/RealtimeInboxView.tsx:463-468 (onBack mobile: setPipContact + setSelectedContactId(null)), src/components/inbox/ConversationListSidebar.tsx:330 (lista escondida quando há contato selecionado), src/components/inbox/chat/ChatPanelHeader.tsx:198-202 (setinha só no mobile), src/hooks/system/useNavigationHistory.ts:268-302 (popstate só troca view)`

**Como fica na prática.** Atendente no celular abre a conversa da Maria e usa o gesto de voltar do Android esperando a lista: hoje ele sai do Chat. Esperado: o gesto fecha a conversa e mostra a lista; só o próximo gesto sai do módulo.

**Benefício.** O gesto mais usado no celular passa a fazer o óbvio, sem o atendente perder a fila de atendimento.

**Implementação.** Registrar a abertura de conversa no celular como passo de histórico (ex.: navigateToView('inbox', { cid }) — o sanitizador de 'cid' já existe em useNavigationHistory.ts:202) e fazer o Voltar do shell fechar a conversa antes de trocar de view, reaproveitando o mesmo guard de camadas proposto para o Esc.

**Referência.** Material Design 3 - back navigation deve desfazer o último nível visual (list-detail)

**Nota do verificador.** O achado se sustenta, mas uma linha de evidência está errada e o onBack faz mais do que foi descrito. Confirmado: a seleção é estado local (inbox.selectedContactId) e o onBack do cabeçalho no celular está em RealtimeInboxView.tsx:463-468 — ele não só chama inbox.setSelectedContactId(null), também grava inbox.setPipContact(...) antes. A setinha é desenhada só no celular em ChatPanelHeader.tsx:198-202. O popstate do hook (useNavigationHistory.ts:268-302) só troca de view, não conhece esse nível intermediário. CORRIGIDO: a linha 374 citada NÃO é a lista — é o botão flutuante de nova conversa sendo escondido; quem esconde a lista no celular é ConversationListSidebar.tsx:330 (isMobile ? (inbox.selectedContactId ? 'hidden' : 'w-full')).

<a id="a11"></a>

#### 11. O histórico guarda só o nome da tela, não o item aberto: Voltar não reabre a conversa/contato

`Não existe` · **Impacto alto** · **Esforço Grande** · ONDA 3

**O que é.** Cada passo do histórico registra apenas o identificador da tela — nunca o que estava aberto dentro dela. Então Voltar devolve o módulo, mas vazio: a conversa da equipe, o contato, o e-mail ou a campanha que o usuário estava vendo não voltam. Pior: como a troca de tela só reescreve o pedaço 'tela' do endereço e deixa os outros parâmetros como estão, um identificador de uma tela pode ficar pendurado no endereço de outra.

**Como está hoje.** NavigationEntry tem apenas id, viewId e timestamp. setViewParam só faz searchParams.set('view', ...) e não limpa os demais parâmetros (cid, emailContact, emailThread, wizard) a não ser quando o chamador pede; goBack/goForward não passam parâmetro nenhum. O TeamChatView apaga ?cid depois de consumir, com replaceState — ou seja, o deep link não fica guardado em nenhum passo do histórico.

**Evidência.** `src/hooks/system/useNavigationHistory.ts:3-12 (entrada sem contexto), :166-189 (setViewParam só mexe em view + extraParams do chamador), :402-428 (goBack/goForward sem extraParams), src/components/team-chat/TeamChatView.tsx:18-25 (stripCidParam), src/components/talkx/talkxWizardRoute.ts:101-103 (parâmetro que vaza para a view seguinte)`

**Como fica na prática.** Atendente abre uma conversa da equipe por notificação, pula para Contatos para conferir um dado e clica em Voltar: cai no Teams com a lista e sem a conversa. Esperado: Voltar reabre a MESMA conversa, como se fosse uma página própria.

**Benefício.** Voltar devolve o contexto de trabalho, não só o módulo — menos cliques para reencontrar a conversa certa.

**Implementação.** Incluir os parâmetros relevantes na entrada (ex.: params: Record<string,string> em NavigationEntry) e restaurá-los em goBack/goForward via setViewParam com extraParams (o mecanismo de extraParams já existe, linhas 166-177); em paralelo, limpar parâmetros de contexto que não pertencem à view de destino para não vazar id entre telas.

**Referência.** Nielsen - reconhecimento em vez de memorização

<a id="a3"></a>

#### 3. Esc dispara duas ações ao mesmo tempo (sai do modo zen E troca de tela)

`Quebrado hoje` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** Duas partes do app escutam a tecla Esc na janela sem combinar entre si: uma desliga o modo foco (zen) e a outra volta uma tela. Como a primeira não interrompe o evento, um único Esc faz as duas coisas: o usuário sai do modo foco e, de brinde, é levado para a tela anterior, perdendo o lugar onde estava.

**Como está hoje.** useZenMode registra keydown na janela e chama exitZen() sem preventDefault/stopPropagation; useKeyboardNavigation tem outro keydown na janela que chama goBack() no Esc, bloqueado apenas quando existe um diálogo Radix aberto com data-state=open.

**Evidência.** `src/hooks/ui/useZenMode.ts:28-35, src/hooks/ui/useKeyboardNavigation.ts:27-31, src/components/layout/AppShell.tsx:61 e src/pages/Index.tsx:75 (os dois hooks ativos na mesma árvore)`

**Como fica na prática.** Atendente no chat da equipe em modo foco aperta Esc para ver a barra lateral de novo. Esperado: a barra volta e ele continua na mesma conversa. Hoje: a barra volta E a tela muda para o módulo anterior. Correto: o Esc é consumido pela camada mais externa (zen) e não chega na navegação.

**Benefício.** Esc volta a ser previsível: desfaz uma camada por vez, sem efeito colateral de troca de tela.

**Implementação.** Padronizar uma única cadeia de Esc: quem trata chama event.preventDefault() e o handler de navegação em useKeyboardNavigation.ts passa a ignorar eventos com defaultPrevented. Alternativa mais limpa: um registry de camadas (diálogo > overlay > zen > seleção > navegação) consultado por um único listener.

**Referência.** WAI-ARIA Authoring Practices - Escape fecha apenas a camada ativa

<a id="a14"></a>

#### 14. Avançar existe no motor e nos gestos, mas não tem nenhum controle visível

`Inconsistência` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** O app sabe avançar (refazer um passo desfeito) e expõe isso em Alt+seta direita e no arrastar da borda direita no celular, mas não há nenhum botão de Avançar em lugar algum da interface. Resultado: um recurso que ninguém descobre e, no celular, um gesto que pode ser disparado sem intenção ao encostar na borda direita durante a rolagem, fazendo a tela saltar para frente sem explicação.

**Como está hoje.** goBack/goForward e canGoForward são produzidos pelo hook e repassados até o ViewRouter, mas nenhum componente desenha controle de avançar (SidebarBackButton só trata voltar); o swipe de borda direita é habilitado com 20px de borda e 60px de limiar.

**Evidência.** `src/hooks/system/useNavigationHistory.ts:417-431 (goForward/canGoForward), src/components/layout/AppShell.tsx:76-84 (swipe forward habilitado), src/hooks/ui/useSwipeNavigation.ts:85-86 (borda direita), src/components/layout/SidebarBackButton.tsx:15-45 (só voltar); grep 'canGoForward' e 'Avançar|ArrowRight' em src/components: nenhum controle de render`

**Como fica na prática.** Duas saídas honestas: (a) desenhar Avançar ao lado do Voltar na barra lateral, desabilitado quando não há para onde ir; ou (b) remover o gesto da borda direita e manter apenas Alt+seta direita documentado. Hoje a terceira opção — gesto invisível e sem botão — é a pior das três.

**Benefício.** Fim dos saltos de tela inexplicados no celular e um recurso que deixa de ser secreto.

**Implementação.** Decidir o par: ou acrescentar o botão no SidebarBackButton/MobileHeader usando canGoForward/goForward (já chegam no AppShell), ou desligar onSwipeForward em AppShell.tsx:76-84. Nos dois casos, cadastrar o atalho (ver achado dos atalhos).

**Referência.** Nielsen - visibilidade e controle; Apple HIG usa swipe de borda apenas para voltar

<a id="a16"></a>

#### 16. Voltar pode cair em tela sem permissão ou inexistente, e 'Em construção' não tem saída

`Inconsistência` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** O Voltar não verifica se a tela de destino ainda vale para aquele usuário. Se a permissão mudou no meio da sessão, ou se o passo veio de um link antigo com id que não existe mais, o usuário é levado para uma tela de bloqueio ou de 'módulo em construção'. A de bloqueio tem botão para voltar ao Chat; a de 'em construção' não tem botão nenhum — é um beco sem saída para quem está no celular ou com a barra lateral recolhida.

**Como está hoje.** goBack apenas restaura o viewId gravado; o bloqueio por permissão é feito depois, na renderização. RestrictedView tem CTA 'Voltar ao Chat'; FallbackView ('Em construção') é puramente informativa, sem nenhuma ação.

**Evidência.** `src/hooks/system/useNavigationHistory.ts:402-415 (goBack sem validação), src/pages/ViewRouter.tsx:135 (permissão checada na renderização), :213-248 (FallbackView sem ação), :250-271 (RestrictedView com CTA em :262-267)`

**Como fica na prática.** Admin remove uma permissão do atendente enquanto ele trabalha; ao clicar em Voltar ele cai em 'Acesso restrito' e, em outro caso, em 'Em construção' sem botão. Esperado: as duas telas oferecem 'Voltar à tela anterior' (e não só 'Ir para o Chat'), e um passo inválido é pulado automaticamente.

**Benefício.** Nenhuma tela do app fica sem saída, e o Voltar não entrega o usuário a um aviso de bloqueio.

**Implementação.** Em FallbackView (ViewRouter.tsx:213-248) acrescentar o mesmo CTA de RestrictedView, usando onNavigateTo/onGoBack (as props já chegam ao ViewRouter, :114). Em goBack/goForward, pular entradas cujo viewId não esteja em VIEW_MAP ou não passe por NavigationService.canAccess, e removê-las do array.

**Referência.** Nielsen - saídas de emergência claramente marcadas

<a id="a6"></a>

#### 6. Atalhos de Voltar/Avançar não existem no painel de atalhos e não podem ser desligados

`Não existe` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** Alt+seta esquerda (voltar), Alt+seta direita (avançar), Alt+Home (ir para o Chat) e Esc-como-voltar são tratados num hook isolado e não estão no cadastro de atalhos do app. Consequência: não aparecem na ajuda de atalhos nem na tela de personalização, ninguém descobre que existem, e quem é atrapalhado por eles (principalmente o Esc) não tem como remapear ou desligar. Alt+seta esquerda ainda é capturado sempre, inclusive quando não há histórico, tirando do usuário o atalho nativo do navegador.

**Como está hoje.** DEFAULT_SHORTCUTS tem itens de navegação (busca global, próxima conversa, ir para Inbox/Dashboard) mas nenhuma entrada para voltar/avançar/Alt+Home nem para o Esc-como-voltar (o único Escape cadastrado é 'clear-selection', de limpar seleção). O único lugar onde Alt+seta esquerda aparece para o usuário é o tooltip do botão da barra lateral. O preventDefault do Alt+ArrowLeft é incondicional, antes de qualquer checagem de canGoBack.

**Evidência.** `src/hooks/shortcuts/defaultShortcuts.ts:26-33 (lista de navegação sem voltar/avançar) e :44 (Escape só como clear-selection), src/hooks/ui/useKeyboardNavigation.ts:21-23 (preventDefault incondicional) e :29 (canGoBack só no ramo do Esc), src/components/layout/SidebarBackButton.tsx:39-41 (único lugar que anuncia Alt+<-)`

**Como fica na prática.** Em Configurações > Atalhos o usuário vê 'Voltar — Alt+<-', 'Avançar — Alt+->', 'Início — Alt+Home' e 'Voltar com Esc' com um interruptor para desligar o último. E, sem histórico, Alt+seta esquerda volta a ser do navegador em vez de morrer no app.

**Benefício.** Atalhos de navegação ficam descobríveis, personalizáveis e deixam de brigar com o navegador.

**Implementação.** Cadastrar os quatro ids em src/hooks/shortcuts/defaultShortcuts.ts com executores em criarAcoesGlobais (useGlobalKeyboardShortcuts.ts), migrar useKeyboardNavigation.ts para consumir o binding ativo e condicionar o preventDefault a canGoBack/canGoForward.

**Referência.** WCAG 2.2 SC 2.1.4 (Character Key Shortcuts)

<a id="a7"></a>

#### 7. Nenhuma das 56 telas internas tem Voltar no topo; o único uso do recurso ignora o histórico

`Não existe` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** O cabeçalho padrão de página já sabe desenhar uma setinha Voltar, mas nenhuma das telas do shell usa esse recurso — o Voltar só existe no canto da barra lateral, longe do conteúdo e do olhar de quem lê o título da tela. E a única tela do app que usa a setinha (detalhe de fila) não volta para onde o usuário veio: ela vai sempre para a tela inicial, que é o Chat.

**Como está hoje.** PageHeader aceita showBack/onBack e cai em navigate(-1) do roteador quando onBack não é passado; a busca por showBack em todo o src retorna apenas a definição do componente e um único uso, em QueueDetails, com onBack fixo em navigate('/'). PageTemplate, usado pelas telas internas, não tem nenhum controle de voltar.

**Evidência.** `src/components/layout/PageHeader.tsx:26, :56-62, :138-148; src/pages/QueueDetails.tsx:102 (showBack onBack={() => navigate('/')}); grep 'showBack' em src/**: só esses dois arquivos; grep 'Back|ArrowLeft|ChevronLeft' em src/components/layout/PageTemplate.tsx: vazio; src/pages/Index.tsx:37 (defaultView 'inbox')`

**Como fica na prática.** Supervisor abre Filas, entra em uma fila específica e clica na setinha Voltar: hoje cai no Chat. Esperado: volta para a lista de Filas. E em telas longas (Relatórios, Auditoria, Segurança) a setinha Voltar aparece ao lado do título, não escondida no topo da barra lateral.

**Benefício.** A saída fica onde o usuário olha (ao lado do título) e leva de volta ao lugar certo.

**Implementação.** Em QueueDetails.tsx:102 passar onBack que retorne à view de origem (navigate('/?view=queues')). Para as telas internas, ligar showBack/onBack do PageHeader ao goBack do shell via LayoutContext, pelo menos nas views que usam PageTemplate/PageHeader.

**Referência.** Material Design 3 - back arrow na top app bar da tela filha

<a id="a8"></a>

#### 8. A trilha de navegação é calculada e repassada por três camadas, mas nunca desenhada

`Não existe` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** O app calcula uma trilha das últimas telas visitadas e a repassa da página principal para o shell e do shell para o roteador de views — onde ela morre sem ser usada por nenhuma tela. Ou seja: existe dado pronto para mostrar ao usuário 'onde estou e como cheguei aqui' em 56 telas sem URL própria, e nada disso aparece na interface.

**Como está hoje.** breadcrumbTrail é memoizado no hook (últimas 4 entradas, deduplicando repetições consecutivas), passado em Index.tsx e AppShell.tsx, e no ViewRouter só é repassado para SPECIAL_VIEWS — cujo único item (achievements) usa apenas userId. Nenhum componente renderiza a trilha.

**Evidência.** `src/hooks/system/useNavigationHistory.ts:433-444 (cálculo), src/pages/Index.tsx:119, src/components/layout/AppShell.tsx:154, src/pages/ViewRouter.tsx:156 e :107-111 (único special view, não usa a trilha); grep 'breadcrumbTrail' em src/: nenhum consumidor de render`

**Como fica na prática.** Logo acima do título da tela: 'Início > Automação & IA > Campanhas', cada item clicável, no máximo 3 níveis, escondida no celular. O usuário entende de onde veio sem depender da memória.

**Benefício.** Orientação em um app de 56 telas internas sem endereço visível por tela — reduz 'me perdi' e chamados de suporte.

**Implementação.** Consumir breadcrumbTrail no ViewContainer/PageHeader (já existe componente ui/breadcrumb), mapeando id -> rótulo e grupo com useCurrentModule; itens chamam onNavigateTo. Alternativa: se a decisão for não mostrar, remover a prop das três camadas para não manter código morto.

**Referência.** Nielsen - visibilidade do estado do sistema; WAI-ARIA APG Breadcrumb

<a id="a9"></a>

#### 9. Recarregar a página mantém a tela, mas apaga o histórico e o botão Voltar desaparece

`Quebrado hoje` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** Atualizar a página (F5) preserva a tela, porque ela viaja no endereço. O que não sobrevive é o caminho: a lista de telas visitadas é recriada com um único item, então o botão Voltar simplesmente desaparece e o usuário perde a saída de volta, mesmo tendo navegado por várias telas antes. A posição da rolagem também não é retomada.

**Como está hoje.** O estado inicial do hook é sempre um array de uma entrada montada a partir da URL; nada é lido de sessionStorage. Sem segunda entrada, canGoBack é falso e o SidebarBackButton não renderiza nada no modo expandido.

**Evidência.** `src/hooks/system/useNavigationHistory.ts:248-252 (estado inicial com 1 entrada), :430 (canGoBack = index > 0), :3-12 (entrada sem posição de rolagem), src/components/layout/SidebarBackButton.tsx:16-21; grep 'sessionStorage' em src/hooks/system/: vazio`

**Como fica na prática.** Operador vai Chat > Contatos > Relatórios, atualiza a página para recarregar números e o Voltar some: para sair de Relatórios ele precisa achar o item na barra lateral. Esperado: depois do F5 o Voltar continua ativo e leva a Contatos.

**Benefício.** Atualizar a página deixa de custar o caminho de volta — comportamento que todo site com histórico real entrega.

**Implementação.** Persistir entries/index em sessionStorage (chave por aba) em useNavigationHistory.ts e reidratar no inicializador do useState (:248), validando ids contra VIEW_MAP/permissão. Opcional: guardar também o scrollTop por entrada para restaurar com ViewContainer.

**Referência.** Nielsen - consistência com o comportamento do navegador

<a id="a10"></a>

#### 10. Voltar sempre joga a rolagem para o topo da tela anterior

`Quebrado hoje` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** Toda troca de tela reposiciona a rolagem no topo — inclusive quando a troca é um Voltar. Voltar deveria devolver o usuário exatamente onde ele parou; hoje ele volta para o início de uma lista que pode ter centenas de linhas e precisa rolar tudo de novo para reencontrar o item em que estava trabalhando.

**Como está hoje.** O ViewContainer é dono da rolagem e zera scrollTop sempre que o viewId muda; não há distinção entre navegação nova e volta, nem registro da posição por entrada do histórico. A direção já é calculada no shell (navDirectionRef) mas não é entregue ao container.

**Evidência.** `src/components/layout/ViewContainer.tsx:29-31 (scrollTop = 0 a cada viewId), src/hooks/system/useNavigationHistory.ts:3-12 (NavigationEntry não guarda posição), src/pages/Index.tsx:38 e :120 (navDirectionRef existe e vai ao AppShell, mas não ao ViewContainer)`

**Como fica na prática.** Analista rola a lista de contatos até a linha 180, abre um relatório para conferir um número e clica em Voltar: hoje a lista reabre no topo. Esperado: reabre na linha 180, como em qualquer lista de app nativo.

**Benefício.** Volta sem retrabalho de rolagem em listas longas — ganho direto de tempo por atendimento.

**Implementação.** Guardar scrollTop por entrada (campo em NavigationEntry, atualizado no onScroll com throttle) e, no ViewContainer, restaurar a posição quando a troca vier de goBack/goForward (direção já disponível em navDirectionRef, src/pages/Index.tsx:38) em vez de zerar.

**Referência.** Apple HIG / Material - scroll position restoration ao voltar

<a id="a13"></a>

#### 13. Diálogos e painéis não entram no histórico: o botão do sistema não fecha modal

`Não existe` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** Nenhuma janela de diálogo, gaveta ou painel lateral é representada no histórico. No celular, abrir um diálogo e usar o botão/gesto Voltar do sistema não fecha o diálogo: a navegação acontece por baixo dele. O usuário tem que achar o X ou tocar fora, o que em diálogos altos de formulário nem sempre está visível.

**Como está hoje.** O popstate do app só resolve troca de view. O único ponto que considera diálogos é o atalho Esc, que verifica se existe [data-state=open][role=dialog] e, nesse caso, não volta — mas nada fecha o diálogo em resposta a uma volta do sistema. Nenhum dos outros listeners de popstate do projeto cobre camadas de diálogo.

**Evidência.** `src/hooks/system/useNavigationHistory.ts:268-302 (popstate só view), src/hooks/ui/useKeyboardNavigation.ts:27-31 (única menção a diálogo aberto); grep 'popstate' em src/ (fora de testes): 12 arquivos, nenhum com camada de diálogo`

**Como fica na prática.** No celular, o atendente abre 'Transferir atendimento' e usa o gesto de voltar: hoje a tela de baixo muda com o diálogo ainda por cima (ou nada acontece). Esperado: o gesto fecha o diálogo e mantém a tela.

**Benefício.** O gesto do sistema fecha o que está na frente, como em app nativo; menos toques perdidos e menos ações abertas por engano.

**Implementação.** Empilhar uma entrada efêmera ao abrir diálogos de tela cheia/gaveta no mobile (ou interceptar popstate quando houver [role=dialog][data-state=open] e fechar a camada de topo em vez de navegar), centralizado no shell para não mexer em cada diálogo.

**Referência.** Material Design 3 - predictive back / back fecha a camada superior

<a id="a17"></a>

#### 17. Sem histórico (deep link, notificação, busca global) não existe nenhuma saída 'para cima'

`Melhoria` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** Boa parte das entradas no app não começa no menu: vem de notificação, link colado, favorito ou da busca global, que levam direto a uma tela interna. Nesses casos não existe passo anterior, o Voltar nem aparece e o usuário precisa descobrir sozinho em qual grupo do menu aquela tela mora. O app já sabe a que grupo cada tela pertence — essa informação não é usada para oferecer uma saída.

**Como está hoje.** O botão só é desenhado quando canGoBack é verdadeiro (histórico cronológico, index > 0). useCurrentModule devolve o grupo de cada view ('Vendas & CRM', 'Automação & IA', 'Analytics', 'Sistema'...), usado hoje apenas para título de aba e textos.

**Evidência.** `src/components/layout/SidebarBackButton.tsx:16-21, src/hooks/system/useNavigationHistory.ts:430 (canGoBack) e :248-252 (entrada única no deep link), src/hooks/system/useCurrentModule.ts:13-36 (grupo disponível), src/services/navigation.service.ts:68-105 (grupos), src/pages/ViewRouter.tsx:116 e :231-235 (únicos usos do grupo hoje)`

**Como fica na prática.** Atendente abre 'Previsão de Churn' por um link do WhatsApp do supervisor. Sem histórico, o Voltar não existe hoje. Com o ajuste, o botão aparece como 'Voltar para Automação & IA' (ou 'Início'), levando ao grupo da tela em vez de deixar o usuário parado.

**Benefício.** Quem entra por link ou notificação sempre tem um passo de saída óbvio, sem caçar o item no menu.

**Implementação.** Fallback hierárquico no Voltar: quando canGoBack é falso, usar useCurrentModule(currentView).group para navegar ao primeiro item do grupo (ou à view inicial), mantendo o botão sempre presente. Toca SidebarBackButton.tsx:16-21 e o callback goBack em src/pages/Index.tsx:51-56.

**Referência.** Material Design 3 - Up navigation (hierárquica) complementa Back (cronológico)

<a id="a18"></a>

#### 18. Voltar cronológico é o certo para 56 telas, mas sem o complemento hierárquico ele perde em loop e em link direto

`Melhoria` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** As 56 telas são módulos irmãos, não páginas aninhadas: quase sempre o usuário quer desfazer o último passo, e por isso o Voltar cronológico atual é a escolha correta. Ele falha em dois casos concretos: quando o usuário fica alternando entre duas telas (vai e volta Chat/Dashboard várias vezes) o caminho enche de passos repetidos e desfazer fica longo; e quando o histórico está vazio ele não oferece nada. A recomendação é manter cronológico como principal e usar o grupo do módulo como complemento, não trocar o modelo.

**Como está hoje.** O caminho guarda cada troca de tela até 50 passos; não há deduplicação de alternância (A->B->A gera três passos) e a trilha só deduplica repetições CONSECUTIVAS. Não existe nenhuma noção de 'subir um nível' na API do hook.

**Evidência.** `src/hooks/system/useNavigationHistory.ts:35 (MAX_HISTORY=50), :79-84 (pushEntry), :387-400 (navigateTo só bloqueia a mesma view seguida), :433-444 (trilha deduplica só consecutivos), :20-33 (API do hook, sem 'up')`

**Como fica na prática.** Durante um plantão o supervisor alterna Chat e Dashboard oito vezes; para voltar ao Catálogo visto no começo do dia ele precisa de 16 cliques no Voltar. Com o complemento, ele tem também 'Voltar para o grupo' e a trilha clicável.

**Benefício.** Mantém o comportamento que os usuários esperam e corrige os dois casos em que ele hoje não ajuda.

**Implementação.** Não trocar o modelo. Somar: (a) fallback hierárquico quando canGoBack é falso; (b) exibir a trilha já calculada; (c) opcionalmente, ao detectar alternância A->B->A, reaproveitar a entrada existente em pushEntry em vez de empilhar nova.

**Referência.** Material Design 3 - Understanding navigation (Back vs Up)

<a id="a15"></a>

#### 15. Botão Voltar fantasma: o espaço é reservado só com a barra recolhida

`Quebrado hoje` · **Impacto baixo** · **Esforço Pequeno** · ONDA 4

**O que é.** O Voltar aparece e desaparece conforme existe ou não passo anterior. Quando a barra lateral está recolhida, o código reserva o espaço dele para o menu não pular. Com a barra expandida — o estado padrão — não há reserva: na primeira navegação da sessão o botão surge e empurra o sino de notificações e o botão de recolher para o lado, bem no instante em que o usuário pode estar clicando neles.

**Como está hoje.** SidebarBackButton devolve um espaçador de 38px apenas no modo recolhido; no expandido devolve null. No cabeçalho expandido ele fica na mesma linha de flex de ZAPP, sino e botão de recolher, e mede 28x28 + margem.

**Evidência.** `src/components/layout/SidebarBackButton.tsx:16-21 (reserva só se collapsed) e :32 (28px + mr-1), src/components/layout/Sidebar.tsx:108-118 (mesma linha de flex do sino e do recolher)`

**Como fica na prática.** Usuário entra no app (sem histórico), vai clicar no sino; nesse meio-tempo navega uma vez e o sino anda ~32px para a direita. Esperado: o lugar do Voltar sempre reservado, com o botão apenas desabilitado quando não há passo anterior.

**Benefício.** Nada se mexe sozinho no cabeçalho; acaba o clique no controle errado.

**Implementação.** Reservar o espaço também no modo expandido (espaçador de 28px) ou, melhor, renderizar sempre o botão com disabled={!canGoBack} e aria-disabled, removendo o retorno condicional em SidebarBackButton.tsx:16-21.

**Referência.** Web Vitals CLS; Nielsen - estabilidade visual

<a id="a19"></a>

#### 19. Travessia do navegador para passo antigo descarta o caminho de avanço

`Quebrado hoje` · **Impacto baixo** · **Esforço Médio** · ONDA 4

**O que é.** O caminho interno guarda no máximo 50 passos; o navegador guarda os dele. Quando o usuário usa o Voltar do navegador para alcançar um passo que o app já descartou (ou que ele não reconhece), o app trata aquilo como uma tela nova e, ao registrar, apaga todo o caminho de avanço. Na prática, o Avançar deixa de funcionar e o usuário não tem como refazer o que acabou de desfazer.

**Como está hoje.** No popstate, quando não há identidade conhecida nem view correspondente em nenhuma direção, o hook empilha uma entrada nova; pushEntry corta o array na posição atual (slice(0, index+1)) antes de somar, descartando o ramo seguinte, e canGoForward passa a ser falso.

**Evidência.** `src/hooks/system/useNavigationHistory.ts:299-301 (push em entrada estrangeira), :79-84 (pushEntry trunca o ramo de avanço), :35 (MAX_HISTORY=50), :431 (canGoForward)`

**Como fica na prática.** Em um plantão longo o operador usa muito o Voltar do navegador; em algum ponto o Avançar simplesmente para de responder e ele tem que reencontrar a tela pelo menu. Esperado: Avançar continua valendo depois de qualquer travessia.

**Benefício.** Avançar deixa de morrer silenciosamente em sessões longas.

**Implementação.** Ao receber popstate de entrada desconhecida, reconstruir a posição em vez de truncar: inserir a entrada mantendo o ramo seguinte quando a URL seguinte ainda corresponder, ou elevar MAX_HISTORY/podar pelo início preservando o índice. Toca pushEntry (:79-84) e o ramo 3 de onPopState (:299-301).

**Referência.** MDN History API - comportamento esperado de forward após travessia

---

## URL, deep link e compartilhamento

18 achados · 6 de impacto alto.

<a id="a21"></a>

#### 21. A mesma tela de SLA exige cargo por um caminho e não exige pelo outro

`Quebrado hoje` · **Impacto alto** · **Esforço Pequeno** · ONDA 1

**O que é.** O painel de SLA pode ser aberto de duas formas: pelo menu (que vira ?view=sla) ou pelo endereço /sla. Pelo menu, só supervisor e administrador entram. Pelo endereço /sla, qualquer pessoa logada entra — inclusive atendente. Como o botão "Dashboard SLA" dentro de Filas leva justamente para /sla, o caminho mais frouxo é o que o produto oferece. O mesmo vale para o histórico de SLA, o detalhe de fila e a comparação de filas.

**Como está hoje.** Quatro rotas sem exigência de cargo (AppRoutes.tsx:114, :122, :130, :138) contra o menu que exige admin/supervisor para as mesmas telas (navigation.service.ts:77 e :104, com STAFF_ROLES definido em :46). Nenhum dos componentes de SLA/filas refaz a checagem por conta própria (grep vazio nos quatro arquivos).

**Evidência.** `src/routes/AppRoutes.tsx:130, src/routes/AppRoutes.tsx:114, src/routes/AppRoutes.tsx:122, src/routes/AppRoutes.tsx:138, src/services/navigation.service.ts:104, src/services/navigation.service.ts:77, src/services/navigation.service.ts:46, src/pages/ViewRouter.tsx:135, src/pages/SLADashboard.tsx:4, src/components/queues/QueuesView.tsx:132`

**Como fica na prática.** Um atendente recebe de um colega o link do painel de SLA (/sla) e vê os tempos de resposta de toda a equipe. Pelo menu, esse mesmo atendente não vê nem o item "SLA". Depois do ajuste, /sla pede supervisor/admin e, para quem não tem, mostra a tela "Acesso negado" com o caminho pedido — a mesma que /admin/roles já mostra.

**Benefício.** Dado operacional da equipe deixa de ficar aberto por um atalho de URL; o que o menu promete é o que a rota cumpre.

**Implementação.** Declarar `requiredRoles={['admin','supervisor']}` nas rotas /sla, /sla/history, /queue/:id e /queues/comparison em AppRoutes.tsx (linhas 113-140), espelhando navigation.service.ts. Melhor: derivar a exigência do mesmo metadado (NavItem, navigation.service.ts:14) para rota e menu não divergirem de novo. A proteção real dos dados continua sendo RLS no banco — isto fecha a porta da interface.

**Referência.** OWASP — Broken Access Control (controle na rota, não só na navegação)

<a id="a30"></a>

#### 30. O aviso de nova mensagem do WhatsApp não leva à conversa

`Não existe` · **Impacto alto** · **Esforço Pequeno** · ONDA 1

**O que é.** Quando chega mensagem nova, o navegador mostra a notificação com o nome do contato e o texto — mas clicar nela só traz a janela para frente, sem abrir a conversa. O atendente ainda precisa achar o contato na lista. O chat interno da equipe já faz certo: a notificação dele abre a conversa exata.

**Como está hoje.** A notificação de mensagem recebida é criada sem ação de clique (useRealtimeNotifications.ts:132-139), apesar de o helper suportar `onClick` (notificationSounds.ts:86-88) e de o chat da equipe já usá-lo (useTeamChatNotifications.ts:243). A peça que abriria a conversa também já existe e é usada por outros módulos: `openContactChat` (src/lib/openContactChat.ts:29), que troca a view e entrega o contato ao inbox por evento (useRealtimeInbox.ts:111-127).

**Evidência.** `src/hooks/realtime/useRealtimeNotifications.ts:132, src/utils/notificationSounds.ts:86, src/hooks/chat/useTeamChatNotifications.ts:243, src/lib/openContactChat.ts:29, src/hooks/inbox/useRealtimeInbox.ts:118`

**Como fica na prática.** Chega "Nova mensagem de Maria Silva". O atendente clica no aviso e cai direto na conversa da Maria — sem procurar na lista. Mesmo comportamento que a notificação do Teams já tem hoje.

**Benefício.** Resposta mais rápida ao cliente: um clique no aviso em vez de aviso, procura e clique.

**Implementação.** Passar `onClick: () => openContactChat(contact.id)` no quarto argumento de `showBrowserNotification` em useRealtimeNotifications.ts:133-137, importando de `@/lib/openContactChat`. Não depende do achado 1: o helper já navega e entrega o contato por evento. Se/quando a conversa ganhar endereço (`?c=`), trocar por `navigateToView('inbox', { c: contact.id })` para o link também ficar na barra de endereço.

**Referência.** Apple HIG — Notifications (toda notificação deve levar ao conteúdo que anuncia)

**Nota do verificador.** O defeito é real: a notificação de mensagem recebida passa só título, corpo e ícone, sem `onClick` (useRealtimeNotifications.ts:132-139), enquanto o helper aceita clique (notificationSounds.ts:86-88) e o chat da equipe usa exatamente isso (useTeamChatNotifications.ts:243, com o lado que lê `?cid=` em TeamChatView.tsx:14-16). CORRIJO a parte da implementação: o achado diz que isso 'depende do achado 1' (conversa na URL), e é FALSO — já existe `openContactChat(contactId)` em src/lib/openContactChat.ts:29, que navega para o Chat e entrega o contato por evento (consumido em useRealtimeInbox.ts:111-127); é o mecanismo que Contatos, Tarefas e Catálogo já usam. Logo o conserto é uma linha, sem depender de nada, e o esforço P fica confirmado por motivo diferente do descrito.

<a id="a20"></a>

#### 20. A conversa aberta no Chat não tem endereço próprio

`Não existe` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** Hoje o endereço do navegador só diz em qual módulo o atendente está (ex.: ?view=inbox), nunca qual conversa está aberta. Quem recarrega a página volta para a lista vazia, e é impossível mandar para um colega o link de uma conversa específica — o jeito é descrever o contato por escrito e pedir que ele procure. O produto já sabe abrir uma conversa por endereço em outro lugar: a rota /chat-popup/<id do contato>, usada só pela janelinha flutuante.

**Como está hoje.** A conversa selecionada vive apenas na memória da tela (useInboxUIState.ts:43), e o próprio código registra a decisão de não ter endereço: openContactChat.ts:24 diz que a rota com contato não existe e que a abertura é feita por um evento interno (`open-contact-chat`, escutado em useRealtimeInbox.ts:111-127). A infraestrutura que faltaria já está pronta: carregamento de contato fora da lista (useRealtimeInbox.ts:134-170) e tela de "Conversa não encontrada" (RealtimeInboxView.tsx:533).

**Evidência.** `src/lib/openContactChat.ts:24, src/hooks/inbox/useInboxUIState.ts:43, src/hooks/inbox/useRealtimeInbox.ts:80, src/hooks/inbox/useRealtimeInbox.ts:134-170, src/components/inbox/RealtimeInboxView.tsx:374, src/components/inbox/RealtimeInboxView.tsx:533, src/routes/AppRoutes.tsx:106, src/lib/popupManager.ts:35`

**Como fica na prática.** Supervisor abre a conversa da Maria, copia a barra de endereço e cola no grupo da equipe: o link vira `/?view=inbox&c=<id-da-maria>`. Quem clica cai no Chat já com a conversa da Maria aberta no painel direito. Se o contato não existir mais ou o atendente não puder vê-lo, aparece o aviso "Conversa não encontrada" que já existe hoje, com o botão "Voltar à lista".

**Benefício.** Recarregar a página ou voltar ao Chat não perde a conversa; supervisor e atendente passam a trocar links de atendimento em vez de nome e telefone.

**Implementação.** Promover `selectedContactId` a estado de URL: ler `?c=` (uuid validado pelo mesmo saneador `cid` de useNavigationHistory.ts:202) no valor inicial de useInboxUIState.ts:43 e gravar com `replaceState` a cada troca de conversa (padrão de catalogCategoryRoute.ts:49). O fallback de contato fora da lista (useRealtimeInbox.ts:134-170) e o estado de erro já cobrem id inválido/sem acesso; atualizar o comentário de openContactChat.ts:24 no mesmo PR.

**Referência.** Nielsen — Heurística 6 (reconhecer em vez de lembrar); padrão de URL como estado já adotado no repo em talkxRoute.ts e useTelefoniaFilters.ts

<a id="a22"></a>

#### 22. O botão Voltar de dentro do app desliga o Voltar do navegador

`Quebrado hoje` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** O app tem um Voltar próprio (seta na barra lateral, Alt+←, Esc). Ao usá-lo, o app reescreve a entrada atual do navegador em vez de andar no histórico dele. Resultado: depois de um Voltar interno, apertar o Voltar do navegador (ou o gesto do celular) não faz nada — e, depois de dois Voltar internos, o Voltar do navegador leva para uma tela que a pessoa já tinha deixado para trás. Em qualquer dos casos o usuário conclui que travou.

**Como está hoje.** `goBack` troca a entrada atual do navegador por replace (useNavigationHistory.ts:414 + :185) em vez de andar no histórico; na volta, a reconciliação por identidade encontra o índice igual ao atual e não muda nada (useNavigationHistory.ts:74, usado em :281-284). `goForward` tem o mesmo desenho (linha 427).

**Evidência.** `src/hooks/system/useNavigationHistory.ts:414, src/hooks/system/useNavigationHistory.ts:427, src/hooks/system/useNavigationHistory.ts:185, src/hooks/system/useNavigationHistory.ts:74, src/hooks/system/useNavigationHistory.ts:281`

**Como fica na prática.** Atendente vai Chat → Contatos → Tarefas, clica na seta Voltar do app (volta a Contatos) e então usa o Voltar do navegador esperando ir ao Chat: a tela não muda. Depois do ajuste, o Voltar do app chama o próprio histórico do navegador, então os dois botões contam a mesma história e o gesto de voltar do celular passa a funcionar sempre.

**Benefício.** O Voltar do navegador e o gesto do celular passam a funcionar como em qualquer site; menos sensação de app travado.

**Implementação.** Fazer `goBack`/`goForward` delegarem para `window.history.back()`/`forward()` e deixar a reconciliação só no handler de `popstate` (o reconciliador por identidade de useNavigationHistory.ts:71-76 já existe para isso). Alternativa de menor diff: manter o estado interno, mas usar `pushState` com a identidade de destino em vez de `replaceState` dentro de goBack/goForward. Cobrir com teste: dois Voltar internos + popstate não devem avançar a tela.

**Referência.** Nielsen — Heurística 4 (consistência e padrões da plataforma)

<a id="a27"></a>

#### 27. Busca, filtros, ordenação e página de Contatos não ficam no endereço

`Não existe` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** Em Contatos, tudo o que a pessoa monta — texto buscado, aba, empresa, cargo, etiqueta, período, ordenação e página da lista — vive só na memória da tela. Sair para uma conversa e voltar zera tudo; recarregar zera tudo; e não há como mandar para um colega "a lista dos contatos da empresa X ordenada por nome". Em outros módulos o produto já faz exatamente isso (Dashboard, Telefonia, Catálogo e Campanhas guardam filtros no endereço).

**Como está hoje.** Todos os campos são `useState` em useContactsSearch.ts:37-45, consumidos por ContactsView.tsx:81-85; o contato aberto no painel de detalhes também é local (useContactsViewState.ts:31). Nenhum dos dois arquivos usa `useSearchParams` (grep vazio). Comparar com useDashboardUrlFilters.ts:24-30 e useTelefoniaFilters.ts:53-71, que guardam período, fila, agente, página e item aberto na URL.

**Evidência.** `src/hooks/crm/useContactsSearch.ts:37-45, src/components/contacts/useContactsViewState.ts:31, src/components/contacts/ContactsView.tsx:85, src/hooks/dashboard/useDashboardUrlFilters.ts:24, src/hooks/calls/useTelefoniaFilters.ts:53, src/hooks/system/useUrlFilters.ts:23`

**Como fica na prática.** Supervisor filtra Contatos por empresa "Acme" + etiqueta "VIP", chega na página 3, clica num contato para ver o histórico, volta — e encontra a lista inteira do zero. Depois do ajuste o endereço vira `/?view=contacts&empresa=Acme&tag=VIP&page=3`, o Voltar devolve a lista exatamente como estava e esse link pode ser colado no grupo da equipe.

**Benefício.** Ninguém remonta filtro duas vezes; recortes de base passam a ser compartilháveis por link.

**Implementação.** Converter useContactsSearch.ts para ler/escrever `useSearchParams`, reaproveitando o formato de useTelefoniaFilters.ts:53-90 (gravação com `replace` para filtro, entrada nova só na troca de aba) e mantendo o texto buscado FORA da URL, como já decidido em useUrlFilters.ts:23 e useTelefoniaFilters.ts:55 (privacidade do contato). O contato aberto entra como `?contato=<uuid>` validado.

**Referência.** Nielsen — Heurística 6 (reconhecer em vez de lembrar); padrão interno de useTelefoniaFilters.ts

<a id="a31"></a>

#### 31. Comparar Filas e as páginas de Admin são becos sem saída: sem menu e sem voltar

`Quebrado hoje` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** Algumas telas com endereço próprio abrem sem barra lateral, sem botão Voltar e sem rastro de onde a pessoa estava. Quem chega lá (por link, por favorito ou pelo botão de outra tela) só sai pelo Voltar do navegador — e, se abriu em aba nova ou recarregou, nem isso. São: Comparar Filas, Papéis e Permissões, Limites de Taxa, Auditoria de Contatos e Proteção de Contatos.

**Como está hoje.** QueuesComparison.tsx (42 linhas) renderiza só `<main><QueuesComparisonDashboard /></main>` (linhas 37-41). Entre as páginas de src/pages/admin/, apenas LinkPreviewCachePage.tsx:28 tem um "Voltar" (`navigate(-1)`); RolesPage.tsx, RateLimitDashboard.tsx, ContactAuditPage.tsx e ContactProtectionPage.tsx não mencionam Sidebar, PageHeader nem voltar (grep). A tela "Acesso Restrito" de RolesPage.tsx:32-44 também não oferece saída. Por contraste, a página de SLA monta a barra lateral ligada ao contrato `/?view=<id>` (SLADashboard.tsx:22 e o handler em :16-18).

**Evidência.** `src/pages/QueuesComparison.tsx:38, src/pages/admin/RolesPage.tsx:32, src/pages/admin/RateLimitDashboard.tsx:40, src/pages/admin/ContactAuditPage.tsx:1-37, src/pages/admin/LinkPreviewCachePage.tsx:28, src/pages/SLADashboard.tsx:22, src/pages/QueueDetails.tsx:102`

**Como fica na prática.** Supervisor clica "Comparar Filas" em Filas, estuda os números, recarrega para atualizar — e fica preso numa tela sem menu e sem Voltar. Depois do ajuste, essas telas ganham o cabeçalho com "Voltar" e trilha ("Filas › Comparar filas") como o detalhe de fila já tem, e o "Voltar" leva de volta a Filas.

**Benefício.** Nenhuma tela do produto fica sem saída visível, mesmo quando aberta direto por link ou recarregada.

**Implementação.** Envolver cada uma dessas páginas com o cabeçalho de QueueDetails.tsx:102 (`PageHeader` com `showBack` e `breadcrumbs`) ou com a barra lateral de SLADashboard.tsx:22 (reusando o handler `/?view=<id>` de :16-18); e dar à tela "Acesso Restrito" de RolesPage.tsx:32-44 um botão "Ir para o início", igual ao de AccessDenied.tsx:84.

**Referência.** Nielsen — Heurística 3 (controle e liberdade do usuário)

**Nota do verificador.** O problema existe e é maior do que as linhas citadas sugerem, mas os números estavam errados — corrigi. QueuesComparison.tsx tem 42 linhas (não 40) e renderiza `<main><QueuesComparisonDashboard /></main>` nas linhas 37-41, sem Sidebar, PageHeader nem voltar. Grep por `Sidebar|PageHeader|navigate(-1)|Voltar` em src/pages/admin/ confirmou que SÓ LinkPreviewCachePage.tsx tem saída (`navigate(-1)` na linha 28): RolesPage.tsx, RateLimitDashboard.tsx, ContactAuditPage.tsx (37 linhas) e ContactProtectionPage.tsx (36 linhas) não têm nada. A tela "Acesso Restrito" de RolesPage está em 32-44 (não 33-42) e de fato não oferece saída. E a barra lateral de SLA está em SLADashboard.tsx:22 (a 21 é o `div` do contêiner).

<a id="a24"></a>

#### 24. Endereço com nome de tela errado acusa falta de permissão em vez de tela inexistente

`Quebrado hoje` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** Se alguém digitar ou receber um link com um nome de tela que não existe (erro de digitação, módulo renomeado, favorito antigo), o sistema responde "Acesso restrito — Seu perfil não tem permissão para acessar esta área". A pessoa conclui que o problema é o cargo dela e vai pedir permissão ao administrador, quando o endereço simplesmente está errado. Só dois nomes antigos têm tradução automática (etiquetas e quadro).

**Como está hoje.** `canAccess` não separa "id desconhecido" de "sem permissão" (navigation.service.ts:205), e o ViewRouter só tem uma tela para os dois casos (ViewRouter.tsx:152 → texto fixo em :260). A tela de "Em construção" (ViewRouter.tsx:213) nunca é alcançada. A compatibilidade de nomes antigos cobre apenas `tags` e `pipeline` (useNavigationHistory.ts:98-101).

**Evidência.** `src/services/navigation.service.ts:205, src/pages/ViewRouter.tsx:152, src/pages/ViewRouter.tsx:260, src/pages/ViewRouter.tsx:213, src/hooks/system/useNavigationHistory.ts:98`

**Como fica na prática.** Alguém manda `/?view=relatorios` (o nome certo é `reports`). Hoje: "Acesso restrito". Depois do ajuste: "Essa tela não existe mais ou o endereço está errado", com dois botões — "Ir para o Chat" e "Buscar tela (Ctrl+K)" — e, quando houver um nome parecido, a sugestão "Você quis dizer Relatórios?".

**Benefício.** Menos pedidos de permissão indevidos para o administrador e um caminho de recuperação em vez de um beco.

**Implementação.** Trocar o booleano por um resultado com motivo: `canAccess` (navigation.service.ts:198) devolver `'ok' | 'desconhecida' | 'sem-permissao'` e ViewRouter.tsx:134-153 escolher entre `RestrictedView` e uma `UnknownViewState` nova, que dispara o evento `open-global-search` (useGlobalKeyboardShortcuts.ts:47). Manter `canAccess` negando por omissão em qualquer caso.

**Referência.** Nielsen — Heurística 9 (mensagem de erro clara, com saída); WCAG 2.2 SC 3.3.1

<a id="a25"></a>

#### 25. Fora da tela principal, a aba do navegador perde o nome da tela

`Não existe` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** O título da aba só é preenchido dentro do app principal. Nas telas que têm endereço próprio — SLA, histórico de SLA, detalhe de fila, comparação de filas, papéis, limites, auditoria de contatos, proteção de contatos, cache de prévias, página de erro 404, acesso negado, login — a aba continua escrita apenas "ZAPP WEB". Quem trabalha com várias abas abertas não consegue distinguir uma da outra, e o histórico do navegador registra tudo com o mesmo nome.

**Como está hoje.** `useDocumentTitle` (useDocumentTitle.ts:13) tem um único consumidor de produção: ViewRouter.tsx:116. Nenhuma página de AppRoutes.tsx:96-186 define título; o valor exibido é o estático de index.html:6. O formatador "Tela | ZAPP WEB" já existe em productName.ts:18.

**Evidência.** `src/hooks/ui/useDocumentTitle.ts:13, src/pages/ViewRouter.tsx:116, src/routes/AppRoutes.tsx:96-186, index.html:6, src/lib/productName.ts:18, src/pages/NotFound.tsx:8, src/pages/AccessDenied.tsx:17`

**Como fica na prática.** Supervisor deixa SLA numa aba e o Chat em outra: as duas dizem "ZAPP WEB". Depois do ajuste a primeira diz "SLA | ZAPP WEB" e, no detalhe de uma fila, "Fila Suporte | ZAPP WEB" — e o histórico do navegador (Ctrl+H) passa a servir para reencontrar a tela.

**Benefício.** Abas e histórico do navegador passam a identificar a tela; trabalhar com várias abas deixa de ser adivinhação.

**Implementação.** Chamar `useDocumentTitle('SLA')`, `useDocumentTitle(queue?.name)` etc. no topo de cada página de src/pages/ e src/pages/admin/, incluindo NotFound.tsx:8 ("Página não encontrada") e AccessDenied.tsx:17 ("Acesso negado"). O hook já restaura o título anterior ao desmontar (useDocumentTitle.ts:17).

**Referência.** WCAG 2.2 SC 2.4.2 (Page Titled)

<a id="a26"></a>

#### 26. Telas avançadas mostram o apelido técnico no título da aba, e o grupo errado na tela

`Quebrado hoje` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** Nas telas do grupo Avançado (Auditoria, Transcrições, Diagnóstico, Performance, Telemetria BD, Consumo IA, Gmail Webhook, Migração Mídia, Monitor Evolution), a aba do navegador mostra o apelido interno em inglês/minúsculas — "audit-logs | ZAPP WEB" em vez de "Auditoria | ZAPP WEB". Além disso, as telas de Automação & IA (Chatbot, Automações, Campanhas…) exibem o selo de grupo "Comunicação", um grupo que não existe no menu.

**Como está hoje.** `useCurrentModule` procura o id em oito listas (useCurrentModule.ts:13-22), nenhuma delas a avançada, e cai no rótulo cru (useCurrentModule.ts:36) que alimenta título e leitor de tela (ViewRouter.tsx:116 e :124). O selo vem de sidebarNavConfig.ts:9, onde `communicationNav` é o MESMO array de `automationNav`, varrido antes (useCurrentModule.ts:15-16).

**Evidência.** `src/hooks/system/useCurrentModule.ts:13, src/hooks/system/useCurrentModule.ts:36, src/components/layout/sidebarNavConfig.ts:9, src/pages/ViewRouter.tsx:116, src/pages/ViewRouter.tsx:124, src/services/navigation.service.ts:156, src/services/navigation.service.ts:211`

**Como fica na prática.** Administrador abre Auditoria: a aba passa a dizer "Auditoria | ZAPP WEB" (hoje "audit-logs"). O leitor de tela anuncia "Navegou para Auditoria" em vez de "Navegou para audit-logs". E o Chatbot deixa de se apresentar como pertencente a "Comunicação".

**Benefício.** Nome de tela correto na aba, no histórico e para quem usa leitor de tela; fim de um rótulo de grupo inexistente.

**Implementação.** Incluir `advancedNav` (sidebarNavConfig.ts:14) em `allGroups` (useCurrentModule.ts:13) com o rótulo "Avançado", e remover a duplicata `communicationNav` (sidebarNavConfig.ts:9) da varredura. Melhor ainda: usar `NavigationService.getViewLabel` (navigation.service.ts:211), que já cobre as três listas.

**Referência.** WCAG 2.2 SC 2.4.2 (Page Titled)

<a id="a28"></a>

#### 28. A aba escolhida em Configurações e em Admin não vai para o endereço

`Não existe` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** Configurações tem mais de vinte abas e Admin tem abas de Usuários/Auditoria com filtros de data e paginação. Nada disso aparece no endereço: ao recarregar, Configurações sempre volta para a primeira aba e Admin para "Usuários". Não existe como instruir alguém por link ("abra esta aba e ajuste aqui") — só por texto, descrevendo o caminho de cliques.

**Como está hoje.** Aba de Configurações em `useState` (SettingsView.tsx:98), passada às abas em :154; aba de Admin em `useState` (AdminView.tsx:66) e filtros de auditoria em :82-84, sem nenhuma leitura de `useSearchParams` (grep vazio nos dois arquivos).

**Evidência.** `src/components/settings/SettingsView.tsx:98, src/components/settings/SettingsView.tsx:154, src/components/settings/SettingsView.tsx:89, src/components/admin/AdminView.tsx:66, src/components/admin/AdminView.tsx:82`

**Como fica na prática.** O dono quer que o supervisor configure o horário de silêncio e manda `/?view=settings&aba=sounds`: o colega clica e já está na aba certa. Na auditoria, `/?view=admin&aba=audit&de=2026-11-01&ate=2026-11-30` abre o período exato que estava sendo investigado.

**Benefício.** Dono e supervisor passam a instruir por link em vez de roteiro de cliques; recarregar não perde a aba.

**Implementação.** Em SettingsView.tsx:98 e AdminView.tsx:66, inicializar a aba a partir de `?aba=` (validando contra `visibleTabs`, que SettingsView.tsx:89 já calcula) e gravar com `replaceState` na troca — mesmo padrão de ExternalProductManagement.tsx:337-347. Em Admin, incluir `auditFrom`/`auditTo`/`auditPage` (AdminView.tsx:82-84).

**Referência.** Material Design — deep linking de abas (cada aba endereçável)

<a id="a32"></a>

#### 32. No detalhe de uma fila, a trilha diz "Filas" mas leva ao Chat

`Quebrado hoje` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** Na tela de uma fila específica, o cabeçalho mostra a trilha "Filas › Nome da fila" e um botão Voltar. Clicar em qualquer um dos dois não devolve a pessoa à lista de filas: leva à tela inicial do app, que é o Chat. A promessa do rótulo não é cumprida.

**Como está hoje.** Três destinos apontam para `'/'` na mesma página (QueueDetails.tsx:92, :102 e :103), e `/` sem `?view=` abre o Chat, porque é o padrão do histórico de views (useNavigationHistory.ts:157 com o padrão vindo de Index.tsx:37).

**Evidência.** `src/pages/QueueDetails.tsx:102, src/pages/QueueDetails.tsx:103, src/pages/QueueDetails.tsx:92, src/hooks/system/useNavigationHistory.ts:157, src/pages/Index.tsx:37`

**Como fica na prática.** Supervisor abre a fila "Suporte", vê os números, clica em "Filas" na trilha esperando a lista — e aparece o Chat. Depois do ajuste, o clique leva a `/?view=queues`, a lista de filas.

**Benefício.** Quem navega entre filas deixa de ser jogado para o Chat a cada volta; o rótulo passa a dizer a verdade.

**Implementação.** Trocar os três destinos de QueueDetails.tsx (linhas 92, 102 e 103) de `'/'` para `'/?view=queues'`, o mesmo formato já usado em QueuesView.tsx:132 e useGlobalKeyboardShortcuts.ts:60.

**Referência.** Nielsen — Heurística 2 (o rótulo descreve o destino)

<a id="a33"></a>

#### 33. "Acesso negado" não oferece pedir acesso nem repetir a tentativa

`Melhoria` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** Quando alguém recebe um link para uma tela que o cargo dele não alcança, a tela mostra "Acesso negado", o caminho pedido e dois botões: Voltar e Ir para o início. O que ela não oferece é o que a pessoa realmente quer fazer: avisar o administrador. Resultado: ela sai do produto e manda print no WhatsApp. O endereço original também desaparece da barra (fica /access-denied), então não há como tentar de novo depois de receber a permissão.

**Como está hoje.** AccessDenied.tsx:79-88 só oferece "Voltar" e "Ir para o início"; a rota pedida é texto (AccessDenied.tsx:70-77) e o endereço original sai do histórico pelo `replace` de ProtectedRoute.tsx:274. No caminho por `?view=`, `RestrictedView` só tem "Voltar ao Chat" (ViewRouter.tsx:262-267); o único "falar com o administrador" do produto está na tela de Campanhas (ViewRouter.tsx:146-149).

**Evidência.** `src/pages/AccessDenied.tsx:80, src/pages/AccessDenied.tsx:70, src/pages/AccessDenied.tsx:23, src/components/auth/ProtectedRoute.tsx:274, src/pages/ViewRouter.tsx:262, src/pages/ViewRouter.tsx:146`

**Como fica na prática.** Atendente clica no link de Auditoria que o supervisor mandou e vê "Acesso negado". A tela passa a oferecer "Pedir acesso ao administrador", que abre o chat interno com a mensagem pronta ("Preciso de acesso a Auditoria"), e "Tentar de novo" — que repete o endereço original depois que a permissão sair, sem precisar do link antigo.

**Benefício.** O pedido de permissão acontece dentro do produto, com a tela certa identificada; o administrador recebe um pedido claro em vez de print.

**Implementação.** Passar `onContactAdmin` para `RestrictedView` (ViewRouter.tsx:251) do mesmo jeito já feito para Campanhas em ViewRouter.tsx:148 (`onNavigateTo('team-chat')`), e acrescentar em AccessDenied.tsx:79-88 um botão para `/?view=team-chat` e um "Tentar de novo" que use o objeto completo de `location.state.from` (AccessDenied.tsx:23) — não o `rotaTentada` da linha 24, que descarta a query de propósito.

**Referência.** Nielsen — Heurística 9 (erro com caminho de recuperação)

<a id="a34"></a>

#### 34. Atalhos de Voltar e o gesto de arrastar na borda não funcionam fora da tela principal

`Não existe` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** O app tem Voltar por teclado (Alt+←), Avançar (Alt+→), Esc para voltar, Alt+Home para o Chat, e o gesto de arrastar da borda no celular. Todos eles param de existir nas telas com endereço próprio (SLA, detalhe de fila, Papéis, Limites, Auditoria de contatos…). A pessoa que aprendeu o atalho descobre que ele funciona "às vezes", o que é pior do que não existir.

**Como está hoje.** `useKeyboardNavigation` (useKeyboardNavigation.ts:21-35) é montado somente dentro do shell, em Index.tsx:75. `useSwipeNavigation` tem um único consumidor, AppShell.tsx:76 — também só no shell. Nenhuma das páginas de AppRoutes.tsx:113-184 monta qualquer um dos dois.

**Evidência.** `src/hooks/ui/useKeyboardNavigation.ts:21, src/pages/Index.tsx:75, src/components/layout/AppShell.tsx:76, src/routes/AppRoutes.tsx:113, src/hooks/ui/useGlobalKeyboardShortcuts.ts:58`

**Como fica na prática.** Supervisor usa Esc o dia todo para voltar. Em SLA, Esc não faz nada. Depois do ajuste, Alt+← e Esc funcionam em qualquer tela: fora do shell eles chamam o Voltar do navegador, levando de /sla de volta ao módulo de onde a pessoa veio.

**Benefício.** O atalho aprendido vale em todo o produto, não em parte dele.

**Implementação.** Montar uma versão mínima de `useKeyboardNavigation` acima das `Routes` (em AppRoutes.tsx, que já está dentro do Router), com `goBack`/`goForward` ligados a `navigate(-1)`/`navigate(1)` quando `location.pathname !== '/'`, mantendo o shell com o comportamento atual. Mesmo raciocínio já aplicado em useGlobalKeyboardShortcuts.ts:58-61.

**Referência.** Nielsen — Heurística 4 (consistência interna)

<a id="a29"></a>

#### 29. Parâmetros de um módulo ficam pendurados ao trocar de tela e contaminam o próximo

`Quebrado hoje` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** Quando a pessoa troca de módulo pelo menu, o sistema reescreve apenas o nome da tela no endereço e deixa todos os outros parâmetros para trás. Como módulos diferentes usam os mesmos nomes de parâmetro (aba, agente, de, até, página), o filtro de uma tela pode entrar ligado em outra, e o link copiado carrega lixo que confunde quem recebe.

**Como está hoje.** A troca de view não limpa parâmetro nenhum (useNavigationHistory.ts:166-189); só `emailThread` é removido, em um caso específico (:231). Dashboard (useDashboardUrlFilters.ts:24-30, usado em DashboardView.tsx:105) e Chat (useUrlFilters.ts:16-21, usado em useInboxFilters.ts:139) leem os MESMOS nomes `agent`/`from`/`to`, então o filtro atravessa de um para o outro.

**Evidência.** `src/hooks/system/useNavigationHistory.ts:166, src/hooks/system/useNavigationHistory.ts:231, src/hooks/dashboard/useDashboardUrlFilters.ts:24, src/components/dashboard/DashboardView.tsx:105, src/hooks/system/useUrlFilters.ts:16, src/hooks/inbox/useInboxFilters.ts:139, src/components/catalog/ExternalProductManagement.tsx:117, src/hooks/calls/useTelefoniaFilters.ts:66`

**Como fica na prática.** Supervisor filtra o Dashboard pelo agente João e pelo mês passado, clica em "Chat" no menu — e o Chat abre já filtrado pelo João e pelo mesmo período, sem que ele tenha pedido nada. Depois do ajuste, trocar de módulo limpa os parâmetros que não são do módulo de destino, e o endereço copiado só carrega o que vale ali.

**Benefício.** Filtro de uma tela não aparece ligado em outra; link copiado reflete só o que está na tela.

**Implementação.** Declarar, junto de cada entrada de navegação (NavItem, navigation.service.ts:14), a lista de parâmetros que a tela reconhece, e fazer `setViewParam` (useNavigationHistory.ts:166) apagar qualquer outro quando o `view` muda. Alternativa de menor diff: uma lista única de parâmetros de módulo (`agent`, `from`, `to`, `tab`, `page`, `cat`, `call`, `cid`…) limpa sempre que o `view` mudar.

<a id="a37"></a>

#### 37. Não há endereços curtos e legíveis para mandar por WhatsApp ou e-mail

`Melhoria` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** Para apontar um colega para a maior parte das telas, o link tem de ser `/?view=warroom`, `/?view=audit-logs`, `/?view=copilot-retention`. Em mensagem de WhatsApp ou e-mail esses links não dizem nada a quem recebe, somem no corte do preview e não dão pistas do destino. Algumas telas já têm endereço bonito (/sla, /admin/roles), o que torna a mistura ainda mais confusa: o mesmo produto fala duas línguas de endereço.

**Como está hoje.** 21 rotas de URL reais em AppRoutes.tsx:96-186 contra 55 telas atendidas por `?view=` (mapa em ViewRouter.tsx:46-103). Existe exatamente um atalho legível redirecionando para o shell: `/multiplix` → `/?view=multiplix` (AppRoutes.tsx:185).

**Evidência.** `src/routes/AppRoutes.tsx:185, src/routes/AppRoutes.tsx:96-186, src/pages/ViewRouter.tsx:46-103`

**Como fica na prática.** O dono manda no grupo `zappweb/campanhas` em vez de `zappweb/?view=talkx`; quem clica cai em Campanhas e o endereço se reescreve para o formato interno, sem criar passo extra no Voltar. Vale para um punhado das telas mais mandadas por link — Campanhas, War Room, Tarefas, Catálogo, Auditoria.

**Benefício.** Link mandado por WhatsApp ou e-mail passa a dizer para onde leva, o que aumenta a chance de ser clicado.

**Implementação.** Acrescentar em AppRoutes.tsx, ao lado da linha 185, um conjunto pequeno de `<Route path="/<slug>" element={<Navigate to="/?view=<id>" replace />} />` para as telas mais compartilhadas, derivando os slugs de uma tabela única (ex.: ao lado de `NavItem`, navigation.service.ts:14) para que menu e atalhos não divirjam. Nada muda nas telas; é só o apelido de entrada.

**Referência.** Nielsen — Heurística 2 (linguagem do usuário); boas práticas de URL legível

<a id="a23"></a>

#### 23. A tela ?view=public-api está no sistema mas é impossível de abrir

`Quebrado hoje` · **Impacto baixo** · **Esforço Pequeno** · ONDA 4

**O que é.** Existe um painel de API pública montado e carregável, mas nenhum usuário consegue vê-lo: ele não aparece em menu nenhum e, por não estar cadastrado na lista de navegação, o controle de acesso o trata como tela desconhecida e nega para todos — inclusive administrador. Quem digitar ou receber esse link vê "Acesso restrito / Seu perfil não tem permissão", mensagem que não descreve o que de fato aconteceu.

**Como está hoje.** 'public-api' tem componente no mapa de telas (ViewRouter.tsx:90) e nenhuma entrada de menu (verificado por diferença das listas), então cai sempre no bloqueio de ViewRouter.tsx:152. O próprio painel já está desligado por dentro: o teste PublicApiDashboard.disabled.test.tsx:15 prende o texto "API pública temporariamente desativada", e a linha 9 prende a ausência no menu avançado.

**Evidência.** `src/pages/ViewRouter.tsx:90, src/services/navigation.service.ts:205, src/pages/ViewRouter.tsx:152, src/components/admin/__tests__/PublicApiDashboard.disabled.test.tsx:9, src/components/admin/__tests__/PublicApiDashboard.disabled.test.tsx:15`

**Como fica na prática.** Duas saídas possíveis, e a decisão é de negócio: (a) se o painel deve voltar, criar o item "API Pública" em Avançado só para administrador — aí ?view=public-api abre; (b) como o painel já está desativado por dentro, remover a linha do mapa de telas, para que o link antigo caia numa mensagem honesta de tela inexistente em vez de "sem permissão".

**Benefício.** Acaba o código de tela morto e a mensagem enganosa; se o painel voltar a ser útil, o administrador chega nele.

**Implementação.** Opção (b), mais coerente com o estado atual: remover ViewRouter.tsx:90 e o export correspondente em lazyViews.ts:49, mantendo o teste de kill switch. Opção (a): acrescentar `{ id: 'public-api', icon: Webhook, label: 'API Pública', roles: ADMIN_ONLY }` em `getAdvancedNav()` (navigation.service.ts:156) e ajustar PublicApiDashboard.disabled.test.tsx:9.

<a id="a35"></a>

#### 35. A tela pedida antes do login é perdida se a pessoa passar por recuperar senha

`Quebrado hoje` · **Impacto baixo** · **Esforço Pequeno** · ONDA 4

**O que é.** Quem recebe um link de uma tela e não está logado é levado ao login e, depois de entrar, cai na tela certa — isso funciona. Mas se no caminho ela clicar em "Esqueci minha senha" e redefinir, o destino original é esquecido: ao voltar, cai na tela inicial e precisa pedir o link de novo.

**Como está hoje.** O destino é resolvido e validado corretamente (postLoginRedirect.ts:75-80, com a proteção contra destino externo em :30-49) e é respeitado no login, no 2FA e no SSO. Quem não repassa o destino é a perna de recuperação de senha: Auth.tsx:160 liga para `/forgot-password` sem parâmetro, e ResetPassword.tsx:110 e :252 (assim como ForgotPassword.tsx:192 e :278) voltam para `/auth` puro.

**Evidência.** `src/lib/postLoginRedirect.ts:75, src/hooks/auth/useAuthForm.ts:47, src/pages/Auth.tsx:160, src/pages/ResetPassword.tsx:110, src/pages/ResetPassword.tsx:252, src/pages/ForgotPassword.tsx:192`

**Como fica na prática.** Atendente recebe `/?view=talkx` por WhatsApp, cai no login, não lembra a senha, redefine e entra: hoje aparece o Chat. Depois do ajuste, aparece Campanhas — a tela que o link prometia.

**Benefício.** Link compartilhado continua valendo mesmo quando a pessoa precisa redefinir a senha no caminho.

**Implementação.** Propagar o destino nessa perna: em Auth.tsx:160, montar o link como `/forgot-password?next=<destino>` usando o valor que `useAuthForm` já calcula (useAuthForm.ts:47); em ResetPassword.tsx:110/252 e ForgotPassword.tsx:192/278, preservar o `?next=` recebido ao voltar para `/auth`. A validação contra destino externo já está pronta em postLoginRedirect.ts:30-49, então nenhum risco novo entra.

<a id="a36"></a>

#### 36. Ao abrir o app, o endereço não diz em que tela a pessoa está

`Melhoria` · **Impacto baixo** · **Esforço Pequeno** · ONDA 4

**O que é.** Quem entra no produto cai no Chat, mas a barra de endereço mostra apenas a raiz do site — sem o nome da tela. Só depois do primeiro clique no menu o endereço passa a identificar onde a pessoa está. Na prática, o endereço copiado no primeiro minuto de uso não carrega informação alguma, e o histórico do navegador registra uma entrada muda.

**Como está hoje.** Sem `?view=` nem hash, a view padrão é resolvida em memória e a URL fica como está (useNavigationHistory.ts:157). O efeito de carga só reescreve o endereço para id legado (:353-357) e migração de hash (:359-362). O único redirecionamento canônico do produto é `/multiplix` (AppRoutes.tsx:185).

**Evidência.** `src/hooks/system/useNavigationHistory.ts:157, src/hooks/system/useNavigationHistory.ts:353, src/hooks/system/useNavigationHistory.ts:359, src/routes/AppRoutes.tsx:185`

**Como fica na prática.** Ao abrir o app, o endereço passa a ser `/?view=inbox` — igual ao que aparece depois de clicar em "Chat" no menu. Favoritar a tela inicial passa a guardar a tela, e não a raiz.

**Benefício.** Todo endereço do app passa a identificar a tela, desde o primeiro segundo; favorito e histórico ficam úteis.

**Implementação.** No efeito de carga de useNavigationHistory.ts:346, quando não houver `?view=` nem hash, chamar `setViewParam(defaultView, true)` (substituição, sem criar entrada de histórico) — mesmo mecanismo já usado na linha 356.

---

## Mobile, tablet e gestos

20 achados · 11 de impacto alto.

<a id="a38"></a>

#### 38. No celular não existe botão Voltar no topo — só o gesto de borda

`Não existe` · **Impacto alto** · **Esforço Pequeno** · ONDA 1

**O que é.** O cabeçalho do celular tem menu (hambúrguer), avatar, título, busca e sino — e nenhuma seta de Voltar. No desktop existe uma seta no menu lateral, mas ela não é desenhada no celular. Resultado: a única forma de voltar à tela anterior no celular é arrastar o dedo da borda da tela, um gesto invisível que ninguém descobre sozinho. Nenhuma das telas internas traz seta própria (só o detalhe de fila traz). Em app instalado (PWA, tela cheia) nem existe o botão Voltar do navegador para socorrer.

**Como está hoje.** O cabeçalho mobile é montado sem nenhum controle de Voltar, a seta do desktop está dentro do bloco que só roda quando NÃO é celular, e nenhuma view interna usa a seta opcional do cabeçalho de página.

**Evidência.** `src/components/mobile/MobileHeader.tsx:78-158 (menu, avatar, título, busca, sino — sem voltar); src/components/layout/AppShell.tsx:108-119 (SidebarBackButton só no ramo !isMobile); src/components/layout/SidebarBackButton.tsx:15-45; busca por 'showBack' em src/ só acha src/components/layout/PageHeader.tsx:138 e src/pages/QueueDetails.tsx:102`

**Como fica na prática.** No canto esquerdo do cabeçalho mobile, no lugar do hambúrguer quando há histórico, aparece uma seta '←' de 44x44. Ao tocar, volta para a tela anterior; o hambúrguer desliza para o lado. Sem histórico, volta a mostrar só o hambúrguer.

**Benefício.** O atendente deixa de ficar preso em telas internas no celular e para de recorrer ao gesto escondido; menos abandono de tarefa no meio do atendimento.

**Implementação.** Passar canGoBack/goBack do AppShell para MobileShell e MobileHeader; renderizar um Button icon 44x44 com ArrowLeft e aria-label 'Voltar' antes do botão de menu (MobileHeader.tsx:81), condicionado a canGoBack.

**Referência.** Material Design — Top app bar: navigation icon (back) / Apple HIG — Navigation Bars

<a id="a39"></a>

#### 39. A barra inferior cobre o fim do conteúdo (60px de barra para 56px de folga)

`Quebrado hoje` · **Impacto alto** · **Esforço Pequeno** · ONDA 1

**O que é.** A faixa de navegação de baixo tem 60 pixels de altura mais a faixa de segurança do aparelho (o 'risquinho' do iPhone), mas o conteúdo só reserva 56 pixels. O último item de qualquer lista, o último botão de um formulário e a última linha de texto ficam escondidos atrás da barra. Em iPhone com indicador de home a sobreposição chega a uns 35 pixels.

**Como está hoje.** O conteúdo principal recebe folga fixa de 56px embaixo no celular, enquanto a barra mede 60px de altura útil mais a área segura.

**Evidência.** `src/components/layout/AppShell.tsx:131 (isMobile && 'pt-12 pb-[56px]'); src/components/ui/mobile-components.tsx:37 (h-[60px]) e :31 (classe safe-area-bottom na barra fixed bottom-0 da linha 29)`

**Como fica na prática.** Numa lista de contatos, o último contato aparece inteiro e clicável acima da barra, em vez de ter metade do nome tapada pelos ícones de navegação.

**Benefício.** Nada de conteúdo perdido no rodapé; menos toque no botão errado por mirar algo parcialmente coberto.

**Implementação.** Trocar o pb-[56px] por pb-[calc(60px+env(safe-area-inset-bottom,0px))] em AppShell.tsx:131, ou publicar a altura real da barra como variável CSS e consumi-la nos dois lados.

**Referência.** WCAG 2.2 SC 2.5.8 Target Size (Minimum) / Apple HIG — Safe areas

<a id="a40"></a>

#### 40. O cabeçalho do celular tapa o topo do conteúdo em aparelhos com notch

`Quebrado hoje` · **Impacto alto** · **Esforço Pequeno** · ONDA 1

**O que é.** O cabeçalho mobile é fixo no topo e ganha uma folga extra para não ficar embaixo do notch — então na prática ele mede 48 pixels mais a área do notch. O conteúdo, porém, reserva só 48 pixels. Em iPhone com notch/ilha, a primeira linha de cada tela (título de seção, primeiro chip de filtro, primeiro item da lista) fica escondida atrás do cabeçalho.

**Como está hoje.** O conteúdo usa folga fixa de 48px no topo; o cabeçalho usa 48px de barra mais padding da área segura.

**Evidência.** `src/components/layout/AppShell.tsx:131 ('pt-12' = 48px); src/components/mobile/MobileHeader.tsx:76 (header fixed com classe safe-area-top) e :78 (barra interna h-12)`

**Como fica na prática.** Ao abrir Conversas num iPhone 15, os chips de filtro (Não lidas, Aguardando) aparecem completos logo abaixo do cabeçalho, em vez de ficarem cortados pela metade.

**Benefício.** O primeiro controle de cada tela volta a ser visível e tocável no celular topo de linha, que é o aparelho mais usado em campo.

**Implementação.** Trocar o pt-12 por pt-[calc(48px+env(safe-area-inset-top,0px))] em AppShell.tsx:131, alinhado com a altura real do MobileHeader.

**Referência.** Apple HIG — Layout: safe areas

<a id="a42"></a>

#### 42. Dois botões flutuantes sobrepostos na tela de Conversas no celular

`Quebrado hoje` · **Impacto alto** · **Esforço Pequeno** · ONDA 1

**O que é.** A casca do celular desenha um botão flutuante 'Novo' no canto inferior direito e, ao mesmo tempo, a tela de Conversas desenha o seu próprio botão redondo de 'Nova conversa' quase no mesmo lugar — eles se cruzam numa faixa de uns 36 pixels, com o da inbox por cima. O usuário vê um amontoado de botões e, dependendo de onde toca, abre o menu de ações rápidas ou o formulário de nova conversa, sem saber qual é qual.

**Como está hoje.** A casca esconde o botão 'Novo' apenas em Equipe e Contatos; na inbox ele continua visível junto com o botão fixo da própria inbox, e as duas áreas de toque se sobrepõem.

**Evidência.** `src/components/mobile/MobileShell.tsx:99-104 (oculta só em team-chat e contacts); src/components/mobile/MobileFAB.tsx:45 (fixed right-4 bottom-[76px] z-40) e :92 (botão h-14); src/components/inbox/RealtimeInboxView.tsx:374-387 (botão fixed bottom-24 right-6 z-50, 44x44, renderizado quando nenhuma conversa está aberta)`

**Como fica na prática.** Na lista de conversas do celular existe UM botão flutuante só: 'Novo'. Ao tocar, ele abre as opções Nova conversa / Novo contato, sem um segundo círculo colado nele.

**Benefício.** Fim do toque errado no canto da tela e da impressão de interface duplicada no fluxo mais usado do produto.

**Implementação.** Acrescentar 'inbox' à condição de ocultar o MobileFAB em MobileShell.tsx:99, ou esconder o botão próprio da inbox quando isMobile em RealtimeInboxView.tsx:374 — escolher um dono único por tela.

**Referência.** Material Design — FAB: one primary action per screen

**Nota do verificador.** A sobreposição é real, mas a evidência de posição estava no arquivo errado: MobileShell.tsx:99-104 só traz a condição de esconder (team-chat e contacts); a posição 'fixed right-4 bottom-[76px]' está em MobileFAB.tsx:45, com botão h-14. Conferi a geometria: o FAB ocupa 76-132px a partir de baixo, e o botão da inbox (RealtimeInboxView.tsx:374-387, fixed bottom-24 right-6, 44x44, z-50) ocupa 96-140px — eles se cruzam, e o da inbox fica por cima (z-50 contra z-40). Conclusão mantida, evidência corrigida.

<a id="a45"></a>

#### 45. A seta de Voltar da conversa tem 32x32 — abaixo do mínimo de toque

`Quebrado hoje` · **Impacto alto** · **Esforço Pequeno** · ONDA 1

**O que é.** Quando o atendente abre uma conversa no celular, a única saída visível é uma setinha no cabeçalho do chat com 32 por 32 pixels. O mínimo recomendado para toque é 44 por 44. Com o dedo apressado, o toque cai no avatar de 48px ou no nome do contato ao lado e abre os detalhes em vez de voltar à lista.

**Como está hoje.** O botão de voltar do cabeçalho do chat é renderizado com largura e altura de 32px (w-8 h-8), só quando é celular, e sem a regra de ampliação para toque usada em outros botões do projeto.

**Evidência.** `src/components/inbox/chat/ChatPanelHeader.tsx:198-201 (isMobile && onBack, Button className="w-8 h-8 ...") e :204 (avatar vizinho de 48px); compare com src/components/layout/SidebarBackButton.tsx:32`

**Como fica na prática.** A seta de voltar da conversa fica do mesmo tamanho dos botões do cabeçalho do celular (44x44), sem mudar o visual do cabeçalho — só a área sensível ao toque.

**Benefício.** Sair da conversa passa a funcionar na primeira tentativa — é o gesto mais repetido do dia de um atendente.

**Implementação.** Trocar w-8 h-8 por w-11 h-11 (ou manter o ícone em 20px e usar min-w-[44px] min-h-[44px]) em ChatPanelHeader.tsx:199.

**Referência.** WCAG 2.2 SC 2.5.8 Target Size (Minimum, 24px) / Apple HIG 44pt / Material 48dp

<a id="a52"></a>

#### 52. Pegar o próximo da fila (TalkX/Talk Me) não aparece no celular quando nenhuma conversa está aberta

`Não existe` · **Impacto alto** · **Esforço Pequeno** · ONDA 1

**O que é.** O botão que mostra quantos estão esperando na fila e permite puxar o próximo atendimento fica numa faixa que só é desenhada quando NÃO é celular. No celular, com nenhuma conversa aberta — exatamente o estado de quem está pronto para atender — esse botão simplesmente não existe. O atendente no celular não vê a fila nem consegue puxar o próximo.

**Como está hoje.** A faixa com o botão de fila no estado vazio está condicionada a não-celular; dentro de uma conversa aberta o botão aparece nas duas larguras.

**Evidência.** `src/components/inbox/RealtimeInboxView.tsx:516-527 (!isMobile && talkMeEnabled && faixa h-[58px] com TalkMeHeaderButton 'talk-me-button-empty'); compare com :420-429, onde o mesmo botão aparece sem condição de celular`

**Como fica na prática.** No celular, com a lista de conversas aberta e nada selecionado, aparece no topo um botão 'Fila · 7 aguardando'; ao tocar, abre a próxima conversa da fila.

**Benefício.** O atendente consegue puxar atendimento da fila pelo telefone — o que hoje obriga a voltar ao computador e atrasa o SLA.

**Implementação.** Remover o !isMobile da condição em RealtimeInboxView.tsx:516 e ajustar a faixa (h-[58px], px-3) para o espaço do celular, ou mover o botão para o cabeçalho da lista em ConversationListSidebar.

**Referência.** Nielsen — Heuristic #7: Flexibility and efficiency of use

<a id="a54"></a>

#### 54. Telas fora da casca (SLA, histórico de SLA) mostram o menu lateral de 256px no celular e não têm saída

`Inconsistência` · **Impacto alto** · **Esforço Pequeno** · ONDA 1

**O que é.** As telas de SLA e de histórico de SLA vivem em endereços próprios e não passam pela casca do celular: desaparecem o cabeçalho e a barra inferior, e no lugar entra o menu lateral de 256 pixels feito para computador, que no celular ocupa um terço da largura e aperta o relatório. Nenhuma das duas tem seta de Voltar: o usuário de celular fica dependendo do botão do navegador — que no app instalado não existe. As telas de detalhe de fila e de comparação de filas, por outro lado, já têm o Voltar e não sofrem desse beco sem saída.

**Como está hoje.** A casca com cabeçalho e barra inferior é montada apenas pela tela raiz. As páginas de SLA e histórico de SLA montam a sidebar de desktop e não têm nenhum botão de voltar; detalhe de fila e comparação de filas já têm o seu.

**Evidência.** `src/routes/AppRoutes.tsx:97 (só a rota '/' monta Index → AppShell) e :113-160 (queue, queues/comparison, sla, sla/history, admin como rotas irmãs); src/components/layout/AppShell.tsx:93-105 (MobileShell só dentro do AppShell); src/pages/SLADashboard.tsx:21-22 (flex h-screen + Sidebar de desktop, sem PageHeader) e src/pages/SLAHistory.tsx:26-27 (mesmo padrão); já resolvidos: src/pages/QueueDetails.tsx:102 (showBack) e src/components/queues/QueuesComparisonDashboard.tsx:116-120 (botão Voltar)`

**Como fica na prática.** Abrindo o painel de SLA pelo celular, o relatório usa a largura inteira e o cabeçalho traz a seta de Voltar — em vez de um menu lateral de computador comendo um terço da tela e nenhuma saída.

**Benefício.** O usuário de celular não perde a navegação nem a largura útil ao abrir relatório de SLA; menos chamados de 'travei na tela de SLA'.

**Implementação.** Ajuste pequeno (resolve o beco sem saída): em SLADashboard.tsx e SLAHistory.tsx esconder a Sidebar quando useIsMobile() e acrescentar PageHeader com showBack onBack={() => navigate('/')}. Ajuste maior (opcional): envolver essas rotas num layout compartilhado que monte MobileShell no celular.

**Nota do verificador.** O problema é MAIOR do que o descrito e a tela citada como exemplo de saída está errada. Confirmei que só a rota '/' monta o Index/AppShell (AppRoutes.tsx:97) e que as rotas de fila, comparação, SLA, histórico e admin são irmãs (:113-160), sem MobileShell (AppShell.tsx:93-105). Mas, abrindo as páginas: SLADashboard.tsx:21-22 e SLAHistory.tsx:26-27 renderizam a Sidebar de DESKTOP (256px) dentro de um flex h-screen — num celular isso come um terço da tela — e nenhuma das duas tem cabeçalho com Voltar (busca por 'showBack'/'PageHeader' nesses arquivos voltou vazia). Já QueuesComparison NÃO é um beco sem saída: QueuesComparisonDashboard.tsx:116-120 tem botão Voltar para '/'. QueueDetails.tsx:102 também tem (showBack). Impacto sobe para alto, esforço cai para P nas duas telas de SLA.

<a id="a43"></a>

#### 43. O gesto de arrastar da borda briga com o gesto nativo de voltar do celular

`Quebrado hoje` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** O app escuta o arrasto a partir dos 20 pixels da borda esquerda para voltar de tela — a MESMA faixa onde o iOS e o Android disparam o próprio 'voltar' do navegador. Como o app escuta de um jeito que não permite cancelar o gesto do sistema, os dois acontecem: o app volta uma tela e o navegador volta outra. O usuário arrasta uma vez e pula duas telas, ou cai fora do app.

**Como está hoje.** Os escutadores de toque são registrados no documento inteiro em modo que proíbe cancelar o gesto padrão, com faixa de borda de 20px nas duas laterais, e o histórico do app também reage ao voltar nativo.

**Evidência.** `src/hooks/ui/useSwipeNavigation.ts:153-155 (addEventListener com { passive: true }) e :85 (clientX <= edgeWidth); src/components/layout/AppShell.tsx:76-84 (edgeWidth: 20, threshold: 60, enabled: isMobile); src/hooks/system/useNavigationHistory.ts:268 (tratador de popstate) e :412-414 (goBack usa replace)`

**Como fica na prática.** Arrastar da borda esquerda volta exatamente uma tela. Se o sistema já cuida disso, o app não repete o movimento.

**Benefício.** Um arrasto = uma tela. Acaba o 'o app pulou duas telas' e a saída acidental do app no meio do atendimento.

**Implementação.** Duas saídas: (a) desligar o gesto quando o navegador já oferece o gesto nativo e confiar no popstate de useNavigationHistory.ts:268, ou (b) registrar touchstart/touchmove com passive: false em useSwipeNavigation.ts:153-154 e chamar preventDefault ao detectar a borda, somando touch-action: pan-y na faixa. Precisa de teste em iOS Safari e Chrome Android.

**Referência.** Apple HIG — Gestures: system gestures take precedence

<a id="a46"></a>

#### 46. Com uma conversa aberta, tocar 'Chat' na barra inferior não faz nada

`Quebrado hoje` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** No celular, abrir uma conversa é 'entrar numa tela', mas a área continua sendo a mesma ('Chat'). Tocar no ícone Chat na barra de baixo — o reflexo natural de quem quer voltar para a lista — não faz nada, porque o app entende que você já está em Chat. O usuário fica dependendo exclusivamente da setinha de 32px no topo.

**Como está hoje.** O toque na barra inferior chama a troca de área; quando a área pedida é a atual, a navegação é descartada e a conversa selecionada não é limpa.

**Evidência.** `src/components/mobile/MobileShell.tsx:111-115 (onChange chama setCurrentView(id)); src/pages/Index.tsx:46-49 (setCurrentView → rawNavigateTo); src/hooks/system/useNavigationHistory.ts:390-391 (if (currentViewId === viewId) return;); src/components/inbox/RealtimeInboxView.tsx:409 (a lista some e o painel da conversa ocupa a tela enquanto selectedContactId existe)`

**Como fica na prática.** Com uma conversa aberta, tocar em 'Chat' na barra inferior fecha a conversa e mostra a lista de conversas — como no WhatsApp, Gmail e qualquer app de lista/detalhe.

**Benefício.** Mais um caminho óbvio de saída da conversa, com o polegar, sem mirar num alvo pequeno no topo da tela.

**Implementação.** Expor um evento ou callback de 'reset da área atual' (ex.: disparar 'zapp:nav-reset' com o id) e, na inbox, ouvir e chamar inbox.setSelectedContactId(null); em MobileShell.tsx:111, quando id === currentView, disparar esse evento em vez de ignorar o toque.

**Referência.** Material Design — Bottom navigation: tapping the active destination returns to its root

<a id="a51"></a>

#### 51. No celular não dá para filtrar conversas por fila, status ou tipo de contato

`Não existe` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** O painel de filtros da lista de conversas — escolher fila, mostrar todos, tipo de contato, filtros salvos — é renderizado só quando NÃO é celular. No celular sobram apenas os chips de status. Um supervisor ou atendente de fila específica não consegue, pelo telefone, limitar a lista à sua fila: ele vê tudo ou o que o filtro padrão deixou. Esse é um dos recortes de trabalho mais usados no dia.

**Como está hoje.** O bloco InboxFilters está dentro de uma condição de não-celular; os chips de status (StatusChips) aparecem nos dois.

**Evidência.** `src/components/inbox/ConversationListSidebar.tsx:400-414 (!isMobile && <InboxFilters ... selectedQueueId onQueueChange showAll selectedContactType savedFilters />); src/components/inbox/ConversationListSidebar.tsx:388-395 (StatusChips sem condição)`

**Como fica na prática.** No celular, um botão 'Filtros' ao lado da busca abre uma folha de baixo para cima com Fila, Tipo de contato e 'Mostrar todos'; aplicado, mostra um selo com a quantidade de filtros ativos.

**Benefício.** Quem atende por fila consegue trabalhar do celular sem pedir um computador; paridade de função no fluxo central do produto.

**Implementação.** Reaproveitar InboxFilters dentro de um Sheet (side='bottom') acionado por um botão no cabeçalho mobile da lista, passando os mesmos props de inboxFilters já disponíveis em ConversationListSidebar.tsx:402-411.

**Referência.** Material Design — Bottom sheets for filters on compact screens

<a id="a56"></a>

#### 56. A altura do teclado virtual é medida e nunca usada — o campo de digitar pode ficar coberto

`Não existe` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** O app mede quanto o teclado do celular ocupa, mas só usa isso para esconder a barra inferior e o botão flutuante. A medida em pixels é calculada e descartada. Como a altura do app é travada na altura da tela e não encolhe quando o teclado sobe, no iOS o campo de digitar mensagem e o botão de enviar podem terminar embaixo do teclado — e o usuário tem que fechar o teclado para ver o que escreveu.

**Como está hoje.** A altura do teclado é devolvida pelo hook, mas o único consumidor usa apenas o sinalizador de aberto/fechado; a casca é fixada em 100dvh com overflow escondido, e o viewport da página não pede redimensionamento com o teclado.

**Evidência.** `src/hooks/ui/useKeyboardHeight.ts:20 e :34 (calcula e retorna keyboardHeight); src/components/mobile/MobileShell.tsx:44 (const { isKeyboardOpen } = useKeyboardHeight() — único consumidor; keyboardHeight não é lido em nenhum arquivo de src/); src/components/layout/AppShell.tsx:87 (h-[100dvh] max-h-[100dvh] overflow-hidden); index.html:5 (viewport sem interactive-widget); src/components/inbox/chat/ChatInputArea.tsx:277 (só safe-area-bottom)`

**Como fica na prática.** Ao tocar no campo de mensagem, a conversa sobe junto com o teclado e o campo com o botão de enviar fica sempre logo acima das teclas, como no WhatsApp.

**Benefício.** Escrever mensagem no celular deixa de exigir fechar e abrir o teclado; ganho direto no tempo de resposta ao cliente.

**Implementação.** Aplicar a altura medida como padding-bottom/translate no container da conversa (ou publicá-la como variável CSS --kb-h no elemento raiz a partir de um provider) e declarar <meta name="viewport" ... interactive-widget=resizes-content> em index.html:5. Precisa de verificação real em iOS Safari.

**Referência.** Apple HIG — Keyboards / CSS viewport interactive-widget

<a id="a41"></a>

#### 41. A proteção de notch e indicador de home é desligada acima de 767px (tablet e celular deitado)

`Quebrado hoje` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** As regras que afastam o conteúdo do notch e do indicador de home só existem dentro de uma condição de 'tela até 767 pixels'. Num iPad, ou num celular grande virado na horizontal, essas classes deixam de fazer efeito — e são exatamente os casos em que a área de segurança fica nas laterais e embaixo. Painéis, gavetas e campos de envio que dependem dessas classes passam a colar no limite físico da tela.

**Como está hoje.** As duas classes de área segura estão declaradas apenas dentro de @media (max-width: 767px); oito componentes as usam, inclusive campos de envio e gavetas.

**Evidência.** `src/styles/utilities.css:73-75 (safe-area-top/safe-area-bottom dentro do @media max-width 767px, que fecha em :82); usadas em src/components/mobile/MobileHeader.tsx:76, src/components/ui/mobile-components.tsx:31, src/components/inbox/chat/ChatInputArea.tsx:277, src/components/team-chat/TeamChatInputArea.tsx:114, src/components/mobile/MobileDrawerMenu.tsx:313`

**Como fica na prática.** Num iPad, o campo de digitar mensagem fica alguns milímetros acima do indicador de home, em vez de encostar nele e disputar o toque com o gesto do sistema.

**Benefício.** Mesma proteção em iPad e celular deitado; fim do conflito entre o botão de enviar e o gesto de home nesses aparelhos.

**Implementação.** Mover as declarações .safe-area-top/.safe-area-bottom para fora do @media em src/styles/utilities.css:73-75 (env() já devolve 0 em quem não tem notch).

**Referência.** Apple HIG — Safe areas

<a id="a47"></a>

#### 47. A barra inferior cobre 4 áreas de 56 — nas outras 52 ela fica sem nada aceso

`Melhoria` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** A barra de baixo tem cinco botões: Chat, Equipe, Email, Contatos e 'Mais'. Todas as outras áreas (Tarefas, Catálogo, Relatórios, Filas, TalkX, Configurações, Admin…) só existem dentro da gaveta do 'Mais'. E quando o usuário está em uma dessas áreas, nenhum botão da barra fica aceso — a barra parece desligada e o usuário perde a noção de onde está.

**Como está hoje.** A lista de botões da barra é fixa em cinco; o destaque só acontece quando o id do botão é igual à área atual, e o botão 'Mais' nunca corresponde a uma área.

**Evidência.** `src/components/mobile/MobileShell.tsx:22-28 (mobileNavItems com 5 itens, um deles 'more') e :110 (activeId={currentView}); src/components/ui/mobile-components.tsx:39 (isActive = item.id === activeId); src/pages/ViewRouter.tsx:46-103 (catálogo de ~56 views)`

**Como fica na prática.** Estando em Tarefas, o botão 'Mais' da barra inferior aparece aceso com o rótulo 'Tarefas' embaixo (ou um ponto indicando 'você está em uma área do Mais'), em vez de a barra inteira ficar apagada.

**Benefício.** O usuário sempre sabe onde está no celular; a barra deixa de parecer quebrada nas áreas mais administrativas.

**Implementação.** Em MobileShell, calcular se currentView está fora dos 4 ids fixos; nesse caso passar activeId='more' para o BottomNavigation e usar o rótulo de NavigationService.getViewLabel(currentView) no item 'Mais' (o mesmo serviço já usado em MobileHeader.tsx:64).

**Referência.** Nielsen — Heuristic #1: Visibility of system status

<a id="a48"></a>

#### 48. No primeiro instante o celular desenha o layout de desktop e depois pula

`Quebrado hoje` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** A detecção de 'é celular?' começa sem resposta e, enquanto isso, o app responde 'não é celular'. O primeiro desenho da tela no celular sai com o menu lateral de 256 pixels do desktop, sem cabeçalho nem barra inferior; no instante seguinte tudo troca. Dá um salto visível na abertura do app e em qualquer recarregamento.

**Como está hoje.** O hook inicia o estado como indefinido e o converte para falso na leitura, então o primeiro render de todo celular é o ramo de desktop.

**Evidência.** `src/hooks/ui/use-mobile.tsx:6 (useState<boolean|undefined>(undefined)), :8-16 (medição só no efeito) e :18 (return !!isMobile); consumido em src/components/layout/AppShell.tsx:59, :93 e :108`

**Como fica na prática.** Abrir o app no celular já mostra o cabeçalho e a barra inferior do celular na primeira pintura, sem o menu lateral aparecendo e desaparecendo.

**Benefício.** Abertura sem tremida, impressão de app nativo e menos toque perdido no meio segundo em que os controles mudam de lugar.

**Implementação.** Inicializar o estado em use-mobile.tsx:6 com a medida real (window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`).matches) protegida por typeof window !== 'undefined', mantendo o listener para mudanças de tamanho.

**Referência.** Nielsen — Heuristic #4: Consistency and standards

<a id="a50"></a>

#### 50. Os controles rápidos do menu lateral têm 36x36 — pequenos para dedo em tablet

`Quebrado hoje` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** Na base do menu lateral ficam os atalhos de proteção de tela, notificações, volume de alertas, volume de mídia e tema, todos com 36 por 36 pixels, mais o botão de acessibilidade. Como o tablet usa esse mesmo menu, no iPad esses seis alvos de 36px ficam colados a um gap de 4px — errar o volume e desligar as notificações por engano é fácil. Alguns botões do app já têm regra de aumento para toque; esses não.

**Como está hoje.** Os quatro toggles da linha de controles e o alternador de tema estão fixos em 36x36 com gap de 4px, sem a regra de ampliação para toque que outros botões do mesmo arquivo usam.

**Evidência.** `src/components/layout/Sidebar.tsx:252-254 e :257 (className="w-[36px] h-[36px]"), :259 (tema 36x36) e :251 (gap-1); compare com src/components/layout/Sidebar.tsx:114 e src/components/layout/SidebarBackButton.tsx:32, que aplicam [@media(pointer:coarse)]:min-w-[44px]`

**Como fica na prática.** Num iPad, os ícones de som, notificação e tema ficam mais espaçados e com área de toque de 44px, sem mudar o visual no desktop com mouse.

**Benefício.** Em tablet, menos mudanças acidentais de volume e de notificação — erros que hoje custam atendimento perdido por não ouvir o alerta.

**Implementação.** Acrescentar [@media(pointer:coarse)]:min-w-[44px] [@media(pointer:coarse)]:min-h-[44px] aos controles em Sidebar.tsx:252-259 e em AccessibilitySettings (Sidebar.tsx:271); os comentários de conta de largura em :255-256 e :264-269 precisam ser revistos para a quebra em duas linhas no toque.

**Referência.** WCAG 2.2 SC 2.5.8 Target Size (Minimum)

<a id="a53"></a>

#### 53. 'Abrir conversa em janela' aparece no celular, onde os controles de janela não fazem nada

`Quebrado hoje` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** O menu da conversa oferece abrir o chat numa janela separada ('Abrir em popup'). Essa tela tem botões de fechar, maximizar e minimizar que dependem de redimensionar e mover a janela — coisas que navegador de celular ignora. No telefone, o item abre uma aba nova e, dentro dela, maximizar e minimizar não fazem absolutamente nada; o 'fechar' também pode não funcionar. O usuário fica numa tela que parece travada.

**Como está hoje.** A opção de abrir em janela é oferecida sem distinguir celular; a tela resultante só oferece saída por comandos de janela.

**Evidência.** `src/components/inbox/chat/ChatPanelHeader.tsx:295-297 (DropdownMenuItem chamando openChatPopup, sem condição de isMobile, que o arquivo já usa em :198); src/lib/popupManager.ts:29-38 (window.open com width/height/left/top); src/pages/ChatPopup.tsx:200 (handleClose = window.close()) e :202-222 (window.resizeTo / window.moveTo)`

**Como fica na prática.** No celular, o item 'Abrir em popup' não aparece no menu da conversa; no desktop continua igual.

**Benefício.** Uma opção menos que leva o usuário de celular a um beco sem saída no meio do atendimento.

**Implementação.** Esconder o item com o isMobile já disponível em ChatPanelHeader.tsx:295 e, como rede de segurança, dar à tela ChatPopup um botão 'Voltar ao app' que navegue para /?view=inbox quando window.close() não tiver efeito.

**Referência.** Nielsen — Heuristic #3: User control and freedom

<a id="a44"></a>

#### 44. O gesto de borda não é desligado dentro de carrossel, diálogo ou painel aberto

`Quebrado hoje` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** O gesto de voltar fica ligado o tempo todo, em qualquer tela, sem saber o que está aberto na frente. No detalhe de produto, por exemplo, as fotos trocam arrastando o dedo e o limite é menor (40 pixels) do que o do gesto de voltar — e no celular esse painel ocupa a largura inteira, então quem arrasta começando perto da borda troca a foto E volta de tela ao mesmo tempo. Mesmo problema com painéis e diálogos em tela cheia: arrastar dentro deles navega o fundo.

**Como está hoje.** O hook registra os toques no documento, sem checar diálogo/painel aberto nem elemento de origem do toque; o carrossel de fotos do produto ocupa a largura toda no celular.

**Evidência.** `src/hooks/ui/useSwipeNavigation.ts:80-96 (touchstart só verifica clientX e canGoBack) e :153-155 (registro no document); src/components/catalog/ProductDetailDialog.tsx:149-155 (limite de 40px), :160-163 (handlers na imagem) e :358 (abaixo de 768px o invólucro é Drawer de largura total)`

**Como fica na prática.** Arrastar sobre a foto do produto só troca a foto. O gesto de voltar fica em espera enquanto o detalhe do produto está aberto.

**Benefício.** Gestos internos (fotos, listas com ação, zoom) passam a funcionar sem jogar o usuário para outra tela.

**Implementação.** No AppShell, desligar (enabled: false) o gesto quando houver overlay aberto — ler um contexto de modal ou checar document.querySelector('[data-state="open"][role="dialog"]'); e em useSwipeNavigation.ts:80 ignorar touchstart cujo alvo esteja dentro de um elemento marcado com data-no-edge-swipe.

**Referência.** Material Design — Gestures: avoid conflicting swipe targets

<a id="a49"></a>

#### 49. Tablet é tratado como desktop: iPad em pé recebe o menu lateral de 256px

`Inconsistência` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** Existe um único corte de tamanho: abaixo de 768 pixels é celular, de 768 para cima é desktop. Um iPad em pé mede exatamente 768 pixels — ou seja, cai no desktop. Ele recebe o menu lateral de 256 pixels (um terço da largura), sem barra inferior e sem cabeçalho mobile, e todos os controles ficam no tamanho pensado para mouse. Não há nenhum layout intermediário pensado para tablet em nenhum lugar do código.

**Como está hoje.** Um único ponto de corte em 768px decide entre a casca mobile e a casca desktop; não há hook, breakpoint ou variante de tablet em nenhum arquivo.

**Evidência.** `src/hooks/ui/use-mobile.tsx:3 (MOBILE_BREAKPOINT = 768) e :11 (innerWidth < 768); src/components/layout/AppShell.tsx:93 e :108 (só dois ramos); src/styles/tokens.css:307-308 (--sidebar-w: 256px / recolhido 64px); tailwind.config.ts:8-15 (screens só no container, 2xl); busca por 'tablet' em src/hooks, src/components/layout e src/components/mobile sem resultado`

**Como fica na prática.** Num iPad em pé, o menu lateral abre recolhido (só ícones, 64px) e a área de conversas ganha a largura inteira; em paisagem o menu volta expandido. O conteúdo deixa de ficar apertado em um terço da tela.

**Benefício.** O tablet, que é o aparelho de balcão/supervisão, passa a mostrar conversa e lista com espaço útil em vez de um terço gasto em menu.

**Implementação.** Sem reescrever o shell: adicionar um hook de tablet (768–1023 + pointer:coarse) e usá-lo para (a) iniciar o menu lateral recolhido via useSidebarCollapse (a largura recolhida já existe em tokens.css:308) e (b) ligar os mínimos de toque. O layout de duas colunas da inbox já funciona nessa faixa.

**Referência.** Material Design — Responsive layout grid: medium (600–839dp) window class

<a id="a57"></a>

#### 57. Telas de carregamento e erro usam altura fixa de tela, não a altura visível do celular

`Melhoria` · **Impacto baixo** · **Esforço Pequeno** · ONDA 4

**O que é.** As telas de 'carregando' e de erro de rota medem a altura pela tela inteira, não pela parte realmente visível do celular. Com a barra de endereço do navegador móvel aparecendo e desaparecendo, o conteúdo centralizado fica deslocado para baixo e aparece um pedaço de rolagem onde não deveria haver nenhuma. A casca principal já faz isso certo; essas telas ficaram para trás.

**Como está hoje.** A casca principal e o menu lateral usam a altura visível dinâmica, mas o carregamento de rota, o erro de rota, o carregamento inicial e o popup de chat usam só a altura fixa da tela.

**Evidência.** `src/components/layout/AppShell.tsx:87 (h-screen ... h-[100dvh], correto) e src/components/layout/Sidebar.tsx:102 (supports-[height:100dvh]); a corrigir: src/routes/AppRoutes.tsx:33 (h-screen), src/routes/AppRoutes.tsx:67 (min-h-screen), src/pages/Index.tsx:155 (h-screen), src/pages/ChatPopup.tsx:227 (h-screen)`

**Como fica na prática.** A tela de 'carregando' aparece centralizada de verdade no celular, sem a rolagem fantasma de uns 50 pixels enquanto a barra de endereço do navegador se recolhe.

**Benefício.** Abertura e telas de erro parecem nativas no celular, sem pulo nem rolagem indevida.

**Implementação.** Trocar h-screen/min-h-screen por h-[100dvh]/min-h-[100dvh] (ou a variante com supports-[height:100dvh], como já feito em Sidebar.tsx:102) nesses quatro pontos.

<a id="a55"></a>

#### 55. Puxar para atualizar existe só na lista de conversas

`Melhoria` · **Impacto baixo** · **Esforço Médio** · ONDA 4

**O que é.** O gesto de arrastar para baixo para recarregar está ligado apenas na lista de conversas, e só quando nenhuma conversa está aberta. Em Contatos, Tarefas, Catálogo e Relatórios o usuário de celular não tem como forçar uma atualização: sobra sair da área e voltar, ou recarregar a página pelo navegador — que no app instalado nem está visível.

**Como está hoje.** O hook de puxar-para-atualizar é instanciado em um único lugar, com desativação explícita fora do celular e com conversa aberta.

**Evidência.** `src/components/inbox/RealtimeInboxView.tsx:188 (usePullToRefresh com disabled: !isMobile || !!inbox.selectedContactId); src/hooks/ui/usePullToRefresh.ts:9-49; nenhum outro consumidor de usePullToRefresh em src/ fora do barril src/hooks/ui/index.ts:23`

**Como fica na prática.** Em Contatos no celular, arrastar a lista para baixo mostra o mesmo indicador circular da inbox e recarrega os contatos.

**Benefício.** O usuário atualiza qualquer lista com o gesto que já conhece, em vez de achar que o dado está errado ou travado.

**Implementação.** Reaproveitar usePullToRefresh + MobilePullToRefreshIndicator nos containers de rolagem das listas principais (ContactsView, TasksModule, catálogo), ligando no refetch do react-query de cada uma; o ViewContainer já é o dono da rolagem e pode receber os handlers (containerRef/handleTouchStart/Move/End expostos em usePullToRefresh.ts:51-55).

**Referência.** Material Design — Pull to refresh

---

## Modais, sheets, drawers e sobreposicoes

17 achados · 6 de impacto alto.

<a id="a58"></a>

#### 58. Esc fecha a janela E volta de tela ao mesmo tempo (sobreposições feitas à mão)

`Quebrado hoje` · **Impacto alto** · **Esforço Pequeno** · ONDA 1

**O que é.** O app tem uma regra global: apertar Esc volta para a tela anterior, a menos que haja uma janela aberta. Essa checagem só reconhece as janelas construídas com o componente padrão do projeto. Três sobreposições importantes foram feitas à mão e não são reconhecidas: o assistente de voz, a ficha completa do contato e o preview de arquivo do chat interno. Nelas, um único Esc faz duas coisas: fecha a janela e ainda joga o operador para a tela anterior. O painel de ferramentas de IA do chat, ao contrário do que foi relatado, já está protegido.

**Como está hoje.** A checagem procura `[data-state="open"][role="dialog"]` (src/hooks/ui/useKeyboardNavigation.ts:28) e `data-state` só existe nas janelas do Radix. VoiceSearchOverlay.tsx:118 declara só `role="dialog"` e tem handler próprio de Esc em window (VoiceSearchOverlay.tsx:85, com preventDefault mas sem stopPropagation — e a guarda global não checa defaultPrevented). TeamFileUploader.tsx:130 declara só `role="dialog"` e o Esc dele está em document (TeamFileUploader.tsx:98). ContactDetailPanel.tsx:507 declara só `role="dialog"` e NÃO tem Esc próprio; é fechado por useContactsViewState.ts:79 em captura, sem preventDefault. O ToolPanel (ToolPanel.tsx:87) está fora do problema: ToolPanel.tsx:39 chama `event.stopPropagation()` no Esc.

**Evidência.** `src/hooks/ui/useKeyboardNavigation.ts:28; src/components/voice/VoiceSearchOverlay.tsx:118; src/components/voice/VoiceSearchOverlay.tsx:85; src/components/contacts/ContactDetailPanel.tsx:507; src/components/contacts/useContactsViewState.ts:79; src/components/team-chat/TeamFileUploader.tsx:130; src/components/team-chat/TeamFileUploader.tsx:98; src/components/inbox/ai-tools/ToolPanel.tsx:39 (stopPropagation — protegido); src/pages/Index.tsx:75 (a guarda está ligada no shell)`

**Como fica na prática.** O operador abre a ficha completa de um contato na lista de Contatos, aperta Esc para voltar à lista e cai no Dashboard (ou na última tela visitada), perdendo o filtro e a posição de rolagem da lista. O esperado: o primeiro Esc fecha só a ficha e devolve a lista exatamente como estava; um segundo Esc, aí sim, volta de tela.

**Benefício.** O Esc volta a ser previsível: fecha uma camada por vez. Elimina a perda de contexto (filtro, rolagem, seleção) que hoje acontece sem aviso na ficha de contato, no assistente de voz e no preview de arquivo.

**Implementação.** Trocar a checagem de useKeyboardNavigation.ts:28 por uma função única exportada (ex.: `existeCamadaAberta()`) que aceite `[role="dialog"], [role="alertdialog"], [data-camada-aberta]`, e marcar as 3 sobreposições manuais com `data-camada-aberta`. Alternativa de menor diff: fazer useKeyboardNavigation respeitar `e.defaultPrevented` (padrão já usado em useContactsViewState.ts:79) e acrescentar preventDefault em TeamFileUploader.tsx:98 e em useContactsViewState.ts:79 (VoiceSearchOverlay.tsx:85 já tem).

**Referência.** Nielsen — heurística 3 (controle e liberdade do usuário); WAI-ARIA Authoring Practices, padrão Dialog (Esc fecha o diálogo de topo)

**Nota do verificador.** Abri os 5 arquivos. A guarda em useKeyboardNavigation.ts:28 existe e procura exatamente `[data-state="open"][role="dialog"]`. Das 4 sobreposições citadas, só 3 sofrem o efeito duplo: VoiceSearchOverlay (listener próprio em window, sem stopPropagation — os dois handlers de window disparam), TeamFileUploader (listener em document, sem stopPropagation — document fica abaixo de window na subida do evento) e ContactDetailPanel. REFUTEI a parte do ToolPanel: o Esc dele chama `event.stopPropagation()` (ToolPanel.tsx:39) num handler React, que interrompe o evento nativo no contêiner raiz antes de chegar a window — logo a navegação NÃO é atingida. Também corrigi o mecanismo no ContactDetailPanel: ele não tem handler de Esc nenhum (grep por 'Escape' no arquivo retornou 0 ocorrências); quem fecha a ficha é useContactsViewState.ts:79, em fase de captura, e sem preventDefault — então a guarda de useKeyboardNavigation roda depois e troca a tela.

<a id="a59"></a>

#### 59. A guarda do Esc não reconhece diálogos de confirmação (alertdialog)

`Quebrado hoje` · **Impacto alto** · **Esforço Pequeno** · ONDA 1

**O que é.** Os avisos de confirmação do tipo "tem certeza que quer excluir?" usam um papel diferente dos modais comuns. A regra global do Esc não considera esse papel, então apertar Esc num aviso de confirmação cancela o aviso e, no mesmo toque, troca a tela. O próprio projeto já corrigiu isso em um lugar (Contatos) e esqueceu no resto do app.

**Como está hoje.** useKeyboardNavigation.ts:28 procura só `[data-state="open"][role="dialog"]`. O código de Contatos usa a versão correta, com os dois papéis: `document.querySelector('[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]')` (src/components/contacts/useContactsViewState.ts:76). 65 arquivos usam AlertDialogContent em src, todos sujeitos ao problema fora de Contatos. Agrava: com um aviso de confirmação aberto o foco fica num botão (Cancelar), não num campo de texto, então a exceção `!isInput` de useKeyboardNavigation.ts:19 não protege.

**Evidência.** `src/hooks/ui/useKeyboardNavigation.ts:28; src/hooks/ui/useKeyboardNavigation.ts:19; src/components/contacts/useContactsViewState.ts:76; src/components/ui/alert-dialog.tsx:28; src/components/contacts/ContactDialogs.tsx:193 (um dos 65 usos)`

**Como fica na prática.** No Talk X o operador clica em "Excluir campanha", aparece o aviso de confirmação, ele desiste e aperta Esc. O aviso fecha corretamente, mas a tela do Talk X também sai e ele cai na tela anterior — parece que algo foi executado quando nada foi.

**Benefício.** Cancelar uma confirmação deixa de ter efeito colateral de navegação. Menos insegurança ao usar Esc em ações destrutivas.

**Implementação.** Mesma função compartilhada do achado anterior: incluir `[role="alertdialog"][data-state="open"]` no seletor de useKeyboardNavigation.ts:28. Fix de 1 linha + teste cobrindo Esc com AlertDialog aberto.

**Referência.** WAI-ARIA Authoring Practices, padrão Alert Dialog

<a id="a62"></a>

#### 62. Arrastar da borda no celular troca de tela mesmo com painel aberto

`Quebrado hoje` · **Impacto alto** · **Esforço Pequeno** · ONDA 1

**O que é.** No celular existe o gesto de arrastar da borda esquerda para voltar de tela, como no iPhone. Esse gesto não verifica se há um painel, janela ou bottom sheet aberto. Com um painel lateral aberto cobrindo três quartos da tela, o gesto na borda troca a tela que está atrás, e o painel aberto fica órfão ou desaparece junto.

**Como está hoje.** O gesto escuta touchstart/touchmove/touchend no documento inteiro (src/hooks/ui/useSwipeNavigation.ts:153-155) e dispara onSwipeBack sem checar camadas abertas (useSwipeNavigation.ts:85 e :147). O shell liga o gesto só com a condição de ser celular: `enabled: isMobile` (src/components/layout/AppShell.tsx:81, na chamada iniciada em :76). Não há nenhuma menção a diálogo, sheet ou drawer no arquivo do gesto.

**Evidência.** `src/hooks/ui/useSwipeNavigation.ts:85; src/hooks/ui/useSwipeNavigation.ts:147; src/hooks/ui/useSwipeNavigation.ts:153; src/components/layout/AppShell.tsx:76; src/components/layout/AppShell.tsx:81`

**Como fica na prática.** No celular, o operador abre o painel de detalhe de uma tarefa (que no mobile sobe de baixo, WorkItemSheet.tsx:202), tenta arrastar o painel para o lado e acerta a borda esquerda: o app volta para a tela anterior em vez de simplesmente fechar o painel.

**Benefício.** O gesto de voltar deixa de atropelar painéis abertos no celular — onde o gesto é mais usado e o erro mais custoso.

**Implementação.** Em AppShell.tsx:81 compor o `enabled` com a checagem de camada aberta (a mesma função dos achados 1 e 2), ou abortar dentro de handleTouchStart (useSwipeNavigation.ts:88) quando existir camada aberta. 2 a 5 linhas.

**Referência.** Apple HIG — Gestures: gestos do sistema não devem competir com a camada modal em primeiro plano

<a id="a60"></a>

#### 60. Cadastro de contato perde o formulário inteiro no Esc ou clique no fundo

`Quebrado hoje` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** O cadastro e a edição de contato acontecem dentro de uma janela com um formulário longo: nome, sobrenome, apelido, empresa, telefone, e-mail, CEP, endereço com autocompletar, número, bairro, cidade e estado. Essa janela fecha no Esc e no clique no fundo escuro, sem nenhuma pergunta, e tudo que foi digitado desaparece. Não existe rascunho.

**Como está hoje.** A janela usa o fechamento cru: `<Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>` (src/components/contacts/ContactDialogs.tsx:73) e um DialogContent sem nenhuma proteção (ContactDialogs.tsx:99-120). O formulário dentro dela tem 14 campos (src/components/contacts/ContactForm.tsx:223 a :436). O mesmo problema no modo edição (ContactDialogs.tsx:124-125).

**Evidência.** `src/components/contacts/ContactDialogs.tsx:73; src/components/contacts/ContactDialogs.tsx:99; src/components/contacts/ContactDialogs.tsx:124; src/components/contacts/ContactForm.tsx:223; src/components/contacts/ContactForm.tsx:436; src/components/catalog/SendProductDialog.tsx:398 (padrão correto); src/components/catalog/SendProductDialog.tsx:462`

**Como fica na prática.** O atendente digita 10 campos de um cliente novo, erra o clique e acerta a área escura ao redor da janela. Tudo apaga, sem pergunta. Com a correção: aparece "Descartar o cadastro não salvo?" com "Continuar editando" / "Descartar", exatamente como já acontece ao fechar o envio de produto.

**Benefício.** Nenhum cadastro de cliente é perdido por um clique errado. Reduz retrabalho do atendente e cadastros abandonados pela metade.

**Implementação.** Copiar o padrão que já existe no repo: um `requestOpenChange`/`tentarFechar()` que abre um AlertDialog de confirmação quando o formulário está alterado — ver src/components/catalog/SendProductDialog.tsx:398, :462 e o AlertDialog em :777-791, e src/components/tasks/shared/WorkItemSheet.tsx:193-196 e :210-237. O estado "alterado" sai de comparar `newContact`/`editingContact` com os valores iniciais em ContactDialogs.tsx.

**Referência.** Nielsen — heurística 5 (prevenção de erros); Material Design, Dialogs: confirmar antes de descartar entrada do usuário

<a id="a61"></a>

#### 61. Proteção de fechamento existe, mas só em 5 arquivos dos 173 com modal

`Não existe` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** O projeto já sabe fazer a coisa certa: há modais que perguntam antes de descartar e devolvem o foco. Só que isso foi feito à mão, caso a caso, e hoje existe em pouquíssimos lugares. A grande maioria dos modais do app usa o componente cru, sem proteção nenhuma. Não existe um componente "modal com formulário" que entregue esse comportamento de graça.

**Como está hoje.** 173 arquivos usam DialogContent em src. As 9 ocorrências de onEscapeKeyDown/onInteractOutside/onPointerDownOutside estão em 5 arquivos, e só 3 fluxos têm proteção real de descarte: NewTaskDialog.tsx:249-251, WorkItemSheet.tsx:210 e :220, e SendProductDialog via requestOpenChange (SendProductDialog.tsx:462 → requestClose em :398 → AlertDialog em :777-791). SendProductDialog.tsx:759/771 usa Esc para voltar de passo, e InboxSavedFiltersMenu.tsx:175 é anti-fechamento de popover — nenhum dos dois é guarda de rascunho. O primitivo src/components/ui/dialog.tsx não oferece prop alguma de confirmação (assinatura em dialog.tsx:51-65; DialogContent em :67-87).

**Evidência.** `src/components/ui/dialog.tsx:51; src/components/ui/dialog.tsx:70; src/components/catalog/SendProductDialog.tsx:759; src/components/catalog/SendProductDialog.tsx:398; src/components/tasks/shared/NewTaskDialog.tsx:249; src/components/tasks/shared/WorkItemSheet.tsx:210; src/components/inbox/InboxSavedFiltersMenu.tsx:175; src/features/talk-me/TalkMeView.tsx:513`

**Como fica na prática.** Hoje cada tela nova repete (ou esquece) 30 linhas de proteção. Com um `FormDialog` no kit, o desenvolvedor passa `dirty={temAlteracoes}` e a janela já pergunta antes de fechar, em todo o app, com o mesmo texto e os mesmos botões ("Continuar editando" / "Descartar").

**Benefício.** Comportamento igual em todas as janelas com formulário, sem depender de cada desenvolvedor lembrar. Menos código repetido e menos chance de uma tela nova nascer com o bug.

**Implementação.** Criar src/components/ui/form-dialog.tsx encapsulando Dialog + DialogContent com props `dirty`, `confirmTitle`, `confirmDescription`, montando o AlertDialog de confirmação internamente (extrair do bloco já escrito em SendProductDialog.tsx:777-791 + requestClose em :398). Migrar primeiro os modais de formulário de Contatos, Admin e Conexões; não tocar nos modais só de leitura.

**Referência.** Apple HIG — Modality: evitar descartar conteúdo do usuário sem confirmação

**Nota do verificador.** O achado se sustenta, mas os números estavam errados e corrigi para o que medi: 173 arquivos (não 169) usam DialogContent em src; e as 9 proteções estão concentradas em 5 arquivos (não 9 arquivos). Grep por onEscapeKeyDown|onInteractOutside|onPointerDownOutside retornou exatamente as linhas citadas — SendProductDialog 759 e 771, NewTaskDialog 249-251, WorkItemSheet 210 e 220, InboxSavedFiltersMenu 175, TalkMeView 513 — mais um comentário em SendProductDialog.tsx:410. Abri cada uma: duas delas NÃO são proteção de descarte (SendProductDialog.tsx:759/771 usa o Esc para voltar um passo, e InboxSavedFiltersMenu.tsx:175 impede o popover de cair por baixo de um diálogo). Então a proteção de descarte de verdade está em 3 arquivos só: NewTaskDialog, WorkItemSheet e, via requestOpenChange, SendProductDialog. E dialog.tsx realmente não oferece prop de confirmação (DialogContentProps em dialog.tsx:51-65).

<a id="a66"></a>

#### 66. Modal não tem endereço: recarregar a página perde onde o operador estava

`Não existe` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** Quase nenhuma janela do app aparece no endereço do navegador. Se o operador recarrega a página, perde a sessão de rede, ou quer mandar o link de "esse contato aqui, nessa aba" para um colega, a janela simplesmente não volta. O app já sabe fazer isso em dois lugares (o assistente de campanha do Talk X e o detalhe de ligação da Telefonia), mas o mecanismo central aceita apenas três parâmetros na lista branca.

**Como está hoje.** A escrita de parâmetros extras na URL existe e funciona (`setViewParam(view, replace, entryId, extraParams)` em src/hooks/system/useNavigationHistory.ts:166-174), mas a lista de parâmetros aceitos por navigateToView tem só 3 entradas: emailContact, emailTo, cid (useNavigationHistory.ts:199-203) — nada para identificar modal aberto. Quem precisou, fez à mão fora do mecanismo: `url.searchParams.set('campaign'/'screen')` em src/components/talkx/TalkXView.tsx:318-319 e estado inicial lido da URL em TalkXView.tsx:118; `?call` na Telefonia via setFilter em src/components/calls/TelefoniaView.tsx:159 e :270.

**Evidência.** `src/hooks/system/useNavigationHistory.ts:166; src/hooks/system/useNavigationHistory.ts:199; src/components/talkx/TalkXView.tsx:118; src/components/talkx/TalkXView.tsx:318; src/components/calls/TelefoniaView.tsx:159`

**Como fica na prática.** O supervisor quer mostrar ao agente a ficha de um contato específico: hoje precisa dizer "vá em Contatos, busque o nome, clique no cartão". Com endereço, manda `/?view=contacts&contact=<id>` e o colega abre direto na ficha. Recarregar a página também passa a trazer a janela de volta.

**Benefício.** Links compartilháveis para telas de detalhe, recarregar sem perder o lugar e botão Voltar do navegador fechando a janela em vez de trocar a tela.

**Implementação.** Estender NAV_PARAM_SANITIZERS (useNavigationHistory.ts:199) com um par genérico (ex.: `modal` + `modalId`, saneados como slug e UUID) e, nas telas de maior tráfego, ler o parâmetro no mount para abrir a janela — exatamente o que TalkXView.tsx:118 faz com parseTalkXRoute. Priorizar: ficha do contato (ContactDetailPanel), detalhe de produto (ProductDetailDialog), detalhe de tarefa (WorkItemSheet).

**Referência.** Nielsen — heurística 6 (reconhecer em vez de lembrar); padrão de rotas modais (modal routing)

<a id="a63"></a>

#### 63. Painel inferior (bottom sheet) sem botão de fechar e com alça que não funciona

`Quebrado hoje` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** O painel que sobe de baixo no celular não tem o "X" de fechar que todas as outras janelas do app têm. Só dá para fechar arrastando ou tocando no fundo escuro. E a alça cinza no topo, que parece ser para arrastar, é só decoração declarada como invisível para leitores de tela — não é o componente de arrasto da biblioteca, e quem usa teclado não tem como acioná-la.

**Como está hoje.** DrawerContent renderiza a alça como `<div className="mx-auto mt-4 h-2 w-[100px] ..." aria-hidden="true" />` (src/components/ui/drawer.tsx:55) e não inclui nenhum botão de fechar (drawer.tsx:40-60). O componente de arrasto oficial da lib (DrawerPrimitive.Handle) não é importado nem exportado em nenhum ponto do arquivo (exports em drawer.tsx:96-107). Em contraste, sheet.tsx:60 e dialog.tsx:79 sempre renderizam um botão "Fechar" com `sr-only`.

**Evidência.** `src/components/ui/drawer.tsx:55; src/components/ui/drawer.tsx:40; src/components/ui/drawer.tsx:96; src/components/ui/sheet.tsx:60; src/components/ui/dialog.tsx:79`

**Como fica na prática.** No celular, o operador abre o detalhe de um produto do catálogo (que vira painel de baixo), procura o X no canto e não encontra; tenta arrastar pela alça e, se o conteúdo estiver rolando, o arrasto não pega. Fica preso até tocar no fundo escuro, sem saber que isso fecha.

**Benefício.** Saída óbvia e consistente em todas as janelas do app, inclusive para quem usa teclado ou leitor de tela.

**Implementação.** Em src/components/ui/drawer.tsx:46-57: adicionar `<DrawerPrimitive.Handle />` no lugar da div decorativa da linha 55 e um `<DrawerClose>` com ícone X e `<span className="sr-only">Fechar</span>`, espelhando sheet.tsx:60-63. Afeta os 2 usos atuais (ProductDetailDialog.tsx:678, SendProductDialog.tsx:754), sem mudar chamadas.

**Referência.** Material Design 3 — Bottom sheets: drag handle acionável; WCAG 2.2 SC 2.1.1 (Teclado)

<a id="a65"></a>

#### 65. Painéis laterais com largura fixa estouram em telas estreitas

`Quebrado hoje` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** Dois painéis laterais do catálogo foram escritos com largura travada em pixels, sem limite relativo à tela. Em celulares estreitos o painel fica mais largo que a tela: o conteúdo é cortado e aparece rolagem lateral. Outros painéis do mesmo app já protegem contra isso.

**Como está hoje.** `className="w-[360px] sm:w-[420px] flex flex-col p-0"` em src/components/catalog/CatalogHelpSheet.tsx:140 e `className="w-[340px] sm:w-[380px] flex flex-col p-0"` em src/components/catalog/CatalogAdvancedFilters.tsx:69 — nenhum limite por viewport; e o teto da base `sm:max-w-sm` (src/components/ui/sheet.tsx:41) só entra a partir de 640px. Os painéis corretos usam teto relativo: `max-w-[90vw]` (src/components/talkx/kit/ServiceStatusSheet.tsx:93), `max-w-[85vw]` (src/components/talkx/segments/SegmentSideList.tsx:85), `w-[min(360px,92vw)]` (src/components/talkx/TalkXTemplateEditor.tsx:831).

**Evidência.** `src/components/catalog/CatalogHelpSheet.tsx:140; src/components/catalog/CatalogAdvancedFilters.tsx:69; src/components/ui/sheet.tsx:41; src/components/talkx/kit/ServiceStatusSheet.tsx:93; src/components/talkx/segments/SegmentSideList.tsx:85; src/components/talkx/TalkXTemplateEditor.tsx:831`

**Como fica na prática.** Num celular de 320px (iPhone SE), abrir "Filtros avançados" do catálogo cria um painel de 340px: o botão "Aplicar" na direita sai da tela e o operador precisa arrastar o painel para o lado para alcançá-lo.

**Benefício.** Botões de ação sempre alcançáveis no celular; fim da rolagem lateral nesses dois painéis.

**Implementação.** Trocar por `w-[min(340px,92vw)]` / `w-[min(360px,92vw)]` nas duas linhas citadas (ou acrescentar `max-w-[92vw]`). Diff de 2 linhas.

**Referência.** WCAG 2.2 SC 1.4.10 (Reflow — sem rolagem em dois eixos até 320 CSS px)

<a id="a70"></a>

#### 70. O painel de ferramentas de IA se declara modal, mas cobre só o chat

`Quebrado hoje` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** O painel de ferramentas de IA dentro da conversa é anunciado para leitores de tela como uma janela modal — ou seja, "nada mais existe enquanto isso está aberto". Mas na prática ele só escurece a área do chat: o menu lateral, o botão Voltar e a lista de conversas continuam clicáveis. O que o leitor de tela anuncia não corresponde ao que acontece com o mouse.

**Como está hoje.** O fundo escuro é `absolute inset-0 z-20` (preso ao container do chat, não à janela) e o painel é `absolute left-2 right-2 z-30` com `aria-modal="true"` (src/components/inbox/ai-tools/ToolPanel.tsx:80, :87-88, :97). O foco por Tab fica preso (ToolPanel.tsx:37-50), mas o clique do mouse fora do chat não. Para comparação, os overlays realmente modais usam `fixed inset-0 z-50` (src/components/ui/dialog.tsx:22) ou `fixed inset-0 z-50` na ficha de contato (ContactDetailPanel.tsx:496).

**Evidência.** `src/components/inbox/ai-tools/ToolPanel.tsx:80; src/components/inbox/ai-tools/ToolPanel.tsx:87; src/components/inbox/ai-tools/ToolPanel.tsx:97; src/components/inbox/ai-tools/ToolPanel.tsx:37; src/components/ui/dialog.tsx:22; src/components/contacts/ContactDetailPanel.tsx:496`

**Como fica na prática.** O agente abre "Resumir conversa", enquanto processa clica em outra conversa na lista à esquerda: o painel some ou passa a mostrar o resultado da conversa errada. Com a correção, ou o painel bloqueia de verdade a tela enquanto processa, ou deixa de se anunciar como modal e passa a ser um painel não modal que o agente sabe que pode abandonar.

**Benefício.** O que o app promete (nada mais clicável) passa a ser o que ele faz, inclusive para quem usa leitor de tela. Evita resultado de IA aplicado na conversa errada.

**Implementação.** Decidir uma das duas: (a) virar modal de verdade — trocar `absolute` por `fixed` e o z-index para a faixa dos modais em ToolPanel.tsx:80 e :97; ou (b) remover `aria-modal="true"` (ToolPanel.tsx:88) e manter o foco opcional, como já faz o painel não modal de tarefas (`data-nao-modal` em src/components/tasks/shared/WorkItemSheet.tsx:204).

**Referência.** WAI-ARIA — aria-modal deve refletir o bloqueio real da interação

<a id="a71"></a>

#### 71. Compositor de e-mail: Esc não fecha a caixinha

`Quebrado hoje` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** A janela de escrever e-mail é uma caixa flutuante no canto inferior direito, com rascunho salvo automaticamente. Ela não responde ao Esc de jeito nenhum: a tecla simplesmente não faz nada enquanto o operador digita. E se o foco estiver num botão da caixinha (minimizar, anexar), o Esc atinge a navegação do app e troca a tela inteira, levando o compositor junto sem avisar que o rascunho foi salvo.

**Como está hoje.** O compositor declara `role="dialog"` (src/components/gmail/EmailComposer.tsx:374) mas é um motion.div em portal sem `data-state` (:372-379, com `fixed bottom-20 right-2 z-50` em :379) — logo invisível para a guarda de useKeyboardNavigation.ts:28. Não há nenhum handler de Escape no arquivo: busca por Escape/keydown/onKeyDown em EmailComposer.tsx retornou vazio. Existe autosave de rascunho (estado em :132-133, efeito de salvamento a partir de :190) e um botão "Fechar e manter rascunho" (:398), mas nada ligado ao teclado. A troca de tela indevida só dispara fora de campo de texto, por causa da exceção `!isInput` em useKeyboardNavigation.ts:19.

**Evidência.** `src/components/gmail/EmailComposer.tsx:374; src/components/gmail/EmailComposer.tsx:379; src/components/gmail/EmailComposer.tsx:398; src/components/gmail/EmailComposer.tsx:132; src/hooks/ui/useKeyboardNavigation.ts:19; src/hooks/ui/useKeyboardNavigation.ts:28`

**Como fica na prática.** O operador termina de anexar um arquivo (foco num botão da caixinha), aperta Esc por reflexo para fechar o compositor e o app muda de tela. A caixa desaparece sem mensagem — e ele não sabe se o texto foi salvo como rascunho ou perdido.

**Benefício.** Esc fecha o compositor mantendo o rascunho, como o botão já faz, sem levar o operador para outra tela.

**Implementação.** Em EmailComposer.tsx: adicionar useEffect com listener de keydown que, no Escape, faça `e.preventDefault()` + `onClose()` (equivalente ao botão da linha 398) e marcar o motion.div da linha 373 com `data-camada-aberta` (ou `data-state="open"`) para a guarda global reconhecê-lo. ~8 linhas.

**Referência.** WAI-ARIA APG, padrão Dialog (Esc fecha); Nielsen — heurística 3 (controle do usuário)

**Nota do verificador.** Confirmei a lacuna principal: o compositor é um motion.div em portal com `role="dialog"` na linha 374 e sem `data-state` (EmailComposer.tsx:372-379), o botão "Fechar e manter rascunho" está na linha 398, o autosave de rascunho existe (draftDirty/draftStatus em :132-133, efeito de salvamento a partir de :190) e o grep por Escape/keydown/onKeyDown no arquivo voltou VAZIO — não há tecla de fechar. Corrigi a segunda metade do achado: o efeito colateral de troca de tela não acontece no cenário descrito. useKeyboardNavigation.ts:19 ignora o Esc quando o foco está em input/textarea/contenteditable — e é exatamente onde o operador está ao escrever o e-mail. A troca de tela só ocorre se o foco estiver num botão da caixinha. Rebaixei o impacto de alto para medio.

<a id="a74"></a>

#### 74. Menus e popovers continuam flutuando quando o item que os abriu sai da tela

`Melhoria` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** Menus e popovers ancorados em itens de listas longas (conversas, contatos, produtos) continuam visíveis quando o operador rola a lista e o item de origem desaparece. O menu fica solto na tela, apontando para nada, e a próxima ação pode ser aplicada no registro errado.

**Como está hoje.** A biblioteca oferece a opção `hideWhenDetached` para esconder o popover quando a âncora sai de vista. Busca por `hideWhenDetached` em todo o src não retorna nenhum resultado; só `collisionPadding` aparece, em 2 pontos (src/components/notifications/SoundVolumeControl.tsx:194 e src/components/inbox/MediaVolumeControl.tsx:165). O PopoverContent base não define nada a respeito (src/components/ui/popover.tsx:12-28), e há popovers explicitamente ancorados dentro de listas e áreas roláveis, como o menu de ações de mensagem (src/components/inbox/AdvancedMessageMenu.tsx:266) e os seletores de emoji/áudio (src/components/inbox/CustomEmojiPicker.tsx:30, src/components/inbox/AudioMemePicker.tsx:32).

**Evidência.** `src/components/ui/popover.tsx:12; src/components/ui/popover.tsx:17; src/components/notifications/SoundVolumeControl.tsx:194; src/components/inbox/AdvancedMessageMenu.tsx:266; src/components/inbox/CustomEmojiPicker.tsx:30; src/components/inbox/AudioMemePicker.tsx:32; busca por 'hideWhenDetached' em src retornou vazio`

**Como fica na prática.** O agente abre o menu "⋮" de uma mensagem, rola a conversa para conferir algo acima e o menu fica parado no meio da tela. Ele clica em "Encaminhar" achando que é da mensagem visível — e encaminha a que saiu de vista.

**Benefício.** Nenhuma ação é aplicada no registro errado por causa de um menu órfão; o menu desaparece junto com o item.

**Implementação.** Adicionar `hideWhenDetached` como padrão no PopoverContent base (src/components/ui/popover.tsx:17-20) e no equivalente do dropdown-menu.tsx; onde o comportamento atual for desejado (controles de volume em SoundVolumeControl.tsx:194 e MediaVolumeControl.tsx:165), passar `hideWhenDetached={false}` explicitamente.

**Referência.** Material Design 3 — Menus: fechar/ocultar quando a âncora deixa a viewport

<a id="a64"></a>

#### 64. O bottom sheet do celular existe, mas só duas telas usam — o resto empurra painel lateral de 75%

`Não existe` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** O projeto já construiu o painel que sobe de baixo, que é o formato natural no celular, mas ele é usado em apenas duas telas do catálogo. Todas as outras usam o painel lateral, que no celular ocupa três quartos da largura (ou uma largura fixa em pixels): fica apertado e deixa uma faixa confusa da tela anterior visível na borda.

**Como está hoje.** DrawerContent aparece só em src/components/catalog/ProductDetailDialog.tsx:678 e src/components/catalog/SendProductDialog.tsx:754. 19 arquivos usam `<SheetContent`. O padrão responsivo correto existe em um único lugar: `side={narrow ? 'bottom' : 'right'}` com `h-[90vh]` (src/components/tasks/shared/WorkItemSheet.tsx:202 e :205-209). A base do Sheet lateral é `w-3/4 ... sm:max-w-sm` (src/components/ui/sheet.tsx:39-41).

**Evidência.** `src/components/ui/drawer.tsx:40; src/components/catalog/ProductDetailDialog.tsx:678; src/components/catalog/SendProductDialog.tsx:754; src/components/tasks/shared/WorkItemSheet.tsx:202; src/components/ui/sheet.tsx:39; src/components/contacts/AdvancedCRMSearch.tsx:72`

**Como fica na prática.** Filtros avançados do catálogo no celular: hoje abre uma faixa lateral apertada, com parte da lista aparecendo na esquerda. Deveria subir de baixo ocupando ~90% da altura, como já faz o detalhe do produto na mesma tela e o painel de tarefa no Quadro.

**Benefício.** No celular os painéis passam a parecer parte do app, com área útil maior e gesto de fechar natural. Menos toques errados na borda.

**Implementação.** Adicionar ao SheetContent (src/components/ui/sheet.tsx:54-67) uma prop `responsive` que, com `useIsMobile()`, troque `side` para `bottom` e aplique `h-[90vh]` — generalizando o que WorkItemSheet.tsx:202-209 já faz. Depois migrar os sheets de filtro/ajuda: CatalogAdvancedFilters.tsx:69, CatalogHelpSheet.tsx:138, AdvancedCRMSearch.tsx:72.

**Referência.** Material Design 3 — escolha entre side sheet (telas largas) e bottom sheet (compactas)

**Nota do verificador.** Confirmei o núcleo: `<DrawerContent` aparece em exatamente 2 lugares (ProductDetailDialog.tsx:678 e SendProductDialog.tsx:754) e o padrão responsivo `side={narrow ? 'bottom' : 'right'}` existe em um único arquivo (WorkItemSheet.tsx:202). A base do Sheet lateral é `w-3/4 ... sm:max-w-sm` (sheet.tsx:39-41). Corrigi a contagem: 19 arquivos usam `<SheetContent`, não 21. Também corrigi o exemplo prático: no celular o painel de filtros do catálogo não é "faixa de 75%" — ele está travado em 340px (CatalogAdvancedFilters.tsx:69), que é o problema do achado seguinte; a base w-3/4 só vale nos sheets que não sobrescrevem a largura (ex.: AdvancedCRMSearch.tsx:72 usa w-72).

<a id="a67"></a>

#### 67. No celular o modal parece um cartão flutuante, não uma tela

`Melhoria` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** A janela padrão do app é um cartão centralizado com cantos arredondados e margem ao redor — ótimo no computador. No celular, esse mesmo cartão ocupa quase toda a tela mas continua com visual de cartão flutuante: a borda de fundo visível sugere que dá para tocar fora e voltar, e um formulário longo fica comprimido num retângulo com rolagem interna, em vez de ocupar a tela inteira como o operador espera.

**Como está hoje.** A base do DialogContent é um cartão centrado em todas as larguras: `fixed left-[50%] top-[50%] ... max-h-[calc(100dvh-2rem)] w-full ... sm:rounded-2xl` (src/components/ui/dialog.tsx:34) com `max-w-lg` por padrão (dialog.tsx:39 e :46). As variantes de tamanho são todas de largura (sm, default, lg, xl, full — dialog.tsx:37-43); não existe variante de tela cheia no celular. Só dois fluxos do catálogo trocam para painel de baixo no mobile (ProductDetailDialog.tsx:675-678, SendProductDialog.tsx:752-754).

**Evidência.** `src/components/ui/dialog.tsx:34; src/components/ui/dialog.tsx:37; src/components/ui/dialog.tsx:39; src/components/catalog/SendProductDialog.tsx:752; src/components/contacts/ContactDialogs.tsx:101`

**Como fica na prática.** Cadastrar contato no celular: hoje é um cartão com 14 campos rolando dentro de uma caixinha (max-h 90vh) e a tela de fundo aparecendo nas beiradas. Na versão de tela cheia, o formulário ocupa 100% da altura, com um cabeçalho fixo "Adicionar Contato" + seta de voltar e o botão "Adicionar" fixo no rodapé.

**Benefício.** Formulários longos no celular ganham área útil e deixam de parecer algo que fecha por acidente; o botão de ação fica sempre visível.

**Implementação.** Adicionar a dialogContentVariants (src/components/ui/dialog.tsx:33-49) uma variante `size: 'sheet-mobile'` com `inset-0 translate-x-0 translate-y-0 max-w-none max-h-none rounded-none sm:inset-auto sm:left-[50%] sm:top-[50%] ... sm:rounded-2xl`, e aplicá-la nos modais de formulário longo (começando por ContactDialogs.tsx:99 e :125).

**Referência.** Material Design 3 — Full-screen dialogs para entrada de dados complexa em telas compactas

<a id="a72"></a>

#### 72. Faixas de camada (z-index) sem padrão: cada sobreposição escolheu a sua

`Inconsistência` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** Cada tipo de sobreposição do app escolheu um número de camada por conta própria, variando de 20 a 10000. Sem uma escala combinada, é questão de tempo até uma janela nova aparecer atrás de outra, ou um aviso importante ficar escondido sob o fundo escurecido de um modal — bug difícil de reproduzir e que aparece só em produção.

**Como está hoje.** Valores encontrados: z-50 para overlay e conteúdo de dialog, sheet e drawer (src/components/ui/dialog.tsx:22 e :34; sheet.tsx:22; drawer.tsx:34); `z-[100]` no viewport de avisos (src/components/ui/toast.tsx:17); z-20/z-30 no painel de IA (src/components/inbox/ai-tools/ToolPanel.tsx:80 e :97); `z-[9999]` no assistente de voz (src/components/voice/VoiceSearchOverlay.tsx:118); `z-[9999]`/`z-[10000]` no modal de boas-vindas (src/components/onboarding/WelcomeModal.tsx:34 e :60); `z-index: 9999` inline no indicador do gesto de borda (src/hooks/ui/useSwipeNavigation.ts:50). Não há escala nomeada: `extend.zIndex` não existe em tailwind.config.ts.

**Evidência.** `src/components/ui/dialog.tsx:22; src/components/ui/toast.tsx:17; src/components/inbox/ai-tools/ToolPanel.tsx:80; src/components/voice/VoiceSearchOverlay.tsx:118; src/components/onboarding/WelcomeModal.tsx:60; src/hooks/ui/useSwipeNavigation.ts:50; tailwind.config.ts (busca por 'zIndex' retornou vazio)`

**Como fica na prática.** Um modal em z-50 com um aviso de erro em z-[100] funciona; mas o assistente de voz em z-[9999] cobre o aviso de erro, e o indicador do gesto de borda (também 9999) pode aparecer por cima de um modal aberto. Com a escala definida, cada categoria tem seu lugar e não há dúvida.

**Benefício.** Avisos e janelas sempre na ordem certa, e um lugar único para decidir quem fica na frente quando surgir uma sobreposição nova.

**Implementação.** Definir no tailwind.config.ts (extend.zIndex) uma escala nomeada — ex.: `painel: 20, modal: 50, aviso: 100, critico: 200` — e substituir os valores literais nos 6 pontos citados (o de useSwipeNavigation.ts:50 é CSS inline, troca por var ou classe).

**Referência.** Material Design 3 — Elevation tokens / layering

<a id="a73"></a>

#### 73. Botão Voltar da sidebar troca a tela sem perceber que há painel aberto

`Quebrado hoje` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** O botão de voltar no menu lateral não sabe se há um painel aberto. Nos casos em que o painel não bloqueia a tela toda — painel de tarefa não modal, painel de ferramentas de IA — o menu continua clicável e o Voltar troca a tela por baixo do painel, em vez de simplesmente fechá-lo.

**Como está hoje.** SidebarBackButton só decide se aparece ou não (`canGoBack`, src/components/layout/SidebarBackButton.tsx:16-21) e chama onGoBack direto (SidebarBackButton.tsx:27), sem nenhuma checagem de camada. O app tem painéis explicitamente não modais que deixam o menu acessível: `data-nao-modal` e clique fora que não fecha (src/components/tasks/shared/WorkItemSheet.tsx:204 e :229-232) e o painel de IA preso ao container do chat (src/components/inbox/ai-tools/ToolPanel.tsx:80). A proteção de edição pendente existe no painel (WorkItemSheet.tsx:193-196, :210, :232) mas não é consultada por este caminho de saída.

**Evidência.** `src/components/layout/SidebarBackButton.tsx:16; src/components/layout/SidebarBackButton.tsx:27; src/components/tasks/shared/WorkItemSheet.tsx:193; src/components/tasks/shared/WorkItemSheet.tsx:204; src/components/tasks/shared/WorkItemSheet.tsx:229; src/components/inbox/ai-tools/ToolPanel.tsx:80`

**Como fica na prática.** No Quadro de tarefas, o operador tem o painel de edição aberto com campos alterados, clica no Voltar do menu e o app troca de tela. A proteção de "alterações não salvas" que o painel tem para o Esc e o X não é acionada, e a edição vai embora.

**Benefício.** O Voltar fecha a camada aberta em vez de descartá-la, e a proteção de alterações não salvas passa a valer para todos os caminhos de saída, não só Esc e X.

**Implementação.** Expor pelo contexto do painel um `podeSair()` (reaproveitando `alteradoRef`/`pedirConfirmacao` de WorkItemSheet.tsx:193-196) e consultá-lo no onClick de SidebarBackButton.tsx:27 antes de chamar onGoBack; ou, mais simples, fechar a camada de topo em vez de navegar quando existir uma aberta.

**Referência.** Nielsen — heurística 5 (prevenção de erros); consistência entre todos os caminhos de saída

<a id="a69"></a>

#### 69. Janelas empilhadas sem sinal de camada: o zoom de imagem abre dentro do painel de produto

`Melhoria` · **Impacto baixo** · **Esforço Pequeno** · ONDA 4

**O que é.** No detalhe do produto é possível abrir a imagem ampliada, criando duas camadas sobrepostas. O fundo escurecido da camada de cima é MAIS CLARO que o da camada de baixo, o que inverte a leitura de profundidade: visualmente a imagem ampliada parece estar atrás do painel, não na frente. Fechar funciona (o X existe e o Esc fecha só a camada de cima), mas o operador não tem pista de quantas camadas estão abertas.

**Como está hoje.** O painel de produto renderiza um Dialog de zoom dentro do próprio conteúdo (src/components/catalog/ProductDetailDialog.tsx:235-241), e esse conteúdo é usado tanto no painel de baixo (DrawerContent em :678) quanto no painel lateral (SheetContent em :691). O fundo escuro da camada de cima é mais claro que o da de baixo: `bg-background/60 backdrop-blur-sm` no dialog (src/components/ui/dialog.tsx:22) contra `bg-background/80` no sheet (sheet.tsx:22) e no drawer (drawer.tsx:34). O X do zoom já existe por padrão (dialog.tsx:70 e :79).

**Evidência.** `src/components/catalog/ProductDetailDialog.tsx:235; src/components/catalog/ProductDetailDialog.tsx:678; src/components/catalog/ProductDetailDialog.tsx:691; src/components/ui/dialog.tsx:22; src/components/ui/dialog.tsx:79; src/components/ui/sheet.tsx:22; src/components/ui/drawer.tsx:34`

**Como fica na prática.** O vendedor abre o produto no celular, amplia a foto e vê a foto grande sobre um fundo mais claro que o do painel que está atrás — parece que a foto está "por baixo". Com a correção, a camada de cima escurece mais, e fica óbvio que ela é a que fecha primeiro.

**Benefício.** O operador entende qual camada está na frente e o que o Esc vai fechar — menos hesitação ao sair da foto ampliada.

**Implementação.** Subir a opacidade do overlay do diálogo de zoom (ex.: `<DialogOverlay className="bg-background/90">` ou um overlay próprio no DialogContent de ProductDetailDialog.tsx:236), para ficar mais escuro que o sheet/drawer de baixo. Médio prazo: padronizar no kit uma escala de opacidade de fundo por profundidade de camada, junto com o achado de z-index.

**Referência.** Material Design 3 — Elevation e scrim por camada; Nielsen — heurística 1 (visibilidade do estado do sistema)

**Nota do verificador.** O empilhamento é real: o Dialog de zoom é renderizado dentro do conteúdo do painel (ProductDetailDialog.tsx:235-241) e esse conteúdo é montado tanto no DrawerContent (:678) quanto no SheetContent (:691). Mas duas afirmações caem: (a) o diálogo de zoom JÁ tem o X — DialogContent tem showCloseButton=true por padrão (dialog.tsx:70 e :79-84) e o zoom não desliga; (b) o "vazamento" do Esc é especulação: diálogos Radix aninhados formam uma pilha de camadas dismissíveis e o Esc atinge só a de cima, e o achado não trouxe evidência de vazamento. O que sobra, e é real, é a hierarquia visual invertida: a camada de CIMA (dialog) usa fundo `bg-background/60` (dialog.tsx:22) enquanto a de BAIXO (sheet/drawer) usa `bg-background/80` (sheet.tsx:22, drawer.tsx:34) — o escurecimento diminui ao subir de camada. Rebaixei o impacto.

<a id="a68"></a>

#### 68. Devolver o foco ao fechar é feito à mão, caso a caso

`Inconsistência` · **Impacto baixo** · **Esforço Médio** · ONDA 4

**O que é.** Quando uma janela fecha, o teclado deveria voltar para o botão que a abriu. Na maioria dos casos a biblioteca já faz isso sozinha. Em alguns lugares, porém, ela falha (quando a tela que abriu a janela é desmontada junto) e o projeto resolveu à mão, cada um do seu jeito: hoje são 13 trechos espalhados, alguns devolvendo o foco a um botão específico e outros apenas desligando o retorno automático. Não existe um comportamento único no kit.

**Como está hoje.** O comentário no código afirma o problema: "o foco devolvido ao gatilho ao fechar ... o Radix nem sempre alcanca quando o pai desmonta o dialogo" (src/components/inbox/media-gallery/MediaPreviewDialog.tsx:47-49), com a correção manual em MediaPreviewDialog.tsx:97-104 e um segundo caminho em :70-78. onCloseAutoFocus aparece em 13 usos reais (ex.: command-palette.tsx:239, EmailChatInbox.tsx:334 e :342, KnowledgeBaseView.tsx:253 e :279, MobileDrawerMenu.tsx:164, ContactCompareDialog.tsx:65, WelcomeModal.tsx:47, InboxSavedFiltersMenu.tsx:287) — e SegmentSideList.tsx:87 usa o mesmo gancho para o efeito oposto (só impedir o retorno). O primitivo dialog.tsx não oferece nada para isso (dialog.tsx:51-65).

**Evidência.** `src/components/inbox/media-gallery/MediaPreviewDialog.tsx:47; src/components/inbox/media-gallery/MediaPreviewDialog.tsx:101; src/components/ui/command-palette.tsx:239; src/components/email/EmailChatInbox.tsx:334; src/components/knowledge/KnowledgeBaseView.tsx:253; src/components/talkx/segments/SegmentSideList.tsx:87; src/components/ui/dialog.tsx:51`

**Como fica na prática.** Em telas onde a lista por trás é remontada ao fechar o anexo, o agente abre o anexo com Enter, fecha com Esc e o cursor de teclado não volta para o anexo — precisa tabular de novo até a conversa.

**Benefício.** Navegação por teclado consistente em todo o app e um comportamento a menos para cada tela nova precisar lembrar.

**Implementação.** Mover a lógica de MediaPreviewDialog.tsx:97-104 (guardar document.activeElement no onOpenAutoFocus, devolver no onCloseAutoFocus) para dentro de DialogContent/SheetContent como comportamento padrão, com prop `restoreFocus={false}` para quem precisar de outro destino (ex.: SegmentSideList.tsx:87). Depois remover as cópias.

**Referência.** WCAG 2.2 SC 2.4.3 (Ordem de foco); WAI-ARIA APG, padrão Dialog (retorno de foco ao elemento invocador)

**Nota do verificador.** O comentário citado existe exatamente como descrito (MediaPreviewDialog.tsx:47-49), e a correção manual está em :97-104 (onOpenAutoFocus guarda o activeElement, onCloseAutoFocus devolve), mais um segundo caminho em handleOpenChange (:70-78). Mas corrigi dois pontos: (a) o grep por onCloseAutoFocus retorna 14 linhas, das quais uma é o próprio comentário — são 13 usos reais, e vários NÃO devolvem foco, apenas suprimem o retorno padrão (SegmentSideList.tsx:87 é só `e.preventDefault()`); (b) a consequência descrita está exagerada: o Radix já devolve o foco ao gatilho por padrão, e o próprio comentário diz que ele "nem sempre alcança" — quando o pai desmonta o diálogo. Logo o impacto real é pontual, não "nas janelas que não têm a gambiarra o foco volta para o início da página".

---

## Fluxos multi-etapas, wizards e trabalho inacabado

20 achados · 4 de impacto alto.

<a id="a76"></a>

#### 76. Campanha sem nome perde tudo em silêncio ao sair

`Quebrado hoje` · **Impacto alto** · **Esforço Pequeno** · ONDA 1

**O que é.** O salvamento automático do rascunho de campanha só funciona depois que a campanha tem nome. Quem abre "Nova campanha", escolhe segmentos, objetivo e conexão mas ainda não deu nome e sai da tela perde todas essas escolhas — e nada na tela avisa que nada foi guardado. Pior: enquanto não há nome, o aviso do rodapé mostra "Alterações não salvas" sem dizer que o nome é justamente o que está impedindo o salvamento.

**Como está hoje.** O efeito de salvamento automático marca a alteração como pendente e, logo em seguida, retorna sem agendar a gravação quando o nome está vazio; a gravação de última hora no desmonte tem a mesma condição.

**Evidência.** `src/components/talkx/useCampaignEditor.ts:1251-1252 (marca pendência e retorna com nome vazio), src/components/talkx/useCampaignEditor.ts:1293 (mesma condição no flush de saída), src/components/talkx/TalkXCampaignWizard.tsx:255 (aviso genérico "Alterações não salvas")`

**Como fica na prática.** Em vez de "Alterações não salvas", o rodapé diria "Dê um nome à campanha para salvar o rascunho automaticamente", com o campo Nome em destaque. E o diálogo de saída, nesse caso, ofereceria "Nomear e salvar" em vez de um "Salvar e sair" que falha.

**Benefício.** Acaba o caso mais comum de "sumiu tudo" no começo da criação de campanha, que é quando a pessoa ainda não decidiu o nome.

**Implementação.** Em TalkXCampaignWizard.tsx, derivar do hook um estado 'rascunho bloqueado por nome' (nome vazio + ed.autosaveIsDirty) e trocar o texto do rodapé (linha 255) e o corpo do AlertDialog de saída (linhas 280-296); opcionalmente gerar um nome provisório ("Campanha sem título — 06/12") quando a pessoa escolher "Salvar e sair".

**Referência.** Nielsen — heurística 1 (visibilidade do estado) e 9 (ajudar a reconhecer e recuperar de erros)

<a id="a75"></a>

#### 75. Sair do wizard de campanha pelo menu lateral não pergunta nada

`Quebrado hoje` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** O wizard de campanha do Talk X tem um aviso de "alterações não salvas" com as opções Salvar e sair / Descartar / Continuar editando. Esse aviso só aparece quando a pessoa usa a setinha de voltar do próprio wizard. Se ela clicar em qualquer item do menu lateral (Inbox, Contatos, Catálogo) ou usar o botão Voltar do navegador, a tela do wizard simplesmente desaparece sem nenhuma pergunta: o sistema tenta gravar o rascunho por conta própria, em silêncio, e a pessoa não sabe se o que digitou ficou salvo ou não.

**Como está hoje.** requestExit (que abre o diálogo) está ligado só ao botão Voltar do cabeçalho do wizard; a troca de view desmonta o componente e um efeito de limpeza tenta gravar o rascunho sem avisar ninguém. O aviso do navegador (beforeunload) existe, mas só vale para fechar a aba.

**Evidência.** `src/components/talkx/TalkXCampaignWizard.tsx:161 (requestExit), src/components/talkx/TalkXCampaignWizard.tsx:196 (único botão que chama), src/components/talkx/TalkXCampaignWizard.tsx:78-86 (beforeunload só para fechar a aba), src/components/talkx/useCampaignEditor.ts:1301 (gravação silenciosa no desmonte)`

**Como fica na prática.** Pessoa está no passo 2 escrevendo a mensagem, lembra de conferir um contato e clica em "Contatos" no menu. O certo: aparece o mesmo diálogo que já existe ("Você tem alterações não salvas" com Salvar e sair / Descartar / Continuar editando) antes de trocar de tela. Hoje a tela troca na hora e só um aviso discreto de "Rascunho salvo" existia no rodapé que ela já não vê mais.

**Benefício.** A pessoa deixa de perder (ou de duvidar que perdeu) o trabalho de uma campanha ao clicar no menu por engano — motivo clássico de campanha refeita do zero.

**Implementação.** O construtor de segmentos já resolve isso: ele registra uma guarda no pai via onGuardChange e o pai chama requestProceed antes de trocar (src/components/talkx/segments/TalkXSegmentBuilder.tsx:168-181; registro em src/components/talkx/TalkXSegments.tsx:424). Expor a mesma guarda do wizard para o TalkXView/AppShell e interceptar navigateToView/evento 'zapp:navigate' enquanto hasUnsavedChanges() (useCampaignEditor.ts:1282) for verdadeiro.

**Referência.** Nielsen — heurística 5 (prevenção de erro) e 1 (visibilidade do estado do sistema)

<a id="a80"></a>

#### 80. Fechar a tela do envio em massa não cancela o envio

`Quebrado hoje` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** No catálogo, ao enviar vários produtos de uma vez, aparece uma tela de progresso ("Enviando produto 3 de 8…"). Apertar Esc ou clicar fora fecha essa tela — mas o envio continua até o fim, mensagem por mensagem, para o contato. A pessoa acredita ter cancelado e o cliente recebe os produtos restantes. Também não existe nenhum botão de cancelar durante o envio.

**Como está hoje.** O diálogo de envio em massa usa o fechamento padrão em todas as etapas, inclusive na de progresso, e o laço de envio não consulta nenhuma marca de cancelamento.

**Evidência.** `src/components/catalog/CatalogBulkSendDialog.tsx:173-174 (onOpenChange={handleClose}, sem bloqueio de Esc/clique fora), src/components/catalog/CatalogBulkSendDialog.tsx:124-133 (fechar só limpa estado), src/components/catalog/CatalogBulkSendDialog.tsx:148-154 (laço sem checagem de aborto), src/components/catalog/CatalogBulkSendDialog.tsx:255-271 (etapa de progresso sem botão)`

**Como fica na prática.** Durante o envio, Esc e o clique fora ficariam sem efeito e a tela teria um botão "Parar envio", que interrompe antes do próximo produto e informa "3 de 8 enviados — 5 cancelados".

**Benefício.** Evita mensagens indesejadas no WhatsApp do cliente — risco direto de reclamação e de bloqueio do número.

**Implementação.** Em CatalogBulkSendDialog, bloquear onEscapeKeyDown/onPointerDownOutside no DialogContent quando step === 'sending' e adicionar uma marca de cancelamento (useRef) consultada a cada volta do laço em handleSendAll, com botão "Parar envio" na etapa de progresso.

**Referência.** Nielsen — heurística 3 (controle e liberdade do usuário)

<a id="a81"></a>

#### 81. Envio em massa dispara sem confirmação e termina sem resumo

`Não existe` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** No envio em massa do catálogo, o clique em "Enviar para <contato>" começa imediatamente a mandar todos os produtos selecionados — não há uma confirmação dizendo "você vai enviar 8 mensagens para João, confirmar?" nem janela para desfazer. No fim, a tela fecha sozinha e o único retorno é um aviso passageiro no canto; a tela de resultado existe prevista no código mas nunca é mostrada, e a contagem de falhas é calculada e jogada fora.

**Como está hoje.** A etapa 'done' está declarada no fluxo mas nenhuma parte da tela a renderiza; ao terminar, o diálogo é fechado. O número de falhas é guardado e nunca lido.

**Evidência.** `src/components/catalog/CatalogBulkSendDialog.tsx:104 (estado 'done' declarado e nunca renderizado), src/components/catalog/CatalogBulkSendDialog.tsx:106 (failCount sem nenhuma leitura no arquivo), src/components/catalog/CatalogBulkSendDialog.tsx:157-166 (toast e fechamento automático), src/components/catalog/ContactSelectionStep.tsx:311-320 (botão chama onSend direto)`

**Como fica na prática.** Ao confirmar, apareceria "Enviar 8 produtos para João Silva?" com Cancelar/Enviar; no fim, em vez de fechar, a tela mostraria "6 enviados · 1 parcial · 1 falha" com "Tentar novamente os que falharam" e "Fechar".

**Benefício.** A pessoa confere o destinatário antes de um envio que não tem volta e vê exatamente o que falhou, em vez de precisar conferir a conversa no WhatsApp.

**Implementação.** Usar a etapa 'done' já prevista: renderizar o resumo com sentCount/failCount em vez de chamar handleClose(false) ao fim de handleSendAll (CatalogBulkSendDialog.tsx:166), e inserir um AlertDialog de confirmação antes de setStep('sending') (linha 140).

**Referência.** Nielsen — heurística 5 (prevenção de erro) · confirmação para ações destrutivas/irreversíveis

<a id="a77"></a>

#### 77. Etapas à frente parecem clicáveis mas não fazem nada

`Quebrado hoje` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** A trilha de etapas do wizard (Público, Mensagem, Entrega, Revisão) é desenhada com quatro botões. Clicar numa etapa já concluída volta para ela, o que é ótimo. Mas clicar numa etapa à frente não produz efeito nenhum e nenhuma mensagem explica por quê — nada diz que aquela etapa está bloqueada nem qual é o pré-requisito. A pessoa clica duas, três vezes achando que a tela travou.

**Como está hoje.** O clique só executa quando a etapa é anterior à atual ou já concluída; etapas futuras ficam com a bolinha apagada, mas sem atributo de desabilitado, sem cursor diferente e sem explicação.

**Evidência.** `src/components/talkx/TalkXCampaignWizard.tsx:211 (onClick={() => (done || s.n < step) && requestStep(s.n)}), src/components/talkx/TalkXCampaignWizard.tsx:208-216 (botão sem disabled/aria-disabled), src/components/talkx/TalkXCampaignWizard.tsx:92-97 (teto maximumAllowedStep)`

**Como fica na prática.** No passo 1, a etapa "Entrega" ficaria visivelmente apagada com a dica "Conclua Público e Mensagem para liberar" ao passar o mouse ou ao focar pelo teclado; a etapa seguinte já liberada continuaria clicável normalmente.

**Benefício.** Elimina a sensação de interface travada e ensina qual é o pré-requisito, em vez de ignorar o clique.

**Implementação.** Calcular por etapa se ela está dentro de maximumAllowedStep (já existe em TalkXCampaignWizard.tsx:92-97), aplicar disabled/aria-disabled + opacidade e um Tooltip (já importado na linha 11) com o pré-requisito que falta (textos em STEPS, linhas 43-48).

**Referência.** WCAG 2.2 SC 4.1.2 (nome, função, estado) · Material Design — stepper com etapas desabilitadas

<a id="a82"></a>

#### 82. Voltar no envio em massa apaga o contato já escolhido

`Quebrado hoje` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** No envio em massa, depois de escolher o contato a pessoa pode clicar em Voltar para reler a lista de produtos. Quando avança de novo, a seleção de contato e a busca digitada foram apagadas: é preciso procurar o contato outra vez. Voltar uma etapa deveria preservar o que já foi preenchido na etapa seguinte.

**Como está hoje.** O botão que avança para a etapa de contato sempre limpa a seleção e a busca, inclusive quando é um retorno; a mesma limpeza já acontece ao fechar o diálogo.

**Evidência.** `src/components/catalog/CatalogBulkSendDialog.tsx:220 (setStep('selectContact') + resetContactSelection()), src/components/catalog/CatalogBulkSendDialog.tsx:249 (onBack={() => setStep('review')}), src/components/catalog/useSendProduct.ts:126-130 (reset zera contato e busca), src/components/catalog/CatalogBulkSendDialog.tsx:128 (reset já ocorre ao fechar)`

**Como fica na prática.** Pessoa escolhe "João Silva", volta para checar um preço, avança: o contato "João Silva" continua marcado e a busca digitada continua lá.

**Benefício.** Tira o retrabalho de reescolher contato só por ter conferido a lista — e remove o medo de clicar em Voltar.

**Implementação.** Remover resetContactSelection() da linha 220 de CatalogBulkSendDialog.tsx; o reset de abertura/fechamento já está garantido em handleClose (linha 128).

**Referência.** Nielsen — heurística 3 (controle e liberdade: desfazer sem punição)

<a id="a86"></a>

#### 86. Importar templates: sobrescrita em lote sem revisão explícita

`Melhoria` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** Na importação de templates, a opção "Sobrescrever" troca o conteúdo de um template que já existe — não tem volta. Ela é escolhida numa caixinha de seleção dentro da tabela (ou de uma vez, em "Sobrescrever todos") e o botão final diz apenas "Importar N templates", sem destacar quantos serão substituídos nem quais. Depois da importação a tela mostra um resumo (importados, pulados, erros), mas aí já não há como desfazer.

**Como está hoje.** A ação por linha vem de uma lista suspensa, há um atalho "Sobrescrever todos" no topo e o botão de importar não separa criações de sobrescritas; o rodapé de contagem fala em válidos/erro/conflitos. Existe tela de resultado ao final, sem opção de desfazer.

**Evidência.** `src/components/talkx/TalkXTemplateImportDialog.tsx:249-257 (seleção por linha), src/components/talkx/TalkXTemplateImportDialog.tsx:202-210 ("Sobrescrever todos"), src/components/talkx/TalkXTemplateImportDialog.tsx:268-270 (contagem), src/components/talkx/TalkXTemplateImportDialog.tsx:285-292 (botão final sem destaque de sobrescrita), src/components/talkx/TalkXTemplateImportDialog.tsx:176-186 (resumo final que já existe)`

**Como fica na prática.** O botão diria "Importar 38 · sobrescrever 4" e, ao clicar, um aviso listaria os 4 nomes que serão substituídos antes de confirmar.

**Benefício.** Reduz o risco de apagar o texto de templates em uso por uma escolha feita numa caixinha pequena ou pelo atalho "Sobrescrever todos".

**Implementação.** Contar as linhas com ação 'overwrite' usando conflictFor (TalkXTemplateImportDialog.tsx:100-103), refletir no rótulo do botão (linha 291) e inserir um AlertDialog de confirmação listando os nomes quando essa contagem for maior que zero.

**Referência.** Nielsen — heurística 5; confirmação proporcional ao dano

**Nota do verificador.** As três evidências conferem: seleção por linha em TalkXTemplateImportDialog.tsx:249-257, contagem em 268-270 e botão final "Importar N templates" sem destaque de sobrescrita em 285-292. Também existe o controle global "Sobrescrever todos" (202-210), que agrava o caso. Mas a afirmação de que não existe tela de resultado é falsa: há um estado de resultado renderizado em 176-186 ("Importação concluída — N importados · N pulados · N erros") com rodapé próprio em 296-302. Corrigido para refletir que falta apenas o destaque/confirmação da sobrescrita, não o passo de resultado.

<a id="a88"></a>

#### 88. Passo de playbook sem título é descartado em silêncio

`Quebrado hoje` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** No editor de playbooks do admin, cada passo tem título, descrição e dica. Ao salvar, todo passo sem título é jogado fora sem aviso — inclusive quando a descrição e a dica foram preenchidas. A pessoa salva, vê "Playbook atualizado" e só descobre depois que o passo 3 desapareceu com o texto que ela escreveu.

**Como está hoje.** O salvamento filtra os passos sem título e renumera o restante; não há validação visível nem aviso antes de gravar, e a mensagem de sucesso não menciona a perda.

**Evidência.** `src/components/admin/PlaybooksManager.tsx:153-155 (filtro silencioso), src/components/admin/PlaybooksManager.tsx:147 (só o nome do playbook é validado), src/components/admin/PlaybooksManager.tsx:173 (toast de sucesso), src/components/admin/PlaybooksManager.tsx:385 (campo de título sem indicação de obrigatório)`

**Como fica na prática.** Ao clicar em Salvar com um passo sem título, o campo ficaria marcado em vermelho com "Dê um título ao passo 3" e o salvamento esperaria — em vez de apagar o passo.

**Benefício.** Impede perda silenciosa de conteúdo escrito e a confusão de passos que "desaparecem" do playbook.

**Implementação.** Antes do bloco de save (PlaybooksManager.tsx:145-155), verificar passos com descrição ou dica preenchidas e título vazio: marcar o campo (linha 385) e abortar com mensagem; manter o filtro apenas para passos completamente vazios.

**Referência.** WCAG 2.2 SC 3.3.1 e 3.3.3 (identificação e sugestão de erro)

<a id="a90"></a>

#### 90. O checklist de configuração se fecha sozinho em 8 segundos

`Quebrado hoje` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** No painel inicial aparece o checklist "Configure sua conta" com os passos pendentes (perfil, WhatsApp, horário, mensagens, notificações, tema). Ele se recolhe sozinho depois de 8 segundos — e se a pessoa expandir de novo para ler a lista, ele volta a se recolher 8 segundos depois. Quem lê devagar nunca consegue manter a lista aberta.

**Como está hoje.** Um temporizador recolhe o checklist e é reiniciado a cada vez que ele é expandido, porque o próprio estado de expandido é dependência do efeito.

**Evidência.** `src/components/onboarding/OnboardingChecklist.tsx:24-28 (timer de 8000 ms com dependência no próprio estado de expandido), src/components/onboarding/OnboardingChecklist.tsx:97 (botão de expandir/recolher), src/components/onboarding/OnboardingChecklist.tsx:104 (lista só renderizada quando expandido)`

**Como fica na prática.** O recolhimento automático aconteceria no máximo uma vez, na primeira exibição; depois de a pessoa expandir manualmente, o checklist permanece aberto até ela recolher ou dispensar.

**Benefício.** A pessoa consegue ler e seguir a lista de configuração inicial, que é justamente o caminho para a conta funcionar.

**Implementação.** Disparar o temporizador uma única vez na montagem (dependência vazia em OnboardingChecklist.tsx:28) e cancelá-lo definitivamente quando o estado de expandido mudar por clique (linha 97).

**Referência.** WCAG 2.2 SC 2.2.1 (ajustável no tempo)

<a id="a91"></a>

#### 91. Dispensar o checklist é definitivo e não há como trazê-lo de volta

`Não existe` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** O X do checklist "Configure sua conta" o remove para sempre naquele navegador: não existe nenhum lugar no produto (ajuda, configurações, painel) que o traga de volta. Quem fecha por engano no primeiro dia perde o único roteiro de configuração inicial. A função de reexibir já está escrita no sistema, mas nenhuma tela a usa.

**Como está hoje.** O dispensar grava uma marca permanente no navegador; existe uma função de reset pronta no hook do checklist e nenhuma chamada a ela em tela.

**Evidência.** `src/components/onboarding/OnboardingChecklist.tsx:49-53 (grava a marca), src/components/onboarding/OnboardingChecklist.tsx:45 e 62 (leitura e ocultação permanente), src/hooks/ui/useOnboardingChecklist.ts:113-118 (reset existente), src/pages/Index.tsx:42 (único consumidor do hook, lê só isComplete/isDismissed)`

**Como fica na prática.** O X perguntaria "Esconder o checklist? Você pode reabrir em Configurações → Conta", e lá existiria "Mostrar checklist de configuração" — que apenas chama a função já pronta.

**Benefício.** Conta nova não fica sem roteiro de configuração por um clique no X — menos suporte em "não recebo mensagem" por conexão/horário não configurados.

**Implementação.** Expor um item em SettingsView que chame reset() de useOnboardingChecklist (src/hooks/ui/useOnboardingChecklist.ts:113-118) e ajustar o texto do botão de dispensar (OnboardingChecklist.tsx:98).

**Referência.** Nielsen — heurística 3 (saídas e retornos claramente marcados)

<a id="a79"></a>

#### 79. Botão Continuar bloqueado sem dizer o que falta (nas etapas 1 e 2)

`Quebrado hoje` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** Em cada etapa do wizard de campanha o botão Continuar fica desabilitado até todos os requisitos estarem atendidos, mas não há uma lista do que falta ao lado dele. Parte dos campos já avisa sozinha (nome curto, nenhum dia de envio marcado na etapa de Entrega), outros não: se a conexão de WhatsApp não foi escolhida ou se nenhum segmento/contato foi selecionado na etapa de Público, o botão simplesmente não responde e a pessoa precisa adivinhar.

**Como está hoje.** O botão usa um portão booleano por etapa, calculado em um único lugar sem nenhum texto associado. A etapa de Entrega tem aviso próprio para o dia de envio e a etapa de Revisão mostra as pendências num cartão; a etapa de Público não explica a conexão nem o público ausente.

**Evidência.** `src/components/talkx/TalkXCampaignWizard.tsx:266 (disabled={!ed.canProceed[step] || ed.saving}), src/components/talkx/useCampaignEditor.ts:973-993 (regras por etapa, sem texto), src/components/talkx/TalkXWizardDelivery.tsx:158 (aviso que JÁ existe para o dia de envio), src/components/talkx/TalkXWizardDelivery.tsx:548-553 (cartão de pendências da Revisão), src/components/talkx/TalkXCampaignWizard.tsx:399-401 (Select de conexão sem mensagem de pendência)`

**Como fica na prática.** Na etapa de Público, ao lado do Continuar apareceria "Falta: escolher a conexão de WhatsApp · selecionar ao menos 1 segmento", no mesmo estilo do cartão "Pendências antes de lançar" que a Revisão já mostra.

**Benefício.** Reduz o travamento no meio do cadastro — a pessoa resolve sozinha em segundos em vez de abrir chamado dizendo que "o botão não funciona".

**Implementação.** Transformar canProceed (useCampaignEditor.ts:973-993) em uma lista de motivos por etapa (código + frase) e renderizar as frases pendentes no rodapé fixo (TalkXCampaignWizard.tsx:240-271); o botão continua desabilitado. Reaproveitar o padrão de aviso inline já usado em TalkXWizardDelivery.tsx:158.

**Referência.** Nielsen — heurística 9 · WCAG 2.2 SC 3.3.1 (identificação de erro)

**Nota do verificador.** O botão com portão booleano confere (TalkXCampaignWizard.tsx:266) e as regras sem texto também (useCampaignEditor.ts:973-993). Mas o exemplo do dia de envio está errado: a etapa de Entrega JÁ mostra um erro inline "Escolha ao menos um dia de envio." com role="alert" (src/components/talkx/TalkXWizardDelivery.tsx:158). O cartão de pendências citado (TalkXWizardDelivery.tsx:548-553) existe e é da Revisão. Os casos realmente sem explicação são da etapa 1 (conexão de WhatsApp não escolhida — o Select na linha 400 não tem mensagem de erro própria; segmento/contatos não selecionados) e o limite/validade da etapa 2. Escopo menor que o descrito, impacto rebaixado de alto para medio.

<a id="a85"></a>

#### 85. Importar templates: clicar fora joga fora toda a revisão do arquivo

`Quebrado hoje` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** A importação de templates do Talk X mostra o arquivo lido em tabela, com o conflito de cada linha e a escolha (pular, sobrescrever, criar cópia) linha por linha. Um clique acidental fora da janela fecha tudo imediatamente, sem perguntar, e todas as escolhas feitas nas linhas são perdidas — é preciso selecionar o arquivo e revisar de novo. A tecla Esc, por outro lado, não faz nada, porque a janela não é a padrão do sistema.

**Como está hoje.** O fundo escuro fecha a janela no clique e não há tratamento de Esc em nenhum ponto do arquivo.

**Evidência.** `src/components/talkx/TalkXTemplateImportDialog.tsx:124 (onClick no fundo chama onClose), src/components/talkx/TalkXTemplateImportDialog.tsx:132 (X fecha direto), src/components/talkx/TalkXTemplateImportDialog.tsx:125 (janela caseira, não o Dialog do kit), busca por 'Escape'/'keydown'/'onKeyDown' nesse arquivo retorna vazio`

**Como fica na prática.** Com linhas já revisadas, o clique fora abriria "Descartar a importação? Você revisou 40 linhas." com Continuar revisando / Descartar; e Esc faria o mesmo, em vez de nada.

**Benefício.** Evita refazer a revisão de uma planilha inteira por um clique fora do lugar.

**Implementação.** Trocar a janela caseira (linhas 124-125) pelo Dialog do kit (que já trata Esc, foco e fundo) ou, no mínimo, condicionar o fechamento pelo fundo a um AlertDialog quando parsed !== null, e tratar Escape.

**Referência.** Nielsen — heurística 5 · WAI-ARIA Authoring Practices (modal: Esc fecha)

<a id="a89"></a>

#### 89. Editor de playbooks fecha sem perguntar e não deixa reordenar passos

`Não existe` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** O editor de playbooks abre como janela: dá para adicionar vários passos com título, descrição e dica. Se a pessoa clicar em Cancelar, apertar Esc ou clicar fora, tudo que ela digitou é perdido sem nenhuma pergunta. Remover um passo também é imediato, sem confirmar e sem desfazer — embora remover o playbook inteiro peça confirmação. E não existe forma de mudar a ordem dos passos: para inserir um passo no meio é preciso reescrever os seguintes.

**Como está hoje.** A janela usa o fechamento padrão sem guarda de conteúdo digitado; as operações disponíveis sobre passos são apenas adicionar, editar e remover.

**Evidência.** `src/components/admin/PlaybooksManager.tsx:350 (Dialog com onOpenChange direto), src/components/admin/PlaybooksManager.tsx:397 (Cancelar fecha direto), src/components/admin/PlaybooksManager.tsx:141-143 e 380 (remover passo sem confirmação), src/components/admin/PlaybooksManager.tsx:133-143 (não há mover/reordenar), src/components/admin/PlaybooksManager.tsx:328-347 (confirmação que existe para remover o playbook)`

**Como fica na prática.** Fechar com conteúdo digitado abriria "Descartar este playbook?"; cada passo teria setas para cima/baixo; remover um passo com texto pediria confirmação ou ofereceria "Desfazer" por alguns segundos.

**Benefício.** O time de operação deixa de perder playbooks inteiros por um Esc e consegue ajustar a ordem dos passos sem reescrever tudo.

**Implementação.** Guardar uma cópia dos valores ao abrir (openNew/openEdit, linhas 114-131), comparar para saber se há alteração e condicionar o fechamento a um AlertDialog; adicionar botões de mover (troca de posição no array, com a renumeração já usada em removeStep, linha 142).

**Referência.** Nielsen — heurísticas 3 e 5

<a id="a92"></a>

#### 92. Seguir um passo do checklist faz o próprio checklist desaparecer

`Quebrado hoje` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** Cada item do checklist tem um botão que leva à tela correspondente (Conexões, Configurações, Inbox). Mas o checklist só é exibido no painel inicial: ao clicar no botão, a pessoa é levada para a outra tela e o checklist desaparece da vista. Não há "voltar ao checklist", nem marca de "você estava no passo 2 de 6", nem retomada automática quando o passo é concluído.

**Como está hoje.** O checklist é renderizado apenas quando a view atual é o painel; o clique no passo só troca de view, sem registrar de onde a pessoa veio.

**Evidência.** `src/components/layout/AppShell.tsx:140 (condição showChecklist && currentView === 'dashboard'), src/components/layout/AppShell.tsx:141-143 (render do checklist), src/components/onboarding/OnboardingChecklist.tsx:55-57 (handleStepAction só navega), src/components/onboarding/checklistSteps.ts:21 e 39 (cada passo com sua rota)`

**Como fica na prática.** Ao abrir Conexões a partir do checklist, apareceria uma faixa no topo: "Configuração da conta — passo 2 de 6: Conecte seu WhatsApp · Voltar ao checklist"; ao concluir, ela mudaria para "Feito! Próximo: horário de atendimento".

**Benefício.** O onboarding deixa de se perder no primeiro clique: a pessoa percorre os 6 passos sem precisar lembrar de voltar ao painel.

**Implementação.** Guardar o passo de origem (estado do checklist ou parâmetro na navegação feita em OnboardingChecklist.tsx:56) e renderizar uma faixa fina de retomada no AppShell quando esse passo estiver aberto, com atalho de volta ao painel.

**Referência.** Nielsen — heurística 1; onboarding com retomada (progress preservation)

**Nota do verificador.** O achado está certo no conteúdo, mas a linha citada está deslocada: a condição `showChecklist && currentView === 'dashboard'` está em src/components/layout/AppShell.tsx:140 (o render do componente é 141-143). Confirmei o resto: handleStepAction (OnboardingChecklist.tsx:55-57) só chama onNavigate(step.actionRoute), e cada passo traz sua rota em checklistSteps.ts (ex.: 'agents' na linha 21, 'connections' na 39). Nada guarda o passo de origem nem oferece volta.

<a id="a93"></a>

#### 93. Fechar o tour de boas-vindas no primeiro passo encerra o tour para sempre

`Quebrado hoje` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** O tour guiado que apresenta a interface pode ser fechado pelo X a qualquer momento. Esse fechamento é tratado como "tour concluído": o sistema marca o onboarding como feito e o tour nunca mais aparece. Não existe nenhum lugar no produto para rever o tour depois. Recarregar a página no meio do tour tem o mesmo efeito, porque o progresso não é guardado em nenhum lugar.

**Como está hoje.** Fechar o tour chama a mesma conclusão que o fim do tour, que grava o onboarding como concluído; o passo atual vive apenas na memória da página e o início do tour é disparado de um único ponto, logo após o modal de boas-vindas.

**Evidência.** `src/components/onboarding/OnboardingTour.tsx:50-55 (endTour chama onComplete), src/components/onboarding/TourOverlay.tsx:272 (X chama endTour), src/pages/Index.tsx:192 (onComplete={completeOnboarding}), src/components/onboarding/OnboardingTour.tsx:40-42 (progresso só em memória), src/pages/Index.tsx:142 (único startTour do produto)`

**Como fica na prática.** O X perguntaria "Sair do tour? Você pode retomar em Ajuda → Ver o tour"; a central de ajuda teria "Rever o tour da interface", e reabrir a página ofereceria "Continuar o tour do passo 3".

**Benefício.** Quem fecha por engano não perde a apresentação do produto, e o tour volta a servir para treinar funcionários novos.

**Implementação.** Separar "fechar" de "concluir" no TourProvider (OnboardingTour.tsx:50-63: só o último passo chama onComplete), guardar o índice do passo no armazenamento local e expor um "Ver o tour" que chame startTour(DEFAULT_ONBOARDING_STEPS) na ajuda.

**Referência.** Nielsen — heurística 10 (ajuda e documentação acessível)

<a id="a78"></a>

#### 78. No celular a trilha de etapas vira só quatro bolinhas numeradas (mas o nome da etapa aparece na trilha de navegação)

`Não existe` · **Impacto baixo** · **Esforço Pequeno** · ONDA 4

**O que é.** Na largura de celular, o nome e a dica de cada etapa do wizard de campanha somem da trilha de bolinhas: sobram quatro círculos com números. O nome da etapa atual continua visível na linha de navegação acima do título ("Talk X › Campanhas › Nova campanha › Mensagem"), então a pessoa sabe onde está — mas em nenhum lugar a tela diz quantas etapas existem nem quantas faltam.

**Como está hoje.** O rótulo e a dica de cada etapa estão num elemento oculto abaixo de 768px; a etapa atual continua nomeada na trilha de navegação, que aparece em qualquer largura. Não existe nenhum texto com a posição e o total de etapas.

**Evidência.** `src/components/talkx/TalkXCampaignWizard.tsx:220 (span className="hidden md:block"), src/components/talkx/TalkXCampaignWizard.tsx:185-191 (trilha com o nome da etapa atual), src/components/talkx/kit/primitives.tsx:49 (trilha sem regra de ocultar no celular), src/components/talkx/TalkXCampaignWizard.tsx:43-48 (rótulos e dicas das 4 etapas)`

**Como fica na prática.** No celular, abaixo do título apareceria "Etapa 2 de 4 · Mensagem" em texto normal; a pessoa passa a saber que faltam duas etapas, não só em qual está.

**Benefício.** Quem usa no celular passa a saber quanto falta até o fim, reduzindo abandono no meio da criação da campanha.

**Implementação.** Adicionar no cabeçalho do wizard uma linha visível apenas em telas pequenas com `Etapa {step} de {STEPS.length} · {label}` a partir do mesmo array STEPS (TalkXCampaignWizard.tsx:43-48).

**Referência.** Material Design — mobile stepper (texto "Step X of Y")

**Nota do verificador.** A parte do 'hidden md:block' confere: TalkXCampaignWizard.tsx:220 esconde rótulo e dica abaixo de 768px, e STEPS está em 43-48. Mas a afirmação de que a pessoa 'não lê Mensagem' é falsa: logo acima, o wizard monta uma trilha de navegação com o nome da etapa atual (TalkXCampaignWizard.tsx:185-191, items = Talk X › Campanhas › Nova campanha › Mensagem) e esse componente não tem nenhuma regra de esconder no celular (src/components/talkx/kit/primitives.tsx:46-66). O que realmente falta é a posição e o total ("Etapa 2 de 4") — grep por 'de 4'/'Etapa' nesse arquivo não retorna nada. Impacto rebaixado de medio para baixo.

<a id="a83"></a>

#### 83. Os diálogos de envio do catálogo não dizem em que etapa a pessoa está

`Não existe` · **Impacto baixo** · **Esforço Pequeno** · ONDA 4

**O que é.** Tanto o envio de um produto quanto o envio em massa funcionam em duas telas dentro de uma janela (revisar/configurar e depois escolher contato), mas nenhuma das duas mostra em que etapa a pessoa está nem quantas faltam. O título muda ("Enviar 3 produtos" → "Selecionar Contato") e é só isso.

**Como está hoje.** Os cabeçalhos das duas etapas não trazem nenhum contador nem trilha de etapas.

**Evidência.** `src/components/catalog/CatalogBulkSendDialog.tsx:179-187 (cabeçalho da etapa 1), src/components/catalog/ContactSelectionStep.tsx:164-174 (cabeçalho da etapa 2), src/components/catalog/SendProductDialog.tsx:141 (fluxo de 2 etapas)`

**Como fica na prática.** No cabeçalho apareceria "Etapa 2 de 2 · Selecionar contato" com duas bolinhas, igual ao que o tour de boas-vindas já faz ("Passo 1 de 7", src/components/onboarding/TourOverlay.tsx:269).

**Benefício.** A pessoa sabe que falta apenas um passo e que enviar é o próximo clique, o que reduz abandono e cliques errados no fechar.

**Implementação.** Criar um indicador mínimo (texto + 2 pontos) em catalogShared e usá-lo nos cabeçalhos de SendProductDialog e CatalogBulkSendDialog, derivando do estado step existente (SendProductDialog.tsx:141 e CatalogBulkSendDialog.tsx:104).

**Referência.** Material Design — steppers; Nielsen heurística 1

<a id="a84"></a>

#### 84. Botão Enviar bloqueado durante a verificação, sem explicação

`Quebrado hoje` · **Impacto baixo** · **Esforço Pequeno** · ONDA 4

**O que é.** Na etapa de escolher contato (envio de produto e envio em massa), depois de marcar o contato o sistema verifica em segundo plano se há conexão de WhatsApp ativa e se o contato não está na lista de bloqueados. Enquanto essa verificação roda, o botão fica desabilitado mostrando "Enviar para João Silva" — sem nenhum texto dizendo que está verificando. Parece um botão quebrado.

**Como está hoje.** O rótulo do botão só muda para "Enviando..." quando o envio começou; o estado de verificação desabilita sem mensagem, e o selo "Pronto para enviar!" é ocultado justamente nesse intervalo.

**Evidência.** `src/components/catalog/ContactSelectionStep.tsx:313 (disabled inclui checkingSendReadiness), src/components/catalog/ContactSelectionStep.tsx:317-319 (rótulo não cobre esse estado), src/components/catalog/ContactSelectionStep.tsx:279 (selo escondido durante a verificação), src/components/catalog/ContactSelectionStep.tsx:291-299 (aviso só com motivo pronto)`

**Como fica na prática.** Logo após marcar o contato, o botão mostraria "Verificando conexão…" com o indicador girando e depois voltaria a "Enviar para João Silva".

**Benefício.** Um segundo de espera deixa de parecer defeito; menos cliques repetidos e menos chamados de "não envia".

**Implementação.** Incluir checkingSendReadiness no cálculo do rótulo do botão em ContactSelectionStep.tsx:317-319 (mesmo padrão já usado para isSending) e exibir o Loader2 nesse estado.

**Referência.** Nielsen — heurística 1 (visibilidade do estado do sistema)

<a id="a87"></a>

#### 87. O rascunho do envio de produto guarda pouco e por pouco tempo

`Melhoria` · **Impacto baixo** · **Esforço Pequeno** · ONDA 4

**O que é.** O envio de um produto do catálogo tem rascunho: se a pessoa escreveu uma mensagem personalizada e fechou a janela, ao reabrir aparece "Você tem um rascunho não enviado para este produto" com Restaurar/Descartar. O rascunho guarda a mensagem, o modelo e a variação escolhida — mas não guarda a seleção de fotos. Ele só é criado se a pessoa estiver no modo de edição com mensagem digitada, e vive apenas na aba atual: fechar o navegador apaga. O aviso também não diz de quando é o rascunho, embora essa informação seja gravada.

**Como está hoje.** A gravação do rascunho depende de estar editando com mensagem preenchida, inclui mensagem/modelo/modo/variação mas não as fotos, usa o armazenamento da sessão e a data gravada não é exibida em nenhum lugar.

**Evidência.** `src/components/catalog/SendProductDialog.tsx:146-155 (condição e gravação — inclui template, sendMode e selectedColorGroup), src/components/catalog/SendProductDialog.tsx:86-90 (sessionStorage), src/components/catalog/SendProductDialog.tsx:83 e 151 (savedAt gravado, sem leitura no arquivo), src/components/catalog/SendProductDialog.tsx:255 (selectedImages fora do rascunho), src/components/catalog/SendProductDialog.tsx:503-514 (aviso sem data)`

**Como fica na prática.** O aviso diria "Rascunho de hoje, 14:32 — mensagem, 3 fotos e variação Azul" e continuaria disponível no dia seguinte, em outra aba.

**Benefício.** Quem monta um envio com várias fotos e volta depois não recomeça a seleção de imagens do zero.

**Implementação.** Incluir selectedImages no objeto SendDraft (SendProductDialog.tsx:78-84 e 151) e no restore (157-165), mover a chave para localStorage com validade (ex.: 7 dias) e usar savedAt no texto do aviso (503-514) com o formatador de tempo relativo já existente.

**Nota do verificador.** Parte confere: o rascunho só é gravado quando `hasPendingEdit` (estar editando com mensagem preenchida) — SendProductDialog.tsx:146-155; usa sessionStorage (linha 90, chave em 86), então morre ao fechar o navegador; savedAt é escrito (83, 151) e o grep mostra que nunca é lido, e o aviso (503-514) não traz data. Mas a afirmação de que modelo e variação não entram é FALSA: a linha 151 grava template, sendMode e selectedColorGroup junto. O único dado de fato ausente é a seleção de fotos (selectedImages, linha 255, não aparece no rascunho).

<a id="a94"></a>

#### 94. O tour conta passos que não existem na tela

`Inconsistência` · **Impacto baixo** · **Esforço Pequeno** · ONDA 4

**O que é.** O cartão do tour mostra "Passo 1 de 7" contando todos os passos previstos, mas as bolinhas de navegação abaixo só mostram os passos cujo alvo realmente existe na tela atual. No celular, onde o menu lateral não é montado, a conta pode dizer 7 enquanto há 2 bolinhas — e o tour termina no "passo 3 de 7". A pessoa fica com a impressão de que o tour quebrou no meio.

**Como está hoje.** O contador usa o total de passos definidos e a navegação (bolinhas e botões Anterior/Próximo) usa apenas os passos disponíveis no momento.

**Evidência.** `src/components/onboarding/TourOverlay.tsx:269 (Passo {currentStep + 1} de {steps.length}), src/components/onboarding/TourOverlay.tsx:283-297 (bolinhas só dos índices disponíveis), src/components/onboarding/TourOverlay.tsx:25-31 (filtro dos passos presentes na tela), src/components/onboarding/TourOverlay.tsx:301-305 (botões usam a lista filtrada)`

**Como fica na prática.** No celular o cartão diria "Passo 1 de 2" e mostraria 2 bolinhas; no desktop, "Passo 1 de 7" com 7 bolinhas.

**Benefício.** O tour passa a terminar onde promete, sem parecer defeito no celular.

**Implementação.** Calcular a posição e o total a partir de indicesDisponiveis (posição = índice dentro dessa lista + 1; total = tamanho da lista) no texto do cabeçalho do cartão (TourOverlay.tsx:269).

**Referência.** Nielsen — heurística 1 (visibilidade do estado do sistema)

---

## Orientacao: onde estou, breadcrumbs e hierarquia

20 achados · 6 de impacto alto.

<a id="a103"></a>

#### 103. No detalhe da fila, clicar em 'Filas' na trilha nao volta para Filas

`Quebrado hoje` · **Impacto alto** · **Esforço Pequeno** · ONDA 1

**O que é.** A tela de detalhe de uma fila e a unica com trilha de verdade. Mas o link 'Filas' leva para o endereco raiz, que abre a tela padrao do sistema (Chat) e nao a lista de filas. O botao Voltar do mesmo cabecalho faz exatamente a mesma coisa. Ou seja: a trilha promete 'subir um nivel' e entrega 'ir para o inicio'.

**Como está hoje.** PageHeader com breadcrumbs=[{label:'Filas', onClick: () => navigate('/'), href:'/'}] e showBack onBack={() => navigate('/')}. A rota '/' monta Index, que inicia useNavigationHistory('inbox'); sem ?view= o hook devolve o default (Chat).

**Evidência.** `src/pages/QueueDetails.tsx:92 (Voltar do erro), :102-103 (ambos navegam para '/'), src/pages/Index.tsx:37 (useNavigationHistory('inbox')), src/hooks/system/useNavigationHistory.ts:157 (fallback para defaultView), src/routes/AppRoutes.tsx:97 e 113-120`

**Como fica na prática.** Clicar em 'Filas' na trilha (ou no Voltar) devolve o usuario a lista de filas, com a fila que ele acabou de ver visivel na lista. Hoje ele cai no Chat e precisa reabrir o menu.

**Benefício.** Correcao de duas linhas que faz o caminho de volta levar para onde o usuario espera, no fluxo mais aninhado do produto.

**Implementação.** Trocar os dois navigate('/') por navigate('/?view=queues') em src/pages/QueueDetails.tsx:102-103 (e em :92, o 'Voltar' do estado de erro). O contrato '/?view=<id>' ja e o usado por src/pages/SLADashboard.tsx:16-18.

**Referência.** Nielsen Norman Group — Breadcrumbs guideline: o breadcrumb representa hierarquia, nao historico

<a id="a95"></a>

#### 95. A trilha de navegacao e calculada, trafega por tres componentes e nunca aparece na tela

`Quebrado hoje` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** O sistema monta uma lista com as ultimas telas visitadas e passa essa lista de componente em componente ate o roteador de telas. Chegando la, ela e simplesmente ignorada: nada e desenhado. E meio caminho feito, abandonado no ultimo passo. Hoje nenhum usuario do desktop ve rastro nenhum de onde esteve.

**Como está hoje.** useNavigationHistory calcula breadcrumbTrail (profundidade 4); Index passa para AppShell; AppShell passa para ViewRouter; ViewRouter declara a prop, repassa so para a view 'achievements' (que a ignora), coloca na lista de dependencias do useMemo e nunca a renderiza. A busca por 'breadcrumbTrail' em src/ retorna apenas producao/encaminhamento e testes, nenhum uso visual.

**Evidência.** `src/hooks/system/useNavigationHistory.ts:433 (calculo) e :453 (exporta), src/pages/Index.tsx:119 (passa), src/components/layout/AppShell.tsx:154 (passa), src/pages/ViewRouter.tsx:25, 114, 156 e 168 (recebe e nunca desenha)`

**Como fica na prática.** Logo abaixo do topo da tela, uma linha pequena e cinza: 'Inicio › Vendas & CRM › Filas'. O ultimo item em negrito (a tela atual), os anteriores clicaveis. Alem disso, a trilha hoje guarda o codigo interno da tela ('wa-flows', 'copilot-retention'), nao o nome que o usuario le no menu — precisa passar pelo tradutor de nomes antes de aparecer.

**Benefício.** O usuario para de depender da memoria para saber onde esta e como voltar; some o codigo morto que faz qualquer agente futuro achar que a trilha existe.

**Implementação.** Decidir entre (a) descartar a prop e remover o encaminhamento (3 arquivos, diff pequeno), ou (b) renderizar: em ViewRouter envolver `content` com um cabecalho que use ModuleBreadcrumb (src/components/talkx/kit/primitives.tsx:46) alimentado por breadcrumbTrail.map(NavigationService.getViewLabel) e onItemClick -> onNavigateTo. Recomendo (b) combinado com o achado da trilha hierarquica.

**Referência.** Nielsen Norman Group — Breadcrumbs: 11 Design Guidelines; WCAG 2.2 SC 2.4.8 Location (AAA)

<a id="a96"></a>

#### 96. No desktop nao existe nenhuma faixa fixa dizendo em que tela o usuario esta

`Não existe` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** No celular existe uma barra fixa no topo que sempre mostra o nome da tela atual. No computador isso nao existe: o unico sinal de 'onde estou' e o item aceso no menu lateral. Se o menu esta recolhido (so icones) ou se a tela rolou, o usuario nao tem onde ler o nome da area em que esta. Cada tela desenha (ou nao) o proprio cabecalho, e eles nao combinam entre si.

**Como está hoje.** AppShell renderiza Sidebar + main + ActiveCallBar + ViewRouter: nenhum cabecalho global com nome de tela. O equivalente movel existe e funciona (MobileHeader, com titulo derivado do NavigationService).

**Evidência.** `src/components/layout/AppShell.tsx:108-158 (Sidebar, main, ActiveCallBar e ViewRouter, sem header), src/components/mobile/MobileHeader.tsx:64-69 (titulo da tela no mobile), src/components/layout/SidebarBackButton.tsx:15-21 (o Voltar do desktop vive no menu)`

**Como fica na prática.** Uma faixa de 44px no topo da area de conteudo, fixa ao rolar, com: botao Voltar (quando ha para onde voltar) + icone do modulo + nome da tela + trilha. Em 'Filas', leria 'Vendas & CRM › Filas'. O usuario sempre sabe onde esta, mesmo com o menu recolhido.

**Benefício.** Orientacao constante em todas as 56 telas com um unico componente, em vez de 56 cabecalhos a corrigir um por um.

**Implementação.** Criar AppHeaderBar e renderizar em AppShell.tsx entre <ActiveCallBar /> (linha 136) e o Suspense do ViewRouter (151), alimentada por useCurrentModule(currentView) + breadcrumbTrail. Para nao duplicar titulos, usar o LayoutContext que ja existe (src/contexts/LayoutContext.tsx:3-9, com a flag hidePageBreadcrumbs hoje fixada em false em AppShell.tsx:70) acrescentando uma flag que faca PageHeader/PageTemplate omitirem o proprio titulo.

**Referência.** Material Design 3 — Top app bar; Nielsen heuristica #1 (Visibility of system status)

<a id="a97"></a>

#### 97. So 9 das 56 telas passam trilha para o cabecalho; as outras 47 nao tem nenhuma

`Inconsistência` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** O componente de cabecalho ja sabe desenhar uma trilha, mas quem decide passar a trilha e cada tela individualmente. Nove telas passam; o resto nao. O resultado e que a mesma plataforma tem telas com trilha e telas sem, sem criterio visivel para o usuario.

**Como está hoje.** Busca por 'breadcrumbs=' em src/ (fora de testes) retorna 9 ocorrencias: Equipe, Tarefas, Filas, Conexoes, Carteira, Agendamentos, Grupos, CRM 360 e detalhe da fila. As demais 47 views (55 do VIEW_MAP + 1 especial) nao passam nada.

**Evidência.** `src/components/layout/PageHeader.tsx:79-133 (desenha a trilha) e src/components/layout/AppShell.tsx:70 (hidePageBreadcrumbs: false, logo a trilha aparece no desktop), src/components/agents/AgentsView.tsx:107, src/components/queues/QueuesView.tsx:129, src/components/connections/ConnectionsView.tsx:149, src/components/wallet/ClientWalletView.tsx:31, src/components/schedule/ScheduleCalendarView.tsx:161, src/components/groups/GroupsView.tsx:87, src/components/crm360/CRM360ExplorerView.tsx:96, src/components/tasks/TasksModule.tsx:344, src/pages/QueueDetails.tsx:103; src/pages/ViewRouter.tsx:45-103 e :107 (as 56 views)`

**Como fica na prática.** Em vez de cada tela declarar a propria trilha, a trilha passa a ser montada automaticamente a partir do menu: a tela 'Previsao Churn' ganha 'Inicio › Automacao & IA › Previsao Churn' sem mexer no arquivo dela.

**Benefício.** Trilha em todas as telas de uma vez, sem 47 pull requests, e sem risco de novas telas nascerem sem trilha.

**Implementação.** Derivar a trilha de useCurrentModule(viewId) (grupo + rotulo) num unico lugar (o cabecalho global do achado anterior) e remover as nove trilhas escritas a mao, que ficam redundantes e divergentes.

**Referência.** Nielsen heuristica #4 (Consistency and standards)

<a id="a105"></a>

#### 105. Seis telas de URL propria abrem sem menu, sem trilha e sem botao de voltar

`Quebrado hoje` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** Comparacao de Filas e quatro telas de administracao por URL direta (papeis, limite de requisicoes, auditoria de contatos, protecao de contatos) renderizam so o conteudo: sem menu lateral, sem trilha, sem Voltar. Quem chega por link fica numa tela sem saida — a unica saida e o botao Voltar do navegador. E o botao 'Comparar Filas' dentro de Filas leva exatamente para uma dessas. A quinta (cache de previas) ja tem um botao Voltar, mas tambem abre sem menu e sem trilha.

**Como está hoje.** QueuesComparison renderiza <main><QueuesComparisonDashboard /></main> e nada mais. ContactAuditPage, ContactProtectionPage, RolesPage e RateLimitDashboard renderizam um <div> com h1 e conteudo, sem Sidebar e sem navigate de volta. LinkPreviewCachePage tem um 'Voltar' (navigate(-1)) mas tambem nao tem Sidebar nem trilha. Em contraste, SLADashboard e SLAHistory renderizam Sidebar.

**Evidência.** `src/pages/QueuesComparison.tsx:37-41, src/pages/admin/ContactAuditPage.tsx:15-35, src/pages/admin/ContactProtectionPage.tsx:14-34, src/pages/admin/RolesPage.tsx:46-57, src/pages/admin/RateLimitDashboard.tsx:101-117, src/pages/admin/LinkPreviewCachePage.tsx:27-32 (ja tem Voltar), src/components/queues/QueuesView.tsx:133 (o botao que leva para /queues/comparison), src/routes/AppRoutes.tsx:146-178 (as cinco rotas de admin) vs src/pages/SLADashboard.tsx:22 (que tem Sidebar)`

**Como fica na prática.** Comparacao de Filas abre com o menu lateral do lado (item 'Filas' aceso) e, no topo, 'Vendas & CRM › Filas › Comparar filas' com o 'Filas' clicavel. O mesmo para as cinco telas de administracao, com 'Sistema › Admin › Papeis e permissoes'.

**Benefício.** Seis telas deixam de ser becos sem saida; links compartilhados por e-mail passam a abrir num app navegavel.

**Implementação.** Copiar o padrao de src/pages/SLADashboard.tsx:13-26 (Sidebar + handleViewChange navegando para /?view=<id>) nas seis paginas, acrescentando PageHeader com showBack/onBack e breadcrumbs. Diff repetitivo mas raso; em LinkPreviewCachePage o Voltar existente ja cobre a saida, falta menu e trilha.

**Referência.** Nielsen heuristica #3 (User control and freedom)

**Nota do verificador.** Abri as seis. Cinco sao becos sem saida de verdade: QueuesComparison.tsx:37-41 (<main> + dashboard, nada mais), ContactAuditPage.tsx:15-35, ContactProtectionPage.tsx:14-34, RolesPage.tsx:46-57 e RateLimitDashboard.tsx:101-117 — todas um <div> com h1 e conteudo, sem Sidebar e sem nenhum navigate de volta. A SEXTA e a excecao: LinkPreviewCachePage.tsx:27-32 JA TEM um botao 'Voltar' (navigate(-1)). Continua sem menu e sem trilha, mas tem saida. Confirmei o contraste com SLADashboard.tsx:22 (tem Sidebar) e o botao 'Comparar Filas' em QueuesView.tsx:133. As cinco rotas de admin estao em AppRoutes.tsx:146, 154, 162, 170 e 178.

<a id="a107"></a>

#### 107. Configuracoes tem dois niveis de abas, mas o topo nunca diz em qual o usuario esta

`Quebrado hoje` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** Configuracoes e a tela mais aninhada do produto: categorias em cima, abas da categoria embaixo, e o conteudo troca completamente. O cabecalho fixo no topo, porem, diz sempre 'Configuracoes — Configure o comportamento da plataforma', em qualquer uma das abas. Alem disso a aba escolhida nao entra no endereco: recarregar a pagina, compartilhar o link ou apertar Voltar devolve o usuario a primeira aba, nao a que ele estava vendo.

**Como está hoje.** PageTemplate com title fixo 'Configuracoes'; a aba ativa vive em useState local (selectedTab), derivada em activeTab/activeGroup mas nao refletida no cabecalho nem na URL — o arquivo nao usa searchParams em lugar nenhum.

**Evidência.** `src/components/settings/SettingsView.tsx:98 (useState local), :102-103 (activeTab/activeGroup calculados), :111-116 (title/subtitle fixos), :154 (Tabs controlado por estado local, zero uso de searchParams no arquivo); src/components/layout/PageTemplate.tsx:91-98 (o titulo que nao muda); src/hooks/system/useNavigationHistory.ts:166-173 (setViewParam aceita params extras)`

**Como fica na prática.** Na aba Sons, o topo passa a ler 'Configuracoes › Notificacoes › Sons' e o endereco vira ?view=settings&tab=sounds. Recarregar mantem a aba; Alt+Esquerda (Voltar) volta para a aba anterior em vez de sair da tela.

**Benefício.** O usuario para de se perder em 16 abas de configuracao, consegue mandar o link de uma aba para o suporte e o Voltar passa a funcionar dentro da tela.

**Implementação.** Persistir a aba no mesmo parametro de URL que o shell ja usa (setViewParam/navigateToView com extraParams, src/hooks/system/useNavigationHistory.ts:166-173) e passar activeGroup.label/TABS_META[activeTab].label como subtitulo (ou breadcrumb) do PageTemplate em src/components/settings/SettingsView.tsx:111-116.

**Referência.** Nielsen heuristica #1; WCAG 2.2 SC 2.4.8 Location

<a id="a98"></a>

#### 98. As trilhas escritas a mao citam grupos que nao existem no menu ('Gestao', 'Configuracoes')

`Quebrado hoje` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** Das nove telas que tem trilha, seis comecam por 'Gestao' — um nome que nao existe em lugar nenhum do menu. Uma setima comeca por 'Configuracoes', que existe, mas como item do grupo Sistema, nao como grupo: a trilha coloca a tela debaixo de algo que no menu esta ao lado dela. Em todas as sete, clicar no primeiro item nao faz nada, porque o link nao aponta para parte alguma.

**Como está hoje.** breadcrumbs={[{label:'Gestao'},{label:'<tela>'}]} em Filas, Carteira, Agendamentos, Grupos, CRM 360 e Equipe; {label:'Configuracoes'} em Conexoes. Os grupos reais (Vendas & CRM, Automacao & IA, Analytics, Conexoes, Sistema, Em Desenvolvimento) estao em NavigationService.getGroups(); 'Configuracoes' e item do grupo Sistema. O PageHeader desenha o item intermediario como link sem href nem onClick (nao navega) e acrescenta um 'Inicio' proprio que leva a '/'.

**Evidência.** `src/components/queues/QueuesView.tsx:129, src/components/wallet/ClientWalletView.tsx:31, src/components/groups/GroupsView.tsx:87, src/components/schedule/ScheduleCalendarView.tsx:161, src/components/crm360/CRM360ExplorerView.tsx:96, src/components/agents/AgentsView.tsx:107-110, src/components/connections/ConnectionsView.tsx:149 vs src/services/navigation.service.ts:72, 83, 97, 108, 119, 146 (grupos) e :139 (item 'Configuracoes'); src/components/layout/PageHeader.tsx:98-108 (link sem href/onClick)`

**Como fica na prática.** Em Filas, a trilha diz 'Vendas & CRM › Filas' (o mesmo nome do grupo no menu lateral) e clicar em 'Vendas & CRM' abre/destaca aquele grupo no menu. Hoje diz 'Gestao › Filas' e clicar nao faz nada.

**Benefício.** A trilha deixa de inventar uma hierarquia que nao existe; o usuario consegue subir um nivel de verdade.

**Implementação.** Trocar as sete trilhas pelo rotulo real do grupo (useCurrentModule(viewId).group) — ou deletar as trilhas locais junto com a adocao da trilha automatica. Em paralelo, dar onClick ao item do grupo para expandir/acender o grupo no menu.

**Referência.** Nielsen heuristica #2 (Match between system and the real world)

**Nota do verificador.** Abri as sete telas: 'Gestao' aparece em QueuesView:129, ClientWalletView:31, ScheduleCalendarView:161, GroupsView:87, CRM360ExplorerView:96 e AgentsView:108 (seis, confirmado) e 'Configuracoes' em ConnectionsView:149. Os grupos reais sao os seis de NavigationService.getGroups() (navigation.service.ts:72, 83, 97, 108, 119, 146) — 'Gestao' nao existe. Duas correcoes: (1) 'Configuracoes' EXISTE no menu, como ITEM do grupo Sistema (navigation.service.ts:139) — nao e nome inventado, e um nivel errado; (2) o item do grupo nao e um link morto por falta de onClick apenas: PageHeader.tsx:98-108 renderiza o item nao-final como <BreadcrumbLink> sem href e sem onClick, ou seja um link que nao navega, e ainda prefixa um 'Inicio' clicavel proprio (PageHeader.tsx:83-95) que leva a '/'. O efeito pratico descrito se mantem.

<a id="a100"></a>

#### 100. Oito telas sao rotuladas com o grupo errado: 'Comunicacao', que nao existe no menu

`Quebrado hoje` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** O codigo que descobre a que grupo a tela pertence consulta uma lista duplicada: o grupo 'Automacao & IA' aparece duas vezes, a primeira delas com o nome errado 'Comunicacao'. Como a busca para no primeiro acerto, todas as telas desse grupo (Campanhas, Chatbot, Automacoes, WhatsApp Flows, Base de Conhecimento, Previsao Churn, Classificador IA, Templates WA) sao apresentadas como pertencentes a 'Comunicacao' — um grupo que nao existe em lugar nenhum do menu.

**Como está hoje.** sidebarNavConfig exporta communicationNav = automationNav (mesmo array). useCurrentModule lista {label:'Comunicacao', items: communicationNav} ANTES de {label:'Automacao & IA', items: automationNav}, e o loop retorna no primeiro item encontrado.

**Evidência.** `src/components/layout/sidebarNavConfig.ts:9 (communicationNav = automationNav), src/hooks/system/useCurrentModule.ts:15-16 e 25-34 (ordem da lista e return no primeiro match), src/services/navigation.service.ts:86-93 (os oito itens do grupo), src/pages/ViewRouter.tsx:231-233 (onde mod.group aparece na tela)`

**Como fica na prática.** Na tela de modulo em construcao, o selo abaixo do titulo passa a dizer 'Automacao & IA' em vez de 'Comunicacao'. O mesmo valor alimentaria a trilha automatica, que hoje nasceria errada.

**Benefício.** O grupo mostrado ao usuario passa a ser o grupo que ele ve no menu; a trilha automatica nasce correta.

**Implementação.** Remover a entrada {label:'Comunicacao'} de src/hooks/system/useCurrentModule.ts:15 (uma linha). Melhor ainda: montar allGroups a partir de NavigationService.getGroups(), que ja carrega o rotulo correto de cada grupo, eliminando a lista paralela.

<a id="a101"></a>

#### 101. Nove telas administrativas aparecem com o codigo interno no lugar do nome

`Quebrado hoje` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** O tradutor de nomes de tela nao conhece o grupo 'Avancado'. Resultado: nessas nove telas o sistema usa o codigo cru em vez do nome. A aba do navegador fica 'audit-logs | ZAPP WEB', o leitor de tela anuncia 'Navegou para audit-logs' e a mensagem de erro, quando a tela quebra, nomeia o modulo como 'media-migration'.

**Como está hoje.** useCurrentModule importa primaryNav, communicationNav, automationNav, salesNav, connectionsNav, analyticsNav, systemNav e inDevelopmentNav — nao importa advancedNav. Sem match, retorna {label: viewId}. As nove afetadas: audit-logs, transcriptions, diagnostics, performance, telemetry, ai-usage, gmail-webhook, media-migration, evolution-monitor.

**Evidência.** `src/hooks/system/useCurrentModule.ts:1-10 (advancedNav ausente dos imports), :13-22 (ausente de allGroups) e :36 (fallback label: viewId), src/services/navigation.service.ts:158-166 (os nove itens com rotulos corretos), src/pages/ViewRouter.tsx:116 (titulo da aba), :124 (anuncio para leitor de tela), :203 (moduleName do erro)`

**Como fica na prática.** A aba passa a dizer 'Auditoria | ZAPP WEB' e o leitor de tela anuncia 'Navegou para Auditoria'. Hoje diz 'audit-logs'.

**Benefício.** Nove telas deixam de expor nome tecnico ao usuario e ao leitor de tela; o historico do navegador fica legivel.

**Implementação.** Importar advancedNav em src/hooks/system/useCurrentModule.ts e acrescentar {label:'Avancado', items: advancedNav} em allGroups — ou derivar tudo de NavigationService (que ja inclui getAdvancedNav em getViewLabel, navigation.service.ts:211-218).

**Referência.** WCAG 2.2 SC 2.4.2 Page Titled

<a id="a102"></a>

#### 102. Nove telas administrativas nao tem entrada no menu do computador — so no celular e no Ctrl+K

`Não existe` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** O grupo 'Avancado' (Auditoria, Transcricoes, Diagnostico, Performance, Telemetria BD, Consumo IA, Gmail Webhook, Migracao Midia, Monitor Evolution) esta no menu do celular e na busca por atalho, mas nao e desenhado no menu lateral do computador. Quem nao souber que elas existem nunca as encontra; e quem estiver numa delas nao ve item aceso nenhum no menu — fica sem saber onde esta.

**Como está hoje.** Sidebar importa advancedNav apenas para resolver favoritos (allNavItems) e nunca renderiza esses itens; o menu lateral desenha primaryNav + sidebarGroups. MobileDrawerMenu e CommandPalette renderizam o grupo 'Avancado'.

**Evidência.** `src/components/layout/Sidebar.tsx:81-84 e :92-98 (advancedNav so para favoritos) e :223-237 (renderiza apenas filteredGroups); src/components/mobile/MobileDrawerMenu.tsx:60 e src/components/CommandPalette.tsx:43 (renderizam 'Avancado'); src/components/layout/SidebarNavGroup.tsx:40-44 (auto-expansao com item ativo)`

**Como fica na prática.** Um grupo recolhido 'Avancado' no fim do menu lateral, igual aos outros, visivel so para admin. Ao abrir 'Auditoria' por Ctrl+K, o grupo se expande e o item acende — hoje o menu fica todo apagado.

**Benefício.** Paridade entre celular e computador e orientacao correta em nove telas de administracao que hoje abrem sem nenhum item aceso.

**Implementação.** Em src/components/layout/Sidebar.tsx:224, acrescentar um <SidebarNavGroup label="Avancado" ...> com NavigationService.filterNavItems(advancedNav, roles, permissions) (o grupo ja se auto-expande quando contem o item ativo, SidebarNavGroup.tsx:40-44).

<a id="a104"></a>

#### 104. Na tela de historico de SLA nenhum item do menu fica aceso

`Quebrado hoje` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** A tela de historico de SLA desenha o menu lateral dizendo que a tela atual se chama 'sla-history'. Nao existe nenhum item de menu com esse nome, entao o menu abre inteiro apagado: o usuario olha a lateral e nao encontra nada indicando onde esta — nem o grupo Analytics se abre.

**Como está hoje.** <Sidebar currentView="sla-history" .../>; o catalogo de navegacao tem apenas o id 'sla'. SidebarNavItem acende por comparacao exata (currentView === item.id) e o grupo so se auto-expande se contiver o item ativo.

**Evidência.** `src/pages/SLAHistory.tsx:27 (currentView="sla-history"), src/services/navigation.service.ts:104 (so existe o id 'sla'), src/components/layout/SidebarNavItem.tsx:30 e 49 (isActive e aria-current por igualdade exata), src/components/layout/SidebarNavGroup.tsx:40 (auto-expansao depende do item ativo)`

**Como fica na prática.** Em /sla/history o item 'SLA' do grupo Analytics fica aceso (grupo expandido), e um cabecalho diz 'Analytics › SLA › Historico'. Hoje a lateral nao destaca nada.

**Benefício.** O usuario volta a ter o 'voce esta aqui' na tela de historico de SLA; o leitor de tela volta a anunciar o item atual (aria-current).

**Implementação.** Passar currentView="sla" em src/pages/SLAHistory.tsx:27 (uma palavra) e, se o historico merecer presenca propria, criar o item no NavigationService em vez de inventar o id no local de uso.

**Referência.** WCAG 2.2 SC 2.4.8 Location; Nielsen heuristica #1

<a id="a106"></a>

#### 106. Nas telas de URL propria o titulo da aba do navegador nao muda

`Quebrado hoje` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** O titulo da aba so e atualizado dentro do shell principal. Nas telas que tem endereco proprio (detalhe da fila, SLA, historico de SLA, comparacao de filas, as cinco de administracao, 404 e acesso negado), a aba mantem o titulo da tela anterior ou apenas 'ZAPP WEB'. Com varias abas abertas, o usuario nao consegue distinguir qual e qual, e o historico do navegador fica inutilizavel. A unica tela de rota propria que acerta hoje e o popup de chat.

**Como está hoje.** useDocumentTitle e chamado uma unica vez, em ViewRouter; o popup de chat define o titulo por conta propria. As outras dez paginas de rota (QueueDetails, SLADashboard, SLAHistory, QueuesComparison, as cinco de admin, NotFound, AccessDenied) nao definem titulo nenhum.

**Evidência.** `src/pages/ViewRouter.tsx:116 (unica chamada do hook), src/pages/ChatPopup.tsx:122 (excecao: define o proprio titulo), src/hooks/ui/useDocumentTitle.ts:13-18, src/pages/SLADashboard.tsx (arquivo inteiro, 30 linhas, 0 ocorrencias), src/pages/admin/RolesPage.tsx (0 ocorrencias), src/pages/QueueDetails.tsx (0 ocorrencias)`

**Como fica na prática.** Abrindo o detalhe da fila 'Suporte', a aba diz 'Suporte — Filas | ZAPP WEB'. Em /admin/roles, diz 'Papeis e permissoes | ZAPP WEB'. Hoje as duas abas dizem a mesma coisa.

**Benefício.** Abas e historico do navegador identificaveis; o usuario reencontra a tela sem refazer a navegacao.

**Implementação.** Chamar useDocumentTitle('<nome da tela>') no topo de cada uma das dez paginas de src/pages/ e src/pages/admin/ que faltam (uma linha por arquivo; o hook ja compoe ' | ZAPP WEB' via formatDocumentTitle, src/lib/productName.ts).

**Referência.** WCAG 2.2 SC 2.4.2 Page Titled (A)

**Nota do verificador.** Grep por 'useDocumentTitle|document.title' em src/pages/ retorna apenas tres linhas: o import e a chamada em ViewRouter.tsx:5 e :116, e ChatPopup.tsx:122. Ou seja, o popup de chat JA define o proprio titulo ('Chat — <nome>') — o achado erra ao incluir as 11 paginas em bloco. As demais paginas de rota realmente nao definem titulo: QueueDetails, SLADashboard, SLAHistory, QueuesComparison, as cinco de admin, NotFound e AccessDenied — dez arquivos, zero ocorrencias. O hook esta em useDocumentTitle.ts:13-18 e compoe o sufixo via formatDocumentTitle.

<a id="a108"></a>

#### 108. A unica trilha realmente visivel (Campanhas/Talk X) e texto morto: nao da para clicar

`Quebrado hoje` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** Campanhas e o unico modulo que mostra uma trilha na tela, do tipo 'Talk X › Campanhas › Visao geral'. Mas ela nao e clicavel: o componente de cabecalho que a desenha nunca liga o clique. O usuario ve algo que parece um caminho de volta, tenta clicar e nada acontece.

**Como está hoje.** ModuleBreadcrumb so desenha botoes quando recebe onItemClick; ModuleHeader renderiza <ModuleBreadcrumb items={breadcrumb} /> sem repassar onItemClick e sem aceitar essa propriedade. Uma tela interna (monitor de campanha) chama ModuleBreadcrumb diretamente com onItemClick e ali funciona.

**Evidência.** `src/components/talkx/kit/primitives.tsx:46 e 53-62 (clique so existe com onItemClick), :69 e :72 (ModuleHeader nao tem nem repassa onItemClick), src/components/talkx/TalkXView.tsx:661-664 (trilha do cabecalho, sem clique), :642 (o caso que passa onItemClick e funciona)`

**Como fica na prática.** Clicar em 'Campanhas' na trilha volta para a lista de campanhas; clicar em 'Talk X' volta para a visao geral do modulo. O item atual continua como texto simples, em negrito.

**Benefício.** A trilha mais visivel do produto passa a funcionar como atalho de volta, em vez de enfeite que frustra o clique.

**Implementação.** Acrescentar onBreadcrumbClick?: (i:number)=>void a ModuleHeader (src/components/talkx/kit/primitives.tsx:69) e repassar para ModuleBreadcrumb na linha 72; ligar em src/components/talkx/TalkXView.tsx:663 as funcoes de troca de aba que a tela ja possui (ex. backToList, usado em :642).

**Referência.** Nielsen heuristica #4; Apple HIG — Navigation: affordance de elementos clicaveis

<a id="a110"></a>

#### 110. A busca de telas so encontra pelo nome oficial — sem sinonimos nem o nome que aparece na tela

`Não existe` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** Com 54 entradas de menu, a busca por atalho (Ctrl+K) e a principal porta de entrada. Hoje ela casa pelo nome do menu e pelo codigo tecnico da tela, que aparece ao lado. Quem digita o nome que LE NA TELA ou uma palavra do dia a dia nao acha: 'atendentes' nao encontra 'Equipe'; 'disparo' nao encontra 'Multiplix'; 'operador' e 'time' nao encontram nada. Nao existe campo de palavras-chave no catalogo de navegacao.

**Como está hoje.** NavItem tem id, icon, label, roles, permission, layout, shortcut e pill — nenhum campo de sinonimos. O CommandItem renderiza rotulo + id tecnico, e o filtro do cmdk casa por esse texto visivel; no bloco Recentes so o rotulo e renderizado.

**Evidência.** `src/services/navigation.service.ts:14-36 (interface NavItem, sem keywords), src/components/CommandPalette.tsx:109-112 (CommandItem com item.label e #{item.id}), :90-94 (bloco Recentes, so o rotulo)`

**Como fica na prática.** Digitar 'atendente', 'operador' ou 'time' encontra Equipe; 'disparo' ou 'campanha em massa' encontra Multiplix; 'central de seguranca' encontra Seguranca. Os sinonimos nao aparecem na lista — so ajudam a casar a busca.

**Benefício.** O usuario encontra a tela pelo nome que ele usa no dia a dia, em vez de desistir e abrir o menu inteiro.

**Implementação.** Adicionar keywords?: string[] a NavItem (src/services/navigation.service.ts:14) e preencher nos itens cujo nome de tela difere do nome de menu; em src/components/CommandPalette.tsx:109, passar value={[item.label, item.id, ...(item.keywords ?? [])].join(' ')} no CommandItem (e o mesmo no item de Recentes, :90).

**Referência.** Nielsen heuristica #6 (Recognition rather than recall)

**Nota do verificador.** A interface NavItem (navigation.service.ts:14-36) de fato nao tem campo de palavras-chave: os campos sao id, icon, label, roles, permission, layout, shortcut e pill. Mas o achado erra ao dizer que o CommandItem e renderizado 'so com o label': CommandPalette.tsx:109-112 renderiza o rotulo E o id tecnico ('#{item.id}') dentro do item, e o cmdk casa pelo texto visivel — logo o id JA e pesquisavel ('audit-logs', 'talkx', 'wa-flows'). O exemplo 'lgpd' tambem ja funciona, porque 'LGPD' e o proprio rotulo do menu (:124). Permanecem reais: 'atendentes' nao acha 'Equipe', 'disparo' nao acha 'Multiplix', 'auditoria de contatos' nao acha nada (a tela e rota propria, nem esta no catalogo). Nota: no bloco 'Recentes' (:90-94) o id nao e renderizado, so o rotulo.

<a id="a112"></a>

#### 112. Duas telas comecam a hierarquia de titulos no meio: nao tem titulo principal

`Quebrado hoje` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** Automacoes e NPS abrem sem um titulo de pagina de verdade: o texto maior da tela e, por tras, um titulo de secao (nivel 3 e nivel 2 respectivamente). Para o usuario comum isso significa que a tela parece um cartao solto, sem nome de area. Para quem navega por leitor de tela, o atalho 'ir para o titulo da pagina' nao encontra nada, e a estrutura comeca em um nivel intermediario.

**Como está hoje.** AutomationsManager renderiza direto um Card cujo CardTitle e um h3 ('Automacoes'); nao ha nenhum h1 no arquivo. NPSDashboard usa h2 ('Net Promoter Score (NPS)') como titulo mais alto, em tres estados diferentes da tela. Nenhuma das duas usa PageHeader/PageTemplate.

**Evidência.** `src/components/automations/AutomationsManager.tsx:73-79 (Card/CardTitle como topo, 0 ocorrencias de <h1 no arquivo), src/components/ui/card.tsx:93-96 (CardTitle renderiza h3 por padrao), src/components/nps/NPSDashboard.tsx:71, 107 e 137 (h2 como titulo mais alto, nenhum h1)`

**Como fica na prática.** As duas telas passam a abrir com o mesmo cabecalho das outras: titulo grande 'Automacoes' / 'NPS' (o mesmo nome do menu), subtitulo curto e, abaixo, os cartoes. Hoje Automacoes abre direto num cartao.

**Benefício.** As duas telas passam a ter nome visivel e ordem de titulos correta — orientacao para todos e navegacao por teclado/leitor de tela para quem depende dela.

**Implementação.** Envolver as duas em PageHeader (src/components/layout/PageHeader.tsx) ou PageTemplate, com title igual ao rotulo do menu, e rebaixar os titulos atuais: CardTitle as="h2" em AutomationsManager.tsx:78 e h2 -> h3 em NPSDashboard.tsx:71/107/137. Resolvido de uma vez se o cabecalho global for adotado.

**Referência.** WCAG 2.2 SC 1.3.1 Info and Relationships; SC 2.4.10 Section Headings (AAA)

<a id="a113"></a>

#### 113. A tela de acesso negado nao diz o que foi negado e so oferece 'Voltar ao Chat'

`Melhoria` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** Quando o usuario abre um link ou favorito de uma area a que nao tem direito, aparece 'Acesso restrito — Seu perfil nao tem permissao para acessar esta area', sem dizer qual area, e o unico botao joga ele no Chat — nao de volta para onde estava. Mesma coisa na tela de modulo em construcao: ela nomeia o modulo, mas nao oferece saida nenhuma.

**Como está hoje.** RestrictedView recebe apenas onNavigateTo e nao recebe o viewId nem o historico; o botao chama onNavigateTo('inbox'). FallbackView mostra nome e grupo do modulo e nenhum botao. Nenhuma das duas usa canGoBack/onGoBack, que o ViewRouter ja tem em maos e repassa so para a view 'achievements'.

**Evidência.** `src/pages/ViewRouter.tsx:251-269 (RestrictedView: texto generico e botao 'Voltar ao Chat'), :213-248 (FallbackView sem botao), :114 e :156 (canGoBack e onGoBack chegam ao ViewRouter e vao so para SPECIAL_VIEWS), :146-151 (padrao de botao 'falar com o administrador' do Talk X)`

**Como fica na prática.** 'Acesso restrito a Auditoria — seu perfil nao tem permissao para esta area.' com dois botoes: 'Voltar' (para a tela anterior, quando existe) e 'Falar com o administrador'. Na tela em construcao, um botao 'Voltar' pelo mesmo caminho.

**Benefício.** O usuario entende o que foi bloqueado e volta para onde estava, em vez de ser despejado no Chat e ter que refazer o caminho.

**Implementação.** Passar viewId, canGoBack e onGoBack para RestrictedView e FallbackView em src/pages/ViewRouter.tsx:152 e :167, usar useCurrentModule(viewId).label no texto e trocar o botao fixo por onGoBack quando canGoBack (mantendo 'Ir para o Chat' como alternativa). O padrao de botao 'falar com o administrador' ja existe em TalkXNoPermissionState (:146-151).

**Referência.** Nielsen heuristica #9 (Help users recognize, diagnose, and recover from errors)

<a id="a99"></a>

#### 99. O nome da tela, o nome no menu e o titulo da aba do navegador sao tres textos diferentes

`Inconsistência` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** A mesma tela tem nomes distintos dependendo de onde o usuario olha. O titulo da aba do navegador vem do nome do menu; o titulo grande dentro da tela foi escrito separadamente. Quem procura por 'Atendentes' na barra de tarefas do computador nao acha, porque a aba diz 'Equipe'.

**Como está hoje.** useDocumentTitle(mod.label) usa o rotulo do menu; cada view escreve o proprio h1. Nove divergencias verificadas: menu 'Equipe' vs tela 'Atendentes'; 'Filas' vs 'Filas de Atendimento'; 'Admin' vs 'Administracao'; 'Relatorios' vs 'Relatorios Avancados'; 'Seguranca' vs 'Central de Seguranca'; 'LGPD' vs 'Privacidade & LGPD'; 'Documentacao' vs 'Funcionalidades do Sistema'; 'Chatbot' vs 'Chatbot Flows'; 'Conexoes' vs 'Conexoes WhatsApp'. 'Campanhas' NAO divergi (menu e tela dizem a mesma coisa). 'Chat' vs 'Conversas' no celular e sobrescrita proposital e comentada.

**Evidência.** `src/pages/ViewRouter.tsx:116 (useDocumentTitle(mod.label)); src/services/navigation.service.ts:122, 77, 130, 100, 123, 124, 138, 87, 111 (rotulos do menu); src/components/agents/AgentsView.tsx:105, src/components/queues/QueuesView.tsx:128, src/components/admin/AdminView.tsx:234, src/components/reports/AdvancedReportsView.tsx:60, src/components/security/SecurityView.tsx:49, src/components/compliance/LGPDComplianceView.tsx:67, src/components/docs/SystemFeaturesView.tsx:42-43, src/components/chatbot/ChatbotFlowsView.tsx:111, src/components/connections/ConnectionsView.tsx:148; src/components/talkx/TalkXView.tsx:664 (nao divergi); src/components/mobile/MobileHeader.tsx:20-38 e 60-63 (sobrescrita intencional)`

**Como fica na prática.** O item do menu 'Equipe' abre uma tela cujo titulo e 'Equipe', a aba diz 'Equipe | ZAPP WEB' e a trilha diz 'Sistema › Equipe'. Onde o nome longo agrega (ex. 'Filas de Atendimento'), ele vira o subtitulo, nao o titulo.

**Benefício.** O usuario reconhece a tela pelo mesmo nome em qualquer lugar — menu, titulo, aba, historico do navegador e suporte por telefone.

**Implementação.** Escolher o rotulo do NavigationService como fonte unica: ajustar os h1 das 9 views listadas (ou, no cabecalho global, usar mod.label como titulo e deixar o texto antigo como subtitulo). O dicionario de src/components/mobile/MobileHeader.tsx:20-38 e sobrescrita intencional e documentada: manter so as entradas que realmente divergem de proposito ('inbox' -> 'Conversas') e apagar as 16 redundantes.

**Referência.** Nielsen heuristica #4; WCAG 2.2 SC 2.4.2 Page Titled

**Nota do verificador.** Abri as dez telas listadas. Oito divergencias confirmadas linha a linha: 'Equipe' (navigation.service.ts:122) vs 'Atendentes' (AgentsView.tsx:105); 'Filas' (:77) vs 'Filas de Atendimento' (QueuesView.tsx:128); 'Admin' (:130) vs 'Administracao' (AdminView.tsx:234); 'Relatorios' (:100) vs 'Relatorios Avancados' (AdvancedReportsView.tsx:60); 'Seguranca' (:123) vs 'Central de Seguranca' (SecurityView.tsx:49); 'LGPD' (:124) vs 'Privacidade & LGPD' (LGPDComplianceView.tsx:67); 'Documentacao' (:138) vs 'Funcionalidades do Sistema' (SystemFeaturesView.tsx:42-43); 'Chatbot' (:87) vs 'Chatbot Flows' (ChatbotFlowsView.tsx:111). DUAS correcoes: 'Campanhas' NAO divergi — TalkXView.tsx:664 usa title="Campanhas", igual ao menu (:86); e 'Chat' vs 'Conversas' (MobileHeader.tsx:21) e uma sobrescrita deliberada e documentada (MobileHeader.tsx:60-63), nao um descuido. Achei ainda uma nona divergencia nao listada: 'Conexoes' (:111) vs 'Conexoes WhatsApp' (ConnectionsView.tsx:148).

<a id="a111"></a>

#### 111. A lista 'Recentes' da busca so registra o que foi aberto pela propria busca

`Quebrado hoje` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** A busca por atalho mostra um bloco 'Recentes'. Ele so e alimentado quando a tela e aberta de dentro da busca: navegar pelo menu lateral nao conta. Quem trabalha pelo menu abre o Ctrl+K e ve 'Recentes' vazio ou com telas antigas, nunca com o que acabou de usar. No menu lateral do computador, 'Recentes' nao existe (so Favoritos) — no celular existe.

**Como está hoje.** pushRecent(id) e chamado apenas dentro de select(), a funcao disparada pelo clique na propria busca. A Sidebar do desktop renderiza Favoritos e os grupos, nunca Recentes; MobileDrawerMenu tem bloco 'Recentes' com chave propria.

**Evidência.** `src/components/CommandPalette.tsx:72-76 (select -> pushRecent, unica chamada) e :84-100 (bloco Recentes); src/components/layout/Sidebar.tsx:198-219 (so Favoritos no desktop) e :223-237 (grupos); src/components/mobile/MobileDrawerMenu.tsx:63-64 (RECENTS_KEY do bloco Recentes do celular); src/components/layout/__tests__/idsMortosNaNavegacao.test.tsx:144-155 (teste do bloco Recentes do drawer)`

**Como fica na prática.** Qualquer troca de tela (menu, atalho Alt+letra, busca) entra em Recentes. E o menu lateral ganha um bloco 'Recentes' com as 3 ou 4 ultimas telas, acima dos grupos — o caminho mais curto para alternar entre duas areas durante o dia.

**Benefício.** Alternar entre as duas ou tres telas do dia deixa de exigir caca ao item no menu de 54 entradas.

**Implementação.** Mover a gravacao de recentes para o ponto unico por onde toda navegacao passa (handleViewChange em src/components/layout/AppShell.tsx:65-67, ou navigateTo em useNavigationHistory) e expor a lista por um hook; renderizar o bloco em src/components/layout/Sidebar.tsx:198, reaproveitando SidebarNavItem.

**Referência.** Nielsen heuristica #7 (Flexibility and efficiency of use)

**Nota do verificador.** CommandPalette.tsx:72-76: select(id) e a UNICA funcao que chama pushRecent, e ela e disparada so pelo onSelect dos CommandItem (:90 e :109). O bloco 'Recentes' esta em :84-100. A Sidebar do desktop renderiza Favoritos (:198-219) e grupos (:223-237), nunca Recentes — confirmado lendo o arquivo. No celular o bloco existe: MobileDrawerMenu.tsx:63-64 define RECENTS_KEY/MAX_RECENTS e ha teste cobrindo o bloco. Unica correcao: as linhas 47 e 60 do MobileDrawerMenu citadas na evidencia sao o array 'Avancado', nao o bloco Recentes — este vive em :63-64 e adiante.

<a id="a109"></a>

#### 109. O grupo do menu que contem a tela atual nao pode ser recolhido e anuncia o estado errado

`Quebrado hoje` · **Impacto baixo** · **Esforço Pequeno** · ONDA 4

**O que é.** Quando a tela atual esta dentro de um grupo do menu, aquele grupo abre sozinho — correto. Mas o usuario nao consegue mais recolher: clicar no cabecalho do grupo nao fecha nada, e ainda grava 'fechado' na memoria do navegador, de modo que na sessao seguinte o grupo aparece fechado sem motivo aparente. Para quem usa leitor de tela e pior: o grupo esta tecnicamente marcado como aberto, mas a descricao falada do botao diz 'expandir'.

**Como está hoje.** effectiveOpen = isOpen || hasActiveItem controla a abertura, enquanto handleToggle so alterna isOpen e grava esse valor em localStorage ('zapp-sidebar-groups'), lido no mount seguinte. O aria-label usa isOpen; o aria-expanded usa effectiveOpen.

**Evidência.** `src/components/layout/SidebarNavGroup.tsx:40 (hasActiveItem), :41-44 (estado inicial lido do localStorage), :46 (effectiveOpen), :47-53 (handleToggle grava isOpen), :65-66 (aria-expanded usa effectiveOpen e aria-label usa isOpen — contradicao)`

**Como fica na prática.** Estando em Filas, clicar em 'Vendas & CRM' recolhe o grupo (o item Filas continua aceso de outra forma, por exemplo pelo tracinho no cabecalho do grupo). E o leitor de tela sempre fala 'recolher' quando o grupo esta aberto.

**Benefício.** O menu volta a obedecer o clique e o leitor de tela para de contradizer o que esta na tela.

**Implementação.** Em src/components/layout/SidebarNavGroup.tsx:66, trocar isOpen por effectiveOpen no aria-label. Para o recolher: usar effectiveOpen como base do toggle (setIsOpen(!effectiveOpen)) e marcar o grupo com o item ativo por outro meio visual (o estilo text-primary do gatilho ja existe, :61-63).

**Referência.** WCAG 2.2 SC 4.1.2 Name, Role, Value

<a id="a114"></a>

#### 114. Uma tela existe no roteador sem entrada no menu e por isso e sempre negada

`Quebrado hoje` · **Impacto baixo** · **Esforço Pequeno** · ONDA 4

**O que é.** A tela de painel da API publica esta registrada no roteador de views, mas de proposito nao existe no menu — a funcionalidade foi desligada e a tela hoje so mostra o aviso 'API publica temporariamente desativada'. O problema e que a autorizacao nega por omissao: quem abrir o endereco dessa tela recebe 'Acesso restrito', inclusive administradores. A mensagem mente sobre o motivo: nao e falta de permissao, e recurso desativado.

**Como está hoje.** VIEW_MAP registra 'public-api': Views.PublicApiDashboard; nenhuma entrada em getPrimaryNav, getGroups ou getAdvancedNav — ausencia intencional, travada por teste de kill switch. canAccess devolve false para id desconhecido, entao a tela sempre exibe 'Acesso restrito' em vez do aviso de desativacao que o proprio componente carrega.

**Evidência.** `src/pages/ViewRouter.tsx:90 ('public-api' no VIEW_MAP), src/services/navigation.service.ts:198-209 (canAccess: item nao encontrado -> false), :54-168 (nenhum item 'public-api'), src/components/admin/__tests__/PublicApiDashboard.disabled.test.tsx:7-19 (teste que exige a ausencia no menu e o aviso de desativacao)`

**Como fica na prática.** A linha sai do roteador e o endereco passa a cair no 404 normal, com mensagem clara; o aviso 'API publica temporariamente desativada' continua guardado no codigo para quando a funcionalidade voltar. Hoje a tela diz 'sem permissao' para todo mundo, o que e falso.

**Benefício.** Acaba uma tela fantasma que responde com mensagem de permissao enganosa para administradores que tentarem o endereco antigo.

**Implementação.** Remover src/pages/ViewRouter.tsx:90 (e, se ninguem mais importar, o export de src/pages/lazyViews.ts:49), mantendo o componente e o teste de kill switch. Reativar a API publica depois exige voltar com a entrada em getAdvancedNav e ajustar o teste — nao fazer isso sem o dono.

**Nota do verificador.** O fato esta confirmado: ViewRouter.tsx:90 registra 'public-api': Views.PublicApiDashboard; nao ha nenhum item 'public-api' em navigation.service.ts:54-168; e canAccess (:198-209) retorna false para id desconhecido — logo a tela responde 'Acesso restrito' para todo mundo, admin incluido. Mas o achado erra na interpretacao: NAO e 'codigo pronto e inalcancavel'. O componente e um aviso de desligamento — o teste src/components/admin/__tests__/PublicApiDashboard.disabled.test.tsx:7-19 se chama 'PublicApiDashboard kill switch', exige que o id NAO esteja em getAdvancedNav (:9) e que a tela so mostre 'API publica temporariamente desativada', sem token, botao ou endpoint (:12-18). A ausencia no menu e deliberada e protegida por teste; logo a unica saida coerente e remover a linha do roteador, nao criar item de menu. Impacto rebaixado.

---

## Consistencia e padronizacao dos controles de navegacao

18 achados · 7 de impacto alto.

<a id="a119"></a>

#### 119. O cabeçalho padrão já tem botão Voltar pronto e 12 de 13 telas não ligam

`Não existe` · **Impacto alto** · **Esforço Pequeno** · ONDA 1

**O que é.** O componente de cabeçalho que a maioria dos módulos usa já traz um botão de voltar embutido, bastando ligar um interruptor. Hoje apenas uma tela liga esse interruptor; todas as outras ficam sem saída visível no topo, e quem precisou de um voltar fez o seu próprio do zero.

**Como está hoje.** PageHeader aceita showBack e onBack, com retorno ao histórico do navegador quando onBack não é passado. A busca por showBack em src mostra um único uso real: a tela de detalhe de fila. Os outros 12 arquivos que usam PageHeader não passam showBack.

**Evidência.** `src/components/layout/PageHeader.tsx:26-27 e :138-148 (botão existente); src/pages/QueueDetails.tsx:102 (único showBack); usuários de PageHeader sem showBack: src/components/agents/AgentsView.tsx, src/components/tasks/TasksModule.tsx, src/components/queues/QueuesView.tsx, src/components/calls/TelefoniaView.tsx, src/components/connections/ConnectionsView.tsx, src/components/wallet/ClientWalletView.tsx, src/components/whatsapp-flows/WhatsAppFlowsBuilder.tsx, src/components/schedule/ScheduleCalendarView.tsx, src/components/knowledge/KnowledgeBaseView.tsx, src/components/groups/GroupsView.tsx, src/components/meta-capi/MetaCAPIView.tsx, src/components/crm360/CRM360ExplorerView.tsx`

**Como fica na prática.** Em Equipe, Filas, Conexões, Carteira e Base de Conhecimento aparece uma flecha à esquerda do título que devolve o atendente à tela de onde ele veio — exatamente igual em todas, sem nenhuma tela nova ter que inventar nada.

**Benefício.** Doze módulos ganham saída consistente com alteração mínima, sem redesenho.

**Implementação.** Depois de trocar o botão interno do PageHeader por BackControl, ligar showBack nos 12 arquivos; o onBack padrão deve chamar o goBack do histórico de views (evento zapp:navigate), não navigate(-1) de PageHeader.tsx:60.

**Referência.** Nielsen Norman Group - Heurística 3: Controle e liberdade do usuário

<a id="a121"></a>

#### 121. No assistente de campanha dois botões "Voltar" fazem coisas diferentes na mesma tela

`Quebrado hoje` · **Impacto alto** · **Esforço Pequeno** · ONDA 1

**O que é.** Na mesma tela do assistente de campanha convivem uma flecha no alto, que abandona o assistente inteiro, e um botão escrito "Voltar" no rodapé, que apenas recua um passo. Os dois têm a mesma flecha. Quem clica no de cima achando que volta um passo sai do fluxo — com aviso de descarte se houver alteração pendente, e sem aviso nenhum se não houver.

**Como está hoje.** Cabeçalho: botão só com ícone, rótulo falado "Voltar", ação requestExit (sai do assistente; só pede confirmação se houver alteração não salva). Rodapé: botão com texto "Voltar" e a mesma flecha, ação prev (passo anterior). Nenhum dos dois diz na tela qual é qual.

**Evidência.** `src/components/talkx/TalkXCampaignWizard.tsx:196 (ícone, aria-label "Voltar", requestExit); src/components/talkx/TalkXCampaignWizard.tsx:242 (GhostButton icon=ArrowLeft, texto "Voltar", prev); src/components/talkx/TalkXCampaignWizard.tsx:161-164 (requestExit fecha direto quando não há alteração pendente)`

**Como fica na prática.** O botão do topo passa a se chamar "Sair do assistente" (com X, não flecha) e o do rodapé continua "Voltar" com a flecha. Fica óbvio que um fecha e o outro recua.

**Benefício.** Evita perda de rascunho de campanha por clique no botão errado e o atrito do aviso de descarte.

**Implementação.** Em TalkXCampaignWizard.tsx:196 trocar o ArrowLeft por X e o aria-label para "Sair do assistente"; manter o rodapé (linha 242) como o único "Voltar".

**Referência.** Nielsen Norman Group - Heurística 4: Consistência e padrões

<a id="a123"></a>

#### 123. Botões "Voltar" que não fazem nada quando a tela foi aberta por link direto

`Quebrado hoje` · **Impacto alto** · **Esforço Pequeno** · ONDA 1

**O que é.** Cinco lugares resolvem o voltar pedindo ao navegador para recuar uma página. Quando o atendente chega nessas telas por um link colado, por um favorito antigo ou abrindo em nova aba, não existe página anterior: o botão fica visível, clicável e simplesmente não faz nada. É justamente o caso mais comum da tela de endereço inexistente e da tela de acesso negado.

**Como está hoje.** Tela 404 e Aparência chamam o recuo do navegador; Acesso negado e o painel de cache de previews chamam o recuo do roteador; e o cabeçalho padrão, usado por 13 módulos, também cai em recuo do roteador quando a tela não informa para onde voltar. Nenhum desses verifica se existe destino. A 404 e a de acesso negado têm um botão de Início ao lado; Aparência e o painel de cache não têm alternativa nenhuma.

**Evidência.** `src/pages/NotFound.tsx:56 (window.history.back()) com Início em :60-65; src/components/settings/ThemeCustomizer.tsx:37 (window.history.back(), sem alternativa); src/pages/AccessDenied.tsx:80 (navigate(-1)) com Início em :84-87; src/pages/admin/LinkPreviewCachePage.tsx:28 (navigate(-1), sem alternativa); src/components/layout/PageHeader.tsx:57-62 (navigate(-1) como padrão do cabeçalho); src/hooks/system/useNavigationHistory.ts:402-415 (o voltar oficial do app usa o histórico interno de views, não o do navegador)`

**Como fica na prática.** Nessas telas, quando não houver tela anterior o botão "Voltar" não aparece e no lugar fica "Ir para o início". Quando houver, ele volta pelo histórico interno do app, igual ao resto do produto.

**Benefício.** Acaba o beco sem saída em telas de erro, que é exatamente onde o atendente já está frustrado.

**Implementação.** No BackControl, calcular canGoBack a partir do histórico de views (useNavigationHistory) e esconder o controle quando falso; substituir window.history.back()/navigate(-1) nas quatro telas citadas e trocar o padrão de PageHeader.tsx:57-62 pelo goBack do histórico de views, com fallback para a rota inicial.

**Referência.** Nielsen Norman Group - Heurística 3: Controle e liberdade do usuário

**Nota do verificador.** As quatro telas conferem: NotFound.tsx:56 (window.history.back()), ThemeCustomizer.tsx:37 (window.history.back()), AccessDenied.tsx:80 (navigate(-1)), LinkPreviewCachePage.tsx:28 (navigate(-1)); nenhuma checa se existe destino. Também confere que 404 e acesso negado têm botão de Início ao lado (NotFound.tsx:60-65, AccessDenied.tsx:84-87) e as outras duas não. E useNavigationHistory.ts:402-415 confere: o voltar oficial do app usa o histórico interno de views. CORREÇÃO: são CINCO casos, não quatro — o próprio cabeçalho padrão usa navigate(-1) como comportamento padrão quando a tela não passa onBack (PageHeader.tsx:57-62), então qualquer tela que ligar showBack sem onBack herda o mesmo beco sem saída.

<a id="a115"></a>

#### 115. Existem 19 maneiras diferentes de "voltar" no produto

`Inconsistência` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** Cada tela do sistema inventou o seu próprio botão de voltar. Alguns são só uma flecha sem texto, outros têm a palavra "Voltar", outros dizem "Voltar às campanhas" ou "Voltar ao módulo". Uns ficam no canto superior esquerdo, outros dentro do cartão, outros no rodapé. O resultado é que o atendente nunca sabe onde procurar a saída da tela em que está, e precisa reaprender isso em cada módulo.

**Como está hoje.** 19 implementações independentes, nenhuma compartilhando código: barra lateral (flecha redonda de 38px com dica de atalho), cabeçalho padrão (chevron em botão fantasma de 32px), inbox mobile (flecha 20px arredondada), e-mail (flecha 16px), aparência (chevron que chama o histórico do navegador), relatório Talk X (chevron sem moldura, 32px efetivos), assistente de campanha, construtor de segmentos e editor de template (36x36 com borda), campanha agendada (flecha + texto "Voltar às campanhas"), ajuda e artigo de ajuda (link de texto cinza), catálogo (botão contornado), painel de cache de previews, acesso negado, 404, Talk Me e as duas telas de autenticação.

**Evidência.** `src/components/layout/SidebarBackButton.tsx:26-37; src/components/layout/PageHeader.tsx:138-148; src/components/inbox/chat/ChatPanelHeader.tsx:198-201; src/components/email/EmailChatThread.tsx:270-272; src/components/settings/ThemeCustomizer.tsx:32-40; src/components/talkx/report/TalkXCampaignReport.tsx:284-286; src/components/talkx/TalkXCampaignWizard.tsx:196; src/components/talkx/segments/TalkXSegmentBuilder.tsx:193; src/components/talkx/TalkXTemplateEditor.tsx:580-593; src/components/talkx/TalkXCampaignScheduled.tsx:446-452; src/components/talkx/help/TalkXHelpCenter.tsx:183-190; src/components/talkx/help/TalkXHelpArticle.tsx:28-35; src/components/catalog/ContactSelectionStep.tsx:308-310; src/pages/admin/LinkPreviewCachePage.tsx:28-31; src/pages/AccessDenied.tsx:80-83; src/pages/NotFound.tsx:56-59; src/features/talk-me/TalkMeView.tsx:526-528; src/pages/ForgotPassword.tsx:136-141; src/pages/TwoFactorAuth.tsx:92-95`

**Como fica na prática.** Hoje, ao sair do editor de template o atendente clica numa caixinha com chevron no alto; ao sair do relatório de campanha clica num chevron sem moldura alguns pixels mais à esquerda; ao sair da Ajuda tem que achar um texto cinza pequeno. Depois da padronização, em todas essas telas o controle aparece no mesmo lugar (primeiro item da linha do título), com a mesma flecha, mesmo tamanho e o mesmo rótulo falado para leitores de tela.

**Benefício.** O atendente aprende a sair de uma tela uma única vez e isso vale para o produto inteiro; menos cliques errados e menos chamados de "fiquei preso nessa tela".

**Implementação.** Criar src/components/navigation/BackControl.tsx e substituir as 19 implementações citadas. Manter SidebarBackButton como variante (variant="rail") para não mexer na barra lateral.

**Referência.** Nielsen Norman Group - Heurística 4: Consistência e padrões

<a id="a116"></a>

#### 116. Componente único BackControl com 4 variantes (proposta)

`Melhoria` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** Proponho um único componente de voltar, com poucas opções, que cubra todos os casos que hoje estão duplicados. Ele decide sozinho o tamanho do alvo de toque, o ícone, a dica com o atalho e o texto falado para leitores de tela. Quem usa só escolhe a variante e para onde volta.

**Como está hoje.** Não existe nenhum componente compartilhado de voltar. A única peça reutilizável é a SidebarBackButton, usada somente pela barra lateral, em dois pontos (menu expandido e menu recolhido). A pasta src/components/navigation não existe.

**Evidência.** `src/components/layout/SidebarBackButton.tsx:15 (único componente existente); src/components/layout/Sidebar.tsx:110 e :131 (únicos consumidores); busca por BackButton/BackControl em src retorna apenas esse arquivo, a Sidebar e testes; src/components/navigation não existe`

**Como fica na prática.** API proposta: <BackControl to={...} variant="header" | "inline" | "rail" | "footer" label="Voltar às campanhas" shortcut="Alt+←" confirmIfDirty />. variant="header" = flecha só com ícone, 40x40, primeiro item da linha do título (inbox, e-mail, relatório, editor de template, segmentos, aparência). variant="inline" = flecha + rótulo em peso de botão secundário (campanha agendada, catálogo, ajuda). variant="footer" = botão secundário do rodapé do assistente. variant="rail" = o círculo atual da barra lateral. confirmIfDirty reaproveita o aviso de alterações não salvas que hoje só o editor de template e o assistente têm.

**Benefício.** Uma correção de acessibilidade, de tamanho de toque ou de texto passa a valer em todo o produto de uma vez, em vez de 19 lugares; telas novas ganham o voltar certo sem decisão de design.

**Implementação.** Novo src/components/navigation/BackControl.tsx usando Button (ui/button.tsx, size="icon"/"icon-sm") + Tooltip. Migrar nesta ordem: PageHeader.tsx (destrava 13 telas de uma vez), ChatPanelHeader.tsx, EmailChatThread.tsx, ThemeCustomizer.tsx, TalkXCampaignReport.tsx, TalkXTemplateEditor.tsx, TalkXSegmentBuilder.tsx, TalkXCampaignWizard.tsx, TalkXCampaignScheduled.tsx, TalkXHelpCenter/TalkXHelpArticle.tsx, ContactSelectionStep.tsx, TalkMeView.tsx, NotFound.tsx, AccessDenied.tsx, LinkPreviewCachePage.tsx.

**Referência.** Material Design 3 - Top app bar: leading navigation icon

<a id="a120"></a>

#### 120. No celular não existe nenhum botão de voltar: só o gesto de arrastar a borda

`Não existe` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** No desktop existe a flecha de voltar na barra lateral. No celular essa barra não existe e o cabeçalho mobile tem apenas menu, busca, notificações e avatar. A única forma de voltar no celular é arrastar o dedo a partir da borda esquerda da tela, um gesto invisível que ninguém descobre sozinho. A exceção é a conversa aberta no inbox, que tem a sua própria flecha.

**Como está hoje.** O cabeçalho mobile não recebe nem desenha nada de voltar (sem ArrowLeft, Voltar ou goBack no arquivo). A saída mobile existe apenas como gesto de borda configurado no shell, com 20px de borda e 60px de arrasto. A única flecha mobile fica no cabeçalho da conversa.

**Evidência.** `src/components/mobile/MobileHeader.tsx:9-18 (props: menu, busca, notificações, avatar; nenhuma de voltar) e busca por ArrowLeft/Voltar/goBack nesse arquivo volta vazia; src/components/mobile/MobileShell.tsx:68-77 (cabeçalho montado sem voltar); src/components/layout/AppShell.tsx:76-84 (gesto de borda, enabled: isMobile); src/components/inbox/chat/ChatPanelHeader.tsx:198-201 (única flecha mobile)`

**Como fica na prática.** No celular, quando houver tela anterior, aparece uma flecha à esquerda do título no cabeçalho (onde hoje só tem o botão de menu), com 44x44 de área de toque. Quando não houver, o espaço fica com o menu como hoje.

**Benefício.** O atendente no celular deixa de depender de um gesto que não é ensinado em lugar nenhum; menos conversas abandonadas por não saber sair da tela.

**Implementação.** Adicionar prop opcional onBack/canGoBack em MobileHeader e passar o goBack do AppShell via MobileShell (que hoje já recebe currentView/setCurrentView); desenhar BackControl variant="header". Manter o gesto de borda como atalho.

**Referência.** Apple HIG - Navigation bars: provide a visible back control; Material Design 3 - Top app bar

<a id="a127"></a>

#### 127. "Voltar", "Cancelar" e "Fechar" usados como sinônimos, e um diálogo inverte os dois

`Inconsistência` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** As três palavras aparecem com o mesmo significado em telas diferentes: sair sem salvar às vezes é "Cancelar", às vezes "Fechar", às vezes "Voltar". E no aviso de cancelamento de campanha a confusão é grave: o botão de confirmar se chama "Cancelar" (ou seja, cancela a campanha) e o de desistir se chama "Voltar". Quem lê rápido clica em "Cancelar" pensando em desistir e cancela a campanha.

**Como está hoje.** No catálogo de avisos do Talk X, o preset de cancelar campanha tem botão de confirmação rotulado "Cancelar" e botão de desistência rotulado "Voltar"; os outros quatro presets usam "Cancelar" para desistir. O mesmo par invertido está repetido no ciclo de vida da campanha. No construtor de segmentos, a mesma ação de sair (requestExit) aparece como flecha "Voltar" no topo e como "Cancelar" no rodapé. Painéis de análise e de supressão fecham com "Fechar".

**Evidência.** `src/components/talkx/kit/dialogPresets.ts:55-61 (confirmLabel 'Cancelar', cancelLabel 'Voltar'); src/components/talkx/kit/dialogPresets.ts:39, :46, :53, :66 (demais presets: cancelLabel 'Cancelar'); src/components/talkx/useTalkXLifecycle.tsx:148-149 (confirmLabel 'Cancelar', cancelLabel 'Voltar'); src/components/talkx/segments/TalkXSegmentBuilder.tsx:193 (flecha "Voltar", requestExit) e :207 (GhostButton "Cancelar", mesmo requestExit); src/components/talkx/TalkXAnalytics.tsx:610 e src/components/talkx/suppression/SuppressionReasonsDialog.tsx:71 ("Fechar")`

**Como fica na prática.** Padrão proposto: "Voltar" = ir para a tela anterior; "Cancelar" = desistir do que estou preenchendo, sem salvar; "Fechar" = fechar um painel que não está pedindo decisão. No aviso de cancelamento da campanha os botões passam a ser "Cancelar a campanha" (confirmar) e "Manter a campanha" (desistir), sem a palavra "Voltar".

**Benefício.** Elimina o risco real de cancelar uma campanha por engano e torna previsível o que cada botão faz antes do clique.

**Implementação.** Reescrever os rótulos em dialogPresets.ts:55-61 e useTalkXLifecycle.tsx:148-149; alinhar TalkXSegmentBuilder.tsx:207 com o controle do topo (linha 193); registrar o vocabulário em docs/agentes (ou no kit do Talk X) como regra de copy.

**Referência.** Nielsen Norman Group - Confirmation dialogs: rotule os botões com a ação, não com Sim/Não

<a id="a117"></a>

#### 117. Duas flechas diferentes para a mesma ação de voltar

`Inconsistência` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** Metade das telas usa uma flecha reta para voltar e a outra metade usa um "sinal de menor" (chevron). São dois desenhos diferentes para exatamente a mesma ação, o que faz o atendente achar que são coisas distintas (ex.: que o chevron volta um item e a flecha sai da tela).

**Como está hoje.** Flecha reta (ArrowLeft) em: barra lateral, inbox mobile, e-mail, assistente de campanha, construtor de segmentos, campanha agendada, ajuda, artigo de ajuda, catálogo, Talk Me, painel de cache, 404, acesso negado e as duas telas de autenticação. Chevron (ChevronLeft) em: cabeçalho padrão, aparência, relatório Talk X e editor de template. O indicador do gesto de arrastar na borda usa um terceiro desenho, um chevron em SVG escrito à mão.

**Evidência.** `src/components/layout/SidebarBackButton.tsx:36 (ArrowLeft); src/components/layout/PageHeader.tsx:146 (ChevronLeft); src/components/settings/ThemeCustomizer.tsx:39 (ChevronLeft); src/components/talkx/report/TalkXCampaignReport.tsx:285 (ChevronLeft); src/components/talkx/TalkXTemplateEditor.tsx:592 (ChevronLeft); src/components/talkx/TalkXCampaignWizard.tsx:196 (ArrowLeft); src/hooks/ui/useSwipeNavigation.ts:55-57 (SVG inline de chevron)`

**Como fica na prática.** Regra proposta: flecha reta = sair desta tela / voltar na navegação. Chevron = andar um passo dentro de uma lista (página anterior, contato anterior, mês anterior). Com isso, aparência, relatório Talk X, editor de template e o cabeçalho padrão trocam o chevron pela flecha, e o indicador do gesto de borda passa a usar a mesma flecha.

**Benefício.** O atendente reconhece o botão de sair da tela pelo desenho, sem ler o rótulo; reduz hesitação em telas onde há vários controles de seta juntos.

**Implementação.** Fixar o ícone dentro de BackControl (sem prop de ícone) e trocar o SVG inline de useSwipeNavigation.ts:55-57 pelo mesmo path da flecha.

**Referência.** Nielsen Norman Group - Icon usability: um ícone, um significado

<a id="a118"></a>

#### 118. O chevron da esquerda tem 4 significados diferentes no produto

`Inconsistência` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** O mesmo desenho de seta para esquerda é usado hoje para sair da tela, para ir à página anterior de uma tabela, para ver o contato anterior, para o mês anterior do calendário e para a foto anterior de um story. Em telas que têm dois desses controles ao mesmo tempo, dois botões visualmente iguais fazem coisas diferentes.

**Como está hoje.** Mesmo ícone ChevronLeft em: voltar de tela (cabeçalho padrão, aparência, relatório Talk X, editor de template), página anterior (tabelas do Talk X, lista de e-mails), item anterior (painel de contato, carrossel de contatos), mês anterior (calendário) e mídia anterior (visualizador de stories).

**Evidência.** `src/components/talkx/kit/table.tsx:20 ("Página anterior"); src/components/email/EmailThreadList.tsx:252 ("Página anterior"); src/components/contacts/ContactDetailPanel.tsx:526-534 ("Ver contato anterior"); src/components/contacts/ContactExploreRail.tsx:198-206 ("Contato anterior no carrossel"); src/components/schedule/ScheduleCalendarView.tsx:193-196 ("Mês anterior"); src/components/inbox/contact-details/StoryViewer.tsx:267; src/components/layout/PageHeader.tsx:145-146 ("Voltar")`

**Como fica na prática.** No relatório de campanha, o chevron do canto esquerdo sai do relatório e o chevron da tabela de destinatários só volta uma página da lista — iguais na tela. Com a regra do achado anterior, o de sair vira flecha reta e os de lista continuam chevron, ficando visivelmente distintos.

**Benefício.** Evita o clique errado que faz o atendente perder o relatório ou o filtro que montou.

**Implementação.** Aplicar a regra de ícones ao migrar para BackControl; os controles de paginação/carrossel permanecem como estão (já usam rótulo 'Página anterior'/'anterior').

**Referência.** Nielsen Norman Group - Heurística 2: Correspondência entre o sistema e o mundo real

<a id="a122"></a>

#### 122. Botão de voltar ocupando o lugar da ação principal

`Inconsistência` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** No assistente de campanha, quando o atendente entra num passo a partir da revisão final, o botão de maior destaque do rodapé (grande, colorido, que normalmente diz "Continuar") passa a ser um "Voltar à revisão". Um controle de navegação assume o peso visual reservado à ação que faz a campanha avançar.

**Como está hoje.** No rodapé, se existe passo de retorno, o botão principal grande (fundo cheio na cor primária, altura 44) com flecha para a esquerda e o rótulo "Voltar à revisão" substitui o "Continuar"; ao mesmo tempo já existe um "Voltar" secundário à esquerda no mesmo rodapé.

**Evidência.** `src/components/talkx/TalkXCampaignWizard.tsx:260-268 (PrimaryButton size="lg" icon=ArrowLeft "Voltar à revisão" no lugar do "Continuar"); src/components/talkx/TalkXCampaignWizard.tsx:17 (PrimaryButton vem de dashboard/overview/DashboardCard); src/components/dashboard/overview/DashboardCard.tsx:264-277 (fundo cheio bg-primary, peso de ação principal); src/components/talkx/TalkXCampaignWizard.tsx:242 (o "Voltar" secundário coexistindo)`

**Como fica na prática.** "Voltar à revisão" passa a ser um botão secundário (contorno), e o lugar colorido do rodapé fica livre para "Salvar e voltar à revisão", que é a ação que de fato conclui o ajuste.

**Benefício.** O atendente volta a identificar na hora qual botão faz a campanha andar, o que reduz campanhas paradas em rascunho.

**Implementação.** Trocar PrimaryButton por GhostButton/Button variant="outline" nessa ramificação de TalkXCampaignWizard.tsx:260-268, ou renomear a ação principal para incluir o salvamento.

**Referência.** Material Design 3 - Button hierarchy: filled = ação principal única por tela

**Nota do verificador.** O comportamento confere: TalkXCampaignWizard.tsx:260-268 — quando existe returnTo e o passo é menor que 4, o <PrimaryButton size="lg" icon={ArrowLeft}>Voltar à revisão</PrimaryButton> ocupa o lugar do "Continuar", e o "Voltar" secundário já está à esquerda no mesmo rodapé (linha 242). MAS a evidência do componente está errada: o PrimaryButton usado aqui vem de src/components/dashboard/overview/DashboardCard.tsx:264-277 (import na linha 17 do wizard) — fundo cheio bg-primary, sem glow. O primitives.tsx:126-138 citado é outro componente (TalkXPrimaryButton, esse sim com glow) e não é o usado nessa tela. Corrigi a evidência e tirei a menção a glow.

<a id="a124"></a>

#### 124. Área de toque dos controles de voltar varia de 28px a 44px e algumas encolhem no celular

`Quebrado hoje` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** O tamanho do alvo de clique dos botões de navegação não segue regra: vai de 28 a 44 pixels. Pior, alguns controles ficam MENORES em telas pequenas, onde o dedo é menos preciso, e os botões redondos de 38px da barra lateral recolhida não ganham reforço nenhum no toque. Em celular isso significa errar o botão e disparar outra ação.

**Como está hoje.** Barra lateral: 28x28 na versão expandida (com reforço para 44 em ponteiro de toque) e 38x38 na recolhida (sem reforço). Assistente de campanha, segmentos e editor de template: 36x36 fixos, sem reforço de toque. Relatório Talk X: 32x32 efetivos (6px de espaçamento em volta de um ícone de 20px). Navegação entre contatos: 30x30 que cai para 28x27 abaixo de 560px de largura. Carrossel de contatos: 30x30 que sobe para 42x42 no toque. O botão padrão do sistema já tem a regra de 44 no toque, mas os controles escritos à mão não a usam.

**Evidência.** `src/components/layout/SidebarBackButton.tsx:30-32 (38px sem reforço; 28px com reforço só em pointer:coarse); src/components/talkx/TalkXCampaignWizard.tsx:196 (h-9 w-9); src/components/talkx/TalkXTemplateEditor.tsx:590 (h-9 w-9); src/components/talkx/report/TalkXCampaignReport.tsx:284-285 (p-1.5 + ícone w-5 h-5 = 32px); src/components/contacts/ContactDetailPanel.tsx:528-531 (30px, 28x27 abaixo de 560px); src/components/contacts/ContactExploreRail.tsx:200-203 (30px, 42px no toque); src/components/ui/button.tsx:14-15 e :36-41 (regra ALVO_TOQUE_GROSSO disponível e não usada pelos controles manuais)`

**Como fica na prática.** Todo controle de navegação passa a ter no mínimo 40x40 no mouse e 44x44 no toque, sem nunca diminuir em tela pequena — inclusive a navegação entre contatos, que hoje encolhe justamente no celular.

**Benefício.** Menos toques errados em celular, principalmente no painel de contato e nas telas do Talk X.

**Implementação.** Aplicar ALVO_TOQUE_GROSSO (ui/button.tsx:14) dentro do BackControl, incluir o reforço na variante recolhida da barra lateral (SidebarBackButton.tsx:31) e corrigir ContactDetailPanel.tsx:531 removendo a redução max-[559px].

**Referência.** WCAG 2.2 SC 2.5.8 Target Size (Minimum) e SC 2.5.5 Target Size (Enhanced); Apple HIG 44pt

**Nota do verificador.** A dispersão de tamanhos confere, mas dois detalhes estavam imprecisos. (1) Na barra lateral o reforço de 44px em ponteiro de toque está SÓ na variante expandida de 28px (SidebarBackButton.tsx:32); a variante recolhida de 38px (linha 31) não tem reforço nenhum. (2) O relatório Talk X não fica "sem altura mínima": p-1.5 em volta de um ícone de 20px dá 32x32 efetivos (TalkXCampaignReport.tsx:284-285) — pequeno, mas não indefinido. O resto confere exatamente: h-9 w-9 (36px) sem reforço no assistente (:196), segmentos (:193) e editor de template (:590); 30x30 caindo para 28x27 abaixo de 560px no painel de contato (ContactDetailPanel.tsx:528-531); 42x42 no toque no carrossel (ContactExploreRail.tsx:203); e a regra ALVO_TOQUE_GROSSO existe em button.tsx:14-15 e é aplicada nos tamanhos default/sm/icon/icon-sm (:36-41), mas não nos botões escritos à mão.

<a id="a125"></a>

#### 125. Só um botão de voltar no produto ensina o atalho de teclado

`Melhoria` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** A flecha da barra lateral mostra, ao passar o mouse, a dica "Voltar (Alt + ←)". Nenhum dos outros 18 controles de voltar mostra dica nem menciona o atalho. Quem trabalha o dia inteiro no Talk X ou no inbox nunca descobre que pode voltar pelo teclado, que é muito mais rápido que buscar o botão.

**Como está hoje.** SidebarBackButton envolve o botão em tooltip com o texto do atalho — é o único lugar do produto onde a string "Voltar (Alt + ←)" existe. Os demais controles têm apenas rótulo falado (aria-label "Voltar") e nenhum title/tooltip; os de texto não têm nem isso.

**Evidência.** `src/components/layout/SidebarBackButton.tsx:24-42 (único com Tooltip e o texto "Voltar (Alt + ←)" na linha 40; busca pela string em src não retorna outro lugar); src/components/talkx/TalkXCampaignWizard.tsx:196, src/components/talkx/TalkXTemplateEditor.tsx:589, src/components/talkx/report/TalkXCampaignReport.tsx:284, src/components/email/EmailChatThread.tsx:270, src/components/inbox/chat/ChatPanelHeader.tsx:199 (aria-label sem tooltip)`

**Como fica na prática.** Passar o mouse sobre qualquer flecha de voltar mostra "Voltar (Alt + ←)"; nos controles com rótulo visível, o atalho aparece na dica em vez de poluir o texto do botão.

**Benefício.** Atendentes experientes ganham velocidade sem treinamento; a dica também esclarece o que o ícone faz para quem é novo.

**Implementação.** Embutir Tooltip + texto do atalho no BackControl (prop shortcut com padrão "Alt+←"), reaproveitando o padrão de ui/tooltip já usado na Sidebar.

**Referência.** Material Design 3 - Tooltips para icon buttons

<a id="a126"></a>

#### 126. O atalho de voltar não está na lista de atalhos e disputa o Esc com outra função

`Não existe` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** O produto tem uma tela de atalhos de teclado onde o atendente vê e personaliza cada combinação. O atalho de voltar (Alt + seta esquerda), o de avançar e o Esc que volta de tela não estão nessa lista: foram escritos em código separado. Por isso não aparecem na ajuda, não podem ser trocados e o Esc acaba concorrendo com o Esc que serve para limpar seleção.

**Como está hoje.** O catálogo de atalhos (com categoria "navegação") lista busca global, próxima/anterior conversa, ir para Inbox, Dashboard e outros, mas não tem nenhuma entrada de voltar; busca por "volt"/"back"/"ArrowLeft" nesse arquivo volta vazia. O voltar vive num hook próprio que escuta a janela direto, e o mesmo arquivo usa Esc para voltar quando não há diálogo aberto, enquanto o catálogo registra Esc como "Limpar seleção". A tela de personalização de atalhos existe e lê apenas o catálogo.

**Evidência.** `src/hooks/shortcuts/defaultShortcuts.ts:26-33 (categoria navigation sem voltar) e busca por volt/back/ArrowLeft nesse arquivo sem resultado; src/hooks/ui/useKeyboardNavigation.ts:21-35 (Alt+←, Alt+→, Esc e Alt+Home fora do catálogo, ouvindo a janela em :37); src/hooks/shortcuts/defaultShortcuts.ts:44 (Esc = clear-selection); src/components/settings/KeyboardShortcutsSettings.tsx:7-9 (a tela só lê o catálogo)`

**Como fica na prática.** Na tela de atalhos aparecem três novas linhas na seção Navegação: "Voltar — Alt + ←", "Avançar — Alt + →" e "Ir para o inbox — Alt + Home", personalizáveis como as outras. E é definido que, com itens selecionados, Esc limpa a seleção; sem seleção, Esc volta.

**Benefício.** Atalho descoberto e ajustável pelo atendente, e fim do comportamento imprevisível do Esc em telas com seleção.

**Implementação.** Registrar as três entradas em src/hooks/shortcuts/defaultShortcuts.ts e fazer useKeyboardNavigation.ts consumir o registro (ou expor executores) em vez de escutar a janela por conta própria; ordenar a precedência do Esc.

**Referência.** WCAG 2.2 SC 2.1.1 Keyboard; Nielsen - Flexibilidade e eficiência de uso

<a id="a128"></a>

#### 128. Tamanhos, raios e espaçamentos dos controles de navegação escritos à mão, fora do tema

`Inconsistência` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** Os botões de navegação usam medidas cravadas no código, cada tela com a sua: 38 pixels aqui, 28 ali, 7 pixels de canto arredondado em outro lugar. O tema do produto tem uma tabela oficial de cantos e medidas que esses controles ignoram — e o botão de navegação entre contatos usa um canto de 7px que não existe nem na tabela global nem na tabela do próprio módulo de contatos. Resultado: quando a identidade visual muda (skin), os controles de navegação não acompanham.

**Como está hoje.** Barra lateral usa w-[38px]/h-[38px] com rounded-full (recolhida) e w-[28px]/h-[28px] com rounded-md (expandida); Talk X usa h-9 w-9 com rounded-lg; relatório usa p-1.5 com rounded-lg; navegação de contato usa rounded-[7px] com cores próprias do módulo. O tema define radius-xs/sm/md/lg/xl/2xl e radius-full como tokens, e o módulo de contatos define os seus próprios raios (11px, 13px, 17px) — nenhum deles é 7px.

**Evidência.** `src/components/layout/SidebarBackButton.tsx:30-32 (w-[38px]/h-[38px] rounded-full; w-[28px]/h-[28px] rounded-md); src/components/talkx/TalkXCampaignWizard.tsx:196 (h-9 w-9 rounded-lg); src/components/talkx/report/TalkXCampaignReport.tsx:284 (p-1.5 rounded-lg); src/components/contacts/ContactDetailPanel.tsx:528 (rounded-[7px]); src/styles/tokens.css:5-12 (escala de raios) e :417-419 (raios próprios de contatos: 11/13/17px)`

**Como fica na prática.** Todos os controles de navegação passam a herdar altura e canto do tema: trocar a skin arredonda ou quadra todos juntos, sem ninguém lembrar de 19 arquivos.

**Benefício.** Troca de identidade visual e ajustes de densidade passam a ser uma mudança de uma linha, sem telas desalinhadas.

**Implementação.** Centralizar as medidas no BackControl usando os tokens de src/styles/tokens.css (via classes do tema) e adicionar tokens de altura de controle (ex.: --control-h-sm/md) se necessário; remover os valores entre colchetes dos arquivos migrados, inclusive o rounded-[7px] de ContactDetailPanel.tsx:528.

**Referência.** Material Design 3 - Design tokens

**Nota do verificador.** O problema confere e é um pouco PIOR do que descrito. SidebarBackButton.tsx:30-32 usa w-[38px] h-[38px] rounded-full na variante recolhida e w-[28px] h-[28px] rounded-md na expandida (a evidência original escreveu "w-[38px], h-[28px]", misturando as duas variantes). Wizard :196 h-9 w-9 rounded-lg; relatório :284 p-1.5 rounded-lg; ContactDetailPanel.tsx:528 rounded-[7px]. tokens.css:5-12 define a escala de raios (4/6/8/12/16/24px + full) e tokens.css:417-419 define os raios próprios do módulo de contatos (11px, 13px, 17px) — ou seja, o rounded-[7px] do botão de contato não bate nem com a escala global nem com os tokens do próprio módulo. Corrigi esse ponto.

<a id="a129"></a>

#### 129. As telas recebem o comando de voltar do app, mas ninguém usa

`Não existe` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** O app já entrega para cada tela a informação de "existe tela anterior" e a função de voltar, além da trilha de onde o atendente passou. Esse encanamento chega ao distribuidor de telas e para ali: nenhuma tela consome. Por isso cada módulo teve que criar o próprio voltar, muitas vezes usando o histórico do navegador em vez do histórico do app.

**Como está hoje.** O distribuidor de views recebe canGoBack, canGoForward, onGoBack, onGoForward e breadcrumbTrail e só os repassa para o mapa de "views especiais", que hoje tem uma única entrada (conquistas), a qual usa apenas o id do usuário. As 56 views do mapa normal são montadas sem nenhuma prop.

**Evidência.** `src/pages/ViewRouter.tsx:21-25 (props de navegação); src/pages/ViewRouter.tsx:106-112 (SPECIAL_VIEWS com uma entrada que usa só props.userId); src/pages/ViewRouter.tsx:158-166 (views normais montadas sem props, <ViewComponent /> na linha 163); src/components/layout/AppShell.tsx:147-156 (passagem das props)`

**Como fica na prática.** Em vez de cada tela inventar o seu voltar, o app expõe isso por contexto e qualquer tela (ou o cabeçalho padrão) pede "posso voltar? volte" — mesmo comportamento do botão da barra lateral, dos atalhos e do gesto de borda.

**Benefício.** Um único comportamento de voltar em todo o produto e menos código duplicado para manter.

**Implementação.** Criar um contexto de navegação (ex.: NavigationContext com canGoBack/goBack/breadcrumbTrail) alimentado em AppShell.tsx:147-156, consumido por BackControl e PageHeader; remover as props mortas de ViewRouter.tsx:21-25.

**Nota do verificador.** O achado se sustenta, só com as linhas levemente deslocadas. ViewRouter.tsx:18-27 declara as props (canGoBack/canGoForward/onGoBack/onGoForward/breadcrumbTrail nas linhas 21-25); SPECIAL_VIEWS está em :106-112 com uma única entrada (achievements) que usa apenas props.userId; as views do mapa normal são montadas sem nenhuma prop em :158-166 (<ViewComponent /> na linha 163); AppShell passa tudo em :147-156 (não 148-157). Corrigi as duas faixas de linha.

<a id="a130"></a>

#### 130. O produto sabe de onde o atendente veio, mas quase nunca mostra

`Não existe` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** O app guarda a trilha das últimas telas visitadas, pronta para ser exibida, e essa trilha nunca é desenhada em lugar nenhum. Em paralelo, três módulos escrevem a própria trilha à mão: no cabeçalho padrão ela é clicável quando a tela se lembra de informá-la, no Talk X existe uma trilha própria (clicável em um lugar, decorativa em outro) e na campanha agendada é só texto colorido sem link. Em fluxos de três níveis (lista de campanhas, campanha, relatório) o atendente não tem um caminho confiável para pular de volta.

**Como está hoje.** A trilha automática é calculada e passada do shell até o distribuidor de telas, e para lá: nenhum componente a renderiza (busca por breadcrumbTrail só acha declaração, repasse e teste). As migalhas que aparecem na tela são três implementações manuais e independentes: as do cabeçalho padrão (cada tela passa a lista), a do Talk X (clicável no monitor de campanha, apenas decorativa no assistente) e a da campanha agendada (texto sem link).

**Evidência.** `src/hooks/system/useNavigationHistory.ts:433-444 (trilha calculada); src/pages/Index.tsx:119 e src/components/layout/AppShell.tsx:154 (trilha repassada); src/pages/ViewRouter.tsx:25 e :156 (último ponto, sem consumidor — busca por breadcrumbTrail em src não acha renderização); src/components/layout/PageHeader.tsx:80-130 (migalhas manuais por tela); src/components/talkx/kit/primitives.tsx:46 (ModuleBreadcrumb próprio do Talk X) usado em src/components/talkx/TalkXView.tsx:642 (clicável) e src/components/talkx/TalkXCampaignWizard.tsx:185 (sem clique); src/components/talkx/TalkXCampaignScheduled.tsx:453-458 (trilha como texto sem link)`

**Como fica na prática.** Ao lado da flecha de voltar aparece "Talk X › Campanhas › Relatório", com as duas primeiras clicáveis, igual em todo o produto. O atendente vê de onde veio e pula direto para o nível que quer, em vez de clicar voltar três vezes — e as três trilhas escritas à mão deixam de existir.

**Benefício.** Orientação imediata em fluxos profundos (Talk X, catálogo, admin), menos cliques para chegar onde quer e uma só trilha para manter.

**Implementação.** Renderizar a trilha a partir do contexto de navegação (mesmo contexto do achado anterior) usando ui/breadcrumb já existente, no cabeçalho padrão; traduzir ids de view para rótulos com o NavigationService; migrar ModuleBreadcrumb (primitives.tsx:46) e o texto de TalkXCampaignScheduled.tsx:453-458 para esse mesmo componente.

**Referência.** Nielsen Norman Group - Breadcrumbs: 11 design guidelines

**Nota do verificador.** A trilha automática existe (useNavigationHistory.ts:433-444), é repassada por Index.tsx:119 → AppShell.tsx:154 → ViewRouter.tsx:25/:156 e NUNCA é desenhada: busca por breadcrumbTrail em todo o src só encontra declaração, repasse e um teste. Isso confere. CORREÇÃO do "nunca mostra": o Talk X já desenha uma trilha feita à mão (ModuleBreadcrumb, src/components/talkx/kit/primitives.tsx:46), usada em TalkXCampaignWizard.tsx:185 e em TalkXView.tsx:642 — esta última com onItemClick, portanto clicável. O cabeçalho padrão também desenha migalhas reais quando a tela as informa (PageHeader.tsx:80-130). E TalkXCampaignScheduled.tsx:453-458 confere: trilha como texto sem link. Então a lacuna é a trilha automática não aproveitada e a inconsistência entre três formas de migalha, não ausência total.

<a id="a131"></a>

#### 131. Resposta ao clique e ao toque diferente entre os botões de navegação

`Melhoria` · **Impacto baixo** · **Esforço Pequeno** · ONDA 4

**O que é.** Os botões padrão do sistema reagem ao clique com uma leve compressão, dando a sensação física de que o toque foi registrado. Os botões de navegação escritos à mão não fazem nada ao ser pressionados: só mudam de cor quando o mouse passa por cima. No celular, onde não existe "passar o mouse", o atendente toca e não vê resposta nenhuma até a tela trocar.

**Como está hoje.** O botão padrão aplica compressão no estado pressionado e transição própria. Os controles de voltar do assistente, dos segmentos e do relatório declaram apenas mudança de fundo no hover, sem estado pressionado. A barra lateral tem transição de cor, sem compressão.

**Evidência.** `src/components/ui/button.tsx:18 (active:scale-[0.97] e transition-all no botão padrão); src/components/talkx/TalkXCampaignWizard.tsx:196 e src/components/talkx/segments/TalkXSegmentBuilder.tsx:193 (só hover:bg-muted/50); src/components/talkx/report/TalkXCampaignReport.tsx:284 (só hover:bg-muted/50); src/components/layout/SidebarBackButton.tsx:29 (transition-colors, sem estado pressionado)`

**Como fica na prática.** Ao tocar a flecha de voltar no celular ela afunda levemente e volta, confirmando o toque mesmo que a troca de tela demore meio segundo.

**Benefício.** Sensação de produto responsivo e menos toques repetidos em telas com carregamento lento.

**Implementação.** Construir o BackControl sobre ui/button.tsx (que já traz active:scale e transição) em vez de <button> cru; respeitar redução de movimento onde o projeto já usa useReducedMotion.

**Referência.** Material Design 3 - State layers (hover, focus, pressed)

<a id="a132"></a>

#### 132. Dois visuais de foco concorrentes no mesmo tipo de botão

`Inconsistência` · **Impacto baixo** · **Esforço Pequeno** · ONDA 4

**O que é.** Quem navega por teclado vê um contorno diferente dependendo do botão: o padrão do produto é um halo de quatro pixels na cor primária, mas a flecha da barra lateral desenha o seu próprio anel mais fino e translúcido. Em modos de alto contraste isso fica visível como dois estilos de foco no mesmo produto.

**Como está hoje.** A folha de estilos base aplica a todos os botões um contorno de 2px na cor de fundo mais 4px na cor primária. A flecha da barra lateral sobrescreve esse contorno com o seu próprio anel de 2px a 50% de opacidade na cor primária — o mesmo padrão copiado nos botões de recolher e expandir o menu, ao lado dela.

**Evidência.** `src/styles/base.css:217-223 (foco padrão de botões: 2px + 4px primária); src/components/layout/SidebarBackButton.tsx:29 (focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:outline-none); src/components/layout/Sidebar.tsx:114 e :124 (mesmo anel próprio nos controles vizinhos); src/styles/diversity-overrides.css:84-88 (o tema diversity reafirma o foco global)`

**Como fica na prática.** Tirando o anel próprio, a flecha de voltar passa a mostrar o mesmo halo de foco de qualquer outro botão do produto, sem surpresa ao tabular.

**Benefício.** Navegação por teclado consistente e previsível, e uma única regra de foco para manter.

**Implementação.** Remover as classes de focus-visible próprias do SidebarBackButton.tsx:29 (e, no mesmo PR, dos controles de Sidebar.tsx:114 e :124) e deixar o foco global de base.css:217-223 valer; conferir contraste no tema diversity (src/styles/diversity-overrides.css:84-88 já trata esse caso).

**Referência.** WCAG 2.2 SC 2.4.11 Focus Appearance / SC 2.4.7 Focus Visible

---

## Acessibilidade e inclusao na navegacao

18 achados · 5 de impacto alto.

<a id="a133"></a>

#### 133. Ao trocar de tela o foco do teclado não vai para o conteúdo novo

`Quebrado hoje` · **Impacto alto** · **Esforço Pequeno** · ONDA 1

**O que é.** Quando alguém que usa teclado (ou leitor de tela) clica num item do menu, a tela nova aparece mas o cursor de teclado continua parado no menu lateral. Para chegar ao primeiro botão da tela que acabou de abrir, a pessoa precisa percorrer com Tab todo o menu novamente — e o menu tem dezenas de itens, favoritos, grupos e os controles do rodapé. Na prática, cada navegação custa dezenas de toques de Tab a mais. A estrutura para resolver já existe: a área de conteúdo já está preparada para receber o foco.

**Como está hoje.** Nenhum ponto do app move o foco ao trocar de view. O <main id="main-content"> já tem tabIndex={-1} e anel de foco próprio, mas só o link 'pular para conteúdo' o usa como destino. O ViewRouter apenas anuncia o nome da tela para o leitor de tela.

**Evidência.** `src/components/layout/AppShell.tsx:124-130 (main com id="main-content", tabIndex={-1} na linha 128 e focus:outline-2 na 130); src/pages/ViewRouter.tsx:123-125 (único efeito por troca de view: só anuncia); busca por '\.focus()' em src/components/layout/ e src/pages/ retornou vazio`

**Como fica na prática.** Pessoa aperta Enter em 'Catálogo' no menu. A tela de Catálogo abre e o leitor de tela diz 'Conteúdo principal, Catálogo' — o foco pousa no começo da nova tela. O próximo Tab leva ao primeiro filtro do catálogo, não de volta ao item 'Dashboard' do menu.

**Benefício.** Navegar por teclado deixa de custar dezenas de toques por tela; o leitor de tela passa a ler a tela nova em vez de repetir o menu.

**Implementação.** No ViewRouter (ou no AppShell), num useEffect dependente de currentView, chamar document.getElementById('main-content')?.focus({ preventScroll: true }), pulando o primeiro render. O alvo já tem tabIndex={-1} (AppShell.tsx:128) e anel de foco (AppShell.tsx:130).

**Referência.** WCAG 2.2 SC 2.4.3 (Ordem de foco) e SC 2.4.1

<a id="a134"></a>

#### 134. Esc fecha o diálogo de confirmação e, no mesmo toque, navega para a tela anterior

`Quebrado hoje` · **Impacto alto** · **Esforço Pequeno** · ONDA 1

**O que é.** Esc tem dois donos ao mesmo tempo: fechar o que está aberto e voltar para a tela anterior. A proteção que impede o 'voltar' quando há um diálogo aberto só reconhece diálogos comuns — não reconhece os diálogos de confirmação (os 'tem certeza que quer excluir?'), nem menus suspensos, nem seletores. Resultado: quem aperta Esc para cancelar uma confirmação cancela a ação e é jogado para outra tela, perdendo o lugar onde estava.

**Como está hoje.** O guarda do Esc consulta só '[data-state="open"][role="dialog"]'. Os diálogos de confirmação do projeto são Radix AlertDialog, que renderiza role="alertdialog" — e aparecem em 65 arquivos. Menus suspensos (role="menu") e seletores (role="listbox") também ficam fora do guarda.

**Evidência.** `src/hooks/ui/useKeyboardNavigation.ts:28 (seletor só com role="dialog") e :29-31 (goBack); src/components/ui/alert-dialog.tsx:2 e :28-41 (Radix AlertDialog → role="alertdialog"); 65 arquivos em src/ usam AlertDialogContent`

**Como fica na prática.** Na lista de contatos a pessoa clica em excluir, abre 'Confirmar exclusão?', aperta Esc. Hoje: o diálogo fecha e a tela muda para a anterior. Depois do ajuste: o diálogo fecha e a pessoa continua exatamente na lista de contatos.

**Benefício.** Cancelar uma confirmação deixa de tirar a pessoa da tela; fim dos 'saltos' inexplicáveis para quem usa teclado.

**Implementação.** Em useKeyboardNavigation.ts:28, trocar o seletor por '[data-state="open"][role="dialog"],[data-state="open"][role="alertdialog"],[data-state="open"][role="menu"],[data-state="open"][role="listbox"]'.

**Referência.** WCAG 2.2 SC 3.2.2 (Mudança sob demanda) e SC 2.4.3

<a id="a136"></a>

#### 136. Alt+← e Alt+→ são capturados até dentro de campos de texto

`Quebrado hoje` · **Impacto alto** · **Esforço Pequeno** · ONDA 1

**O que é.** Os atalhos de voltar e avançar são capturados em qualquer lugar da tela, inclusive enquanto a pessoa está escrevendo numa mensagem ou num campo de busca. No Mac, Option+← e Option+→ são justamente o atalho para andar palavra por palavra dentro de um texto; aqui esse atalho é bloqueado e a pessoa é levada para outra tela no meio da digitação — perdendo o rascunho de vista. O próprio código já calcula se o foco está num campo de texto, mas só usa essa informação no Esc.

**Como está hoje.** O handler calcula isInput na linha 19 e o usa apenas no ramo do Escape (linha 27). Os ramos de Alt+ArrowLeft (21-23), Alt+ArrowRight (24-26) e Alt+Home (32-35) chamam preventDefault() e navegam sem consultar isInput. O atalho de navegação por letras (useNavShortcuts) faz a verificação certa e sai quando o foco está num campo.

**Evidência.** `src/hooks/ui/useKeyboardNavigation.ts:19 (isInput calculado), :21-26 e :32-35 (Alt sem o guarda), :27 (único uso de isInput); src/hooks/ui/useNavShortcuts.ts:36-37 (o guarda correto)`

**Como fica na prática.** Atendente escrevendo uma resposta aperta Option+← para corrigir uma palavra atrás: o cursor anda uma palavra, como em qualquer editor, e ninguém troca de tela. Fora dos campos de texto, Alt+← continua voltando.

**Benefício.** Escrever mensagens volta a funcionar normalmente no Mac; ninguém mais perde o texto por trocar de tela sem querer.

**Implementação.** Em useKeyboardNavigation.ts, adicionar `if (isInput) return;` no topo do handler (ou `&& !isInput`) nos ramos de Alt+ArrowLeft, Alt+ArrowRight e Alt+Home, igual ao padrão de useNavShortcuts.ts:36-37.

**Referência.** WCAG 2.2 SC 2.1.4 (Atalhos de caractere) e SC 3.2.2

<a id="a144"></a>

#### 144. O botão 'Reduzir Movimento' do próprio app não desliga a animação de troca de telas

`Quebrado hoje` · **Impacto alto** · **Esforço Pequeno** · ONDA 1

**O que é.** O painel de Acessibilidade tem um interruptor 'Reduzir Movimento'. Ele desliga as animações feitas com CSS, mas não desliga as duas animações do shell de navegação: o deslizamento/fade da troca de views e o cross-fade da troca de rota. Essas duas só obedecem à configuração do sistema operacional. Quem liga a opção dentro do app — porque não sabe mexer no sistema, ou porque usa um computador compartilhado — continua recebendo movimento a cada clique no menu, o que para pessoas com sensibilidade vestibular causa náusea e tontura. O projeto já sabe fazer isso certo em outros pontos, que leem as duas fontes.

**Como está hoje.** A troca de views usa o detector de movimento reduzido do framer-motion, que lê apenas prefers-reduced-motion do sistema — não a classe .reduced-motion que o interruptor do app liga; o bloco animado fica em ViewRouter.tsx:177-192. A transição de rota (View Transitions API) é sempre iniciada no AppShell e só é neutralizada por uma regra CSS condicionada ao sistema; a regra da classe do app não alcança os pseudo-elementos ::view-transition-*. Para contraste: o toast acessível e as preferências de transição leem as DUAS fontes.

**Evidência.** `src/pages/ViewRouter.tsx:3 e :118 (useReducedMotion do framer-motion) e :177-192 (bloco animado da troca de view); src/hooks/ui/useViewTransition.ts:15-18 (startViewTransition sem condição) usado em src/components/layout/AppShell.tsx:63 e :66; src/index.css:53-56 (só @media do sistema); src/styles/accessibility.css:70-75 (classe do app, que não cobre ::view-transition); src/components/ui/accessible-toast.tsx:60-64 e src/components/transitions/useTransitionPreferences.ts:37 (o padrão correto, lendo as duas fontes)`

**Como fica na prática.** A pessoa liga 'Reduzir Movimento' no painel de Acessibilidade da barra lateral e, a partir dali, cada clique no menu troca a tela instantaneamente — sem deslizar, sem fade — mesmo que o sistema operacional não tenha a opção ligada.

**Benefício.** O interruptor de acessibilidade passa a cumprir o que promete; quem tem sensibilidade a movimento consegue usar o app sem mexer no sistema operacional.

**Implementação.** Trocar o useReducedMotion() do framer em ViewRouter.tsx:118 pelo useTransitionPreferences() (que já combina sistema + preferência do usuário) e, em useViewTransition.ts:15, só chamar startViewTransition quando reducedMotion for falso (ou checar document.documentElement.classList.contains('reduced-motion'), como accessible-toast.tsx:62).

**Referência.** WCAG 2.2 SC 2.3.3 (Animação a partir de interações)

**Nota do verificador.** O problema se confirma, mas uma referência de linha estava errada. Confirmado: ViewRouter.tsx:3 e :118 usam useReducedMotion do framer-motion (lê só prefers-reduced-motion do sistema); useViewTransition.ts:15-18 chama startViewTransition sem nenhuma condição e é usado em AppShell.tsx:63,66 em toda troca de view; index.css:53-56 neutraliza ::view-transition-* apenas por @media do sistema; accessibility.css:70-75 é a classe do app e não alcança os pseudo-elementos ::view-transition-*; accessible-toast.tsx:60-64 e useTransitionPreferences.ts:37 leem as duas fontes. Correção: a animação de view NÃO está em ViewRouter.tsx:155-166 (ali é o bloco de bloqueio por permissão) — está nas linhas 177-192.

<a id="a146"></a>

#### 146. No celular, voltar só existe como gesto de borda — e o gesto não funciona com leitor de tela

`Não existe` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** No celular, a única forma de voltar à tela anterior é arrastar o dedo a partir da borda da tela. Não há botão Voltar em lugar nenhum: o botão existe só no menu lateral do desktop, e o cabeçalho do celular tem apenas menu, busca e notificações. Quem usa TalkBack ou VoiceOver não consegue executar esse arraste (o leitor de tela consome os gestos de deslize para a própria navegação), e quem tem limitação motora também não. Essas pessoas ficam sem voltar no celular.

**Como está hoje.** O gesto de borda é registrado nos eventos de toque do documento e só é ativado no celular. O botão Voltar está no componente da barra lateral, e a barra lateral não é renderizada quando o app está em modo celular. O MobileShell nem recebe as props de histórico, e nenhum arquivo de src/components/mobile/ menciona voltar.

**Evidência.** `src/hooks/ui/useSwipeNavigation.ts:80-96 e :153-155 (gesto por touch no document); src/components/layout/AppShell.tsx:76-84 (swipe habilitado só no mobile), :93-105 (MobileShell sem canGoBack/onGoBack) e :108-120 (Sidebar, dona do botão Voltar, só no desktop); src/components/layout/SidebarBackButton.tsx:23-37; busca por 'ArrowLeft|Voltar|goBack' em src/components/mobile/*.tsx retornou vazio`

**Como fica na prática.** No cabeçalho do celular aparece uma seta '←' à esquerda do título sempre que há tela anterior, com rótulo 'Voltar à tela anterior' — o leitor de tela encontra e aciona o botão normalmente, e o gesto de borda continua valendo para quem o usa.

**Benefício.** Usuários de leitor de tela e de toque limitado passam a ter como voltar no celular, sem depender de gesto.

**Implementação.** Passar canGoBack/onGoBack do AppShell (já disponíveis ali, linhas 77-80) para o MobileShell e dali para o MobileHeader, renderizando um botão de ≥44px com aria-label="Voltar à tela anterior" (pode reaproveitar o visual de SidebarBackButton.tsx:23-37).

**Referência.** WCAG 2.2 SC 2.1.1 (Teclado), SC 2.5.1 (Gestos de ponteiro) e SC 2.5.7

<a id="a135"></a>

#### 135. No modo zen, um único Esc sai do modo zen E volta de tela

`Quebrado hoje` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** O modo zen (tela cheia do chat da equipe) esconde o menu lateral inteiro — e com ele o botão Voltar. A saída pelo teclado é Esc. Só que o Esc do modo zen e o Esc do 'voltar' escutam a mesma tecla, sem combinar entre si: um toque executa as duas coisas. A pessoa sai do modo zen e, de bônus, já está em outra tela — o oposto do que esperava. Acontece quando o foco não está dentro de um campo de texto.

**Como está hoje.** Dois ouvintes independentes de Escape na janela: o do modo zen chama exitZen() e o da navegação chama goBack() quando não há diálogo aberto e o foco não está em campo de texto. O segundo não verifica o modo zen. Os dois convivem: useZenMode é chamado no AppShell e useKeyboardNavigation na página Index, que renderiza o AppShell.

**Evidência.** `src/hooks/ui/useZenMode.ts:28-35 (Escape → exitZen); src/hooks/ui/useKeyboardNavigation.ts:27-31 (Escape → goBack, sem checar zen); src/components/layout/AppShell.tsx:61 (useZenMode) e :108 (sidebar — e o botão Voltar — não renderizada em zen); src/pages/Index.tsx:75 (useKeyboardNavigation montado)`

**Como fica na prática.** No chat da equipe em modo zen, a pessoa aperta Esc: o menu lateral reaparece e ela continua no chat da equipe. Um segundo Esc, então sim, volta para a tela anterior.

**Benefício.** Sair da tela cheia deixa de significar perder o lugar onde a pessoa estava.

**Implementação.** Expor o estado zen para o useKeyboardNavigation (prop ou contexto) e sair do handler de Escape quando isZen for verdadeiro; o useZenMode já consome a tecla nesse caso.

**Referência.** WCAG 2.2 SC 3.2.2; princípio de 'um gesto, um efeito'

<a id="a138"></a>

#### 138. O painel de ajuda anuncia três atalhos que não existem

`Quebrado hoje` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** A ajuda de atalhos (aberta pelo '?') lista 'G depois H — Ir para Home', 'G depois I — Ir para Inbox' e 'G depois S — Ir para Configurações'. Nenhum dos três existe no app: não há nada no código que trate sequências de duas teclas. Quem confia na ajuda aperta as teclas, nada acontece, e conclui que a navegação por teclado está quebrada — justamente a pessoa que mais depende dela.

**Como está hoje.** A lista de 'Atalhos Globais' do painel é escrita à mão, separada do catálogo real. Não existe nenhum tratamento de sequência de teclas no projeto. A navegação por letra existe, mas é Alt+letra (Alt+C Conversas, Alt+M Equipe, Alt+R Dashboard, Alt+G Configurações, Alt+A Catálogo...), não 'G depois letra'.

**Evidência.** `src/components/keyboard/KeyboardShortcutsDialog.tsx:59-61 (os três itens de sequência), :55-62 (a lista fixa) e :210 (render da lista); src/hooks/ui/useNavShortcuts.ts:5-29 (o que existe de verdade é Alt+letra por e.code); busca por 'chord|sequence|pendingKey' em src/hooks/ui/ e src/hooks/shortcuts/ retornou vazio`

**Como fica na prática.** O painel do '?' passa a listar os atalhos que realmente funcionam — Alt+C (Conversas), Alt+M (Equipe), Alt+R (Dashboard), Alt+G (Configurações) — e nada de 'G H'.

**Benefício.** A ajuda deixa de mentir; quem navega por teclado encontra de primeira os atalhos que funcionam.

**Implementação.** Em KeyboardShortcutsDialog.tsx:55-62, remover as três entradas de sequência e derivar a lista de SHORTCUT_TO_VIEW (useNavShortcuts.ts:5-29) para não envelhecer de novo.

**Referência.** WCAG 2.2 SC 3.3.2 / documentação de atalhos consistente com o comportamento

<a id="a139"></a>

#### 139. Existem três implementações de 'pular para o conteúdo', e duas aparecem ao mesmo tempo

`Inconsistência` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** O link 'pular para o conteúdo' — o primeiro item que um usuário de teclado encontra ao abrir a página — está implementado três vezes no projeto, com aparências e textos diferentes. Duas dessas versões são renderizadas juntas no app, então o primeiro Tab mostra 'Pular para conteúdo principal' e o segundo Tab mostra 'Pular para o conteúdo', os dois levando ao mesmo lugar. A terceira versão não é usada em tela nenhuma. É confuso para quem navega por teclado e dá a impressão de que a página está duplicada.

**Como está hoje.** App.tsx renderiza o conjunto de skip-link.tsx e o AppShell renderiza o A11yBoilerplate, que tem o seu próprio <a href="#main-content">; ambos apontam para o mesmo #main-content. Uma terceira versão (a11yComponents.tsx) não é montada em nenhuma tela — apenas reexportada por um barrel — e um de seus links aponta para #search, id que não existe em src/.

**Evidência.** `src/App.tsx:5 (import de @/components/ui/skip-link) e :191 (<SkipLinks />); src/components/layout/AppShell.tsx:90 + src/components/layout/A11yBoilerplate.tsx:5-10 (segundo link, mesmo destino); src/components/a11y/a11yComponents.tsx:11-28 (terceira versão, link para #search) e src/components/a11y/KeyboardNavigation.tsx:3 (só reexporta); busca por 'id="search"' em src/ só encontra data-testid em teste`

**Como fica na prática.** Primeiro Tab na página mostra um único atalho: 'Pular para conteúdo principal'. O segundo Tab já entra no menu.

**Benefício.** Um atalho só, com um texto só; menos código morto para dois futuros agentes manterem em desacordo.

**Implementação.** Remover o <a href="#main-content"> de A11yBoilerplate.tsx:5-10 (deixando ali apenas as regiões de aviso) e apagar o SkipLinks morto de a11yComponents.tsx:11-28 junto com a reexportação em KeyboardNavigation.tsx:3 (atenção: LiveRegion do mesmo arquivo é usado em WidgetConfigSheet.tsx:8 e deve ficar).

**Referência.** WCAG 2.2 SC 2.4.1 (Ignorar blocos); SC 3.2.3 (Navegação consistente)

<a id="a142"></a>

#### 142. O anúncio de troca de tela dispara ao abrir o app e lê o código interno em telas fora do menu

`Quebrado hoje` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** Assim que a pessoa abre o app, o leitor de tela já diz 'Navegou para Conversas' — ninguém navegou, a tela só carregou. E em telas que não estão no menu lateral, o anúncio sai com o código interno da tela em vez do nome: 'Navegou para evolution-monitor'. O mesmo nome cru vai para o título da aba do navegador. É ruído e confusão exatamente para quem só tem o áudio como pista de onde está.

**Como está hoje.** O efeito que anuncia roda também no primeiro render, sem guarda de 'primeira vez'. O rótulo vem de um hook que procura a tela nos grupos do menu e, quando não encontra, devolve o próprio id como rótulo; esse mesmo rótulo alimenta o título da aba.

**Evidência.** `src/pages/ViewRouter.tsx:123-125 (efeito sem guarda de primeiro render) e :102 (view 'evolution-monitor', fora do menu); src/hooks/system/useCurrentModule.ts:36 (fallback label: viewId); src/hooks/ui/useDocumentTitle.ts:16 (o mesmo rótulo vai para o título da aba)`

**Como fica na prática.** Abrir o app não dispara anúncio nenhum. Ao entrar numa tela fora do menu, o leitor de tela diz 'Navegou para Monitor do Evolution' — e a aba do navegador mostra o mesmo nome legível.

**Benefício.** Menos ruído na abertura e nomes compreensíveis no áudio e no título da aba.

**Implementação.** No ViewRouter, guardar o primeiro render numa useRef e só anunciar a partir da segunda troca; em useCurrentModule.ts:36, trocar o fallback por um rótulo legível (mapa de telas fora do menu ou formatação do id).

**Referência.** WCAG 2.2 SC 4.1.3 (Mensagens de status); SC 2.4.2 (Título da página)

<a id="a143"></a>

#### 143. Quando a tela é negada por permissão, o anúncio diz que a pessoa chegou lá

`Quebrado hoje` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** Se alguém abre uma tela para a qual não tem permissão (por um link antigo, um favorito ou digitando o endereço), a tela mostra 'acesso restrito' — mas o leitor de tela anuncia 'Navegou para Relatórios Avançados'. A pessoa cega ouve que chegou ao destino e não é avisada de que o acesso foi barrado nem de que existe uma saída na tela.

**Como está hoje.** O anúncio acontece num efeito que depende apenas da tela pedida e do rótulo, sem olhar o resultado da checagem de permissão; a decisão de mostrar a tela restrita acontece depois, no cálculo do conteúdo.

**Evidência.** `src/pages/ViewRouter.tsx:123-125 (anúncio independente da autorização); :135 (cálculo de authorized); :141-152 (bloqueio e render da tela restrita, inclusive o caso Talk X nas 146-150)`

**Como fica na prática.** Ao cair numa tela sem permissão, o leitor de tela diz 'Acesso restrito a Relatórios Avançados. Fale com o administrador' — o mesmo que a tela mostra, com a saída logo em seguida no foco.

**Benefício.** Quem usa leitor de tela entende que foi barrado e qual é a saída, em vez de achar que a tela está vazia ou quebrada.

**Implementação.** Mover o anúncio para depois do cálculo de `authorized` em ViewRouter.tsx e alternar a mensagem (`Acesso restrito a ${mod.label}` quando !authorized), de preferência pela região assertiva.

**Referência.** WCAG 2.2 SC 4.1.3; SC 3.3.1 (Identificação de erro)

**Nota do verificador.** A afirmação se sustenta: o anúncio (ViewRouter.tsx:123-125) depende só de currentView e mod.label e roda antes/independente de `authorized`, que é calculado na linha 135; o bloqueio e o render da tela restrita estão nas linhas 141-152 (TalkXNoPermissionState nas 146-150, RestrictedView na 152). Corrijo as linhas citadas do bloqueio: são 135 e 141-152, não 145-157.

<a id="a145"></a>

#### 145. A tela de 'página não encontrada' anima tudo mesmo com movimento reduzido e não tem landmark

`Quebrado hoje` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** A tela de erro 404 entra com desfoque, salto e cinco animações em cascata — e, diferente da tela de 'acesso negado', não verifica se a pessoa pediu menos movimento. Como essas animações são feitas por código (não por CSS), a regra global que corta animações não as alcança. Além disso a tela não tem área principal marcada nem título com foco, então os atalhos de 'pular para' não aparecem ali e o leitor de tela começa a leitura do zero. É a tela onde a pessoa já está perdida — justamente a que menos ajuda.

**Como está hoje.** A 404 importa apenas o componente de animação, sem o detector de movimento reduzido, e aplica initial/animate com desfoque de 10px e atrasos de 0,1 a 0,6s. A tela de acesso negado, no mesmo repositório, faz o oposto: lê a preferência e zera a animação. A 404 também não tem <main>/id="main-content", então o conjunto de atalhos de teclado não renderiza nada nessa rota.

**Evidência.** `src/pages/NotFound.tsx:3 (importa só `motion`), :17-21 (blur 10px + y, 0.6s) e :23-27, :32-39, :41-48, :50-54, :68-75 (cascata de atrasos); nenhum <main>/id="main-content" no arquivo; src/pages/AccessDenied.tsx:3, :20 e :44-46 (o padrão correto); src/components/ui/skip-link.tsx:119 (sem alvo na tela, retorna null)`

**Como fica na prática.** Com movimento reduzido ligado, a 404 aparece pronta, sem desfoque nem deslizamento. O leitor de tela anuncia 'Página não encontrada' já no início do conteúdo, com os botões Voltar e Início logo em seguida.

**Benefício.** Quem tem sensibilidade a movimento não é agredido pela tela de erro, e quem usa leitor de tela entende de imediato o que aconteceu e como sair.

**Implementação.** Em NotFound.tsx, importar useReducedMotion e condicionar initial/transition (mesmo padrão de AccessDenied.tsx:20,44-46); envolver o conteúdo num <main id="main-content" tabIndex={-1}> e focar o h1 no mount.

**Referência.** WCAG 2.2 SC 2.3.3; SC 1.3.1 (Informação e relações); SC 2.4.1

<a id="a147"></a>

#### 147. O botão Voltar desaparece debaixo do foco e o teclado cai no vazio

`Quebrado hoje` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** O botão Voltar do menu lateral só existe enquanto há tela anterior. Quando a pessoa aciona esse botão pelo teclado e aquela era a última volta possível, o botão desaparece no mesmo instante — e o foco do teclado, que estava nele, não vai para lugar nenhum: cai no corpo da página. A pessoa precisa recomeçar o Tab do início. Para quem usa leitor de tela isso soa como se a página tivesse recarregado.

**Como está hoje.** O componente retorna null (ou um espaçador invisível, no modo recolhido) quando não há mais histórico, desmontando o botão que estava focado. Não há nenhuma transferência de foco nesse caminho.

**Evidência.** `src/components/layout/SidebarBackButton.tsx:16-21 (desmonta quando !canGoBack; comentário do pulo de layout nas 17-19); src/components/layout/Sidebar.tsx:110 e :131 (render condicional nas duas variantes); busca por '\.focus()' em src/components/layout/ retornou vazio`

**Como fica na prática.** A pessoa aciona 'Voltar' pela última vez: o botão sai da tela e o foco passa para o conteúdo da tela que acabou de abrir (ou para o item ativo do menu), de onde o Tab continua naturalmente.

**Benefício.** O foco nunca mais se perde ao usar o Voltar; a navegação por teclado deixa de recomeçar do zero.

**Implementação.** Manter o botão montado e apenas desabilitado (disabled/aria-disabled), ou — se a decisão é continuar escondendo — mover o foco para #main-content no mesmo ciclo em que canGoBack passa a falso. A primeira opção é o diff menor e já resolve o pulo de layout citado no comentário das linhas 17-19.

**Referência.** WCAG 2.2 SC 2.4.3 (Ordem de foco) e SC 3.2.2

<a id="a148"></a>

#### 148. A estrela de favoritar tem alvo de 20px, abaixo do mínimo e sobreposta ao item do menu

`Quebrado hoje` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** Cada item dos grupos do menu tem uma estrelinha para favoritar, posicionada por cima do próprio item. Ela mede 20 por 20 pixels — abaixo do mínimo de 24 que a norma atual exige — e fica encostada no item, que também é clicável. Pior no celular e no tablet: lá a estrela nem aparece (ela só se revela com o mouse em cima), mas continua recebendo o toque. Quem tem tremor, usa o dedo na tela ou um mouse com pouca precisão erra o alvo e troca de tela sem querer, ou favorita sem querer ao tentar abrir a tela.

**Como está hoje.** O botão da estrela é um irmão posicionado em cima do item com 20x20px (w-5 h-5) e opacity-0 até hover/focus-visible; o item embaixo tem 44px de altura e reserva pr-11. Não há reserva de espaçamento entre os dois alvos nem variação para telas de toque — ao contrário de outros botões do menu, que ganham min-w/min-h de 44px em ponteiro grosso.

**Evidência.** `src/components/layout/SidebarNavItem.tsx:158-167 (botão da estrela, w-5 h-5 na :162, opacity-0 até hover, absolute sobre o item), :55 (item com min-h-[44px]) e :59 (pr-11 reservado); src/components/layout/Sidebar.tsx:114 e src/components/layout/SidebarBackButton.tsx:32 (o padrão de 44px em ponteiro grosso que a estrela não tem)`

**Como fica na prática.** A estrela passa a ter uma área de toque de 24 por 24 (visual pode continuar pequeno), e em celular/tablet 44 por 44 — favoritar e abrir a tela deixam de competir pelo mesmo pixel.

**Benefício.** Menos cliques errados no menu para quem tem pouca precisão de ponteiro.

**Implementação.** Em SidebarNavItem.tsx:162, trocar w-5 h-5 por w-6 h-6 (ícone segue w-3 h-3) e adicionar [@media(pointer:coarse)]:min-w-[44px] [@media(pointer:coarse)]:min-h-[44px], ajustando o pr-11 da linha 59 se a largura reservada mudar; avaliar também tornar a estrela visível em ponteiro grosso, já que lá o hover não existe.

**Referência.** WCAG 2.2 SC 2.5.8 (Tamanho do alvo — mínimo, 24×24)

<a id="a137"></a>

#### 137. Voltar, avançar e ir para o início não são remapeáveis — nem aparecem na lista de atalhos

`Não existe` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** O app tem uma tela onde a pessoa personaliza atalhos e um painel de ajuda que lista os atalhos disponíveis. Os três atalhos de navegação mais usados do shell — voltar, avançar e ir para o início — não estão em nenhum dos dois: são fixos no código. Quem usa um leitor de tela ou um teclado adaptado que já reserva essas combinações não tem como trocá-las, e quem não conhece o app não descobre que elas existem.

**Como está hoje.** Na categoria 'navigation' do catálogo de atalhos (defaultShortcuts.ts:26-33) existem 'Busca global', 'Tarefas da conversa', 'Ajuda de atalhos', 'Alternar barra lateral' e os 'Ir para' Ctrl+1/Ctrl+2 — nenhuma entrada para Alt+←, Alt+→ ou Alt+Home. As entradas Alt+↓/Alt+↑ existem no catálogo mas são marcadas como 'sem executor' (linhas 95-96) e removidas da tela de personalização e do painel de ajuda pela função listarAtalhosEditaveis (115-117). Os três atalhos do shell vivem fora do registry, num hook separado, sem id e sem rótulo.

**Evidência.** `src/hooks/shortcuts/defaultShortcuts.ts:26-33 (categoria navigation, sem Alt+Arrow), :86-109 (lista de atalhos sem executor, inclui next/prev-conversation) e :115-117 (filtro que os tira da tela); src/hooks/ui/useKeyboardNavigation.ts:21-35 (atalhos fixos no código); src/components/keyboard/KeyboardShortcutsDialog.tsx:55-62 (lista fixa de extras, sem os três)`

**Como fica na prática.** Em Configurações → Atalhos de Teclado aparecem 'Voltar (Alt+←)', 'Avançar (Alt+→)' e 'Ir para o início (Alt+Home)', cada um com o botão de gravar outra combinação; no painel do '?' eles aparecem na seção Navegação.

**Benefício.** Quem depende de teclado pode ajustar as combinações que conflitam com seu leitor de tela, e todos descobrem os atalhos pela ajuda.

**Implementação.** Registrar os três como entradas em defaultShortcuts.ts (categoria 'navigation') e mover os executores para criarAcoesGlobais em useGlobalKeyboardShortcuts.ts, deixando useKeyboardNavigation só com o Esc. Ganha de graça o escopo, o guarda de input e a tela de personalização. Não incluir os ids em SHORTCUTS_SOMENTE_INFORMATIVOS, senão eles somem da tela (é esse filtro que esconde Alt+↓/Alt+↑ hoje).

**Referência.** WCAG 2.2 SC 2.1.4 (remapeável) e SC 3.3.5

**Nota do verificador.** A lacuna central se confirma: em defaultShortcuts.ts a categoria navigation (linhas 26-33) não tem nenhuma entrada para Alt+←, Alt+→ ou Alt+Home, e os três vivem fixos em useKeyboardNavigation.ts:21-35; a lista extra do painel de ajuda (KeyboardShortcutsDialog.tsx:55-62) também não os cita. Corrijo o estado_atual: duas das entradas que o achado dava como exemplo de 'personalizáveis' — 'Próxima conversa' (Alt+↓) e 'Conversa anterior' (Alt+↑) — estão na lista SHORTCUTS_SOMENTE_INFORMATIVOS (defaultShortcuts.ts:95-96) e são retiradas da tela de rebind e do painel por listarAtalhosEditaveis (linhas 115-117). Ou seja: o catálogo editável de navegação é ainda mais magro do que o descrito.

<a id="a140"></a>

#### 140. Dois dos quatro atalhos de 'pular para' nunca podem aparecer

`Não existe` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** O conjunto de atalhos de teclado promete quatro saltos: conteúdo, navegação, conversas e busca. Os dois últimos nunca aparecem, porque procuram áreas na tela que não existem com esses nomes em nenhum lugar do app. Quem usa teclado nunca consegue saltar direto para a lista de conversas (a tela mais usada do produto) nem para a busca — tem de percorrer o menu inteiro.

**Como está hoje.** O componente só desenha o atalho quando encontra o alvo no documento; os candidatos são #main-content, #main-navigation, #inbox-section e #search-input. Os dois primeiros existem (AppShell e Sidebar); os dois últimos não existem em src/ — só aparecem na própria lista de candidatos e na lista de hashes reservados do histórico.

**Evidência.** `src/components/ui/skip-link.tsx:99 (candidatos), :98-114 (detecção) e :143-152 (os dois atalhos condicionados); src/components/layout/AppShell.tsx:125 e src/components/layout/Sidebar.tsx:101 (os dois alvos que existem); busca por 'inbox-section|search-input' em src/ só retorna skip-link.tsx e src/hooks/system/useNavigationHistory.ts:87`

**Como fica na prática.** Na tela de Conversas, o segundo Tab oferece 'Pular para conversas' e leva direto para a lista de atendimentos; a busca global ganha um atalho equivalente.

**Benefício.** Quem usa teclado chega à lista de conversas com dois toques em vez de trinta.

**Implementação.** Duas opções honestas: (a) colocar id="inbox-section" no contêiner da lista de conversas do RealtimeInboxView e id="search-input" no gatilho da busca global, ou (b) remover os dois atalhos de skip-link.tsx:143-152 e os candidatos da linha 99 para a lista parar de prometer o que não entrega.

**Referência.** WCAG 2.2 SC 2.4.1 (Ignorar blocos)

<a id="a141"></a>

#### 141. O app mantém quatro 'canais de aviso' para leitor de tela e três não têm ninguém falando

`Inconsistência` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** Avisos para leitor de tela (coisas como 'navegou para o Dashboard', 'mensagem enviada') precisam de uma área invisível da página onde o texto é escrito. O app tem quatro dessas áreas montadas ao mesmo tempo, e só uma recebe texto de verdade: a que anuncia a troca de tela. As outras três estão lá sem uso — inclusive duas funções utilitárias que nenhuma tela chama. Hoje isso não atrapalha o usuário, mas qualquer agente que precise anunciar algo escolhe um canal errado por sorte, e o aviso não sai.

**Como está hoje.** Regiões montadas: #a11y-status e #a11y-alert (no shell), #live-region (no App) e #aria-route-announcer (criada em tempo de execução pelo anunciador de rotas). #live-region não tem nenhum escritor; #a11y-status/#a11y-alert só seriam escritos por src/lib/a11y.ts, cujas duas funções não têm chamador algum no projeto (nem em testes). Só o anunciador de rotas fala.

**Evidência.** `src/components/layout/A11yBoilerplate.tsx:13-26; src/components/ui/visually-hidden.tsx:79-89 montado em src/App.tsx:192 (import na :6); src/lib/a11y.ts:9-31 (busca por 'announceStatus|announceAlert' em src/ só retorna as próprias definições); src/hooks/ui/useAriaAnnouncer.ts:13-32 e src/pages/ViewRouter.tsx:124 (único escritor real)`

**Como fica na prática.** Fica uma região de aviso 'polida' e uma 'urgente', com uma função única usada por todo o app — e é por ela que passam avisos como 'conversa transferida' ou 'sem permissão para esta tela'.

**Benefício.** Um lugar só para avisar o leitor de tela; avisos futuros passam a funcionar na primeira tentativa em vez de cair numa região órfã.

**Implementação.** Eleger #a11y-status/#a11y-alert (já no shell) como canal único, reescrever useAriaAnnouncer para escrever nessas regiões em vez de criar outra, remover o <LiveRegion /> de App.tsx:192 e o componente de visually-hidden.tsx:79-89.

**Referência.** WCAG 2.2 SC 4.1.3 (Mensagens de status)

<a id="a149"></a>

#### 149. O menu lateral declara áreas de navegação aninhadas — mais do que quatro

`Inconsistência` · **Impacto baixo** · **Esforço Pequeno** · ONDA 4

**O que é.** Leitores de tela oferecem um atalho para 'listar as áreas de navegação da página'. No app essa lista fica poluída: o menu lateral se declara como área de navegação e, dentro dele, declaram-se outras — 'Menu principal', 'Favoritos' e uma por cada grupo do menu (Comunicação, Automação & IA, Vendas & CRM, Conexões, Analytics, Sistema, Em Desenvolvimento). Quem usa esse atalho vê dez entradas parecidas e não sabe qual abre o menu de verdade; aninhar áreas de navegação uma dentro da outra também é um erro que as ferramentas de auditoria sinalizam.

**Como está hoje.** O contêiner externo é uma área de navegação rotulada 'Menu de navegação principal'; dentro dela há outra rotulada 'Menu principal', outra 'Favoritos' e uma por grupo (o próprio componente de grupo abre um <nav> com o nome do grupo). O conjunto de atalhos de teclado também declara uma área de navegação com role="navigation" redundante (a tag <nav> já carrega esse papel).

**Evidência.** `src/components/layout/Sidebar.tsx:101 (nav externa 'Menu de navegação principal'), :141 (nav interna 'Menu principal'), :202 (nav 'Favoritos') e :224-236 (um SidebarNavGroup por grupo); src/components/layout/SidebarNavGroup.tsx:100-102 (cada grupo abre o seu <nav aria-label={label}>); src/components/ui/skip-link.tsx:122-126 (nav com role="navigation" redundante na :125)`

**Como fica na prática.** A lista de áreas de navegação do leitor de tela mostra duas entradas claras: 'Menu de navegação principal' e 'Links de navegação rápida' — e dentro do menu os blocos continuam separados por títulos ('Favoritos', 'Comunicação'), que é o que o leitor de tela usa para pular entre eles.

**Benefício.** O atalho de áreas de navegação do leitor de tela volta a ser útil em vez de listar dez candidatos parecidos.

**Implementação.** Em Sidebar.tsx, trocar as tags <nav> internas das linhas 141 e 202 por <div> mantendo as <ul role="list"> e um título visível/sr-only por bloco (aria-labelledby); fazer o mesmo no <nav> de SidebarNavGroup.tsx:100-102 (o grupo já tem o botão com o nome como cabeçalho); remover o role="navigation" redundante de skip-link.tsx:125.

**Referência.** WCAG 2.2 SC 1.3.1 (Informação e relações); ARIA Authoring Practices (landmarks não aninhados)

**Nota do verificador.** A inconsistência existe, mas é maior do que o descrito. Confirmado em Sidebar.tsx: nav externa id="main-navigation" na linha 101, nav interna 'Menu principal' na 141, nav 'Favoritos' na 202. Mas cada GRUPO também abre o seu próprio <nav aria-label={label}> — isso está em SidebarNavGroup.tsx:100-102, componente instanciado uma vez por grupo em Sidebar.tsx:224-236; com os 7 grupos do menu, a conta chega a ~10 landmarks de navegação aninhados, não quatro. Confirmado também o role="navigation" redundante em skip-link.tsx:125 (dentro do <nav> das linhas 122-126).

<a id="a150"></a>

#### 150. Cada tela acrescenta uma parada de teclado chamada 'Conteúdo da página'

`Melhoria` · **Impacto baixo** · **Esforço Pequeno** · ONDA 4

**O que é.** A área que rola o conteúdo de cada tela foi marcada como focável e rotulada 'Conteúdo da página'. Isso dá ao teclado uma parada extra, genérica, antes do primeiro elemento útil da tela, e acrescenta mais uma 'região' à lista que o leitor de tela mostra — com um nome que não diz qual tela é. Era bem-intencionado (permite rolar com as setas), mas hoje a parada não tem indicação visual de que está selecionada e o rótulo não identifica nada.

**Como está hoje.** O contêiner de rolagem recebe tabIndex={0} e role="region" aria-label="Conteúdo da página" para todas as views padrão (as de tela cheia e as com rolagem própria saem antes, por outro caminho) e não tem nenhuma classe de foco visível.

**Evidência.** `src/components/layout/ViewContainer.tsx:46-52 (tabIndex na :48, role na :49, aria-label fixo na :50) e :33, :35-41 (os caminhos que não passam por ali); src/pages/ViewRouter.tsx:171-176 (ViewContainer envolve toda view, recebendo viewId)`

**Como fica na prática.** A parada continua existindo (para quem rola com as setas), mas é anunciada com o nome da tela — 'Região Catálogo' em vez de 'Conteúdo da página' — e mostra o anel de foco quando selecionada pelo teclado.

**Benefício.** Uma parada de teclado a menos sem nome, ou com nome que diz onde a pessoa está.

**Implementação.** Em ViewContainer.tsx, derivar o aria-label do módulo (useCurrentModule(viewId).label — o viewId já chega como prop, ViewRouter.tsx:175) e adicionar uma classe focus-visible explícita; se a rolagem por setas não for requisito, retirar tabIndex={0} e role="region" elimina a parada de vez.

**Referência.** WCAG 2.2 SC 2.4.6 (Cabeçalhos e rótulos); SC 2.4.7 (Foco visível)

**Nota do verificador.** O achado procede: ViewContainer.tsx:46-52 põe tabIndex={0} (48), role="region" (49) e aria-label="Conteúdo da página" (50) fixos no contêiner de rolagem, e as variantes fullScreen (:33) e ownScroll (:35-41) saem antes, sem isso. Corrijo a linha do ViewRouter: o ViewContainer envolve a view nas linhas 171-176, não 149-154 (149-152 é o render da tela restrita). Confirmei também que não há classe focus-visible nesse contêiner — a parada não tem indicação visual própria.

---

## Preservacao de estado e contexto ao navegar

19 achados · 10 de impacto alto.

<a id="a152"></a>

#### 152. A rolagem volta sempre para o topo, até quando o usuário clica em Voltar

`Quebrado hoje` · **Impacto alto** · **Esforço Pequeno** · ONDA 1

**O que é.** Existe uma regra explícita que joga a rolagem para o topo em toda troca de tela. Ela está certa quando o usuário entra numa tela nova, e errada quando ele está voltando: quem desce 300 itens numa lista, abre um registro e volta, é devolvido ao começo da lista. Não existe nenhuma restauração de rolagem no projeto.

**Como está hoje.** O ViewContainer zera `scrollTop` sempre que o id da view muda, sem distinguir ida de volta. Uma busca por `ScrollRestoration` no código-fonte não retorna nada; as listas que têm o próprio rolador (ex.: lista de conversas do inbox) também não guardam posição.

**Evidência.** `src/components/layout/ViewContainer.tsx:29-31; src/components/inbox/ConversationListSidebar.tsx:476; busca por 'ScrollRestoration' em src/ voltou vazia; src/pages/Index.tsx:38 e :47/:53 (direção da navegação já existe)`

**Como fica na prática.** Numa auditoria de contatos o atendente rola até o fim da terceira página, abre um contato e usa Voltar: em vez de reencontrar o ponto onde estava, cai no primeiro contato da lista e precisa rolar tudo de novo.

**Benefício.** Voltar passa a devolver o usuário onde ele estava, não ao começo — ganho direto em qualquer trabalho de lista longa (contatos, catálogo, histórico).

**Implementação.** Guardar `scrollTop` por viewId em sessionStorage no cleanup do efeito de ViewContainer.tsx:29-31 e restaurar na montagem quando a navegação for 'back' (a direção já existe em src/pages/Index.tsx:38 via `navDirectionRef`). Aplicar o mesmo par salvar/restaurar no contêiner rolável da lista de conversas (ConversationListSidebar.tsx:476).

**Referência.** Material Design — Navigation: preserve scroll position on back

<a id="a151"></a>

#### 151. Toda tela é destruída e reconstruída a cada troca de view

`Quebrado hoje` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** O sistema tem uma única tela-casca que troca 56 telas internas. Quando o atendente sai de uma tela, ela é literalmente destruída: tudo o que estava na memória daquela tela (busca digitada, filtros escolhidos na hora, item selecionado, página da lista, abas abertas) deixa de existir. Ao voltar, a tela nasce de novo, no estado de fábrica, e recarrega os dados. Não é um ajuste de uma tela: é o comportamento padrão de todas.

**Como está hoje.** O ViewRouter monta o conteúdo com `key={currentView}` tanto no caminho com animação (AnimatePresence/motion.div) quanto no caminho sem animação, e a borda de erro usa `key={viewId}` — qualquer mudança de view desmonta o componente anterior e monta o novo do zero. Não há nenhum mecanismo de 'manter vivo fora da tela' no repositório.

**Evidência.** `src/pages/ViewRouter.tsx:178 (key no caminho sem animação), :180-182 (AnimatePresence + key no motion.div), :198-203 (key={viewId} na borda de erro); src/components/layout/ViewContainer.tsx:24-31`

**Como fica na prática.** O atendente está em Contatos, filtrou por empresa "Acme", rolou até o contato 80 e abriu o painel de detalhes. Clica em Tarefas para conferir um prazo e volta em 5 segundos: Contatos está do jeito que abre pela primeira vez — sem filtro, no topo, sem detalhe aberto, com os cards piscando em carregamento.

**Benefício.** O atendente deixa de refazer trabalho a cada ida e volta entre telas; menos cliques por atendimento e menos sensação de sistema 'que esquece tudo'.

**Implementação.** Não trocar a arquitetura. Padronizar um contrato de persistência por view: (1) um hook `useViewState(viewId, chave)` guardando um JSON por view em sessionStorage (mesmo desenho de src/components/talkx/kit/useFilterState.ts:70-76, que grava o pacote de filtros em sessionStorage), e (2) adotá-lo nas telas quentes (inbox, contatos, catálogo, tarefas, talkx). Alternativa complementar para 2-3 views mais caras: manter montadas e esconder por CSS em vez de desmontar, decidido por uma lista explícita em ViewRouter.tsx.

**Referência.** Nielsen — heurística 6 (reconhecer em vez de lembrar) e 7 (flexibilidade e eficiência de uso)

<a id="a153"></a>

#### 153. A conversa aberta no Inbox se fecha quando o atendente visita outra tela

`Quebrado hoje` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** Qual conversa está aberta no Inbox é informação que vive apenas na memória da tela, não no endereço (URL) nem em armazenamento. Como a tela é destruída ao navegar, voltar ao Inbox mostra a lista sem nenhuma conversa aberta. O atendimento em curso precisa ser reencontrado na lista a cada volta.

**Como está hoje.** `selectedContactId` é um `useState(null)` simples dentro de um hook montado na própria tela do Inbox. A URL só carrega `?view=inbox`; a lista de parâmetros aceitos pela navegação é `emailContact`/`emailTo`/`cid`, e `cid` é usado apenas pelo Chat de Equipe, não pelo Inbox.

**Evidência.** `src/hooks/inbox/useInboxUIState.ts:43; src/hooks/inbox/useRealtimeInbox.ts:79-80; src/components/team-chat/TeamChatView.tsx:13-25 (único leitor de ?cid=); src/hooks/system/useNavigationHistory.ts:199-203 (lista de params aceitos)`

**Como fica na prática.** Atendendo a Maria, o atendente vai ao Catálogo buscar o preço de um produto e volta ao Inbox: a conversa da Maria fechou, ele precisa achá-la na lista de 200 conversas (e, no celular, volta para a lista em vez do chat).

**Benefício.** O atendimento em curso não se perde ao consultar outra tela; menos tempo por conversa e menos risco de responder a conversa errada depois de procurar na lista.

**Implementação.** Espelhar a conversa selecionada na URL da mesma entrada (`setViewParam('inbox', true, entryId, { conv: id })`, acrescentando um saneador à lista já existente em useNavigationHistory.ts:199-203) e inicializar `selectedContactId` a partir dela em useInboxUIState.ts:43. Ganho extra: a conversa passa a ser compartilhável por link.

<a id="a156"></a>

#### 156. Busca digitada e filtros de Contatos somem a cada navegação

`Quebrado hoje` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** No módulo de Contatos, o texto buscado, a aba ativa, os filtros de empresa/cargo/etiqueta/período, a ordenação, a página e o modo de visualização vivem só na memória da tela. Sair e voltar apaga tudo. Agrava o caso o fato de duas opções menores (mostrar registros antigos, itens por página) JÁ serem lembradas — então o atendente vê o sistema guardar o detalhe e esquecer o que importa.

**Como está hoje.** Busca, aba, filtros de empresa/cargo/etiqueta/período, ordenação e página são `useState` sem leitura/escrita em URL nem em armazenamento (useContactsSearch.ts:37-45). No mesmo hook, `showLegacy` e `pageSize` são as únicas escolhas lembradas (:46-47). O modo de visualização e o agrupamento por empresa também nascem do zero a cada montagem (useContactsViewState.ts:25-31).

**Evidência.** `src/hooks/crm/useContactsSearch.ts:37-45 (nada persistido) e :46-47 (showLegacy/pageSize persistidos); src/components/contacts/useContactsViewState.ts:25-31; src/components/contacts/ContactsView.tsx:68-75`

**Como fica na prática.** O supervisor monta a visão 'clientes da Acme, etiqueta VIP, último mês, em tabela', clica numa conversa para checar um histórico e volta: a tabela virou cards, sem filtro e sem busca — mas o 'mostrar registros antigos' que ele marcou semana passada continua lá. Ele remonta a visão inteira do zero.

**Benefício.** O supervisor volta exatamente para a visão que montou; menos retrabalho em apuração e auditoria de base.

**Implementação.** Aplicar o hook de filtros persistidos do kit (src/components/talkx/kit/useFilterState.ts:82, `useTalkXFilterState`) a `useContactsSearch`/`useContactsViewState`, com chave `zapp.contacts.filters:<userId>` em sessionStorage. Decisão de segurança já vigente no repo: texto livre de busca NÃO vai para a URL (ver src/hooks/tasks/workItemFilters.ts:50-54), então ele fica em sessionStorage e os recortes estruturados (aba, período) podem ir para a URL.

**Nota do verificador.** Abri src/hooks/crm/useContactsSearch.ts:37-45 e confirmei: busca, busca com atraso, aba, empresa, cargo, etiqueta, período, ordenação e página são todos `useState` sem URL nem armazenamento. MAS as linhas 46-47 do MESMO hook mostram duas exceções que o achado não viu: `showLegacy` é lido de uma preferência salva e `pageSize` tem valor próprio — ou seja, o módulo já persiste parte das suas escolhas, o que reforça o diagnóstico de inconsistência. Também corrijo a linha citada para ContactsView: a leitura do estado da tela está em :68-75, não :67-73. O modo de visualização em src/components/contacts/useContactsViewState.ts:25-31 é `useState('grid')` sem persistência, como descrito.

<a id="a159"></a>

#### 159. Telas apagam a identidade da entrada do histórico, e o Voltar pode cair na view errada

`Quebrado hoje` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** O histórico próprio do sistema identifica cada passo por uma marca gravada na entrada do navegador — é o que permite distinguir duas visitas à mesma tela. Várias telas reescrevem o endereço (filtro, página, aba interna) passando estado nulo, o que apaga essa marca. Sem a marca, o Voltar/Avançar do navegador recorre a um palpite por nome de tela e pode pular para a visita errada.

**Como está hoje.** O histórico grava e lê a marca `zappNavId` em `history.state` e reconcilia a travessia por ela; sem a marca, cai num palpite por nome de view. Há 35 chamadas de produção de `pushState`/`replaceState` com estado `null`/`{}` (46 incluindo testes) — filtros de Tarefas, página e categoria do Catálogo, rotas internas do Talk X e a faixa de chamada ativa. O Chat de Equipe faz certo: preserva o estado existente ao limpar o seu parâmetro.

**Evidência.** `src/hooks/system/useNavigationHistory.ts:176-189 (grava a identidade) e :272-284 (reconcilia por identidade), :288-295 (palpite por nome quando falta); src/hooks/tasks/useTasksFilters.ts:111; src/components/catalog/catalogCategoryRoute.ts:50; src/components/catalog/ExternalProductManagement.tsx:458; src/components/talkx/talkxRoute.ts:136 e :141; src/components/calls/ActiveCallBar.tsx:31; src/components/team-chat/TeamChatView.tsx:19-25 (padrão correto)`

**Como fica na prática.** Percurso Inbox → Tarefas → Catálogo → Tarefas (e um filtro aplicado nas Tarefas, que apaga a marca). Ao usar o Voltar do navegador duas vezes, o sistema pode devolver a primeira passagem por Tarefas em vez da segunda, com o contexto trocado.

**Benefício.** Voltar e Avançar passam a ser confiáveis em qualquer percurso; some uma fonte de 'o sistema me levou para o lugar errado'.

**Implementação.** Criar um utilitário `replaceUrlKeepingNavState(url)` que faz `history.replaceState({...window.history.state}, '', url)` — exatamente o que setViewParam já faz em useNavigationHistory.ts:178-183 — e substituir as 35 chamadas de produção que passam `null`/`{}`, começando pelos `pushState` (ActiveCallBar.tsx:31, talkxRoute.ts:136), que são os que criam entrada nova sem identidade. É troca mecânica, sem mudança de comportamento das telas, e pode entrar com um guard de lint para não voltar.

**Referência.** MDN History API — preserving history.state on replaceState

**Nota do verificador.** O mecanismo confere exatamente: src/hooks/system/useNavigationHistory.ts:176-189 grava a identidade em `history.state` e :272-284 reconcilia a travessia por ela (se não há identidade, cai num palpite por nome de view, :288-295). Confirmei os casos citados: src/hooks/tasks/useTasksFilters.ts:111, src/components/catalog/catalogCategoryRoute.ts:50, src/components/catalog/ExternalProductManagement.tsx:458, src/components/talkx/talkxRoute.ts:136 e :141, src/components/calls/ActiveCallBar.tsx:31, e o padrão correto em src/components/team-chat/TeamChatView.tsx:19-25. Corrijo o número: a contagem de 46 inclui arquivos de teste; as chamadas reais de produção com estado `null`/`{}` são 35. Também vale a distinção que o achado não fez: `pushState(null, ...)` cria uma entrada nova já sem identidade (pior), enquanto `replaceState(null, ...)` apaga a identidade da entrada em que o usuário está.

<a id="a160"></a>

#### 160. Gravação de áudio em andamento é descartada em silêncio ao trocar de tela

`Quebrado hoje` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** Se o atendente está gravando um áudio para o cliente e clica em qualquer item do menu, a gravação é cancelada e jogada fora sem aviso nenhum. Não há pergunta, não há recuperação e não há indicação de que algo foi perdido — o áudio simplesmente não existiu.

**Como está hoje.** O gravador cancela a gravação no desmonte (`return () => cancelRecording()`), e desmontar é exatamente o que acontece ao trocar de view (o gravador vive dentro do compositor do Inbox). O registro central de 'não pode recarregar agora' tem só dois usos — mensagem de texto em edição e chamada ativa — e é consultado apenas pelo monitor de atualização, nunca pela navegação entre telas.

**Evidência.** `src/components/inbox/AudioRecorder.tsx:60-63; src/components/inbox/chat/ChatInputArea.tsx:280 (gravador dentro do compositor); src/lib/reload-blockers.ts:27-49; src/components/inbox/chat/ChatMessageInput.tsx:93 e src/providers/CallSessionProvider.tsx:325 (únicos registradores); src/lib/deployment-update.ts:56 e :83 (único consumidor)`

**Como fica na prática.** 40 segundos de áudio explicando um boleto; o atendente clica em 'Tarefas' por reflexo para anotar o retorno e perde a gravação inteira, sem nenhuma mensagem na tela.

**Benefício.** Nenhum áudio gravado se perde por um clique no menu; menos retrabalho e menos resposta atrasada ao cliente.

**Implementação.** Registrar `registrarBloqueioRecarga('audio-gravando')` enquanto a gravação está ativa (AudioRecorder.tsx:60-63) e, no mesmo sinal, pedir confirmação antes de concluir a navegação: um gate em `setCurrentView`/`goBack` (src/pages/Index.tsx:46-56) que consulta `haBloqueioRecarga()` e abre o diálogo de confirmação já usado pelo wizard do Talk X (src/components/talkx/TalkXCampaignWizard.tsx:161-165).

**Referência.** Nielsen — heurística 5 (prevenção de erros)

<a id="a161"></a>

#### 161. Upload de arquivo em andamento é interrompido ao trocar de tela, sem aviso

`Quebrado hoje` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** O envio de anexos tem o cuidado de travar o botão de fechar enquanto o arquivo sobe — mas essa trava só vale para o diálogo. Sair da tela pelo menu destrói o diálogo inteiro, e o envio em curso morre no meio. O arquivo pode já estar parcialmente no armazenamento, e o cliente não recebe nada.

**Como está hoje.** O estado `uploading` desabilita fechar/cancelar dentro do diálogo, mas o componente vive dentro do compositor do Inbox e é desmontado na troca de view; nenhum bloqueio de recarga é registrado durante o upload.

**Evidência.** `src/components/inbox/FileUploader.tsx:141-147 (estado de upload); :173 e :297 (trava só do diálogo); src/components/inbox/chat/ChatInputArea.tsx:347 (vive dentro do compositor); src/lib/reload-blockers.ts:27-49 (sem registro para upload)`

**Como fica na prática.** Enviando um PDF de 8 MB, o atendente clica em 'Conexões' para checar o número: a barra de progresso desaparece junto com a tela e o cliente nunca recebe o arquivo — sem erro visível.

**Benefício.** Anexos param de se perder no meio do caminho; o atendente não descobre o problema pela reclamação do cliente.

**Implementação.** Registrar `registrarBloqueioRecarga('upload-em-andamento')` enquanto houver item na fila com status uploading/sending (FileUploader.tsx:141-147) e usar o mesmo gate de navegação proposto para a gravação de áudio. Evolução posterior: mover a fila de upload para um provider global (como já se fez com a chamada em src/components/layout/AppShell.tsx:136) para o envio continuar em outra tela.

<a id="a167"></a>

#### 167. Não existe política de 'o que sobrevive à navegação': cada tela escolheu um mecanismo diferente

`Não existe` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** Hoje há quatro mecanismos de memória convivendo sem regra: endereço (URL), armazenamento de sessão, armazenamento permanente e nada. Telas parecidas se comportam de formas diferentes — e a mesma tela lembra uma coisa e esquece outra. Sem uma política escrita, cada tela nova repete o sorteio e a experiência fica imprevisível.

**Como está hoje.** Inventário conferido: Tarefas no endereço (prio/contact/alarm/done/due) + modo em armazenamento permanente; Talk X em armazenamento de sessão por um hook genérico (`useTalkXFilterState`) usado em apenas 2 telas; Catálogo mistura os quatro mecanismos no mesmo arquivo (categoria e página no endereço, ordenação e itens por página em sessão, visão em permanente, busca/fornecedor/filtros avançados em nada); Inbox mistura permanente (chip/fila/tipo), endereço (status/agente/período) e nada (busca); Contatos praticamente nada.

**Evidência.** `src/components/talkx/kit/useFilterState.ts:82 (hook `useTalkXFilterState`) e :70-76 (gravação em sessionStorage), usado só em src/components/talkx/TalkXTemplates.tsx:107 e src/components/talkx/TalkXSuppression.tsx:260; src/components/catalog/ExternalProductManagement.tsx:210-222, :295-309 e :457; src/hooks/tasks/workItemFilters.ts:88-101; src/hooks/system/useNavigationHistory.ts:108-129 (tasks-mode em localStorage); src/hooks/inbox/useInboxFilters.ts:52 vs :191`

**Como fica na prática.** Política sugerida, por tipo de informação: (a) sobrevive sempre e é compartilhável — recorte estruturado e item aberto, no endereço (aba, período, fila, conversa/registro aberto); (b) sobrevive só nesta sessão do navegador — texto digitado de busca, rolagem, página da lista, em armazenamento de sessão com chave `zapp.<area>:<userId>`; (c) sobrevive entre dias — rascunho de mensagem e preferências de visualização (cards/lista, itens por página), em armazenamento permanente por usuário; (d) é zerado sempre — seleção em massa, diálogos abertos, resultado de ação pontual. Nada de dado de contato (nome, telefone, texto livre) no endereço, regra que o código já segue.

**Benefício.** Comportamento igual em todas as telas e previsível para o atendente; telas novas nascem certas, sem decisão caso a caso.

**Implementação.** Documentar a política em docs/agentes/ (uma página), generalizar src/components/talkx/kit/useFilterState.ts:82 para `src/hooks/system/useViewState.ts` e adotá-la nas 5 telas quentes (inbox, contatos, catálogo, tarefas, talkx). Fechar com um guard em scripts/ci/ que recuse `useState` de filtro/busca em view nova sem passar pelo hook.

**Referência.** Nielsen — heurística 4 (consistência e padrões)

**Nota do verificador.** O inventário confere em quase tudo, mas corrijo dois pontos. (1) O hook genérico do kit chama-se `useTalkXFilterState` e está em src/components/talkx/kit/useFilterState.ts:82 (as linhas 63-80 citadas são os auxiliares de leitura/gravação em sessionStorage, :70-76); ele é usado em apenas duas telas, como afirmado: TalkXTemplates.tsx:107 e TalkXSuppression.tsx:260 (os :22/:27 citados são só os imports). (2) O Catálogo é ainda mais misturado do que o descrito: abri ExternalProductManagement.tsx:210-222 e :295-309 e vi, num só arquivo, categoria na URL (:213), ordenação e itens por página em sessionStorage (:219-220, :306-309), modo de visualização em localStorage (:302-303), página na URL (:305 e :457) e busca/fornecedor/filtros avançados em nada (:212-218). Confirmei Tarefas na URL (workItemFilters.ts:88-101) + modo em localStorage (useNavigationHistory.ts:108-129) e o contraste do Inbox (useInboxFilters.ts:52 vs :191). Mantenho o achado com impacto alto.

<a id="a169"></a>

#### 169. O wizard do Talk X já resolve 'trabalho não salvo' — o padrão não foi levado para as outras telas

`Melhoria` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** O editor de campanhas é o único lugar do sistema que trata direito a saída com trabalho pendente: ao ser destruído por navegação, ele grava o que estava pendente antes de morrer, e a saída pelo próprio botão pergunta se é para salvar ou descartar. Nenhuma outra tela com formulário longo tem esse cuidado — nelas, sair pelo menu simplesmente apaga o que foi digitado.

**Como está hoje.** O editor de campanhas tem gravação pendente no desmonte e diálogo de saída com pendência; o alerta de saída do navegador existe mas não cobre navegação interna, limitação reconhecida no próprio código. Fora dele, o registro central de bloqueio é consultado apenas pelo monitor de recarga — a navegação interna entre views não consulta nada.

**Evidência.** `src/components/talkx/useCampaignEditor.ts:1291-1301 (grava pendência no desmonte); src/components/talkx/TalkXCampaignWizard.tsx:78-86 e :161-165 (diálogo de saída); src/lib/reload-blockers.ts:27-49 com consumo só em src/lib/deployment-update.ts:56 e :83; src/pages/Index.tsx:46-56 (navegação sem nenhum gate)`

**Como fica na prática.** Preenchendo um cadastro longo (contato novo, produto, fluxo de chatbot), o atendente clica no menu lateral por engano: a tela troca na hora e o formulário se perde sem uma única pergunta. No wizard de campanha, o mesmo clique guarda o rascunho.

**Benefício.** Um único mecanismo protege todo trabalho não salvo do sistema, em vez de depender de cada tela lembrar de se proteger.

**Implementação.** Promover o registro de bloqueio a gate de navegação: em src/pages/Index.tsx:46-56, antes de concluir `setCurrentView`/`goBack`, consultar `haBloqueioRecarga()` e abrir o diálogo de confirmação (reaproveitando o componente de saída do wizard, TalkXCampaignWizard.tsx:161-165). Em seguida, registrar bloqueio nos formulários longos existentes, do mesmo modo que ChatMessageInput.tsx:93 faz para mensagem em edição.

**Referência.** Nielsen — heurística 5 (prevenção de erros)

<a id="a154"></a>

#### 154. Voltar ao Inbox recarrega conversas e mensagens do zero, com esqueleto na tela

`Quebrado hoje` · **Impacto alto** · **Esforço Grande** · ONDA 3

**O que é.** A lista de conversas e as mensagens do Inbox não usam o cache de dados do sistema: são buscadas com código próprio que começa sempre em 'carregando'. Toda volta ao Inbox dispara consultas novas ao banco e mostra o esqueleto cinza, mesmo que o atendente tenha saído há 3 segundos. Gasta banda, gasta tempo e passa a impressão de lentidão.

**Como está hoje.** O cache do react-query está bem configurado (5 min de dado fresco, 30 min de retenção, sem refetch ao remontar), mas as conversas e mensagens não passam por ele: são `useState` + efeito com `loading` iniciando em `true`. O `useQueryClient` dentro de useMessages só invalida mídia e contadores, nunca guarda as mensagens.

**Evidência.** `src/hooks/chat/useRealtimeMessages.ts:38-41; src/hooks/chat/useMessages.ts:43-48 e :72-74 (queryClient só invalida outras chaves); src/lib/queryClient.ts:13-22`

**Como fica na prática.** Vai ao Dashboard ver o número da fila e volta: o Inbox pisca o esqueleto por 1-2 segundos e a lista reordena na frente do atendente, que perde a referência de onde estava.

**Benefício.** Voltar ao Inbox fica instantâneo, sem piscar, e o banco recebe menos consultas repetidas por atendente.

**Implementação.** Migrar a carga inicial de `useRealtimeMessages`/`useMessages` para `useQuery` (mantendo o canal realtime como invalidador/atualizador do cache), herdando staleTime/gcTime do cliente em src/lib/queryClient.ts. Alternativa de menor diff: manter o fetch atual mas semear o estado inicial a partir do cache do QueryClient em vez de `loading = true`.

<a id="a155"></a>

#### 155. Existe um cache de 30 minutos das conversas, mas ele só é usado quando falta internet

`Melhoria` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** O sistema já guarda as últimas conversas no navegador. Esse material só é mostrado quando o navegador está offline e a lista veio vazia. Com internet funcionando — que é o caso normal — ele é ignorado, e o atendente encara o esqueleto em vez de ver a lista de 10 segundos atrás enquanto os dados novos chegam.

**Como está hoje.** O cache é lido na montagem, mas só entra na tela quando `isOffline && conversations.length === 0`; online, o valor efetivo é sempre a lista ao vivo (vazia no primeiro instante). A gravação é limitada a uma vez a cada 10 segundos.

**Evidência.** `src/hooks/system/useOfflineCache.ts:80-86 (leitura na montagem); :89-97 (gravação com limite de 10s); :105-107 (uso restrito ao offline)`

**Como fica na prática.** O atendente volta ao Inbox e vê blocos cinza por 1,5 s; com o cache como primeira pintura, veria as mesmas conversas de antes, já ordenadas, e só perceberia a chegada do dado novo por pequenas atualizações.

**Benefício.** Fim do esqueleto na volta ao Inbox sem nenhuma consulta nova ao banco — percepção de velocidade com custo zero de infraestrutura.

**Implementação.** Em useOfflineCache.ts:105-107, usar o cache como valor inicial (placeholder) sempre que `loading && conversations.length === 0`, mantendo o rótulo `usingCache` para indicar dado possivelmente defasado, e deixar a lista ao vivo reassumir ao chegar. Mudança localizada no cálculo de `effectiveData`.

**Referência.** react-query — placeholderData / stale-while-revalidate

<a id="a157"></a>

#### 157. A busca digitada do Inbox é zerada, embora chips e fila sejam lembrados

`Inconsistência` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** No Inbox, parte do estado é lembrada e parte não: o chip (Atendendo/Aguardando/Resolvidas), a fila e o tipo de contato ficam guardados por usuário; status, agente e período viajam no endereço; e o texto buscado na lista de conversas desaparece a cada saída de tela. Para quem usa, o comportamento parece aleatório — alguns filtros voltam, outros não.

**Como está hoje.** As preferências de chip/fila/tipo são lidas e gravadas em localStorage por usuário; status/agente/período ficam na URL; o texto da busca é um `useState('')` na mesma tela, sem nada.

**Evidência.** `src/hooks/inbox/useInboxFilters.ts:52-54 (chave por usuário); :121-135 (gravação em localStorage); :185-200 (status/agente/período na URL); :191 (busca em useState vazio)`

**Como fica na prática.** O atendente filtra a lista digitando 'boleto', abre Tarefas e volta: o chip 'Atendendo' continua como ele deixou, mas o 'boleto' sumiu e a lista voltou a mostrar tudo.

**Benefício.** Comportamento previsível no Inbox: o que o atendente escolheu continua valendo até ele mudar.

**Implementação.** Incluir o texto de busca no mesmo pacote de preferências já persistido em useInboxFilters.ts:121-135 (sessionStorage, não localStorage, para não atravessar sessões com dado de contato), reusando a leitura/escrita que já existem no arquivo.

**Referência.** Nielsen — heurística 4 (consistência e padrões)

<a id="a158"></a>

#### 158. Filtros de uma tela vazam para outra pela barra de endereço

`Quebrado hoje` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** Quando o sistema troca de tela, ele só reescreve o pedaço 'view' do endereço e mantém todo o resto. Filtros que uma tela guarda no endereço (prioridade, prazo, contato, página) continuam pendurados ao entrar em outra tela. O endereço fica sujo e, pior, um link copiado dali leva o colega para um estado que ninguém escolheu — há um caso real em que a página do Catálogo é lida como página da Telefonia.

**Como está hoje.** A função de navegação define apenas `view` e preserva os demais parâmetros. As Tarefas escrevem `prio/contact/alarm/done/due` no endereço; o Catálogo escreve `page`, `tab` e `cat`. O Catálogo já tem a higiene correta para a categoria (só vale com `view=catalog`), mostrando que o padrão existe mas não foi aplicado aos demais: a Telefonia lê `page` do endereço sem checar de qual tela ele veio. O caso do parâmetro `contact` não procede: o Catálogo só o lê junto com `send=1&product=<id>`, e os links de envio são montados com endereço novo, sem herdar nada.

**Evidência.** `src/hooks/system/useNavigationHistory.ts:166-176 (só reescreve `view`); src/hooks/tasks/workItemFilters.ts:88-101; src/components/catalog/ExternalProductManagement.tsx:457 (escreve `page`) e :641-698 (`contact` só com send=1+product); src/hooks/calls/useTelefoniaFilters.ts:66 (lê `page` sem checar a view); src/components/catalog/catalogCategoryRoute.ts:32 (padrão correto)`

**Como fica na prática.** O atendente navega até a página 4 do Catálogo, vai para Telefonia e manda o link da tela para o supervisor. Ao abrir, o supervisor cai na página 4 do histórico de chamadas, sem ter escolhido nada — e os filtros de Tarefas de minutos antes continuam visíveis no endereço.

**Benefício.** Elimina uma classe inteira de comportamento inexplicável ('a tela abriu filtrada e eu não filtrei nada') e links compartilhados que levam ao estado errado.

**Implementação.** Duas correções pequenas: (1) em `setViewParam`/`navigateToView` (useNavigationHistory.ts:166-189), limpar os parâmetros que pertencem à view que está sendo deixada, por uma lista declarada de 'params por view'; (2) seguir o padrão de catalogCategoryRoute.ts:32 em todo leitor de parâmetro — só aceitar o valor quando `view` for a esperada, começando por useTelefoniaFilters.ts:66.

**Nota do verificador.** O mecanismo confere: src/hooks/system/useNavigationHistory.ts:166-176 só escreve `view` (e os extras pedidos) e preserva todo o resto da query; src/hooks/tasks/workItemFilters.ts:88-101 confirma que as Tarefas escrevem prio/contact/alarm/done/due preservando o resto; src/components/catalog/catalogCategoryRoute.ts:32 confirma a higiene correta (`view !== 'catalog'` descarta). MAS o exemplo do achado NÃO se sustenta: abri src/components/catalog/ExternalProductManagement.tsx:641-698 e o `contact` da URL só é lido quando `send === '1'` E existe `product` — e os links de envio (src/components/catalog/SendProductDialog.tsx:352 e src/hooks/integrations/useCatalogQuickSearch.ts:27) são montados com query string NOVA, sem herdar nada. Em troca encontrei uma colisão real que o achado não citou: `page` é escrito pelo Catálogo (ExternalProductManagement.tsx:457) e lido sem checar a view pela Telefonia (src/hooks/calls/useTelefoniaFilters.ts:66) — um link compartilhado ou um recarregamento abre a Telefonia na página do Catálogo. Rebaixei o impacto para médio porque, dentro da mesma sessão, o roteador não observa as reescritas cruas e o efeito prático principal é a URL suja e links compartilhados errados.

<a id="a165"></a>

#### 165. Chat de Equipe duplica notificação em cada aba aberta

`Inconsistência` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** Para mensagens de cliente, o sistema elege uma aba responsável pelo som e pela notificação do navegador — só ela alerta. O Chat de Equipe não faz essa eleição: cada aba aberta dispara a sua própria notificação. Quem trabalha com duas ou três abas recebe o mesmo aviso duplicado ou triplicado. O mesmo vale para outros sete avisos do sistema (SLA, metas, war room, transcrição, sentimento).

**Como está hoje.** O fluxo de avisos de mensagem do cliente usa eleição de aba líder (Web Locks) e só alerta quando é líder; o fluxo de avisos do chat de equipe chama a notificação do navegador sem nenhuma verificação de liderança — e nenhum dos outros oito chamadores de notificação do navegador verifica.

**Evidência.** `src/hooks/realtime/useRealtimeNotifications.ts:41-70 (eleição) e :127-134 (som/notificação só para líder); src/hooks/chat/useTeamChatNotifications.ts:240-244 (notificação sem eleição; busca por 'isLeader/Lock' no arquivo voltou vazia); outros sem eleição: src/hooks/business/useWarRoomAlerts.ts:152, src/hooks/communication/useTranscriptionNotifications.ts:229, src/hooks/sla/useSLANotifications.ts:365, src/hooks/analytics/useGoalNotifications.ts:315, src/hooks/analytics/useQueueGoalAlerts.ts:148`

**Como fica na prática.** O supervisor mantém o Inbox numa aba e relatórios noutra. Uma menção no Chat de Equipe gera dois pop-ups do sistema operacional e dois sons, um sobre o outro — e o mesmo acontece com um alerta de SLA.

**Benefício.** Um aviso por evento, independentemente de quantas abas o usuário mantém — menos ruído e menos chance de o alerta ser ignorado.

**Implementação.** Extrair `useNotificationLeader` de useRealtimeNotifications.ts:41-70 para um módulo compartilhado e aplicá-lo em useTeamChatNotifications.ts:240 antes de `showBrowserNotification` (o nome do lock pode ser o mesmo, já que a decisão é 'esta aba alerta'). Em seguida, aplicar aos demais chamadores listados na evidência.

**Referência.** Nielsen — heurística 4 (consistência)

<a id="a166"></a>

#### 166. Sair em uma aba apaga o texto não enviado das outras, sem nenhum aviso

`Não existe` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** Quando o usuário sai do sistema em uma aba, todas as outras abas do mesmo navegador recebem o aviso de encerramento e apagam na hora os rascunhos de mensagem (Inbox, Chat de Equipe, e-mail) e a fila de envio. A limpeza é correta por segurança, mas acontece em silêncio: a outra aba continua mostrando a tela antiga, com o texto já apagado por baixo.

**Como está hoje.** No evento de encerramento de sessão, a limpeza de dados locais do usuário é executada em qualquer aba que receba o evento, incluindo a que não pediu a saída; os rascunhos ficam em armazenamento permanente, compartilhado entre abas. Não há nenhum aviso ao usuário nessa aba — não existe mensagem do tipo 'sessão encerrada em outra aba' no código.

**Evidência.** `src/hooks/auth/useAuth.tsx:38-49 (limparDadosLocaisDoUsuario) e :195-202 (executa no SIGNED_OUT de qualquer origem); src/lib/inboxDraftSession.ts:58-60 e :62-75 (varredura e remoção em localStorage); busca por 'sessão encerrada' / 'outra aba' em src/ não encontra aviso equivalente`

**Como fica na prática.** Dois atendentes dividem a máquina: um sai do sistema na aba dele. Na outra aba, quem estava escrevendo uma resposta longa perde o texto e só descobre quando clica em enviar e cai na tela de login.

**Benefício.** O usuário entende o que aconteceu com o trabalho dele em vez de culpar o sistema por 'apagar sozinho'.

**Implementação.** Manter a limpeza (é regra de segurança) e adicionar aviso explícito: no ramo SIGNED_OUT de useAuth.tsx:195-202, quando o evento não veio do `signOut()` desta aba, exibir um aviso bloqueante ('Sua sessão foi encerrada em outra aba — o conteúdo não enviado foi descartado') antes do redirecionamento para o login.

**Referência.** Nielsen — heurística 1 (visibilidade do estado do sistema)

<a id="a168"></a>

#### 168. Conversa com rascunho não é sinalizada na lista — o texto fica invisível até reabrir

`Não existe` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** O rascunho de mensagem é bem guardado (por usuário e por contato, com salvamento automático) e volta quando o atendente reabre a conversa. O que falta é a pista visual: a lista de conversas não mostra que existe texto não enviado. Em um turno com 50 conversas, o atendente não tem como saber onde deixou resposta pela metade.

**Como está hoje.** As chaves de rascunho do Inbox têm um único leitor — o compositor da conversa aberta. Nenhum componente da lista de conversas consulta esses rascunhos, logo não há como exibir indicador. Já existe uma varredura por prefixo no módulo (usada para limpeza), mas ela é interna e não lista rascunhos.

**Evidência.** `src/lib/inboxDraftSession.ts:21-24 e :53-60; :62-75 (varredura por prefixo, privada); src/components/inbox/chat/useChatInputLogic.ts:102 e :145 (único leitor); nenhuma ocorrência de inboxDraftStorageKey fora desses arquivos`

**Como fica na prática.** O atendente começa a responder três clientes, é interrompido por uma chamada e, ao voltar, não lembra quais conversas já têm resposta começada. Com o indicador, a lista mostraria 'Rascunho: Bom dia, sobre o seu pedido…' no lugar da última mensagem, como o WhatsApp Web faz.

**Benefício.** O atendente enxerga de relance onde deixou trabalho pela metade; menos cliente esquecido sem resposta.

**Implementação.** Expor em src/lib/inboxDraftSession.ts um `listInboxDrafts(userId)` (varredura por prefixo, reusando a lógica de `purgeByPrefix` em :62-75) e consumi-lo na lista de conversas (src/components/inbox/ConversationListSidebar.tsx) como chip/prefixo 'Rascunho'. Atualizar por evento `storage` e pela própria gravação para refletir em tempo real.

**Referência.** Nielsen — heurística 6 (reconhecer em vez de lembrar)

<a id="a162"></a>

#### 162. Áudio de mensagem para de tocar ao sair da tela; chamada de voz continua

`Inconsistência` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** Chamada de voz foi resolvida direito: existe uma faixa fixa no topo que mantém a chamada visível e controlável em qualquer tela. Áudio de mensagem do cliente não teve o mesmo tratamento: o player vive dentro da bolha da conversa e é destruído ao navegar, então o áudio para no meio e perde a posição. O atendente precisa ficar preso no Inbox para ouvir.

**Como está hoje.** A faixa de chamada ativa é montada no shell, fora das views, e sobrevive a todas elas; o player de áudio da mensagem é um elemento dentro da bolha, com estado de reprodução local no próprio componente e nenhum provider global de reprodução no projeto.

**Evidência.** `src/components/layout/AppShell.tsx:134-136 e src/components/calls/ActiveCallBar.tsx:13-23 (chamada sobrevive); src/components/inbox/AudioMessagePlayer.tsx:20-40 (player por bolha); src/hooks/communication/useAudioPlayer.ts:75-86 (estado e elemento locais); busca por 'AudioPlaybackProvider'/'GlobalAudioPlayer' em src/ voltou vazia`

**Como fica na prática.** O cliente manda um áudio de 2 minutos descrevendo o pedido. O atendente abre o Catálogo para localizar o item enquanto ouve — o áudio corta na hora e, ao voltar, começa do zero.

**Benefício.** O atendente consulta catálogo, CRM ou tarefas enquanto ouve o cliente — menos tempo por atendimento e nenhuma reescuta.

**Implementação.** Promover a reprodução a um provider global (mesmo desenho de CallSessionProvider/ActiveCallBar): um `AudioPlaybackProvider` com o elemento de áudio fora da árvore das views, mais uma mini-faixa de 'ouvindo áudio de <contato>' no shell, ao lado de AppShell.tsx:136. O player da bolha passa a ser controle, não dono do áudio.

<a id="a163"></a>

#### 163. Mesma conversa aberta na janela avulsa e no Inbox: os dois rascunhos se sobrescrevem

`Quebrado hoje` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** A conversa pode ser aberta numa janela separada (popup) ao mesmo tempo que está aberta no Inbox. Os dois lugares gravam o rascunho da mensagem na mesma gaveta compartilhada do navegador, a cada meio segundo, e nenhum dos dois é avisado quando o outro grava. Quem salvar por último apaga o texto do outro, sem aviso.

**Como está hoje.** A chave do rascunho é `usuário:contato` — igual nas duas janelas — e a gravação é em localStorage, que é compartilhado entre janelas (o nome do arquivo diz 'Session', mas o armazenamento é permanente). Autosave a cada 500 ms; leitura somente na troca de contato ou de dono. A janela avulsa usa exatamente o mesmo compositor do Inbox. Existem quatro ouvintes de mudança de armazenamento no projeto (tema, volume de mídia e atalhos) — nenhum para rascunho.

**Evidência.** `src/lib/inboxDraftSession.ts:21-24 (chave) e :29/:38/:45 (localStorage, não sessionStorage); src/components/inbox/chat/useChatInputLogic.ts:102 (chave), :130-140 (autosave 500 ms), :143-152 (restaura só na troca de contato); src/pages/ChatPopup.tsx:356 → src/components/inbox/ChatPanel.tsx:545 → ChatInputArea (mesmo compositor); ouvintes de 'storage' existentes: src/components/ThemeInitializer.tsx:40, src/hooks/ui/useTheme.ts:159, src/hooks/ui/useCustomShortcuts.ts:192, src/lib/mediaVolumeStore.ts:248`

**Como fica na prática.** O atendente escreve metade da resposta na janela avulsa, volta ao Inbox e começa a digitar outra frase na mesma conversa: ao alternar de novo, uma das duas versões desapareceu.

**Benefício.** O atendente deixa de perder texto já escrito ao usar a janela avulsa — recurso que hoje atrapalha quem o usa.

**Implementação.** Incluir a origem na gravação (`{texto, origem, atualizadoEm}`) em src/lib/inboxDraftSession.ts e ouvir o evento `storage` em useChatInputLogic.ts:143-152 para reconciliar: campo vazio recebe o texto do outro lugar; campo com texto diferente mostra aviso discreto de 'rascunho mais recente em outra janela'. Alternativa de menor esforço: a janela avulsa assume a conversa e o Inbox mostra 'aberta em outra janela', bloqueando o compositor.

**Nota do verificador.** O núcleo confere e é PIOR do que 'gaveta do navegador' sugere: abri src/lib/inboxDraftSession.ts e, apesar do nome do arquivo ('Session'), a gravação é em localStorage (:29, :38, :45) — compartilhado entre TODAS as janelas do navegador, não por aba. A chave `zapp.inbox.draft:<userId>:<contactId>` (:21-24) é a mesma nas duas janelas. Em src/components/inbox/chat/useChatInputLogic.ts confirmei a chave em :102, o autosave a cada 500 ms em :130-140 (não :128-141) e a restauração apenas na troca de contato/dono em :143-152. Confirmei também que a janela avulsa usa o MESMO compositor: src/pages/ChatPopup.tsx:356 renderiza ChatPanel → src/components/inbox/ChatPanel.tsx:545 → ChatInputArea → useChatInputLogic. Corrijo a lista de ouvintes de `storage`: são QUATRO (ThemeInitializer.tsx:40, useCustomShortcuts.ts:192, useTheme.ts:159 e mediaVolumeStore.ts:248), nenhum deles de rascunho — o fato que importa (nenhum ouvinte para rascunho) se mantém.

<a id="a164"></a>

#### 164. A janela avulsa não avisa que a conversa está aberta, e o alerta soa em cima de quem está lendo

`Quebrado hoje` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** O sistema sabe silenciar som e notificação quando a mensagem chega na conversa que está aberta na tela. Esse controle é alimentado só pelo Inbox: a janela avulsa nunca informa qual conversa está mostrando. Resultado: lendo e respondendo na janela avulsa, o atendente leva som e notificação do navegador a cada mensagem do cliente que ele acabou de ler.

**Como está hoje.** O registro de 'conversa aberta na tela' tem um único escritor, no fluxo de avisos do Inbox; a tela da janela avulsa não chama esse registro em nenhum ponto e nem importa o módulo. Além disso, o registro é memória por documento, então nem com a chamada ele valeria entre janelas sem um canal entre abas.

**Evidência.** `src/hooks/realtime/openConversationStore.ts:14-34 (estado de módulo, em memória); src/hooks/realtime/useRealtimeNotifications.ts:172 (único escritor) e :181 (limpeza); src/pages/ChatPopup.tsx:74-100 (nenhuma chamada a setOpenConversationId)`

**Como fica na prática.** A conversa da Maria está na janela avulsa, em primeiro plano. Cada mensagem dela toca o alerta e abre notificação do navegador 'nova mensagem de Maria' — justamente a mensagem que já está na tela do atendente.

**Benefício.** Fim do alerta redundante na cara do atendente; o som volta a significar 'mensagem que você não viu'.

**Implementação.** Chamar `setOpenConversationId(contactId)` na montagem de ChatPopup.tsx (e limpar no desmonte) e publicar essa informação entre janelas por BroadcastChannel, no mesmo desenho do canal já usado pela eleição de aba das chamadas (src/lib/calls/tabLeaderStore.ts:60-90). A regra de supressão em openConversationStore.ts:30-34 passa a consultar o conjunto de conversas abertas em qualquer janela.

---

## Feedback visual, transicoes e percepcao de velocidade

20 achados · 7 de impacto alto.

<a id="a170"></a>

#### 170. A barra de progresso de navegacao existe no codigo mas nunca aparece na tela

`Quebrado hoje` · **Impacto alto** · **Esforço Pequeno** · ONDA 1

**O que é.** O sistema tem uma barrinha fina de progresso no topo da tela (estilo a do GitHub/YouTube), pronta e bem feita, com avanco gradual e brilho. Mas ela recebe sempre o valor 'nao esta carregando', fixo. Resultado: em nenhuma situacao ela aparece. O operador que clica num modulo pesado fica olhando uma tela que nao da sinal nenhum de que algo esta acontecendo no topo.

**Como está hoje.** O componente da barra e montado no shell recebendo a propriedade `loading`, e quem monta o shell passa `loading={false}` literal, sem nunca trocar esse valor. A barra, portanto, e codigo morto em producao.

**Evidência.** `src/components/layout/AppShell.tsx:88 (<RouteLoadingBar isLoading={loading} />), src/pages/Index.tsx:127 (loading={false}), src/components/ui/route-loading-bar.tsx:15-43 (visible so vira true no ramo isLoading)`

**Como fica na prática.** O atendente clica em 'Relatorios'. Imediatamente surge uma linha fina azul no topo da janela, que avanca ate ~80% enquanto a tela carrega e desaparece quando o conteudo chega. Se a tela abre em 200 ms, a barra nem pisca (so aparece depois de ~150 ms de espera).

**Benefício.** O clique passa a ter resposta visivel em menos de 100 ms mesmo quando a tela demora. Reduz o clique repetido ('nao funcionou, vou clicar de novo') e a sensacao de travamento.

**Implementação.** Ligar `loading` a um sinal real. O mais barato: usar o `isPending` do `useTransition` que ja existe em src/pages/Index.tsx:39 (hoje descartado) e passa-lo para AppShell em lugar do `false`. Opcionalmente somar um atraso de 150 ms antes de mostrar a barra, para nao piscar em troca instantanea.

**Referência.** Nielsen Norman Group — limites de tempo de resposta (0,1 s / 1 s / 10 s): acao acima de ~1 s exige indicador de progresso

<a id="a173"></a>

#### 173. A tela antiga tem que acabar de sumir antes de a nova comecar a carregar

`Quebrado hoje` · **Impacto alto** · **Esforço Pequeno** · ONDA 1

**O que é.** A troca de telas foi configurada no modo 'espere': a tela que sai termina a animacao dela primeiro e so depois a tela nova e montada. Como o carregamento do pedaco de codigo da tela nova so comeca quando ela e montada, cada primeira visita a um modulo paga 150 ms de tela vazia ANTES de o download comecar. E tempo de espera que nao compra nada.

**Como está hoje.** `<AnimatePresence mode="wait">` envolvendo um unico filho com `key={currentView}`; a animacao de saida dura 150 ms e, nesse modo, a montagem do filho novo (que contem o Suspense e o import dinamico) e adiada ate a saida terminar. Leitura de codigo — nao medido em navegador nesta tarefa.

**Evidência.** `src/pages/ViewRouter.tsx:180-191 (mode="wait", duration 0.15 na linha 186), src/pages/ViewRouter.tsx:206 (o Suspense do import vive dentro do filho animado, via ErrorBoundaryView)`

**Como fica na prática.** Clicar em 'Churn': hoje sao ~150 ms de nada + download + render. Com a correcao, o download comeca no mesmo instante do clique e a nova tela entra por cima da antiga — a mesma animacao, 150 ms mais cedo.

**Benefício.** Corta cerca de 150 ms de cada primeira abertura de modulo, sem mexer em nenhuma tela. Percepcao direta de app mais rapido.

**Implementação.** Trocar `mode="wait"` por sobreposicao (sem mode, ou `mode="popLayout"`), ou reduzir o `exit` para ~60 ms. Alternativa de risco zero: mover o `<Suspense>` para FORA do `motion.div` animado, para que o import dispare independente da animacao.

<a id="a175"></a>

#### 175. O 'Reduzir Movimento' do painel de Acessibilidade nao desliga a animacao de troca de tela

`Quebrado hoje` · **Impacto alto** · **Esforço Pequeno** · ONDA 1

**O que é.** Existe um interruptor de 'Reduzir Movimento' no app. Ele desliga as animacoes feitas em CSS, mas NAO desliga a animacao da troca das 56 telas, porque essa animacao e feita em JavaScript e consulta apenas a preferencia do sistema operacional, nao o interruptor do app. Quem tem labirintite ou enxaqueca e liga a opcao dentro do Zapp continua recebendo o movimento a cada clique de menu. Esse exato problema ja foi corrigido uma vez nas transicoes de rota — mas a correcao nao alcancou a troca de views.

**Como está hoje.** O ViewRouter usa `useReducedMotion` do framer-motion, que le somente a media query `prefers-reduced-motion` do sistema. O resto do app usa `useTransitionPreferences`, que combina sistema + preferencia do usuario. As regras CSS de `.reduced-motion` zeram duracao de `animation`/`transition`, o que nao afeta animacao por JavaScript.

**Evidência.** `src/pages/ViewRouter.tsx:3,118,177 (useReducedMotion do framer), src/components/transitions/useTransitionPreferences.ts:13-22,25,28-37 (a fonte unica correta, e o historico do mesmo bug), src/components/transitions/RouteTransition.tsx:69 (caminho ja provado), src/styles/accessibility.css:70-75 (so CSS)`

**Como fica na prática.** Usuario liga 'Reduzir Movimento' nas configuracoes. A partir dai, trocar de tela e instantaneo: o conteudo novo simplesmente aparece, sem esmaecer nem deslizar — igual ao que ja acontece nas rotas de URL.

**Benefício.** A opcao de acessibilidade passa a cumprir o que promete na tela que a oferece. Reduz nausea/desconforto relatado por usuarios sensiveis a movimento e fecha uma falha de conformidade.

**Implementação.** Trocar `useReducedMotion()` por `useTransitionPreferences().reducedMotion` em src/pages/ViewRouter.tsx:118. Uma linha; o caminho ja esta provado em RouteTransition.tsx:69.

**Referência.** WCAG 2.2 SC 2.3.3 Animation from Interactions (AAA) e a expectativa de respeitar prefers-reduced-motion

<a id="a174"></a>

#### 174. Duas animacoes diferentes rodam empilhadas na mesma troca de tela

`Inconsistência` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** Cada clique no menu dispara DOIS efeitos ao mesmo tempo: o navegador congela a pagina inteira e faz um apagar/acender de 200 ms (recurso nativo), e por dentro a area de conteudo faz o seu proprio apagar/acender de 150 ms. Os dois se somam e, enquanto o efeito nativo roda, a tela e literalmente uma fotografia — nada responde a clique. O resultado e uma troca que parece mais lenta e mais 'pesada' do que precisaria. Agravante que eu confirmei: a troca de view e o UNICO lugar do app que usa o efeito nativo — ele nao esta sendo aproveitado em mais nada.

**Como está hoje.** O clique no menu passa por `useViewTransition`, que chama `document.startViewTransition` (apagar/acender de 200 ms definido em CSS sobre a raiz da pagina), e dentro dele o ViewRouter ainda anima o container da view com o seu proprio fade. A troca de view e o unico chamador do efeito nativo em todo o app; as rotas de URL usam animacao de CSS do tema, nao a API nativa.

**Evidência.** `src/components/layout/AppShell.tsx:63,65-67 (handleViewChange embrulha a troca no startTransition do useViewTransition), src/hooks/ui/useViewTransition.ts:15-18, src/index.css:43-52 (200 ms na raiz), src/pages/ViewRouter.tsx:181-190 (fade proprio), src/components/transitions/RouteTransition.tsx:76-83 (as rotas de URL usam classes CSS, nao a API nativa)`

**Como fica na prática.** Clicar em 'Contatos' passa a ter UM movimento so: o conteudo entra deslizando, a barra lateral e o cabecalho nunca piscam. Hoje a janela toda esmaece junto, inclusive o menu que nao mudou.

**Benefício.** Troca de tela visivelmente mais curta e so o que mudou se move. Elimina a janela de ~200 ms em que a interface nao aceita clique.

**Implementação.** Deixar de embrulhar a troca de VIEW em `startViewTransition` (AppShell.tsx:66 passa a chamar `setCurrentView` direto) e manter a animacao apenas no container da view. Como esse e o unico chamador da API nativa no app, no mesmo PR apagar as regras `::view-transition-*` (src/index.css:43-56 e src/styles/animations.css:173-197), que ficam sem efeito, e remover o hook src/hooks/ui/useViewTransition.ts se nao sobrar consumidor.

**Referência.** Apple HIG — Motion: animar apenas o elemento que muda; evitar transicoes que bloqueiam a interacao

**Nota do verificador.** O problema central confere: src/components/layout/AppShell.tsx:63 pega `startTransition` do useViewTransition e :65-67 embrulha toda troca de view nele; src/hooks/ui/useViewTransition.ts:15-18 chama `document.startViewTransition`; src/index.css:43-52 define o apagar/acender de 200 ms sobre a raiz; e o ViewRouter ainda faz o seu proprio fade (ViewRouter.tsx:181-190). Dois efeitos na mesma troca: confirmado. CORRIGI duas coisas. (a) A linha da regra CSS e 43-48 (duracao) + 49-52 (nomes), nao 42-48. (b) A nota de implementacao esta ERRADA: o grep por startViewTransition em src/ mostra que o unico chamador no app e o AppShell (hooks/ui/useViewTransition.ts e AppShell.tsx:63); as transicoes das 21 rotas de URL passam por PageTransitionProvider -> RouteTransition, que usa classes CSS do tema (RouteTransition.tsx:76-83), NAO a API nativa. Ou seja, tirar o startViewTransition do AppShell deixa as regras ::view-transition-* como CSS morto — o que e aceitavel, mas precisa ser dito, porque a limpeza desse CSS passa a caber no mesmo PR (ver o achado das duas definicoes conflitantes).

<a id="a176"></a>

#### 176. Todas as 56 telas carregam com o mesmo esqueleto de painel — que nao parece com a maioria delas

`Melhoria` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** Enquanto qualquer tela carrega, o sistema mostra sempre o mesmo rascunho cinza: um titulo, quatro cartoes de numero lado a lado e um bloco grande. Isso descreve bem um painel de indicadores, mas nao descreve o Chat (lista de conversas a esquerda + conversa a direita), nem Contatos (tabela), nem o Catalogo (grade de produtos). O usuario ve uma forma e, meio segundo depois, outra completamente diferente — e esse salto le-se como lentidao e como 'carregou errado'.

**Como está hoje.** Um unico componente `ViewLoadingFallback` (cabecalho + 4 cartoes + bloco) e usado para todas as telas em carregamento, inclusive durante a verificacao de permissao. A unica prop que ele aceita e `noPadding`.

**Evidência.** `src/components/layout/ViewLoadingFallback.tsx:3-42 (forma fixa de painel; unica prop noPadding), src/pages/ViewRouter.tsx:206 e src/components/layout/AppShell.tsx:146 (mesmo fallback para todas as views), src/pages/ViewRouter.tsx:139 (mesmo fallback na espera de permissao)`

**Como fica na prática.** Carregando o Chat, aparece o contorno de uma lista de conversas a esquerda e de uma area de mensagens a direita. Carregando Contatos, as linhas de uma tabela. O conteudo real entra exatamente nos lugares ja desenhados, sem a tela 'pular'.

**Benefício.** Acaba o 'salto de layout' entre o carregando e a tela pronta; a espera parece mais curta porque a estrutura final ja esta visivel.

**Implementação.** Aceitar um `viewId` (ou um componente de esqueleto) no `ViewLoadingFallback` e manter 3-4 formas: 'painel' (atual, padrao), 'lista-conversa', 'tabela', 'grade'. Mapear no mesmo lugar onde FULL_SCREEN_VIEWS/COMPACT_GUTTER_VIEWS ja classificam as views (ViewRouter.tsx:32-43). Os blocos de esqueleto ja existem em src/components/ui/skeleton.tsx.

**Referência.** Nielsen Norman Group — skeleton screens: eficazes quando espelham o layout final; genericos aumentam a sensacao de espera

<a id="a178"></a>

#### 178. Nenhuma tela e pre-carregada quando o mouse passa pelo item do menu

`Não existe` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** Hoje o sistema adianta o download de apenas 4 telas (Chat, Teams, Email, Painel), uma vez, em tempo ocioso logo apos abrir o app. As outras ~51 telas so comecam a baixar no instante do clique. Como o usuario normalmente passa o mouse sobre o item do menu entre 200 e 600 ms antes de clicar, existe uma janela gratuita para comecar o download antes do clique — e ela nao e usada. Nao ha nenhum tratamento de passar-o-mouse no item do menu.

**Como está hoje.** `HotRoutePrefetcher` percorre um mapa fixo de 5 modulos em tempo ocioso e termina. O botao do item de menu tem apenas `onClick`; nao ha `onMouseEnter`/`onFocus`. (Atencao: existe um teste que PROIBE disparar busca de dados no hover — ele nao proibe pre-carregar o codigo da tela.)

**Evidência.** `src/components/performance/hotRoutePrefetch.ts:21-27 e :33-40, src/components/performance/HotRoutePrefetcher.tsx:24-56, src/components/layout/SidebarNavItem.tsx:45-47 (so onClick; nenhum onMouseEnter/onFocus no arquivo), src/components/layout/__tests__/SidebarNavItem.prefetch.test.tsx:39-52 (proibe prefetchQuery, nao chunk)`

**Como fica na prática.** O usuario desliza o mouse ate 'Relatorios' e para por meio segundo antes de clicar. Nesse meio segundo o codigo da tela ja chegou; o clique abre o relatorio praticamente sem esqueleto.

**Benefício.** A maioria dos cliques de menu passa a abrir sem espera perceptivel, sem aumentar o tamanho do pacote inicial e sem gastar banda de quem esta em 2G/economia de dados.

**Implementação.** Expor um mapa `viewId -> () => import(...)` reaproveitando src/pages/lazyViews.ts e chamar no `onMouseEnter`/`onFocus` de SidebarNavItem (uma vez por id, com guarda de ~80 ms e respeitando `shouldSkipPrefetch()` de hotRoutePrefetch.ts:33). Pre-carregar CODIGO apenas, sem tocar em react-query, para nao violar o guard existente.

<a id="a188"></a>

#### 188. No celular, o unico jeito de voltar e um gesto invisivel que so se revela depois de comecar

`Não existe` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** O botao Voltar existe apenas no desktop, dentro da barra lateral. No celular ele nao e montado em nenhum lugar, e o caminho de volta e arrastar da borda — um gesto que nao tem nenhuma pista visual: a setinha de retorno so e criada depois que o dedo ja andou 20 pixels. Quem nao conhece o gesto nao tem como descobri-lo, e fica preso usando o menu para 'voltar' manualmente.

**Como está hoje.** O botao de voltar e renderizado apenas na barra lateral do desktop (o shell so monta a Sidebar quando nao e mobile); o cabecalho do celular nao tem nem a prop nem o icone de voltar; o indicador do gesto e criado por JavaScript somente apos `dx > 20`.

**Evidência.** `src/components/layout/AppShell.tsx:108-120 (Sidebar, e com ela o botao voltar, so quando !isMobile), src/components/layout/Sidebar.tsx:110,131 (unicos pontos que montam o SidebarBackButton), src/components/layout/SidebarBackButton.tsx:15-21, src/components/mobile/MobileHeader.tsx:9-18 (props sem nada de voltar), src/hooks/ui/useSwipeNavigation.ts:114-122 (indicador criado so apos dx>20)`

**Como fica na prática.** No celular, quando ha tela anterior, aparece uma seta de voltar no canto esquerdo da barra superior — igual a qualquer app. O gesto de borda continua funcionando para quem prefere, agora com a vibracao de confirmacao do achado anterior.

**Benefício.** O operador no celular ganha um caminho de volta visivel e descobrivel, em vez de depender de um gesto que ninguem ensinou.

**Implementação.** Montar o `SidebarBackButton` (ou um equivalente de topbar) no cabecalho do MobileHeader quando `canGoBack` for verdadeiro; `canGoBack` e `goBack` ja chegam ao AppShell (AppShell.tsx:25-28) e precisam ser repassados ao MobileShell (AppShell.tsx:95-103) e dai ao MobileHeader (props em MobileHeader.tsx:9-18).

**Referência.** Nielsen — heuristica 6: reconhecer em vez de lembrar; gesto sem affordance visivel nao e descobrivel

<a id="a171"></a>

#### 171. O sinal de 'estou carregando' do React e calculado e jogado no lixo

`Não existe` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** O codigo que troca de tela ja pede ao React para avisar quando a troca esta em andamento. Esse aviso e gerado, mas ninguem o usa — nem para a barra de progresso, nem para esmaecer o botao clicado, nem para mostrar um girinho. E a peca que falta para o resto do feedback funcionar.

**Como está hoje.** `const [isPending, startTransition] = useTransition();` — `isPending` e a unica ocorrencia no arquivo inteiro; o `startTransition` do par e usado em goBack/goForward, o sinal de pendencia nao.

**Evidência.** `src/pages/Index.tsx:39 (unica ocorrencia de isPending no arquivo), src/pages/Index.tsx:52,59 (startTransition usado), src/pages/Index.tsx:127 (loading={false})`

**Como fica na prática.** Ao clicar em 'Catalogo', o proprio item do menu ganha um brilho pulsante discreto e a barra do topo comeca a correr; quando o catalogo aparece, os dois cessam. O usuario sabe que o clique foi registrado.

**Benefício.** Um unico valor passa a alimentar todo o feedback de navegacao, sem adicionar estado novo nem recalcular nada.

**Implementação.** Expor `isPending` do Index para o AppShell (prop `loading`) e dai para a Sidebar/SidebarNavItem, que marca o item em transicao. Observacao: hoje o `startTransition` do React so envolve goBack/goForward (Index.tsx:52,59); o clique no menu (setCurrentView, linha 46-49) nao passa por ele — para o sinal valer no clique de menu, envolver tambem o setCurrentView.

<a id="a172"></a>

#### 172. A animacao de troca de tela e sempre igual — nao mostra se o usuario esta entrando ou voltando

`Melhoria` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** Trocar de tela sempre faz o mesmo efeito: um apagar/acender com um deslocamento minusculo de 4 pixels para cima. Avancar para uma tela nova e voltar para a anterior sao visualmente identicos. O sistema JA SABE o sentido da navegacao (ele guarda 'avancando' ou 'voltando' a cada clique), passa essa informacao para o shell, e o shell simplesmente ignora. O usuario perde a pista mais barata que existe de 'onde eu estou na pilha de telas'.

**Como está hoje.** A animacao e fixa: entra com y:4 e sai com y:-4, sempre, independente da direcao. O sentido e registrado em `navDirectionRef` ('forward'/'back'), passado como propriedade para o AppShell — que declara a prop, a desestrutura e nunca a le. O componente que anima (ViewRouter) nao recebe a direcao em nenhuma das suas propriedades.

**Evidência.** `src/pages/ViewRouter.tsx:183-185 (initial/exit fixos y:4/-4), src/pages/Index.tsx:38,47,53,60,120 (navDirectionRef), src/components/layout/AppShell.tsx:30,50 (prop declarada e desestruturada, sem nenhuma outra ocorrencia no arquivo), src/pages/ViewRouter.tsx:18-27 (lista de props, sem direcao)`

**Como fica na prática.** Avancar do Chat para o detalhe de um contato: a tela nova desliza ~16 px da direita para o centro. Apertar Voltar: a tela anterior desliza da esquerda, no sentido inverso. O movimento conta a historia — 'estou indo mais fundo' x 'estou voltando'. Em movimento reduzido, nenhum dos dois desliza.

**Benefício.** O operador entende sem pensar se esta entrando ou saindo de um nivel, o que reduz desorientacao em fluxos de 3-4 telas (Chat -> contato -> historico -> tarefa).

**Implementação.** Encaminhar `navDirectionRef.current` (AppShell.tsx:50) para o ViewRouter como prop `direction`, e trocar os literais y:4/-4 de ViewRouter.tsx:183-185 por x: +/-16 conforme a direcao. A tabela de sentido ja existe pronta em src/components/transitions/RouteTransition.tsx:20-25 e pode ser reaproveitada.

**Referência.** Material Design 3 — Motion: padrao 'shared axis' para relacoes hierarquicas e de sequencia

<a id="a177"></a>

#### 177. O esqueleto pisca: aparece e sai em menos de 100 ms nas telas que ja estao pre-carregadas

`Melhoria` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** Nao existe nem atraso para mostrar o rascunho cinza nem tempo minimo de permanencia. Quando o pedaco de codigo da tela ja foi baixado antecipadamente (Chat, Teams, Email e Painel sao), o rascunho aparece e desaparece em um piscar — um flash cinza que o olho registra como defeito, nao como carregamento. Nas telas lentas acontece o contrario: o rascunho fica, mas sem nenhuma indicacao de progresso.

**Como está hoje.** O fallback do Suspense e renderizado de imediato e substituido assim que o modulo resolve; nao ha `delay` nem `minDuration` em nenhum dos dois pontos de uso.

**Evidência.** `src/pages/ViewRouter.tsx:206 (Suspense sem atraso), src/components/layout/AppShell.tsx:146 (idem), src/components/performance/hotRoutePrefetch.ts:21-27 e src/components/performance/HotRoutePrefetcher.tsx:24-56 (as views quentes resolvem quase instantaneamente)`

**Como fica na prática.** Alternar entre Chat e Teams deixa de piscar cinza: a troca e direta. Abrir 'Auditoria' pela primeira vez mostra o esqueleto por no minimo 400 ms, sem tremular, e so entao o conteudo.

**Benefício.** Troca entre as telas mais usadas fica visualmente limpa e o app parece mais rapido, mesmo com o tempo real identico.

**Implementação.** Um pequeno wrapper de fallback com duas regras: nao renderizar nada nos primeiros ~120 ms e, se renderizou, permanecer por ~300 ms. Aplicar nos dois Suspense (ViewRouter.tsx:206, AppShell.tsx:146) sem tocar nas telas.

<a id="a182"></a>

#### 182. Clicar num item do menu nao mostra que aquele item especifico esta carregando

`Melhoria` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** O item clicado muda para o estado 'ativo' na hora — isso funciona bem. Mas nada no item diz 'estou buscando esta tela'. Se a tela demora 1,5 s, o usuario ve um item destacado e, no lugar do conteudo, um rascunho cinza generico; nada liga visualmente uma coisa a outra. Em maquina lenta, e comum o operador clicar no mesmo item duas ou tres vezes.

**Como está hoje.** O botao do item de menu reage a hover e a `aria-current`, mas nao recebe nenhum sinal de carregamento — nao existe prop de estado pendente no componente.

**Evidência.** `src/components/layout/SidebarNavItem.tsx:16-26,28 (interface e desestruturacao de props, sem estado pendente), src/components/layout/SidebarNavItem.tsx:45-67,85-88 (classes de ativo/hover, nada de loading), src/pages/Index.tsx:39 (o sinal isPending existe e nao e usado), tailwind.config.ts:432 (animate-pulse-soft ja existe no tema)`

**Como fica na prática.** Ao clicar em 'Auditoria', o icone do item ganha um pulsar suave (ou um anel fino girando) enquanto a tela nao aparece, e para quando o conteudo entra. O vinculo entre o clique e a espera fica obvio.

**Benefício.** Menos cliques repetidos e menos chamados de 'travou'; o usuario sabe que o sistema aceitou a ordem.

**Implementação.** Adicionar prop opcional `pending?: boolean` em SidebarNavItem (classe `motion-safe:animate-pulse-soft` no icone da linha 85, animacao ja registrada em tailwind.config.ts:432) e liga-la ao `isPending` encaminhado a partir de Index.tsx:39 para o item cujo id e a view de destino. Requer tambem envolver o setCurrentView (Index.tsx:46-49) no startTransition, hoje usado so em goBack/goForward.

**Referência.** Nielsen — heuristica 1: visibilidade do estado do sistema

<a id="a183"></a>

#### 183. Durante a checagem de permissao, a tela promete um painel que pode nunca vir

`Quebrado hoje` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** Antes de liberar qualquer tela, o sistema verifica o perfil do usuario. Nessa espera ele mostra o mesmo rascunho cinza de painel (titulo, quatro cartoes, bloco grande). Se a conclusao for que o usuario nao tem permissao, a tela muda para 'Acesso restrito'. O resultado e cruel: o usuario ve o esboco de um conteudo se formando e, segundos depois, descobre que nao pode ver nada — a animacao prometeu algo que nao existia.

**Como está hoje.** Quando `accessLoading` e verdadeiro, o retorno e exatamente o mesmo `ViewLoadingFallback` das telas que vao carregar, e so depois cai em `RestrictedView`.

**Evidência.** `src/pages/ViewRouter.tsx:120,137-153 (accessLoading -> ViewLoadingFallback na linha 139; !authorized -> RestrictedView na linha 152), src/components/layout/ViewLoadingFallback.tsx:12-40`

**Como fica na prática.** Durante a verificacao aparece apenas um indicador neutro e centralizado ('Verificando permissoes...'), sem desenhar cartoes nem tabelas. Se o acesso for negado, a troca para 'Acesso restrito' nao contradiz nada do que estava na tela.

**Benefício.** Elimina a sensacao de 'o sistema tirou algo de mim' e reduz o estranhamento de quem tem perfil limitado (atendente que abre um link de supervisor).

**Implementação.** Separar o estado de verificacao do estado de carregamento de modulo: em src/pages/ViewRouter.tsx:138-140, usar um indicador neutro (spinner centralizado + texto) em vez de `ViewLoadingFallback`.

<a id="a187"></a>

#### 187. A vibracao no mobile e inconsistente e falta exatamente onde mais ajudaria: no gesto de voltar

`Inconsistência` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** No celular, o sistema vibra em varios lugares com intensidades diferentes sem um criterio: 10 ms na barra inferior, 5 ms no menu gaveta, 50 ms ao enviar mensagem, 15 e 30 ms na voz. E o gesto que mais precisaria de confirmacao tatil — arrastar da borda para voltar de tela — nao vibra nada. O usuario arrasta, nao sente nada, e nao sabe se o gesto 'pegou' antes de soltar o dedo. Em contrapartida, vibrar em CADA toque de menu (como hoje) e desgaste sem informacao: o dedo ja sente o toque na tela.

**Como está hoje.** Barra inferior vibra 10 ms a cada troca de aba (inclusive ao abrir o menu 'mais', porque a vibracao vem antes do desvio); o menu gaveta vibra 5 ms; o envio de mensagem vibra 50 ms; o swipe de borda chama `onSwipeBack`/`onSwipeForward` sem nenhuma vibracao. Nao existe helper central: as chamadas estao espalhadas em 8 arquivos.

**Evidência.** `src/components/mobile/MobileShell.tsx:112-114 (vibrate(10) antes do desvio para 'more'), src/components/mobile/MobileDrawerMenu.tsx:130 (vibrate(5)), src/components/inbox/chat/useChatInputLogic.ts:186 (vibrate(50)), src/hooks/ui/useSwipeNavigation.ts:142-150 (commit do gesto, sem vibracao)`

**Como fica na prática.** Arrastando da borda esquerda, no instante em que o gesto passa do ponto de retorno o celular da um toque curto (10 ms) — o usuario sabe que pode soltar que vai voltar. Em troca, tocar um item da barra inferior deixa de vibrar (o conteudo mudando ja e a resposta).

**Benefício.** O gesto de voltar no celular fica confiavel (hoje e o unico 'voltar' que o mobile tem) e a vibracao passa a significar algo, em vez de ser ruido constante que o usuario acaba desligando no sistema.

**Implementação.** Centralizar num helper (ex.: `src/lib/haptics.ts`) com dois niveis: `confirmar` (10 ms) e `concluir` (30 ms), respeitando `reducedMotion`. Chamar `confirmar` no ponto em que `isFlick || isSwipe` se torna verdadeiro em useSwipeNavigation.ts:143-150 e remover a vibracao por toque de MobileShell.tsx:112.

**Referência.** Apple HIG — Haptics: usar para confirmar transicao de estado, nao para cada toque

<a id="a189"></a>

#### 189. A tela de abertura do app anima duas manchas desfocadas gigantes em loop, no pior momento possivel

`Melhoria` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** Enquanto a sessao do usuario carrega, a tela de boas-vindas pinta duas manchas coloridas de 384x384 pixels com desfoque pesado, pulsando em loop, mais um icone pulsando e tres pontinhos pulsando. Desfoque grande animado e uma das coisas mais caras que um navegador faz — e isso roda exatamente no instante em que o aparelho ja esta ocupado abrindo o app. Em maquina fraca, a propria animacao de 'estou carregando rapido' e o que faz o carregamento ficar lento.

**Como está hoje.** Dois blocos `w-96 h-96 ... blur-3xl animate-pulse` em posicao absoluta, mais `animate-pulse` no icone e nos tres pontos, todos sem `motion-safe:`. A tela e exatamente a que aparece durante a abertura (sem sessao).

**Evidência.** `src/pages/Index.tsx:161-162 (blur-3xl animate-pulse), :166 (icone pulsando), :175 (tres pontos pulsando), :106 e :187-189 (LoadingSplash e a tela de abertura)`

**Como fica na prática.** A abertura mostra o logo e os tres pontinhos pulsando sobre um fundo com as manchas PARADAS (sem o pulsar). Visualmente quase identico; a abertura em maquina fraca deixa de engasgar.

**Benefício.** Abertura mais rapida e estavel justamente nas maquinas mais fracas, que sao as que os atendentes usam.

**Implementação.** Remover o `animate-pulse` dos dois blocos de blur em src/pages/Index.tsx:161-162 (mantendo o gradiente estatico) e prefixar as animacoes restantes (:166 e :175) com `motion-safe:`.

**Referência.** web.dev — animar filtros/blur forca repintura caro; preferir opacidade e transform

<a id="a180"></a>

#### 180. Quando sai uma versao nova, a tela recarrega sozinha sem avisar (mas a tela de erro NAO mostra mensagem tecnica)

`Quebrado hoje` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** Ao publicarmos uma versao nova, a aba que o operador deixou aberta aponta para arquivos que nao existem mais. O sistema detecta isso e recarrega a pagina na hora, sem avisar nada: o usuario clica num menu e a janela inteira reinicia do zero, sem entender por que. Esse e o problema real. A segunda parte do achado original esta errada: quando a recarga automatica nao resolve, o usuario NAO ve mensagem tecnica nenhuma — ele ve 'Atualizacao disponivel' ou 'Nova versao disponivel', com texto claro e botao Recarregar. Essa parte ja esta resolvida.

**Como está hoje.** A falha de pedaco de codigo dispara `window.location.reload()` imediato, sem aviso (orcamento de 2 por aba, cooldown de 30 s). Esgotado o orcamento, o usuario cai em telas ja bem escritas: 'Atualizacao disponivel' (durante o cooldown) ou 'Nova versao disponivel' (orcamento esgotado), ambas com botao Recarregar. A tela de erro por modulo com a mensagem crua do navegador nao e alcancada para esse caso, porque o erro de chunk e re-lancado antes de chegar nela.

**Evidência.** `src/lib/lazyWithRetry.ts:20-24, src/lib/chunkReload.ts:26,34,179-181 (reload imediato, orcamento 2, cooldown 30 s), src/components/ui/error-boundary-retry.tsx:56-58 (re-lanca chunk; a mensagem tecnica de :113-120 nao e alcancada), src/components/errors/ErrorBoundary.tsx:184-192,219-224 (copy amigavel), src/components/errors/StaleBundleNotice.tsx:30-37,53-59 (tela 'Nova versao disponivel')`

**Como fica na prática.** Em vez de a janela reiniciar em silencio, aparece um aviso discreto no topo: 'Uma versao nova do Zapp foi publicada. Atualizar agora' com botao. Se o usuario estiver no meio de uma conversa, ele escolhe o momento.

**Benefício.** O operador para de perder o contexto por recarga surpresa e passa a escolher o momento de atualizar. Reduz chamado de suporte do tipo 'a tela reiniciou sozinha e perdi o que estava fazendo'.

**Implementação.** Em src/lib/chunkReload.ts:161-182, separar deteccao de acao: expor um evento 'nova versao detectada' e mostrar um aviso com botao em vez de chamar `window.location.reload()` direto na linha 181 (ja existe `resetChunkReloadGuard()` em :142 para limpar o orcamento). Reaproveitar a copy de src/components/errors/StaleBundleNotice.tsx:53-59 no aviso. NAO mexer em error-boundary-retry.tsx:118: aquele caminho nao e alcancado por falha de chunk.

**Referência.** Nielsen — heuristica 1 e 9: visibilidade do estado do sistema e saida construtiva, em linguagem do usuario

**Nota do verificador.** Metade do achado se sustenta, metade nao. SUSTENTA-SE: src/lib/lazyWithRetry.ts:20-24 e src/components/errors/ErrorBoundary.tsx:147-148 chamam `triggerChunkReload()`, que em src/lib/chunkReload.ts:179-181 faz `window.location.reload()` sem nenhum aviso previo; o orcamento de 2 (chunkReload.ts:34, MAX_CHUNK_RELOADS) e o cooldown de 30 s (chunkReload.ts:26) conferem. NAO SE SUSTENTA a parte da mensagem tecnica: src/components/ui/error-boundary-retry.tsx:56-58 RE-LANCA o erro de chunk antes de renderizar qualquer coisa, logo a tela 'Erro ao carregar <modulo>' com `error.message` (:113-120) NUNCA aparece para falha de chunk. Quem trata e o boundary global: src/components/errors/ErrorBoundary.tsx:219-224 mostra 'Atualizacao disponivel — Uma versao nova do Zapp ja esta no ar e esta tela nao conseguiu carregar. Recarregue para continuar.' (:184-192) ou, com o orcamento esgotado, a tela 'Nova versao disponivel' do src/components/errors/StaleBundleNotice.tsx:53-59, que ja zera a guarda e recarrega (:30-37). A copy ja esta em linguagem de usuario. Rebaixei o impacto e reescrevi: o que falta e apenas o aviso ANTES da recarga automatica silenciosa.

<a id="a181"></a>

#### 181. A recarga automatica joga fora a tela em que o usuario estava e o que ele havia rolado

`Melhoria` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** A recarga automatica por versao nova reinicia a aba inteira. O endereco com a tela (?view=...) sobrevive, mas tudo o mais se perde: a posicao da rolagem, filtros aplicados na tela, e qualquer coisa que estivesse so na memoria. Para quem estava no meio de uma triagem de conversas, e voltar para o inicio.

**Como está hoje.** `window.location.reload()` sem nenhum salvamento previo de estado da sessao; a posicao de rolagem nao e persistida em lugar nenhum.

**Evidência.** `src/lib/chunkReload.ts:179-181 (reload sem salvar nada), src/components/layout/ViewContainer.tsx:25-31 (unico efeito do viewId zera scrollTop; nenhuma persistencia), src/hooks/system/useNavigationHistory.ts:137-146 (?view= canonico na URL, logo sobrevive a recarga)`

**Como fica na prática.** Depois da atualizacao, o sistema volta na mesma tela, na mesma altura da lista, e mostra por 3 segundos um aviso verde 'Atualizado para a versao nova'. O usuario reconhece o que houve e segue de onde parou.

**Benefício.** A atualizacao de versao deixa de custar trabalho perdido ao operador, o que diminui a resistencia a publicar versoes durante o horario de atendimento.

**Implementação.** Antes do reload (chunkReload.ts:181), gravar em sessionStorage um pacote minimo (viewId + scrollTop do container rolavel de ViewContainer.tsx:46-52 + um sinalizador 'veio de atualizacao'); na carga seguinte, restaurar a rolagem e mostrar o aviso. Independente do achado anterior e compativel com ele.

<a id="a186"></a>

#### 186. Voltar sempre joga a tela para o topo, mesmo quando o usuario estava no meio da lista

`Melhoria` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** Toda troca de tela zera a rolagem para o topo — inclusive quando o usuario esta VOLTANDO para uma tela que ele ja tinha rolado. Em listas longas (contatos, auditoria, transcricoes), isso significa refazer a rolagem a cada ida e volta. Perceptivelmente, parece que o sistema 'esqueceu' onde a pessoa estava, e e uma das queixas classicas de app web que parece lento mesmo sendo rapido.

**Como está hoje.** O container de rolagem sobrevive a troca de view e um efeito zera `scrollTop` sempre que o `viewId` muda, sem distinguir avancar de voltar e sem guardar a posicao anterior.

**Evidência.** `src/components/layout/ViewContainer.tsx:27-31 (scrollTop = 0 em toda troca de viewId) e :33-41 (fullScreen/ownScroll saem antes), src/pages/ViewRouter.tsx:171-176 (o container nao recebe direcao), src/pages/Index.tsx:38,53 (o sentido 'back' e conhecido e nao chega aqui)`

**Como fica na prática.** O usuario rola Contatos ate o nome 'Marcia', abre a ficha dela, aperta Voltar — e a lista reaparece exatamente em 'Marcia', nao no comeco. Ao entrar numa tela nova, continua comecando do topo.

**Benefício.** Ida e volta entre lista e detalhe deixa de custar re-rolagem; e um dos ganhos de velocidade percebida mais baratos em telas de lista longa.

**Implementação.** Guardar `scrollTop` por `viewId` num mapa em ref dentro de ViewContainer e, na troca, restaurar quando a navegacao e 'back' (direcao vinda de navDirectionRef, a mesma prop que hoje morre em AppShell.tsx:50) e zerar quando e 'forward'. Nao se aplica as views `fullScreen`/`ownScroll`, que tem scroller proprio.

**Referência.** Nielsen Norman Group — restauracao de posicao de rolagem em padroes lista/detalhe

<a id="a179"></a>

#### 179. Sobrou no codigo um pre-carregamento por hover que nunca funcionou e nunca foi removido

`Inconsistência` · **Impacto baixo** · **Esforço Pequeno** · ONDA 4

**O que é.** Existe um arquivo cujo proposito declarado e 'quando o usuario passa o mouse no menu, adiantar os dados da tela para a transicao parecer instantanea'. Ele nao e chamado por ninguem e, mesmo se fosse, nao faria nada util: pede dados sem dizer como busca-los e usa nomes de consulta que nao existem mais no app. Quem le o codigo acredita que o pre-carregamento por hover ja existe — e nao mexe no assunto.

**Como está hoje.** O hook existe, nao tem nenhum consumidor (a busca por usos fora do proprio arquivo e do comentario de teste volta vazia) e ja foi diagnosticado como inoperante no comentario do teste que o substituiu.

**Evidência.** `src/hooks/ui/usePrefetchOnHover.ts:9-17 (mapa de chaves inexistentes) e :35-38 (prefetchQuery sem queryFn), busca por 'usePrefetchOnHover' em src/ sem nenhum consumidor, src/components/layout/__tests__/SidebarNavItem.prefetch.test.tsx:1-12 (registro do diagnostico)`

**Como fica na prática.** Nada muda para o usuario. O ganho e que o proximo agente que abrir o tema 've' a lacuna real (achado anterior) em vez de concluir que o hover ja esta resolvido.

**Benefício.** Remove uma pista falsa que ja custou retrabalho e deixa uma unica fonte de verdade sobre pre-carregamento.

**Implementação.** Apagar src/hooks/ui/usePrefetchOnHover.ts no mesmo PR em que o pre-carregamento de codigo por hover entrar; o teste guard permanece valido.

<a id="a184"></a>

#### 184. O container das 56 telas fica permanentemente marcado como 'vai animar', mesmo parado

`Melhoria` · **Impacto baixo** · **Esforço Pequeno** · ONDA 4

**O que é.** O bloco que envolve a tela inteira carrega uma instrucao fixa que pede ao navegador para manter aquela area preparada para animar — para sempre, inclusive quando nada esta se movendo. Isso reserva memoria de video continuamente. Em maquina fraca (as que os atendentes costumam usar) e em notebook na bateria, isso aparece como rolagem menos fluida e ventilador ligado sem motivo.

**Como está hoje.** `style={{ willChange: 'transform, opacity', ... }}` aplicado de forma estatica no no da rota, sem nunca ser retirado apos a animacao, enquanto a classe de animacao ao lado dele e condicional.

**Evidência.** `src/components/transitions/RouteTransition.tsx:83 (willChange fixo no style), :76 e :82 (a classe de animacao, ao lado, e condicional)`

**Como fica na prática.** Nada muda visualmente. O ganho e maquina fraca com rolagem de lista de conversas mais estavel e menos consumo de bateria.

**Benefício.** Menos consumo de GPU/bateria em uso continuo, sem perder a suavidade da animacao de rota.

**Implementação.** Remover `willChange` do objeto de style estatico (RouteTransition.tsx:83); se necessario, aplica-lo por uma classe utilitaria somente enquanto a classe de animacao esta ativa (ela ja e condicional em RouteTransition.tsx:76).

**Referência.** MDN / web.dev — will-change deve ser temporario; uso permanente desperdica recursos de composicao

<a id="a185"></a>

#### 185. Regras conflitantes da transicao nativa: ha duas definicoes diferentes e uma e codigo morto

`Inconsistência` · **Impacto baixo** · **Esforço Pequeno** · ONDA 4

**O que é.** O efeito de apagar/acender da pagina inteira esta definido duas vezes, em dois arquivos de estilo, com duracoes diferentes (300 ms num, 200 ms no outro) e nomes de animacao diferentes. Vale a ultima carregada; a outra nunca tem efeito. Quem for ajustar a velocidade da transicao tem 50% de chance de mexer no bloco errado e concluir que 'mudar nao funciona'.

**Como está hoje.** Um bloco em src/styles/animations.css (300 ms, fade-out/fade-in) e outro em src/index.css (200 ms, vt-fade-out/vt-fade-in) declarado depois dos @imports — portanto o de 200 ms prevalece e o de 300 ms e inerte. O bloco de movimento reduzido tambem esta duplicado nos dois arquivos.

**Evidência.** `src/styles/animations.css:173-186 (300 ms) e :188-192 (reduced motion), src/index.css:1-8 (ordem dos imports, animations.css na linha 5) e src/index.css:43-56 (200 ms, vence)`

**Como fica na prática.** Nada muda para o usuario agora. O ganho e que, quando o dono pedir 'deixa a troca de tela mais rapida', o ajuste de um numero realmente surte efeito.

**Benefício.** Uma unica fonte de verdade para a velocidade da transicao; evita retrabalho em ajuste futuro.

**Implementação.** Apagar o bloco `::view-transition-*` de src/styles/animations.css:173-192 e deixar a definicao unica em src/index.css:43-56. Diff pequeno, sem efeito visual. Se o achado da animacao dupla for aplicado (tirar o startViewTransition do AppShell), os dois blocos saem juntos.

---

## Busca global, paleta de comandos e saltos entre telas

18 achados · 4 de impacto alto.

<a id="a191"></a>

#### 191. Ctrl+1 anuncia "Inbox" mas não troca a tela

`Quebrado hoje` · **Impacto alto** · **Esforço Pequeno** · ONDA 1

**O que é.** O atalho de ir para o Inbox mostra o aviso '📥 Inbox' no canto da tela e não muda nada: o usuário continua vendo a tela onde estava. Pior, o endereço na barra do navegador perde a referência da tela atual, então recarregar a página passa a levar para outro lugar. É exatamente o mesmo defeito que já foi corrigido no atalho do Dashboard, mas que ficou de pé no do Inbox.

**Como está hoje.** A ação 'go-to-inbox' só chama navigate('/') e exibe o toast. O histórico de views só reage aos eventos popstate, hashchange e zapp:navigate; a navegação do react-router não emite nenhum deles, então a view selecionada continua a mesma. A ação 'go-to-dashboard' logo abaixo já foi corrigida (#447) usando navigateToView.

**Evidência.** `src/hooks/ui/useGlobalKeyboardShortcuts.ts:49, src/hooks/ui/useGlobalKeyboardShortcuts.ts:53, src/hooks/system/useNavigationHistory.ts:370, src/hooks/shortcuts/defaultShortcuts.ts:32`

**Como fica na prática.** Estando em Configurações, apertar Ctrl+1 leva de volta à tela de conversas e o aviso '📥 Inbox' confirma o que aconteceu — como já acontece com Ctrl+2 e o Dashboard.

**Benefício.** Atalho de teclado que cumpre o que anuncia; fim do aviso mentiroso que mina a confiança nos outros atalhos.

**Implementação.** Replicar o padrão de 'go-to-dashboard': se pathname !== '/', navigate('/?view=inbox'); em seguida navigateToView('inbox'). Cobrir com teste espelhando src/hooks/__tests__/useGlobalKeyboardShortcuts.dashboard.test.tsx.

<a id="a192"></a>

#### 192. Busca sem acento não encontra nada

`Quebrado hoje` · **Impacto alto** · **Esforço Pequeno** · ONDA 1

**O que é.** Quem digita rápido na paleta, sem acento, não acha o módulo. 'relatorios' não encontra 'Relatórios', 'configuracoes' não encontra 'Configurações', 'catalogo' não encontra 'Catálogo'. O usuário conclui que o módulo não existe ou que a busca está quebrada e volta a caçar no menu lateral.

**Como está hoje.** A comparação do termo com o título é feita letra a letra, em minúsculas, sem remover acentos; um 'o' digitado não casa com o 'ó' do rótulo e a correspondência falha no meio do caminho. Os rótulos dos módulos vêm acentuados do serviço de navegação.

**Evidência.** `src/components/ui/command-palette-data.tsx:59, src/components/ui/command-palette-data.tsx:69, src/components/ui/command-palette.tsx:107, src/services/navigation.service.ts:61`

**Como fica na prática.** Digitar 'relatorio', 'conexao' ou 'catalogo' na paleta e ver os módulos corretos no topo da lista, com as letras casadas em destaque.

**Benefício.** A paleta passa a funcionar como o usuário digita de verdade — o ganho mais barato de todos nesta dimensão.

**Implementação.** Normalizar os dois lados em fuzzyMatch e highlightMatch com normalize('NFD').replace(/\p{Diacritic}/gu,'') antes de comparar, mantendo o texto original para exibir o destaque (os índices continuam alinhados porque NFD só acrescenta marcas, que são removidas).

**Referência.** Material Design — Search: tolerância a erro de digitação e normalização do termo

<a id="a190"></a>

#### 190. A busca dentro das mensagens existe no código mas está inalcançável no produto

`Quebrado hoje` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** O sistema tem duas buscas diferentes: a paleta que salta entre módulos (Ctrl+K) e uma busca de conteúdo das conversas, com filtros de data, tipo de mídia, tags e histórico de buscas. A segunda só podia ser aberta pelo Ctrl+K dentro do Inbox, e hoje esse atalho é capturado antes pela paleta de módulos. Também não existe nenhum botão, item de menu ou lupa que abra essa busca. Na prática, o operador não tem como procurar uma mensagem, um áudio ou uma imagem antiga por palavra.

**Como está hoje.** A tela da busca de mensagens (GlobalSearch) só é montada quando globalSearchOpen fica verdadeiro, e o único lugar que liga isso é o atalho Ctrl+K do Inbox. O registro global de atalhos escuta Ctrl+K na janela em fase de captura e interrompe a propagação do evento, então o Ctrl+K do Inbox nunca é alcançado. Nenhum botão chama setGlobalSearchOpen(true), a função toggleSearch do estado da Inbox não tem nenhum consumidor, e o botão 'Buscar...' da barra lateral abre a paleta de módulos, não esta busca.

**Evidência.** `src/components/inbox/RealtimeInboxView.tsx:257, src/components/inbox/RealtimeInboxView.tsx:341, src/hooks/ui/useGlobalSearchShortcut.ts:11, src/hooks/ui/useGlobalKeyboardShortcuts.ts:195, src/hooks/ui/useGlobalKeyboardShortcuts.ts:204, src/hooks/inbox/useInboxUIState.ts:56, src/components/layout/Sidebar.tsx:186`

**Como fica na prática.** Na barra de ferramentas da lista de conversas entra uma lupa com rótulo 'Buscar nas mensagens' e atalho próprio (por exemplo Ctrl+Shift+F, anunciado no tooltip). A paleta de módulos continua no Ctrl+K e, quando o operador digita 3 letras ou mais nela, aparece no fim da lista um item 'Procurar "<termo>" nas mensagens' que abre essa busca já com o termo preenchido.

**Benefício.** Devolve ao atendimento a capacidade de achar uma conversa pelo que foi dito, não só pelo nome do contato — hoje um trabalho já pago e invisível.

**Implementação.** Expor um gatilho visível em ConversationListSidebar/InboxHeader chamando inbox.setGlobalSearchOpen(true); registrar um id próprio em DEFAULT_SHORTCUTS (ex.: 'inbox-message-search') com executor em criarAcoesGlobais despachando um evento que o RealtimeInboxView escuta; e acrescentar na paleta um item de fallback que despache o mesmo evento com o termo.

**Referência.** Nielsen — heurística de visibilidade do status e controle do usuário (funcionalidade sem ponto de entrada visível não existe para o usuário)

<a id="a193"></a>

#### 193. Escolher um produto do catálogo recarrega o sistema inteiro

`Quebrado hoje` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** Quando o resultado da busca é um produto do catálogo, abrir esse resultado não troca de tela: recarrega o aplicativo do zero. O operador vê a tela branca de carregamento, perde a conversa aberta, o rascunho que estava digitando e a posição da lista. Com os demais resultados (contatos, módulos, Talk X) isso não acontece.

**Como está hoje.** Os itens de catálogo não trazem uma ação, e sim um endereço; ao executar um item com endereço a paleta atribui window.location.href, o que força uma navegação completa do navegador em vez da troca interna de tela que o resto do app usa.

**Evidência.** `src/hooks/integrations/useCatalogQuickSearch.ts:27, src/components/ui/command-palette.tsx:179, src/hooks/system/useNavigationHistory.ts:199`

**Como fica na prática.** Buscar 'caneca' no Ctrl+K durante um atendimento, escolher o produto, e a tela do catálogo abrir com o envio já pronto em menos de um segundo — com a conversa e o rascunho intactos ao voltar.

**Benefício.** Fim da perda de rascunho e do tempo de recarga no meio do atendimento — o caminho mais usado pelo comercial.

**Implementação.** Trocar href por action em useCatalogQuickSearch, chamando navigateToView('catalog', { ... }) com os parâmetros de produto/envio saneados em NAV_PARAM_SANITIZERS (hoje a lista aceita só emailContact, emailTo e cid), e manter href apenas para destinos realmente externos.

<a id="a194"></a>

#### 194. Os atalhos "Contatos" e "Configurações" existem pela metade: sem tecla e com o mesmo defeito do Inbox

`Não existe` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** O sistema tem código pronto para saltar para Contatos e Configurações por teclado, mas nenhuma tecla está associada a eles — então são inalcançáveis. E se alguém associar, eles repetem o defeito de só mudar o endereço sem trocar a tela, mostrando o aviso '👥 Contatos' sobre a tela antiga.

**Como está hoje.** As ações 'go-to-contacts' e 'go-to-settings' existem na tabela de executores, mas a lista de atalhos padrão só traz teclas para 'go-to-inbox' (Ctrl+1) e 'go-to-dashboard' (Ctrl+2). As duas implementações fazem apenas navigate('/') + toast. Há ainda um terceiro executor sem tecla, 'open-command-palette', registrado pelo provedor. O teste que guarda a consistência da lista só checa o sentido oposto (tecla sem executor), então executor sem tecla não é apontado por ninguém.

**Evidência.** `src/hooks/ui/useGlobalKeyboardShortcuts.ts:64, src/hooks/ui/useGlobalKeyboardShortcuts.ts:68, src/hooks/shortcuts/defaultShortcuts.ts:32, src/components/keyboard/GlobalKeyboardProvider.tsx:78, src/hooks/shortcuts/__tests__/atalhosSemExecutor.test.ts:32`

**Como fica na prática.** Ctrl+3 abre Contatos e Ctrl+4 abre Configurações, aparecendo na tela de atalhos (Configurações → Atalhos) para quem quiser remapear — ou, se não houver decisão de produto para essas teclas, remover os três executores órfãos.

**Benefício.** Acaba com atalhos fantasma que ninguém consegue usar e com o risco de alguém 'ativá-los' ganhando um bug.

**Implementação.** Decidir: (a) acrescentar as entradas em DEFAULT_SHORTCUTS e corrigir as duas ações para o padrão navigate('/?view=…') + navigateToView; ou (b) apagar os executores órfãos. Em qualquer caso, estender atalhosSemExecutor.test.ts com a asserção inversa (executor sem entrada em DEFAULT_SHORTCUTS), que hoje não existe.

<a id="a195"></a>

#### 195. A cessão do Ctrl+K para a tela de Ajuda do Talk X é furada por um segundo escutador

`Quebrado hoje` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** Na Ajuda do Talk X, o Ctrl+K deveria focar a busca daquela tela. Ele faz isso e, ao mesmo tempo, a paleta global abre por cima — o usuário digita e não sabe onde o texto caiu. O mesmo escutador extra faz o Ctrl+K continuar abrindo a paleta mesmo depois de a pessoa trocar o atalho em Configurações → Atalhos, ou seja, a personalização não vale.

**Como está hoje.** O registro global cede o K quando encontra na tela a marca data-ctrl-k-local — mas para ceder ele apenas pula a ação, sem interromper o evento. O provedor de teclado mantém um segundo escutador próprio de Ctrl+K na janela, fixo na letra k, que abre a paleta de qualquer forma e não consulta a tecla gravada pelo usuário.

**Evidência.** `src/hooks/ui/useGlobalKeyboardShortcuts.ts:167, src/components/talkx/help/TalkXHelpCenter.tsx:181, src/components/keyboard/GlobalKeyboardProvider.tsx:113, src/components/keyboard/GlobalKeyboardProvider.tsx:67`

**Como fica na prática.** Na Ajuda do Talk X, Ctrl+K leva o cursor para a busca daquela tela e a paleta global não aparece. Em qualquer outra tela, se a pessoa mudou o atalho para Ctrl+P, é o Ctrl+P que abre a paleta e o Ctrl+K deixa de abri-la.

**Benefício.** Uma tecla, um dono: a Ajuda do Talk X volta a funcionar e a personalização de atalhos passa a valer de verdade.

**Implementação.** Remover o bloco de Ctrl+K do escutador próprio de GlobalKeyboardProvider (linhas 112-117) e deixar o id 'global-search' do registro como dono único — o provedor já registra a ação pelo registry (linha 67), que respeita binding personalizado, escopo e a marca data-ctrl-k-local. Estender paleta-unica.test.tsx com o caso da marca local presente.

<a id="a199"></a>

#### 199. O atalho de cada módulo não aparece na paleta, só no menu lateral aberto

`Melhoria` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** Nove módulos têm atalho de teclado próprio (Alt+C para Chat, Alt+R para Dashboard, Alt+K para Tarefas...). Esses atalhos só são mostrados no menu lateral quando ele está expandido e sem estrela de favorito; na paleta, onde o usuário está justamente aprendendo a navegar por teclado, eles nunca aparecem — mesmo havendo espaço reservado para isso em cada linha.

**Como está hoje.** A paleta renderiza a tecla do item quando ele traz um campo shortcut, mas os módulos são convertidos em comandos sem esse campo. Os atalhos existem declarados no serviço de navegação e são exibidos somente pelo item do menu lateral, em condições específicas (menu expandido e item que não está na seção de favoritos).

**Evidência.** `src/components/ui/command-palette.tsx:317, src/components/ui/command-palette.tsx:348, src/hooks/integrations/useModuleCommandItems.ts:52, src/services/navigation.service.ts:56, src/components/layout/SidebarNavItem.tsx:102`

**Como fica na prática.** No Ctrl+K, a linha 'Chat' mostra 'Alt+C' à direita e 'Tarefas' mostra 'Alt+K'. Depois de usar a paleta três vezes, a pessoa já aprendeu a tecla e passa a usar direto.

**Benefício.** Ensina os atalhos no momento em que o usuário está navegando, sem nenhuma tela nova de treinamento.

**Implementação.** Repassar item.shortcut para o campo shortcut do CommandItem em useModuleCommandItems (dividindo 'Alt+C' nas teclas que a paleta renderiza como kbd). Atenção: Telefonia anuncia Alt+T e a tecla não leva a Telefonia (ver achado do Alt+T) — resolver esse item antes, para não propagar a tecla errada para a paleta.

**Referência.** Apple HIG — Keyboard shortcuts devem ser descobertos onde o comando é apresentado

<a id="a200"></a>

#### 200. Alt+T está anunciado para Telefonia e faz outra coisa

`Inconsistência` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** O menu lateral mostra 'Alt+T' ao lado de Telefonia. Apertar Alt+T não abre Telefonia: abre a aba Tarefas da conversa que está aberta no Chat. A tecla anunciada entrega outro resultado, o que é pior do que não anunciar nada.

**Como está hoje.** O item Telefonia declara shortcut 'Alt+T' e o item de menu exibe esse selo, mas o mapa de Alt+letra da casca não inclui a tecla T — o comentário no próprio arquivo registra que Alt+T já pertence ao atalho global 'open-tasks-tab', consumido em fase de captura antes de qualquer outro.

**Evidência.** `src/services/navigation.service.ts:62, src/hooks/ui/useNavShortcuts.ts:19, src/hooks/shortcuts/defaultShortcuts.ts:29, src/components/layout/SidebarNavItem.tsx:102`

**Como fica na prática.** Decidir uma das duas: ou Telefonia perde o selo Alt+T do menu (e o atalho de Tarefas da conversa fica), ou Telefonia recebe outra letra livre e o selo passa a valer. Nos dois casos o que o menu mostra é o que a tecla faz.

**Benefício.** Remove a única tecla do menu que entrega a tela errada — o tipo de erro que faz o usuário desistir dos atalhos.

**Implementação.** Opção mínima: retirar shortcut: 'Alt+T' do item voip em navigation.service.ts. Opção completa: trocar por uma letra livre e acrescentá-la a SHORTCUT_TO_VIEW em useNavShortcuts.ts; cobrir no useNavShortcuts.test.tsx, que já testa esse mapa.

<a id="a196"></a>

#### 196. A paleta não lembra o que o usuário já buscou

`Não existe` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** A paleta tem um bloco pronto de 'Buscas recentes', com opção de limpar, que nunca aparece: ninguém alimenta essa lista. Quem procura o mesmo cliente ou produto várias vezes por dia redigita o termo inteiro todas as vezes. Curiosamente a busca de mensagens do Inbox guarda histórico — a paleta, que é a porta principal, não.

**Como está hoje.** O bloco de buscas recentes só é renderizado quando a propriedade recentSearches vem preenchida, e o host da paleta não passa recentSearches, onRecentSearchSelect nem onClearRecent. Existe apenas memória dos MÓDULOS visitados (zapp-recent-modules), não dos termos digitados.

**Evidência.** `src/components/ui/command-palette.tsx:275, src/components/ui/command-palette.tsx:23, src/components/keyboard/CommandPaletteHost.tsx:31, src/hooks/integrations/useModuleCommandItems.ts:28, src/components/inbox/useGlobalSearchData.ts:6`

**Como fica na prática.** Abrir o Ctrl+K sem digitar nada e ver 'Buscas recentes: caneca personalizada · Maria Souza · nota fiscal', com um 'Limpar' ao lado; clicar numa delas repete a busca na hora.

**Benefício.** Menos digitação repetida nas buscas do dia a dia, usando um bloco de interface já construído e pago.

**Implementação.** Guardar os termos com 2+ caracteres em localStorage (padrão de safeGetJSON/safeSetJSON já usado), expor um hook pequeno no CommandPaletteHost e ligá-lo às três propriedades que a paleta já aceita. Nenhuma mudança na paleta em si.

**Referência.** Material Design — Search: histórico de buscas recentes como estado inicial do campo

<a id="a197"></a>

#### 197. Os módulos entram na paleta sem sinônimos: só o nome exato e o apelido técnico

`Melhoria` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** Procurar por 'clientes', 'leads', 'pessoas', 'fila', 'whatsapp' ou 'preferências' não encontra os módulos correspondentes: a paleta só casa com o rótulo visível e com o código interno do módulo. Existe no código uma lista rica de sinônimos para esses mesmos destinos — mas ela é substituída pela lista real de módulos e nunca é usada.

**Como está hoje.** Cada módulo vira um comando com keywords contendo apenas o próprio id — e esse id é também o que a paleta usa para reconhecer os módulos recentes, então ele precisa continuar lá. A lista defaultNavigationCommands, que traz sinônimos como 'clientes', 'leads', 'queue' e 'preferências', é apenas o valor padrão da propriedade navigationCommands, e o host sempre a sobrescreve com os módulos filtrados por papel.

**Evidência.** `src/hooks/integrations/useModuleCommandItems.ts:58, src/components/ui/command-palette.tsx:99, src/components/ui/command-palette-data.tsx:28, src/components/keyboard/CommandPaletteHost.tsx:37, src/components/ui/command-palette.tsx:35`

**Como fica na prática.** Digitar 'clientes' abre Contatos; 'fila' abre Filas; 'tema' abre Temas — mesmo que o nome na tela seja outro.

**Benefício.** O usuário acha o módulo pelo nome que ele usa no dia a dia, não pelo nome que o sistema escolheu.

**Implementação.** Adicionar um campo opcional de sinônimos (aliases) no NavItemConfig do navigation.service e concatená-lo em keywords dentro de useModuleCommandItems MANTENDO item.id como primeiro elemento (command-palette.tsx:99 depende dele para o grupo Recentes); aproveitar os termos de defaultNavigationCommands e só então remover a lista duplicada.

**Nota do verificador.** O achado se sustenta, mas com duas correções. (1) A linha de keywords é src/hooks/integrations/useModuleCommandItems.ts:58, não 57 (57 é a definição do ícone). (2) O achado propõe remover a lista duplicada defaultNavigationCommands e mover os sinônimos para keywords — mas keywords: [item.id] é carga viva: src/components/ui/command-palette.tsx:99 resolve os módulos recentes por cmd.keywords?.includes(id). Se o id sair de keywords, o grupo 'Recentes' da paleta para de funcionar. Confirmei o resto: defaultNavigationCommands com sinônimos ('clientes', 'leads', 'queue', 'preferências') em src/components/ui/command-palette-data.tsx:28-37 é só o valor padrão (command-palette.tsx:35) e o host sempre o sobrescreve (CommandPaletteHost.tsx:37).

<a id="a198"></a>

#### 198. A paleta de comandos não tem comandos — só pula entre módulos

`Não existe` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** O Ctrl+K é vendido como 'paleta de comandos', mas a única coisa que ele faz, fora navegar e achar contato/produto, é abrir a lista de atalhos. Duas ações que o sistema realmente sabe executar hoje — mostrar/ocultar a barra lateral e recarregar os dados — não estão na paleta. Já tema, notificações e redação rápida parecem existir mas não funcionam nem pelo teclado: a tecla dispara um aviso interno que nenhuma tela escuta.

**Como está hoje.** A lista de ações da paleta tem exatamente um item ('Atalhos de teclado'); dois itens anteriores foram removidos por não terem executor. Das ações globais declaradas, apenas 'alternar barra lateral' tem quem a execute e 'atualizar dados' recarrega a página direto; 'alternar tema', 'notificações' e 'redação rápida' disparam avisos internos sem nenhum ouvinte no sistema — estão quebradas também no teclado, não só ausentes da paleta.

**Evidência.** `src/components/ui/command-palette-data.tsx:47, src/components/ui/command-palette-data.tsx:39, src/hooks/ui/useGlobalKeyboardShortcuts.ts:72, src/hooks/ui/useGlobalKeyboardShortcuts.ts:79, src/hooks/ui/useGlobalKeyboardShortcuts.ts:92, src/hooks/ui/useSidebarCollapse.ts:81`

**Como fica na prática.** Digitar 'menu' no Ctrl+K e aparecer 'Mostrar/ocultar barra lateral'; digitar 'atualizar' e aparecer 'Recarregar dados'. E, num segundo passo, 'tema' passar a aparecer — depois de a troca de tema ganhar de fato um dono que responda ao atalho.

**Benefício.** Um único lugar para executar o que o sistema faz — e, de passagem, expõe que três atalhos anunciados hoje não têm efeito nenhum.

**Implementação.** Fase 1 (barata): acrescentar em defaultActionCommands os dois itens com dono comprovado — action despachando 'toggle-sidebar' (ouvido em useSidebarCollapse.ts:81) e action chamando o mesmo caminho de 'refresh-data'. Fase 2: antes de expor tema/notificações/redação rápida na paleta, dar ouvinte real aos eventos 'toggle-theme' (o alternador já existe em Sidebar.tsx via useTheme), 'toggle-notifications' e 'quick-compose' — sem isso o item fecha a paleta sem fazer nada, exatamente o que o comentário de command-palette-data.tsx:39-46 proíbe.

**Referência.** Nielsen — flexibilidade e eficiência de uso (aceleradores para usuário experiente)

**Nota do verificador.** A parte visível está certa: src/components/ui/command-palette-data.tsx:47-56 tem exatamente um item ('Atalhos de teclado') e o comentário das linhas 39-46 registra a remoção de 'Nova conversa' e 'Respostas rápidas' por falta de executor. Mas a premissa 'o sistema já sabe executar' é falsa para quase tudo: busquei os eventos em src/ e 'toggle-theme' (useGlobalKeyboardShortcuts.ts:73), 'quick-compose' (:85) e 'toggle-notifications' (:93) só são DISPARADOS — não há nenhum addEventListener para eles em todo o src/. Só 'toggle-sidebar' tem dono real (src/hooks/ui/useSidebarCollapse.ts:81) e 'refresh-data' não é evento: recarrega a página direto (:79). Então a proposta original repetiria o erro que o próprio comentário documenta. Reescrevi escopo, impacto e esforço.

<a id="a201"></a>

#### 201. Os favoritos do menu não aparecem na paleta

`Não existe` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** O usuário pode fixar módulos como favoritos no menu lateral, mas a paleta ignora essa escolha: sem digitar nada, ela mostra os módulos recém-usados e, para completar, os cinco primeiros da lista geral — que podem não ter nada a ver com o trabalho da pessoa. Quem organizou os favoritos não é recompensado onde mais importa.

**Como está hoje.** O menu lateral lê os favoritos por um hook próprio e os exibe em seção destacada. A paleta monta a lista inicial com os módulos recentes mais os cinco primeiros comandos de navegação, sem consultar favoritos.

**Evidência.** `src/components/layout/Sidebar.tsx:51, src/components/layout/Sidebar.tsx:92, src/components/layout/Sidebar.tsx:198, src/components/ui/command-palette.tsx:127, src/components/ui/command-palette.tsx:308`

**Como fica na prática.** Abrindo o Ctrl+K sem digitar: primeiro 'Fixados' (os favoritos do menu, com a estrela), depois 'Recentes', depois 'Acesso rápido'. As setas percorrem as três seções na ordem que a tela mostra.

**Benefício.** A paleta abre já apontando para o trabalho daquela pessoa, não para uma ordem genérica.

**Implementação.** Passar os favoritos já resolvidos (useSidebarFavorites + filterNavItems) do CommandPaletteHost para a paleta como uma lista nova; na paleta, inserir a seção antes dos recentes e incluí-la no array allItems (command-palette.tsx:136) para as setas e o Enter continuarem alinhados com o que é exibido.

<a id="a202"></a>

#### 202. Abrir um resultado substitui a tela e não há caminho de volta para a busca

`Melhoria` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** Escolher um contato na paleta troca a tela inteira pela conversa dele. Se era o contato errado, não existe 'voltar aos resultados': reabrir o Ctrl+K começa do zero, com o campo vazio, e a pessoa redigita o termo. Conferir três contatos parecidos significa digitar a mesma busca três vezes.

**Como está hoje.** O resultado de contato chama a abertura da conversa, que navega para a view do Inbox e dispara o evento de seleção. Ao executar o comando a paleta já zera o termo, e ao fechar um efeito limpa termo, resultados e item realçado no tique seguinte — nada é preservado para a próxima abertura.

**Evidência.** `src/lib/commandPaletteSearch.ts:36, src/lib/openContactChat.ts:41, src/components/ui/command-palette.tsx:182, src/components/ui/command-palette.tsx:210`

**Como fica na prática.** Depois de abrir um resultado, reabrir o Ctrl+K traz o último termo já digitado e selecionado (um toque apaga, Enter repete), com a lista de resultados anterior visível — como a busca de arquivos do sistema operacional faz.

**Benefício.** Comparar várias opções sem redigitar — ganho direto em triagem de contatos e produtos.

**Implementação.** Guardar o último termo em ref/estado do host (ou em localStorage junto com o histórico de buscas) e, na reabertura, pré-preencher o campo com o texto selecionado, em vez de limpar incondicionalmente no efeito de fechamento da paleta.

**Referência.** Nielsen — reconhecer em vez de lembrar; preservação do contexto de busca

<a id="a203"></a>

#### 203. O sistema sempre abre no Chat, sem lembrar a última tela nem considerar o papel

`Não existe` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** Todo mundo entra no Chat, sempre. O supervisor que vive no Dashboard, o administrador que trabalha em Conexões e o operador de campanhas do Talk X passam por um clique extra toda vez que abrem o sistema. E ao recarregar a página no meio de uma tarefa, nada garante a volta para onde se estava, a menos que o endereço completo tenha sido preservado.

**Como está hoje.** A tela inicial é fixada como 'inbox' no shell; o histórico de views só respeita outra tela se ela vier escrita no endereço. Não há nenhuma gravação da última tela visitada — a busca por uma chave de preferência desse tipo em todo o código volta vazia.

**Evidência.** `src/pages/Index.tsx:37, src/hooks/system/useNavigationHistory.ts:249, src/hooks/system/useNavigationHistory.ts:142, src/hooks/system/useNavigationHistory.ts:157`

**Como fica na prática.** Em Configurações → Preferências, um campo 'Tela inicial' com as opções 'Última tela usada', 'Chat', 'Dashboard' e os demais módulos que o papel permite; o padrão por papel seria Chat para atendente e Dashboard para supervisor/administrador.

**Benefício.** Cada perfil entra direto no seu trabalho; recarregar a página deixa de ser uma volta ao início.

**Implementação.** Gravar a view ativa em localStorage a cada navegação (safeSetJSON) e passá-la como defaultView de useNavigationHistory em Index.tsx:37, respeitando a preferência salva do usuário e caindo no padrão por papel (useUserRole) quando não houver; o endereço com ?view= continua tendo precedência (getViewFromUrl já garante isso).

<a id="a204"></a>

#### 204. As listas longas de conversas e contatos não andam pelo teclado

`Não existe` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** Na fila de conversas dá para chegar a cada item pelo teclado e abrir com Enter, mas só item por item, com Tab: numa fila de centenas de conversas isso é inviável. Não existe descer pela lista com as setas, nem saltar para a primeira não lida. A tela vazia do Chat chega a prever os atalhos 'conversa anterior' e 'próxima conversa', mas eles não têm efeito nenhum e por isso ficam escondidos. Para quem atende em volume, na prática significa levar a mão ao mouse a cada conversa.

**Como está hoje.** Cada linha da lista virtualizada é focável e abre com Enter/Espaço, mas nenhum dos componentes de lista trata ArrowUp/ArrowDown nem marca as linhas como opções de uma lista (listbox/option), então não há realce móvel nem rolagem acompanhando o teclado. O único outro elemento focável da barra é o punho de ajustar a largura. Os atalhos 'next-conversation' e 'prev-conversation' estão declarados na lista de atalhos, mas constam explicitamente entre os que não têm executor, e por isso são removidos da ajuda, da tela de remapeamento e da tela vazia do Chat.

**Evidência.** `src/components/inbox/VirtualizedRealtimeList.tsx:529, src/components/inbox/VirtualizedRealtimeList.tsx:531, src/components/inbox/ConversationListSidebar.tsx:334, src/hooks/shortcuts/defaultShortcuts.ts:95, src/components/inbox/InboxEmptyChat.tsx:32, src/components/inbox/InboxEmptyChat.tsx:71`

**Como fica na prática.** Com o foco na lista, ↑/↓ movem o realce de conversa em conversa (rolando a lista junto), Enter abre a conversa realçada e Home vai para o topo. Alt+↑/Alt+↓ trocam de conversa mesmo com o foco no campo de resposta.

**Benefício.** Atendimento em volume sem soltar o teclado, e navegação na fila que faz sentido também para leitor de tela.

**Implementação.** Dar à lista semântica de listbox/option com índice ativo e foco móvel (mesmo padrão já usado na paleta: aria-activedescendant + scrollIntoView block:'nearest', command-palette.tsx:226-234), reaproveitando o handleClick que as linhas já expõem; e ligar executores reais de 'next-conversation'/'prev-conversation' em criarAcoesGlobais via evento que o RealtimeInboxView escuta (mesmo padrão de 'inbox-open-tasks-tab'), retirando os dois ids de SHORTCUTS_SOMENTE_INFORMATIVOS.

**Referência.** Padrão ARIA Listbox (navegação por setas com foco móvel)

**Nota do verificador.** O achado exagera. A evidência citada em src/components/inbox/ConversationListSidebar.tsx:341 NÃO é um contêiner de lista focável: é o punho de redimensionar a largura (role=separator, tabIndex 0, onKeyDown de resize nas linhas 334-348). E em src/components/inbox/VirtualizedRealtimeList.tsx:527-539 CADA linha de conversa já é focável (role='button', tabIndex={0}) e abre com Enter ou Espaço — então existe acesso por teclado, e a alegação de violação de WCAG 2.1.1 não se sustenta. O que falta de fato: setas ↑/↓ para andar pela lista, semântica de listbox/option e foco móvel (nenhum ArrowUp/ArrowDown em nenhum dos dois arquivos). Confirmei o resto: 'next-conversation'/'prev-conversation' estão em DEFAULT_SHORTCUTS (defaultShortcuts.ts:27-28) e listados como sem executor (linhas 95-96), e por isso src/components/inbox/InboxEmptyChat.tsx:71 os filtra com listarAtalhosEditaveis e eles nunca aparecem na tela vazia (declarados na linha 32). Reescrevi estado, evidência, impacto e esforço.

<a id="a205"></a>

#### 205. A Atividade Recente do Dashboard não leva a nada e o "Ver todas" perde o item

`Não existe` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** O card de Atividade Recente mostra quem fez o quê e quando, mas as linhas não são clicáveis: ler 'João transferiu a conversa' não dá nenhum caminho até essa conversa. O botão 'Ver todas' abre a tela de auditoria inteira, sem filtro, e o usuário precisa reencontrar ali o evento que acabou de ler.

**Como está hoje.** Cada linha do card é uma div sem clique nem foco; o único destino é o botão 'Ver todas', que navega para a view de auditoria sem passar nenhum filtro de ator, período ou evento.

**Evidência.** `src/components/dashboard/overview/RecentActivityCard.tsx:34, src/components/dashboard/overview/RecentActivityCard.tsx:23, src/hooks/system/useNavigationHistory.ts:199`

**Como fica na prática.** Clicar na linha 'Maria resolveu a conversa com Pedro' abre essa conversa no Chat; clicar em 'Ver todas' abre a auditoria já filtrada pelas últimas 24 horas, com o evento lido em destaque no topo.

**Benefício.** Transforma um card informativo em ponto de partida de trabalho, sem nenhuma tela nova.

**Implementação.** Tornar cada linha um botão que chame openContactChat(contactId) quando o evento tiver contato (o tipo ConversationEventItem precisa carregá-lo), e passar filtro ao destino pelo navigateToView com parâmetros — o que exige incluir as chaves correspondentes em NAV_PARAM_SANITIZERS, que hoje só aceita emailContact, emailTo e cid.

**Referência.** Nielsen — correspondência entre o sistema e o mundo real: o que é mostrado como um item deve ser acionável como um item

<a id="a206"></a>

#### 206. Resultado de mensagem abre a conversa mas não para na mensagem encontrada

`Não existe` · **Impacto medio** · **Esforço Grande** · ONDA 4

**O que é.** Quando a busca de conteúdo encontra a frase procurada numa conversa de seis meses, abrir o resultado leva apenas para a conversa, posicionada no fim. A mensagem que motivou a busca fica longe, e o operador precisa rolar meses de histórico atrás dela — o que esvazia o sentido de ter achado.

**Como está hoje.** O resultado da busca não carrega identificador de mensagem (o tipo tem contato, prévia, data e tags, mas não a mensagem), e o tratamento do resultado na Inbox apenas seleciona a conversa quando há contato. Não há ancoragem nem destaque do trecho encontrado.

**Evidência.** `src/components/inbox/useGlobalSearchData.ts:12, src/components/inbox/RealtimeInboxView.tsx:308`

**Como fica na prática.** Escolher o resultado faz a conversa abrir já rolada até a mensagem, com o trecho buscado destacado em amarelo por alguns segundos e um botão 'Voltar aos resultados' no topo.

**Benefício.** A busca passa a entregar a mensagem, não só a conversa.

**Implementação.** Incluir messageId e a data da mensagem no SearchResult produzido por useGlobalSearchData; no handleGlobalSearchResult, repassar o id ao painel de chat para carregar a janela em volta dela e ancorar o scroll com scrollIntoView block:'center'. Depende de a busca de mensagens voltar a ter ponto de entrada.

<a id="a207"></a>

#### 207. Existem duas paletas e dois painéis de ajuda no código; metade está morta

`Inconsistência` · **Impacto baixo** · **Esforço Pequeno** · ONDA 4

**O que é.** Há duas implementações completas de paleta de comandos no projeto, cada uma com sua lista de recentes, e dois painéis de ajuda de atalhos. Só uma paleta e um painel estão ligados ao sistema. Isso não aparece para o usuário hoje, mas é o caminho mais curto para um ajuste futuro ser feito no arquivo errado e 'não surtir efeito' — custo escondido em toda melhoria desta dimensão.

**Como está hoje.** A paleta usada é a montada pelo provedor de teclado através do host. A outra, em src/components/CommandPalette.tsx, tem sua própria chave de recentes e escuta o mesmo evento 'open-global-search', mas não é importada por nenhuma tela (só por um teste). O painel src/components/inbox/KeyboardShortcutsHelp.tsx também não tem nenhum consumidor fora de teste.

**Evidência.** `src/components/CommandPalette.tsx:36, src/components/CommandPalette.tsx:63, src/components/keyboard/CommandPaletteHost.tsx:19, src/components/inbox/KeyboardShortcutsHelp.tsx:17`

**Como fica na prática.** Nada muda na tela. O efeito é operacional: pedir 'adicione favoritos à paleta' deixa de ter duas respostas possíveis, e um ajuste não é mais aplicado no arquivo que ninguém usa.

**Benefício.** Cada mudança futura na busca acerta de primeira, em vez de ser aplicada num arquivo inerte.

**Implementação.** Remover src/components/CommandPalette.tsx e src/components/inbox/KeyboardShortcutsHelp.tsx junto com os testes que só existem para eles (preferencias-storage-bloqueado.test.tsx:37 precisa de outro componente para o mesmo cenário de storage bloqueado; KeyboardShortcutsHelp.aria.test.tsx e botoes-icone-nomes-a11y.test.tsx:66 saem com o painel). Se algo deles for desejado, migrar para a paleta/painel vivos antes de apagar.

---

## Metricas, telemetria e validacao das mudancas

17 achados · 11 de impacto alto.

<a id="a210"></a>

#### 210. Todo erro e toda metrica de desempenho sao atribuidos a tela '/'

`Quebrado hoje` · **Impacto alto** · **Esforço Pequeno** · ONDA 1

**O que é.** O produto tem 56 telas, mas para o navegador existe praticamente um unico endereco: a barra de endereco mostra sempre a mesma pagina, com a tela trocando num parametro. Quem grava erro ou desempenho grava o endereco da pagina, nao a tela. Resultado: o agrupamento por rota que o painel ja faz junta tudo num balde chamado '/'. O recurso de agrupamento existe e esta inutilizado.

**Como está hoje.** O reportador de erros grava o caminho da pagina, que e sempre '/' no shell. O painel de erros agrupa por mensagem + rota, e a rota nao distingue tela. O coletor de desempenho da Vercel e injetado sem informar a tela.

**Evidência.** `src/lib/errorReporter.ts:79 (path: window.location.pathname), src/hooks/system/useClientErrors.ts:82-83 (rota vem de details.path), src/lib/speed-insights.ts:34 (injectSpeedInsights() sem rota), src/pages/ViewRouter.tsx:45-46 (VIEW_MAP com as telas em parametro, nao em rota)`

**Como fica na prática.** Hoje o painel Navegador mostra 'Failed to fetch — rota /' com 340 ocorrencias, sem dizer onde doi. Com a correcao: 'Failed to fetch — tela Catalogo, 280 ocorrencias, 14 sessoes distintas'.

**Benefício.** Erro passa a ter endereco: a equipe conserta a tela certa em vez de cacar no escuro.

**Implementação.** Em src/lib/errorReporter.ts:79 acrescentar view: new URLSearchParams(location.search).get('view') ao details, e usar esse campo em src/hooks/system/useClientErrors.ts:83 com queda para path. Sem migration (details e jsonb livre, ver src/lib/audit.ts:39).

<a id="a213"></a>

#### 213. Abandono do assistente de campanha por etapa ja e mensuravel sem evento novo

`Melhoria` · **Impacto alto** · **Esforço Pequeno** · ONDA 1

**O que é.** O assistente de criacao de campanha do Talk X tem 4 etapas e grava automaticamente em que etapa a pessoa estava. Isso quer dizer que a taxa de abandono por etapa pode ser medida hoje, consultando os rascunhos: quantos pararam na etapa 1, quantos na 3, quantos chegaram ao fim. E a metrica de funil mais valiosa do produto e esta ali sem ninguem olhar.

**Como está hoje.** A etapa atual entra no salvamento automatico do rascunho e e persistida na campanha. Nenhuma tela do produto le esse campo de forma agregada.

**Evidência.** `src/components/talkx/useCampaignEditor.ts:1029 (draft_step no payload salvo), src/components/talkx/useCampaignEditor.ts:1044 (o passo do wizard entra no autosave), src/integrations/supabase/types.ts:9124 (coluna draft_step), src/components/talkx/analytics/AnalyticsFunnel.tsx (componente de funil ja existente)`

**Como fica na prática.** Um grafico de funil: 'Etapa 1 Publico 100 rascunhos -> Etapa 2 Mensagem 62 -> Etapa 3 Envio 41 -> Lancadas 28'. Se a queda maior for da 2 para a 3, o problema esta na tela de envio e e la que se investe.

**Benefício.** Mostra exatamente em que etapa o cliente desiste de criar campanha, o fluxo que gera receita no produto.

**Implementação.** RPC agregadora contando campanhas por draft_step e por status (rascunho vs lancada) numa janela de dias, mais um cartao de funil reusando src/components/talkx/analytics/AnalyticsFunnel.tsx. Zero mudanca no assistente.

**Referência.** Material Design — steppers: medir conclusao por etapa

<a id="a216"></a>

#### 216. Volta rapida: o sinal mais barato de clique errado, e ele ja esta meio pronto

`Melhoria` · **Impacto alto** · **Esforço Pequeno** · ONDA 1

**O que é.** Quando alguem abre uma tela e volta em menos de alguns segundos, quase sempre errou o clique: o nome do item no menu nao corresponde ao que a tela entrega. Esse e o indicador classico de menu mal escrito e e muito mais confiavel que pesquisa com usuario. O dado necessario (horario de entrada em cada tela) ja esta sendo guardado; falta apenas a conta e o registro.

**Como está hoje.** Cada entrada do historico ja carrega o horario em que foi criada. Nada compara esse horario com o momento do voltar, e nada e gravado.

**Evidência.** `src/hooks/system/useNavigationHistory.ts:3-11 (NavigationEntry com timestamp), src/hooks/system/useNavigationHistory.ts:402-415 (goBack nao olha o timestamp da entrada que esta deixando)`

**Como fica na prática.** Lista no painel: 'Telas com mais volta em menos de 5s: Supervisao 34% das aberturas, Omnichannel 28%, Relatorios 22%'. Conclusao direta: renomear esses tres itens do menu ou explicar melhor o que eles fazem.

**Benefício.** Aponta por nome os itens de menu que enganam, com dado proprio e sem laboratorio.

**Implementação.** No goBack de src/hooks/system/useNavigationHistory.ts:402, calcular Date.now() menos o timestamp da entrada atual e enviar como ms_na_tela no evento de navegacao; agregar como percentual de voltas abaixo de 5s por tela.

**Referência.** Nielsen Norman Group — pogo-sticking / back-button rate como sinal de rotulo errado

<a id="a208"></a>

#### 208. Nenhuma navegacao e registrada: nao ha como saber por onde as pessoas andam

`Não existe` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** O sistema guarda o caminho que a pessoa percorreu entre telas, mas somente na memoria da aba aberta. Fechou a aba, o caminho desaparece e nada fica gravado. Isso significa que hoje e impossivel responder qualquer pergunta sobre navegacao: quais telas sao mais usadas, quais ninguem abre, quantas trocas de tela um atendente faz por atendimento, onde ele se perde. Qualquer melhoria de navegacao vai ser aprovada ou rejeitada por opiniao, nao por numero.

**Como está hoje.** O historico interno existe (lista de entradas com identidade, id da tela e horario) mas vive so em estado do React e nunca sai do navegador. A lista de acoes auditaveis do produto nao tem nenhum item de navegacao.

**Evidência.** `src/hooks/system/useNavigationHistory.ts:3-11 (NavigationEntry com viewId e timestamp), src/hooks/system/useNavigationHistory.ts:396-397 (entrada criada so em memoria via pushEntry), src/lib/audit.ts:6-25 (lista AuditAction sem nenhuma acao de navegacao), src/pages/Index.tsx:37 (consumo do hook)`

**Como fica na prática.** Depois de instrumentado, o dono abre a aba Telemetria e ve: 'Caixa de entrada 71% das aberturas, Talk X 9%, Churn 0,2%, Meta CAPI 0 aberturas em 30 dias'. Hoje essa tela nao existe e a resposta a essa pergunta e um chute.

**Benefício.** Transforma decisao de navegacao em decisao com dado: priorizar as telas que importam e remover as que ninguem usa.

**Implementação.** Tabela propria nav_events (user_id, view_id, origem, ms_na_tela_anterior, created_at) + RPC SECURITY DEFINER de insercao, copiando o desenho ja aprovado de search_events. Ponto de disparo unico: src/hooks/system/useNavigationHistory.ts no pushEntry/reconcileById, ou no efeito de currentView em src/pages/ViewRouter.tsx.

**Referência.** Nielsen Norman Group — medir antes de redesenhar (benchmark de usabilidade)

<a id="a212"></a>

#### 212. Acesso negado so e medido nas poucas telas com endereco proprio — as 56 telas internas negam em silencio

`Melhoria` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** Quando alguem tenta abrir area sem permissao, isso e o sinal mais valioso que existe sobre menu mal desenhado: se muita gente tenta entrar onde nao pode, o menu esta mostrando o que nao devia. Hoje esse sinal e gravado apenas nas poucas telas que tem endereco proprio. As 56 telas internas do produto — que sao praticamente todo o menu — tambem barram quem nao tem permissao, mas nao gravam nada: a pessoa ve 'Acesso restrito' e a tentativa se perde. E o pouco que e gravado so pode ser visto na tela generica de auditoria, misturado com login, mensagem e ligacao, sem contagem por area.

**Como está hoje.** O guardiao dos enderecos reais grava a tentativa (uma vez por navegacao), com a rota no campo de entidade e so a exigencia de papel nos detalhes. O portao das 56 telas internas mostra a tela de acesso restrito e nao grava nada. Nao existe nenhum painel que conte essas tentativas por area.

**Evidência.** `src/components/auth/ProtectedRoute.tsx:164-171 (logAudit unauthorized_access; rota em entityId, detalhes so com required/method), src/pages/ViewRouter.tsx:135 (portao das views) e src/pages/ViewRouter.tsx:251 (tela 'Acesso restrito' sem nenhum registro — grep de logAudit no arquivo volta vazio), src/pages/AccessDenied.tsx:12 (comentario confirmando que o registro fica no ProtectedRoute), src/lib/audit.ts:25`

**Como fica na prática.** Um quadro na aba Telemetria: 'Tentativas de acesso negado — 30 dias: Relatorios 112 (28 pessoas), Seguranca 40, Telemetria 9'. Isso diz direto que Relatorios deve sair do menu de quem nao tem permissao. Hoje, se o atendente tenta abrir Relatorios pelo menu, nem a tentativa existe.

**Benefício.** Mostra onde o menu promete o que a pessoa nao pode usar, a principal fonte de frustracao em produto com papeis.

**Implementação.** Dois passos: (1) registrar a negacao tambem no portao das views — chamada em src/pages/ViewRouter.tsx:135 quando authorized for falso, uma vez por view, com o id da view; (2) RPC agregadora (mesmo molde de search_insights) somando audit_logs onde action='unauthorized_access' agrupado por entity_id (nao por details.rota), 7/30/90 dias, com o indice idx_audit_logs_action_created_at ja existente, e um cartao novo em src/pages/AdminTelemetriaPage.tsx.

**Referência.** Nielsen — heuristica 5: prevencao de erro (nao oferecer o caminho proibido)

**Nota do verificador.** As tres evidencias conferem: src/components/auth/ProtectedRoute.tsx:164-165 grava logAudit com action 'unauthorized_access' uma vez por navegacao; src/lib/audit.ts:25 declara a acao; src/pages/AccessDenied.tsx:12 tem o comentario dizendo que o registro fica no ProtectedRoute. O indice idx_audit_logs_action_created_at tambem existe (supabase/migrations/20260830040000_idx_audit_logs_action_created_composite.sql:8). Duas correcoes materiais: (1) a rota negada NAO vai em details.rota — vai em entity_id (ProtectedRoute.tsx:167), e details leva apenas 'required' e 'method' (linhas 168-171), entao a agregacao proposta por details.rota nao encontraria nada; (2) muito mais grave: abri src/pages/ViewRouter.tsx e existe um segundo portao de permissao para as 56 telas internas (linha 135, NavigationService.canAccess) que mostra a tela 'Acesso restrito' (RestrictedView, linha 251) e NAO registra nada — grep de logAudit em ViewRouter.tsx volta vazio. Como quase todo o menu sao telas internas, o sinal hoje existente cobre so os poucos enderecos reais (/sla, /admin/roles etc.), e ate neles a rota gravada seria '/' para o shell. Ou seja: a lacuna e maior do que o achado descreve, e o painel proposto nasceria quase cego sem instrumentar tambem o portao do ViewRouter.

<a id="a214"></a>

#### 214. Evento novo nav_view_opened: a base de tudo, com molde pronto no repositorio

`Melhoria` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** Antes de inventar qualquer painel, falta o registro mais simples: alguem abriu a tela X, vindo de Y, por tal caminho. O produto ja tem um exemplo igual funcionando e aprovado para busca global: tabela de eventos que nao guarda nada sensivel, funcao de servidor que grava e funcao que devolve so os totais para o admin. Basta repetir esse desenho para navegacao, sem decidir nada novo sobre privacidade ou permissao.

**Como está hoje.** Existe search_events (eventos de busca sem o termo digitado), com a funcao log_search_event para gravar, search_insights para agregar e limpeza automatica de 90 dias agendada. Nao existe nada equivalente para navegacao.

**Evidência.** `supabase/migrations/20261016013134_search_events.sql:34 (tabela, sem o termo digitado) e :89 + :120 (limpeza de 90 dias agendada), supabase/migrations/20261031130000_search_event_rpc.sql:32-35 (insert direto revogado; RPC log_search_event SECURITY DEFINER), src/hooks/admin/useSearchInsights.ts:1-12 (leitura so agregada, barrada pela propria RPC)`

**Como fica na prática.** Evento nav_view_opened com: tela de destino, tela de origem, origem do clique (menu, busca global, atalho, link direto, voltar), segundos gastos na tela anterior, papel do usuario. Nada de texto livre, nada de nome de contato.

**Benefício.** Habilita todos os KPIs de navegacao de uma vez, com a mesma regra de privacidade que a empresa ja aceitou.

**Implementação.** Migration nova nav_events + RPC log_nav_event (copiar o molde de 20261031130000_search_event_rpc.sql:35, inclusive o purge de 90 dias de 20261016013134_search_events.sql:89 e o agendamento da linha 120). Disparo unico em src/hooks/system/useNavigationHistory.ts (pushEntry) para nao espalhar chamada por 56 telas.

<a id="a215"></a>

#### 215. Os quatro jeitos de voltar sao indistinguiveis: nao da para saber se o Voltar serve

`Não existe` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** Existem quatro formas de voltar uma tela: o botao da barra lateral (so no computador), o atalho de teclado, o arraste da borda no celular e o voltar do proprio navegador. Todos terminam na mesma funcao interna e nenhum deixa marca. Se amanha o botao Voltar ganhar lugar de destaque, nao havera como provar que a mudanca ajudou nem comparar computador contra celular.

**Como está hoje.** Botao, atalho de teclado e arraste chamam a mesma funcao recebida por propriedade; nenhum dos tres registra qual caminho foi usado. O voltar do navegador entra por outro ponto e tambem nao registra nada.

**Evidência.** `src/components/layout/SidebarBackButton.tsx:27 (onClick direto em onGoBack), src/hooks/ui/useKeyboardNavigation.ts:21-23 (Alt+Esquerda chama goBack), src/hooks/ui/useSwipeNavigation.ts:22 + src/components/layout/AppShell.tsx:76-77 (arraste ligado ao mesmo goBack, so no celular), src/pages/Index.tsx:51-56 (um unico goBack compartilhado pelos tres), src/hooks/system/useNavigationHistory.ts:268 (popstate, caminho do navegador)`

**Como fica na prática.** Painel: 'Voltar usado 1.240 vezes no mes — 58% pelo voltar do navegador, 31% pelo arraste no celular, 9% pelo atalho, 2% pelo botao da barra lateral'. Isso diria na hora que o botao esta escondido demais e que o esforco deve ir para o celular.

**Benefício.** Permite provar se o novo Voltar foi usado, por quem e em qual aparelho, em vez de supor.

**Implementação.** Acrescentar um parametro de origem em goBack/goForward (src/hooks/system/useNavigationHistory.ts:402 e 417) e passar 'botao' | 'teclado' | 'arraste' | 'navegador' de cada chamador (SidebarBackButton:27, useKeyboardNavigation:21, AppShell:77, onPopState:268); gravar no nav_events do achado anterior.

**Referência.** Apple HIG — Navigation: back affordance deve ser descoberta sem instrucao

<a id="a218"></a>

#### 218. KPI prioritario sem dado: tempo ate abrir a primeira conversa na sessao

`Não existe` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** Num produto de atendimento, o numero que mais importa na navegacao e quanto tempo passa entre o atendente entrar no sistema e ele estar atendendo alguem. Hoje o inicio desse cronometro existe (a entrada e registrada), mas o fim nao: nao existe nenhum registro de conversa aberta. Entao o KPI principal nao pode ser calculado nem hoje nem depois da mudanca.

**Como está hoje.** A entrada no sistema e registrada uma vez por sessao. A gravacao de auditoria e usada em apenas 9 pontos do produto (login, ligacao, busca de endereco, localizacao, chave de IA, erro de cliente, acesso negado) — nenhum no modulo de conversa.

**Evidência.** `src/pages/Index.tsx:87-93 (logAudit action login, uma vez por sessao), src/lib/audit.ts:6-25 (lista de acoes: nenhuma de conversa aberta), src/lib/audit.ts:34 (unico caminho de gravacao; grep de logAudit mostra 9 chamadas, nenhuma no inbox), src/components/inbox/chat/useChatPanelHandlers.ts (arquivo do gancho existe)`

**Como fica na prática.** Meta de negocio verificavel: 'mediana de 41s entre entrar e abrir a primeira conversa; apos a mudanca, 24s'. Sem o evento de conversa aberta esse par de numeros nao existe.

**Benefício.** Da ao dono um unico numero para acompanhar se a navegacao esta ajudando ou atrapalhando o atendimento.

**Implementação.** Registrar a abertura de conversa no nav_events (view_id='inbox', detalhe 'conversa_aberta'), no ponto onde o painel de chat recebe a conversa selecionada (src/components/inbox/chat/useChatPanelHandlers.ts), sem identificar o contato.

<a id="a220"></a>

#### 220. Teste A/B e liberacao por partes ja sao possiveis: a infraestrutura esta pronta e subutilizada

`Melhoria` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** Para validar uma mudanca de navegacao sem laboratorio de usabilidade, o caminho e ligar a novidade para uma parte das pessoas e comparar. Isso nao exige ferramenta nova nem contrato: o produto ja tem um sistema de chaves de funcionalidade que sorteia uma porcentagem de usuarios de forma estavel (a mesma pessoa cai sempre do mesmo lado), aceita recorte por papel, lista de pessoas especificas e prazo de validade. Hoje esse mecanismo e usado para ligar/desligar recursos, nao para medir.

**Como está hoje.** A avaliacao das chaves e feita no banco, com as cinco regras aplicadas (ligada, papeis permitidos, pessoas permitidas, pessoas bloqueadas, porcentagem de sorteio estavel, expiracao) e devolve so as chaves ligadas para quem pergunta. O modulo Contatos ja usa isso para liberar area por partes.

**Evidência.** `src/hooks/system/useFeatureFlag.ts:53-54 (allowed_roles, allowed_user_ids, blocked_user_ids, rollout_percentage, expires_at), src/hooks/system/useFeatureFlag.ts:61 (useEvaluatedFeatureFlags chamando evaluate_feature_flags), src/components/contacts/ContactsView.tsx:65 (precedente em tela de produto, via useContactsV2Flags)`

**Como fica na prática.** Criar a chave nav.voltar-destacado com sorteio de 50% e prazo de 30 dias. Metade da equipe recebe o novo Voltar. Compara-se volta rapida e trocas de tela por atendimento entre os dois grupos; se melhorar, sobe para 100%, se nao, desliga sem publicar versao nova.

**Benefício.** Permite testar mudanca de navegacao com risco controlado e volta atras imediata, sem ferramenta paga.

**Implementação.** Criar a chave em feature_flags com rollout_percentage, ler com useFeatureFlag na tela mudada e gravar no nav_events a lista de chaves ligadas na sessao (vinda de useEvaluatedFeatureFlags, src/hooks/system/useFeatureFlag.ts:61) para separar os grupos na agregacao.

<a id="a221"></a>

#### 221. A varredura automatizada de 42 telas prova que abrem, nao que a navegacao funciona

`Não existe` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** Existe um teste automatizado grande e cuidadoso que abre todas as entradas do menu, no computador e no celular, e reprova se aparecer erro de console ou requisicao falha. Isso cobre 'a tela carrega'. Nao cobre nada do comportamento de navegacao: voltar, avancar, link direto, atalho, arraste, migalhas de pao, becos sem saida. Ou seja: a mudanca de navegacao pode quebrar sem nenhum teste ficar vermelho.

**Como está hoje.** O teste visita cada entrada do mapa, confere o modulo aberto e julga ruido de rede e console; as asserções sao sobre ruido e cobertura do mapa, nunca sobre caminho percorrido. A varredura inteira tem teto de 22 minutos.

**Evidência.** `e2e/navegacao-modulos.spec.ts:1362 (titulo: abre as 42 entradas sem erro de console nem requisicao falha), e2e/navegacao-modulos.spec.ts:1366 (teto de 22 minutos), e2e/navegacao-modulos.spec.ts:1401 (assercao de ruido nao justificado), e2e/navegacao-modulos.spec.ts:1424 (assercao de cobertura do mapa)`

**Como fica na prática.** Hoje, se alguem quebrar o botao Voltar, a varredura das 42 telas continua verde e o defeito chega ao atendente. Com os cenarios de navegacao, o teste reprova antes do merge.

**Benefício.** Impede que a melhoria de navegacao se degrade em silencio nos meses seguintes.

**Implementação.** Arquivo novo e2e/navegacao-historico.spec.ts reusando os utilitarios de abrirApp/clicarDesktop de e2e/navegacao-modulos.spec.ts, sem tocar na varredura existente (que ja leva 22 minutos).

<a id="a222"></a>

#### 222. Faltam 7 cenarios automatizados de navegacao; hoje existe exatamente um

`Não existe` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** Procurando em todos os testes de ponta a ponta, so um usa o voltar e o avancar do navegador, e dentro de um fluxo especifico de e-mail. Nenhum teste exercita o botao Voltar da barra lateral, os atalhos de teclado, o arraste no celular, a tela de pagina nao encontrada, a tela de acesso negado, nem link direto para cada tela. Esses sao justamente os caminhos que a melhoria de navegacao vai mexer.

**Como está hoje.** Busca por uso de voltar/avancar nos testes de ponta a ponta retorna somente duas linhas, no mesmo arquivo e no mesmo teste. Busca pelo rotulo do botao Voltar e pelo estado 'pode voltar' na pasta de testes nao retorna nada.

**Evidência.** `e2e/email-link-contato.spec.ts:357 (page.goBack) e :360 (page.goForward) — unico caso; grep de 'Voltar à tela anterior' e de 'canGoBack' em e2e/ voltou vazio; src/components/layout/SidebarBackButton.tsx:34 (rotulo que nenhum teste exercita); src/hooks/system/__tests__/useNavigationHistory.legacyRedirect.test.tsx (prova unitaria existente)`

**Como fica na prática.** Cenarios a escrever: 1) menu A depois B, botao Voltar leva a A e o botao desaparece quando nao ha historico; 2) Alt+Esquerda e Alt+Direita andam no historico; 3) Esc volta uma tela e nao volta quando o foco esta num campo; 4) mesma tela repetida (A,B,C,B,D) e voltar cai na ocorrencia certa; 5) link direto ?view=talkx abre a tela e o voltar leva a tela anterior, nao para fora do sistema; 6) link antigo ?view=pipeline abre Tarefas no modo Quadro sem criar entrada extra; 7) rota inexistente mostra a 404 e o Voltar dela retorna ao sistema; 8) no celular 390x844, arraste da borda esquerda volta uma tela.

**Benefício.** Cada caminho de saida passa a ter rede de protecao, inclusive no celular, onde hoje nao ha nenhuma.

**Implementação.** e2e/navegacao-historico.spec.ts com os 8 cenarios; o 4 e o 6 tem logica unitaria ja testada (src/hooks/system/__tests__/useNavigationHistory.legacyRedirect.test.tsx) e precisam da prova de ponta a ponta.

<a id="a211"></a>

#### 211. Pagina nao encontrada nao deixa rastro nenhum

`Não existe` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** Quando alguem chega num endereco que nao existe (link antigo, favorito quebrado, link compartilhado por colega), a tela de erro aparece e o registro disso fica apenas no console do navegador da propria pessoa. Ninguem na empresa fica sabendo. Se metade dos atendentes tem um favorito quebrado, esse problema e invisivel para sempre.

**Como está hoje.** A tela 404 registra a rota tentada com um aviso de console, que nao sai do navegador da pessoa. Nenhuma chamada ao reportador de erros ou a auditoria.

**Evidência.** `src/pages/NotFound.tsx:11-13 (useEffect com log.error apenas), src/lib/logger.ts:78-80 (error escreve so no console), src/lib/errorReporter.ts:51 (reportClientError existe e nao e chamado la)`

**Como fica na prática.** Depois: o dono ve 'rota /inbox tentada 47 vezes por 9 pessoas no mes' e descobre que um link antigo circula no grupo da equipe. Hoje ninguem sabe que isso acontece.

**Benefício.** Becos sem saida param de ser invisiveis e viram lista de conserto.

**Implementação.** Chamar reportClientError('rota inexistente', { source: 'not-found', rota: location.pathname }) no useEffect de src/pages/NotFound.tsx:11. O canal (audit_logs via log_audit_event) e a limitacao anti-enxurrada ja existem em src/lib/errorReporter.ts.

<a id="a217"></a>

#### 217. Nao jogar evento de navegacao na tabela de auditoria: ela cresce para sempre

`Quebrado hoje` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** O caminho mais rapido para instrumentar navegacao seria usar a trilha de auditoria que ja existe, e ela aceita praticamente qualquer nome de acao sem precisar de mudanca no banco. Esse atalho e uma armadilha: a trilha de auditoria nao tem limpeza automatica, apagar linha e proibido por regra do banco, e navegacao gera dezenas de linhas por atendente por hora. Em poucos meses o custo e a lentidao da propria tela de auditoria aparecem. A tabela de eventos de busca, ao contrario, nasceu com limpeza de 90 dias.

**Como está hoje.** A trilha de auditoria so exige que o nome da acao nao seja vazio, nao tem rotina de expurgo e tem politica que bloqueia exclusao por usuario autenticado. A tabela de eventos de busca tem funcao de limpeza agendada.

**Evidência.** `supabase/migrations/20260902023300_add_check_constraints_high_write_tables.sql:30-31 (unica regra: acao nao vazia), supabase/migrations/20260404174354_30f2c688-f26a-4c18-9657-8448de6613bd.sql:3-7 (politica que bloqueia delete em audit_logs), supabase/migrations/20261016013134_search_events.sql:89 e :120 (purge_old_search_events, 90 dias, agendado)`

**Como fica na prática.** Uma equipe de 20 atendentes com 40 trocas de tela por hora gera cerca de 1,5 milhao de linhas por mes. Numa tabela sem limpeza isso vira custo de armazenamento permanente e consulta lenta na tela de auditoria que o time de seguranca usa.

**Benefício.** Evita criar uma divida de custo e lentidao justamente na tabela que a seguranca precisa manter rapida.

**Implementação.** Tabela dedicada nav_events com indice por created_at e funcao de purga agendada, copiando supabase/migrations/20261016013134_search_events.sql:89-123; nao estender a lista de AuditAction em src/lib/audit.ts:6-25 para navegacao.

<a id="a219"></a>

#### 219. Saida do sistema nao e registrada: nao ha duracao de sessao nem comparacao por papel

`Não existe` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** A entrada do usuario e registrada, a saida nao. Sem o par entrada/saida nao da para medir quanto tempo as pessoas passam no sistema, nem comparar atendente com supervisor, nem perceber que um papel abandona o produto no meio do turno. O tipo de acao para isso ja esta previsto no codigo, so nunca foi usado.

**Como está hoje.** A acao de saida existe na lista de acoes do produto, mas nenhuma parte do codigo de producao a emite — so aparece em testes.

**Evidência.** `src/lib/audit.ts:8 ('logout' declarado em AuditAction; unicas outras ocorrencias no repo sao testes: src/lib/__tests__/audit.test.ts:64), src/pages/Index.tsx:91 (unica emissao de login), src/pages/Index.tsx:34 (signOut vindo de useAuth)`

**Como fica na prática.** Painel: 'Sessao mediana — atendente 6h12, supervisor 1h40, admin 22min'. Isso diz para quem vale otimizar a navegacao primeiro. Hoje nao se sabe.

**Benefício.** Permite priorizar a navegacao pelo papel que realmente vive dentro do produto.

**Implementação.** Emitir logAudit({ action: 'logout' }) no signOut usado por src/pages/Index.tsx:34 (useAuth), antes da invalidacao da sessao; a RPC de auditoria ja aceita a acao sem migration.

<a id="a224"></a>

#### 224. Das 56 telas do sistema, nao se sabe quais estao mortas

`Não existe` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** O sistema tem 56 telas internas registradas no mapa interno, varias delas muito especificas (predicao de abandono, classificador de ticket, Meta CAPI, monitor de webhook do Gmail, migracao de midia). Cada uma dessas telas custa manutencao, ocupa espaco no menu e aumenta a chance de a pessoa clicar errado. Sem contagem de abertura, nenhuma pode ser retirada com seguranca, porque ninguem consegue provar que esta sem uso.

**Como está hoje.** O mapa de telas lista 56 entradas, incluindo telas sem entrada no menu. Nada conta quantas vezes cada uma e aberta.

**Evidência.** `src/pages/ViewRouter.tsx:45-46 (inicio do VIEW_MAP) ate src/pages/ViewRouter.tsx:102 (ultima entrada; 56 entradas no total), src/pages/ViewRouter.tsx:99 (comentario de tela sem entrada em menu), src/services/navigation.service.ts:155-166 (o menu e um recorte do mapa)`

**Como fica na prática.** Depois de 30 dias de medicao: 'churn, ticket-classifier e meta-capi: zero abertura por qualquer pessoa'. Com isso o dono decide tirar as tres do menu e encurtar a lista que o atendente percorre todo dia.

**Benefício.** Permite encurtar o menu com base em uso real, o ganho de navegacao mais barato que existe.

**Implementação.** Agregacao de nav_events por view_id com todas as chaves de VIEW_MAP (src/pages/ViewRouter.tsx:45-103) no denominador, para que tela com zero abertura apareca como zero e nao desapareca da lista, na aba Navegacao.

**Referência.** Lei de Hick — tempo de decisao cresce com o numero de opcoes

<a id="a209"></a>

#### 209. A tela chamada Telemetria mede o banco externo, nao a pessoa — e quem grava e uma funcao de servidor, nao o navegador

`Inconsistência` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** Existe uma tela de Telemetria no admin, o que da a impressao de que o produto ja e medido. Ela mostra apenas consultas lentas feitas aos bancos externos (CRM e Catalogo) e erros do navegador. Nao ha uma unica linha sobre comportamento de uso. E a consulta lenta registrada nao guarda em que tela aconteceu, entao nem para ligar lentidao a uma tela especifica ela serve.

**Como está hoje.** Cada registro tem operacao, tabela, funcao, duracao, severidade e usuario — nenhum campo de tela ou rota. O registro e escrito por uma funcao de servidor (a ponte para os bancos externos), que nao sabe em que tela a pessoa estava; o front nao envia essa informacao. No menu o item aparece como 'Telemetria BD', visivel so para administrador.

**Evidência.** `src/pages/admin-telemetria/telemetryTypes.ts:1-15 (TelemetryRow sem campo de tela/rota), src/pages/AdminTelemetriaPage.tsx:101 (subtitulo 'Consultas ao banco externo e erros do navegador'), src/services/navigation.service.ts:162 (item 'Telemetria BD', ADMIN_ONLY), supabase/functions/external-db-bridge/index.ts:119-130 (unico ponto que grava query_telemetry, sem campo de tela)`

**Como fica na prática.** Hoje o dono le '12 consultas muito lentas nas ultimas 24h' e nao tem como saber se foram no Dashboard, no Catalogo ou no Talk X. Com o campo de tela, a mesma tela passa a dizer: 'Catalogo concentra 9 das 12 consultas muito lentas'.

**Benefício.** Liga lentidao a tela e permite consertar a tela que de fato trava o atendimento.

**Implementação.** Tres pontos, nao um: (1) coluna view_id (texto) em query_telemetry via migration; (2) o front que chama a ponte passa a mandar a view atual no corpo do pedido, e supabase/functions/external-db-bridge/index.ts:119 grava no insert de emitTelemetry; (3) expor a coluna em src/pages/admin-telemetria/telemetryTypes.ts e agrupar por ela no TelemetryTopOffenders.

**Nota do verificador.** O nucleo do achado confere: abri src/pages/admin-telemetria/telemetryTypes.ts (linhas 1-15) e nao existe campo de tela ou rota; o subtitulo 'Consultas ao banco externo e erros do navegador' esta em src/pages/AdminTelemetriaPage.tsx:101; o item de menu 'Telemetria BD' com roles ADMIN_ONLY esta em src/services/navigation.service.ts:162 (linha exata, nao 162 por acaso — confirmei com grep). MAS a implementacao proposta esta errada: quem grava em query_telemetry NAO e o navegador, e uma funcao de servidor (supabase/functions/external-db-bridge/index.ts:119, campos listados nas linhas 120-130), que nao tem acesso a URL nem ao parametro ?view=. Para ligar lentidao a tela, a tela precisaria ser ENVIADA pelo front junto do pedido e so entao gravada. Alem disso o escopo e mais estreito do que o achado sugere: essa telemetria cobre so as consultas aos bancos externos (CRM/Catalogo) que passam por essa ponte, nao as consultas do produto inteiro.

<a id="a223"></a>

#### 223. O painel do dono cabe como aba nova na Telemetria, mas o item de menu precisa mudar de nome e de porta

`Melhoria` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** A tela onde esses numeros devem morar ja existe e ja tem abas (Consultas, Navegador, Sincronizacao CRM): basta uma quarta aba chamada Navegacao. Dois detalhes atrapalham: o item no menu se chama 'Telemetria BD', nome que nao convida ninguem a procurar numero de uso, e a tela e restrita a administrador, entao supervisor (que gerencia equipe e e quem mais usaria) nao enxerga — enquanto a tela de Insights de Busca, ao lado, ja aparece para supervisor.

**Como está hoje.** A tela usa um componente de abas com tres abas e cartoes de numeros no topo. O item de menu esta rotulado 'Telemetria BD' e marcado como somente administrador. A tela de Insights de Busca, por contraste, aparece no menu para a equipe e e barrada pela propria funcao de servidor, que aceita administrador e supervisor.

**Evidência.** `src/pages/AdminTelemetriaPage.tsx:113-117 (Tabs com consultas, navegador, crm-sync), src/services/navigation.service.ts:162 (item 'telemetry', label 'Telemetria BD', ADMIN_ONLY), src/services/navigation.service.ts:136 ('Insights de Busca' com STAFF_ROLES), src/hooks/admin/useSearchInsights.ts:11-12 (a RPC permite admin e supervisor)`

**Como fica na prática.** Aba Navegacao com quatro cartoes (telas mais abertas, telas com zero abertura em 30 dias, percentual de volta rapida, uso do Voltar por caminho), um funil do assistente de campanha e a lista de tentativas de acesso negado por area. Menu passa a dizer 'Telemetria' ou 'Uso e desempenho'.

**Benefício.** O dono acompanha o efeito das mudancas sozinho, na tela que ja existe, sem pedir consulta a ninguem.

**Implementação.** Nova TabsContent em src/pages/AdminTelemetriaPage.tsx:113 apontando para um NavigationInsightsPanel, no molde de src/pages/admin-telemetria/ClientErrorsPanel.tsx (periodo, atualizar, estados carregando/vazio/falha/defasado); ajustar label e roles em src/services/navigation.service.ts:162 para STAFF_ROLES se o dono quiser supervisor vendo.

---

<a id="jornada-real"></a>

## Jornada real: momentos do turno sem transição

Estas situações não apareceram nas 12 dimensões técnicas. Saíram de três leituras independentes do dia real de uso (o turno do atendente, os papéis/permissões, e o que acontece quando algo falha) e foram auditadas no código depois.

### Fim do atendimento (encerrar ou transferir) não tem transição: o atendente fica parado na conversa que já não é dele

<a id="a225"></a>

#### 225. Transferir no chat não tira o atendente da conversa transferida

`Quebrado hoje` · **Impacto alto** · **Esforço Pequeno** · ONDA 1

**O que é.** Quando o atendente transfere a conversa para outro colega ou para outra fila a partir do chat, o sistema só mostra o aviso verde "Chat transferido!". O diálogo fecha e a conversa continua aberta na tela, idêntica a antes: mesmo cabeçalho, mesmo histórico, mesmo campo de digitar. Nada indica que ela virou de outra pessoa e nada leva o atendente para o próximo atendimento. Ele precisa perceber sozinho, voltar o olho para a lista e escolher a próxima conversa na mão, dezenas de vezes por turno.

**Como está hoje.** handleTransfer chama a RPC, trata o erro e termina em um toast de sucesso — não há chamada para fechar a conversa, limpar a seleção ou abrir outra. O diálogo só se fecha sozinho (onOpenChange(false)) depois que o callback resolve.

**Evidência.** `src/components/inbox/ChatPanel.tsx:421-436 (handleTransfer termina no toast da linha 435); src/components/inbox/TransferDialog.tsx:88-90 (await onTransfer → onOpenChange(false), nada além)`

**Como fica na prática.** Depois de confirmar a transferência, o painel do chat deveria se fechar e a Inbox abrir a próxima conversa da fila do atendente (o mesmo movimento que o Talk Me já faz ao aceitar um atendimento). No lugar do chat sai um aviso curto do tipo "Conversa transferida para Ana — abrindo a próxima" e, se não houver próxima, a tela vazia da Inbox com a contagem de quem está aguardando.

**Benefício.** Cada transferência economiza o tempo de perceber, voltar à lista e escolher a próxima conversa; elimina o risco de continuar trabalhando numa conversa que já é de outro colega.

**Implementação.** Dar a ChatPanel um callback onConversationHandedOff (ou reaproveitar o onBack existente) chamado no fim de handleTransfer; em src/components/inbox/RealtimeInboxView.tsx ligar esse callback a inbox.setSelectedContactId(null) + seleção do próximo item de inboxFilters.filteredConversations, espelhando o onAccepted de TalkMeView (RealtimeInboxView.tsx:367-370).

**Referência.** Nielsen — heurística 1 (visibilidade do estado do sistema) e Material Design: ação destrutiva/terminal deve mover o usuário para o próximo contexto

<a id="a226"></a>

#### 226. Encerrar pelo cabeçalho do chat não avisa a Inbox: o diálogo fecha e nada mais acontece

`Quebrado hoje` · **Impacto alto** · **Esforço Pequeno** · ONDA 1

**O que é.** O mesmo diálogo de encerramento é usado em dois lugares, mas só um deles está ligado ao resto da tela. Pela lista de conversas, encerrar recarrega a lista. Pelo cabeçalho do chat — que é por onde o atendente encerra no fim do atendimento — o diálogo fecha, aparece "Conversa encerrada com registro" e a Inbox não é avisada de nada: a conversa encerrada fica aberta no painel, com o campo de digitar ativo, como se o atendimento continuasse.

**Como está hoje.** O diálogo é montado dentro do chat sem a propriedade onClosed, que é exatamente o gancho que o componente oferece para o pai reagir ao encerramento. No caminho da lista essa propriedade está preenchida (limpa o alvo e recarrega a lista).

**Evidência.** `src/components/inbox/chat/ChatDialogs.tsx:73 (CloseConversationDialog montado só com open/onOpenChange/contactId); src/components/inbox/ConversationListSidebar.tsx:638 (mesmo diálogo com onClosed={() => { setResolveTarget(null); inbox.refetch(); }}); src/components/inbox/CloseConversationDialog.tsx:256-265 (toast + onOpenChange(false) + onClosed?.())`

**Como fica na prática.** Ao salvar o encerramento pelo chat, o painel do chat deveria fechar e a Inbox avançar para a próxima conversa, com um aviso "Conversa encerrada — abrindo a próxima". Hoje o atendente termina olhando a conversa que ele mesmo acabou de encerrar.

**Benefício.** O encerramento, que é a ação mais repetida do turno, passa a terminar o ciclo em vez de deixar a tela num estado que o atendente precisa desfazer com a mão.

**Implementação.** Passar onClosed em ChatDialogs.tsx:73 (nova prop em ChatDialogsProps), encadeando até ChatPanel e daí para o mesmo callback de handoff de RealtimeInboxView (limpar seleção + próxima conversa + inbox.refetch()).

**Referência.** Nielsen — heurística 1 (visibilidade do estado do sistema)

<a id="a232"></a>

#### 232. No celular, encerrar deixa o atendente preso na conversa em tela cheia

`Quebrado hoje` · **Impacto alto** · **Esforço Pequeno** · ONDA 1

**O que é.** No celular a Inbox mostra uma coisa por vez: enquanto há conversa selecionada, a lista fica escondida. Como encerrar e transferir não limpam a seleção, o atendente termina o atendimento e continua olhando a tela cheia da conversa que acabou de encerrar — sem lista visível, sem próxima conversa, e com o botão Voltar como única saída, que ainda joga a conversa encerrada na janelinha flutuante de "conversa minimizada".

**Como está hoje.** O container da lista recebe a classe hidden quando isMobile && selectedContactId; a única saída é o onBack do ChatPanel, que grava a conversa como pipContact e só então limpa a seleção.

**Evidência.** `src/components/inbox/RealtimeInboxView.tsx:409 (lista escondida no mobile quando há conversa selecionada); src/components/inbox/RealtimeInboxView.tsx:463-468 (onBack mobile: setPipContact + setSelectedContactId(null)); src/components/inbox/RealtimeInboxView.tsx:565-567 (a janelinha flutuante que reabre essa conversa)`

**Como fica na prática.** No celular, ao encerrar, a tela deveria voltar sozinha para a lista (ou abrir a próxima conversa), sem deixar a conversa encerrada na janelinha de minimizadas — e com a confirmação "Conversa encerrada" visível por cima da lista.

**Benefício.** No celular, onde cada toque custa mais, o fim do atendimento deixa de exigir dois gestos e para de poluir a lista de conversas minimizadas com atendimentos já encerrados.

**Implementação.** No callback de handoff, no caminho mobile, chamar setSelectedContactId(null) sem gravar pipContact (ou abrir direto a próxima conversa), diferenciando handoff de "minimizar" no mesmo ponto de RealtimeInboxView.tsx:463-468.

**Referência.** Apple HIG — navegação hierárquica em telefone; Material Design — padrão lista/detalhe em tela única

<a id="a227"></a>

#### 227. O campo de digitar continua ativo em conversa encerrada ou já transferida

`Não existe` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** O compositor de mensagens só se desativa por falta de texto, limite de caracteres, envio em andamento ou janela de manutenção do WhatsApp. Não há nenhuma trava para conversa encerrada nem para conversa que acabou de ser passada a outro atendente. Resultado: depois de encerrar ou transferir, o atendente pode escrever uma mensagem inteira numa conversa que já não é dele e só descobrir o problema quando tenta enviar.

**Como está hoje.** A condição de desabilitar o botão de envio é apenas (!hasText && !editingMessage) || isOverLimit || isSending; a única trava com motivo na tela é a da janela de manutenção, que o próprio código descreve como "trava honesta do compositor". Nenhuma leitura de conversation_status ou de assigned_to entra nessa decisão.

**Evidência.** `src/components/inbox/chat/ChatInputArea.tsx:390 (condição do disabled); src/components/inbox/chat/ChatMessageInput.tsx:73-131 (única trava com motivo: janela de manutenção); busca por guardas de envio em src/components/inbox e src/hooks/chat não encontrou nenhuma referência a conversation_status/assigned_to no compositor`

**Como fica na prática.** Em conversa encerrada ou transferida, o campo deveria dar lugar a uma faixa com o estado e a saída: "Conversa encerrada em 06/12 por você — Reabrir conversa | Ir para a próxima" ou "Esta conversa agora é de Ana — Ver minha fila". Mesma forma da trava de manutenção, que já mostra o motivo antes da tentativa.

**Benefício.** Evita trabalho jogado fora (mensagem escrita e recusada) e erro de atendimento em conversa de outro colega.

**Implementação.** Estender a trava existente em ChatMessageInput (envioTravado/motivoTrava) com os casos conversation_status ∈ {resolved, archived} e assigned_to ≠ perfil logado, usando conversation.contact já disponível em ChatPanel; manter o botão de reabrir/assumir como ação da faixa.

**Referência.** Nielsen — heurística 5 (prevenção de erro); WCAG 2.2 SC 3.3.1 (identificação do erro antes do envio)

<a id="a228"></a>

#### 228. Não existe "próxima conversa": nem automática, nem por atalho

`Não existe` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** Encerrado ou transferido um atendimento, não há nenhum caminho no produto que leve o atendente ao próximo: nenhuma passagem automática, nenhum botão "próxima" e nenhum atalho de teclado. O teclado da Inbox só trata seleção em lote (marcar tudo, arquivar lote, marcar como lido). Em um turno com dezenas de atendimentos, essa escolha manual acontece dezenas de vezes.

**Como está hoje.** O único handler de teclado da Inbox cobre Ctrl+A, Delete/Backspace, Escape e R, todos ligados ao modo de seleção em lote. A busca por "próxima"/"next conversation" nos hooks de atalho e na ajuda de atalhos não retornou nada.

**Evidência.** `src/components/inbox/RealtimeInboxView.tsx:275-293 (handler de teclado só do modo lote); busca por "proxima|próxima|nextConversation|next conversation" em src/hooks/ui/useGlobalKeyboardShortcuts.ts, src/hooks/ui/useKeyboardNavigation.ts, src/components/inbox/RealtimeInboxView.tsx e src/components/inbox/KeyboardShortcutsHelp.tsx voltou vazia; src/components/inbox/RealtimeInboxView.tsx:367-370 (padrão correto já existente: onAccepted do Talk Me recarrega e abre a conversa certa)`

**Como fica na prática.** Depois de encerrar, a Inbox abre sozinha a conversa mais antiga aguardando na fila do atendente, com um aviso de uma linha "Próxima: Carlos Souza (esperando 4 min)" e um atalho (ex.: J) para pular para a próxima sem usar o mouse. Sem fila, a tela vazia com a contagem de quem está aguardando.

**Benefício.** Mais atendimentos por turno com o mesmo time: tira do atendente a decisão repetida de "qual é a próxima" e encurta o intervalo morto entre conversas.

**Implementação.** Expor um seletor proximaConversa(filteredConversations, contactIdAtual) em src/hooks/inbox/useInboxFilters.ts e um handler em RealtimeInboxView que o chame no handoff e também por atalho, reaproveitando inbox.handleSelectConversation (src/hooks/inbox/useRealtimeInbox.ts:229).

**Referência.** Apple HIG — continuidade de fluxo; padrão de inbox zero (Gmail "ir para a próxima conversa após arquivar")

<a id="a229"></a>

#### 229. A conversa encerrada ou transferida sai da lista mas continua aberta no painel

`Quebrado hoje` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** Os filtros da Inbox escondem conversa encerrada (ela deixa de ser "aberta") e, depois de transferir, escondem também a conversa que passou a ser de outro atendente (o chip "Em atendimento" mostra só as do próprio atendente). Como nada limpa a conversa selecionada, o atendente fica com uma conversa no painel que não existe mais em lugar nenhum da lista ao lado — não dá para clicar nela de novo, nem entender por que ela está ali.

**Como está hoje.** A filtragem remove por status (isOpenActive / isResolved) e por responsável (isAttending com o perfil logado); nenhum dos caminhos de encerrar, transferir ou devolver à fila chama setSelectedContactId, e as únicas chamadas existentes estão no botão Voltar do mobile, no deep-link, no Talk Me, na janela flutuante e no estado de conversa não encontrada.

**Evidência.** `src/hooks/inbox/useInboxFilters.ts:207-229 (filtro por status e por responsável); src/components/inbox/RealtimeInboxView.tsx:467 e :538 (únicas limpezas de seleção, ambas manuais); src/hooks/chat/useRealtimeMessages.ts:233-243 (o status muda na lista na hora, por evento, o que faz a conversa desaparecer da visão atual)`

**Como fica na prática.** Assim que a conversa deixa de pertencer à visão atual, o painel deveria sair dela: abrir a próxima ou mostrar a tela vazia da Inbox com "Conversa encerrada — ver em Resolvidas". Nada de painel órfão.

**Benefício.** Tira da tela um estado que não corresponde a nada e que faz o atendente desconfiar do sistema ou recarregar a página.

**Implementação.** No handoff (encerrar/transferir/devolver), chamar inbox.setSelectedContactId(null) antes de escolher a próxima; alternativamente, derivar no render de RealtimeInboxView que selectedContactId fora de filteredConversations encerra a seleção, no mesmo espírito do activeResolveTarget de ConversationListSidebar.tsx:261-262.

**Referência.** Nielsen — heurística 2 (correspondência entre sistema e mundo real) e 1 (visibilidade do estado)

<a id="a230"></a>

#### 230. Reabrir conversa leva a lista para o lugar certo; encerrar e transferir não levam a lugar nenhum

`Inconsistência` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** O produto já sabe reposicionar a Inbox quando o status de uma conversa muda: ao reabrir, ele troca o chip de filtro para onde a conversa passou a aparecer e recarrega a lista, com comentário no código explicando que esse é o contrato. As duas ações que fecham o atendimento — encerrar e transferir — não têm nada equivalente: o chip continua onde estava e a conversa só desaparece.

**Como está hoje.** Reabrir, nos dois caminhos (chat e lista), chama setChipTab(chipDoStatusReaberto(...)) + refetch. Encerrar pelo chat não chama nada; transferir pelo chat não chama nada; transferir pela lista só faz refetch.

**Evidência.** `src/components/inbox/RealtimeInboxView.tsx:470-477 (onReopenConversation: setChipTab + refetch); src/components/inbox/ConversationListSidebar.tsx:229-231 (mesmo contrato no caminho da lista); src/components/inbox/ConversationListSidebar.tsx:235-251 (handleListTransfer: só refetch); src/components/inbox/chat/ChatDialogs.tsx:73 (encerrar pelo chat: nada)`

**Como fica na prática.** Ao encerrar, além de avançar para a próxima, a lista poderia mostrar por um instante onde a conversa foi parar: "Conversa movida para Resolvidas" com link para o chip Resolvidas — o mesmo tipo de reposicionamento que já acontece ao reabrir.

**Benefício.** Comportamento previsível entre ações do mesmo tipo: o atendente aprende uma regra só e passa a confiar no que a tela mostra depois de cada ação.

**Implementação.** Reaproveitar o padrão de chipDoStatusReaberto criando o caminho inverso no handoff (encerrar → chip resolvidas como atalho de confirmação, transferir → manter chip atual e avançar), chamado do mesmo callback de handoff em RealtimeInboxView.

**Referência.** Nielsen — heurística 4 (consistência e padrões)

<a id="a231"></a>

#### 231. "Devolver à fila" é o terceiro fim de atendimento e também para no toast — sem nem recarregar a lista

`Não existe` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** Além de encerrar e transferir, o atendente tem a opção de devolver a conversa para a fila (quando não é ele que deve atender). É igualmente um fim de atendimento, e é o caso mais pobre dos três: aparece "Conversa devolvida à fila", a conversa continua aberta na tela do atendente e a Inbox não recarrega nada — ao contrário do caminho de transferência pela lista, que ao menos recarrega.

**Como está hoje.** returnToQueue chama a RPC, trata erro e termina em toast.success; não há limpeza de seleção, refetch nem navegação. Assumir conversa, no mesmo arquivo, segue o mesmo formato.

**Evidência.** `src/hooks/chat/useConversationActions.ts:399-409 (returnToQueue: RPC + toast, nada mais); src/components/inbox/ChatPanel.tsx:477 e :499 (a ação é oferecida no cabeçalho do chat sem nenhum callback de saída)`

**Como fica na prática.** Ao devolver à fila, a conversa deveria sair do painel do atendente na hora (ela não é mais dele) e a Inbox abrir a próxima, com aviso "Devolvida à fila Suporte".

**Benefício.** Fecha o último dos três fins de atendimento com o mesmo comportamento, evitando que o atendente responda numa conversa que ele acabou de devolver.

**Implementação.** Fazer ChatPanelHeader/ChatPanel encadearem o mesmo callback de handoff após onReturnToQueue (e após onAssumeConversation o inverso: abrir a conversa assumida), incluindo inbox.refetch().

### Troca de turno no mesmo computador: o rastro de navegação do atendente anterior fica para o próximo

<a id="a233"></a>

#### 233. A primeira conversa do turno abre na aba que o colega deixou escolhida

`Quebrado hoje` · **Impacto alto** · **Esforço Pequeno** · ONDA 1

**O que é.** A aba do painel da conversa (Mensagens, Notas, CRM, Arquivos, Tarefas...) é lembrada no computador, não na conta. Quem sai do turno deixa a última aba que usou gravada; quem entra depois, com a própria conta, abre a primeira conversa do dia já nessa aba. O atendente novo vê a tela de Notas ou de Arquivos no lugar do histórico de mensagens e tende a concluir que a conversa está vazia ou que o sistema travou — justamente no momento em que ele precisa responder rápido. A partir da segunda conversa o comportamento volta ao normal, o que torna o problema ainda mais difícil de ele relatar.

**Como está hoje.** A preferência é gravada numa chave de navegador sem dono (`zapp:inbox:conversation-tab`) e lida no primeiro render do inbox. Na inicialização o valor entra marcado como 'restaurado', e a regra de resolução da aba faz o valor restaurado valer para QUALQUER conversa aberta, inclusive a primeira depois de um login novo — comportamento deliberado para reload do mesmo usuário, mas que não distingue 'mesmo usuário recarregou' de 'outro usuário logou'.

**Evidência.** `src/hooks/inbox/useInboxUIState.ts:15 (chave sem dono), :24-31 (leitura), :52 (estado inicial), :59 (gravação); src/components/inbox/resolveActiveTab.ts:32 (`if (tabState.restaurada) return tabState.tab;`); src/components/inbox/RealtimeInboxView.tsx:201 (`restaurada: true` na montagem)`

**Como fica na prática.** Carlos sai do turno com a aba Notas aberta. Júlia entra com o login dela e clica na primeira conversa da fila: hoje aparece a tela de Notas (vazia, porque o contato não tem nota). Com o ajuste, Júlia abre em Mensagens, e Carlos continua caindo na aba dele quando recarregar a página no próprio turno.

**Benefício.** Acaba o relato recorrente de 'a conversa abriu vazia' no começo do turno e cada atendente mantém sua própria preferência de aba.

**Implementação.** Trocar `CONVERSATION_TAB_STORAGE_KEY` por uma função `conversationTabStorageKey(userId)` no padrão `zapp.inbox.conversation-tab:<userId>` (mesmo molde de src/hooks/inbox/useInboxFilters.ts:53), lendo o dono via `useAuth().profile?.id` dentro de `useInboxUIState`; sem dono, não lê nem grava (cai em 'chat'). Não precisa migrar o valor antigo — basta ignorá-lo e removê-lo na primeira leitura.

**Referência.** Nielsen — heurística 1 (visibilidade do estado do sistema): o estado mostrado deve corresponder ao contexto do usuário atual

<a id="a234"></a>

#### 234. Sair do sistema não apaga as preferências de navegação do atendente que saiu

`Não existe` · **Impacto alto** · **Esforço Pequeno** · ONDA 1

**O que é.** A limpeza que acontece no logout cobre o que é claramente sigiloso: rascunhos de mensagem, cache offline e fila de envio. As preferências de navegação ficaram fora. Resultado: mesmo quem faz logout corretamente deixa no computador a aba da conversa, a lista de 'Recentes' da busca rápida e os recentes do menu do celular. Como essas três chaves também não têm dono, o próximo atendente herda tudo.

**Como está hoje.** A função de limpeza do logout chama apenas cache offline, rascunhos de e-mail/inbox/chat de equipe e a fila de envio. Ela é executada em três caminhos (troca de usuário na mesma aba, evento de logout e o `signOut` manual), mas nenhuma das chaves de navegação está na lista.

**Evidência.** `src/hooks/auth/useAuth.tsx:38-49 (limparDadosLocaisDoUsuario: 5 limpezas, nenhuma de navegação), :180 (troca de identidade), :201 (SIGNED_OUT), :296 (signOut manual)`

**Como fica na prática.** Carlos clica em Sair. Hoje a aba Notas e os 'Recentes' dele continuam no computador. Com o ajuste, ao sair, o rastro de navegação dele é descartado junto com os rascunhos — e o computador volta ao estado neutro para o próximo.

**Benefício.** O logout passa a significar de verdade 'meu rastro saiu desta máquina', sem depender do próximo atendente perceber que está vendo preferência alheia.

**Implementação.** Duas opções, complementares: (a) escopar as chaves por usuário (achados 1, 3 e 4) — preferível, porque preserva a preferência de cada um; (b) adicionar remoção explícita das chaves de navegação em `limparDadosLocaisDoUsuario`. Fazendo (a), o (b) só é necessário como faxina única das chaves globais antigas.

<a id="a235"></a>

#### 235. A busca rápida (Ctrl+K) mostra os 'Recentes' do colega

`Quebrado hoje` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** Ao abrir a busca rápida de módulos, o grupo 'Recentes' lista os últimos lugares visitados — mas essa lista é do computador, não da conta. O atendente novo abre o atalho e vê os módulos que o colega usou (por exemplo Relatórios, Configurações, Catálogo), não os dele. Nos primeiros dias isso já basta para o recurso parecer aleatório e deixar de ser usado. Pior: pode revelar ao colega seguinte por onde o anterior andou.

**Como está hoje.** Os ids dos módulos recentes são gravados numa chave global do navegador (`zapp-recent-modules`), lida pela paleta ao abrir. A lista é filtrada pelas permissões do usuário atual — ou seja, um módulo que ele não pode ver não aparece —, mas tudo que ambos podem ver é compartilhado. A mesma lógica está duplicada em um segundo componente de paleta que hoje só é usado por teste, o que facilita corrigir um lado e esquecer o outro.

**Evidência.** `src/hooks/integrations/useModuleCommandItems.ts:14 (chave sem dono), :18-25 (leitura), :28-36 (gravação), :59 (grava ao navegar); src/components/ui/command-palette.tsx:98 (grupo Recentes lê a chave); lógica duplicada em src/components/CommandPalette.tsx:22 e :25-34 (importado apenas por src/hooks/ui/__tests__/preferencias-storage-bloqueado.test.tsx:37)`

**Como fica na prática.** Júlia aperta Ctrl+K no começo do turno: hoje aparece 'Recentes: Relatórios, Conexões, Catálogo' (do Carlos). Com o ajuste, aparece vazio no primeiro dia dela e, a partir do segundo, os módulos que ela mesma abriu.

**Benefício.** O atalho mais rápido do produto passa a refletir o uso de quem está logado, o que é o que faz 'Recentes' valer a pena.

**Implementação.** Receber o id do usuário em `getRecentModuleIds`/`pushRecentModuleId` e montar a chave como `zapp.command.recent-modules:<userId>`; o chamador (src/components/keyboard/CommandPaletteHost.tsx) já tem acesso ao contexto de autenticação. Remover a chave global na primeira leitura, sem migrar. Aproveitar para apagar a cópia morta em src/components/CommandPalette.tsx ou fazê-la reusar o hook.

**Referência.** Material Design — navegação recente é preferência de conta, não de dispositivo

<a id="a236"></a>

#### 236. No celular compartilhado, o menu abre com os 'Recentes' do turno anterior

`Quebrado hoje` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** O menu lateral do celular tem um bloco 'Recentes' com os últimos módulos abertos. Ele também é guardado por aparelho, não por conta. Em celular de balcão ou de frota — o caso mais comum de aparelho compartilhado — o atendente do turno seguinte abre o menu e encontra os atalhos do colega no lugar de destaque, acima das seções normais.

**Como está hoje.** Os recentes do menu são lidos e gravados numa chave global (`mobile-drawer-recents`), lidos a cada abertura do menu e exibidos num bloco 'Recentes' no topo da lista.

**Evidência.** `src/components/mobile/MobileDrawerMenu.tsx:63 (chave sem dono), :66-74 (leitura/gravação), :123 (lê ao abrir o menu), :131 (grava ao navegar), :245-249 (bloco 'Recentes' na tela)`

**Como fica na prática.** No celular do balcão, Júlia abre o menu e hoje vê 'Recentes: Disparos, Catálogo' (do turno da manhã). Com o ajuste, ela vê os recentes dela — e o aparelho não conta mais para quem o usou antes.

**Benefício.** Em aparelho compartilhado cada atendente tem seus próprios atalhos, e o menu deixa de expor o caminho percorrido pelo turno anterior.

**Implementação.** Mesmo tratamento do achado 3: chave `zapp.mobile.recents:<userId>` via `useAuth().profile?.id` (o componente já está dentro do `AuthProvider`, pois recebe `onLogout`), sem leitura/gravação quando não há dono.

<a id="a238"></a>

#### 238. Os grupos abertos/fechados da barra lateral também são herdados do colega

`Inconsistência` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** A barra lateral agrupa os módulos em seções que o atendente abre e fecha (Vendas & CRM, Automação & IA, Analytics...). Essas aberturas são lembradas por computador. Duas preferências vizinhas da mesma barra — os favoritos e o recolhimento — já pertencem ao usuário; esta ficou de fora. O atendente novo encontra o menu organizado do jeito do colega: a seção que ele usa fechada e três que não usa abertas, o que custa cliques a cada navegação.

**Como está hoje.** O estado aberto/fechado de cada grupo é gravado num único objeto em chave global (`zapp-sidebar-groups`) e lido no primeiro render de cada grupo, sem nenhuma referência ao usuário.

**Evidência.** `src/components/layout/SidebarNavGroup.tsx:19 (chave sem dono), :21-37 (leitura/gravação), :41-44 (estado inicial lido da chave); contraste com src/hooks/ui/useSidebarCollapse.ts:19 e src/hooks/ui/useSidebarFavorites.ts:19-21, que já usam `:<userId>``

**Como fica na prática.** Carlos trabalha em Analytics e deixa só essa seção aberta. Júlia, do atendimento, entra e hoje encontra Analytics aberta e Vendas & CRM fechada. Com o ajuste, ela retoma o menu como ela mesma deixou no turno anterior dela.

**Benefício.** O menu de cada atendente fica estável entre turnos, em vez de ser reconfigurado pelo último que usou a máquina.

**Implementação.** Passar o dono para `SidebarNavGroup` (ou ler no componente pai, src/components/layout/Sidebar.tsx, que já conhece o usuário) e montar `zapp.sidebar.groups:<userId>` pelo mesmo auxiliar do achado 5; sem dono, manter o padrão em memória sem gravar.

<a id="a240"></a>

#### 240. Nenhum teste cobre 'trocar de atendente não herda preferência de navegação'

`Não existe` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** O cuidado com troca de turno já é testado onde foi tratado: há casos automáticos garantindo que rascunhos de conversa, rascunhos do chat de equipe e a fila de envio não sobrevivem ao logout. Para as preferências de navegação não existe nenhum caso equivalente — é por isso que a regressão passou e por isso ela pode voltar depois de corrigida. Como o problema só aparece na PRIMEIRA conversa aberta após um login, é quase impossível pegá-lo em teste manual.

**Como está hoje.** A pasta de testes de autenticação cobre rascunho do inbox, rascunho do chat de equipe, fila offline e troca de identidade/papel. Não há caso para aba da conversa, recentes da busca rápida, recentes do menu do celular, grupos da barra ou modo das Tarefas.

**Evidência.** `src/hooks/auth/__tests__/ contém useAuth.rascunho-inbox-logout.test.tsx, useAuth.rascunho-teamchat-logout.test.tsx, useAuth.fila-offline-logout.test.tsx, useAuth.trocaUsuarioPapel.test.tsx e nenhum arquivo de preferência de navegação; src/components/inbox/__tests__/resolveActiveTab.test.ts:10-29 testa reload do mesmo usuário, nunca troca de usuário`

**Como fica na prática.** O teste novo descreve o turno em uma frase: 'usuário A grava aba Notas; usuário B loga; a primeira conversa que B abre mostra Mensagens'. Se alguém reintroduzir a chave sem dono, a verificação automática reprova antes de ir ao ar.

**Benefício.** A correção fica protegida: a situação de turno compartilhado passa a ser verificada em cada alteração, não descoberta pelo atendente no balcão.

**Implementação.** Adicionar um caso em src/components/inbox/__tests__/resolveActiveTab.test.ts (ou um novo `useInboxUIState.troca-de-usuario.test.ts`) gravando a chave do usuário A e montando o hook com o usuário B; e um caso de logout em src/hooks/auth/__tests__/ no molde do useAuth.rascunho-inbox-logout.test.tsx cobrindo as chaves de navegação.

<a id="a237"></a>

#### 237. Não existe um único lugar que monte as chaves 'por dono' — cada tela repete a convenção à mão

`Não existe` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** O produto já tem a regra certa: preferência de usuário é gravada com o dono embutido no nome. Ela está aplicada em pelo menos seis telas, cada uma escrevendo o nome da chave por conta própria, copiando o padrão de uma vizinha. Não há nenhuma função central que gere esses nomes nem nenhuma verificação automática. Foi exatamente por isso que três preferências de navegação ficaram de fora: quem as escreveu não tinha de onde puxar a regra. Sem fechar essa porta, a quarta e a quinta também vão escapar.

**Como está hoje.** Cada arquivo declara sua própria função de chave (favoritos, recolhimento e grupos da barra, filtros do inbox, histórico de busca, visão de Arquivos, presença, nudge de MFA), com dois formatos conviventes (`zapp.<area>:<id>` e `zapp-<area>:<id>`). A pasta de utilitários de armazenamento tem apenas um auxiliar genérico de leitura/gravação segura, nenhum gerador de chave por dono.

**Evidência.** `Convenção repetida à mão em src/hooks/ui/useSidebarFavorites.ts:19-21, src/hooks/ui/useSidebarCollapse.ts:19, src/hooks/inbox/useInboxFilters.ts:53, src/hooks/system/useSearchHistory.ts:24, src/hooks/chat/useFilesViewState.ts:69, src/hooks/crm/useAgentPresence.ts:19, src/components/security/MfaAdminNudge.tsx:12; nenhum gerador central (`ls src/lib | grep -E 'storage|key'` devolve só safeStorage.ts, storage_object_reference.ts, storage_object_upload.ts)`

**Como fica na prática.** Hoje, quem cria uma preferência nova copia o nome da chave de um arquivo vizinho — ou esquece o dono, como aconteceu com a aba da conversa. Com um auxiliar único (`chaveDoUsuario('inbox.conversation-tab', userId)`), a forma correta é a mais fácil, e um teste de guarda reprova chave de preferência sem dono.

**Benefício.** A próxima preferência nasce já isolada por atendente, sem depender de alguém lembrar da regra numa revisão.

**Implementação.** Criar `src/lib/userStorageKey.ts` com `chaveDoUsuario(area, userId)` padronizando `zapp.<area>:<userId>`, apontar as chaves novas (achados 1, 3, 4, 6, 7) para ela e migrar as existentes só quando o arquivo já for tocado. Acrescentar um guard em `scripts/ci/` que reprove literais de localStorage com prefixo de preferência e sem `:${`.

<a id="a239"></a>

#### 239. O modo das Tarefas (Lista/Quadro/Agenda) vem do turno anterior

`Inconsistência` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** O módulo Tarefas lembra em que modo o atendente estava: Lista, Quadro (kanban) ou Agenda. Essa escolha é guardada por computador. O atendente novo abre Tarefas e cai no Quadro que o colega preferia — ou num modo que nem ele nem o colega escolheram, porque abrir Tarefas por um link antigo do menu grava 'Quadro' automaticamente e esse valor fica para todos que usarem a máquina depois.

**Como está hoje.** A chave `tasks-mode` é global e tem dois lados que escrevem nela: o próprio módulo de Tarefas, que lê a preferência já no primeiro render, e o redirecionamento de link legado, que grava 'board' quando a entrada vem do id antigo `pipeline`.

**Evidência.** `src/components/tasks/TasksModule.tsx:28 (`const STORAGE_KEY = 'tasks-mode'`, sem dono); src/hooks/system/useNavigationHistory.ts:109 (mesma chave), :126-134 (grava 'board' na entrada legada)`

**Como fica na prática.** Carlos usa o Quadro todo dia. Júlia abre Tarefas e hoje vê um kanban cheio de colunas em vez da lista simples que ela usa. Com o ajuste, cada um retoma o próprio modo.

**Benefício.** Tarefas abre no formato de trabalho de quem logou, sem o atendente novo precisar trocar o modo toda manhã.

**Implementação.** Centralizar a chave numa função `tasksModeStorageKey(userId)` usada pelos dois pontos (TasksModule e o redirecionamento legado do useNavigationHistory). O redirecionamento legado roda antes do render e precisa do id do usuário disponível de forma síncrona; se não estiver, gravar nada e deixar o módulo decidir pelo padrão — o redirecionamento de tela continua valendo.

### Pausa e volta da pausa não existem como momento do sistema — e no celular nem dá para entrar em pausa

<a id="a241"></a>

#### 241. No celular não existe como entrar em pausa

`Não existe` · **Impacto alto** · **Esforço Pequeno** · ONDA 1

**O que é.** Quem atende pelo celular não tem nenhuma forma de dizer que saiu. O menu do celular mostra a bolinha e a palavra "Online" embaixo do nome, mas é só enfeite: o aplicativo manda "Online" fixo, sempre, independente do que a pessoa escolheu antes no computador. O único lugar do produto que deixa trocar o status é a fotinho no rodapé da barra lateral, e essa barra só é desenhada no desktop. Resultado: no celular o atendente aparece eternamente disponível, inclusive durante o almoço.

**Como está hoje.** MobileShell manda o valor literal "online" para o cabeçalho e para o menu do celular, e o menu só recebe agentStatus (para pintar) — nunca recebe uma função de troca. A troca existe apenas no SidebarUserPill, renderizado dentro da Sidebar, que o AppShell só monta quando não é celular e não está em modo zen.

**Evidência.** `src/components/mobile/MobileShell.tsx:75, src/components/mobile/MobileShell.tsx:94; src/components/mobile/MobileDrawerMenu.tsx:32, src/components/mobile/MobileDrawerMenu.tsx:199-207; src/components/layout/SidebarUserPill.tsx:70-76; src/components/layout/Sidebar.tsx:247; src/components/layout/AppShell.tsx:105-107`

**Como fica na prática.** No menu lateral do celular, logo abaixo do nome, a linha "● Online" passa a ser um botão: ao tocar, abre uma folha com Online / Em pausa / Offline e, ao escolher "Em pausa", a bolinha fica amarela e volta para o menu com o aviso "Você está em pausa". Mesma coisa no modo zen do desktop (hoje a barra lateral desaparece e leva o controle de status com ela).

**Benefício.** O atendente de celular passa a poder sinalizar que saiu, e o supervisor deixa de ver equipe "toda online" durante o almoço.

**Implementação.** MobileShell: trocar agentStatus="online" por useMyPresenceStatus() e passar onStatusChange={setMyPresenceStatus} para MobileDrawerMenu (e MobileHeader, só leitura). No MobileDrawerMenu, aceitar a prop nova e reaproveitar o mesmo bloco de opções de ProfileMenuContent (STATUS_OPTIONS) em um Sheet/lista tocável.

**Referência.** Nielsen — heurística 1 (visibilidade do estado do sistema) e paridade funcional entre plataformas

<a id="a242"></a>

#### 242. Marcar-se "Ausente" não para a chegada de novas conversas

`Não existe` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** Entrar em pausa hoje não protege ninguém: a regra que escolhe para qual atendente mandar a conversa nova olha só se a pessoa está cadastrada, ativa e na fila — nunca pergunta se ela está online, ausente ou offline. Então o atendente que avisou que saiu continua recebendo cliente, e aquele cliente fica esperando resposta de alguém que não está na frente da tela. É exatamente a situação de cliente parado que a pausa deveria evitar.

**Como está hoje.** A função de escolha do atendente filtra membro da fila ativo, perfil ativo e papel de agente, respeita teto por atendente e habilidades, e ordena por round robin ou menos ocupado. Em nenhum ponto há relação com a tabela de presença (agent_presence) nem com o status declarado.

**Evidência.** `supabase/migrations/20261011193310_queues_distribution_overflow.sql:142-176 (cláusula WHERE/ORDER BY de queue_pick_agent, sem presença); supabase/migrations/20261011193310_queues_distribution_overflow.sql:183-200 (auto_assign_to_queue_agent chama o helper); src/hooks/crm/useAgentPresence.ts:5 (os três status existem só no cliente)`

**Como fica na prática.** Atendente entra em pausa às 12h05. A próxima mensagem nova da fila vai para o colega disponível, não para ele. Na tela de Filas, o nome dele aparece com a tarja "em pausa — fora da distribuição" e volta à roda sozinho quando ele sai da pausa.

**Benefício.** Cliente novo cai em quem está de fato na tela; a pausa passa a valer algo em vez de ser uma bolinha colorida.

**Implementação.** Em queue_pick_agent, adicionar um LEFT JOIN em public.agent_presence ap ON ap.user_id = p.user_id e exigir COALESCE(ap.status,'offline') = 'online' (ou status <> 'away'), com fallback para o comportamento atual quando NENHUM candidato sobrar, para não deixar conversa sem dono. Migration nova em supabase/migrations/ seguindo docs/agentes/banco.md.

<a id="a243"></a>

#### 243. A conversa que ficou com quem saiu só é devolvida depois de 30 minutos, pela rotina do servidor

`Quebrado hoje` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** Quando o atendente sai, as conversas que já estavam com ele ficam paradas. A devolução automática não escuta o "Ausente" que ele marcou: ela considera "ausente" quem não teve atividade de sessão nos últimos 30 minutos, e essa verificação roda de 5 em 5 minutos no servidor. Na prática, quem avisa que vai almoçar não acelera nada — o cliente dele pode esperar mais de meia hora antes de alguém assumir.

**Como está hoje.** run_queue_rebalance roda via cron a cada 5 minutos e chama reassign_absent_agents(minutos), que define ausente por ausência de user_sessions.last_activity_at recente (padrão 30 min, mínimo 5). A tabela agent_presence e o status escolhido no menu não entram nessa conta.

**Evidência.** `supabase/migrations/20261129130000_par078_rebalanceamento_automatico.sql:85 (cron */5), :99-101 (padrão 30 min); supabase/migrations/20260829040000_fix_reassign_absent_agents_last_seen_at.sql:35-60 (critério por user_sessions.last_activity_at); src/hooks/crm/useQueueRebalanceAuto.ts:19-22`

**Como fica na prática.** Ao confirmar a pausa, aparece "Suas 4 conversas abertas serão devolvidas à fila agora — ou mantenha com você". Escolhendo devolver, o colega online já vê o cliente na fila dele em segundos, em vez de só depois da varredura do servidor.

**Benefício.** Corta até 35 minutos de espera do cliente a cada pausa anunciada.

**Implementação.** No momento em que setMyPresenceStatus grava 'away', chamar reassign_absent_agents (ou uma RPC nova, por usuário, reaproveitando o corpo existente) para as conversas daquele atendente; manter o cron como rede de segurança. A RPC precisa de guard próprio, pois a atual exige admin/supervisor.

<a id="a245"></a>

#### 245. A volta da pausa não responde "o que chegou enquanto eu estive fora?"

`Não existe` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** Ao voltar, o atendente cai exatamente na tela congelada que deixou. Não há nenhum resumo do intervalo: quantas mensagens chegaram, quais conversas dele ficaram sem resposta, o que foi transferido para outra pessoa. O que existe é a lista geral de notificações não lidas, que não sabe quando a pausa começou nem quando terminou — ela mistura o que chegou há dois dias com o que chegou nos últimos 40 minutos.

**Como está hoje.** As notificações são uma lista plana das 100 mais recentes com marca de lida/não lida, sem recorte por período de ausência. Marca de "última leitura" por conversa existe apenas no chat interno da equipe, não no atendimento ao cliente.

**Evidência.** `src/hooks/system/useNotifications.ts:51 (contagem de não lidas), :71-72 (lista única, 100 itens, só ordenada por data); src/hooks/team-chat/useTeamMessages.ts:172 (last_read_at existe só no team chat); busca por "enquanto você esteve fora"/"catch-up"/"desde a última" em src/ não retornou nenhuma tela de retomada`

**Como fica na prática.** Ao tocar em "Voltar ao atendimento", antes de liberar a tela aparece um cartão: "Você esteve fora 42 min — 3 mensagens novas em 2 conversas suas, 1 conversa foi para a Ana, 2 clientes novos entraram na sua fila", cada linha clicável, e um botão "Começar".

**Benefício.** O atendente retoma sabendo a quem responder primeiro, em vez de descobrir mensagem atrasada por reclamação do cliente.

**Implementação.** Guardar o instante de entrada na pausa (ao gravar 'away'). Na volta, uma consulta por esse intervalo em messages (conversas do atendente) e em conversation_events (transferências/devoluções) alimenta um cartão de retomada, no mesmo componente de sobreposição da pausa.

**Referência.** Nielsen — heurística 1 e 6 (reconhecer em vez de lembrar)

<a id="a248"></a>

#### 248. Ficar com a aba aberta conta como estar presente

`Quebrado hoje` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** O sistema conclui que o atendente está disponível pelo simples fato de o navegador estar aberto: a cada 25 segundos a aba avisa "estou aqui", mesmo que a pessoa tenha saído para o almoço e deixado o computador ligado. Como não há nenhuma detecção de inatividade ou de aba em segundo plano, esse atendente continua verde para o supervisor e continua contando como capacidade de atendimento — ou seja, a operação se vê com mais gente do que tem de fato.

**Como está hoje.** O batimento roda em intervalo fixo de 25 segundos republicando o último status escolhido; só a parada do batimento (expiração de 75 s no cliente, 90 s no servidor) vira offline. Em todo o src/ não há nenhum tratamento de inatividade do usuário nem de visibilidade da aba ligado à presença (os dois usos de visibilitychange são animação de botão e pausa de monitoramento).

**Evidência.** `src/hooks/crm/useAgentPresence.ts:14-17, :132 (batimento de 25s republicando myStatus); supabase/migrations/20260925100542_agent_presence_server_ttl.sql:14-17 (offline só por falta de batimento); src/components/ui/liquid-metal-button.tsx:110 e src/components/monitoring/hooks/useEvolutionMonitoring.ts:92 (únicos visibilitychange do app, sem relação com presença); src/hooks/business/useOnlineCapacity.ts:50-52`

**Como fica na prática.** Depois de 10 minutos sem teclado, mouse ou toque, a bolinha do atendente vira amarela sozinha, com o aviso discreto "Marcamos você como ausente por inatividade — clique para voltar". Qualquer clique devolve para Online.

**Benefício.** O painel do supervisor e as contas de capacidade passam a refletir quem está realmente atendendo.

**Implementação.** Hook novo de inatividade (eventos de pointer/key/visibilitychange, temporizador em minutos) ligado ao AppShell: ao estourar, chama setMyPresenceStatus('away') marcando a mudança como automática (para não sobrescrever a escolha manual de 'offline'); qualquer interação volta para 'online'.

<a id="a246"></a>

#### 246. A pausa nunca termina sozinha e ninguém lembra o atendente

`Não existe` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** "Ausente" é um interruptor permanente: fica guardado no navegador daquela máquina e é republicado toda vez que o atendente abre o sistema, sem prazo e sem lembrete. Quem esquece de voltar passa o resto do dia — e os dias seguintes, no mesmo computador — marcado como ausente, sumindo das contas de capacidade da operação. E não existe nada que pergunte "ainda em pausa?".

**Como está hoje.** A escolha é gravada em localStorage por usuário e relida na entrada; a cada 25 segundos ela é republicada no banco. Não há temporizador, prazo de validade nem aviso de retorno em nenhum ponto do fluxo.

**Evidência.** `src/hooks/crm/useAgentPresence.ts:159-168 (grava no localStorage e publica), :91 (relê o valor salvo ao entrar), :132 (republica a cada 25s); src/hooks/business/useOnlineCapacity.ts:50-52 (só conta quem está 'online')`

**Como fica na prática.** Na pausa, o cronômetro mostra o tempo corrido; aos 30 minutos aparece a pergunta "Ainda em pausa? Voltar ao atendimento / Continuar em pausa". Se o atendente não responde, o sistema o leva de volta para Online e registra o retorno.

**Benefício.** Acaba o atendente "fantasma em pausa" que tira capacidade da operação sem ninguém notar.

**Implementação.** No mesmo componente de sobreposição de pausa: guardar o início junto do status, cronômetro local, pergunta em intervalo configurável e retorno automático chamando setMyPresenceStatus('online'). O prazo pode vir de app_settings, como já acontece com queue_rebalance_inactive_minutes.

<a id="a247"></a>

#### 247. Transferir conversa oferece colega em pausa como se estivesse disponível

`Quebrado hoje` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** Nas duas telas de passar conversa para outra pessoa (transferência e handoff), a lista de "disponíveis" inclui de propósito quem está em pausa — ausente conta como ativo. Quem transfere não vê diferença entre o colega na frente da tela e o colega no almoço, e a conversa vai para alguém que não vai responder agora. Combinado com a devolução automática de 30 minutos, o cliente espera duas vezes.

**Como está hoje.** Os dois diálogos filtram agentes com status 'online' OU 'away'; o indicador de cor diferencia, mas nada avisa nem desencoraja a escolha de quem está em pausa.

**Evidência.** `src/components/inbox/TransferDialog.tsx:110-112; src/components/inbox/collaboration/HandoffDialog.tsx:58-60; src/components/inbox/TransferDialog.tsx:217 (só a cor da bolinha distingue)`

**Como fica na prática.** A lista mostra primeiro "Disponíveis agora" e, embaixo, um grupo recolhido "Em pausa — pode demorar" com o tempo de pausa ao lado de cada nome ("Ana · em pausa há 12 min"). Escolhendo alguém do segundo grupo, aparece a confirmação "Ana está em pausa. Transferir mesmo assim?".

**Benefício.** Transferência cai em quem responde na hora; menos conversa pingando entre atendentes ausentes.

**Implementação.** Nos dois arquivos, separar availableAgents em dois grupos pelo status já disponível em useAgents (que lê useAgentPresenceMap), renderizar o grupo de pausa recolhido e pedir confirmação no submit quando o alvo estiver 'away'.

**Referência.** Nielsen — heurística 5 (prevenção de erro)

<a id="a244"></a>

#### 244. Não existe estado de pausa na tela: a escolha só troca a cor de uma bolinha

`Não existe` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** Depois de escolher "Ausente", nada na tela muda: a conversa continua aberta, o campo de digitação segue ativo, as filas continuam listadas e o único sinal é a bolinha ficando amarela na fotinho. Quem passa pela mesa não sabe que o atendente está em pausa, e o próprio atendente não tem confirmação clara de que o sistema entendeu. O produto tem 56 telas internas e nenhuma delas é a tela de pausa.

**Como está hoje.** O mapa de telas do aplicativo tem 56 entradas (inbox, dashboard, filas, etc.) e nenhuma de pausa; a troca de status só atualiza o indicador do rodapé da barra lateral.

**Evidência.** `src/pages/ViewRouter.tsx:46-103 (VIEW_MAP, sem nenhuma entrada de pausa); src/components/layout/SidebarUserPill.tsx:50 (único efeito visual: a bolinha); src/components/layout/ProfileMenuContent.tsx:28-40`

**Como fica na prática.** Ao entrar em pausa, uma faixa fixa cobre a área de trabalho: "Em pausa desde 12h05 · 18 min" com um botão grande "Voltar ao atendimento". A conversa continua logo atrás, mas o campo de digitar fica desabilitado com o aviso "Saia da pausa para responder".

**Benefício.** A pausa fica evidente para o atendente e para quem passa na operação; some o risco de responder cliente achando que está disponível ou o contrário.

**Implementação.** Nova sobreposição (não precisa de view no VIEW_MAP): componente em src/components/layout/ montado pelo AppShell quando useMyPresenceStatus() === 'away', por cima do ViewContainer, com cronômetro local e botão que chama setMyPresenceStatus('online').

**Referência.** Nielsen — heurística 1 (visibilidade do estado do sistema)

<a id="a249"></a>

#### 249. Status escolhido vale só naquele navegador e os dispositivos brigam entre si

`Quebrado hoje` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** A escolha de status é guardada no navegador, não na conta. Se o atendente marca "Ausente" no computador e deixa o aplicativo aberto no celular, os dois dispositivos ficam reescrevendo o mesmo registro a cada 25 segundos — um dizendo ausente, o outro dizendo online. Para o supervisor, a bolinha dessa pessoa pisca entre amarelo e verde sem explicação, e nenhum dos dois estados é confiável.

**Como está hoje.** Há uma única linha de presença por usuário (chave primária user_id) e cada aba publica nela o status lido do próprio localStorage, em intervalos de 25 segundos; não há noção de dispositivo nem desempate.

**Evidência.** `supabase/migrations/20260924195600_agent_presence_server_side.sql:15-19 (uma linha por user_id); src/hooks/crm/useAgentPresence.ts:19 (chave de localStorage por usuário), :91 (cada aba lê a sua), :76-85 e :132 (cada aba faz upsert na mesma linha a cada 25s)`

**Como fica na prática.** Entrar em pausa no computador também coloca o celular em pausa, e o aviso "você está em pausa (iniciada no computador)" aparece nos dois. Sair da pausa em qualquer um dos dois libera os dois.

**Benefício.** Status único e confiável por pessoa, em qualquer dispositivo — base para tudo o que depende dele (distribuição, capacidade, painel do supervisor).

**Implementação.** Tratar a linha de agent_presence como a fonte de verdade do status escolhido (em vez do localStorage): ao entrar, ler o status atual do próprio usuário no banco antes de publicar; manter o localStorage apenas como fallback offline. Opcionalmente registrar o device no payload para desempate.

<a id="a250"></a>

#### 250. Não existe histórico de pausa: ninguém consegue medir tempo em pausa

`Não existe` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** O sistema guarda apenas o status atual de cada atendente, sobrescrito a cada atualização. Não sobra registro de quando a pausa começou, quanto durou ou quantas pausas houve no dia. Isso impede qualquer relatório simples de aderência de escala ("a equipe ficou 2h40 em pausa hoje", "o almoço do turno da tarde some das 12h às 14h") e impede também mostrar ao próprio atendente há quanto tempo ele está fora.

**Como está hoje.** A tabela de presença tem uma linha por usuário com status e data da última atualização; a rotina de expiração sobrescreve esse mesmo campo para 'offline'. Nenhuma tabela de eventos de presença aparece nos arquivos de banco do repositório.

**Evidência.** `supabase/migrations/20260924195600_agent_presence_server_side.sql:15-19 (só status + updated_at, sem histórico); supabase/migrations/20260925100542_agent_presence_server_ttl.sql:14-17 (sobrescreve o status); src/hooks/crm/useAgentPresence.ts:76-85 (upsert sempre na mesma linha)`

**Como fica na prática.** No painel de Atendentes, uma coluna "Pausa hoje" com o total ("1h12") e, ao clicar, a lista do dia: "12h05–12h47 (42 min)", "15h20–15h32 (12 min)".

**Benefício.** Dá ao dono um número para conversar sobre escala e pausas, hoje inexistente.

**Implementação.** Tabela nova agent_presence_events (user_id, status, started_at, ended_at) alimentada por trigger de UPDATE em agent_presence, mais uma consulta de agregação por dia para a tela de Atendentes. DDL pelo fluxo de docs/agentes/banco.md.

<a id="a251"></a>

#### 251. Entrar em pausa não aparece na paleta de comandos

`Melhoria` · **Impacto baixo** · **Esforço Pequeno** · ONDA 4

**O que é.** A paleta de comandos (a busca rápida de teclado) é o caminho mais rápido do produto, mas hoje ela só oferece navegação entre telas e uma única ação: ver os atalhos de teclado. Para entrar em pausa, o atendente tem que achar a fotinho no rodapé da barra lateral e abrir um menu — três passos de mouse para a ação que ele faz várias vezes por dia.

**Como está hoje.** A lista de ações da paleta tem exatamente um item ("Atalhos de teclado"); as outras ações antigas foram removidas por não terem executor global, como documenta o comentário no próprio arquivo.

**Evidência.** `src/components/ui/command-palette-data.tsx:47-56 (defaultActionCommands com um único item), :39-46 (comentário sobre ações sem executor); src/components/layout/SidebarUserPill.tsx:70-76 (único caminho hoje)`

**Como fica na prática.** Teclando o atalho da paleta e digitando "pausa", aparece "Entrar em pausa" com a descrição "Sai da distribuição de novas conversas"; e, já em pausa, o item vira "Voltar ao atendimento".

**Benefício.** Pausa em dois toques de teclado; menos gente que não entra em pausa simplesmente por dar trabalho.

**Implementação.** Adicionar dois itens em defaultActionCommands com category 'action' e action chamando setMyPresenceStatus('away'/'online') — a função é exportada de src/hooks/crm/useAgentPresence.ts e funciona fora de componente, então não precisa de evento global novo.

<a id="a252"></a>

#### 252. O atendente pode se ver "Online" quando a operação já o marcou como offline

`Inconsistência` · **Impacto baixo** · **Esforço Pequeno** · ONDA 4

**O que é.** A bolinha que o atendente vê sobre a própria foto mostra o que ele escolheu, não o que o resto da empresa está vendo. Se o computador dorme, a internet cai ou a aba fica suspensa, o servidor marca essa pessoa como offline depois de um minuto e meio, mas na tela dela a bolinha continua verde. Ela acha que está disponível e recebendo trabalho, enquanto nos painéis de supervisão ela já sumiu da lista de quem está online.

**Como está hoje.** O indicador do próprio usuário lê o valor local escolhido, enquanto os painéis dos outros leem o mapa calculado a partir da tabela (que vira offline sem batimento recente); a rotina do servidor derruba o status após 90 segundos sem batimento.

**Evidência.** `src/hooks/crm/useAgentPresence.ts:181-183 (useMyPresenceStatus devolve o valor local) versus :191-193 (useAgentPresenceMap, o que os outros veem) e :60-66 (regra de expiração); src/components/layout/SidebarUserPill.tsx:29, :50; supabase/migrations/20260925100542_agent_presence_server_ttl.sql:14-17`

**Como fica na prática.** Quando a conexão com o sistema cai, a própria bolinha fica cinza com o aviso "Sem conexão — a equipe está te vendo como offline", e volta ao verde sozinha quando reconecta.

**Benefício.** O atendente deixa de acreditar que está disponível quando a operação já o considera fora.

**Implementação.** No SidebarUserPill (e no equivalente do celular), mostrar o cruzamento do status escolhido com o status efetivo do próprio usuário no mapa (useAgentPresenceMap()[userId]); quando divergirem, exibir o efetivo com a explicação.

**Referência.** Nielsen — heurística 1 (visibilidade do estado do sistema)

### Sessão caindo no meio do turno: a tela de login aparece sem explicação e leva o texto não enviado embora

<a id="a253"></a>

#### 253. A tela de login aparece sem uma linha dizendo o que aconteceu

`Quebrado hoje` · **Impacto alto** · **Esforço Pequeno** · ONDA 1

**O que é.** Quando a sessão deixa de valer, o sistema troca a tela do atendente pela tela de login e não diz nada. Não há aviso de "sua sessão expirou, entre de novo" — nem um toast, nem uma faixa, nem um texto no cartão de login. Para quem está do outro lado, parece que o sistema deslogou sozinho ou que algo quebrou. É a diferença entre um erro compreensível e um susto no meio do atendimento.

**Como está hoje.** O guardião das telas protegidas manda o usuário para /auth carregando apenas o endereço de origem (`state={{ from: location }}`), sem nenhum campo que diga o motivo. A tela de login não tem como saber: ela nem lê esse dado — não importa `useLocation` nem acessa `location.state` em lugar algum. Os únicos avisos que a tela de login sabe mostrar são "Conta bloqueada temporariamente" e "N tentativas restantes", ambos ligados a erro de senha, nunca a sessão expirada.

**Evidência.** `src/components/auth/ProtectedRoute.tsx:215-217 (redireciona só com `from`); src/pages/Auth.tsx:1-14 (nenhum import de react-router além de `Link`; nada lê `location.state`); src/pages/Auth.tsx:112-143 (os dois únicos avisos da tela: bloqueio e tentativas restantes)`

**Como fica na prática.** Ao cair para o login por sessão vencida, aparece no topo do cartão uma faixa discreta: "Sua sessão expirou por segurança. Entre de novo para continuar de onde parou." O e-mail já vem preenchido quando conhecido, e o foco vai direto para o campo de senha. Em caso de logout voluntário, nenhuma faixa aparece — a tela fica como hoje.

**Benefício.** O atendente entende em um segundo por que voltou ao login, não abre chamado de suporte e não desconfia do sistema no pior momento possível.

**Implementação.** Em `ProtectedRoute.tsx:215-217`, acrescentar `motivo: 'sessao_expirada'` ao `state` do `Navigate`. Em `src/pages/Auth.tsx`, importar `useLocation`, ler `location.state?.motivo` e renderizar uma faixa informativa no mesmo lugar dos blocos de `lockStatus` (linhas 112-143), reaproveitando o padrão visual já existente.

**Referência.** Nielsen — Heurística 1 (visibilidade do estado do sistema) e Heurística 9 (mensagens de erro em linguagem clara)

<a id="a254"></a>

#### 254. Expiração de sessão é tratada como logout voluntário e apaga todos os rascunhos na hora

`Quebrado hoje` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** O sistema tem um único caminho de limpeza: quando a sessão termina, ele apaga os rascunhos de conversa do atendimento, os rascunhos de e-mail e os do chat de equipe. Isso faz todo o sentido quando o atendente clicou em "Sair" num computador compartilhado. Mas o mesmo caminho roda quando a sessão simplesmente venceu — e aí o texto que estava sendo digitado para o cliente desaparece sem ninguém ter pedido nada. Depois do novo login, o campo volta vazio.

**Como está hoje.** O ouvinte de autenticação trata o evento de saída de um jeito só: limpa todo o cache de dados e chama a rotina que apaga rascunho de conversa, rascunho de e-mail e rascunho do chat de equipe. Não existe nenhuma distinção entre "o usuário pediu para sair" e "a sessão caiu" — o mesmo bloco roda nos dois casos. Vale lembrar que os rascunhos de e-mail são pensados para durar sete dias e, mesmo assim, saem nesse momento.

**Evidência.** `src/hooks/auth/useAuth.tsx:195-201 (único ramo de saída: `queryClient.clear()` + `limparDadosLocaisDoUsuario()`); src/hooks/auth/useAuth.tsx:38-49 (a rotina apaga os três tipos de rascunho); src/lib/inboxDraftSession.ts:57-60 ("nenhum rascunho de Inbox sobrevive ao logout"); src/lib/emailDraftSession.ts:4 e 80-93 (validade de 7 dias, mas a limpeza varre tudo)`

**Como fica na prática.** Quando a queda é por expiração e o mesmo atendente entra de volta em seguida, o texto que ele estava digitando reaparece no campo da conversa, com um aviso leve acima: "Recuperamos o que você estava escrevendo." Se quem entra é outra pessoa, nada é restaurado — o rascunho é descartado nesse instante, como hoje.

**Benefício.** O atendente não perde a resposta que estava escrevendo com o cliente esperando, e a regra de privacidade em máquina compartilhada continua valendo.

**Implementação.** Em `src/hooks/auth/useAuth.tsx:195-201`, separar os dois caminhos: no logout voluntário (sinalizado por uma flag definida em `signOut`, linhas 274-298) manter a limpeza imediata; na expiração, preservar as chaves de rascunho e guardar o id do usuário que caiu. No `SIGNED_IN`, se o id for o mesmo, manter os rascunhos; se for diferente, chamar `limparDadosLocaisDoUsuario()` — o bloco de troca de identidade já existe em `useAuth.tsx:175-180`. A regra de segurança (texto nunca passa para outra conta) continua garantida porque as chaves já são escopadas por usuário (`src/lib/inboxDraftSession.ts:21-24`).

**Referência.** Nielsen — Heurística 5 (prevenção de erros): o sistema não deve destruir trabalho do usuário sem ação dele

<a id="a255"></a>

#### 255. Mensagens que o atendente já enviou e estavam esperando rede são apagadas quando a sessão cai

`Quebrado hoje` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** Pior do que perder rascunho: o sistema tem uma fila para mensagens que o atendente já clicou em enviar mas que ainda não saíram (internet oscilando, conexão caindo). Essas mensagens aparecem na tela como "enviando". Quando a sessão expira, essa fila é esvaziada junto com o resto — e a mensagem que o atendente acha que enviou nunca chega ao cliente, sem nenhum aviso de que foi descartada.

**Como está hoje.** A mesma rotina de limpeza da saída chama o esvaziamento da fila de envio offline. A fila guarda itens que o atendente já submeteu: o retorno do envio é `status: 'pending'` e, pelo comentário do próprio código, "nada foi entregue ainda". Não existe aviso de descarte, nem contagem do que foi perdido, nem tentativa de preservar itens do mesmo usuário.

**Evidência.** `src/hooks/auth/useAuth.tsx:28 e 45-47 (`offlineSendQueue.clear()` dentro da limpeza de saída); src/services/outbound-message.service.ts:410-422 (o que entra na fila é mensagem já submetida; `status: 'pending'` = nada entregue); src/lib/offlineQueue.ts:335-337 (o `clear()` apaga a fila inteira)`

**Como fica na prática.** Numa queda de sessão, a fila do próprio atendente é mantida. Ao entrar de novo, ele vê um aviso: "2 mensagens ainda não enviadas foram retomadas" e as bolhas voltam ao estado "enviando" até saírem. Se quem entra é outra pessoa, a fila alheia é descartada — como hoje.

**Benefício.** Mensagem que o atendente deu como enviada não desaparece em silêncio; o cliente recebe a resposta e o histórico fica honesto.

**Implementação.** Seguir a mesma separação do achado anterior em `src/hooks/auth/useAuth.tsx:195-201`: na expiração, não chamar `esvaziarFilaDeEnvioOffline()` (linhas 25-31); esvaziar somente no logout voluntário ou quando o `SIGNED_IN` seguinte traz um id diferente. A fila já é escopada por usuário e a drenagem já confere o dono (`src/services/outbound-message.service.ts:396-399`, `shouldDeliver: pertenceAoUsuarioAtual`), então nada vaza para outra conta.

<a id="a256"></a>

#### 256. A renovação da sessão na volta da aba falha em silêncio e só vira log

`Quebrado hoje` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** Quando o atendente volta a uma aba que ficou horas suspensa (celular no bolso, computador dormindo), o sistema tenta renovar o acesso por conta própria. Se essa tentativa falha, nada aparece na tela: a falha vai só para o log técnico. O atendente continua olhando a tela antiga, achando que está tudo normal, e descobre o problema quando tenta enviar algo ou quando a tela é trocada pela de login. Há ainda uma janela cega: a renovação só é tentada se faltarem menos de 60 segundos para o acesso vencer — se a aba ficou suspensa por muito mais tempo e o acesso já venceu de vez, essa tentativa não resolve e tampouco avisa.

**Como está hoje.** A rotina de recuperação checa a sessão ao ficar visível ou ao voltar a rede, e só renova quando o vencimento está a menos de um minuto. No `catch`, o tratamento é apenas um registro de aviso no log, com o comentário dizendo que "o ouvinte do Auth vai reconciliar" — ou seja, a única consequência visível é o redirecionamento silencioso do achado 1. Não há toast, faixa, nem bloqueio do campo de mensagem.

**Evidência.** `src/hooks/auth/useAuth.tsx:205-217 (condição de 60 segundos e `catch` que só faz `log.warn`); src/hooks/auth/useAuth.tsx:219-220 (os dois gatilhos: aba visível e volta da rede); src/integrations/supabase/client.ts:27-28 (renovação automática ligada, sem nenhum tratamento de falha na interface)`

**Como fica na prática.** Se a renovação falhar, aparece imediatamente uma faixa fixa no topo: "Não conseguimos renovar sua sessão. Salvamos seu texto — entre de novo para enviar." O botão de enviar fica desabilitado com o mesmo texto no tooltip, em vez de deixar o atendente digitar uma resposta que não vai sair.

**Benefício.** O atendente descobre o problema antes de escrever a resposta, em vez de depois de perdê-la.

**Implementação.** Em `src/hooks/auth/useAuth.tsx:205-217`, expor um estado novo no contexto (ex.: `sessaoEmRisco: boolean`) ao entrar no `catch`, e consumi-lo numa faixa global no shell (`src/components/layout/AppShell.tsx`) e no botão de envio do atendimento. Opcional: tentar a renovação sempre que a aba voltar, não só na janela de 60 segundos.

**Referência.** Nielsen — Heurística 1 (visibilidade do estado do sistema)

<a id="a259"></a>

#### 259. O botão Sair é um clique só e apaga rascunhos e fila sem perguntar

`Quebrado hoje` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** O mesmo apagão que acontece na expiração acontece por clique acidental: o item "Sair" do menu do usuário executa na hora, sem confirmação, e leva embora os rascunhos de conversa, de e-mail, do chat de equipe e as mensagens que ainda não saíram. Num menu pequeno, com o item ao lado de opções de navegação, errar o alvo é fácil — e não há como desfazer.

**Como está hoje.** O botão de sair chama a função de logout diretamente no `onClick`, sem diálogo de confirmação, tanto no computador quanto no celular. Essa função executa a mesma limpeza total descrita nos achados 2 e 3. Nenhum ponto do menu avisa que há rascunho ou mensagem pendente.

**Evidência.** `src/components/layout/SidebarUserPill.tsx:74 (`onLogout={() => { signOut(); setOpen(false); }}`); src/components/layout/ProfileMenuContent.tsx:46-47 (botão executa direto, sem confirmação); src/components/mobile/MobileShell.tsx:95 (`onLogout={signOut}`); src/hooks/auth/useAuth.tsx:274-298 (o logout limpa cache, rascunhos e fila)`

**Como fica na prática.** Clicar em "Sair" abre um diálogo curto: "Sair da conta? Você tem 1 rascunho e 2 mensagens ainda não enviadas — elas serão apagadas." com os botões "Cancelar" e "Sair mesmo assim". Sem nada pendente, o diálogo é simples e some rápido.

**Benefício.** Clique errado deixa de custar o trabalho do atendente, e quem sai de propósito sabe o que está descartando.

**Implementação.** Envolver a ação em um `AlertDialog` (componente já no projeto) a partir de `src/components/layout/ProfileMenuContent.tsx:46-47` e do caminho móvel em `src/components/mobile/MobileDrawerMenu.tsx:323-327`. A contagem do que será perdido sai de uma leitura das chaves de rascunho (`src/lib/inboxDraftSession.ts`) e do tamanho da fila (`src/lib/offlineQueue.ts`).

**Referência.** Nielsen — Heurística 5 (prevenção de erros): confirmação antes de ação destrutiva irreversível

<a id="a257"></a>

#### 257. Depois do novo login o atendente volta ao módulo certo, mas não à conversa que estava aberta

`Não existe` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** O sistema guarda na barra de endereços qual módulo está aberto, e esse endereço é devolvido depois do login — o atendente volta para o Atendimento, para o E-mail, para onde estava. Mas qual conversa estava aberta não fica em lugar nenhum: é um dado que só existe na memória da tela. Resultado: depois de entrar de novo, ele cai na lista de conversas e tem de procurar o cliente na mão, no meio de uma lista que pode ter dezenas de itens.

**Como está hoje.** O módulo vive na URL (`?view=<id>`) e o destino pós-login preserva a query e o hash do endereço pedido, então o módulo realmente volta. A conversa selecionada, porém, é estado local de tela, criado com `useState` e sem nenhuma gravação em endereço ou armazenamento — ao recarregar ou relogar, ela volta nula. A rotina que escreve a URL só grava a view e parâmetros passados explicitamente; nenhum ponto grava o contato.

**Evidência.** `src/hooks/inbox/useInboxUIState.ts:43 (`const [selectedContactId, setSelectedContactId] = useState<string | null>(null)`, sem persistência); src/hooks/system/useNavigationHistory.ts:144-146 e 166-172 (a URL carrega `?view=`); src/lib/postLoginRedirect.ts:13 e 45 (query e hash preservados no destino); src/hooks/auth/useAuthForm.ts:43-46 e 62-67 (o destino é aplicado no login)`

**Como fica na prática.** Ao abrir uma conversa, o endereço passa a ser `/?view=inbox&contato=<id>`. Depois de qualquer queda de sessão, recarga ou compartilhamento do link, a mesma conversa abre direto, já posicionada — e o rascunho dela volta no campo.

**Benefício.** O atendente retoma o atendimento em um clique zero em vez de caçar o cliente na lista, e o link da conversa passa a poder ser compartilhado internamente.

**Implementação.** Passar a gravar o contato selecionado como parâmetro da URL, usando o `extraParams` que `setViewParam` já aceita (`src/hooks/system/useNavigationHistory.ts:166-172`), e ler esse parâmetro na inicialização de `selectedContactId` em `src/hooks/inbox/useInboxUIState.ts:43`. O caminho de volta pós-login não precisa mudar: ele já preserva a query.

<a id="a258"></a>

#### 258. Não existe nenhum aviso de que a sessão está perto de acabar

`Não existe` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** O sistema nunca avisa com antecedência que o acesso está terminando. Não há contagem, não há faixa, não há pedido de "continuar conectado". O atendente só descobre quando já é tarde. Vale uma correção do diagnóstico: não existe prazo fixo de oito horas configurado — o servidor de autenticação está com limite de duração e limite de inatividade desligados, então a queda vem de falha na renovação do acesso (aba suspensa demais, rede, revogação), não de um relógio que estoura. Isso não diminui o problema: torna o momento da queda imprevisível, o que reforça a necessidade de aviso.

**Como está hoje.** A busca por qualquer aviso de sessão expirando ou expirada na interface principal não encontra nada: as únicas frases "Sua sessão expirou" que existem no produto são mensagens de erro de ações pontuais (convite de agente, IA do TalkX, chat de equipe, pausa de instância), mostradas depois da falha, nunca antes. Na configuração do servidor, `sessions_timebox=0` e `sessions_inactivity_timeout=0` — sem prazo fixo.

**Evidência.** `src/components/agents/inviteErrors.ts:47, src/hooks/talkx/useTalkxAi.ts:49, src/hooks/team-chat/useTeamChatMutations.ts:175 e 265, src/services/instance-pauses.service.ts:215 (todas são mensagens pós-falha de ações isoladas); busca por aviso de sessão na tela protegida e no shell não retornou nada; docs/prod-readiness.md:1539 (`sessions_timebox=0`, `sessions_inactivity_timeout=0`)`

**Como fica na prática.** Faltando cinco minutos para o acesso vencer sem conseguir renovar, aparece uma faixa no topo: "Sua sessão termina em 5 min" com um botão "Continuar conectado". Um clique renova e a faixa desaparece; sem clique, a faixa vira o aviso de sessão perdida do achado 4, e nada de texto é apagado.

**Benefício.** O atendente escolhe o momento de renovar, em vez de ser interrompido no meio de uma resposta ao cliente.

**Implementação.** Reaproveitar o `expires_at` já lido em `src/hooks/auth/useAuth.tsx:208-211`: expor no contexto quanto falta para o vencimento e criar uma faixa no shell (`src/components/layout/AppShell.tsx`) que aparece abaixo de um limite, com botão chamando `AuthService.refreshSession()`. Nenhum novo serviço ou tabela é necessário.

**Referência.** WCAG 2.2 SC 2.2.1 (Timing Adjustable) e SC 2.2.6 (Timeouts): avisar sobre perda de dados por inatividade

### Fim de turno: "Sair" é imediato e deixa as conversas do atendente penduradas no nome dele

<a id="a265"></a>

#### 265. Rascunho digitado e não enviado é apagado no clique de sair, sem aviso

`Quebrado hoje` · **Impacto alto** · **Esforço Pequeno** · ONDA 1

**O que é.** O texto que o atendente escreveu na conversa e ainda não enviou (e também o do chat interno e do e-mail) é apagado junto com a saída, de propósito, por segurança. O problema não é apagar: é apagar sem contar. Quem sai no fim do turno perde a resposta longa que estava montando e só descobre no dia seguinte, quando o campo está vazio.

**Como está hoje.** A rotina de limpeza do logout apaga os rascunhos de inbox, chat de equipe e e-mail, além da fila de envio. Nenhuma checagem é feita antes e nenhuma mensagem é exibida.

**Evidência.** `src/hooks/auth/useAuth.tsx:38-49 (limparDadosLocaisDoUsuario apaga rascunhos), src/hooks/auth/useAuth.tsx:296 (chamada no signOut), src/lib/inboxDraftSession.ts:58 (clearInboxDraftSessions)`

**Como fica na prática.** No painel de fim de turno, uma linha "2 rascunhos não enviados serão apagados" com um link "ver quais" que leva às conversas. Quem confirma sai sabendo; quem não quer perder, cancela e envia antes.

**Benefício.** Ninguém perde texto escrito sem ter sido avisado e ter podido enviar.

**Implementação.** Contar as chaves com o prefixo de rascunho do usuário (INBOX_DRAFT_KEY_PREFIX em src/lib/inboxDraftSession.ts:17, equivalentes em teamChatDraftSession/emailDraftSession) e exibir no diálogo novo antes de chamar signOut().

**Referência.** Nielsen — heurística 5 (prevenção de erro); WCAG 2.2 SC 3.3.4 (prevenção de erro em ações destrutivas)

<a id="a260"></a>

#### 260. Clicar em Sair encerra o turno na hora, sem uma única pergunta

`Não existe` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** O botão "Sair da conta" desconecta o atendente no mesmo instante do clique, no computador e no celular. Nenhuma tela aparece antes: o sistema não mostra o que fica para trás, não pede confirmação e não dá chance de desistir. Um toque errado no menu do perfil (ou no ícone de sair dentro da gaveta do celular) já tira o atendente do ar no meio do atendimento.

**Como está hoje.** No desktop o item do menu chama signOut() direto. No celular o ícone da gaveta recebe a mesma função sem intermediário. Não há nenhum diálogo de confirmação em nenhum dos dois caminhos.

**Evidência.** `src/components/layout/SidebarUserPill.tsx:74 (onLogout={() => { signOut(); setOpen(false); }}), src/components/layout/ProfileMenuContent.tsx:46-49 (botão chama onLogout sem confirmação), src/components/mobile/MobileShell.tsx:95 (onLogout={signOut}), src/components/mobile/MobileDrawerMenu.tsx:326-328 (onClick={onLogout})`

**Como fica na prática.** Ao clicar em "Sair da conta" abre um painel de fim de turno: título "Encerrar seu turno?", com três linhas de resumo ("7 conversas estão no seu nome", "2 rascunhos não enviados", "1 mensagem na fila de envio") e três botões — "Devolver as 7 para a fila e sair", "Passar para outro atendente..." e "Sair mesmo assim". Sem nada pendente, o painel não aparece e a saída continua instantânea, como hoje.

**Benefício.** Nenhum turno termina por engano e o atendente vê, antes de sair, o que ainda está no nome dele.

**Implementação.** Criar src/components/layout/LogoutShiftDialog.tsx usando src/components/ui/alert-dialog.tsx; interceptar o clique em SidebarUserPill.tsx:74 e MobileShell.tsx:95 com um estado local (mesmo padrão de requestExit em src/components/talkx/TalkXCampaignWizard.tsx:161). O signOut() só é chamado na confirmação.

**Referência.** Nielsen — heurística 5 (prevenção de erro) e 1 (visibilidade do estado do sistema)

<a id="a261"></a>

#### 261. Sair não devolve nem repassa as conversas atribuídas ao atendente

`Não existe` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** Quando o atendente sai, as conversas continuam marcadas como responsabilidade dele. O cliente do outro lado segue esperando resposta de alguém que já fechou o navegador, e nenhum colega do plantão vê essas conversas como disponíveis. O sistema já sabe devolver uma conversa para a fila e já sabe transferir em lote — só não usa nada disso na hora da saída.

**Como está hoje.** A rotina de saída limpa cache, rascunhos e fila de envio local e encerra a sessão. Não há nenhuma leitura nem escrita de responsável de conversa nesse caminho.

**Evidência.** `src/hooks/auth/useAuth.tsx:274-298 (signOut: AuthService.signOut + limpeza local, nenhuma chamada a conversa), src/hooks/chat/useConversationActions.ts:387 (RPC assume_conversation) e :400 (RPC return_conversation_to_queue), src/hooks/inbox/useInboxBulkActions.ts:131-151 (transferência em lote já existe)`

**Como fica na prática.** No painel de fim de turno, o botão "Devolver as 7 para a fila e sair" roda a devolução conversa por conversa, mostra uma barra de progresso ("5 de 7") e, se alguma falhar, sai da conta avisando "2 conversas continuaram no seu nome". O botão "Passar para outro atendente" abre a mesma lista de destino já usada na transferência em lote.

**Benefício.** A conversa volta a circular no segundo em que o atendente sai, em vez de ficar parada no nome dele.

**Implementação.** No diálogo novo, reutilizar returnToQueue de src/hooks/chat/useConversationActions.ts:398-409 em laço (ou bulkTransfer de src/hooks/inbox/useInboxBulkActions.ts:131) sobre os contatos com contacts.assigned_to = perfil do usuário; só então chamar signOut().

<a id="a262"></a>

#### 262. O resgate automático só funciona se houver outro atendente "recente" — no fim do dia não há, e a conversa fica parada

`Quebrado hoje` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** A rotina do servidor que deveria resgatar conversas de quem saiu só age quando encontra um substituto na mesma fila considerado ativo. Se o turno acabou e ninguém mais está nesse critério (fim do dia, plantão de uma pessoa, fila pequena), ela não devolve a conversa para a fila: simplesmente não faz nada e a conversa continua no nome de quem foi para casa até alguém notar na mão.

**Como está hoje.** A função escolhe um substituto e só então reatribui; sem substituto, nenhuma alteração é feita e a conversa permanece com o atendente ausente. Não existe caminho alternativo que devolva o contato para a fila sem dono.

**Evidência.** `supabase/migrations/20260829040000_fix_reassign_absent_agents_last_seen_at.sql:49-60 (seleciona v_new_agent) e :62-63 (IF v_new_agent IS NOT NULL THEN UPDATE contacts), supabase/migrations/20261129130000_par078_rebalanceamento_automatico.sql:61 e :85 (cron de 5 em 5 minutos)`

**Como fica na prática.** Último atendente do dia sai às 18h com 9 conversas. Hoje elas ficam com o nome dele até o dia seguinte. Com a correção, quem sai devolve na saída e, mesmo que esqueça, a rotina passa a devolver para a fila (sem dono, estado "aguardando") quando não acha substituto — a conversa aparece para o primeiro atendente que entrar amanhã.

**Benefício.** Nenhuma conversa fica órfã no nome de quem já saiu, mesmo sem ninguém online para receber.

**Implementação.** Ajuste pequeno em SQL (migration nova, fluxo de docs/agentes/banco.md): no ELSE do IF v_new_agent IS NOT NULL, zerar assigned_to, marcar conversation_status='waiting' e registrar o evento em conversation_events.

<a id="a263"></a>

#### 263. O relógio dos 30 minutos conta desde o login, não desde a última ação do atendente

`Quebrado hoje` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** A rotina de resgate decide quem está ausente olhando o horário da última atividade registrada na sessão. Esse horário é gravado uma única vez, quando o atendente entra, e nunca é atualizado durante o turno. Resultado: meia hora depois do login todo mundo passa a parecer ausente — inclusive quem está digitando naquele momento — e, como o substituto precisa passar pelo mesmo teste, a rotina tende a não encontrar ninguém elegível e não fazer nada. Ou seja, o único resgate automático provavelmente não resgata na prática.

**Como está hoje.** A função compara user_sessions.last_activity_at com os últimos 30 minutos, tanto para achar o ausente quanto para achar o substituto. O único ponto do produto que escreve esse campo é a verificação de dispositivo, disparada uma vez por sessão de login.

**Evidência.** `supabase/migrations/20260829040000_fix_reassign_absent_agents_last_seen_at.sql:38-43 (ausente) e :54-58 (substituto, mesma régua), src/lib/avisoDispositivo.ts:111-121 e :136 ("UMA vez por sessão Auth"), supabase/functions/detect-new-device/index.ts:305-313 (único escritor de last_activity_at); busca por outro escritor no app e nas migrations voltou vazia. NÃO VERIFICADO em produção: não rodei consulta no banco oficial, a conclusão é da leitura do código.`

**Como fica na prática.** O atendente entra às 8h e atende sem parar. Às 8h31 o sistema já o considera ausente; às 8h31 também considera todos os colegas ausentes, então ninguém é escolhido como substituto e nada acontece. Corrigido, a atividade é renovada enquanto o atendente usa o sistema e o critério volta a significar o que promete.

**Benefício.** O resgate automático passa a valer de verdade, e quem está trabalhando para de ser tratado como ausente.

**Implementação.** Renovar user_sessions.last_activity_at junto do batimento de presença já existente (src/hooks/crm/useAgentPresence.ts:122 usa intervalo de ~25s) via RPC leve, ou trocar a régua da função por agent_presence.status/updated_at.

<a id="a264"></a>

#### 264. O sistema sabe no ato que o atendente saiu, mas o resgate ignora essa informação

`Melhoria` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** No momento do logout o sistema já publica para todos que aquele atendente ficou offline — é por isso que o colega vê a bolinha mudar na hora. A rotina que decide devolver conversas, porém, não olha esse sinal: ela olha outro registro, bem mais lento. Dá para cortar a espera de meia hora usando o que já está pronto.

**Como está hoje.** Ao sair, o módulo de presença grava 'offline' na tabela de presença antes de soltar o usuário. A função de resgate consulta apenas a tabela de sessões, nunca a presença.

**Evidência.** `src/hooks/crm/useAgentPresence.ts:139-145 (leave() publica 'offline' no logout), supabase/migrations/20260829040000_fix_reassign_absent_agents_last_seen_at.sql:38-43 (resgate lê user_sessions, não agent_presence)`

**Como fica na prática.** Atendente sai às 18h02. Na rodada das 18h05 o servidor vê "offline desde 18h02" e devolve as conversas dele para a fila, com o aviso na conversa ("devolvida à fila — atendente saiu"). Hoje isso só aconteceria por volta de 18h32, e na prática pode não acontecer.

**Benefício.** O cliente espera minutos, não meia hora, a cada troca de turno.

**Implementação.** Na função de resgate, trocar/complementar a condição de user_sessions por agent_presence (status='offline' ou updated_at vencido), via migration nova pelo fluxo de docs/agentes/banco.md.

<a id="a266"></a>

#### 266. Mensagem que o atendente já mandou (esperando a internet voltar) é descartada no logout em silêncio

`Quebrado hoje` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** Quando a internet cai, a mensagem que o atendente envia entra numa fila local e sai sozinha quando a conexão volta — para o atendente, ela já foi enviada. Se ele sair da conta antes de a conexão voltar, essa fila é esvaziada e a mensagem nunca chega ao cliente. Ninguém é avisado: nem o atendente, nem o cliente, nem o supervisor.

**Como está hoje.** A saída esvazia a fila de envio offline de forma incondicional, apenas registrando falha em log. A fila existe exatamente para que mensagem composta sem rede não se perca.

**Evidência.** `src/hooks/auth/useAuth.tsx:25-33 (esvaziarFilaDeEnvioOffline) e :296, src/lib/offlineQueue.ts:1-9 (propósito da fila) e :352 (instância usada), src/services/outbound-message.service.ts:410 (enfileira quando offline)`

**Como fica na prática.** No painel de fim de turno, se houver itens na fila: "1 mensagem ainda não saiu (sem internet). Sair agora descarta." com os botões "Tentar enviar agora" e "Descartar e sair". Hoje o clique seco descarta sem dizer nada.

**Benefício.** Mensagem que o atendente acredita ter enviado não desaparece calada na troca de turno.

**Implementação.** Ler offlineSendQueue antes da saída (o módulo já expõe leitura: src/lib/offlineQueue.ts:46-51) e mostrar a contagem no diálogo; oferecer uma tentativa de drenagem (drainOfflineQueueOnReconnect, src/services/outbound-message.service.ts:389-396) antes de limpar.

<a id="a268"></a>

#### 268. O atendente não tem onde ver "quantas conversas estão no meu nome" antes de sair

`Não existe` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** Não existe nenhum lugar que diga, de forma direta, quantas conversas estão sob responsabilidade do atendente logado naquele momento. Ele só descobre filtrando a lista. Sem esse número, o fim de turno é adivinhação: o atendente sai acreditando que "estava tudo resolvido".

**Como está hoje.** A régua de "em atendimento por mim" já existe e é usada nos chips da inbox, e a contagem de conversas abertas por atendente já é calculada para o painel de equipe. Nada disso aparece no perfil nem na hora de sair.

**Evidência.** `src/hooks/inbox/chipCounts.ts:73-75 (isAttending compara contacts.assigned_to com o perfil do usuário), src/hooks/crm/useAgents.ts:101-129 (contagem de conversas abertas por atendente), src/components/layout/ProfileMenuContent.tsx:23-50 (menu do perfil mostra só nome, status, configurações e sair)`

**Como fica na prática.** No menu do perfil, abaixo do nome: "7 conversas no seu nome" como link que abre a inbox já filtrada. O mesmo número aparece no painel de fim de turno.

**Benefício.** O atendente enxerga a própria carga e não termina o turno às cegas.

**Implementação.** Expor a contagem por um hook pequeno (contacts com assigned_to = profile do usuário, conversation_status='open', mesmo filtro de src/hooks/crm/useAgents.ts:104-112) e renderizar em ProfileMenuContent.tsx e no diálogo de saída.

**Referência.** Nielsen — heurística 1 (visibilidade do estado do sistema)

<a id="a272"></a>

#### 272. O produto já tem a trava certa para saída com pendência — só não no fim do turno

`Inconsistência` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** No assistente de campanhas, sair com alteração não salva abre um aviso com as opções de salvar ou descartar, e também protege o fechamento da aba. A saída do turno, que é o momento com cliente do lado de fora esperando, é a única porta do produto sem essa proteção. A régua do próprio produto já está escrita, aplicada no lugar de menor consequência e ausente no de maior.

**Como está hoje.** O assistente de campanha abre diálogo de saída quando há pendência e sai direto quando não há; a mesma tela também avisa no fechar aba. O logout não tem diálogo nem aviso de aba.

**Evidência.** `src/components/talkx/TalkXCampaignWizard.tsx:161-164 (requestExit: só abre o diálogo se houver pendência) e :69-86 (aviso no fechar aba), src/components/layout/SidebarUserPill.tsx:74 (saída sem nada equivalente)`

**Como fica na prática.** A saída do turno adota o mesmo comportamento: sem pendência, sai na hora (nada muda para quem terminou tudo); com pendência, mostra o painel com as opções. Quem usa o produto reconhece o padrão porque já viu no assistente de campanha.

**Benefício.** A proteção fica igual nas duas saídas, e aprender uma serve para a outra.

**Implementação.** Reaproveitar o formato de requestExit/confirm de src/components/talkx/TalkXCampaignWizard.tsx:161-177 no novo diálogo de logout, com src/components/ui/alert-dialog.tsx.

**Referência.** Nielsen — heurística 4 (consistência e padrões)

<a id="a267"></a>

#### 267. "Devolver à fila" só existe dentro de cada conversa, uma por uma

`Não existe` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** A ação de devolver uma conversa para a fila fica escondida no menu do cabeçalho da conversa aberta. Para limpar o nome no fim do turno, o atendente teria que abrir cada conversa, achar o menu e repetir o processo. Com sete ou oito conversas, ninguém faz — e é justamente por isso que elas ficam penduradas.

**Como está hoje.** Os itens "Assumir conversa" e "Devolver à fila" estão no menu do cabeçalho do chat, condicionados à conversa estar ativa e ter dono. A barra de ações em lote da lista oferece marcar como lida, transferir e arquivar — não devolver à fila.

**Evidência.** `src/components/inbox/chat/ChatPanelHeader.tsx:132-137 (condições) e :301-318 (itens do menu), src/components/inbox/ChatPanel.tsx:475-477, src/components/inbox/BulkActionsToolbar.tsx:132 (lote tem arquivar/transferir, não devolver)`

**Como fica na prática.** Na barra que aparece ao selecionar conversas na lista, entra um quarto botão "Devolver à fila", ao lado de "Arquivar selecionados". O atendente seleciona tudo o que é dele e devolve em um clique antes de sair.

**Benefício.** Encerrar o turno direito passa a custar um clique, em vez de um por conversa.

**Implementação.** Adicionar devolverSelecionadas em src/hooks/inbox/useInboxBulkActions.ts (laço sobre returnToQueue, mesmo formato de bulkTransfer:131) e um botão em src/components/inbox/BulkActionsToolbar.tsx.

<a id="a269"></a>

#### 269. A saída de turno não deixa rastro nenhum para o supervisor

`Não existe` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** Quando o atendente sai, nada é registrado nas conversas dele nem em auditoria. O supervisor que abre o painel não distingue "conversa paradinha porque o atendente está em pausa" de "conversa abandonada porque o atendente foi para casa". Só sobra o relógio do SLA correndo sem explicação.

**Como está hoje.** A rotina de saída encerra a sessão e limpa dados locais; não grava evento de conversa nem registro de auditoria. Eventos de conversa só são escritos quando a rotina automática efetivamente reatribui.

**Evidência.** `src/hooks/auth/useAuth.tsx:274-298 (busca por audit_log/conversation_events nesse caminho voltou vazia), src/services/auth.service.ts:200-202 (signOut é só supabase.auth.signOut()), supabase/migrations/20260829040000_fix_reassign_absent_agents_last_seen_at.sql:64-66 (único evento gravado: 'absence_reassign')`

**Como fica na prática.** Na linha do tempo da conversa aparece "18h02 — atendente encerrou o turno" e, se ele escolheu devolver, "18h02 — devolvida à fila (fim de turno)". O supervisor entende em um olhar por que a conversa está sem resposta.

**Benefício.** Supervisor passa a ver a causa do silêncio e consegue cobrir a fila na hora.

**Implementação.** No fluxo do diálogo novo, registrar um evento em conversation_events por conversa afetada (as RPCs assume_conversation/return_conversation_to_queue já registram o próprio evento; falta o caso "saiu sem devolver").

<a id="a270"></a>

#### 270. Depois do Sair, a sessão do atendente continua marcada como ativa no servidor até a madrugada

`Quebrado hoje` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** Sair da conta não encerra o registro de sessão do lado do servidor: a linha segue marcada como ativa até a validade vencer e uma rotina das 3h da manhã passar. Enquanto isso, qualquer tela ou cálculo que confie nesse registro acha que o atendente ainda está na casa — incluindo a própria lista de "sessões ativas" que o usuário vê nas configurações.

**Como está hoje.** A saída chama apenas o encerramento da sessão de autenticação. A linha de sessão própria do produto só é fechada por uma rotina diária que exige que a validade já tenha vencido.

**Evidência.** `src/services/auth.service.ts:200-202, src/hooks/auth/useAuth.tsx:274-298 (nenhuma escrita em user_sessions), supabase/migrations/20261010063527_user_sessions_expire_diario.sql:19-24 (fecha só expires_at vencido) e :38 (cron às 03:17)`

**Como fica na prática.** Ao sair, o sistema fecha a própria linha de sessão (data de fim preenchida). A tela de segurança do usuário deixa de listar "sessão ativa" de um navegador que ele já fechou, e os cálculos de quem está online param de contar fantasma.

**Benefício.** Quem saiu deixa de aparecer como disponível, nas telas e nas contas do sistema.

**Implementação.** No signOut (src/hooks/auth/useAuth.tsx:274), antes do AuthService.signOut(), chamar uma RPC que marque a sessão corrente como is_active=false/ended_at=now() (a tabela já é escrita por esse padrão em supabase/migrations/20261004181921_revoke_auth_sessions.sql:87-111).

<a id="a271"></a>

#### 271. Sessão expirada ou revogada derruba o atendente pelo mesmo caminho seco

`Não existe` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** Não é só o clique em Sair: quando a sessão vence, é revogada por um administrador ou a tela de carregamento oferece "Sair e Entrar Novamente", o atendente cai fora pelo mesmo caminho — sem devolver conversa, sem avisar de rascunho, sem registro. É o cenário mais comum de troca de turno involuntária e o menos protegido.

**Como está hoje.** Os botões de recuperação da tela de acesso chamam o encerramento de sessão direto, e o evento de saída dispara a mesma limpeza local (cache, rascunhos, fila de envio) sem nenhuma checagem de pendência.

**Evidência.** `src/components/auth/ProtectedRoute.tsx:65-71 e :236-242 (void AuthService.signOut() + redirecionamento), src/hooks/auth/useAuth.tsx:193-202 (SIGNED_OUT: queryClient.clear() + limparDadosLocaisDoUsuario)`

**Como fica na prática.** Numa saída forçada o sistema não pode perguntar, mas pode deixar bilhete: ao voltar, o atendente vê "Sua sessão caiu com 7 conversas no seu nome; 5 já foram devolvidas à fila" e a inbox já filtrada. O servidor devolve por conta própria, pelo sinal de presença.

**Benefício.** A queda de sessão para de virar meia hora de cliente sem resposta.

**Implementação.** Separar a parte "devolver conversas" do diálogo (que só serve ao clique voluntário) do resgate no servidor por presença (mesmo ajuste do achado de presença); exibir o resumo no próximo login a partir de conversation_events.

### Falha ao ler papel/permissão aparece como "Acesso restrito" — o supervisor é acusado de não ter cargo quando foi a leitura que falhou (e não há "tentar de novo")

<a id="a273"></a>

#### 273. Falha ao ler o cargo vira "Acesso restrito" nas 56 telas internas

`Quebrado hoje` · **Impacto alto** · **Esforço Pequeno** · ONDA 1

**O que é.** Quando o sistema não consegue ler qual é o cargo do usuário (rede instável, banco lento, consulta recusada), ele trata isso como se o usuário não tivesse cargo nenhum e mostra a tela vermelha "Acesso restrito — Seu perfil não tem permissão para acessar esta área". Um supervisor ou administrador é informado, com todas as letras, de que perdeu o acesso — quando na verdade a resposta nem chegou. A tela de login/rota do sistema já sabe diferenciar as duas coisas e mostra "Erro ao verificar permissões"; as telas internas (que é onde o usuário passa o dia) não.

**Como está hoje.** O ViewRouter lê do hook de acesso apenas cargos, permissões e "carregando" — os dois sinais de falha de leitura que o hook publica são ignorados. Com a leitura falhada, "carregando" volta a falso e a lista de cargos fica vazia, então a conta de autorização dá negativo e cai no mesmo desenho de negação de quem realmente não tem cargo.

**Evidência.** `src/pages/ViewRouter.tsx:119 (destrutura só roles/permissions/loading/permissionsLoading), src/pages/ViewRouter.tsx:120, src/pages/ViewRouter.tsx:135 (authorized = !accessLoading && canAccess), src/pages/ViewRouter.tsx:152 e 251-268 (RestrictedView), src/hooks/system/useUserRole.ts:130 e 140 (rolesLoadError/permissionsLoadError exportados), src/components/auth/ProtectedRoute.tsx:142 e 251-266 (o caminho de rota separa os dois casos)`

**Como fica na prática.** Em vez do escudo vermelho com "Seu perfil não tem permissão", quando a leitura falha a tela mostra um cartão neutro no mesmo lugar: título "Não foi possível verificar seu acesso", texto "A conexão falhou ao confirmar seu cargo. Isso não significa que você perdeu o acesso." e dois botões — "Tentar de novo" e "Voltar ao Chat". O desenho vermelho de negação fica reservado para quem o sistema confirmou que não tem o cargo.

**Benefício.** Acaba o chamado falso "perdi meu acesso": o usuário entende que foi uma falha de conexão, não um rebaixamento, e o suporte não gasta tempo conferindo cargos que nunca mudaram.

**Implementação.** Em src/pages/ViewRouter.tsx: incluir rolesLoadError e permissionsLoadError na destruturação da linha 119, criar `const falhaLeituraAcesso = rolesLoadError || permissionsLoadError`, e no useMemo (linha 137+) ramificar antes de `!authorized`: se falhaLeituraAcesso, renderizar um novo `AccessCheckFailedView` em vez de RestrictedView. Reaproveitar a copy e a estrutura já aprovadas em ProtectedRoute.tsx:251-266 / AIProvidersManager.tsx:30-44.

**Referência.** Nielsen — Heurística 9 (ajude a reconhecer, diagnosticar e recuperar-se de erros): a mensagem deve indicar o problema real e sugerir solução

<a id="a274"></a>

#### 274. A tela de bloqueio não tem "Tentar de novo", embora o sistema já saiba repetir a consulta

`Não existe` · **Impacto alto** · **Esforço Pequeno** · ONDA 1

**O que é.** A tela de bloqueio oferece um único caminho: "Voltar ao Chat". Se o motivo foi uma falha momentânea, não existe nada que o usuário possa clicar para o sistema tentar de novo — a única saída é fechar e reabrir o aplicativo, o que ninguém adivinha sozinho. A capacidade de repetir a consulta já existe e está pronta para uso; nenhuma tela a chama.

**Como está hoje.** O hook de acesso devolve uma função de recarregar cargos, e uma única tela do produto (configuração de provedores de IA) a usa num botão "Tentar de novo". Na tela de bloqueio das 56 views internas existe só o botão que leva ao Chat.

**Evidência.** `src/pages/ViewRouter.tsx:251-268 (único botão, "Voltar ao Chat"), src/hooks/system/useUserRole.ts:141 (refetch exportado), src/components/settings/AIProvidersManager.tsx:19 e 38-41 (o único consumidor: botão "Tentar de novo" chamando refetch), src/components/auth/ProtectedRoute.tsx:257-262 (o caminho de rota oferece "Tentar Novamente")`

**Como fica na prática.** No cartão de falha de verificação, um botão primário "Tentar de novo" com ícone de seta circular. Ao clicar, ele mostra um estado de carregando por 1-2 segundos; se a leitura funcionar, a tela que o usuário pediu abre sozinha, sem ele precisar navegar de novo. Se falhar outra vez, o texto ganha a linha "Se continuar, recarregue a página".

**Benefício.** O usuário sai do bloqueio em um clique, sem reiniciar o app nem abrir chamado; a recuperação deixa de depender de instrução do suporte.

**Implementação.** Incluir `refetch` na destruturação de src/pages/ViewRouter.tsx:119 e ligá-lo ao botão do novo estado de falha (onClick={() => { void refetch(); }}), copiando o padrão de AIProvidersManager.tsx:38-41. O ramo de sucesso é automático: o hook atualiza roles e o useMemo da linha 137 recalcula.

**Referência.** Material Design — Error states: ofereça uma ação de recuperação (retry) junto à mensagem

<a id="a275"></a>

#### 275. Falha na permissão nomeada (Multiplix) não é tratada em nenhum lugar e não tem como ser repetida

`Não existe` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** O Multiplix é liberado por uma permissão nomeada, consultada separadamente dos cargos. Quando essa consulta falha, o sistema conclui silenciosamente que o usuário não tem a permissão: o item desaparece do menu e a tela nega o acesso. O sinal de "não consegui verificar" existe, foi criado de propósito para esse caso, e não é lido em nenhum ponto do produto. Pior: ao contrário dos cargos, essa consulta não tem nem botão nem recarregamento automático — fica travada até o usuário recarregar a página inteira.

**Como está hoje.** A consulta de permissões nomeadas publica um sinal de erro que só aparece em testes; nenhuma tela o consome. O hook também não devolve a função de repetir essa consulta (só a dos cargos), e o padrão global do app é não reconsultar ao voltar para a aba — exceção aberta apenas para os cargos.

**Evidência.** `src/hooks/system/useUserRole.ts:91-110 (a query nomeada não devolve refetch) e 140 (permissionsLoadError exportado); busca por "permissionsLoadError" em src/ retorna apenas o próprio hook e src/hooks/system/__tests__/useAppBootstrap.test.tsx:231-243 — nenhum componente; src/lib/queryClient.ts:17 (refetchOnWindowFocus: false global) vs src/hooks/system/useUserRole.ts:57 (os cargos abrem exceção)`

**Como fica na prática.** Com a verificação do Multiplix falhada, o item do menu fica visível mas com um ponto de atenção e, ao abri-lo, a tela diz "Não foi possível verificar seu acesso ao Multiplix" com "Tentar de novo" — em vez de o item simplesmente sumir do menu como se a permissão tivesse sido revogada.

**Benefício.** Quem tem direito ao Multiplix para de ser silenciosamente excluído por uma falha de rede, e a recuperação não exige mais recarregar o aplicativo.

**Implementação.** Em src/hooks/system/useUserRole.ts:91-95, destruturar também o `refetch` da query de permissões nomeadas e exportá-lo (ex.: `refetchPermissions`) no retorno da linha 125-142; consumir permissionsLoadError no novo ramo de falha do ViewRouter (achado 1) e disparar os dois refetch no botão. Opcionalmente alinhar refetchOnWindowFocus: true nessa query, como já é feito nos cargos.

<a id="a276"></a>

#### 276. Sessão expirada é apresentada como falta de permissão, sem o caminho "entrar de novo"

`Quebrado hoje` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** Quando o login do usuário vence ou a consulta é recusada pelo servidor, o sistema classifica isso como erro definitivo e não tenta de novo — o resultado chega instantaneamente como lista de cargos vazia e o usuário vê "Acesso restrito". A ação certa nesse caso é sair e entrar de novo, e esse botão existe na tela de verificação de rota, mas não em nenhuma das telas internas. O usuário fica preso num aplicativo aberto que diz que ele não tem permissão para nada.

**Como está hoje.** A política de repetição marca sessão vencida e recusa de autorização como erro permanente (não repete), então o sinal de falha de leitura aparece de imediato — e o ViewRouter o ignora, caindo na tela de negação. A tela de verificação de rota oferece "Sair e Entrar Novamente"; as views internas não têm equivalente.

**Evidência.** `src/lib/queryRetry.ts:30 (401/403 permanentes) e 34 (PGRST301 — JWT expirado/inválido), src/lib/queryClient.ts:15 (shouldRetryQuery é o padrão de todas as consultas), src/hooks/system/useUserRole.ts:43 (a leitura de cargos usa esse padrão), src/pages/ViewRouter.tsx:135 e 251-268, src/components/auth/ProtectedRoute.tsx:236-243 (botão "Sair e Entrar Novamente")`

**Como fica na prática.** Se a falha for de sessão, o cartão diz "Sua sessão expirou" e oferece "Entrar de novo" como botão principal (leva ao login preservando a tela que ele tentava abrir), com "Voltar ao Chat" como alternativa secundária. Nada de linguagem de permissão.

**Benefício.** O usuário resolve o problema real (relogar) em vez de abrir chamado dizendo que perdeu o cargo; reduz tempo paralisado no meio do atendimento.

**Implementação.** Para separar os dois casos é preciso o erro em si, não só o booleano: expor também `rolesError` (o `error` da query da linha 43 de useUserRole.ts) e, no novo ramo do ViewRouter, classificar com `isPermanentQueryError`/código PGRST301 (src/lib/queryRetry.ts:25) para escolher entre "sessão expirada" e "falha ao verificar". Reaproveitar AuthService.signOut como em ProtectedRoute.tsx:237-241.

**Referência.** Nielsen — Heurística 1 (visibilidade do estado do sistema): o estado da sessão precisa ser visível quando ele é a causa do bloqueio

<a id="a277"></a>

#### 277. O menu encolhe sem avisar quando a leitura de cargos falha

`Quebrado hoje` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** O menu lateral, o menu do celular e a busca por comandos montam a lista de itens a partir dos cargos lidos. Com a leitura falhada, os cargos ficam vazios e todos os itens de administrador e supervisor desaparecem — o usuário vê o próprio menu encolher, o que confirma visualmente a impressão de que foi rebaixado. Nenhuma dessas três superfícies tem qualquer aviso de que a lista está incompleta por falha de leitura.

**Como está hoje.** As três superfícies de menu leem apenas cargos e permissões do hook de acesso e filtram os itens; não leem nem exibem os sinais de falha de leitura. Com cargos vazios, sobram só os itens sem exigência de cargo (Chat, Teams, Contatos, Catálogo e afins).

**Evidência.** `src/components/layout/Sidebar.tsx:52 (só roles/permissions), 60, 76 e 96 (filtragem por cargo); src/components/mobile/MobileDrawerMenu.tsx:98, 110 e 127; src/components/CommandPalette.tsx:37 e 47; src/services/navigation.service.ts:53-125 (itens com roles: STAFF_ROLES/ADMIN_ONLY somem com lista vazia); busca por rolesLoadError nessas três superfícies retorna vazio`

**Como fica na prática.** Quando a leitura falha, aparece uma faixa fina no topo do menu: "Menu incompleto — não foi possível confirmar seu cargo" com um link "Tentar de novo", no mesmo estilo da faixa de conexão que o app já usa. Assim o usuário sabe que os itens que faltam não foram removidos de propósito.

**Benefício.** Elimina a leitura errada de "fui rebaixado" na primeira coisa que o usuário olha, e dá o mesmo caminho de recuperação em um clique.

**Implementação.** Expor rolesLoadError nas três leituras de useUserRole (Sidebar.tsx:52, MobileDrawerMenu.tsx:98, CommandPalette.tsx:37) e renderizar um aviso compacto acima da lista filtrada, ligado ao refetch do hook. Modelo visual e de interação pronto em src/components/ui/supabase-connectivity-banner.tsx:27-61 (faixa + ação de repetir).

**Referência.** Nielsen — Heurística 1 (visibilidade do estado do sistema)

<a id="a279"></a>

#### 279. A mesma confusão se repete dentro do CRM 360° (e no mesmo molde de outras telas de staff)

`Inconsistência` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** O CRM 360° tem sua própria tela "Acesso restrito", escrita no mesmo molde: ela só sabe distinguir "carregando" de "não é supervisor". Com a leitura de cargo falhada, um supervisor legítimo lê "O CRM 360° está disponível apenas para administradores e supervisores" — ou seja, o produto repete a acusação em mais de um lugar, com textos diferentes, e arrumar só a tela central não resolve.

**Como está hoje.** O CRM 360° mostra esqueleto enquanto carrega e, em seguida, nega com texto fixo quando não identifica cargo de supervisor; não lê o sinal de falha de leitura. Outras telas de staff seguem o mesmo molde de duas únicas saídas (carregando / negado).

**Evidência.** `src/components/crm360/CRM360ExplorerView.tsx:22 (lê só isSupervisor e loading), 45-62 (esqueleto de carregando), 64-73 ("Acesso restrito" fixo); mesmo molde em src/components/admin/AdminView.tsx:65, src/components/admin/SupervisaoView.tsx:32, src/components/inbox/AdvancedMessageMenu.tsx:121`

**Como fica na prática.** Essas telas passam a ter três estados em vez de dois: carregando, "não foi possível verificar (tentar de novo)" e "restrito ao seu cargo". O texto de falha é o mesmo em todo o produto, para o usuário reconhecer a situação em qualquer tela.

**Benefício.** Mensagem única e correta em todo o produto; o usuário aprende uma vez o que fazer e o suporte passa a ter uma resposta só.

**Implementação.** Extrair o novo estado de falha do achado 1 para um componente compartilhado (ex.: src/components/ui/AccessCheckFailed.tsx, recebendo onRetry) e usá-lo em CRM360ExplorerView.tsx antes do ramo da linha 64, em AdminView.tsx:65 e SupervisaoView.tsx:32. Diff pequeno por arquivo: uma destruturação a mais e um ramo antes do bloqueio.

**Referência.** Nielsen — Heurística 4 (consistência e padrões)

<a id="a280"></a>

#### 280. Nenhum teste cobre a falha de leitura nas telas internas — os testes atuais fingem que ela não existe

`Não existe` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** Os testes que protegem os bloqueios das telas internas substituem o hook de acesso por uma versão simplificada que nem inclui os sinais de falha de leitura. Ou seja: o cenário em que o supervisor é acusado injustamente nunca é exercitado, e uma correção feita hoje pode ser desfeita amanhã sem nada acusar.

**Como está hoje.** Os testes de bloqueio do ViewRouter simulam o hook com apenas cargos, permissões, carregando e uma função vazia de recarregar; não existem os campos de erro. Nos testes do hook o comportamento de erro é verificado, mas nenhuma tela é testada com ele.

**Evidência.** `src/pages/__tests__/ViewRouter.multiplix-gate.test.tsx:18-29 (mock sem rolesLoadError/permissionsLoadError), src/pages/__tests__/ViewRouter.supervisao-gate.test.tsx:56-79 (só os ramos permitido/negado), src/hooks/system/__tests__/useAppBootstrap.test.tsx:175-182 e 231-243 (o erro só é testado no hook)`

**Como fica na prática.** Dois testes novos e curtos: com falha na leitura de cargo, a tela mostra "Não foi possível verificar seu acesso" e NÃO mostra "Seu perfil não tem permissão"; e clicar em "Tentar de novo" dispara a nova consulta. Assim a correção fica garantida.

**Benefício.** Garante que a correção não seja perdida em alterações futuras — o chamado falso não volta meses depois.

**Implementação.** Acrescentar os campos de erro aos mocks em src/pages/__tests__/ViewRouter.multiplix-gate.test.tsx:18-29 e ViewRouter.supervisao-gate.test.tsx, e criar src/pages/__tests__/ViewRouter.falha-leitura-acesso.test.tsx no mesmo formato. Seguir o modelo já existente de src/components/settings/__tests__/AIProvidersManager.papeis.test.tsx:97 (que alterna rolesLoadError).

<a id="a278"></a>

#### 278. Bloqueio nas telas internas não deixa registro, então o suporte não sabe se houve falha ou negação

`Não existe` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** Quando uma rota de URL nega acesso, o sistema grava um registro de auditoria com a rota e a exigência. Nas 56 telas internas — onde o bloqueio de fato acontece no dia a dia — nada é registrado. Resultado: quando o usuário liga dizendo "perdi meu acesso", não há como saber se o cargo mudou mesmo, se foi falha de leitura ou se o usuário digitou um endereço que nunca pôde abrir. A investigação depende do relato.

**Como está hoje.** O caminho de rota registra a negação uma vez por navegação, sem dado pessoal. O ViewRouter não registra nada: não há nenhuma chamada de auditoria no arquivo.

**Evidência.** `src/components/auth/ProtectedRoute.tsx:160-173 (logAudit 'unauthorized_access' com rota e exigência), src/pages/ViewRouter.tsx — busca por "logAudit" no arquivo retorna vazio (o arquivo importa apenas NavigationService e hooks de UI, linhas 1-16)`

**Como fica na prática.** Cada bloqueio interno passa a deixar uma linha no histórico com a tela tentada e o motivo: "negado por cargo" ou "falha ao verificar". Quando chega o chamado "perdi meu acesso", o suporte abre a Auditoria, vê três linhas de "falha ao verificar" às 14h32 e responde que foi queda de conexão — sem mexer em cargo nenhum.

**Benefício.** O suporte fecha o chamado com evidência em minutos em vez de abrir investigação de cargo; e fica visível quantos bloqueios são falsos.

**Implementação.** Replicar em src/pages/ViewRouter.tsx o efeito de registro de ProtectedRoute.tsx:160-173 (uma vez por view, guardado em useRef contra repetição), usando logAudit de '@/lib/audit' com entityType 'view', entityId = currentView e details.motivo = 'cargo' | 'falha_leitura'. Sem dado pessoal, como no original.

### O checklist de boas-vindas manda o atendente para duas telas que o papel dele nega — inclusive no primeiro passo, "Complete seu perfil"

<a id="a281"></a>

#### 281. Passo "Conecte seu WhatsApp" joga o atendente numa tela de Acesso restrito

`Quebrado hoje` · **Impacto alto** · **Esforço Pequeno** · ONDA 1

**O que é.** A faixa de boas-vindas aparece no Dashboard para qualquer pessoa logada, sem olhar o cargo. O segundo passo, "Conecte seu WhatsApp", leva para a tela de Conexões, que é liberada só para supervisor e admin. Quem é atendente clica no que o produto pediu e recebe um cartão vermelho de "Acesso restrito" com um único botão, "Voltar ao Chat". A leitura do funcionário novo é que o sistema está quebrado ou que a conta dele foi criada errada, justamente no primeiro minuto de uso.

**Como está hoje.** O passo navega para a view 'connections'; essa view exige papel supervisor/admin e o roteador de views devolve a tela RestrictedView quando o papel não autoriza. Nada no caminho do checklist consulta o papel antes de oferecer o botão.

**Evidência.** `src/components/onboarding/checklistSteps.ts:39 (actionRoute 'connections'), src/services/navigation.service.ts:111 (connections com roles STAFF_ROLES), src/services/navigation.service.ts:46 (STAFF_ROLES = admin/supervisor), src/pages/ViewRouter.tsx:135 e :152 (nega e renderiza RestrictedView), src/pages/ViewRouter.tsx:251-270 (tela "Acesso restrito" com único botão "Voltar ao Chat"), src/components/layout/AppShell.tsx:140-144 (faixa renderizada no dashboard sem checar papel)`

**Como fica na prática.** Atendente entra, vê a faixa "Configure sua conta — 1 de 6 passos". Hoje: clica em "Conectar WhatsApp" e cai num cartão vermelho "Acesso restrito / Seu perfil não tem permissão para acessar esta área". Como deveria ficar: o passo não aparece para ele; ou aparece em cinza, sem botão, com a etiqueta "Seu gestor faz isso" e, abaixo, um link "Avisar meu gestor" que abre o Teams. Em nenhum caso ele deve chegar à tela de bloqueio por um convite do próprio produto.

**Benefício.** O funcionário novo deixa de encontrar uma tela de erro na primeira ação que o sistema pede, o que reduz tickets de "minha conta não funciona" e perda de confiança no primeiro dia.

**Implementação.** Em OnboardingChecklist.tsx, ler papéis via useUserRole (padrão já usado em src/components/settings/SettingsView.tsx:85) e filtrar/anotar passos com NavigationService.canAccess(step.actionRoute, roles, permissions) antes de renderizar o botão de ação (handleStepAction em :55-57). Acrescentar ao tipo ChecklistStep um campo opcional 'ownerOnly'/'hint' para o texto "Seu gestor faz isso".

**Referência.** Nielsen — heurística 5 (prevenção de erro): a melhor forma de tratar um erro é não oferecer o caminho que leva a ele

<a id="a282"></a>

#### 282. "Complete seu perfil" aponta para a tela de gestão de Equipe, não para onde o perfil se edita

`Quebrado hoje` · **Impacto alto** · **Esforço Pequeno** · ONDA 1

**O que é.** O primeiro passo do checklist manda o usuário para a tela Equipe, que serve para convidar atendentes e configurar permissões — não tem nenhum campo do perfil de quem está logado. Além de ser a tela errada, ela é liberada só para supervisor e admin, então o atendente também é barrado. O lugar real onde se mexe no próprio perfil (foto, tema, idioma) é Configurações → Aparência, que o atendente alcança.

**Como está hoje.** O passo 'profile' navega para a view 'agents'. AgentsView é um painel de equipe (convite, permissões, carga de cada atendente) e a entrada 'agents' exige papel staff. A foto do próprio usuário é editada em Configurações → Aparência, aba liberada para qualquer papel.

**Evidência.** `src/components/onboarding/checklistSteps.ts:21 (actionRoute 'agents'), src/services/navigation.service.ts:122 (agents com roles STAFF_ROLES), src/components/agents/AgentsView.tsx:34-40 (painel de equipe: useAgents, useAgentWorkload, InviteAgentDialog), src/components/settings/AppearanceSettings.tsx:85-87 ("Foto do Perfil" + AvatarUpload), src/components/settings/SettingsView.tsx:55 (aba 'appearance' com staffOnly: false)`

**Como fica na prática.** Hoje, um supervisor que clica em "Completar perfil" cai na lista da equipe e fica procurando onde está o próprio nome; um atendente nem chega lá (tela bloqueada). Como deveria ficar: o botão abre Configurações já na aba Aparência, com a área da foto em destaque, e o passo só se marca quando a foto/nome estiverem de fato preenchidos.

**Benefício.** O passo passa a cumprir o que promete: duas etapas a menos de procura e nenhuma tela de bloqueio para quem só queria pôr a própria foto.

**Implementação.** Trocar actionRoute de 'agents' para 'settings' em checklistSteps.ts:21 e passar a aba de destino. Hoje SettingsView escolhe a aba por estado interno (src/components/settings/SettingsView.tsx:98); o mínimo é aceitar a aba inicial por parâmetro (ex. ?view=settings&tab=appearance) e usá-la em vez do default.

**Referência.** Apple HIG — Onboarding: cada passo deve levar diretamente ao controle que ele pede

<a id="a285"></a>

#### 285. O onboarding inteiro ignora cargo, enquanto o tour guiado já resolve isso — o padrão existe e não foi aplicado ao checklist

`Não existe` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** Não há uma única linha sobre cargo ou permissão em toda a pasta de onboarding. O tour guiado, que é vizinho, já faz o certo: ele só mostra os passos cujo item existe no menu do usuário, e o menu já é filtrado por cargo — então o tour nunca aponta para algo bloqueado. O checklist é a única peça de boas-vindas que ficou de fora dessa proteção, e é justamente a que tem botões que navegam.

**Como está hoje.** Busca por useUserRole, isAdmin, isSupervisor, canAccess ou roles em src/components/onboarding/ (fora dos testes) não retornou nenhuma ocorrência. O tour filtra passos pelo alvo presente no DOM, e o menu lateral que produz esses alvos é filtrado por papel.

**Evidência.** `src/components/onboarding/checklistSteps.ts (arquivo completo, 124 linhas, sem campo de papel) e busca vazia por 'useUserRole|isAdmin|isSupervisor|canAccess|roles' em src/components/onboarding/; src/components/onboarding/defaultTourSteps.ts:56-69 (alvoDeTourNoDom + passosDoTourDisponiveis), src/components/onboarding/TourOverlay.tsx:28 (só índices com alvo no DOM), src/components/layout/Sidebar.tsx:60 e :76 (NavigationService.filterNavItems por papel/permissão)`

**Como fica na prática.** Hoje, o tour de um atendente pula a dica de "Filas" (tela de supervisor) sem ninguém notar, mas o checklist do mesmo atendente insiste em "Conecte seu WhatsApp". Como deveria ficar: as duas peças usam a mesma regra — se o usuário não alcança a tela, o passo/dica não aparece.

**Benefício.** Fecha a classe de problema em vez de um caso: qualquer passo novo criado no futuro já nasce coerente com o cargo de quem vê.

**Implementação.** Declarar em ChecklistStep (checklistSteps.ts:4-12) que o passo é de gestor e/ou derivar isso de NavigationService.canAccess no OnboardingChecklist; cobrir com um teste em src/components/onboarding/__tests__/ garantindo que nenhum passo oferecido a papel 'agent' aponta para view negada — hoje nada impede uma regressão igual no próximo passo adicionado.

<a id="a284"></a>

#### 284. "Configure horário de atendimento" leva o atendente para Configurações, onde a aba Horário não existe para ele

`Quebrado hoje` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** O terceiro passo abre a tela de Configurações, mas a aba "Horário" é exclusiva de supervisor e admin. O atendente não vê erro nenhum: ele simplesmente cai na aba de Notificações e fica procurando uma seção de horários que não está lá. É um beco sem saída silencioso — pior de diagnosticar do que a tela de bloqueio, porque nada avisa que o caminho não é dele.

**Como está hoje.** O passo navega para 'settings'. A view settings não tem gate de papel, mas suas abas são filtradas: 'schedule' é staffOnly, e quem não é staff começa na aba 'notifications'. O passo só se marca com business_hours_enabled = true no registro do próprio usuário.

**Evidência.** `src/components/onboarding/checklistSteps.ts:55 (actionRoute 'settings') e :56-65 (exige business_hours_enabled do próprio user_id), src/components/settings/SettingsView.tsx:44 (schedule staffOnly: true), :90 (filtro visibleTabs por isStaff), :98 (aba inicial 'notifications' para não-staff), :207-210 (painel de horário só renderizado se isStaff)`

**Como fica na prática.** Hoje: atendente clica em "Configurar horários", a tela abre em "Notificações" e ele rola procurando horário. Como deveria ficar: ou o passo não aparece para ele, com a etiqueta "Seu gestor faz isso", ou o botão abre Configurações já na aba Horário — para quem tem direito a ela.

**Benefício.** Evita o tempo perdido e a sensação de incompetência de procurar uma seção que o cargo não oferece.

**Implementação.** Mesmo filtro do achado 1 (papel no OnboardingChecklist), mais o destino de aba por parâmetro descrito no achado 2. O nível de aba precisa de um mapa próprio, pois NavigationService.canAccess só conhece ids de view, não abas de Configurações.

**Referência.** Nielsen — heurística 1 (visibilidade do estado do sistema)

<a id="a286"></a>

#### 286. A faixa de boas-vindas nunca sai sozinha para o atendente, e dispensá-la é irreversível

`Quebrado hoje` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** A faixa só desaparece por conta própria quando os seis passos estão completos. Como pelo menos dois deles dependem de telas e abas que o atendente não alcança, ela fica no canto do Dashboard para sempre, cobrindo parte do conteúdo. A única saída é o X, que grava a dispensa de forma definitiva — não há em nenhum lugar do app um botão para trazer o checklist de volta (o "reiniciar tour" das Configurações reinicia só o tour guiado). Ou seja: o usuário escolhe entre conviver com uma faixa inútil ou perdê-la em definitivo.

**Como está hoje.** A faixa se esconde quando todos os passos estão completos ou quando foi dispensada; a dispensa é gravada no navegador e a função de reverter existe no hook mas não é chamada por nenhuma tela. O botão de Configurações chama o reset do tour, não o do checklist.

**Evidência.** `src/components/onboarding/OnboardingChecklist.tsx:60 (allComplete exige todos) e :62 (só esconde se dispensado/completo), :49-53 (dismiss gravado em localStorage), src/hooks/ui/useOnboardingChecklist.ts:113-118 (reset existe) com busca por 'useOnboardingChecklist' apontando apenas src/pages/Index.tsx:42 como consumidor, src/components/settings/SettingsView.tsx:106 (resetOnboarding, de useOnboarding — tour), src/pages/Index.tsx:85 (showChecklist)`

**Como fica na prática.** Hoje: atendente convive semanas com "Configure sua conta — 3 de 6" sobre o Dashboard e, cansado, clica no X; se depois quiser retomar, não existe caminho. Como deveria ficar: a faixa se considera concluída quando os passos aplicáveis ao cargo dele estão prontos, e Configurações ganha a linha "Reexibir checklist de boas-vindas" ao lado do "Reiniciar tour".

**Benefício.** O Dashboard deixa de carregar um aviso que o usuário não pode resolver, e quem dispensou por engano consegue voltar atrás.

**Implementação.** Calcular progress/allComplete em OnboardingChecklist.tsx:59-60 sobre a lista já filtrada por papel (achado 1), e ligar o reset() de useOnboardingChecklist.ts:113 a um botão no bloco de onboarding de SettingsView.tsx:106.

**Referência.** Nielsen — heurística 3 (controle e liberdade do usuário)

<a id="a287"></a>

#### 287. O passo do WhatsApp olha a empresa inteira, não a conta do usuário — e pode ficar aberto por falta de permissão de leitura

`Melhoria` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** A verificação de "WhatsApp conectado" procura qualquer conexão ativa, sem amarrar ao dono ou ao usuário logado: quem decide o que ele enxerga é a permissão de leitura da tabela no banco. Se o atendente não tiver essa leitura, a consulta volta vazia, o passo fica eternamente em aberto e continua oferecendo o botão que leva à tela bloqueada. O resultado para o usuário é um aviso de "falta conectar o WhatsApp" que não tem nada a ver com ele e que ele não pode resolver nem verificar.

**Como está hoje.** As duas implementações do checklist consultam whatsapp_connections filtrando apenas status = 'connected', com limite 1, sem coluna de dono/usuário. O histórico de migrações mostra políticas de leitura criadas e removidas várias vezes para essa tabela, além de uma visão específica para agentes.

**Evidência.** `src/components/onboarding/checklistSteps.ts:41-46 (select sem filtro de dono), src/hooks/ui/useOnboardingChecklist.ts:47-52 (mesma consulta duplicada), supabase/migrations/20260411111648_f0e13682-43a9-48f2-b582-138ca2dba1ed.sql:13 e supabase/migrations/20260401001811_3a9e0103-1cb8-4f33-a03f-b884276262e2.sql:14 (políticas de leitura criadas/removidas), supabase/migrations/20260827120100_schema_hygiene_views_policy_comments.sql:9 (visão whatsapp_connections_agent). NAO VERIFICADO: qual política de SELECT está em vigor hoje em produção — não consultei o banco nesta tarefa, então não afirmo se o atendente lê ou não a tabela.`

**Como fica na prática.** Hoje: a empresa tem o número conectado há meses, mas o atendente continua vendo "Conecte seu WhatsApp" em aberto. Como deveria ficar: o passo não é mostrado a quem não administra conexões; para gestores, ele reflete o estado real do número da empresa.

**Benefício.** Tira do Dashboard do atendente um alerta que não é dele e que o produto nunca vai conseguir marcar como resolvido.

**Implementação.** Além do filtro por papel (achado 1), unificar a verificação num único ponto (hoje duplicada em checklistSteps.ts:41 e useOnboardingChecklist.ts:47) e tratar erro de permissão como "não aplicável" em vez de "pendente". Antes de mudar, confirmar a política de SELECT de whatsapp_connections pelo MCP do Supabase de produção (somente leitura).

<a id="a283"></a>

#### 283. Não existe nenhuma tela que permita trocar o nome do perfil, embora o passo exija nome preenchido

`Não existe` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** O passo "Complete seu perfil" só se considera concluído quando o nome do perfil tem mais de dois caracteres, mas em nenhum lugar do aplicativo há campo para digitar esse nome: a única tela de perfil só troca a foto. Existe até um código pronto para salvar nome, telefone e assinatura, porém ele não está ligado a nenhuma tela. Na prática o nome nasce igual ao e-mail (preenchido automaticamente na criação da conta), então o passo normalmente já aparece marcado — e o usuário nunca consegue corrigir "joao.silva@empresa.com" para "João Silva".

**Como está hoje.** A única escrita em profiles pela interface é a do avatar. O hook de atualização de perfil existe mas não é importado por nenhum componente. O nome é gravado na criação da conta com fallback para o e-mail, e o convite de agente nem pede nome.

**Evidência.** `src/components/onboarding/checklistSteps.ts:30 (exige name.length > 2), src/components/settings/AvatarUpload.tsx:86-88 e :122-125 (únicas escritas em profiles — somente avatar_url), src/hooks/auth/useSecureProfile.ts:18-32 (useSecureProfileUpdate com display_name; busca por consumidores em src/ retornou apenas o re-export src/hooks/auth/index.ts:8), supabase/migrations/20251215024517_1c312256-b6e4-4d34-8dc5-3b03301e369e.sql:219-224 (name = COALESCE(metadata->>'name', email)), src/components/agents/InviteAgentDialog.tsx:26-28 e :49-51 (convite envia só email e papel, sem nome)`

**Como fica na prática.** Hoje, o atendente convidado aparece para os colegas no Teams e nas transferências como "maria.souza@empresa.com". Como deveria ficar: em Configurações → Aparência, acima da foto, um campo "Seu nome" com botão Salvar; ao salvar, o nome muda em todo o app e o passo do checklist fica verde.

**Benefício.** Atendentes param de aparecer como endereço de e-mail nas conversas internas e nas transferências, e o primeiro passo do onboarding passa a ser de fato completável.

**Implementação.** Adicionar o campo de nome em AppearanceSettings.tsx (bloco "Foto do Perfil", :84-87) usando o useSecureProfileUpdate já existente (RPC update_own_profile). Confirmar no banco se update_own_profile grava a coluna `name` ou apenas `display_name` — se for a segunda, alinhar a coluna lida em checklistSteps.ts:27 e useOnboardingChecklist.ts:40.

<a id="a288"></a>

#### 288. O checklist se recolhe sozinho em 8 segundos e esconde os botões — inclusive os que seriam a saída do passo

`Quebrado hoje` · **Impacto baixo** · **Esforço Pequeno** · ONDA 4

**O que é.** A faixa abre expandida e se fecha sozinha depois de oito segundos. Pior: cada vez que o usuário a expande de novo, o relógio reinicia e ela torna a fechar em oito segundos. Como os botões de ação de cada passo existem apenas na versão expandida, a pessoa que estava lendo os passos perde o alvo no meio do clique — e no caso de um atendente, perde também a única pista de quais passos são dele.

**Como está hoje.** Um temporizador de 8 segundos recolhe o painel, e o efeito está amarrado ao próprio estado de expansão, de modo que reexpandir agenda outro fechamento. Os passos e seus botões ficam dentro do bloco que só é montado quando expandido.

**Evidência.** `src/components/onboarding/OnboardingChecklist.tsx:24-28 (useEffect com timeout de 8000 dependente de isExpanded), :97 (botão de expandir/recolher), :104-128 (lista de passos só existe dentro do bloco expandido), :121-125 (botão de ação por passo)`

**Como fica na prática.** Hoje: o usuário está lendo o terceiro passo e a faixa fecha na cara dele; reabre, lê, fecha de novo. Como deveria ficar: o recolhimento automático acontece no máximo uma vez, na primeira exibição, e nunca depois de o usuário ter aberto manualmente.

**Benefício.** Quem está no meio da configuração consegue terminar de ler e clicar sem perseguir um painel que se fecha.

**Implementação.** Em OnboardingChecklist.tsx:24-28, disparar o timeout uma única vez na montagem (com guarda por ref) em vez de depender de isExpanded, e cancelá-lo assim que o usuário interagir com o botão de :97.

**Referência.** WCAG 2.2 SC 2.2.1 (Timing Adjustable): limite de tempo imposto pelo sistema deve poder ser desligado ou estendido

### Quem ainda não tem papel nenhum (convidado recém-criado, papel não atribuído) navega como atendente pleno — não existe estado "aguardando liberação de acesso"

<a id="a290"></a>

#### 290. A primeira tela de quem acabou de entrar é a conversa real de cliente, sem qualquer verificação de cargo

`Não existe` · **Impacto alto** · **Esforço Pequeno** · ONDA 1

**O que é.** Ao entrar, o aplicativo sempre abre a mesma tela inicial: a caixa de conversas do WhatsApp. Essa escolha é fixa e não consulta o cargo da pessoa. Então o primeiro contato de alguém que ainda não foi liberado não é um aviso de boas-vindas nem uma tela de espera — é o atendimento ao cliente em curso, com nomes, telefones e histórico de conversa.

**Como está hoje.** O shell inicia o histórico de views com 'inbox' fixo; não existe nenhuma ramificação por papel na escolha da tela inicial.

**Evidência.** `src/pages/Index.tsx:37 (`useNavigationHistory('inbox')`), src/routes/AppRoutes.tsx:97 (`/` protegida apenas por login, sem requiredRoles), src/pages/ViewRouter.tsx:135 (a autorização roda depois, e libera 'inbox' por omissão)`

**Como fica na prática.** Hoje: login → lista de conversas de clientes já abre. Como deveria ser: quem tem cargo continua caindo no Chat; quem está com zero papéis cai numa tela de espera com o texto de liberação e o nome do administrador para contato — e o endereço /?view=inbox digitado à mão também devolve essa tela de espera, não a caixa de conversas.

**Benefício.** Evita que dado de cliente seja a primeira coisa que uma conta não liberada vê, sem mudar nada para quem já tem cargo.

**Implementação.** Em Index.tsx:37, derivar a view inicial de useUserRole (roles vazio → id de uma nova view 'aguardando-liberacao'), e registrar essa view no VIEW_MAP de src/pages/ViewRouter.tsx:46 fora do gate de papel.

**Referência.** Nielsen — Heurística 1 (visibilidade do estado do sistema)

<a id="a295"></a>

#### 295. Telas de supervisor (SLA, detalhe de fila) abrem por endereço direto para qualquer pessoa logada

`Quebrado hoje` · **Impacto alto** · **Esforço Pequeno** · ONDA 1

**O que é.** Filas e SLA são marcados no menu como exclusivos de supervisor e administrador. Mas essas mesmas telas também existem como endereços próprios no navegador, e esses endereços só exigem estar logado — não conferem cargo nenhum, nem dentro da página. Quem está sem papel (ou é atendente comum) e recebe o link por mensagem abre a tela que o menu esconde dele.

**Como está hoje.** As rotas /sla, /sla/history, /queue/:id e /queues/comparison usam a proteção de login sem lista de papéis, e as páginas correspondentes não consultam o cargo do usuário.

**Evidência.** `src/routes/AppRoutes.tsx:114-134 (ProtectedRoute sem requiredRoles em /queue/:id, /queues/comparison, /sla, /sla/history), src/components/auth/ProtectedRoute.tsx:143 (`!requiredRoles?.length` já autoriza), src/services/navigation.service.ts:77 e :104 (queues e sla marcados como STAFF_ROLES no menu), busca por useUserRole/isAdmin/isSupervisor/roles em src/pages/QueueDetails.tsx, src/pages/SLADashboard.tsx e src/pages/QueuesComparison.tsx retornou vazia`

**Como fica na prática.** Hoje: alguém cola o link /sla no navegador e a tela de SLA abre, mesmo sem cargo. Como deveria ser: a mesma regra do menu vale no endereço — quem não é supervisor nem administrador cai na tela 'Acesso negado', que já existe e já registra a tentativa no histórico de auditoria.

**Benefício.** Fecha a divergência entre 'o menu esconde' e 'o link abre', e passa a registrar a tentativa como acesso negado.

**Implementação.** Acrescentar `requiredRoles={['admin','supervisor']}` nos quatro ProtectedRoute de src/routes/AppRoutes.tsx:114-134, alinhando com o gate de view de src/services/navigation.service.ts:77 e :104. (Não verifiquei se as políticas de acesso do banco já esvaziam os dados dessas telas — o que confirmei é que a tela abre.)

**Referência.** OWASP — Broken Access Control (controle no servidor/rota, não só no menu)

<a id="a289"></a>

#### 289. Conta sem papel nenhum navega igual a um atendente pleno

`Quebrado hoje` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** O sistema decide o que cada pessoa pode abrir olhando um campo de papel em cada item do menu. Quando o item não declara papel, ele é liberado para qualquer um que esteja logado — sem olhar se a pessoa tem cargo definido. Nove das dez entradas do menu principal (Chat, Teams, Email, Contatos, Catálogo, Telefonia, Tarefas, Conquistas, Dashboard) mais Configurações não declaram papel. Resultado: uma conta criada e ainda sem cargo atribuído circula por conversas reais de cliente, base de contatos e catálogo exatamente como um atendente aprovado. O produto hoje não sabe diferenciar 'atendente' de 'ainda sem cargo'.

**Como está hoje.** canAccess só nega quando o id da view é desconhecido ou quando o item declara papel/permissão; `if (!item.roles) return true` libera sem consultar a lista de papéis do usuário, que pode estar vazia.

**Evidência.** `src/services/navigation.service.ts:207 (`if (!item.roles) return true`), src/services/navigation.service.ts:56-66 (9 entradas primárias sem `roles`), src/services/navigation.service.ts:139 (Configurações sem `roles`), src/hooks/system/useUserRole.ts:43-58 (roles = [] quando não há linha em user_roles), src/pages/ViewRouter.tsx:135 (único gate de view usa canAccess)`

**Como fica na prática.** Hoje: a pessoa entra e vê Chat, Teams, Email, Contatos, Catálogo, Telefonia, Tarefas, Conquistas, Dashboard e Configurações — dez itens, tudo clicável. Como deveria ser: com zero papéis, o menu nasce vazio e a área central mostra uma tela única — ícone de cadeado, título 'Seu acesso está sendo liberado', texto 'Sua conta foi criada, mas um administrador ainda não definiu seu cargo. Você será avisado quando o acesso for liberado.' e um botão 'Falar com o administrador' que abre o Teams. Nenhum item de menu, nenhuma conversa de cliente visível.

**Benefício.** Fecha a janela entre 'criei o usuário' e 'defini o cargo' em que a pessoa já vê dado de cliente, e dá ao funcionário uma explicação em vez de um menu pela metade.

**Implementação.** Em navigation.service.ts, trocar `if (!item.roles) return true` por `return userRoles.length > 0` (mantendo a regra atual para itens com `roles`/`permission`); no ViewRouter.tsx, antes do switch de conteúdo, tratar `roles.length === 0 && !rolesLoading` com um novo componente AguardandoLiberacaoView (espelhar o RestrictedView de ViewRouter.tsx:251). Atualizar src/services/__tests__/navigation.service.test.ts com o caso roles=[].

**Referência.** Nielsen — Heurística 1 (visibilidade do estado do sistema); princípio de menor privilégio (negar por omissão)

<a id="a291"></a>

#### 291. O banco recusa dar papel a quem tem e-mail de fora, e a tela libera tudo igual

`Quebrado hoje` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** Quando uma conta nova é criada, o banco tenta dar o cargo de atendente automaticamente — mas só se o e-mail for de um domínio da empresa. Para qualquer outro domínio ele registra uma recusa explícita no histórico de auditoria e não grava cargo nenhum. Ou seja: existe um caminho em que o próprio banco disse 'esta pessoa não deve receber papel' e, na tela, ela entra e recebe o menu de atendente completo. A decisão de segurança é tomada no banco e jogada no lixo pela interface.

**Como está hoje.** A rotina de criação de conta sai sem inserir linha em user_roles e registra a ação 'role_auto_provision_denied'; a tela, com lista de papéis vazia, libera as dez entradas do menu principal.

**Evidência.** `supabase/migrations/20261016220000_fix_domain_case_sensitivity.sql:37-50 (recusa por domínio, RETURN NEW sem inserir papel), supabase/migrations/20261016220000_fix_domain_case_sensitivity.sql:53-55 (insere 'agent' só no caminho permitido), src/services/navigation.service.ts:207 (libera por omissão), src/hooks/system/useUserRole.ts:43-58`

**Como fica na prática.** Hoje: um login criado com e-mail de fora da empresa (parceiro, convidado, SSO de outro domínio) não ganha cargo, aparece no histórico como 'papel recusado' — e ainda assim abre as conversas dos clientes. Como deveria ser: essa mesma conta cai na tela 'Seu acesso está sendo liberado' e o administrador recebe, na aba Identidades do Admin, a linha dela esperando liberação.

**Benefício.** A recusa que o banco já registra passa a valer na tela, fechando a porta de entrada mais concreta para dado de cliente.

**Implementação.** Nenhuma mudança no banco: a correção é o gate de papel vazio no front (navigation.service.ts:198-209 + ViewRouter). Opcionalmente, mostrar na tela de espera o motivo quando o último registro de auditoria da pessoa for 'role_auto_provision_denied'.

**Referência.** Princípio de menor privilégio; fail-closed

<a id="a292"></a>

#### 292. A lista de usuários do Admin mostra "Atendente" para quem não tem cargo nenhum

`Quebrado hoje` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** Na tela principal de usuários do Admin, quem não tem cargo definido aparece rotulado como 'Atendente'. O código assume 'atendente' como valor padrão quando não encontra cargo da pessoa. Então o dono olha a lista, vê todos com cargo e conclui que não há pendência — quando pode haver contas sem papel algum circulando no sistema.

**Como está hoje.** A montagem da lista troca a ausência de cargo pelo texto 'agent', e a tabela desenha o crachá 'Atendente' a partir desse valor.

**Evidência.** `src/components/admin/useAdminData.ts:259 (`role: (userRole?.role || 'agent') as AppRole`), src/components/admin/useAdminData.ts:220-222 (papéis lidos de user_roles), src/components/admin/AdminUsersTable.tsx:20 (roleLabelMap traduz 'agent' para 'Atendente'), src/components/admin/AdminUsersTable.tsx:94-104 (seletor e crachá usam user.role)`

**Como fica na prática.** Hoje: pessoa sem cargo = crachá cinza 'Atendente', indistinguível de um atendente de verdade. Como deveria ser: crachá vermelho 'Sem cargo' e o seletor de cargo aberto em branco com o texto 'Escolha o cargo', para o dono perceber a pendência na própria lista que ele já usa.

**Benefício.** O dono vê a pendência onde ele já olha, em vez de precisar abrir uma aba separada para descobrir que alguém entrou sem cargo.

**Implementação.** Em useAdminData.ts:259, preservar a ausência (`role: userRole?.role ?? null`) e tipar o campo como opcional; em AdminUsersTable.tsx:65 e 103-104, tratar o caso nulo com crachá destrutivo 'Sem cargo' e SelectValue com placeholder — hoje `roleIconMap[user.role]` com valor nulo devolveria componente inexistente.

**Referência.** Nielsen — Heurística 1 (visibilidade do estado do sistema)

<a id="a293"></a>

#### 293. A aba Identidades afirma que quem não tem papel "não tem permissão alguma" — e isso é falso

`Quebrado hoje` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** A aba Identidades do Admin conta quantas pessoas estão sem cargo e tranquiliza o dono com a frase: 'N pessoa(s) entram no sistema sem nenhum papel: não têm permissão alguma.' Na prática elas têm dez entradas de menu liberadas, incluindo as conversas de cliente, a base de contatos e o catálogo. O aviso que deveria alertar está, ao contrário, dando uma garantia errada.

**Como está hoje.** O texto é fixo e não reflete a regra de autorização, que libera por omissão os itens sem campo de papel.

**Evidência.** `src/components/admin/IdentidadesTab.tsx:105-110 (texto 'não têm permissão alguma'), src/services/navigation.service.ts:207 (libera por omissão), src/services/navigation.service.ts:56-66 e :139 (as 10 entradas sem papel)`

**Como fica na prática.** Hoje: '3 pessoa(s) entram no sistema sem nenhum papel: não têm permissão alguma.' Como deveria ser: '3 pessoa(s) entram no sistema sem cargo definido e hoje veem o atendimento como atendentes. Defina o cargo de cada uma.' — e, depois do gate do achado 1 estar no ar, 'e ficam na tela de espera até você definir o cargo'.

**Benefício.** O dono deixa de ser tranquilizado por um aviso errado e passa a tratar conta sem cargo como pendência de verdade.

**Implementação.** Reescrever o parágrafo de IdentidadesTab.tsx:105-110; atualizar a expectativa correspondente em src/components/admin/__tests__/IdentidadesTab.test.tsx.

**Referência.** Nielsen — Heurística 1 (visibilidade do estado do sistema)

<a id="a296"></a>

#### 296. Nenhum teste cobre a pessoa com lista de papéis vazia

`Não existe` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** A bateria de testes da navegação é detalhada para atendente, supervisor e administrador, e garante que um id de tela inventado é negado. Mas não existe um único teste para o caso 'pessoa logada sem cargo nenhum' — que é justamente o estado que hoje libera dez telas. Por isso a lacuna pôde existir por tanto tempo sem ninguém notar: nada no projeto afirma qual deveria ser o comportamento.

**Como está hoje.** O único uso de lista de papéis vazia nos testes é para provar que um id desconhecido é negado; todas as afirmações sobre o menu principal usam o papel de atendente.

**Evidência.** `src/services/__tests__/navigation.service.test.ts:52 (lista vazia só com id inexistente), src/services/__tests__/navigation.service.test.ts:55-58 (menu primário testado com ['agent']), src/services/__tests__/navigation.service.test.ts:142-143 (catálogo e dashboard liberados com ['agent'])`

**Como fica na prática.** Hoje: nenhum teste quebra se alguém sem cargo ganhar acesso ao Chat. Como deveria ser: um teste afirmando que, com lista de papéis vazia, todas as dez entradas do menu principal são negadas e o menu lateral nasce vazio — assim a regra fica travada e qualquer item novo sem papel declarado é pego na hora.

**Benefício.** Impede que a brecha volte na próxima entrada de menu criada sem campo de papel.

**Implementação.** Acrescentar a src/services/__tests__/navigation.service.test.ts um bloco percorrendo PRIMARY_IDS com canAccess(id, []) esperando false, e filterNavItems(primaryNav, []) esperando lista vazia — escrever junto com a mudança do achado 1, senão o teste nasce vermelho.

<a id="a294"></a>

#### 294. A tela que detecta "sem papel" não oferece nenhum botão para liberar o acesso

`Não existe` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** A aba Identidades é o único lugar que mostra, com crachá vermelho, quem está sem cargo. Mas ela é só leitura: a tabela tem Pessoa, Papéis, Permissões, Último acesso e Situação — nenhuma coluna de ação. Para resolver, o dono precisa sair dali, ir para outra aba, achar a mesma pessoa e trocar o cargo no seletor. O caminho entre 'descobri o problema' e 'resolvi' está quebrado.

**Como está hoje.** Tabela de 5 colunas sem coluna de ação; a troca de cargo existe apenas na tabela de usuários, por outra rota de dados.

**Evidência.** `src/components/admin/IdentidadesTab.tsx:133-141 (cabeçalho com 5 colunas, nenhuma de ação), src/components/admin/IdentidadesTab.tsx:163-172 (célula do crachá 'Sem papel' sem botão), src/components/admin/AdminUsersTable.tsx:94-95 (o seletor de cargo vive em outra aba), busca por 'Atribuir papel'/'definir papel' em src/components/ retornou vazia`

**Como fica na prática.** Hoje: o dono vê 'Sem papel' em vermelho e não tem o que clicar. Como deveria ser: na própria linha, um seletor 'Definir cargo' com Atendente / Supervisor / Administrador; ao escolher, a pessoa sai da contagem de pendências e a tabela recarrega — tudo sem trocar de aba.

**Benefício.** Transforma a aba de diagnóstico em aba de resolução: a janela de acesso indevido fecha em um clique, no lugar onde o problema aparece.

**Implementação.** Adicionar uma coluna de ação em IdentidadesTab.tsx (visível só para admin) reaproveitando a RPC `admin_set_role` já usada em src/components/admin/useAdminData.ts:316, e chamar `recarregar()` do useMatrizDeIdentidades no sucesso.

**Referência.** Nielsen — Heurística 7 (flexibilidade e eficiência de uso)

### Ganhar ou perder papel no meio da sessão acontece em silêncio: o menu encolhe/cresce sozinho e a tela aberta vira "Acesso restrito" sem dizer que o acesso mudou

<a id="a297"></a>

#### 297. Perda de papel no meio da sessão não gera nenhum aviso na tela

`Não existe` · **Impacto alto** · **Esforço Pequeno** · ONDA 1

**O que é.** Quando o nível de acesso da pessoa muda durante o expediente, o sistema percebe a mudança e reage por dentro (limpa o que havia sido carregado com o acesso antigo), mas não fala nada com quem está usando. O único registro da mudança é uma linha técnica que só aparece no console do navegador, invisível para o usuário. Na prática, a pessoa vê itens do menu desaparecerem e a tela trocar sem relação com nada que ela clicou. Sem uma frase explicando, a leitura natural é 'o sistema quebrou', e a próxima ação costuma ser recarregar a página várias vezes ou abrir um chamado.

**Como está hoje.** O ponto único que detecta a troca do conjunto de papéis chama apenas log.info e segue para a limpeza de cache; nenhum toast, banner ou aviso é disparado.

**Evidência.** `src/hooks/auth/useAuth.tsx:253 (log.info '[AUTH] Papéis do usuário mudaram; descartando resultados lidos com o acesso anterior'), src/hooks/auth/useAuth.tsx:254-256 (limpeza/reset das consultas), busca por aviso de troca de papel em src/ sem nenhum toast/banner correspondente`

**Como fica na prática.** No instante em que o acesso muda, um aviso fixo (toast do canto inferior, que já existe no app) diz: 'Seu nível de acesso foi atualizado agora. Alguns itens do menu mudaram.' com um botão 'Entendi' e, quando a pessoa perdeu acesso, um segundo botão 'Falar com o gestor' que abre o Chat de Equipe. O aviso fica visível por uns 10 segundos e não desaparece sozinho ao trocar de tela.

**Benefício.** A pessoa entende em uma frase por que a tela mudou; cai o volume de 'o sistema quebrou' e de recarregamentos inúteis.

**Implementação.** No mesmo efeito de src/hooks/auth/useAuth.tsx:242-258, comparar `anterior.assinatura` com `assinatura` para derivar ganho/perda (conjunto maior/menor) e disparar `toast` do sonner (já montado via src/App.tsx:63) com copy distinta para cada caso. Evitar disparo quando `!anterior` (primeira leitura da sessão).

**Referência.** Nielsen — Heurística 1: visibilidade do estado do sistema; WCAG 2.2 SC 4.1.3 (Status Messages)

<a id="a298"></a>

#### 298. A tela de bloqueio trata 'acabou de perder o acesso' igual a 'nunca teve', e não oferece caminho para pedir acesso

`Quebrado hoje` · **Impacto alto** · **Esforço Pequeno** · ONDA 1

**O que é.** Quem estava lendo um relatório e é rebaixado vê o conteúdo sumir e no lugar aparecer 'Acesso restrito — Seu perfil não tem permissão para acessar esta área', com um único botão 'Voltar ao Chat'. É a mesma tela que apareceria para alguém que digitou um endereço que nunca pôde abrir. Nada diz que o acesso mudou agora nem com quem falar. No Talk X o app já faz melhor: ali a tela de sem-permissão tem um botão para falar com o administrador — na tela genérica esse caminho não existe.

**Como está hoje.** O ViewRouter decide autorização apenas com papéis/permissões vigentes e cai em RestrictedView, sem saber se o acesso foi perdido durante a sessão; o RestrictedView tem só o botão 'Voltar ao Chat'. O caso Talk X tem tratamento próprio com 'Falar com o administrador'.

**Evidência.** `src/pages/ViewRouter.tsx:135 (authorized), src/pages/ViewRouter.tsx:141-152 (ramo não autorizado), src/pages/ViewRouter.tsx:250-267 (RestrictedView, só 'Voltar ao Chat'), src/pages/ViewRouter.tsx:142-150 (TalkXNoPermissionState com onContactAdmin)`

**Como fica na prática.** Quando o bloqueio vem de uma mudança ocorrida na sessão, a tela passa a dizer: 'Seu acesso a Relatórios foi removido há instantes. Seu nível de acesso agora é Atendente.' e mostra dois botões: 'Falar com o gestor' (abre o Chat de Equipe, igual ao Talk X) e 'Ir para o Chat'. Para quem nunca teve acesso, o texto atual continua, mas ganha o mesmo botão 'Falar com o gestor'.

**Benefício.** A pessoa sai do bloqueio sabendo o que aconteceu e com quem resolver, em vez de ficar presa achando que é defeito.

**Implementação.** Expor uma flag de 'troca recente de papel' (ex.: contexto/ref alimentado pelo efeito de useAuth.tsx:242-258, com janela de ~60s) e consumi-la no RestrictedView em src/pages/ViewRouter.tsx:250-267 para variar a copy; adicionar o botão que chama `onNavigateTo('team-chat')`, já disponível como prop (ViewRouter.tsx:148).

**Referência.** Nielsen — Heurística 9: ajudar a reconhecer, diagnosticar e recuperar-se de erros

<a id="a299"></a>

#### 299. Recurso de supervisor continua à vista depois do rebaixamento porque o perfil em memória não é relido

`Quebrado hoje` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** Parte do app decide o que mostrar olhando o nível gravado no cadastro do usuário, que o aplicativo carrega uma vez no login e guarda em memória. Essa cópia não é atualizada quando o papel muda no meio da sessão — só em um novo login ou recarregando a página. Resultado: um supervisor rebaixado continua vendo o painel de Sussurro dentro do atendimento, como se ainda fosse supervisor. A ação em si pode ser barrada pelo banco, mas o usuário tenta, e quem olha por cima do ombro vê um atendente com ferramenta de supervisor na tela.

**Como está hoje.** O painel de Sussurro decide por `profile?.role === 'admin' || 'supervisor'`; o objeto de perfil só é recarregado nos eventos de autenticação e no refreshProfile manual — o efeito que detecta a troca de papéis não o atualiza.

**Evidência.** `src/components/inbox/WhisperMode.tsx:311 (isSupervisor a partir de profile?.role), src/hooks/auth/useAuth.tsx:140 e src/hooks/auth/useAuth.tsx:184 (únicos pontos que chamam fetchProfile nos eventos de auth), src/hooks/auth/useAuth.tsx:242-258 (efeito da troca de papel não chama fetchProfile)`

**Como fica na prática.** No momento em que o papel muda, o cadastro do usuário é relido junto: o painel de Sussurro desaparece na hora para quem foi rebaixado e aparece para quem foi promovido, sem precisar recarregar a página.

**Benefício.** O que a tela mostra passa a bater com o acesso real; menos tentativa de ação negada e menos confusão sobre quem pode o quê.

**Implementação.** No efeito de src/hooks/auth/useAuth.tsx:242-258, após a limpeza de cache, chamar o mesmo caminho de `refreshProfile`/`fetchProfile(identidadeRef.current)`; alternativamente migrar a decisão de WhisperMode.tsx:311 para `useUserRole()` (fonte real em user_roles), que já é reativa.

<a id="a302"></a>

#### 302. O conteúdo da tela recarrega do zero na troca de papel, sem dizer por quê

`Quebrado hoje` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** Como parte da reação à mudança de acesso, tudo que havia sido carregado com o acesso antigo é descartado. Para quem está em uma tela que continuou permitida, o efeito visível é a tela piscar e voltar a carregar sozinha, do zero, no meio do trabalho — filtros refeitos, lista rolada de volta ao topo. Como nada é dito, parece queda de internet ou travamento.

**Como está hoje.** A troca de papel remove as consultas inativas e reseta as ativas (exceto papéis e boot); o ViewRouter volta a mostrar o carregando enquanto papéis/permissões são relidos, sem mensagem alguma.

**Evidência.** `src/hooks/auth/useAuth.tsx:254-255 (removeQueries/resetQueries), src/hooks/auth/useAuth.tsx:51-55 (só papéis e boot sobrevivem), src/pages/ViewRouter.tsx:120 e src/pages/ViewRouter.tsx:138-140 (accessLoading mostra o fallback de carregamento)`

**Como fica na prática.** Durante essa recarga, uma faixa discreta no topo da área de conteúdo diz 'Atualizando a tela com seu novo nível de acesso…' e desaparece quando os dados chegam; o aviso aparece só nesse caso, não em recargas normais.

**Benefício.** A recarga inesperada ganha uma causa visível; a pessoa espera 2 segundos em vez de recarregar a página e perder o que estava fazendo.

**Implementação.** Sinalizar a troca em um estado compartilhado no gatilho de src/hooks/auth/useAuth.tsx:242-258 e exibi-lo no ViewRouter junto do fallback (src/pages/ViewRouter.tsx:138-140), reaproveitando o padrão de faixa já usado nos banners de src/pages/Index.tsx:25-26.

<a id="a303"></a>

#### 303. Nas rotas de administração o rebaixado cai em 'Acesso negado' com o endereço técnico e nenhuma pista do que mudou

`Inconsistência` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** Além das telas internas do painel, existem endereços próprios (gestão de papéis, por exemplo). Quem está nessas páginas e é rebaixado é levado, sem aviso, para a tela 'Acesso negado', que mostra 'Você não tem permissão para acessar esta área' e o endereço tentado em letra de código. Para um usuário de negócio isso é ruído: não diz que o acesso mudou agora, não diz qual é o nível atual e não oferece a quem recorrer — e é exatamente a mesma tela de quem tentou um endereço indevido.

**Como está hoje.** A rota é reavaliada em tempo real e redireciona para /access-denied; a tela de destino mostra texto genérico e a rota em <code>, com os botões Voltar e Ir para o início.

**Evidência.** `src/components/auth/ProtectedRoute.tsx:268-275 (redireciona para /access-denied), src/routes/AppRoutes.tsx:148 e src/routes/AppRoutes.tsx:164 (rotas com requiredRoles admin/supervisor), src/pages/AccessDenied.tsx:63-77 (título, texto genérico e rota em código)`

**Como fica na prática.** A tela passa a dizer, quando o bloqueio vem de mudança na sessão: 'Seu nível de acesso mudou e esta área não está mais disponível para você.' com 'Falar com o gestor' ao lado de 'Ir para o início'; o endereço técnico fica atrás de um 'Detalhes' recolhido, útil para suporte e fora do caminho de quem só quer sair.

**Benefício.** Quem é rebaixado entende o que aconteceu e tem saída clara, sem precisar decifrar endereço técnico nem abrir chamado.

**Implementação.** Passar o motivo no `state` do Navigate em src/components/auth/ProtectedRoute.tsx:274 (ex.: { from, motivo: 'papel_alterado' }) e ler em src/pages/AccessDenied.tsx:23-25 para variar título/texto e recolher a rota em um <details>.

**Referência.** Nielsen — Heurística 2: correspondência com o mundo real (linguagem do usuário)

<a id="a300"></a>

#### 300. Promoção também é silenciosa: as telas novas aparecem no menu sem ninguém dizer

`Não existe` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** No sentido inverso o problema é de produtividade: quem é promovido a supervisor passa a ter acesso a telas novas, mas não recebe nenhuma indicação. O menu simplesmente fica maior. Se a pessoa não estiver olhando a barra lateral naquele segundo — e normalmente está dentro de uma conversa — ela continua achando que não tem acesso e espera alguém avisar por WhatsApp ou no chat interno.

**Como está hoje.** O menu é recalculado a partir dos papéis/permissões vigentes e re-renderiza com os itens novos; não há destaque, contagem nem aviso de que algo foi liberado.

**Evidência.** `src/components/layout/Sidebar.tsx:52 (roles/permissions), src/components/layout/Sidebar.tsx:59-62 e src/components/layout/Sidebar.tsx:73-79 (filtro do menu por papel/permissão), src/hooks/auth/useAuth.tsx:253 (único sinal da mudança é log técnico)`

**Como fica na prática.** Ao ganhar papel, o aviso diz 'Seu acesso foi ampliado: 4 áreas novas liberadas' com o link 'Ver o que foi liberado', que abre a lista (Relatórios, SLA, Admin, Gestão IA); por alguns minutos esses itens aparecem no menu com um ponto 'Novo' que sai no primeiro clique.

**Benefício.** A promoção vira ganho de produtividade no mesmo dia, em vez de depender de alguém avisar por fora do sistema.

**Implementação.** Derivar os ids liberados comparando `NavigationService.filterNavItems` antes/depois da troca (src/services/navigation.service.ts:198-209) no mesmo gatilho de useAuth.tsx:242-258; marcar os ids novos em estado efêmero consumido por src/components/layout/Sidebar.tsx:59-98.

<a id="a301"></a>

#### 301. Voltar (botão, Alt+← e Esc) continua apontando para telas que a pessoa acabou de perder

`Quebrado hoje` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** O app guarda a sequência de telas visitadas para o Voltar funcionar dentro do painel. Essa lista não é revista quando o acesso muda: as telas perdidas continuam nela. A pessoa aperta Voltar (ou Esc, que faz o mesmo) esperando retornar ao que estava vendo e cai de novo na tela de bloqueio. Como o atalho não dá sinal de que não vai dar em nada, ela pode bater nesse muro várias vezes, inclusive apertando Voltar repetidamente até sair de tudo.

**Como está hoje.** A pilha de views e o canGoBack/breadcrumb são calculados apenas pelas posições do histórico, sem nenhuma consulta a papéis ou permissões; nada é removido ou marcado na troca de papel.

**Evidência.** `src/hooks/system/useNavigationHistory.ts:402-415 (goBack só olha índice), src/hooks/system/useNavigationHistory.ts:430-431 (canGoBack/canGoForward por índice), src/hooks/system/useNavigationHistory.ts:433-444 (breadcrumb por entradas), src/hooks/ui/useKeyboardNavigation.ts:21-31 (Alt+← e Esc chamam goBack), src/components/layout/SidebarBackButton.tsx:16-21 (só depende de canGoBack)`

**Como fica na prática.** Ao mudar o acesso, as telas que a pessoa não pode mais abrir saem da trilha do Voltar: o botão passa a levar direto à última tela permitida (ou fica desabilitado se não houver nenhuma), e o caminho de migalhas no topo deixa de citar a tela perdida.

**Benefício.** O Voltar volta a ser confiável: nunca devolve a pessoa para uma parede, e ela não perde o fio do que estava fazendo.

**Implementação.** Expor um filtro no retorno de useNavigationHistory (ou um `pruneEntries(predicate)`) e chamá-lo quando `roles`/`permissions` de useUserRole mudarem, usando `NavigationService.canAccess` (src/services/navigation.service.ts:198) como predicado; ligar em src/pages/Index.tsx:37, onde o hook é consumido.

**Referência.** Nielsen — Heurística 3: controle e liberdade do usuário

<a id="a304"></a>

#### 304. A mudança de papel pode levar minutos para chegar — ou não chegar — em quem não sai da tela

`Não existe` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** O app só vai checar o nível de acesso novo quando a janela do navegador volta a receber foco, e mesmo aí só se a última leitura tiver mais de cinco minutos. Não existe aviso vindo do servidor em tempo real para esse dado. Quem fica a tarde toda dentro do atendimento, sem trocar de janela, pode seguir com o acesso antigo por muito tempo: o rebaixado continua enxergando telas que já não deveria, e o promovido continua sem as novas. É também por isso que a mudança, quando finalmente chega, parece brotar do nada — vem junto com um simples clique de volta na janela.

**Como está hoje.** A leitura dos papéis tem validade de 5 minutos e refetch ao voltar o foco da janela; não há assinatura em tempo real da tabela de papéis (a busca por realtime nessa tabela não retorna nenhum ponto).

**Evidência.** `src/hooks/system/useUserRole.ts:53 (staleTime de 5 min), src/hooks/system/useUserRole.ts:54-57 (refetchOnWindowFocus: true como único gatilho), busca por postgres_changes/channel sobre 'user_roles' em src/ sem resultado (único uso direto da tabela é leitura pontual em src/hooks/calls/useCallChannels.ts:262)`

**Como fica na prática.** O acesso passa a mudar na hora: ao alterar o papel, a pessoa recebe o aviso e o menu se ajusta em segundos, mesmo com a janela aberta na mesma conversa — sem depender de ela clicar fora e voltar.

**Benefício.** Rebaixamento tem efeito imediato (risco de acesso indevido cai) e promoção vale no mesmo minuto, sem ninguém pedir para recarregar.

**Implementação.** Assinar em realtime as linhas da tabela de papéis do próprio usuário (padrão de canal já usado em src/hooks/crm/useAgentPresence.ts) e invalidar `userRolesQueryKey(user.id)` no evento; alternativa mais barata: reduzir o staleTime em src/hooks/system/useUserRole.ts:53 e acrescentar `refetchInterval` moderado.

### Atalhos de teclado não respeitam papel: Alt+N leva o atendente direto para Campanhas, que o papel dele nega — e esse atalho não é anunciado em lugar nenhum

<a id="a305"></a>

#### 305. Alt+N joga o atendente numa tela de "sem permissão" porque o atalho não consulta o papel

`Quebrado hoje` · **Impacto alto** · **Esforço Pequeno** · ONDA 1

**O que é.** O teclado tem 10 atalhos de navegação (Alt + uma letra) que trocam a tela do sistema. Essa lista é fixa: a tecla é lida e a tela é trocada sem perguntar se o usuário tem direito àquela tela. Uma dessas teclas, Alt+N, aponta para Campanhas (Talk X), que é tela de supervisor/admin. Um atendente que tecle Alt+N por engano sai da conversa que estava atendendo e cai numa tela de bloqueio. Menu lateral, busca Ctrl+K e menu do celular já fazem a checagem de papel antes de oferecer qualquer tela; só o atalho de teclado ficou de fora.

**Como está hoje.** O mapa de teclas tem `KeyN: 'talkx'` e o handler navega direto, sem nenhuma consulta a papel ou permissão; a casca liga o atalho diretamente à troca de tela. Campanhas é restrito a admin/supervisor, e o roteador de telas nega e desenha a tela de bloqueio do Talk X.

**Evidência.** `src/hooks/ui/useNavShortcuts.ts:24 (KeyN → 'talkx'), src/hooks/ui/useNavShortcuts.ts:31-48 (handler sem checagem de papel), src/components/layout/AppShell.tsx:73 (useNavShortcuts(handleViewChange)), src/services/navigation.service.ts:86 (talkx com roles STAFF_ROLES), src/pages/ViewRouter.tsx:135 e 142-150 (nega e renderiza TalkXNoPermissionState)`

**Como fica na prática.** Atendente digitando uma resposta no WhatsApp erra a tecla e faz Alt+N. Hoje: a conversa desaparece da tela e aparece "Você não tem permissão para acessar Campanhas". Como deveria ser: nada acontece na tela (a conversa continua ali) e, no máximo, um aviso discreto no canto: "Campanhas não está disponível para o seu perfil".

**Benefício.** O atendente não perde mais o contexto do atendimento por um erro de digitação, e o teclado passa a obedecer às mesmas regras de acesso que o menu.

**Implementação.** Passar o gate para o hook: `useNavShortcuts(handleViewChange, { podeAcessar })` em src/components/layout/AppShell.tsx:73, onde `podeAcessar = (id) => NavigationService.canAccess(id, roles, permissions)` com `useUserRole()`; em src/hooks/ui/useNavShortcuts.ts:39-43, após resolver o viewId, abortar (sem preventDefault) quando negado — mesma função já usada por ViewRouter.tsx:135 e MobileDrawerMenu.tsx:127.

**Referência.** Nielsen — heurística 5 (prevenção de erro): impedir a ação inválida é melhor que exibir a mensagem de erro

<a id="a310"></a>

#### 310. Quem cai na tela de bloqueio de Campanhas não tem como voltar para onde estava

`Quebrado hoje` · **Impacto alto** · **Esforço Pequeno** · ONDA 1

**O que é.** Depois do Alt+N acidental, a tela de bloqueio do Talk X oferece um único botão: "Falar com o administrador", que leva o atendente ao chat interno (Teams) — ou seja, para uma terceira tela, mais longe ainda do atendimento que ele abandonou. A tela genérica de acesso restrito tem o mesmo defeito: o botão leva sempre ao Chat, nunca de volta à tela anterior, mesmo havendo histórico de navegação disponível.

**Como está hoje.** Na negação de Campanhas o roteador passa como única ação uma navegação para 'team-chat'; o componente de bloqueio não desenha botão de voltar. Na negação genérica o botão chama 'inbox' fixo, ignorando o histórico próprio de views.

**Evidência.** `src/pages/ViewRouter.tsx:146-150 (onContactAdmin → onNavigateTo('team-chat')), src/components/talkx/kit/states.tsx:223-240 (TalkXNoPermissionState sem ação de voltar), src/pages/ViewRouter.tsx:262-267 (RestrictedView com "Voltar ao Chat" fixo para 'inbox'), src/hooks/system/useNavigationHistory.ts (histórico de views com goBack existe e é consumido em src/pages/Index.tsx:37)`

**Como fica na prática.** Atendente estava na conversa de um cliente, erra Alt+N, e a única saída oferecida é ir para o Teams. Como deveria ser: botão "Voltar" como ação principal (retornando à conversa anterior) e "Falar com o administrador" como ação secundária.

**Benefício.** Erro de digitação deixa de custar o contexto do atendimento: uma tecla e o atendente volta à conversa.

**Implementação.** Expor `onGoBack`/`canGoBack` (já recebidos em ViewRouter.tsx:21-24) para os dois estados de bloqueio: adicionar uma ação de voltar em TalkXNoPermissionState (states.tsx:223-240) e trocar o destino fixo de RestrictedView (ViewRouter.tsx:263) por `canGoBack ? onGoBack() : onNavigateTo('inbox')`.

**Referência.** Nielsen — heurística 3 (controle e liberdade do usuário): sempre ofereça a saída de emergência para o estado anterior

<a id="a306"></a>

#### 306. Alt+N existe, funciona, e não é anunciado em nenhum lugar do produto

`Não existe` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** A etiqueta de atalho (ex.: "Alt+C") só é desenhada ao lado dos 10 itens do topo do menu. Campanhas fica num grupo mais abaixo e não declara atalho nenhum, então a tecla Alt+N não aparece no menu, nem na busca, nem no painel de ajuda. Resultado: ninguém descobre o atalho de propósito — só tropeça nele por acidente. É o pior dos dois mundos: invisível para quem poderia usar (supervisor) e ativo para quem não pode (atendente).

**Como está hoje.** A etiqueta `kbd` da barra lateral só é renderizada quando o item traz o campo `shortcut`; apenas as entradas do menu primário trazem esse campo. A entrada Campanhas não tem `shortcut`, embora a tecla esteja no mapa.

**Evidência.** `src/services/navigation.service.ts:86 (entrada talkx sem campo shortcut), src/services/navigation.service.ts:56-66 (só a nav primária declara shortcut), src/components/layout/SidebarNavItem.tsx:102-111 e 138-142 (kbd só se item.shortcut existir), src/hooks/ui/useNavShortcuts.ts:24 (a tecla existe)`

**Como fica na prática.** Supervisor que usa Campanhas todo dia nunca vê que existe Alt+N; continua indo com três cliques pelo menu. Como deveria ser: ao passar o mouse em "Campanhas" no menu, aparece "Alt+N" ao lado do nome, igual ao que já acontece com Chat (Alt+C) e Tarefas (Alt+K).

**Benefício.** Quem pode usar o módulo descobre o caminho rápido; quem não pode deixa de ser surpreendido por uma tecla fantasma.

**Implementação.** Duas opções, ambas pequenas: (a) adicionar `shortcut: 'Alt+N'` à entrada talkx em src/services/navigation.service.ts:86 — o kbd da sidebar passa a aparecer sozinho via SidebarNavItem.tsx:102; (b) se a decisão for que Campanhas não merece atalho, remover `KeyN: 'talkx'` de src/hooks/ui/useNavShortcuts.ts:24. A regra sadia é: tecla no mapa ⇔ `shortcut` declarado na entrada.

**Referência.** Apple HIG / Nielsen — heurística 6 (reconhecimento em vez de memorização): atalhos devem ser visíveis no próprio controle

<a id="a308"></a>

#### 308. O painel de ajuda anuncia três atalhos (G H, G I, G S) que não existem no sistema

`Quebrado hoje` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** No mesmo painel de ajuda há três linhas prometendo "G depois H para ir à Home", "G I para o Inbox" e "G S para Configurações". Nenhuma dessas sequências é tratada por código algum — o produto não tem atalhos em duas teclas. O usuário segue a instrução da própria tela e nada acontece. É o espelho do problema do Alt+N: ali uma tecla real não é anunciada, aqui um anúncio não tem tecla real.

**Como está hoje.** As três linhas são texto fixo no componente do painel; não há nenhum tratador de sequência de teclas no app (nenhum registro de "chord"/sequência nos hooks de teclado).

**Evidência.** `src/components/keyboard/KeyboardShortcutsDialog.tsx:59-61 (as três linhas), src/hooks/shortcuts/defaultShortcuts.ts:11-64 (nenhuma sequência de duas teclas registrada), src/hooks/ui/useGlobalKeyboardShortcuts.ts:140-175 (handler casa uma tecla + modificadores, não sequência); busca por chord/keySequence em src/hooks e src/components não retornou tratador algum. A mesma promessa falsa aparece em src/components/ui/command-palette-data.tsx:29-36 (shortcut ['g','i'] etc. desenhado na paleta)`

**Como fica na prática.** Usuário lê "G I — Ir para Inbox", aperta G e depois I e segue na mesma tela, achando que o sistema travou. Como deveria ser: ou as linhas somem do painel, ou passam a mostrar os atalhos que de fato existem (Alt+C para Chat, Alt+R para Dashboard, Alt+G para Configurações).

**Benefício.** A ajuda de atalhos passa a ser confiável; hoje ela ensina errado em metade da seção de navegação.

**Implementação.** Caminho de diff mínimo: trocar as três linhas de KeyboardShortcutsDialog.tsx:59-61 pelos Alt+letra reais do mapa de useNavShortcuts.ts:5-29, e limpar os campos `shortcut: ['g', …]` de command-palette-data.tsx:29-36. O projeto já tem o precedente dessa limpeza em defaultShortcuts.ts:66-109 (SHORTCUTS_SOMENTE_INFORMATIVOS: atalho sem dono não é anunciado).

**Referência.** Nielsen — heurística 2 (correspondência entre o sistema e o mundo real): a interface não deve prometer comportamento inexistente

<a id="a311"></a>

#### 311. O atalho de navegação dispara com diálogo aberto e troca a tela por baixo do modal

`Quebrado hoje` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** A trava do atalho só olha se o cursor está num campo de texto. Se o usuário estiver com uma janela de diálogo aberta (transferir conversa, nova tarefa, confirmação) e tocar Alt+alguma letra, o sistema troca a tela de fundo com o diálogo ainda aberto — o modal passa a flutuar sobre uma tela que não é mais a dele. O outro hook de navegação por teclado do próprio projeto já sabe checar diálogo aberto; este não.

**Como está hoje.** O handler só retorna cedo para INPUT, TEXTAREA e campos editáveis; não verifica se existe diálogo aberto. O hook de voltar/avançar faz essa verificação antes de agir.

**Evidência.** `src/hooks/ui/useNavShortcuts.ts:34-40 (guarda só de input), src/hooks/ui/useKeyboardNavigation.ts:27-31 (checa document.querySelector('[data-state="open"][role="dialog"]') antes de voltar)`

**Como fica na prática.** Supervisor abre "Transferir conversa", tecla Alt+R sem pensar e fica com o diálogo de transferência por cima do Dashboard; confirmar dali gera uma ação sobre um contexto que não está mais na tela. Como deveria ser: com diálogo aberto a tecla não navega (ou fecha o diálogo antes de navegar).

**Benefício.** Evita ações confirmadas sobre o contexto errado — risco real quando o diálogo transfere conversa ou dispara campanha.

**Implementação.** Replicar a verificação de src/hooks/ui/useKeyboardNavigation.ts:28 dentro do handler de src/hooks/ui/useNavShortcuts.ts:36-40, retornando antes do preventDefault quando houver `[data-state="open"][role="dialog"]` no documento.

**Referência.** WCAG 2.2 SC 2.1.2 / padrão de modal: o foco e os comandos ficam contidos no diálogo enquanto ele está aberto

<a id="a312"></a>

#### 312. Nada no projeto impede que o mapa de atalhos volte a apontar para uma tela restrita

`Não existe` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** O teste que existe para os atalhos verifica apenas três coisas pontuais (Alt+K leva a Tarefas, Alt+P não leva a nada, Alt+A e Alt+Q funcionam). Não há nenhuma verificação de que as teclas do mapa levem só a telas abertas a todos os perfis — foi exatamente por essa fenda que Alt+N/Campanhas entrou. Mesmo depois de corrigido, nada impede que a próxima tecla adicionada aponte para outra tela de supervisor. Também falta a verificação inversa: tecla no mapa deve ter anúncio no menu, e anúncio no menu deve ter tecla no mapa.

**Como está hoje.** O arquivo de teste do hook cobre Alt+K, Alt+P, Alt+A e Alt+Q; nenhum caso envolve papel de usuário ou a consistência entre mapa e anúncio.

**Evidência.** `src/hooks/ui/__tests__/useNavShortcuts.test.tsx:32-60 (Alt+K/Alt+P) e 77-108 (Alt+A/Alt+Q); busca por papel/role/canAccess nesse arquivo não retorna nada, e o hook não recebe papel algum (src/hooks/ui/useNavShortcuts.ts:31)`

**Como fica na prática.** Daqui a dois meses alguém adiciona Alt+S para "Supervisão" (tela de supervisor) e o atendente volta a ser jogado na tela de bloqueio — sem nenhum alerta durante o desenvolvimento. Como deveria ser: a verificação automática falha no ato, apontando a tecla culpada.

**Benefício.** A correção não regride: o problema volta a ser pego antes de chegar ao atendente.

**Implementação.** Acrescentar em src/hooks/ui/__tests__/useNavShortcuts.test.tsx um caso que percorre o mapa exportado de useNavShortcuts.ts:5-29 e exige `NavigationService.canAccess(id, ['agent'])` true para todos (ou, com o gate do achado 1 aplicado, exige que a tecla negada não navegue), mais um caso de ida-e-volta mapa ⇔ campo `shortcut` da nav (navigation.service.ts:56-66), com a exceção já documentada de Alt+T.

<a id="a307"></a>

#### 307. O painel de ajuda de atalhos não lista nenhum dos 10 atalhos de navegação Alt+letra

`Não existe` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** Existe um painel "Atalhos de teclado" que o usuário abre para aprender as teclas. Ele mostra atalhos de chat, ações e seleção, mas nenhum dos 10 Alt+letra que trocam de tela — justamente os mais úteis no dia a dia. Então o produto tem dois conjuntos de atalhos e o painel só conhece um deles.

**Como está hoje.** O painel monta a lista a partir do registro de atalhos editáveis (que não contém nenhum Alt+letra de navegação) mais seis linhas fixas escritas no próprio componente.

**Evidência.** `src/components/keyboard/KeyboardShortcutsDialog.tsx:19 e 137 (lista vem de listarAtalhosEditaveis(DEFAULT_SHORTCUTS)), src/hooks/shortcuts/defaultShortcuts.ts:11-64 (nenhuma entrada Alt+letra de navegação de módulo), src/components/keyboard/KeyboardShortcutsDialog.tsx:55-62 (as seis linhas fixas)`

**Como fica na prática.** Usuário aperta "?" para ver os atalhos, procura como ir rápido para Contatos e não encontra nada — embora Alt+O faça exatamente isso. Como deveria ser: uma seção "Ir para o módulo" no painel, listando só os módulos que o perfil daquele usuário alcança, cada um com a sua tecla.

**Benefício.** Os atalhos deixam de ser folclore interno e passam a ser descobertos, o que acelera o trabalho de quem atende em volume.

**Implementação.** Exportar o mapa de src/hooks/ui/useNavShortcuts.ts:5-29 e, em src/components/keyboard/KeyboardShortcutsDialog.tsx, gerar a seção cruzando o mapa com `NavigationService.getViewLabel` e filtrando por `NavigationService.canAccess(id, roles, permissions)` (useUserRole) — mesmo filtro de CommandPalette.tsx:47.

**Referência.** Material Design — keyboard shortcuts devem ter um local único e descobrível de consulta

<a id="a309"></a>

#### 309. A busca Ctrl+K lista os módulos mas nunca mostra a tecla de atalho, mesmo sabendo desenhá-la

`Melhoria` · **Impacto baixo** · **Esforço Pequeno** · ONDA 4

**O que é.** A busca global (Ctrl+K) é onde o usuário procura módulos pelo nome — é o momento perfeito para ensinar o atalho correspondente ("Contatos … Alt+O"). A paleta já sabe desenhar a tecla ao lado do resultado, e já filtra por papel, mas os itens de módulo são montados sem o campo da tecla.

**Como está hoje.** Os itens de módulo da paleta são gerados a partir do menu filtrado por papel/permissão, porém sem preencher o campo `shortcut`; o componente da paleta só desenha a tecla quando esse campo vem preenchido.

**Evidência.** `src/hooks/integrations/useModuleCommandItems.ts:46 (filtra por papel) e 50-60 (monta o item sem shortcut), src/components/ui/command-palette-data.tsx:16 (o campo shortcut existe no tipo), src/components/ui/command-palette.tsx:317 e 348 (a paleta renderiza kbd quando o campo existe)`

**Como fica na prática.** Usuário abre Ctrl+K, digita "cont", vê "Contatos — Ir para o módulo" e nada mais. Como deveria ser: a mesma linha com um "Alt+O" discreto na borda direita — na terceira vez ele já usa a tecla e deixa de abrir a busca.

**Benefício.** Ensina os atalhos no fluxo natural de uso, sem ninguém precisar abrir documentação.

**Implementação.** Em src/hooks/integrations/useModuleCommandItems.ts:50-60, preencher `shortcut: item.shortcut?.split('+')` a partir do metadata da nav (navigation.service.ts:56-66). Nenhuma mudança no componente da paleta.

**Referência.** Material Design — progressive disclosure de atalhos dentro do command palette

### Falha ao ler papel/permissão vira "Acesso restrito" em todas as 56 telas (e encurta o menu) — nenhum achado trata erro de leitura como erro

<a id="a313"></a>

#### 313. Falha ao ler o papel do usuário é exibida como "Acesso restrito" em qualquer das 56 telas

`Quebrado hoje` · **Impacto alto** · **Esforço Pequeno** · ONDA 1

**O que é.** Quando a consulta que descobre o papel da pessoa (atendente, supervisor, admin) não responde — rede oscilando, banco lento, sessão recém-expirada, regra de segurança negando —, o sistema não diz que houve uma falha. Ele conclui que a pessoa não tem papel nenhum e mostra, na tela que ela abriu, a frase "Seu perfil não tem permissão para acessar esta área". O mesmo acontece em qualquer das 56 telas internas: dashboard, relatórios, campanhas, admin, filas. O resultado prático é que uma falha momentânea é lida pelo usuário como perda definitiva de acesso, e ele liga para o suporte. O próprio sistema já sabe diferenciar as duas situações e deixa isso escrito em comentário no código, e a camada das rotas de URL já usa esse sinal — a casca das 56 telas simplesmente não o lê.

**Como está hoje.** O componente que decide o que renderizar pega do hook de papéis apenas papéis, permissões e "está carregando", e descarta os dois sinais de erro que o hook publica (rolesLoadError e permissionsLoadError). Com erro, a lista de papéis chega vazia e "carregando" vira falso, então a autorização reprova e a tela de bloqueio aparece.

**Evidência.** `src/pages/ViewRouter.tsx:119-120 (destrutura só roles/permissions/loading/permissionsLoading), src/pages/ViewRouter.tsx:135 (authorized = !accessLoading && canAccess(...)), src/pages/ViewRouter.tsx:138-152 (loading -> skeleton; !authorized -> RestrictedView), src/hooks/system/useUserRole.ts:130-140 (hook expõe rolesLoadError, bootstrapError e permissionsLoadError), src/hooks/system/useUserRole.ts:11-17 (comentário: "nao deu para ler" nao e a mesma coisa que "nao tem permissao"), src/components/auth/ProtectedRoute.tsx:142 e 251-265 (tratamento correto já existente na camada de rotas)`

**Como fica na prática.** Um supervisor abre Relatórios num Wi-Fi ruim. Em vez do cadeado dizendo que ele não tem permissão, ele deveria ver: título "Não conseguimos verificar seu acesso", texto "Isso é uma falha temporária de leitura, não uma restrição do seu perfil", um botão "Tentar de novo" e, embaixo, "Voltar ao Chat". Visualmente no mesmo lugar e tamanho da tela de bloqueio atual, mas com ícone de alerta (laranja) em vez do cadeado vermelho.

**Benefício.** Deixa de gerar chamado de suporte por falso "perdi o acesso" e a pessoa resolve sozinha com um clique. Também evita que supervisor/admin achem que o papel foi removido do seu usuário.

**Implementação.** Em src/pages/ViewRouter.tsx: incluir rolesLoadError, permissionsLoadError (e opcionalmente bootstrapError) na desestruturação do useUserRole; criar um ramo antes do !authorized que renderize um novo estado (ex.: AccessCheckFailedView) espelhando o texto e o botão de ProtectedRoute.tsx:251-265 / AIProvidersManager.tsx:28-43. Nenhuma mudança no hook nem no NavigationService.

**Referência.** Nielsen — Heurística 9 (ajudar o usuário a reconhecer, diagnosticar e recuperar-se de erros)

<a id="a314"></a>

#### 314. A tela "Acesso restrito" não oferece "Tentar de novo" — só "Voltar ao Chat"

`Não existe` · **Impacto alto** · **Esforço Pequeno** · ONDA 1

**O que é.** A tela de bloqueio das 56 views tem uma única saída: um botão que leva de volta ao Chat. Não existe nenhuma forma de tentar a verificação de novo sem recarregar a página inteira pelo navegador. Como essa mesma tela também aparece quando a verificação apenas falhou (achado anterior), a pessoa fica sem a ação que resolveria o caso: repetir a leitura. O padrão certo já existe no produto em dois lugares — na camada de rotas de URL e na tela de provedores de IA —, mas não foi trazido para a casca das views.

**Como está hoje.** A tela de bloqueio renderiza ícone de escudo, o título "Acesso restrito", o texto "Seu perfil não tem permissão para acessar esta área" e um único botão "Voltar ao Chat" que navega para o Chat. Não há botão de nova tentativa nem menção a contatar o administrador.

**Evidência.** `src/pages/ViewRouter.tsx:251-270 (RestrictedView completo: um único botão, destino fixo 'inbox'), src/components/auth/ProtectedRoute.tsx:251-265 (tela equivalente COM "Tentar Novamente"), src/components/settings/AIProvidersManager.tsx:28-43 (mesmo padrão com botão "Tentar de novo")`

**Como fica na prática.** Na tela de bloqueio, abaixo do texto, dois botões lado a lado: "Tentar de novo" (primário) e "Voltar ao Chat" (secundário). Quando for realmente falta de permissão, o primário vira "Falar com o administrador" e abre o Teams — igual ao que a tela de Campanhas já faz hoje.

**Benefício.** Transforma uma tela sem saída em uma tela com conserto imediato e com caminho claro para pedir acesso, reduzindo abandono e contato com suporte.

**Implementação.** src/pages/ViewRouter.tsx: dar ao RestrictedView uma prop de ação (onRetry) e, no caso de falta real de permissão, uma ação de contato ao admin via onNavigateTo('team-chat') — mesmo recurso usado em ViewRouter.tsx:147-149 para o Talk X.

**Referência.** Nielsen — Heurística 3 (controle e liberdade do usuário)

<a id="a315"></a>

#### 315. Quando a leitura falha, o menu lateral aparece encurtado sem nenhum aviso

`Quebrado hoje` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** O menu lateral monta seus itens filtrando por papel e permissão. Ele não consulta nem o "está carregando" nem o sinal de erro: com a leitura falhando, os papéis chegam vazios e todos os grupos de supervisor/admin (Operação, Gestão, Avançado) simplesmente desaparecem da barra, sem qualquer indicação de que faltou informação. O supervisor vê um produto menor do que o dele e conclui que foi rebaixado. Vale notar que o encurtamento vem da falha de papéis; a falha das permissões nomeadas afeta hoje um item só (Multiplix), que é o único com permissão nomeada.

**Como está hoje.** O menu lê apenas papéis e permissões do hook e filtra a navegação primária, os grupos e os favoritos com esses dois valores; grupos que ficam sem itens são removidos da tela. Não há skeleton durante o carregamento nem faixa de aviso em caso de erro.

**Evidência.** `src/components/layout/Sidebar.tsx:52 (const { roles, permissions } = useUserRole() — sem loading nem erro), src/components/layout/Sidebar.tsx:59-78 (filterNavItems na nav primária e nos grupos; .filter(group => group.items.length > 0)), src/components/layout/Sidebar.tsx:92-97 (favoritos filtrados por canAccess), src/components/layout/Sidebar.tsx:122-164 (render direto dos itens filtrados, sem estado de carregando/erro), src/services/navigation.service.ts:170-176 (filterNavItems), src/services/navigation.service.ts:60 (único item com permissão nomeada: Multiplix)`

**Como fica na prática.** Durante o carregamento, o menu mostra 6 a 8 retângulos cinza no lugar dos itens em vez de uma lista curta que depois pula de tamanho. Se a leitura falhar, aparece no topo da barra uma faixa discreta: "Menu incompleto — não conseguimos verificar seu acesso" com um link "Tentar de novo".

**Benefício.** O supervisor para de achar que perdeu funções do sistema e o menu deixa de saltar de tamanho a cada abertura, o que hoje faz a pessoa clicar no item errado.

**Implementação.** src/components/layout/Sidebar.tsx: passar a ler loading/rolesLoadError do useUserRole; renderizar skeletons (componente Skeleton já usado em AIProvidersManager.tsx:23-26) enquanto carrega e uma faixa de aviso com refetch quando rolesLoadError. Lógica de filtro intocada.

**Referência.** Nielsen — Heurística 1 (visibilidade do estado do sistema)

<a id="a319"></a>

#### 319. Sessão expirada também cai em "Acesso restrito" em vez de pedir novo login

`Quebrado hoje` · **Impacto alto** · **Esforço Médio** · ONDA 2

**O que é.** A política de novas tentativas do produto classifica "token de sessão expirado/inválido" como erro definitivo e, acertadamente, não repete a consulta. O efeito colateral é que a leitura de papéis falha de imediato e, sem o tratamento de erro na casca das telas, a pessoa recebe a mensagem de que o perfil dela não tem permissão — quando o que aconteceu é que a sessão caducou e bastava entrar de novo. É o caso mais comum de todos (acontece a cada token vencido com a aba aberta) e o mais enganoso.

**Como está hoje.** O critério de repetição marca o código de JWT expirado/inválido como permanente, então a consulta falha na primeira tentativa; a falha vira o sinal de erro no hook, que a casca das 56 telas descarta, e a tela exibida é a de permissão negada.

**Evidência.** `src/lib/queryRetry.ts:18,34 (PGRST301 — JWT expirado/invalido — tratado como erro permanente, sem nova tentativa), src/lib/queryClient.ts:15 (política aplicada a todas as consultas), src/hooks/system/useUserRole.ts:43 (isError da consulta de papéis), src/pages/ViewRouter.tsx:119-120,135 (erro descartado, bloqueio aplicado)`

**Como fica na prática.** Com a sessão vencida, a tela diz "Sua sessão expirou" com o botão "Entrar novamente" (o produto já tem esse botão numa tela parecida na camada de rotas), em vez de "Seu perfil não tem permissão para acessar esta área".

**Benefício.** Elimina o motivo nº 1 de chamado "perdi o acesso": a pessoa resolve em um clique e entende que não houve mudança nas permissões dela.

**Implementação.** Ao tratar o erro em src/pages/ViewRouter.tsx, diferenciar o motivo com o auxiliar já existente (isPermanentQueryError / código PGRST301 em src/lib/queryRetry.ts:25-39) e, nesse caso, mostrar o estado de sessão expirada com a ação de novo login — mesmo padrão de src/components/auth/ProtectedRoute.tsx:236-249 ("Sair e Entrar Novamente").

**Referência.** Nielsen — Heurística 9 (mensagens de erro em linguagem clara, com solução)

<a id="a317"></a>

#### 317. Bloqueio nas 56 telas não deixa nenhum rastro: suporte não consegue distinguir falha de restrição

`Não existe` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** Quando a camada de rotas de URL nega acesso, o produto grava um registro de auditoria com a rota tentada e o que era exigido. Já o bloqueio das 56 telas internas não registra nada — nem auditoria, nem log de aviso. Então, quando o atendente liga dizendo "perdi o acesso", não existe nada para consultar que diga se foi falta de permissão de verdade ou se a leitura do papel falhou naquele momento. O dono fica sem saber se o problema é configuração de acesso ou instabilidade.

**Como está hoje.** O ramo de bloqueio da casca das views apenas renderiza a tela; não há chamada de auditoria nem de log nesse caminho. O registro de "acesso não autorizado" existe apenas na camada de rotas de URL, uma vez por navegação.

**Evidência.** `src/pages/ViewRouter.tsx:135-152 (ramo de bloqueio sem logAudit nem log), src/components/auth/ProtectedRoute.tsx:155-175 (logAudit action 'unauthorized_access' com rota e exigência, uma vez por navegação)`

**Como fica na prática.** Toda vez que uma das 56 telas bloquear, grava-se uma linha com: qual tela, se foi "sem permissão" ou "falha de leitura", e o que era exigido — sem dado pessoal, igual ao que já é gravado nas rotas. Com isso o dono consegue responder "ontem 14 pessoas viram a tela de bloqueio e 12 foram falha de leitura, não restrição".

**Benefício.** Dá ao dono um número em vez de palpite para decidir se o caso é de configurar papéis ou de estabilizar a leitura, e reduz tempo de diagnóstico de cada chamado.

**Implementação.** src/pages/ViewRouter.tsx: no ramo de negação, reusar logAudit com entityType 'view' e entityId = currentView, com guarda de "uma vez por view" igual ao useRef de ProtectedRoute.tsx:160-175; marcar nos details se o motivo foi erro de leitura.

<a id="a318"></a>

#### 318. Um botão "Tentar de novo" funcionaria pela metade: a nova tentativa só recarrega papéis, não as permissões

`Não existe` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** O hook que entrega papéis e permissões oferece uma única função de nova tentativa, e ela recarrega apenas a consulta de papéis. A consulta das permissões nomeadas e a chamada de inicialização ficam de fora. Quem colocar um "Tentar de novo" nas telas (achados 1 e 2) vai entregar um botão que resolve a falha de papel e não resolve a de permissão: a pessoa clica, nada muda e perde a confiança no botão. Vale corrigir junto, no mesmo ajuste.

**Como está hoje.** O refetch devolvido pelo hook vem da consulta de papéis. As permissões nomeadas vivem em outra consulta e a inicialização em uma terceira, nenhuma delas alcançada por esse refetch.

**Evidência.** `src/hooks/system/useUserRole.ts:43 (refetch vem da query de user_roles), src/hooks/system/useUserRole.ts:91-96 (segunda query, 'user-nav-permissions', sem refetch exposto), src/hooks/system/useUserRole.ts:141 (retorna apenas refetch), src/hooks/system/useAppBootstrap.ts:143-144 e 158 (boot com retry 0, refetch próprio não repassado)`

**Como fica na prática.** O botão "Tentar de novo" relê tudo de uma vez: papel, permissões e inicialização. Enquanto relê, mostra "Verificando seu acesso..." no próprio botão; se der certo, a tela que a pessoa queria abre sozinha, sem recarregar a página.

**Benefício.** O botão de nova tentativa realmente resolve os dois tipos de falha, em vez de parecer quebrado em metade dos casos.

**Implementação.** src/hooks/system/useUserRole.ts: expor um retryAccess() que dispare refetch da query de papéis, da query 'user-nav-permissions' e do bootstrap (query.refetch já existe em useAppBootstrap.ts:158); usar essa função nos botões das telas e do menu.

<a id="a316"></a>

#### 316. A mesma regra de "esconder o que não pode" está repetida em quatro lugares, e três ignoram erro e carregamento

`Inconsistência` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** Além do menu lateral, a busca por comando (atalho do teclado) e o menu do celular montam suas listas com o mesmo filtro por papel/permissão, e nenhum dos dois olha se a informação chegou. Na prática, o mesmo usuário pode ver listas diferentes em momentos diferentes — e, na falha, três superfícies ficam curtas ao mesmo tempo, enquanto a quarta (as rotas de URL) mostra uma mensagem de erro honesta. Resolver isso em um lugar só evita que a correção dos achados anteriores conserte o desktop e deixe o celular quebrado.

**Como está hoje.** A busca por comando e o menu gaveta do celular chamam o mesmo filtro de navegação com papéis e permissões do hook, sem ler carregamento nem erro; a camada de rotas de URL é a única que trata o erro como erro.

**Evidência.** `src/components/CommandPalette.tsx:37-49 (roles/permissions e filterNavItems, sem loading/erro), src/components/mobile/MobileDrawerMenu.tsx:98 e 107-127 (idem, incluindo canAccess nos recentes), src/components/layout/Sidebar.tsx:52,59-96, src/components/auth/ProtectedRoute.tsx:142,251-265 (a única superfície que trata)`

**Como fica na prática.** Criar um único ponto de verdade do tipo "meu acesso está: carregando / ok / falhou" e usá-lo nas quatro superfícies: no celular, a gaveta mostra a mesma faixa "não conseguimos verificar seu acesso · Tentar de novo" que o desktop; na busca por comando, um rodapé com o mesmo texto em vez de uma lista silenciosamente curta.

**Benefício.** Garante que o conserto valha no desktop e no celular de uma vez e evita que a próxima tela nova repita o mesmo engano.

**Implementação.** Expor um estado derivado no hook (ex.: accessStatus: 'loading' | 'ready' | 'error') em src/hooks/system/useUserRole.ts a partir de loading/rolesLoadError/permissionsLoadError e consumi-lo em Sidebar.tsx, CommandPalette.tsx, MobileDrawerMenu.tsx e ViewRouter.tsx. Sem tocar em NavigationService.

**Referência.** Nielsen — Heurística 4 (consistência e padrões)

### A tela de erro de módulo mostra o texto técnico do banco ao operador e não oferece nenhuma saída além de "Tentar novamente"

<a id="a320"></a>

#### 320. A tela de erro mostra a frase crua do servidor, em inglês, contrariando a regra que o próprio produto já criou

`Quebrado hoje` · **Impacto alto** · **Esforço Pequeno** · ONDA 1

**O que é.** Quando uma área quebra, a tela de erro imprime, palavra por palavra, a frase que o servidor devolveu. Se a causa foi falta de permissão no banco, o operador lê algo como "permission denied for table contacts" ou "new row violates row-level security policy" — em inglês e citando o nome interno da tabela. O produto já tem um tradutor central feito exatamente para isso, com um comentário dizendo que a frase crua vaza a estrutura do banco e não ajuda o operador, mas essa tela não o usa. A tela de erro geral do sistema, por outro lado, esconde o texto técnico e só o mostra em ambiente de desenvolvimento — ou seja, o padrão certo já existe e só não foi aplicado aqui.

**Como está hoje.** O parágrafo da tela renderiza `this.state.error?.message` direto, sem filtro nem tradução, com fallback "Ocorreu um erro inesperado." apenas quando a mensagem é vazia.

**Evidência.** `src/components/ui/error-boundary-retry.tsx:118-120 (imprime error.message); src/lib/rlsError.ts:4-7 e 30-31 e 62-64 (tradutor central, com a regra de nunca ecoar o original); src/components/errors/ErrorBoundary.tsx:258-277 (boundary global só mostra o texto técnico quando import.meta.env.DEV)`

**Como fica na prática.** O parágrafo passa a trazer sempre um texto em português: "Não conseguimos carregar os dados desta área agora." Quando o erro é de permissão, "Seu perfil não tem acesso a estes dados. Fale com um administrador." O texto técnico só aparece em um "Detalhes técnicos" fechado (padrão do boundary global), para quem for investigar.

**Benefício.** O operador entende o que aconteceu sem precisar de tradutor nem de alguém do time técnico, e nome de tabela/policy do banco deixa de aparecer na tela para qualquer usuário.

**Implementação.** Em src/components/ui/error-boundary-retry.tsx, substituir `this.state.error?.message` por `describeAccessError(this.state.error)` de @/lib/rlsError (já cobre 42501, PGRST301, 403 e os fragmentos de mensagem) e, se quiser manter o detalhe, envolver o texto cru em `<details>` guardado por `import.meta.env.DEV`, igual a ErrorBoundary.tsx:258-277.

**Referência.** Nielsen — Heurística 9: mensagens de erro em linguagem simples, sem código, indicando o problema e sugerindo solução

<a id="a321"></a>

#### 321. Erro de permissão é anunciado como "Erro ao carregar X", sem dizer que o problema é acesso

`Quebrado hoje` · **Impacto alto** · **Esforço Pequeno** · ONDA 1

**O que é.** O título da tela é sempre "Erro ao carregar <nome da área>", independentemente da causa. Quando a causa real é que o perfil daquela pessoa não pode ver aqueles dados, o produto diz que falhou o carregamento — o operador entende que é um defeito e fica tentando de novo, quando o caminho certo era pedir acesso ao administrador. O sistema já sabe distinguir os dois casos e já tem uma tela com o texto correto para acesso negado, usada quando a pessoa entra em uma área proibida pelo endereço.

**Como está hoje.** O título é montado só a partir do nome do módulo; não há nenhuma verificação do tipo de erro antes de escolher o título ou o ícone.

**Evidência.** `src/components/ui/error-boundary-retry.tsx:112-116 (título único); src/lib/rlsError.ts:42-53 (isAccessDeniedError já pronto); src/pages/ViewRouter.tsx:250-261 (tela "Acesso restrito" com o texto adequado, usada em outro caminho)`

**Como fica na prática.** Se a falha for de permissão, a tela muda para o cadeado e o título "Acesso restrito", com o texto "Seu perfil não tem permissão para ver os dados de Contatos". Nesse caso o botão principal deixa de ser "Tentar novamente" (que nunca vai funcionar) e passa a ser "Voltar ao Chat".

**Benefício.** Acaba o ciclo de repetir uma ação que nunca vai dar certo; a pessoa é direcionada a pedir acesso, e o suporte recebe menos chamado de "está dando erro".

**Implementação.** No render de error-boundary-retry.tsx, ramificar com `isAccessDeniedError(this.state.error)` (@/lib/rlsError): trocar ícone AlertCircle por ShieldAlert, título por "Acesso restrito" e suprimir o botão de repetir, reaproveitando o layout de RestrictedView em src/pages/ViewRouter.tsx:250-270.

**Referência.** Nielsen — Heurística 9; WCAG 2.2 SC 3.3.1 (Error Identification)

<a id="a322"></a>

#### 322. A tela de erro não oferece nenhum caminho de navegação, nem para o Chat nem para a tela anterior

`Não existe` · **Impacto alto** · **Esforço Pequeno** · ONDA 1

**O que é.** A tela só tem o botão de repetir. Não há "Voltar ao Chat", não há "Voltar à tela anterior". No desktop o operador ainda consegue sair pelo menu lateral, e no celular pela barra inferior — então ele não fica literalmente preso — mas a tela que o travou não dá nenhuma direção, e a flechinha de voltar da barra lateral só aparece quando existe histórico para voltar: quem abriu a área por link direto, favorito ou endereço colado não tem nem essa. A tela de erro geral do sistema já traz "Voltar ao início", e a tela de acesso restrito já traz "Voltar ao Chat" — só esta ficou sem.

**Como está hoje.** Há exatamente um botão na tela, "Tentar novamente"; nenhum elemento de navegação. A flechinha de voltar da barra lateral desaparece quando canGoBack é falso.

**Evidência.** `src/components/ui/error-boundary-retry.tsx:128-136 (único botão); src/components/errors/ErrorBoundary.tsx:277-305 ("Voltar ao início" + recarregar no boundary global); src/pages/ViewRouter.tsx:263-268 ("Voltar ao Chat" na tela de acesso restrito); src/components/layout/SidebarBackButton.tsx:15-21 (botão não renderiza sem histórico)`

**Como fica na prática.** Abaixo de "Tentar novamente" entram dois botões secundários na mesma linha: "Voltar ao Chat" (leva para a caixa de entrada) e, quando existir tela anterior, "Voltar". No celular eles ficam empilhados e com altura de toque confortável.

**Benefício.** Quem travou tem saída na própria tela, em um clique, sem depender de encontrar o menu — especialmente em telas pequenas e para quem chegou por link direto.

**Implementação.** Adicionar os botões no render de error-boundary-retry.tsx chamando `navigateToView('inbox')`, que é função exportada em nível de módulo (src/hooks/system/useNavigationHistory.ts:218) e portanto utilizável de dentro de um class component sem hook; alternativamente, passar `onNavigateTo` por prop a partir de ErrorBoundaryView (src/pages/ViewRouter.tsx:197-209), que é onde RestrictedView já recebe o mesmo callback.

**Referência.** Nielsen — Heurística 3 (controle e liberdade do usuário): sempre oferecer uma "saída de emergência" claramente marcada

<a id="a323"></a>

#### 323. Falta "recarregar a página": o único botão apenas remonta a tela e repete a mesma falha

`Não existe` · **Impacto alto** · **Esforço Pequeno** · ONDA 1

**O que é.** Para erros que não sejam de versão nova do sistema, o botão "Tentar novamente" só limpa o estado e monta a área de novo. Se a causa persiste — permissão negada, consulta recusada, sessão expirada — o erro volta na hora, e o operador clica, clica e clica sem nada mudar. Falta a opção que de fato resolve boa parte dos casos: recarregar a página do zero, que renova a sessão e o estado todo. A tela de erro geral do sistema já oferece isso como terceira opção; esta não.

**Como está hoje.** O tratamento manual recarrega a página somente quando o erro é de carregamento de arquivo da versão nova; em todos os outros casos apenas zera hasError/error/retryCount.

**Evidência.** `src/components/ui/error-boundary-retry.tsx:83-98 (recarrega só em erro de chunk; demais casos só remontam); src/components/errors/ErrorBoundary.tsx:177-180 e 296-303 (handleReload e o link "Ou recarregue a página completamente")`

**Como fica na prática.** Um link discreto no pé da tela: "Ou recarregue a página completamente" — exatamente o mesmo texto já usado na tela de erro geral, para o operador reconhecer o recurso.

**Benefício.** Resolve na hora os erros causados por sessão ou estado sujo, sem o operador precisar saber que pode apertar F5, e corta o clique repetido inútil.

**Implementação.** Adicionar um botão texto em error-boundary-retry.tsx chamando `clearReloadFlag(); window.location.reload();` (as duas funções já estão importadas no arquivo, linha 4).

**Referência.** Nielsen — Heurística 9: mensagem de erro deve sugerir uma ação construtiva

<a id="a324"></a>

#### 324. Quebra de qualquer uma das 56 áreas não é registrada em lugar nenhum — o time só sabe se o operador avisar

`Não existe` · **Impacto alto** · **Esforço Pequeno** · ONDA 1

**O que é.** O produto tem um mecanismo que grava erros de tela no banco (com build, sessão e caminho, e com dados pessoais removidos). A tela de erro geral usa esse mecanismo. A tela de erro por área, não: ela avisa apenas quem a configurou, e quem a configura — o roteador de áreas — não pediu aviso nenhum. Resultado: toda quebra dentro de uma das 56 áreas morre no navegador do operador. O dono do produto não tem como saber que a área de Contatos quebrou 40 vezes hoje; depende de alguém reclamar.

**Como está hoje.** componentDidCatch chama apenas props.onError, e ErrorBoundaryView monta o boundary passando só key, moduleName e maxAutoRetries — nenhum onError. Erros capturados aqui não são re-lançados (exceto chunk), então também não chegam ao boundary global que registra.

**Evidência.** `src/components/ui/error-boundary-retry.tsx:49-58 (só props.onError; re-lança apenas chunk); src/pages/ViewRouter.tsx:197-209 (ErrorBoundaryView não passa onError); src/components/errors/ErrorBoundary.tsx:133-140 (o boundary global registra via reportClientError); src/lib/errorReporter.ts:52-56 e 74-82 (gravação pronta, com limites anti-enxurrada)`

**Como fica na prática.** Nada muda na tela. Nos bastidores, cada quebra passa a virar uma linha de auditoria com o nome da área ("Contatos"), a mensagem já sem dados pessoais e o identificador da versão — permitindo um painel de "áreas que mais quebram".

**Benefício.** O time passa a descobrir área quebrada por dado, não por reclamação, e consegue priorizar o conserto do que mais atinge operador.

**Implementação.** Em src/pages/ViewRouter.tsx:197-209, passar `onError={(error, info) => reportClientError(error, { source: 'ErrorBoundaryView', viewId, module: mod.label, componentStack: (info.componentStack ?? '').slice(0, 1500) })}` importando de @/lib/errorReporter; os tetos por sessão e o dedupe já estão no reporter (errorReporter.ts:29-39).

<a id="a325"></a>

#### 325. A tela de erro não é anunciada para quem usa leitor de tela

`Não existe` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** Quando a área troca o conteúdo pela tela de erro, nada é anunciado em voz. Para uma pessoa que usa leitor de tela, o conteúdo simplesmente some e ela não é avisada de que houve erro nem de que existe um botão para tentar de novo — tem que sair caçando pela tela. As outras telas de erro do produto já têm essa marcação e são anunciadas corretamente.

**Como está hoje.** O contêiner do fallback é uma div só com classes de layout, sem role="alert" nem aria-live; o mesmo vale para a tela intermediária de "Tentando novamente".

**Evidência.** `src/components/ui/error-boundary-retry.tsx:106 (div sem role/aria-live) e 142-152 (estado "Tentando novamente" idem); src/components/errors/ErrorBoundary.tsx:233-236 (boundary global com role="alert" aria-live="assertive")`

**Como fica na prática.** Ao surgir o erro, o leitor de tela anuncia: "Alerta. Não conseguimos carregar Contatos. Botão Tentar novamente." O foco do teclado também vai para o botão principal, então um Enter já tenta de novo.

**Benefício.** Operador que usa leitor de tela percebe o erro e encontra a saída sem ajuda, e o produto fica em conformidade no quesito de mensagens de status.

**Implementação.** Adicionar `role="alert" aria-live="assertive"` ao div do fallback em error-boundary-retry.tsx:106 (e `aria-live="polite"` no estado de retry automático, linha 144) e dar foco programático ao botão principal via ref no primeiro render do erro.

**Referência.** WCAG 2.2 SC 4.1.3 (Status Messages) e SC 3.3.1 (Error Identification)

<a id="a326"></a>

#### 326. O aviso de tentativas usa jargão de programa ("Tentativas automáticas esgotadas (2)")

`Melhoria` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** Quando as repetições automáticas acabam, a tela acrescenta a frase "Tentativas automáticas esgotadas (2). Tente manualmente." Para quem não é técnico, isso não informa nada útil: o número 2 é um detalhe interno do programa e "tente manualmente" repete o que o botão ao lado já diz. O espaço poderia dizer o que fazer quando repetir não resolve.

**Como está hoje.** A frase é montada com o valor da configuração interna de repetições e exibida logo acima do botão.

**Evidência.** `src/components/ui/error-boundary-retry.tsx:122-126 (texto com o contador) e 102-103 (origem do número)`

**Como fica na prática.** Trocar por: "Já tentamos sozinhos algumas vezes e não deu. Recarregue a página ou volte ao Chat — se continuar, avise o suporte."

**Benefício.** O operador lê uma instrução, não um número, e sabe qual é o próximo passo em vez de insistir no mesmo botão.

**Implementação.** Substituir o texto do bloco condicional em error-boundary-retry.tsx:122-126; manter o contador apenas no registro de auditoria sugerido no achado de telemetria.

**Referência.** Nielsen — Heurística 2 (falar a linguagem do usuário, não a do sistema)

<a id="a328"></a>

#### 328. As repetições automáticas fazem o operador esperar em branco mesmo quando o erro nunca vai se resolver

`Melhoria` · **Impacto medio** · **Esforço Pequeno** · ONDA 2

**O que é.** Antes de mostrar qualquer coisa, o sistema tenta recarregar a área sozinho duas vezes, com espera crescente — cerca de um segundo, depois dois. Para falha de rede isso é ótimo e o operador nem percebe. Para falta de permissão, que é sempre o mesmo resultado, ele fica olhando um girador por uns três segundos antes de finalmente receber a informação que já era conhecida na primeira tentativa.

**Como está hoje.** As repetições automáticas são disparadas para qualquer erro que não seja de versão nova do sistema, sem olhar o tipo; a espera é 1s e depois 2s (limite de 8s).

**Evidência.** `src/components/ui/error-boundary-retry.tsx:56-74 (só erro de chunk escapa da repetição; cálculo do atraso na linha 64) e 142-152 (tela de espera); src/lib/rlsError.ts:42-53 (detector de acesso negado disponível)`

**Como fica na prática.** Em erro de permissão, a tela de "Acesso restrito" aparece imediatamente, sem girador. Nos demais erros nada muda: continua tentando sozinho antes de incomodar o operador.

**Benefício.** Resposta imediata nos casos sem solução: o operador age (pede acesso ou volta ao Chat) três segundos antes, e o sistema para de repetir consultas que o banco já negou.

**Implementação.** Em componentDidCatch (error-boundary-retry.tsx:49-74), pular o agendamento quando `isAccessDeniedError(error)` for verdadeiro, no mesmo ponto em que o erro de chunk já é tratado à parte.

**Referência.** Nielsen — Heurística 1 (visibilidade do estado do sistema): feedback imediato quando a resposta já é conhecida

<a id="a327"></a>

#### 327. A tela não dá nenhuma referência que o operador possa passar ao suporte

`Melhoria` · **Impacto medio** · **Esforço Médio** · ONDA 3

**O que é.** Quem vê o erro não tem nada para citar quando pede ajuda: não há código do ocorrido, nem horário, nem identificação da versão do sistema. O suporte recebe "deu erro na tela de Contatos" e não consegue cruzar com nada. O produto já gera e guarda esses identificadores internamente (versão do pacote e identificador da sessão) — eles só não aparecem na tela.

**Como está hoje.** A tela mostra ícone, título, mensagem do erro e o botão; não exibe código, horário nem identificador de sessão ou versão.

**Evidência.** `src/components/ui/error-boundary-retry.tsx:105-137 (conteúdo completo do fallback, sem referência); src/lib/errorReporter.ts:13-14 e 78-81 (buildId e sessionId já existem e são gravados)`

**Como fica na prática.** No pé da tela, em letra pequena: "Código: CT-4f8a · 14:32" com um botão "Copiar detalhes" que copia área, código, horário e versão para a pessoa colar no chamado.

**Benefício.** Chamado de suporte passa a vir com referência rastreável; o time acha o registro exato em segundos em vez de tentar reproduzir às cegas.

**Implementação.** Expor o buildId e o getSessionId() (src/lib/errorReporter.ts, src/lib/logger) para a UI, compor um código curto a partir do fingerprint do erro e renderizá-lo em error-boundary-retry.tsx com um botão usando navigator.clipboard.writeText.

<a id="a329"></a>

#### 329. Não há teste automatizado cobrindo o que a tela de erro de módulo mostra e oferece

`Melhoria` · **Impacto baixo** · **Esforço Pequeno** · ONDA 4

**O que é.** Os testes existentes desta tela cobrem apenas o caso de versão nova do sistema (recarregar a página) e os cenários da tela de erro geral. Nada verifica se a tela de erro por área expõe a mensagem crua do servidor nem se ela oferece alguma saída. Isso significa que as correções dos achados acima podem ser desfeitas por uma mudança futura sem ninguém notar.

**Como está hoje.** A pasta de testes dos boundaries tem seis arquivos, voltados ao boundary global, ao aviso de versão nova e ao fluxo de chunk; a busca por asserções sobre error.message nesses arquivos não retornou nada.

**Evidência.** `src/components/errors/__tests__/ (AppRoutes.errorBoundary.test.tsx, ErrorBoundary.avisoRecuperacao.test.tsx, ErrorBoundary.cenarios.test.tsx, ErrorBoundary.test.tsx, StaleBundleNotice.test.tsx, error-boundary-chunk-reload.test.tsx); src/components/errors/__tests__/error-boundary-chunk-reload.test.tsx:39-41 (único teste que monta ErrorBoundaryWithRetry, no cenário de chunk); busca por "error.message" nesses arquivos: sem resultado`

**Como fica na prática.** Nada visível ao operador. Em revisão de código, qualquer tentativa de voltar a imprimir a frase do banco na tela passa a derrubar o teste.

**Benefício.** Garante que a mensagem técnica não volte à tela em uma próxima alteração, sem exigir conferência manual do dono.

**Implementação.** Criar src/components/errors/__tests__/error-boundary-retry.mensagem.test.tsx: lançar um erro com message "permission denied for table contacts", afirmar que o texto não aparece na tela, que aparece a mensagem em português e que existe um botão de saída ("Voltar ao Chat") além de "Tentar novamente".
