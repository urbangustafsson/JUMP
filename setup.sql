-- J.U.M.P | Endast för ett nytt, separat Supabase-projekt.
-- Skapa en bekräftad användare först. Ersätt adressen nedan och kör hela filen en gång.
begin;
do $guard$
begin
 if to_regnamespace('jump_internal') is not null
 or exists(select from pg_class where relnamespace='public'::regnamespace and left(relname,5)='jump_')
 or exists(select from pg_proc where pronamespace='public'::regnamespace and left(proname,5)='jump_')
 or exists(select from storage.buckets where id in ('jump-private','jump-chat-files'))
 then raise exception 'JUMP finns redan. Avbryter utan ändringar.'; end if;
end $guard$;

-- Låtbibliotek och ljudfiler
create table public.jump_books (
 owner uuid primary key default auth.uid() references auth.users on delete cascade,
 rev integer not null default 1,
 songs jsonb not null
);
alter table public.jump_books enable row level security;
revoke all on public.jump_books from anon, public, authenticated;
grant select,insert,update on public.jump_books to authenticated;
create policy own_book on public.jump_books for all to authenticated
 using (owner=auth.uid()) with check (owner=auth.uid());
insert into storage.buckets(id,name,public) values('jump-private','jump-private',false);
create policy jump_read on storage.objects for select to authenticated
 using (bucket_id='jump-private' and (storage.foldername(name))[1]=auth.uid()::text);
create policy jump_write on storage.objects for insert to authenticated
 with check (bucket_id='jump-private' and (storage.foldername(name))[1]=auth.uid()::text);

-- Medlemmar och banddelning
create schema jump_internal;
revoke all on schema jump_internal from public,anon;
grant usage on schema jump_internal to authenticated;
create table public.jump_profiles(
 id uuid primary key references auth.users(id) on delete cascade,
 display_name text not null check(length(trim(display_name)) between 1 and 64),
 enabled boolean not null default false,
 is_admin boolean not null default false);
alter table public.jump_profiles enable row level security;
revoke all on public.jump_profiles from public,anon,authenticated;
grant select,update(display_name,enabled,is_admin) on public.jump_profiles to authenticated;
insert into public.jump_profiles(id,display_name) select id,'Medlem '||left(id::text,8) from auth.users;
do $$
declare who uuid;
begin
 select id into strict who from auth.users where lower(email)=lower('admin@example.invalid') and email_confirmed_at is not null;
 update public.jump_profiles set display_name='Admin',enabled=true,is_admin=true where id=who;
exception when no_data_found or too_many_rows then raise exception 'Ange exakt ett bekräftat administratörskonto. Kontrollera e-postadressen.';
end $$;
create function jump_internal.new_member() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.jump_profiles(id,display_name) values(new.id,'Medlem '||left(new.id::text,8)) on conflict do nothing;
 return new;
end $$;
revoke all on function jump_internal.new_member() from public,anon,authenticated;
create trigger jump_new_member after insert on auth.users for each row execute function jump_internal.new_member();
create function jump_internal.active(who uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.jump_profiles where id=who and enabled)
$$;
create function jump_internal.admin_ok() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.jump_profiles where id=auth.uid() and enabled and is_admin)
$$;
revoke all on function jump_internal.active(uuid),jump_internal.admin_ok() from public,anon;
grant execute on function jump_internal.active(uuid),jump_internal.admin_ok() to authenticated;
create policy profile_read on public.jump_profiles for select to authenticated using
(id=auth.uid() or jump_internal.admin_ok() or (enabled and jump_internal.active(auth.uid())));
create policy profile_admin on public.jump_profiles for update to authenticated using
(id<>auth.uid() and jump_internal.admin_ok()) with check(id<>auth.uid() and jump_internal.admin_ok());
create policy member_library on public.jump_books as restrictive for all to authenticated
using (owner=auth.uid() and jump_internal.active(auth.uid())) with check(owner=auth.uid() and jump_internal.active(auth.uid()));
create table public.jump_shares(
 id uuid primary key default gen_random_uuid(), owner uuid not null default auth.uid() references public.jump_profiles(id) on delete cascade,
 song jsonb not null check(jsonb_typeof(song)='object' and song ? 'title'),
 paths text[] not null default '{}', created_at timestamptz not null default now());
