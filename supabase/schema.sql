-- Jalankan script ini di Supabase Dashboard -> SQL Editor -> New Query.
-- Mengaktifkan autentikasi berbasis JWT (Supabase Auth) dan Row Level Security (RLS)
-- sehingga setiap pengguna hanya bisa mengakses catatan miliknya sendiri.

create table if not exists public.reading_notes (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  book_id text not null,
  chapter integer not null check (chapter > 0),
  verse_ref text not null default '',
  title text not null check (char_length(trim(title)) >= 3),
  content text not null check (char_length(trim(content)) >= 5),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.reading_notes
  add column if not exists user_id uuid references auth.users(id) on delete cascade default auth.uid();

create index if not exists reading_notes_user_updated_idx
  on public.reading_notes (user_id, updated_at desc);

alter table public.reading_notes enable row level security;

-- Hapus policy anonim lama yang terlalu terbuka
drop policy if exists "Allow anon CRUD on reading_notes" on public.reading_notes;
drop policy if exists "Authenticated users can select own notes" on public.reading_notes;
drop policy if exists "Authenticated users can insert own notes" on public.reading_notes;
drop policy if exists "Authenticated users can update own notes" on public.reading_notes;
drop policy if exists "Authenticated users can delete own notes" on public.reading_notes;

create policy "Authenticated users can select own notes"
  on public.reading_notes
  for select
  to authenticated
  using (auth.uid() = user_id);

create policy "Authenticated users can insert own notes"
  on public.reading_notes
  for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "Authenticated users can update own notes"
  on public.reading_notes
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Authenticated users can delete own notes"
  on public.reading_notes
  for delete
  to authenticated
  using (auth.uid() = user_id);

-- Kunci tabel public.users lama jika masih ada (auth kini memakai auth.users Supabase)
do $$
begin
  if to_regclass('public.users') is not null then
    alter table public.users enable row level security;
    execute 'drop policy if exists "Allow anon CRUD on users" on public.users';
  end if;
end $$;
