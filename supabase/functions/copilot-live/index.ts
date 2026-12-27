/**
 * copilot-live — Edge Function (CV-141)
 *
 * Recebe um tick do RADAR (contexto da conversa), cria/atualiza a sessão
 * do copiloto e gera uma sugestão em tempo real via generateWithRouting.
 * Persiste o insight em copilot_insights para consumo via realtime pelo front.
 */
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'npm:@supabase/supabase-js@2.87.1';
import { allowedOriginFor } from '../_shared/cors-origins.ts';
import { generateWithRouting } from '../_shared/ai-generate.ts';
import { parseOrReject } from '../_shared/contract-kit.ts';
import { CopilotLiveTickSchema, readJsonBody } from '../_shared/request-contracts.ts';
import { enforceAiGuards } from '../_shared/ai-guards.ts';
import { playbookFor, playbookPromptBlock } from '../_shared/assistant-playbook.ts';

function cors(req: Request) {
  return {
    'Access-Control-Allow-Origin': allowedOriginFor(req),
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  };
}

interface TickPayload {
  session_id?: string;
  conversation_id: string;
  contact_id?: string;
  last_client_message?: string;
  draft_text?: string;
  brinde_meter?: number;
  sale_stage?: string;
  messages?: Array<{ content: string; sender: string }>;
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: cors(req) });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Missing authorization' }), {
        status: 401,
        headers: { ...cors(req), 'Content-Type': 'application/json' },
      });
    }

    const { data: { user }, error: authError } = await supabase.auth.getUser(
      authHeader.replace('Bearer ', '')
    );
    if (authError || !user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...cors(req), 'Content-Type': 'application/json' },
      });
    }

    // copilot_sessions.profile_id e copilot_insights.profile_id referenciam
    // auth.users(id) — usar user.id para todas as escritas/filtros nessas tabelas.
    const userId = user.id;

    // CV-141: mesma guarda de IA (kill switch de capacidade, rate limit por
    // usuário e cota diária via ai_usage_logs) que as demais funções de IA do
    // repo aplicam antes de chamar generateWithRouting (ex.: ai-enhance-message).
    const guardResponse = await enforceAiGuards({ functionName: 'copilot-live', userId, req, aiPurpose: 'copilot' });
    if (guardResponse) return guardResponse;

    // contacts.assigned_to armazena profiles.id (não auth.users.id).
    // Resolver o profiles.id do chamador apenas para comparar com assigned_to.
    const { data: profileRow } = await supabase
      .from('profiles')
      .select('id')
      .eq('user_id', userId)
      .maybeSingle();
    if (!profileRow) {
      return new Response(JSON.stringify({ error: 'Profile not found' }), {
        status: 403,
        headers: { ...cors(req), 'Content-Type': 'application/json' },
      });
    }
    // profileId é usado SOMENTE para comparar com contacts.assigned_to.
    const profileId = profileRow.id as string;

    // Fase 1 do assistente: identidade. Leitura opcional — se não houver
    // perfil, o motor usa os defaults.
    const { data: assistantProfile } = await supabase
      .from('assistant_profiles')
      .select('atividade, foco, ajuda, tom')
      .eq('user_id', userId)
      .maybeSingle();

    const parsed = parseOrReject(req, await readJsonBody(req), CopilotLiveTickSchema);
    if (parsed.ok === false) return parsed.response;
    const payload = parsed.data as TickPayload;

    // Fase 2 do assistente pessoal — MEMÓRIA/AGENDA: lemos os compromissos
    // futuros deste contato para o motor mencionar o que já está marcado
    // ("você já tem um compromisso com ele amanhã"). Falha de leitura não
    // derruba a sugestão: sem agenda o prompt apenas não traz esse bloco.
    const { data: agendaRows } = await supabase
      .from('conversation_tasks')
      .select('title, remind_at')
      .eq('contact_id', payload.contact_id ?? '')
      .not('remind_at', 'is', null)
      .gte('remind_at', new Date().toISOString())
      .not('status', 'in', '(done,cancelled)')
      .order('remind_at', { ascending: true })
      .limit(5);

    const agenda = (agendaRows ?? []) as Array<{ title: string; remind_at: string | null }>;

    // contact_id vem do payload (o front já conhece); fallback para userId
    // apenas como última instância — garante NOT NULL sem depender de tabela
    // auxiliar que pode não existir em todos os deploys.
    const contactId = payload.contact_id ?? userId;

    // INSERT atômico: seta profile_id = userId na primeira chamada.
    // Em conflito (23505, unique conversation_id), cai em UPDATE condicional
    // guardado por .eq('profile_id', userId).
    const { data: insertedSession, error: insertError } = await supabase
      .from('copilot_sessions')
      .insert({
        conversation_id: payload.conversation_id,
        profile_id: userId,
        contact_id: contactId,
        ...(payload.sale_stage && { sale_stage: payload.sale_stage }),
        ...(payload.brinde_meter != null && { brinde_meter: payload.brinde_meter }),
        last_tick_at: new Date().toISOString(),
      })
      .select('id')
      .single();

    let session: { id: string } | null = insertedSession;

    if (insertError) {
      if (insertError.code !== '23505') {
        console.error('session insert error', insertError);
        return new Response(JSON.stringify({ error: 'Session error' }), {
          status: 500,
          headers: { ...cors(req), 'Content-Type': 'application/json' },
        });
      } else {
        // Conflito: atualiza apenas campos não-proprietários, ownership guardado
        // por profile_id = userId — 0 rows = outro usuário é o dono, ou
        // conversa foi transferida para este usuário.
        const updateData: Record<string, unknown> = {
          last_tick_at: new Date().toISOString(),
        };
        if (payload.sale_stage) updateData.sale_stage = payload.sale_stage;
        if (payload.brinde_meter != null) updateData.brinde_meter = payload.brinde_meter;

        const { data: updatedSession, error: updateError } = await supabase
          .from('copilot_sessions')
          .update(updateData)
          .eq('conversation_id', payload.conversation_id)
          .eq('profile_id', userId)
          .select('id')
          .single();

        if (updateError || !updatedSession) {
          // Zero rows: ou o dono é outro usuário, ou a conversa foi transferida.

          // Antes de verificar contacts, confirmar que contactId do payload
          // bate com o que está gravado na sessão — evita session takeover
          // via contactId fabricado pelo chamador.
          const { data: existingSession } = await supabase
            .from('copilot_sessions')
            .select('contact_id')
            .eq('conversation_id', payload.conversation_id)
            .maybeSingle();

          if (!existingSession || existingSession.contact_id !== contactId) {
            return new Response(JSON.stringify({ error: 'Forbidden' }), {
              status: 403,
              headers: { ...cors(req), 'Content-Type': 'application/json' },
            });
          }

          // Verificar se o chamador é agora o responsável pelo contato.
          // contacts.assigned_to armazena profiles.id — comparar com profileId.
          const { data: contact } = await supabase
            .from('contacts')
            .select('assigned_to')
            .eq('id', contactId)
            .maybeSingle();

          if (!contact || contact.assigned_to !== profileId) {
            return new Response(JSON.stringify({ error: 'Forbidden' }), {
              status: 403,
              headers: { ...cors(req), 'Content-Type': 'application/json' },
            });
          }

          // Conversa transferida: transfere ownership para o novo dono (userId).
          const { data: transferredSession, error: transferError } = await supabase
            .from('copilot_sessions')
            .update({ ...updateData, profile_id: userId })
            .eq('conversation_id', payload.conversation_id)
            .select('id')
            .single();

          if (transferError || !transferredSession) {
            return new Response(JSON.stringify({ error: 'Forbidden' }), {
              status: 403,
              headers: { ...cors(req), 'Content-Type': 'application/json' },
            });
          }
          // Transfere também os insights para que o novo dono os veja.
          await supabase
            .from('copilot_insights')
            .update({ profile_id: userId })
            .eq('session_id', transferredSession.id);
          session = transferredSession;
        } else {
          session = updatedSession;
        }
      }
    }

    // Gera sugestão contextual via AI
    const insight = await generateLiveSuggestion({
      lastClientMessage: payload.last_client_message,
      draftText: payload.draft_text,
      saleStage: payload.sale_stage,
      userId,
      profile: assistantProfile,
      agenda,
    });

    if (session?.id) {
      await supabase.from('copilot_insights').insert({
        session_id: session.id,
        profile_id: userId,
        insight_type: 'suggestion',
        content: insight.content,
        source: 'edge',
        model_version: insight.modelVersion,
      });
    }

    return new Response(
      JSON.stringify({ ok: true, session_id: session?.id ?? null, insight }),
      { headers: { ...cors(req), 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    console.error('copilot-live error', err);
    return new Response(JSON.stringify({ error: 'Internal server error' }), {
      status: 500,
      headers: { ...cors(req), 'Content-Type': 'application/json' },
    });
  }
});

