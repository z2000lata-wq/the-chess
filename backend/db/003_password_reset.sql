-- Выполнить один раз в Neon SQL Editor (владельцем БД). Данные не меняет.
alter table users add column if not exists password_changed_at timestamptz;
create table if not exists password_resets(user_id uuid primary key references users on delete cascade,
 code_hash text not null, expires_at timestamptz not null, attempts int not null default 0);
grant select,insert,update,delete on password_resets to app_user;
