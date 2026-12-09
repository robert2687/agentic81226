-- Agentic Studio — Supabase Postgres Schema & Row Level Security (RLS)
-- Execute in Supabase SQL Editor to provision persistent multi-user storage.

create extension if not exists "pgcrypto";

-- 1. Projects table
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  description text not null default '',
  status text not null default 'Ready' check (status in ('Ready', 'Building', 'Live', 'Error')),
  stack jsonb not null default '["React 18","TypeScript","Tailwind CSS"]'::jsonb,
  prd jsonb,
  design jsonb,
  architecture jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. File versions / snapshots
create table if not exists public.file_versions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  label text not null,
  prompt text not null,
  files jsonb not null default '[]'::jsonb,
  token_usage jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- 3. Agent run sessions
create table if not exists public.sessions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  run_id text not null unique,
  status text not null default 'running' check (status in ('idle', 'running', 'done', 'error', 'aborted')),
  budget jsonb not null default '{}'::jsonb,
  token_usage jsonb not null default '{}'::jsonb,
  started_at timestamptz not null default now(),
  completed_at timestamptz
);

-- 4. Immutable Agent Audit & Event Logs
create table if not exists public.agent_logs (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  agent text not null,
  status text not null,
  level text not null default 'info',
  message text not null,
  files_changed jsonb not null default '[]'::jsonb,
  token_usage jsonb,
  created_at timestamptz not null default now()
);

-- Indexes
create index if not exists idx_projects_user on public.projects(user_id, updated_at desc);
create index if not exists idx_file_versions_project on public.file_versions(project_id, created_at desc);
create index if not exists idx_sessions_project on public.sessions(project_id, started_at desc);
create index if not exists idx_agent_logs_session on public.agent_logs(session_id, created_at asc);

-- Enable Row Level Security (RLS) on every table
alter table public.projects enable row level security;
alter table public.file_versions enable row level security;
alter table public.sessions enable row level security;
alter table public.agent_logs enable row level security;

-- RLS Policies: strict per-user ownership isolation
create policy "Users manage own projects"
  on public.projects
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users manage own file versions"
  on public.file_versions
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users manage own sessions"
  on public.sessions
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users manage own agent logs"
  on public.agent_logs
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