/* ——— AI suggestion generator ——— */

const STAGE_LABELS: Record<string, string> = {
  qualificacao: 'qualificação',
  apresentacao: 'apresentação',
  negociacao: 'negociação',
  fechamento: 'fechamento',
  pos_venda: 'pós-venda',
};

async function generateLiveSuggestion(opts: {
  lastClientMessage?: string;
  draftText?: string;
  saleStage?: string;
  userId: string;
  profile?: { atividade?: string; foco?: string; ajuda?: string; tom?: string } | null;
  agenda?: Array<{ title: string; remind_at: string | null }>;
}): Promise<{ content: string; modelVersion: string }> {
  const stageLabel = opts.saleStage ? (STAGE_LABELS[opts.saleStage] ?? opts.saleStage) : 'indefinido';

  // Fase 1: instruções da identidade, sempre com fallback aos defaults.
  const atuacao = opts.profile?.atividade ?? 'atendimento';
  const foco = opts.profile?.foco?.trim() || 'avançar a conversa em direção ao pedido';
  const tom = opts.profile?.tom ?? 'consultivo';

  // Fase 2: compromisso JÁ marcado com este contato entra no prompt para o
  // motor mencioná-lo em vez de sugerir marcar de novo.
  const agendaBlock = (opts.agenda ?? []).length > 0
    ? `Já existe(m) ${opts.agenda!.length} compromisso(s) marcado(s) com este contato: ${opts.agenda!
        .map((a) => `${a.title}${a.remind_at ? ` (${new Date(a.remind_at).toLocaleString('pt-BR')})` : ''}`)
        .join('; ')}. Mencione o compromisso existente quando for relevante, em vez de sugerir marcar outro.`
    : '';

  // Fase 4: o treino da atuação (instruções e objeções do perfil) entra no
  // prompt do mesmo jeito que entra na porta única — uma fonte só.
  const treino = playbookPromptBlock(playbookFor(atuacao));

  const system = `Você é o Copiloto RADAR, assistente de vendas de brindes corporativos B2B.
Atuação do vendedor que você assiste: ${atuacao}.
Foco principal dele: ${foco}.
Tom preferido de comunicação: ${tom}.
${treino}
Analise o contexto da conversa e dê UMA sugestão objetiva para o vendedor avançar no estágio de ${stageLabel}.
A sugestão deve ser direta (máx. 120 caracteres), acionável, específica para o momento da conversa e ajustada ao foco e ao tom declarados.
${agendaBlock}
Responda APENAS com o texto da sugestão, sem prefixos, aspas ou explicação.`;

  const userContent = [
    opts.lastClientMessage ? `Última mensagem do cliente: "${opts.lastClientMessage}"` : null,
    opts.draftText ? `Rascunho do vendedor: "${opts.draftText}"` : null,
  ].filter(Boolean).join('\n') || `Estágio atual: ${stageLabel}. Sugira uma próxima ação.`;

  try {
    const { response, data } = await generateWithRouting({
      purpose: 'copilot',
      functionName: 'copilot-live',
      userId: opts.userId,
      system,
      messages: [{ role: 'user', content: userContent }],
      temperature: 0.4,
    });

    if (!response.ok || !data) {
      return fallbackSuggestion(opts.saleStage);
    }

    const content = (data as { choices?: Array<{ message?: { content?: unknown } }> })
      .choices?.[0]?.message?.content;
    const text = typeof content === 'string' ? content.trim().slice(0, 200) : '';

    if (!text) return fallbackSuggestion(opts.saleStage);

    const modelUsed = (data as { model?: string }).model ?? 'unknown';
    return { content: text, modelVersion: modelUsed };
  } catch {
    return fallbackSuggestion(opts.saleStage);
  }
}

function fallbackSuggestion(stage?: string): { content: string; modelVersion: string } {
  const fallbacks: Record<string, string> = {
    qualificacao: 'Pergunte sobre o evento e o número de participantes.',
    apresentacao: 'Apresente até 3 opções alinhadas ao orçamento do cliente.',
    negociacao: 'Destaque o custo por uso — não o custo total.',
    fechamento: 'Pergunte o que falta para avançar com o pedido.',
    pos_venda: 'Confirme a satisfação e solicite indicação.',
  };
  return {
    content: fallbacks[stage ?? ''] ?? 'Qualifique o lead com perguntas abertas.',
    modelVersion: 'fallback-v1',
  };
}
