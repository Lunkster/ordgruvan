-- En rad per spelad runda. En runda som aldrig avslutades räknas som klar när tiden gått ut.
create or replace view ordgruvan.v_runda with (security_invoker = true) as
select r.spelare_id, s.namn, r.plan, r.startad,
       coalesce(r.avslutad, case when now() > r.startad + interval '135 seconds'
                                 then r.startad + interval '120 seconds' end) as avslutad,
       (r.avslutad is not null or now() > r.startad + interval '135 seconds') as klar,
       cardinality(r.ord) as antal_ord,
       coalesce((select sum(ordgruvan.ordpoang(o, o = any(r.guldord))) from unnest(r.ord) o), 0)::int as poang,
       (select o from unnest(r.ord) o order by char_length(o) desc, o limit 1) as langsta_ord,
       r.ord, r.guldord
from ordgruvan.runda r
join ordgruvan.spelare s on s.id = r.spelare_id;

-- Topplistan: en rad per spelare, bara avslutade rundor.
create or replace view ordgruvan.v_topplista with (security_invoker = true) as
select s.id as spelare_id, s.namn,
       count(v.plan)::int                          as planer,
       coalesce(sum(v.poang), 0)::int              as totalpoang,
       coalesce(round(avg(v.poang)), 0)::int       as snitt,
       coalesce(max(v.poang), 0)::int              as basta_runda,
       coalesce(max(v.antal_ord), 0)::int          as flest_ord,
       (select v2.langsta_ord from ordgruvan.v_runda v2
         where v2.spelare_id = s.id and v2.klar and v2.langsta_ord is not null
         order by char_length(v2.langsta_ord) desc, v2.avslutad limit 1) as langsta_ord
from ordgruvan.spelare s
left join ordgruvan.v_runda v on v.spelare_id = s.id and v.klar
group by s.id, s.namn;

grant select on ordgruvan.v_runda, ordgruvan.v_topplista to anon, authenticated;
