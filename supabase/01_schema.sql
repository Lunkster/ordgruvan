-- Ordgruvan: schema ordgruvan i Supabase-projektet tht. Helt åtskilt från golfens och skyttets tabeller.
-- Ingen inloggning: spelare väljer namn och en egen PIN. Allt skrivande går via funktionerna i 02_funktioner.sql.

create schema if not exists ordgruvan;

create table ordgruvan.spelare (
  id       bigint generated always as identity primary key,
  namn     text not null unique check (length(btrim(namn)) between 1 and 24),
  pin_hash text not null,                      -- extensions.crypt(pin, gen_salt('bf')) – läses aldrig av appen
  skapad   timestamptz not null default now()
);

-- En rad per spelare och spelplan. Poäng beräknas i vyerna, lagras inte.
create table ordgruvan.runda (
  spelare_id bigint not null references ordgruvan.spelare(id) on delete cascade,
  plan       int    not null check (plan between 1 and 10000),
  startad    timestamptz not null default now(),
  avslutad   timestamptz,
  ord        text[] not null default '{}',     -- alla godkända ord i den ordning de hittades
  guldord    text[] not null default '{}',     -- de av orden som gick genom guldrutan
  primary key (spelare_id, plan)
);
create index runda_plan on ordgruvan.runda(plan);

alter table ordgruvan.spelare enable row level security;
alter table ordgruvan.runda   enable row level security;

create policy "alla läser" on ordgruvan.spelare for select to anon, authenticated using (true);
create policy "alla läser" on ordgruvan.runda   for select to anon, authenticated using (true);

grant usage on schema ordgruvan to anon, authenticated;
-- pin_hash är inte med: kolumnbehörighet
grant select (id, namn, skapad) on ordgruvan.spelare to anon, authenticated;
grant select on ordgruvan.runda to anon, authenticated;
