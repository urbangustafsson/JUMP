begin;
create table public.jump_books (
 owner uuid primary key default auth.uid() references auth.users on delete cascade,
 rev integer not null default 1,
 songs jsonb not null
);
alter table public.jump_books enable row level security;
revoke all on public.jump_books from anon, public;
grant select,insert,update on public.jump_books to authenticated;
create policy own_book on public.jump_books for all to authenticated
 using (owner=auth.uid()) with check (owner=auth.uid());
insert into storage.buckets(id,name,public) values('jump-private','jump-private',false);
create policy jump_read on storage.objects for select to authenticated
 using (bucket_id='jump-private' and (storage.foldername(name))[1]=auth.uid()::text);
create policy jump_write on storage.objects for insert to authenticated
 with check (bucket_id='jump-private' and (storage.foldername(name))[1]=auth.uid()::text);
commit;
