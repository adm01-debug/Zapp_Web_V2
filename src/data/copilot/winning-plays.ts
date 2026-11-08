/**
 * Jogadas vencedoras do Copiloto RADAR (#2002).
 *
 * 12 plays organizadas por estágio de venda e letra do método B·R·I·N·D·E.
 * Cada play tem 3 paths (tons: direto, empático, consultivo) para o split button.
 */

export type BrindeLetter = 'B' | 'R' | 'I' | 'N' | 'D' | 'E';
export type SaleStage = 'qualificacao' | 'apresentacao' | 'negociacao' | 'fechamento' | 'pos_venda';
export type ReplyTone = 'direto' | 'empatico' | 'consultivo';

export interface WinningPlay {
  id: string;
  title: string;
  stage: SaleStage;
  brindeLetter: BrindeLetter;
  trigger: string;
  paths: Record<ReplyTone, string>;
  coaching: string;
}

export const WINNING_PLAYS: WinningPlay[] = [
  {
    id: 'wp-01',
    title: 'Abertura com propósito',
    stage: 'qualificacao',
    brindeLetter: 'B',
    trigger: 'primeira mensagem do cliente',
    paths: {
      direto: 'Olá! Para te ajudar melhor: qual é o evento e quantas pessoas?',
      empatico: 'Que bom que você entrou em contato! Me conta um pouco sobre o evento — assim consigo sugerir algo certeiro.',
      consultivo: 'Olá! Trabalho com brindes corporativos personalizados há anos. Para fazer a melhor indicação, me conta: qual é a ocasião e o perfil do público?',
    },
    coaching: 'Qualifique antes de oferecer. Evento + quantidade = proposta relevante.',
  },
  {
    id: 'wp-02',
    title: 'Descobrir o orçamento sem constrangimento',
    stage: 'qualificacao',
    brindeLetter: 'R',
    trigger: 'cliente não mencionou orçamento',
    paths: {
      direto: 'Para eu montar a proposta certa: você tem uma faixa de orçamento por peça em mente?',
      empatico: 'Sem problema se ainda não definiu — mas sabendo uma faixa de valor por item consigo filtrar as opções mais adequadas para você.',
      consultivo: 'Dependendo do orçamento por unidade, as opções mudam bastante. Costumamos trabalhar de R$5 a R$150 por peça. Em qual faixa você se sente confortável?',
    },
    coaching: 'Faixa > valor exato. Nunca "qual seu orçamento total" — parece que você vai gastar tudo.',
  },
  {
    id: 'wp-03',
    title: 'Apresentar sem sobrecarregar',
    stage: 'apresentacao',
    brindeLetter: 'I',
    trigger: 'cliente pediu opções ou catálogo',
    paths: {
      direto: 'Vou te mandar as 3 opções mais pedidas para o seu tipo de evento. Qual delas faz mais sentido?',
      empatico: 'Em vez de te mandar tudo de uma vez, deixa eu filtrar as melhores opções para o seu caso. Você prefere algo mais utilitário ou mais premium?',
      consultivo: 'Com base no que você me contou, tenho 3 sugestões com ótimo custo-benefício. Posso apresentar uma por uma para você avaliar?',
    },
    coaching: 'Máximo 3 opções. Mais do que isso paralisa a decisão.',
  },
  {
    id: 'wp-04',
    title: 'Demonstrar exclusividade',
    stage: 'apresentacao',
    brindeLetter: 'N',
    trigger: 'cliente comparando com concorrente ou parecendo indiferente',
    paths: {
      direto: 'Um diferencial nosso: todo pedido tem revisão de arte gratuita e aprovação antes de produzir. Nenhuma surpresa na entrega.',
      empatico: 'Entendo que tem muitas opções no mercado. O que mais os nossos clientes valorizam é a tranquilidade de ter alguém presente do começo ao fim.',
      consultivo: 'Posso te contar o que diferencia nosso processo? Trabalhamos com aprovação de arte antes da produção — zero risco de você receber algo diferente do esperado.',
    },
    coaching: 'Foque em processo e garantia, não só em produto. Reduz risco percebido.',
  },
  {
    id: 'wp-05',
    title: 'Tratar objeção de preço com âncora',
    stage: 'negociacao',
    brindeLetter: 'D',
    trigger: 'cliente disse caro ou comparou preço',
    paths: {
      direto: 'Considerando que o brinde vai representar sua marca em cada uso, o custo por impressão da marca fica em centavos por dia. Faz sentido?',
      empatico: 'Entendo a preocupação com o investimento! Para colocar em perspectiva: dividindo pelo número de usos, o custo por exposição da sua marca é mínimo.',
      consultivo: 'Em brindes corporativos, o custo que realmente importa é o custo por uso — quantas vezes o cliente usará o item e verá sua marca. Posso fazer esse cálculo para você?',
    },
    coaching: 'Mude o denominador da divisão: não é custo/peça, é custo/impressão de marca.',
  },
  {
    id: 'wp-06',
    title: 'Criar urgência legítima',
    stage: 'negociacao',
    brindeLetter: 'E',
    trigger: 'cliente procrastinando ou dizendo depois',
    paths: {
      direto: 'Para garantir a entrega até [data do evento], o prazo máximo para fechar é [data]. Depois disso não consigo garantir.',
      empatico: 'Só para não te deixar na mão: com esse prazo de produção, você precisaria confirmar até [data]. Consigo segurar o preço até lá.',
      consultivo: 'O prazo de produção para esse tipo de item é de [X] dias úteis. Para o seu evento em [data], o último dia para fechar seria [data]. Quer que eu bloqueie o seu lugar na fila?',
    },
    coaching: 'Urgência real > urgência artificial. Use a data do evento como âncora — não inventada.',
  },
  {
    id: 'wp-07',
    title: 'Fechar com pergunta de avanço',
    stage: 'fechamento',
    brindeLetter: 'B',
    trigger: 'cliente aquecido ou sinais de fechamento',
    paths: {
      direto: 'Podemos avançar? Só preciso confirmar a arte e o endereço de entrega.',
      empatico: 'Parece que está tudo alinhado! Para dar o próximo passo, me confirma a arte que você quer usar?',
      consultivo: 'Com tudo isso definido, o caminho natural seria confirmar o pedido agora. O que você precisa para dar o OK?',
    },
    coaching: 'Pergunta de avanço, não de fechamento. "O que falta?" > "Vai fechar?"',
  },
  {
    id: 'wp-08',
    title: 'Tratar objeção de prazo',
    stage: 'negociacao',
    brindeLetter: 'R',
    trigger: 'cliente com prazo apertado',
    paths: {
      direto: 'Temos opções em estoque pronto que podem ser personalizadas em 3 dias úteis. Posso te mostrar?',
      empatico: 'Vou checar agora o que consigo para o seu prazo — às vezes temos estoque ou parceiro express. Me confirma a data exata?',
      consultivo: 'Com esse prazo, a estratégia muda. Vou verificar o que temos disponível para entrega rápida. Você prefere manter o produto original ou está aberto a alternativas?',
    },
    coaching: 'Prazo apertado = oportunidade de valor. Estoque pronto tem margem melhor.',
  },
  {
    id: 'wp-09',
    title: 'Upsell consultivo',
    stage: 'fechamento',
    brindeLetter: 'I',
    trigger: 'pedido confirmado ou prestes a confirmar',
    paths: {
      direto: 'Muitos clientes combinam caneca + camiseta para o mesmo evento — acaba saindo mais barato por peça. Quer ver a simulação?',
      empatico: 'Aproveitando que você está fechando, tem um complemento que combina muito bem com esse item. Posso te mostrar rápido?',
      consultivo: 'Com base no seu evento, tenho uma sugestão que outros clientes adoraram combinar com esse produto. Posso apresentar em 30 segundos?',
    },
    coaching: 'Upsell após sinal de compra, nunca antes. Timing é tudo.',
  },
  {
    id: 'wp-10',
    title: 'Reativação de lead frio',
    stage: 'qualificacao',
    brindeLetter: 'N',
    trigger: 'cliente sumiu ou ficou sem responder',
    paths: {
      direto: 'Olá! Tudo bem? Ainda tem interesse nos brindes para o seu evento?',
      empatico: 'Olá! Passando para ver se ficou alguma dúvida. Fique à vontade para retomar quando quiser.',
      consultivo: 'Olá! Lembrei de você porque temos novidades no produto que você consultou. Ainda faz sentido para o seu planejamento?',
    },
    coaching: 'Uma mensagem de reativação. Se não responder, respeite. Sem spam.',
  },
  {
    id: 'wp-11',
    title: 'Pós-venda que gera indicação',
    stage: 'pos_venda',
    brindeLetter: 'D',
    trigger: 'entrega confirmada ou cliente satisfeito',
    paths: {
      direto: 'Ficou satisfeito com o pedido? Se quiser indicar para alguém, tenho uma condição especial para indicações.',
      empatico: 'Espero que tenha gostado! Se alguém do seu círculo precisar de brindes, fico feliz em atender com a mesma atenção.',
      consultivo: 'Muitos dos nossos melhores clientes vieram de indicação. Se você ficou satisfeito e conhece alguém que possa precisar, seria muito bem-vindo.',
    },
    coaching: 'Indicação é o melhor lead. Peça sempre após uma entrega bem-sucedida.',
  },
  {
    id: 'wp-12',
    title: 'Tratar objeção do chefe ou aprovação',
    stage: 'negociacao',
    brindeLetter: 'E',
    trigger: 'cliente disse que precisa aprovar com alguém',
    paths: {
      direto: 'Posso te mandar uma proposta formal em PDF para apresentar? Incluo todos os detalhes técnicos.',
      empatico: 'Claro! Para facilitar a apresentação para ele/ela, posso te mandar uma proposta completa. O que costuma ser mais importante nessas decisões?',
      consultivo: 'Para ajudar na apresentação interna, posso preparar uma proposta com ROI estimado e comparativo. O que o decisor costuma querer ver?',
    },
    coaching: 'Facilite o trabalho do seu contato com o decisor. Ele é seu aliado, não obstáculo.',
  },
];

export function getPlaysByStage(stage: SaleStage): WinningPlay[] {
  return WINNING_PLAYS.filter((p) => p.stage === stage);
}

export function getPlaysByLetter(letter: BrindeLetter): WinningPlay[] {
  return WINNING_PLAYS.filter((p) => p.brindeLetter === letter);
}
