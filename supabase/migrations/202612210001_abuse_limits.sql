-- Saff: limits for a public launch. Longer invite codes, throttled joins, caps on circles and nudges,
-- a floor on recorded dates, and settings stored from known keys only.
-- Run once after 202610160001_characters.sql.

-- New and rotated invite codes: 10 characters from an alphabet without look-alikes (no I, L, O, 0, 1),
-- about 49 bits. Existing 8-character codes keep working; they are only replaced when a code rotates.
-- Randomness comes from gen_random_uuid() (pgcrypto is not needed): two bytes per character from the
-- fully random bytes of two v4 UUIDs, so the modulo bias is negligible.
create function public.new_invite_code() returns text language plpgsql volatile security definer set search_path='' as $$
declare alphabet constant text:='ABCDEFGHJKMNPQRSTUVWXYZ23456789';bytes bytea:=uuid_send(gen_random_uuid())||uuid_send(gen_random_uuid());i int;result text:='';
begin
 foreach i in array array[0,2,4,9,11,16,18,20,25,27] loop
  result:=result||substr(alphabet,((get_byte(bytes,i)*256+get_byte(bytes,i+1))%31)+1,1);
 end loop;
 return result;
end;$$;
alter table public.circle_invites alter column code set default public.new_invite_code();

-- Recent attempts that count toward a limit. Only the RPCs below read or write it.
create table public.rate_events(user_id uuid not null references public.profiles(id) on delete cascade,kind text not null check(kind in ('join_failed','nudge')),created_at timestamptz not null default now());
create index rate_events_idx on public.rate_events(user_id,kind,created_at);
alter table public.rate_events enable row level security;
revoke all on public.rate_events from anon,authenticated;
grant all on public.rate_events to service_role;

-- Caps: 10 circles as admin, 30 circles in all, 50 members per circle.
create or replace function public.create_circle(p_name text) returns uuid language plpgsql security definer set search_path='' as $$ declare result uuid;begin
 if auth.uid() is null then raise exception 'Sign in first';end if;
 if char_length(trim(coalesce(p_name,''))) not between 2 and 60 then raise exception 'Enter a circle name between 2 and 60 characters';end if;
 -- Serialises this person's own requests so the counts below cannot be raced.
 perform 1 from public.profiles where id=auth.uid() for update;
 if (select count(*) from public.circles where owner=auth.uid())>=10 then raise exception 'You can be the admin of up to 10 circles. Leave one before creating another.';end if;
 if (select count(*) from public.circle_members where user_id=auth.uid())>=30 then raise exception 'You can be in up to 30 circles. Leave one before creating another.';end if;
 insert into public.circles(name,owner) values(trim(p_name),auth.uid()) returning id into result;
 insert into public.circle_members(circle_id,user_id) values(result,auth.uid());
 insert into public.circle_invites(circle_id,code) values(result,public.new_invite_code());
 return result;
end;$$;

-- A wrong code is returned as {"error": ...} instead of raised, so the failed attempt is committed and
-- counts toward the limit: 10 failed attempts per person per 15 minutes. Success returns null.
drop function public.join_circle(text);
create function public.join_circle(p_code text) returns jsonb language plpgsql security definer set search_path='' as $$ declare target uuid;begin
 if auth.uid() is null then raise exception 'Sign in first';end if;
 perform 1 from public.profiles where id=auth.uid() for update;
 if (select count(*) from public.rate_events where user_id=auth.uid() and kind='join_failed' and created_at>now()-interval '15 minutes')>=10 then raise exception 'Too many attempts. Please wait a few minutes and try again.';end if;
 select circle_id into target from public.circle_invites where code=upper(trim(p_code));
 if target is null then
  delete from public.rate_events where user_id=auth.uid() and kind='join_failed' and created_at<=now()-interval '15 minutes';
  insert into public.rate_events(user_id,kind) values(auth.uid(),'join_failed');
  return jsonb_build_object('error','That invite code was not found');
 end if;
 if exists(select 1 from public.circle_members where circle_id=target and user_id=auth.uid()) then return null;end if;
 perform 1 from public.circles where id=target for update;
 if (select count(*) from public.circle_members where user_id=auth.uid())>=30 then raise exception 'You can be in up to 30 circles. Leave one before joining another.';end if;
 if (select count(*) from public.circle_members where circle_id=target)>=50 then raise exception 'This circle is full. A circle can have up to 50 members.';end if;
 insert into public.circle_members(circle_id,user_id) values(target,auth.uid()) on conflict do nothing;
 return null;
end;$$;

