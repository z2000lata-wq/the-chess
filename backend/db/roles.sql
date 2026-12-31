create role app_user login password 'LkVdzU7I8y3Bv7gGJjtFbN3-L5ryddr4';
grant usage on schema public to app_user;
grant select,insert,update on users,ratings,games,moves,rating_history to app_user;
