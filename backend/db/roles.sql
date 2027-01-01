-- Выполнить владельцем БД после schema.sql. Замените пароль.
create role app_user login password 'CHANGE_ME_long_random_password';
grant usage on schema public to app_user;
grant select,insert,update on users,ratings,games,moves,rating_history to app_user;
grant select,insert,update,delete on email_verifications to app_user;
grant select,insert,update,delete on password_resets to app_user;