-- Same as before; rotated codes use the new format.
create or replace function public.leave_circle(p_circle uuid) returns void language plpgsql security definer set search_path='' as $$ declare owner_id uuid;replacement uuid;begin
 select owner into owner_id from public.circles where id=p_circle for update;
 if not exists(select 1 from public.circle_members where circle_id=p_circle and user_id=auth.uid()) then raise exception 'You are not a member';end if;
 delete from public.circle_members where circle_id=p_circle and user_id=auth.uid();
 if owner_id=auth.uid() then select user_id into replacement from public.circle_members where circle_id=p_circle order by joined_at limit 1;
 if replacement is null then delete from public.circles where id=p_circle;else update public.circles set owner=replacement where id=p_circle;update public.circle_invites set code=public.new_invite_code() where circle_id=p_circle;end if;end if;
end;$$;
create or replace function public.set_circle_invites(p_circle uuid,p_allowed boolean) returns void language plpgsql security definer set search_path='' as $$ declare was boolean;begin
 if auth.uid() is null then raise exception 'Sign in first';end if;
 if p_allowed is null then raise exception 'Choose whether members can invite';end if;
 select members_can_invite into was from public.circles where id=p_circle and owner=auth.uid() for update;
 if not found then raise exception 'Only the circle admin can change who invites';end if;
 update public.circles set members_can_invite=p_allowed where id=p_circle;
 if was and not p_allowed then update public.circle_invites set code=public.new_invite_code() where circle_id=p_circle;end if;
end;$$;
create or replace function public.reset_circle_code(p_circle uuid) returns text language plpgsql security definer set search_path='' as $$ declare result text;begin
 if auth.uid() is null then raise exception 'Sign in first';end if;
 if not exists(select 1 from public.circles where id=p_circle and owner=auth.uid()) then raise exception 'Only the circle admin can reset the invite code';end if;
 update public.circle_invites set code=public.new_invite_code() where circle_id=p_circle returning code into result;
 return result;
end;$$;

-- At most 30 nudges per sender per day, counted in the sender's own timezone.
create or replace function public.send_nudge(p_recipient uuid,p_prayer text) returns void language plpgsql security definer set search_path='' as $$ declare prefs jsonb;sender_tz text;local_day date;start_time timestamptz;begin
 if auth.uid() is null or auth.uid()=p_recipient or not public.shares_circle(p_recipient) then raise exception 'You must share a circle';end if;
 select settings->>'timezone' into sender_tz from public.profiles where id=auth.uid() for update;
 if (select count(*) from public.rate_events where user_id=auth.uid() and kind='nudge' and created_at>=(date_trunc('day',now() at time zone sender_tz) at time zone sender_tz))>=30 then raise exception 'You have sent 30 gentle nudges today. You can send more tomorrow.';end if;
 select settings into prefs from public.profiles where id=p_recipient;
 if not coalesce((prefs->>'nudges')::boolean,false) then raise exception 'This member has paused gentle nudges';end if;
 local_day=(now() at time zone (prefs->>'timezone'))::date;
 select starts_at into start_time from public.prayer_schedule where user_id=p_recipient and date=local_day and prayer=p_prayer;
 if start_time is null then raise exception 'Prayer times are being prepared. Please try again shortly';end if;
 if start_time>now() then raise exception 'That prayer is not due for this member yet';end if;
 if exists(select 1 from public.prayer_records where user_id=p_recipient and date=local_day and prayer=p_prayer) then raise exception 'This prayer is already recorded';end if;
 insert into public.notification_jobs(user_id,date,prayer,kind,sender,due_at) values(p_recipient,local_day,p_prayer,'nudge',auth.uid(),now()) on conflict do nothing;
 if not found then raise exception 'A gentle reminder has already been sent for this prayer';end if;
 delete from public.rate_events where user_id=auth.uid() and kind='nudge' and created_at<now()-interval '2 days';
 insert into public.rate_events(user_id,kind) values(auth.uid(),'nudge');
end;$$;

-- Only the five prayers, and only days from 400 days ago (the app shows 12 months) to today.
-- Unmarking an older day stays allowed, so stray old records can still be removed.
create or replace function public.set_prayer(p_date date,p_prayer text,p_done boolean) returns void language plpgsql security definer set search_path='' as $$
declare tz text;today date;
begin
 select settings->>'timezone' into tz from public.profiles where id=auth.uid();if tz is null then raise exception 'Sign in first';end if;
 if p_prayer is null or p_prayer not in ('fajr','dhuhr','asr','maghrib','isha') then raise exception 'Choose one of the five prayers';end if;
 if p_date is null then raise exception 'Choose a day';end if;
 today:=(now() at time zone tz)::date;
 if p_date>today then raise exception 'Future days cannot be recorded';end if;
 if p_done and p_date<today-400 then raise exception 'Prayers older than 400 days cannot be recorded';end if;
 if p_done then insert into public.prayer_records(user_id,date,prayer,timezone) values(auth.uid(),p_date,p_prayer,tz) on conflict(user_id,date,prayer) do update set updated_at=now();
 else delete from public.prayer_records where user_id=auth.uid() and date=p_date and prayer=p_prayer;end if;
