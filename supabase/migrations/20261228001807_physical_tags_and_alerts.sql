-- Sidecar to legacy batches. No commercial row can be assigned through pingme_kit_assign.
create table public.pm_physical(
 code text primary key check(code ~ '^PMX[0-9A-F]{32}$'),
 serial bigint generated always as identity unique,
 batch text not null, product text not null check(product in ('bike','car','small','keychain','luggage')),
 claim_hash bytea unique, owner_id uuid references public.pingme_customers(id),
 state text not null default 'stock' check(state in ('stock','active','paused','replaced')),
 lost boolean not null default false, instructions text, reward text, handover text,
 check((state='stock')=(owner_id is null)),check((state='stock')=(claim_hash is not null))
);
create index pm_physical_owner on public.pm_physical(owner_id);
create table public.pm_history(code text references public.pm_physical(code), action text not null, happened timestamptz default now());
create index pm_history_code on public.pm_history(code);
create table public.pm_family(owner_id uuid primary key references public.pingme_customers(id), mode text not null check(mode in ('primary','both','60','90')), verified_at timestamptz);
alter table public.pm_physical enable row level security;
alter table public.pm_history enable row level security;
alter table public.pm_family enable row level security;
revoke all on public.pm_physical,public.pm_history,public.pm_family from public,anon,authenticated;
grant select,insert,update on public.pm_physical,public.pm_family to service_role;
grant select,insert on public.pm_history to service_role;

create function public.pm_items(actor uuid, op text, args jsonb) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare c public.pingme_customers; t public.pm_physical; oldtag public.pm_physical;
 secret text; result jsonb:='[]'; n int; m text:=args->>'mode';
begin
 if op in ('generate','inventory') then
  -- Only reachable from the authenticated Master Admin Worker route.
  if op='inventory' then
   return coalesce((select jsonb_agg(to_jsonb(x)) from (select code,serial,batch,product,state from public.pm_physical where serial<coalesce((args->>'before')::bigint,9223372036854775807) order by serial desc limit 100) x),'[]');
  end if;
  n:=(args->>'count')::int;
  if n is null or n not between 1 and 100 or coalesce(length(trim(args->>'batch')),0) not between 1 and 60 then raise exception 'Invalid batch'; end if;
  for i in 1..n loop
   secret:=replace(gen_random_uuid()::text,'-','');
   insert into public.pm_physical(code,batch,product,claim_hash)
    values('PMX'||upper(replace(gen_random_uuid()::text,'-','')),args->>'batch',args->>'product',sha256(convert_to(secret,'UTF8'))) returning * into t;
   result:=result||jsonb_build_array(jsonb_build_object('serial',t.serial,'code',t.code,'product',t.product,'claim',secret));
   insert into public.pm_history(code,action) values(t.code,'generated');
  end loop;
  return result;
 end if;
 select * into strict c from public.pingme_customers where auth_user_id=actor for update;
 if op='list' then
  return jsonb_build_object('mode',coalesce((select mode from public.pm_family where owner_id=c.id),case when c.alert_secondary then 'both' else 'primary' end),
   'items',coalesce((select jsonb_agg((to_jsonb(p)-'code'-'claim_hash'-'owner_id')||jsonb_build_object('history',
   (select jsonb_agg(jsonb_build_object('action',action,'at',happened) order by happened desc) from public.pm_history h where h.code=p.code))) from public.pm_physical p where owner_id=c.id),'[]'::jsonb));
 elsif op='family' then
  if m<>'primary' and (c.alert_secondary is not true or c.secondary_mobile is null or c.secondary_verified_at is null or c.secondary_pending is not null) then raise exception 'Verify contact first'; end if;
  insert into public.pm_family values(c.id,m,c.secondary_verified_at) on conflict(owner_id) do update set mode=excluded.mode,verified_at=excluded.verified_at;
  return jsonb_build_object('mode',m);
 elsif op in ('activate','replace') then
  select * into strict t from public.pm_physical where state='stock' and claim_hash=sha256(convert_to(lower(trim(args->>'claim')),'UTF8')) for update;
  if op='replace' then
   update public.pm_physical set state='replaced',lost=false,instructions=null,reward=null,handover=null
    where owner_id=c.id and serial=(args->>'serial')::bigint and state in ('active','paused') returning * into strict oldtag;
   insert into public.pm_history(code,action) values(oldtag.code,'replaced');
  end if;
  update public.pm_physical set owner_id=c.id,state='active',claim_hash=null where code=t.code;
 else
  select * into strict t from public.pm_physical where owner_id=c.id and serial=(args->>'serial')::bigint and state in ('active','paused') for update;
  if (op='pause' and t.state='active') or (op='resume' and t.state='paused') then
   update public.pm_physical set state=case when op='pause' then 'paused' else 'active' end where code=t.code;
  elsif op='lost' then
   if concat_ws(' ',args->>'instructions',args->>'reward',args->>'handover') ~ '(@|[0-9][ .+-]*([0-9][ .+-]*){7})' then raise exception 'Remove contact details'; end if;
   update public.pm_physical set lost=true,instructions=left(args->>'instructions',240),reward=left(args->>'reward',80),handover=left(args->>'handover',160) where code=t.code;
  elsif op in ('off','recovered') and t.lost then
   update public.pm_physical set lost=false,instructions=null,reward=null,handover=null where code=t.code;
  else raise exception 'Invalid transition'; end if;
 end if;
 insert into public.pm_history(code,action) values(t.code,op);
 return jsonb_build_object('serial',t.serial);
