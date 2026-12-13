-- Apply with a database owner before enabling the connected classroom.
-- Access is through the server role only. Do not expose the atlas schema in the Data API.
create schema if not exists atlas;
revoke all on schema atlas from public;
create table if not exists atlas.users(
 id text primary key, name text not null, preferences text, revision integer not null default 0
);
create table if not exists atlas.logins(
 id text primary key, challenge text not null, expires bigint not null
);
create table if not exists atlas.sessions(
 id text primary key, owner text not null references atlas.users(id) on delete cascade,
 token text, expires bigint not null, granted_until bigint not null
);
create index if not exists session_owners on atlas.sessions(owner);
create table if not exists atlas.connections(
 owner text references atlas.users(id) on delete cascade,
 provider text check(provider in ('gnani','elevenlabs')), secret text not null, primary key(owner, provider)
);
create table if not exists atlas.lessons(
 owner text references atlas.users(id) on delete cascade, id uuid, state text not null,
 touched bigint not null, object_key text, primary key(owner,id)
);
create table if not exists atlas.usage(
 bucket text primary key, total int not null
);
create table if not exists atlas.removals(
 object_key text primary key
);
alter table atlas.users enable row level security;
alter table atlas.logins enable row level security;
alter table atlas.sessions enable row level security;
alter table atlas.connections enable row level security;
alter table atlas.lessons enable row level security;
alter table atlas.usage enable row level security;
alter table atlas.removals enable row level security;