end;$$;

-- Stores known keys only: name and city trimmed, numbers normalised, reminderPrayers distinct.
-- onboarded and gender stay optional and are kept only when sent, as before.
create or replace function public.save_settings(p_settings jsonb) returns void language plpgsql security definer set search_path='' as $$
declare clean jsonb;person text:=trim(p_settings->>'name');place text:=trim(p_settings->>'city');
begin
 if auth.uid() is null then raise exception 'Sign in first';end if;
 if jsonb_typeof(p_settings) is distinct from 'object' then raise exception 'Invalid settings';end if;
 if person is null or char_length(person) not between 1 and 50 then raise exception 'Enter a name between 1 and 50 characters';end if;
 if not exists(select 1 from pg_timezone_names where name=p_settings->>'timezone') then raise exception 'Choose a valid timezone';end if;
 if jsonb_typeof(p_settings->'latitude') is distinct from 'number' or jsonb_typeof(p_settings->'longitude') is distinct from 'number' then raise exception 'Invalid coordinates';end if;
 if (p_settings->>'latitude')::float8 not between -90 and 90 or (p_settings->>'longitude')::float8 not between -180 and 180 then raise exception 'Invalid coordinates';end if;
 if p_settings->>'method' is null or p_settings->>'method' not in ('Karachi','MuslimWorldLeague','Egyptian','UmmAlQura','Dubai','MoonsightingCommittee','NorthAmerica','Singapore','Tehran','Turkey') then raise exception 'Invalid calculation method';end if;
 if p_settings->>'offset' is null or p_settings->>'offset' not in ('0','5','15','30') then raise exception 'Invalid reminder offset';end if;
 if jsonb_typeof(p_settings->'reminderPrayers') is distinct from 'array'
  or exists(select 1 from jsonb_array_elements(p_settings->'reminderPrayers') p where jsonb_typeof(p) is distinct from 'string' or p#>>'{}' not in ('fajr','dhuhr','asr','maghrib','isha'))
  or (select count(*) from jsonb_array_elements(p_settings->'reminderPrayers'))<>(select count(distinct p) from jsonb_array_elements(p_settings->'reminderPrayers') p)
 then raise exception 'Invalid prayer selection';end if;
 if place is null or char_length(place) not between 1 and 80 then raise exception 'Enter a city or location name up to 80 characters';end if;
 if p_settings ? 'gender' and coalesce(p_settings->>'gender','') not in ('male','female') then raise exception 'Choose male or female';end if;
 if jsonb_typeof(p_settings->'reminders') is distinct from 'boolean' or jsonb_typeof(p_settings->'nudges') is distinct from 'boolean' or jsonb_typeof(p_settings->'hanafi') is distinct from 'boolean' or (p_settings ? 'onboarded' and jsonb_typeof(p_settings->'onboarded') is distinct from 'boolean') then raise exception 'Invalid preferences';end if;
 clean:=jsonb_build_object('name',person,'city',place,'latitude',(p_settings->>'latitude')::float8,'longitude',(p_settings->>'longitude')::float8,'timezone',p_settings->>'timezone','method',p_settings->>'method','hanafi',p_settings->'hanafi','reminders',p_settings->'reminders','nudges',p_settings->'nudges','offset',(p_settings->>'offset')::int,'reminderPrayers',p_settings->'reminderPrayers');
 if p_settings ? 'onboarded' then clean:=clean||jsonb_build_object('onboarded',p_settings->'onboarded');end if;
 if p_settings ? 'gender' then clean:=clean||jsonb_build_object('gender',p_settings->>'gender');end if;
 update public.profiles set settings=clean where id=auth.uid();
 delete from public.prayer_schedule where user_id=auth.uid();
 delete from public.notification_jobs where user_id=auth.uid() and kind='scheduled' and status='pending';
end;$$;

-- Hosted Supabase grants new functions to anon by default; re-state access for every function above.
revoke execute on function public.new_invite_code(),public.create_circle(text),public.join_circle(text),public.leave_circle(uuid),public.set_circle_invites(uuid,boolean),public.reset_circle_code(uuid),public.send_nudge(uuid,text),public.set_prayer(date,text,boolean),public.save_settings(jsonb) from public,anon,authenticated;
grant execute on function public.create_circle(text),public.join_circle(text),public.leave_circle(uuid),public.set_circle_invites(uuid,boolean),public.reset_circle_code(uuid),public.send_nudge(uuid,text),public.set_prayer(date,text,boolean),public.save_settings(jsonb) to authenticated;
grant execute on function public.new_invite_code() to service_role;
