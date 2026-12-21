insert into public.talkx_data_jobs (job, interval_minutes, enabled)
values ('recompute_purchase_metrics', 1440, true)
on conflict (job) do update
  set enabled = true,
      interval_minutes = 1440,
      updated_at = now()
