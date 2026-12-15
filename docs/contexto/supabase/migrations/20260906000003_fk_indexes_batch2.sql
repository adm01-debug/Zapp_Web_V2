CREATE INDEX idx_agent_skills_profile_id ON public.agent_skills(profile_id)

CREATE INDEX idx_agent_visibility_grants_agent_id ON public.agent_visibility_grants(agent_id)

CREATE INDEX idx_audio_meme_favorites_user_id ON public.audio_meme_favorites(user_id)

CREATE INDEX idx_audit_logs_user_id ON public.audit_logs(user_id)

CREATE INDEX idx_business_hours_whatsapp_connection_id ON public.business_hours(whatsapp_connection_id)

CREATE INDEX idx_campaign_contacts_campaign_id ON public.campaign_contacts(campaign_id)

CREATE INDEX idx_contact_custom_fields_contact_id ON public.contact_custom_fields(contact_id)

CREATE INDEX idx_contact_tags_contact_id ON public.contact_tags(contact_id)

CREATE INDEX idx_conversation_analyses_contact_id ON public.conversation_analyses(contact_id)

CREATE INDEX idx_conversation_events_contact_id ON public.conversation_events(contact_id)

CREATE INDEX idx_email_attachments_email_message_id ON public.email_attachments(email_message_id)

CREATE INDEX idx_email_labels_gmail_account_id ON public.email_labels(gmail_account_id)

CREATE INDEX idx_email_messages_gmail_account_id ON public.email_messages(gmail_account_id)

CREATE INDEX idx_email_messages_thread_id ON public.email_messages(thread_id)

CREATE INDEX idx_email_threads_gmail_account_id ON public.email_threads(gmail_account_id)

CREATE INDEX idx_favorite_contacts_contact_id ON public.favorite_contacts(contact_id)

CREATE INDEX idx_feature_flags_updated_by ON public.feature_flags(updated_by)

CREATE INDEX idx_goals_configurations_profile_id ON public.goals_configurations(profile_id)

CREATE INDEX idx_goals_configurations_queue_id ON public.goals_configurations(queue_id)

CREATE INDEX idx_message_reactions_message_id ON public.message_reactions(message_id)

CREATE INDEX idx_messages_contact_id ON public.messages(contact_id)

CREATE INDEX idx_messages_whatsapp_connection_id ON public.messages(whatsapp_connection_id)

CREATE INDEX idx_pinned_conversations_contact_id ON public.pinned_conversations(contact_id)

CREATE INDEX idx_queue_members_queue_id ON public.queue_members(queue_id)

CREATE INDEX idx_queue_skill_requirements_queue_id ON public.queue_skill_requirements(queue_id)

CREATE INDEX idx_talkx_recipients_campaign_id ON public.talkx_recipients(campaign_id)

CREATE INDEX idx_team_conversation_members_conversation_id ON public.team_conversation_members(conversation_id)

CREATE INDEX idx_team_message_reactions_message_id ON public.team_message_reactions(message_id)

CREATE INDEX idx_team_messages_conversation_id ON public.team_messages(conversation_id)

CREATE INDEX idx_user_roles_user_id ON public.user_roles(user_id)

CREATE INDEX idx_whatsapp_connection_queues_whatsapp_connection_id ON public.whatsapp_connection_queues(whatsapp_connection_id)
