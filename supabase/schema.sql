-- Run this whole file once in Supabase: SQL Editor -> New query -> Run
create type issue_category as enum ('maintenance','security');
create type issue_status as enum ('reported','verified','dispatched','resolved');

create table profiles (
  id uuid primary key references auth.users on delete cascade,
  full_name text, role text not null default 'user', created_at timestamptz default now());

-- auth trigger: create a profile row for every new user
create function handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, full_name) values (new.id, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email,'@',1)));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function handle_new_user();

create table issues (
  id uuid primary key default gen_random_uuid(),
  reporter uuid not null references profiles(id) default auth.uid(),
  category issue_category not null, title text not null, description text,
  severity text not null default 'medium' check (severity in ('low','medium','high')),
  status issue_status not null default 'reported',
  lat double precision not null, lng double precision not null,
  image_url text, ai_summary text, ai_confidence numeric,
  created_at timestamptz default now());
create index on issues (created_at desc);
create index on issues (lat, lng);

alter table profiles enable row level security;
alter table issues enable row level security;
create policy "profiles readable" on profiles for select to authenticated using (true);
create policy "issues readable" on issues for select to authenticated using (true);
create policy "insert own issues" on issues for insert to authenticated with check (reporter = auth.uid());
create policy "admins update issues" on issues for update to authenticated
  using (exists (select 1 from profiles p where p.id = auth.uid() and p.role = 'admin'));

-- public storage bucket for photos; users may only upload into their own folder
insert into storage.buckets (id, name, public) values ('issue-images','issue-images', true) on conflict do nothing;
create policy "upload own images" on storage.objects for insert to authenticated
  with check (bucket_id = 'issue-images' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "images public read" on storage.objects for select using (bucket_id = 'issue-images');
