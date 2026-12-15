-- Run once in Supabase > SQL Editor, AFTER schema.sql and bookmarks.sql.
-- Gives the app's is_admin() check something to call, lets only admins add/remove books,
-- and creates the two storage buckets the Library uses.

-- 1. Who is an admin
create table if not exists public.admins (
  user_id uuid primary key references auth.users on delete cascade
);
alter table public.admins enable row level security;  -- no policies: only the function below can read it

create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.admins where user_id = auth.uid()) $$;
grant execute on function public.is_admin() to authenticated;

-- Make yourself the admin (change the email to the one you sign in with):
insert into public.admins (user_id)
  select id from auth.users where email = 'YOUR-EMAIL-HERE'
  on conflict do nothing;

-- 2. Only admins can add / edit / remove books (everyone signed in can still read)
drop policy if exists "admin insert books" on public.books;
drop policy if exists "admin update books" on public.books;
drop policy if exists "admin delete books" on public.books;
create policy "admin insert books" on public.books for insert to authenticated with check (public.is_admin());
create policy "admin update books" on public.books for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin delete books" on public.books for delete to authenticated using (public.is_admin());

-- 3. Storage: "books" is private (EPUB files), "covers" is public (cover images)
insert into storage.buckets (id, name, public)
  values ('books', 'books', false), ('covers', 'covers', true)
  on conflict (id) do nothing;

drop policy if exists "read book files" on storage.objects;
drop policy if exists "admin add files" on storage.objects;
drop policy if exists "admin remove files" on storage.objects;
create policy "read book files" on storage.objects for select to authenticated
  using (bucket_id = 'books');
create policy "admin add files" on storage.objects for insert to authenticated
  with check (bucket_id in ('books', 'covers') and public.is_admin());
create policy "admin remove files" on storage.objects for delete to authenticated
  using (bucket_id in ('books', 'covers') and public.is_admin());
