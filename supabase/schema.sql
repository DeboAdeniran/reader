-- -- Run once in Supabase > SQL Editor.
-- create table if not exists public.books (
--   id uuid primary key default gen_random_uuid(),
--   title text not null,
--   author text not null default 'Unknown',
--   cover_url text,
--   file_path text,
--   created_at timestamptz not null default now()
-- );

-- create table if not exists public.reading_progress (
--   user_id uuid not null references auth.users on delete cascade,
--   book_id uuid not null references public.books on delete cascade,
--   percent real not null default 0 check (percent between 0 and 100),
--   location text,
--   updated_at timestamptz not null default now(),
--   primary key (user_id, book_id)
-- );

-- alter table public.books enable row level security;
-- alter table public.reading_progress enable row level security;

-- -- Signed-in users can read books. Only you (dashboard / service role) can add them.
-- create policy "read books" on public.books for select to authenticated using (true);
-- create policy "own progress" on public.reading_progress for all to authenticated
--   using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- -- DEMO DATA so Home isn't empty. Delete these rows later.
-- insert into public.books (title, author) values
--   ('Frankenstein', 'Mary Shelley'),
--   ('Pride and Prejudice', 'Jane Austen'),
--   ('Dracula', 'Bram Stoker'),
--   ('Moby-Dick', 'Herman Melville');
-- insert into public.reading_progress (user_id, book_id, percent)
--   select (select id from auth.users order by created_at limit 1), id, 25
--   from public.books where title = 'Frankenstein';


create table if not exists public.books (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  author text not null default 'Unknown',
  cover_url text,
  file_path text,
  created_at timestamptz not null default now()
);

create table if not exists public.reading_progress (
  user_id uuid not null references auth.users on delete cascade,
  book_id uuid not null references public.books on delete cascade,
  percent real not null default 0 check (percent between 0 and 100),
  location text,
  updated_at timestamptz not null default now(),
  primary key (user_id, book_id)
);

alter table public.books enable row level security;
alter table public.reading_progress enable row level security;

drop policy if exists "read books" on public.books;
drop policy if exists "own progress" on public.reading_progress;

create policy "read books" on public.books for select to authenticated using (true);
create policy "own progress" on public.reading_progress for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Demo data (only inserts if the books table is empty)
insert into public.books (title, author)
select * from (values
  ('Frankenstein', 'Mary Shelley'),
  ('Pride and Prejudice', 'Jane Austen'),
  ('Dracula', 'Bram Stoker'),
  ('Moby-Dick', 'Herman Melville')
) v(title, author)
where not exists (select 1 from public.books);

insert into public.reading_progress (user_id, book_id, percent)
select u.id, b.id, 25
from (select id from auth.users order by created_at limit 1) u
cross join (select id from public.books where title = 'Frankenstein' limit 1) b
on conflict (user_id, book_id) do nothing;