alter table public.jump_shares enable row level security;
revoke all on public.jump_shares from public,anon,authenticated;
grant select,insert(song,paths),delete on public.jump_shares to authenticated;
create policy band_read on public.jump_shares for select to authenticated
using(jump_internal.active(auth.uid()) and jump_internal.active(owner));
create policy band_publish on public.jump_shares for insert to authenticated
with check(owner=auth.uid() and jump_internal.active(auth.uid()) and cardinality(paths)<=100);
create policy band_withdraw on public.jump_shares for delete to authenticated
using(owner=auth.uid() and jump_internal.active(auth.uid()));
create policy member_storage on storage.objects as restrictive for all to authenticated
using(bucket_id<>'jump-private' or jump_internal.active(auth.uid()))
with check(bucket_id<>'jump-private' or jump_internal.active(auth.uid()));
create policy band_audio on storage.objects for select to authenticated
using(bucket_id='jump-private' and exists(
 select 1 from public.jump_shares j where j.owner::text=split_part(storage.objects.name,'/',1)
 and storage.objects.name=any(j.paths)));

-- Chatt, profilbilder och användarinställningar
create table public.jump_chat(
 id bigint generated always as identity primary key,
 author uuid not null default auth.uid() references public.jump_profiles(id) on delete cascade,
 body text not null check(length(trim(body)) between 1 and 1500),
 sent timestamptz not null default now());
create table public.jump_prefs(
 owner uuid primary key references public.jump_profiles(id) on delete cascade,
 song integer not null check(song>=0));
