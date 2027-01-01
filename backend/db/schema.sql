create table users(id uuid primary key default gen_random_uuid(), email text not null unique check(email=lower(email)),
 password_hash text not null, name text not null, avatar text, settings jsonb not null default '{}',
 role text not null default 'user' check(role in('user','admin')), created_at timestamptz not null default now(), email_verified boolean not null default false);
create table email_verifications(user_id uuid primary key references users on delete cascade,
 code_hash text not null, expires_at timestamptz not null, attempts int not null default 0,
 sent_at timestamptz not null default now(), window_start timestamptz not null default now(), sent_count int not null default 1);
create table ratings(user_id uuid references users on delete cascade,
 time_control text check(time_control in('bullet','blitz','rapid','classical')),
 rating float8 not null default 1500, rd float8 not null default 350, volatility float8 not null default 0.06,
 games_count int not null default 0, updated_at timestamptz not null default now(), primary key(user_id,time_control));
create table games(id uuid primary key default gen_random_uuid(), white_id uuid not null references users, black_id uuid not null references users,
 time_control text not null check(time_control in('bullet','blitz','rapid','classical','correspondence')),
 result text check(result in('1-0','0-1','1/2-1/2')), reason text,
 status text not null default 'active' check(status in('active','finished','aborted')),
 analysis_status text not null default 'none' check(analysis_status in('none','queued','done','failed')),
 eco text, white_ms bigint not null, black_ms bigint not null, turn_started_at timestamptz not null default now(),
 started_at timestamptz not null default now(), ended_at timestamptz, check(white_id<>black_id));
create index on games(white_id,started_at desc); create index on games(black_id,started_at desc);
create table rating_history(id uuid primary key default gen_random_uuid(), user_id uuid not null references users on delete cascade,
 time_control text not null, rating float8 not null, rd float8 not null, result real not null,
 opponent_id uuid references users, created_at timestamptz not null default now());
create index on rating_history(user_id,time_control,created_at);
create table moves(game_id uuid references games on delete cascade, ply int, san text not null, uci text not null, clock_ms bigint not null, primary key(game_id,ply));
-- Заложено на будущее
create table move_analysis(game_id uuid references games on delete cascade, ply int, cp_loss int, label text, phase text, primary key(game_id,ply));
create table game_analysis(game_id uuid primary key references games on delete cascade, accuracy_white real, accuracy_black real, details jsonb, created_at timestamptz default now());
create table progress_snapshots(user_id uuid references users on delete cascade, date date, index_value real, components_json jsonb, primary key(user_id,date));
create table puzzles(id uuid primary key default gen_random_uuid(), fen text not null, solution text[] not null, rating int, themes text[]);
create table puzzle_attempts(id uuid primary key default gen_random_uuid(), user_id uuid references users on delete cascade, puzzle_id uuid references puzzles, solved boolean, created_at timestamptz default now());
create table training_items(id uuid primary key default gen_random_uuid(), user_id uuid references users on delete cascade, game_id uuid references games, ply int, due_at timestamptz);
create table strikes(id uuid primary key default gen_random_uuid(), user_id uuid not null references users on delete cascade,
 type text not null check(type in('cheat','behavior')), weight real not null, source text, reason text,
 created_at timestamptz default now(), expires_at timestamptz, status text not null default 'pending' check(status in('pending','confirmed','rejected')));
create table strike_totals(user_id uuid primary key references users on delete cascade, cheat_score real default 0, behavior_score real default 0, updated_at timestamptz default now());
alter table users add column if not exists password_changed_at timestamptz;
create table if not exists password_resets(user_id uuid primary key references users on delete cascade,
