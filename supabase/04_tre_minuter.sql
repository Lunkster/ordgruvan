-- v0.2.0: speltiden höjs från 120 s till 180 s (servern godtar ord fram till 195 s).
-- 02_funktioner.sql och 03_vyer.sql är uppdaterade; den här filen är migreringen som tillämpades.

create or replace function ordgruvan.spara_runda(p_spelare bigint, p_pin text, p_plan int,
                                                 p_ord text[], p_guldord text[], p_klar boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare r ordgruvan.runda;
begin
  if not ordgruvan.kolla_pin(p_spelare, p_pin) then raise exception 'Fel PIN'; end if;
  select * into r from ordgruvan.runda where spelare_id = p_spelare and plan = p_plan for update;
  if not found then raise exception 'Rundan finns inte'; end if;
  if r.avslutad is not null then raise exception 'Rundan är redan avslutad'; end if;
  if now() > r.startad + interval '195 seconds' then
    update ordgruvan.runda set avslutad = r.startad + interval '180 seconds'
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

create or replace view ordgruvan.v_runda with (security_invoker = true) as
select r.spelare_id, s.namn, r.plan, r.startad,
       coalesce(r.avslutad, case when now() > r.startad + interval '195 seconds'
                                 then r.startad + interval '180 seconds' end) as avslutad,
       (r.avslutad is not null or now() > r.startad + interval '195 seconds') as klar,
       cardinality(r.ord) as antal_ord,
       coalesce((select sum(ordgruvan.ordpoang(o, o = any(r.guldord))) from unnest(r.ord) o), 0)::int as poang,
       (select o from unnest(r.ord) o order by char_length(o) desc, o limit 1) as langsta_ord,
       r.ord, r.guldord
from ordgruvan.runda r
join ordgruvan.spelare s on s.id = r.spelare_id;