create table public.jump_faces(
 owner uuid primary key references public.jump_profiles(id) on delete cascade,
 photo text check(length(photo)<120000 and photo ~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$'));
alter table public.jump_chat enable row level security;
alter table public.jump_prefs enable row level security;
alter table public.jump_faces enable row level security;
revoke all on public.jump_chat,public.jump_prefs,public.jump_faces from public,anon,authenticated;
grant select,insert(body) on public.jump_chat to authenticated;
grant select,insert,update(owner,song) on public.jump_prefs to authenticated;
grant select,insert,update(owner,photo) on public.jump_faces to authenticated;
create policy chat_read on public.jump_chat for select to authenticated using(jump_internal.active(auth.uid()));
create policy chat_write on public.jump_chat for insert to authenticated with check(author=auth.uid() and jump_internal.active(auth.uid()));
create policy own_pref on public.jump_prefs to authenticated using(owner=auth.uid() and jump_internal.active(auth.uid()));
create policy face_read on public.jump_faces for select to authenticated using(jump_internal.active(auth.uid()));
create policy own_face on public.jump_faces to authenticated using(owner=auth.uid() and jump_internal.active(auth.uid()));
create policy jump_admin_withdraw on public.jump_shares for delete to authenticated
using (jump_internal.admin_ok());

create function jump_internal.withdraw_removed()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.owner = auth.uid() then
  delete from public.jump_shares sh
  where sh.owner=new.owner and sh.song ? 'originId'
    and exists (select 1 from jsonb_array_elements(new.songs::jsonb) v
       where v->>'originId'=sh.song->>'originId' and v->>'removed' is not null)
    and not exists (select 1 from jsonb_array_elements(new.songs::jsonb) v
       where v->>'originId'=sh.song->>'originId' and v->>'removed' is null);
 end if;
 return new;
end $$;
revoke all on function jump_internal.withdraw_removed() from public,anon,authenticated;
create trigger jump_withdraw_removed after insert or update of songs on public.jump_books
for each row execute function jump_internal.withdraw_removed();
alter table public.jump_chat add column attachment text,
 add column filename text, add column bytes bigint;
alter table public.jump_chat add constraint jump_attachment_check check (
 (attachment is null and filename is null and bytes is null) or
 (attachment is not null and attachment ~ ('^'||author::text||'/[0-9a-f-]{36}$')
 and filename is not null and length(filename) between 1 and 255 and bytes is not null and bytes>0));
create unique index jump_attachment_idx on public.jump_chat(attachment) where attachment is not null;
grant insert(attachment,filename,bytes),delete on public.jump_chat to authenticated;
create policy jump_chat_remove on public.jump_chat for delete to authenticated
using (jump_internal.active(auth.uid()) and (author=auth.uid() or jump_internal.admin_ok()));

create table public.jump_seen(
 member uuid primary key references public.jump_profiles(id) on delete cascade,
 upto bigint not null default 0);
alter table public.jump_seen enable row level security;
revoke all on public.jump_seen from public,anon,authenticated;
grant select,insert,update on public.jump_seen to authenticated;
create policy jump_seen_own on public.jump_seen to authenticated
using(member=auth.uid() and jump_internal.active(auth.uid()));
create function public.jump_unread(read_id bigint default null)
returns bigint language plpgsql security invoker set search_path='' as $$
begin
 if not jump_internal.active(auth.uid()) then return 0; end if;
 if read_id is not null then
  insert into public.jump_seen as s(member,upto) values(auth.uid(),read_id)
  on conflict(member) do update set upto=greatest(s.upto,excluded.upto);
 end if;
 return (select count(*) from public.jump_chat where author<>auth.uid()
 and id>coalesce((select upto from public.jump_seen where member=auth.uid()),0));
end $$;
revoke all on function public.jump_unread(bigint) from public,anon;
grant execute on function public.jump_unread(bigint) to authenticated;

insert into storage.buckets(id,name,public) values('jump-chat-files','jump-chat-files',false)
on conflict(id) do nothing;
do $$ begin
 if exists(select 1 from storage.buckets where id='jump-chat-files' and public)
 then raise exception 'jump-chat-files måste vara privat'; end if;
end $$;
create policy jump_attachment_add on storage.objects for insert to authenticated
with check(bucket_id='jump-chat-files' and jump_internal.active(auth.uid())
 and name ~ ('^'||auth.uid()::text||'/[0-9a-f-]{36}$'));
create policy jump_attachment_read on storage.objects for select to authenticated
using(bucket_id='jump-chat-files' and jump_internal.active(auth.uid()) and
(split_part(name,'/',1)=auth.uid()::text or jump_internal.admin_ok() or
 exists(select 1 from public.jump_chat c where c.attachment=storage.objects.name)));
create policy jump_attachment_del on storage.objects for delete to authenticated
using(bucket_id='jump-chat-files' and jump_internal.active(auth.uid()) and
(split_part(name,'/',1)=auth.uid()::text or jump_internal.admin_ok()));
create function public.jump_admin_members()
returns table(id uuid,display_name text,enabled boolean,is_admin boolean,email text,last_login timestamptz, audio_bytes bigint,chat_bytes bigint)
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not coalesce(jump_internal.admin_ok(),false) then
  raise exception 'Endast administratörer' using errcode='42501';
 end if;
 return query
 select p.id,p.display_name,p.enabled,p.is_admin,u.email::text,u.last_sign_in_at,
 coalesce(sum(case when f.bucket_id='jump-private' then f.n end),0)::bigint,
 coalesce(sum(case when f.bucket_id='jump-chat-files' then f.n end),0)::bigint
 from public.jump_profiles p join auth.users u on u.id=p.id
 left join (select o.bucket_id,split_part(o.name,'/',1) as who,
 case when o.metadata->>'size' ~ '^[0-9]+$' then (o.metadata->>'size')::bigint else 0 end as n
 from storage.objects o where o.bucket_id in ('jump-private','jump-chat-files')) f on f.who=p.id::text
 group by p.id,p.display_name,p.enabled,p.is_admin,u.email,u.last_sign_in_at
 order by p.enabled,p.display_name;
end $$;
revoke all on function public.jump_admin_members() from public,anon;
grant execute on function public.jump_admin_members() to authenticated;

-- Godkännande och kontohantering
alter table public.jump_profiles add column pending_approval boolean not null default false;
alter table public.jump_profiles alter column pending_approval set default true;
grant update(pending_approval) on public.jump_profiles to authenticated;
create function jump_internal.jump_review_status() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if new.enabled then new.pending_approval:=false; end if;
 return new;
end $$;
revoke all on function jump_internal.jump_review_status() from public,anon,authenticated;
create trigger jump_review_state before insert or update on public.jump_profiles
for each row execute function jump_internal.jump_review_status();
alter table public.jump_profiles add column removal_started boolean not null default false;
create policy jump_removal_lock on public.jump_profiles as restrictive for update to authenticated
using (not removal_started) with check (not removal_started);
create function public.jump_begin_removal(member_id uuid)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or member_id is null or member_id=auth.uid()
    or not coalesce(jump_internal.admin_ok(),false) then return false; end if;
 update public.jump_profiles set enabled=false,pending_approval=false,removal_started=true
 where id=member_id and not is_admin;
 return found;
end $$;
revoke all on function public.jump_begin_removal(uuid) from public,anon;
grant execute on function public.jump_begin_removal(uuid) to authenticated;

-- Personliga setlistor
create table public.jump_setlists (
 owner uuid primary key references auth.users(id) on delete cascade,
 lists jsonb not null default '[]'::jsonb constraint jump_setlists_array check(jsonb_typeof(lists)='array')
);
alter table public.jump_setlists enable row level security;
revoke all on public.jump_setlists from public,anon,authenticated;
grant select,insert,update on public.jump_setlists to authenticated;
create policy jump_setlists_own on public.jump_setlists for all to authenticated
 using(owner=auth.uid() and jump_internal.active(auth.uid()))
 with check(owner=auth.uid() and jump_internal.active(auth.uid()));
grant usage on sequence public.jump_chat_id_seq to authenticated;
commit;

select display_name,enabled,is_admin from public.jump_profiles where is_admin;
