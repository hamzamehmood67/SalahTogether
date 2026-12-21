-- Saff: reminder worker at scale. Indexes for the worker's lookups and cleanup, exhausted jobs
-- that no longer stay "processing" forever, old-row cleanup, and a lease so overlapping runs exit early.
-- Every function here is for the service-role worker only.
create index if not exists push_subscriptions_user_idx on public.push_subscriptions(user_id);
create index if not exists notification_jobs_sender_idx on public.notification_jobs(sender);
create index if not exists notification_jobs_date_idx on public.notification_jobs(date);
create index if not exists prayer_schedule_date_idx on public.prayer_schedule(date);
create index if not exists circles_owner_idx on public.circles(owner);

-- A job whose third attempt crashed used to stay "processing" because the claim requires attempts<3.
-- Once its lease runs out it is marked expired; then the claim works as before.
create or replace function public.claim_notification_jobs() returns setof public.notification_jobs language plpgsql security definer set search_path='' as $$
begin
 update public.notification_jobs set status='expired',last_error=coalesce(last_error,'Gave up after 3 attempts')
 where attempts>=3 and (status='pending' or (status='processing' and claimed_at<now()-interval '5 minutes'));
 return query update public.notification_jobs set status='processing',claimed_at=now(),attempts=attempts+1 where id in (select id from public.notification_jobs where due_at<=now() and attempts<3 and (status='pending' or (status='processing' and claimed_at<now()-interval '5 minutes')) order by due_at for update skip locked limit 100) returning *;
end;$$;

-- Schedule rows older than 3 days and jobs older than 14 days are no longer read by anything.
-- Each call deletes at most 10000 of each, so a backlog is cleared over a few runs.
create function public.cleanup_notifications() returns jsonb language plpgsql security definer set search_path='' as $$
declare schedule_count integer;job_count integer;begin
 delete from public.prayer_schedule where (user_id,date,prayer) in (select user_id,date,prayer from public.prayer_schedule where date<current_date-3 limit 10000);
 get diagnostics schedule_count=row_count;
 delete from public.notification_jobs where id in (select id from public.notification_jobs where date<current_date-14 limit 10000);
 get diagnostics job_count=row_count;
 return jsonb_build_object('schedule',schedule_count,'jobs',job_count);
end;$$;

-- One row per worker. A run takes the lease only when it is free or has expired, so a run that
-- starts while another still holds it returns false and exits. Leases expire on their own.
create table public.worker_leases(name text primary key,expires_at timestamptz not null);
alter table public.worker_leases enable row level security;
revoke all on public.worker_leases from public,anon,authenticated;
grant all on public.worker_leases to service_role;
create function public.try_worker_lease(p_seconds integer) returns boolean language plpgsql security definer set search_path='' as $$
declare taken boolean;begin
 if p_seconds is null or p_seconds<1 or p_seconds>600 then raise exception 'A lease lasts 1 to 600 seconds';end if;
 insert into public.worker_leases(name,expires_at) values('reminders',now()+make_interval(secs=>p_seconds))
 on conflict(name) do update set expires_at=excluded.expires_at where public.worker_leases.expires_at<=now()
 returning true into taken;
 return coalesce(taken,false);
end;$$;

revoke execute on function public.claim_notification_jobs(),public.cleanup_notifications(),public.try_worker_lease(integer) from public,anon,authenticated;
grant execute on function public.claim_notification_jobs(),public.cleanup_notifications(),public.try_worker_lease(integer) to service_role;
