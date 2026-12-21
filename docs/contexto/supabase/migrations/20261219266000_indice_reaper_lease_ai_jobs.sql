create index if not exists idx_ai_jobs_lease_reaper
  on public.ai_jobs (lease_expires_at)
  where status in ('running', 'partial') and lease_expires_at is not null
