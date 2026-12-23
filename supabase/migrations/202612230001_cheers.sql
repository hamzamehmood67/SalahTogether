-- Saff: cheers, a kind word from one circle member to another. One of three words, once per person per
-- day, seen only by the two of them. Shown for seven days, deleted after 30, never sent as a notification.
-- Run once after 202612210002_worker.sql. Until then the app hides cheers.
create table public.cheers(
 id uuid primary key default gen_random_uuid(),
 sender uuid not null references public.profiles(id) on delete cascade,
 recipient uuid not null references public.profiles(id) on delete cascade,
 -- The recipient's local date when it was sent.
 day date not null,
 kind text not null check(kind in ('mashallah','barakallah','dua')),
 created_at timestamptz not null default now(),
 check(sender<>recipient),
 unique(recipient,day,sender)
);
create index cheers_sender_idx on public.cheers(sender,created_at);
create index cheers_day_idx on public.cheers(day);
-- Only the two functions below read or write it; there is no policy on purpose.
alter table public.cheers enable row level security;
revoke all on public.cheers from public,anon,authenticated;
grant all on public.cheers to service_role;

-- Sending again on the recipient's same day changes the word. At most 50 people a day, counted in the
-- sender's own timezone: enough for everyone in the largest circle. Changing a word does not count.
create function public.send_cheer(p_recipient uuid,p_kind text) returns jsonb language plpgsql security definer set search_path='' as $$
declare sender_tz text;local_day date;saved public.cheers;begin
 if auth.uid() is null then raise exception 'Sign in first';end if;
 if p_kind is null or p_kind not in ('mashallah','barakallah','dua') then raise exception 'Choose one of the three kind words';end if;
 if p_recipient=auth.uid() then raise exception 'Kind words are for the other people in your circles';end if;
 if p_recipient is null or not public.shares_circle(p_recipient) then raise exception 'You can only send a kind word to someone in your circles';end if;
 -- Serialises this person's own requests so the count below cannot be raced. Not "for update": the insert
 -- checks both profiles through its foreign keys, so two people sending to each other would deadlock.
 select settings->>'timezone' into sender_tz from public.profiles where id=auth.uid() for no key update;
 select (now() at time zone (settings->>'timezone'))::date into local_day from public.profiles where id=p_recipient;
 update public.cheers set kind=p_kind where sender=auth.uid() and recipient=p_recipient and day=local_day returning * into saved;
 if saved.id is null then
  if (select count(*) from public.cheers where sender=auth.uid() and created_at>=(date_trunc('day',now() at time zone sender_tz) at time zone sender_tz))>=50 then raise exception 'You have sent kind words to 50 people today. You can send more tomorrow.';end if;
  insert into public.cheers(sender,recipient,day,kind) values(auth.uid(),p_recipient,local_day,p_kind) returning * into saved;
 end if;
 return jsonb_build_object('id',saved.id,'from',saved.sender,'to',saved.recipient,'day',saved.day,'kind',saved.kind,'at',saved.created_at);
end;$$;

-- What you received in the last seven days from people you still share a circle with (newest first), each
-- with whether you have sent that person one since, and what you sent each person on their current day.
-- "today" is your own local date.
-- Also deletes cheers older than 30 days, at most 1000 a call: the app calls this whenever anyone has
-- Saff open, so nothing else needs to be scheduled.
create function public.get_cheers() returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare local_day date;begin
 select (now() at time zone (settings->>'timezone'))::date into local_day from public.profiles where id=auth.uid();
 if local_day is null then raise exception 'Sign in first';end if;
 delete from public.cheers where id in (select id from public.cheers where day<current_date-30 limit 1000 for update skip locked);
 return jsonb_build_object(
  'today',local_day,
  'received',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'from',c.sender,'to',c.recipient,'day',c.day,'kind',c.kind,'at',c.created_at,'answered',exists(select 1 from public.cheers mine where mine.sender=auth.uid() and mine.recipient=c.sender and mine.created_at>c.created_at)) order by c.created_at desc,c.id)
   from public.cheers c where c.recipient=auth.uid() and c.day>local_day-7 and public.shares_circle(c.sender)),'[]'::jsonb),
  'sent',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'from',c.sender,'to',c.recipient,'day',c.day,'kind',c.kind,'at',c.created_at) order by c.created_at desc,c.id)
   from public.cheers c join public.profiles p on p.id=c.recipient where c.sender=auth.uid() and c.day=(now() at time zone (p.settings->>'timezone'))::date and public.shares_circle(c.recipient)),'[]'::jsonb));
end;$$;

-- Hosted Supabase grants new functions to anon by default.
revoke execute on function public.send_cheer(uuid,text),public.get_cheers() from public,anon,authenticated;
grant execute on function public.send_cheer(uuid,text),public.get_cheers() to authenticated;
