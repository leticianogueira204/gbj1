-- GBJ I — esquema inicial
-- Todas as tabelas com Row Level Security. Escritas são feitas pelo servidor de jogo
-- (service role, que ignora RLS) ou por funções SECURITY DEFINER. Usuários autenticados
-- só podem LER as próprias linhas. O cliente do jogo não acessa o Supabase diretamente.

create extension if not exists pgcrypto;

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
  display_name text not null,
  role text not null default 'player' check (role in ('player','admin','visitor')),
  character text check (character in ('g','b','j')),
  group_id uuid references public.groups(id),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz
);

create table public.player_state (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  level int not null default 1 check (level between 1 and 30),
  xp int not null default 0 check (xp >= 0),
  attribute_points int not null default 0 check (attribute_points >= 0),
  attributes jsonb not null,
  appearance jsonb not null,
  health int not null default 100 check (health between 0 and 100),
  energy int not null default 100 check (energy between 0 and 100),
  position jsonb not null default '{"x":70,"y":2,"z":160,"ry":0}',
  stats jsonb not null default '{}',
  home jsonb not null default '{"decor":{},"open":true}',
  daily jsonb not null default '{"date":"","done":[]}',
  play_seconds bigint not null default 0,
  updated_at timestamptz not null default now()
);

create table public.wallets (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  balance int not null default 1500 check (balance >= 0)
);

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  amount int not null check (amount <> 0),
  kind text not null,
  description text not null,
  balance_after int not null check (balance_after >= 0),
  created_at timestamptz not null default now()
);
create index on public.transactions(user_id, created_at desc);

create table public.inventory_items (
  user_id uuid not null references public.profiles(id) on delete cascade,
  item_id text not null,
  acquired_at timestamptz not null default now(),
  primary key (user_id, item_id)
);

create table public.vehicles (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  model text not null,
  color text not null,
  wheels text not null default 'std',
  damage int not null default 0 check (damage between 0 and 100),
  lent_to uuid references public.profiles(id),
  acquired_at timestamptz not null default now()
);

create table public.mission_progress (
  user_id uuid not null references public.profiles(id) on delete cascade,
  mission_id text not null,
  status text not null check (status in ('active','done')),
  step int not null default 0,
  collected int[] not null default '{}',
  started_at bigint not null,
  step_started_at bigint not null,
  completed_at bigint,
  primary key (user_id, mission_id)
);

create table public.achievements (
  user_id uuid not null references public.profiles(id) on delete cascade,
  achievement_id text not null,
  unlocked_at timestamptz not null default now(),
  primary key (user_id, achievement_id)
);

create table public.chat_messages (
  id bigint generated always as identity primary key,
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  text text not null check (char_length(text) between 1 and 200),
  created_at timestamptz not null default now()
);
create index on public.chat_messages(group_id, created_at desc);

create table public.invites (
  code text primary key,
  group_id uuid not null references public.groups(id) on delete cascade,
  created_by uuid not null references public.profiles(id),
  expires_at timestamptz not null,
  used_by uuid references public.profiles(id),
  used_at timestamptz
);

create table public.consents (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  guardian_name text not null,
  accepted_at timestamptz not null default now(),
  policy_version text not null
);

-- ------------------------------------------------------------------
-- RLS
-- ------------------------------------------------------------------
alter table public.groups enable row level security;
alter table public.profiles enable row level security;
alter table public.player_state enable row level security;
alter table public.wallets enable row level security;
alter table public.transactions enable row level security;
alter table public.inventory_items enable row level security;
alter table public.vehicles enable row level security;
alter table public.mission_progress enable row level security;
alter table public.achievements enable row level security;
alter table public.chat_messages enable row level security;
alter table public.invites enable row level security;
alter table public.consents enable row level security;

create policy "own profile" on public.profiles for select using (id = auth.uid());
create policy "own state" on public.player_state for select using (user_id = auth.uid());
create policy "own wallet" on public.wallets for select using (user_id = auth.uid());
create policy "own tx" on public.transactions for select using (user_id = auth.uid());
create policy "own inventory" on public.inventory_items for select using (user_id = auth.uid());
create policy "own or borrowed vehicles" on public.vehicles for select using (owner_id = auth.uid() or lent_to = auth.uid());
create policy "own missions" on public.mission_progress for select using (user_id = auth.uid());
create policy "own achievements" on public.achievements for select using (user_id = auth.uid());
create policy "group chat" on public.chat_messages for select using (
  group_id = (select group_id from public.profiles where id = auth.uid())
  and (select role from public.profiles where id = auth.uid()) <> 'visitor'
);
-- groups, invites, consents: nenhum acesso direto (apenas service role)

-- ------------------------------------------------------------------
-- Transação financeira atômica
-- ------------------------------------------------------------------
create or replace function public.apply_transaction(p_user uuid, p_amount int, p_kind text, p_description text)
returns public.transactions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_balance int;
  v_tx public.transactions;
begin
  if p_amount = 0 then raise exception 'INVALID_AMOUNT'; end if;
  select balance into v_balance from public.wallets where user_id = p_user for update;
  if not found then raise exception 'NO_WALLET'; end if;
  if v_balance + p_amount < 0 then raise exception 'INSUFFICIENT_FUNDS'; end if;
  update public.wallets set balance = v_balance + p_amount where user_id = p_user;
  insert into public.transactions(user_id, amount, kind, description, balance_after)
    values (p_user, p_amount, p_kind, p_description, v_balance + p_amount)
    returning * into v_tx;
  return v_tx;
end $$;

revoke all on function public.apply_transaction(uuid,int,text,text) from public, anon, authenticated;
grant execute on function public.apply_transaction(uuid,int,text,text) to service_role;

-- Reinício de progresso (admin) — apaga progresso mas mantém a conta
create or replace function public.reset_progress(p_user uuid, p_start_balance int)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.mission_progress where user_id = p_user;
  delete from public.achievements where user_id = p_user;
  delete from public.inventory_items where user_id = p_user;
  delete from public.vehicles where owner_id = p_user;
  delete from public.transactions where user_id = p_user;
  update public.wallets set balance = p_start_balance where user_id = p_user;
  update public.player_state set level = 1, xp = 0, attribute_points = 0,
    position = '{"x":70,"y":2,"z":160,"ry":0}', stats = '{}', play_seconds = 0,
    daily = '{"date":"","done":[]}', updated_at = now()
  where user_id = p_user;
end $$;

revoke all on function public.reset_progress(uuid,int) from public, anon, authenticated;
grant execute on function public.reset_progress(uuid,int) to service_role;