end $$;
revoke all on function public.pm_items(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.pm_items(uuid,text,jsonb) to service_role;
create table public.pm_delivery(
 session_id bigint primary key references public.scan_logs(id) on delete cascade,
 request_hash text unique not null, account uuid not null, bucket text not null,
 physical text references public.pm_physical(code), mode text not null, contact_verified timestamptz,
 category text not null, held int not null, settled boolean not null default false,
 hold_until timestamptz not null default (now()+interval '180 seconds'), due timestamptz, claimed boolean not null default false, finished boolean not null default false
);
create index pm_delivery_holds on public.pm_delivery(account,bucket,hold_until) where not settled or (claimed and not finished);
alter table public.pm_delivery enable row level security;
revoke all on public.pm_delivery from public,anon,authenticated;
grant select,insert,update on public.pm_delivery to service_role;

create function public.pm_open(a uuid, legacy boolean, item text, fingerprint text, category text, payload jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare c public.pingme_customers; t public.tags; s public.scan_logs; f public.pm_family;
 bal int; b text; m text:='primary'; amount int; verified timestamptz; k text;
begin
 if fingerprint !~ '^[a-f0-9]{64}$' then raise exception 'Invalid request'; end if;
 if legacy then
  select * into strict t from public.tags where id=a and lower(status)='active' and (expires_at is null or expires_at>now()) for update;
  k:=t.tag_code; b:='scan_credits'; bal:=t.scan_credits;
 else
  select * into strict c from public.pingme_customers where id=a and lower(status) in ('testing','active') and (subscription_expiry is null or subscription_expiry>=(now() at time zone 'Asia/Kolkata')::date) for update;
  if item is not null then
   perform 1 from public.pm_physical where code=item and owner_id=a and state='active' for share;
   if not found then raise exception 'Inactive'; end if;
  end if;
  k:=c.customer_id;
  if lower(c.status)='testing' then b:='test_credits'; bal:=c.test_credits; else b:='paid_credits';bal:=c.paid_credits; end if;
  if c.alert_secondary and c.secondary_mobile is not null and c.secondary_verified_at is not null and c.secondary_pending is null then
   verified:=c.secondary_verified_at;
   select * into f from public.pm_family where owner_id=a;
   if not found then m:='both'; elsif f.verified_at=verified then m:=f.mode; end if;
  end if;
 end if;
 if exists(select 1 from public.pm_delivery where request_hash=fingerprint) then raise exception 'Duplicate request'; end if;
 -- Account row is locked. Outstanding sends reserve capacity without debiting the balance.
 select bal-coalesce(sum(case when not settled then held else 1 end),0)::int into bal
 from public.pm_delivery where account=a and bucket=b and hold_until>now() and (not settled or (claimed and not finished));
 if coalesce(bal,0)<1 then raise exception 'No credit'; end if;
 if exists(select 1 from public.scan_logs where tag_code=k and scanner_ip=payload->>'scanner_ip' and reason=payload->>'reason' and created_at>now()-interval '30 seconds')
 or (select count(*) from public.scan_logs where tag_code=k and created_at>now()-interval '10 minutes')>=20
 or (select count(*) from public.scan_logs where tag_code=k and scanner_ip=payload->>'scanner_ip' and created_at>now()-interval '10 minutes')>=5 then raise exception 'Duplicate or rate limited'; end if;
 amount:=least(bal,case when m='both' then 2 else 1 end);
 s:=jsonb_populate_record(null::public.scan_logs,payload);
 insert into public.scan_logs(tag_code,reason,custom_message,gps_lat,gps_lng,location_url,photo_url,scanner_ip,delivery_status,session_status)
 values(k,s.reason,s.custom_message,s.gps_lat,s.gps_lng,s.location_url,s.photo_url,s.scanner_ip,'pending','waiting') returning * into s;
 insert into public.pm_delivery(session_id,request_hash,account,bucket,physical,mode,contact_verified,category,held,due)
 values(s.id,fingerprint,a,b,item,m,verified,category,amount,case when m in ('60','90') then now()+make_interval(secs=>m::int) end);
 return jsonb_build_array(jsonb_build_object('id',s.id,'held',amount,'mode',m,'verified',verified,'secondary',c.secondary_mobile));
end $$;

create function public.pm_finish(sid bigint, delayed boolean, accepted int, wamid text default null)
returns boolean language plpgsql security invoker set search_path='' as $$
declare d public.pm_delivery; refund int;
begin
 select * into strict d from public.pm_delivery where session_id=sid for update;
 if d.hold_until<=now() then return false; end if;
 if delayed then
  if not d.claimed or d.finished then return false; end if;
  refund:=1-accepted;
  update public.pm_delivery set finished=true where session_id=sid;
  update public.scan_logs set secondary_delivery_status=case when accepted=1 then 'sent' else 'failed' end,secondary_alert_wamid=wamid,delivery_status=case when accepted=1 then 'sent' else delivery_status end where id=sid;
 else
  if d.settled then return false; end if;
  refund:=d.held-accepted;
  update public.pm_delivery set settled=true where session_id=sid;
 end if;
 if refund<0 or accepted<0 or accepted is null then raise exception 'Invalid accounting'; end if;
 if accepted>0 then
  if d.bucket='scan_credits' then
   update public.tags set scan_credits=scan_credits-accepted,
   status=case when scan_credits=accepted and status='active' then 'exhausted' else status end
   where id=d.account and scan_credits>=accepted;
  elsif d.bucket='test_credits' then
   update public.pingme_customers set test_credits=test_credits-accepted where id=d.account and test_credits>=accepted;
  else update public.pingme_customers set paid_credits=paid_credits-accepted where id=d.account and paid_credits>=accepted; end if;
  if not found then raise exception 'Balance changed'; end if;
 end if;
 return true;
end $$;

create function public.pm_claim(sid bigint) returns jsonb language plpgsql security invoker set search_path='' as $$
declare d public.pm_delivery; s public.scan_logs; c public.pingme_customers; serial_no bigint;
begin
 select * into d from public.pm_delivery where session_id=sid and not claimed and settled and due<=now() for update;
 if not found then return null; end if;
 select * into c from public.pingme_customers where id=d.account and alert_secondary and secondary_mobile is not null and secondary_pending is null and secondary_verified_at=d.contact_verified
 and (subscription_expiry is null or subscription_expiry>=(now() at time zone 'Asia/Kolkata')::date)
 and ((d.bucket='test_credits' and lower(status)='testing' and test_credits>0) or (d.bucket='paid_credits' and lower(status)='active' and paid_credits>0)) for update;
 if not found or not exists(select 1 from public.pm_family where owner_id=d.account and mode=d.mode and verified_at=d.contact_verified) then return null; end if;
 if d.physical is not null then
  select serial into serial_no from public.pm_physical where code=d.physical and state='active' and owner_id=d.account for share;
  if not found then return null; end if;
 end if;
 select * into s from public.scan_logs where id=sid and session_status='waiting' and owner_reply is null and created_at>now()-interval '180 seconds' for update;
 if not found then return null; end if;
 if (case when d.bucket='test_credits' then c.test_credits else c.paid_credits end) <=
 (select coalesce(sum(case when not settled then held else 1 end),0) from public.pm_delivery
  where account=d.account and bucket=d.bucket and hold_until>now() and (not settled or (claimed and not finished))) then return null; end if;
 update public.pm_delivery set claimed=true,hold_until=now()+interval '90 seconds' where session_id=sid;
 return jsonb_build_object('to',c.secondary_mobile,'primary',c.mobile,'name',c.name,'reason',s.reason,'category',d.category,'serial',coalesce(serial_no::text,c.customer_id),'photo',s.photo_url is not null,'gps',s.gps_lat is not null);
end $$;
revoke all on function public.pm_open(uuid,boolean,text,text,text,jsonb),public.pm_finish(bigint,boolean,int,text),public.pm_claim(bigint) from public,anon,authenticated;
grant execute on function public.pm_open(uuid,boolean,text,text,text,jsonb),public.pm_finish(bigint,boolean,int,text),public.pm_claim(bigint) to service_role;
