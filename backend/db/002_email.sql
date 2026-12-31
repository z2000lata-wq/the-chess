-- Выполнить один раз в Neon SQL Editor (владельцем БД)
alter table users add column if not exists email_verified boolean not null default false;
update users set email_verified=true; -- существующие аккаунты остаются рабочими
create table if not exists email_verifications(user_id uuid primary key references users on delete cascade,
 code_hash text not null, expires_at timestamptz not null, attempts int not null default 0,
 sent_at timestamptz not null default now(), window_start timestamptz not null default now(), sent_count int not null default 1);
grant select,insert,update,delete on email_verifications to app_user;
