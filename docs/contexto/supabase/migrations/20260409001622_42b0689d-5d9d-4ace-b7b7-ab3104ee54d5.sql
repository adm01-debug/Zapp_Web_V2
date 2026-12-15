ALTER TABLE public.talkx_campaigns
  ADD COLUMN IF NOT EXISTS media_url TEXT,
  ADD COLUMN IF NOT EXISTS media_type TEXT,
  ADD COLUMN IF NOT EXISTS scheduled_at TIMESTAMPTZ;
