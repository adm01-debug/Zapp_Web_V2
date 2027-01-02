import type { TalkXCampaign } from '@/hooks/integrations/useTalkX';

export const HELP_QUICK_GUIDE_ID = 'guias/guia-rapido';

/** O rascunho mexido por último por quem está usando a tela. */
export function latestOwnDraft(campaigns: TalkXCampaign[], profileId: string | undefined): TalkXCampaign | null {
  if (!profileId) return null;
  return campaigns
    .filter((campaign) => campaign.status === 'draft' && (campaign.owner ?? campaign.created_by) === profileId)
    .reduce<TalkXCampaign | null>(
      (latest, campaign) => (!latest || campaign.updated_at > latest.updated_at ? campaign : latest),
      null,
    );
}
