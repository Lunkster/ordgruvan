-- Poäng: 4 bokstäver 1, 5 → 2, 6 → 4, 7 → 7, 8 → 11 … (1 + n(n+1)/2, n = längd − 4). Guldrutan dubblar.
create or replace function ordgruvan.ordpoang(ord text, guld boolean)
returns int language sql immutable set search_path = '' as $$
  select case when char_length(ord) < 4 then 0
    else (1 + (char_length(ord) - 4) * (char_length(ord) - 3) / 2) * (case when guld then 2 else 1 end) end
$$;

-- Rundans speltid är 300 s. Servern godtar ord fram till 315 s efter start (nätfördröjning).
create or replace function ordgruvan.ny_spelare(p_namn text, p_pin text)
returns bigint language plpgsql security definer set search_path = '' as $$
declare v_id bigint;
begin
  if p_pin !~ '^[0-9]{4}$' then raise exception 'PIN ska vara fyra siffror'; end if;
  if exists (select 1 from ordgruvan.spelare where lower(namn) = lower(btrim(p_namn))) then
    raise exception 'Namnet är upptaget';
  end if;
  insert into ordgruvan.spelare(namn, pin_hash)
  values (btrim(p_namn), extensions.crypt(p_pin, extensions.gen_salt('bf')))
  returning id into v_id;
  return v_id;
end $$;

create or replace function ordgruvan.kolla_pin(p_spelare bigint, p_pin text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from ordgruvan.spelare
                 where id = p_spelare and pin_hash = extensions.crypt(p_pin, pin_hash))
$$;

create or replace function ordgruvan.starta_runda(p_spelare bigint, p_pin text, p_plan int)
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare v_start timestamptz;
begin
  if not ordgruvan.kolla_pin(p_spelare, p_pin) then raise exception 'Fel PIN'; end if;
  insert into ordgruvan.runda(spelare_id, plan) values (p_spelare, p_plan)
  on conflict do nothing returning startad into v_start;
  if v_start is null then raise exception 'Planen är redan spelad'; end if;
  return v_start;
end $$;

-- Sparar hela ordlistan för rundan (anropas under spelet och när tiden är slut).
create or replace function ordgruvan.spara_runda(p_spelare bigint, p_pin text, p_plan int,
                                                 p_ord text[], p_guldord text[], p_klar boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare r ordgruvan.runda;
begin
  if not ordgruvan.kolla_pin(p_spelare, p_pin) then raise exception 'Fel PIN'; end if;
  select * into r from ordgruvan.runda where spelare_id = p_spelare and plan = p_plan for update;
  if not found then raise exception 'Rundan finns inte'; end if;
  if r.avslutad is not null then raise exception 'Rundan är redan avslutad'; end if;
  if now() > r.startad + interval '315 seconds' then
    update ordgruvan.runda set avslutad = r.startad + interval '300 seconds'
    where spelare_id = p_spelare and plan = p_plan;
    return;
  end if;
  if exists (select 1 from unnest(p_ord) o where o !~ '^[a-zåäöéü]{4,16}$')
     or exists (select 1 from unnest(p_guldord) g where not g = any(p_ord))
     or cardinality(p_ord) <> (select count(distinct o) from unnest(p_ord) o) then
    raise exception 'Ogiltig ordlista';
  end if;
  update ordgruvan.runda
     set ord = p_ord, guldord = p_guldord, avslutad = case when p_klar then now() end
   where spelare_id = p_spelare and plan = p_plan;
end $$;

revoke all on function ordgruvan.ny_spelare(text, text), ordgruvan.kolla_pin(bigint, text),
  ordgruvan.starta_runda(bigint, text, int), ordgruvan.spara_runda(bigint, text, int, text[], text[], boolean) from public;
grant execute on function ordgruvan.ny_spelare(text, text), ordgruvan.kolla_pin(bigint, text),
  ordgruvan.starta_runda(bigint, text, int), ordgruvan.spara_runda(bigint, text, int, text[], text[], boolean),
  ordgruvan.ordpoang(text, boolean) to anon, authenticated;
