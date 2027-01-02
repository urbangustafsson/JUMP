-- Bandstudio 7.0.0-beta.1: additive, no edits/drops to existing jump_books, profiles, setlists or storage.
-- Run manually in the existing project after backup. Do not remove on frontend rollback.
begin;
create table if not exists public.jump_midi70 (
 owner uuid not null references auth.users(id) on delete cascade,
 song_id text not null check(length(song_id) between 1 and 120),
 revision bigint not null check(revision>=1),
 project jsonb not null check (jsonb_typeof(project)='object' AND project->>'v'='1' AND octet_length(project::text)<=4194304),
 updated_at timestamptz not null default now(),
 primary key(owner,song_id)
);
alter table public.jump_midi70 enable row level security;
revoke all on public.jump_midi70 from anon, authenticated;
grant select,insert,update on public.jump_midi70 to authenticated;
drop policy if exists midi70_read on public.jump_midi70;
create policy midi70_read on public.jump_midi70 for select to authenticated using (owner=(select auth.uid()) and exists(select 1 from public.jump_profiles p where p.id=(select auth.uid()) and p.enabled));
drop policy if exists midi70_insert on public.jump_midi70;
create policy midi70_insert on public.jump_midi70 for insert to authenticated with check (owner=(select auth.uid()) and revision=1 and exists(select 1 from public.jump_profiles p where p.id=(select auth.uid()) and p.enabled));
drop policy if exists midi70_update on public.jump_midi70;
create policy midi70_update on public.jump_midi70 for update to authenticated using (owner=(select auth.uid()) and exists(select 1 from public.jump_profiles p where p.id=(select auth.uid()) and p.enabled)) with check (owner=(select auth.uid()) and exists(select 1 from public.jump_profiles p where p.id=(select auth.uid()) and p.enabled));
create or replace function public.jump_midi70_revision() returns trigger language plpgsql set search_path='' as $$
begin
 if new.owner<>old.owner or new.song_id<>old.song_id or new.revision<>old.revision+1 then raise exception 'MIDI-project revision conflict'; end if;
 new.updated_at=now();return new;
end $$;
revoke all on function public.jump_midi70_revision() from public;
drop trigger if exists midi70_revision on public.jump_midi70;
create trigger midi70_revision before update on public.jump_midi70 for each row execute function public.jump_midi70_revision();

-- Prune only explicit tombstones in the user's latest saved library.
-- Locks the setlist row via UPDATE; does not write a stale client list.
create or replace function public.jump_prune_deleted_sets70()
returns boolean language sql security invoker set search_path='' as $$
 with removed as (
  select coalesce(array_agg(x->>'uid41') filter (where x ? 'uid41'),array[]::text[]) ids
  from public.jump_books b cross join lateral jsonb_array_elements(b.songs::jsonb) x
  where b.owner=auth.uid() and x ? 'removed' and x->>'removed' is not null
   and x->>'removed' not in ('false','0','')
 )
 update public.jump_setlists sl
 set lists=(
  select coalesce(jsonb_agg(
    case when jsonb_typeof(l.value->'songs')='array'
    then jsonb_set(l.value,'{songs}',coalesce((
      select jsonb_agg(e.value order by e.ord)
      from jsonb_array_elements(l.value->'songs') with ordinality as e(value,ord)
      where not (coalesce(case when jsonb_typeof(e.value)='string' then e.value #>> '{}' else e.value->>'id' end,'')=any(r.ids))
    ),'[]'::jsonb))
    else l.value end order by l.ord),'[]'::jsonb)
  from jsonb_array_elements(sl.lists::jsonb) with ordinality as l(value,ord)
 )
 from removed r
 where sl.owner=auth.uid() and cardinality(r.ids)>0
 returning true
$$;
revoke all on function public.jump_prune_deleted_sets70() from public,anon;
grant execute on function public.jump_prune_deleted_sets70() to authenticated;

-- Explicit release-only 10-minute authorization, grantable only by active admin to self.
create table if not exists public.jump_release_unlock70 (
 actor uuid not null references auth.users(id) on delete cascade,
 session_id text not null,
 until_at timestamptz not null,
 primary key(actor,session_id)
);
alter table public.jump_release_unlock70 enable row level security;
revoke all on public.jump_release_unlock70 from anon, authenticated;
create or replace function public.jump_release_unlock70(turn_on boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare person uuid:=auth.uid(); sess text:=auth.jwt()->>'session_id';
begin
 if person is null or sess is null or not exists(select 1 from public.jump_profiles p where p.id=person and p.enabled and p.is_admin) then raise exception 'Admin required' using errcode='42501';end if;
 if turn_on then
  insert into public.jump_release_unlock70(actor,session_id,until_at) values(person,sess,now()+interval '10 minutes')
  on conflict(actor,session_id) do update set until_at=excluded.until_at;
 else delete from public.jump_release_unlock70 where actor=person and session_id=sess;end if;
 return turn_on;
end $$;
revoke all on function public.jump_release_unlock70(boolean) from public,anon;
grant execute on function public.jump_release_unlock70(boolean) to authenticated;
create or replace function public.jump_release_access70()
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.jump_profiles p join public.jump_release_unlock70 u on u.actor=p.id where p.id=auth.uid() and p.enabled and p.is_admin and u.session_id=auth.jwt()->>'session_id' and u.until_at>now())
$$;
revoke all on function public.jump_release_access70() from public,anon;
grant execute on function public.jump_release_access70() to authenticated;
create table if not exists public.jump_release_log70(
 id bigint generated always as identity primary key,
 actor uuid not null,
 stage text not null check(stage in ('staged','dispatched','failed')),
 channel text not null check(channel in ('beta','stable')),
 version text not null,
 detail text not null default '',
 created_at timestamptz not null default now()
);
alter table public.jump_release_log70 enable row level security;
revoke all on public.jump_release_log70 from anon,authenticated;
grant select on public.jump_release_log70 to authenticated;
drop policy if exists release70_log_read on public.jump_release_log70;
create policy release70_log_read on public.jump_release_log70 for select to authenticated using ((select public.jump_release_access70()));
-- Server writes after independently checking user role + server release unlock.
grant all on public.jump_release_log70 to service_role;
grant usage,select on sequence public.jump_release_log70_id_seq to service_role;
commit;
