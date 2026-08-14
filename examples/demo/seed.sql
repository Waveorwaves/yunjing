-- Demo dataset matching semantic.yunjing.yaml (users/orders SaaS).
create table main.users (
  id integer primary key,
  created_at timestamp not null,
  plan text not null,
  country text not null,
  status text not null
);

create table main.orders (
  id integer primary key,
  user_id integer not null,
  created_at timestamp not null,
  status text not null,
  amount_cents integer not null
);

insert into main.users values
  (1, '2024-01-05 09:00:00', 'pro',  'US', 'active'),
  (2, '2024-01-20 14:30:00', 'free', 'DE', 'active'),
  (3, '2024-02-10 11:15:00', 'pro',  'US', 'inactive');

insert into main.orders values
  (1, 1, '2024-01-10 10:00:00', 'completed', 5000),
  (2, 1, '2024-01-15 16:45:00', 'completed', 2500),
  (3, 2, '2024-02-01 08:20:00', 'completed', 1000),
  (4, 3, '2024-02-05 19:05:00', 'refunded',  9999);
