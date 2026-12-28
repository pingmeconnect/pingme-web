create table public.pm_catalog (
 sku text primary key, title text not null, tamil text not null, image text,
 parts jsonb not null, sort int not null, price int not null check(price between 1 and 100000),
 credits int not null check(credits>=0), months int not null default 12 check(months>0),
 addon boolean not null default false, stock int not null default 0 check(stock>=0),
 pickup boolean default true not null, shipping int check(shipping between 0 and 10000),
 active boolean not null default false, approved boolean not null default false,
 offer int check(offer>0 and offer<price), check(not active or approved)
);
create table public.pm_campaign (
 id int primary key check(id=1), enabled boolean not null default false,
 starts timestamptz not null, ends timestamptz not null, check(ends>starts),
 cap int not null check(cap>0), used int not null default 0 check(used between 0 and cap),
 restore_cancelled boolean not null default false
);
insert into public.pm_campaign(id,starts,ends,cap) values
 (1,'2027-01-01 00:00+05:30','2027-01-04 00:00+05:30',25);
insert into public.pm_catalog(sku,title,tamil,parts,sort,price,credits,addon,offer) values
 ('bike','Bike','பைக்','{"bike":1}',1,149,60,false,129),
 ('car','Car','கார்','{"car":1}',2,199,90,false,179),
 ('duo','Vehicle Duo','இரு வாகனங்கள்','{"bike":1,"car":1}',3,279,120,false,null),
 ('bike-plus','Bike Plus','பைக் பிளஸ்','{"bike":1,"keychain":1,"small":10}',4,349,180,false,null),
 ('car-plus','Car Plus','கார் பிளஸ்','{"car":1,"keychain":1,"small":10}',5,399,180,false,null),
 ('all','All-in-One','அனைத்தும்','{"car":2,"bike":2,"keychain":2,"small":20}',6,699,360,false,null),
 ('keychain','QR Keychain','சாவிக்கொத்து','{"keychain":1}',7,99,0,true,null),
 ('tag','Luggage Tag','பயணப்பை அடையாளம்','{"luggage":1}',8,119,0,true,null),
 ('pair','Two luggage tags','இரண்டு பயணப்பை அடையாளங்கள்','{"luggage":2}',9,199,0,true,null),
 ('sheet','10 small stickers','10 சிறிய ஸ்டிக்கர்கள்','{"small":10}',10,99,0,true,null);
alter table public.pm_catalog enable row level security;
alter table public.pm_campaign enable row level security;
revoke all on public.pm_catalog,public.pm_campaign from public,anon,authenticated;
grant select,update on public.pm_catalog,public.pm_campaign to service_role;
grant select,update on public.pm_catalog,public.pm_campaign to authenticated;
create policy master_catalog on public.pm_catalog for all to authenticated
 using(public.pingme_is_admin() and (auth.jwt()->'app_metadata'->>'pingme_role')='master');
create policy master_campaign on public.pm_campaign for all to authenticated
 using(public.pingme_is_admin() and (auth.jwt()->'app_metadata'->>'pingme_role')='master');

alter table public.pingme_kit_orders add column launch_order jsonb;
create function public.pm_quote(cart jsonb, method text) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare
 c public.pm_campaign; p public.pm_catalog; k text; n int; unit int;
 fee int:=0; subtotal int:=0; credits_total int:=0; packages int:=0;
 promo boolean:=false; lines jsonb:='[]';
begin
 if method is null or method not in ('pickup','delivery') or jsonb_typeof(cart)<>'object' then raise exception 'Invalid cart'; end if;
 select * into strict c from public.pm_campaign where id=1;
 for k in select jsonb_object_keys(cart) order by 1 loop
  if jsonb_typeof(cart->k)<>'number' or (cart->>k)!~'^[1-9][0-9]?$' then raise exception 'Invalid quantity'; end if;
  n:=(cart->>k)::int;
  select * into strict p from public.pm_catalog where sku=k and active and approved and stock>=n;
  if not p.addon then packages:=packages+1; end if;
  if method='delivery' then
   if p.shipping is null then raise exception 'Delivery unavailable'; end if;
   fee:=fee+p.shipping*n;
  elsif not p.pickup then raise exception 'Pickup unavailable';
  end if;
  unit:=p.price;
  if method='pickup' and not p.addon and p.offer is not null and c.enabled and c.used<c.cap
     and now()>=c.starts and now()<c.ends then
   unit:=p.offer; promo:=true;
  end if;
  subtotal:=subtotal+unit*n;
  credits_total:=credits_total+p.credits*n;
  lines:=lines||jsonb_build_array(jsonb_build_object('sku',k,'name',p.title,'ta',p.tamil,'qty',n,'unit',unit,'parts',p.parts,'months',p.months,'credits',p.credits));
 end loop;
 if packages<>1 then raise exception 'Choose one package type'; end if;
 return jsonb_build_object('cart',cart,'method',method,'lines',lines,'shipping',fee,'total',subtotal+fee,'credits',credits_total,'promo',promo);
end $$;
revoke all on function public.pm_quote(jsonb,text) from public,anon,authenticated;
grant execute on function public.pm_quote(jsonb,text) to service_role;

create function public.pm_reserve() returns trigger language plpgsql security invoker set search_path='' as $$
declare q jsonb; line jsonb;
begin
 if new.launch_order is null then return new; end if;
 perform 1 from public.pm_campaign where id=1 for update;
 perform 1 from public.pm_catalog where new.launch_order->'cart' ? sku order by sku for update;
 q:=public.pm_quote(new.launch_order->'cart',new.launch_order->>'method');
 if q is distinct from new.launch_order then raise exception 'Quote changed'; end if;
 new.amount:=(q->>'total')::int;
 for line in select jsonb_array_elements(q->'lines') loop
  update public.pm_catalog set stock=stock-(line->>'qty')::int where sku=line->>'sku';
 end loop;
 if (q->>'promo')::boolean then update public.pm_campaign set used=used+1 where id=1; end if;
 return new;
end $$;
create trigger pm_reserve before insert on public.pingme_kit_orders for each row execute function public.pm_reserve();

-- Only catalog orders have stock snapshots. Legacy order workflows stay untouched.
create function public.pm_cancel_order() returns trigger
language plpgsql security invoker set search_path='' as $$
declare line jsonb;
begin
 if new.launch_order is distinct from old.launch_order then raise exception 'Immutable order snapshot'; end if;
 if old.launch_order is null then return new; end if;
 if old.status='cancelled' and new.status is distinct from old.status then raise exception 'Place a new order'; end if;
 if new.status='cancelled' and old.status is distinct from 'cancelled' then
  if old.status in ('dispatched','delivered') then raise exception 'Reconcile shipped items before cancellation'; end if;
  perform 1 from public.pm_campaign where id=1 for update;
  for line in select value from jsonb_array_elements(old.launch_order->'lines') order by value->>'sku' loop
   update public.pm_catalog set stock=stock+(line->>'qty')::int where sku=line->>'sku';
   if not found then raise exception 'Missing SKU'; end if;
  end loop;
  if (old.launch_order->>'promo')::boolean then
   update public.pm_campaign set used=used-1 where id=1 and restore_cancelled and used>0;
  end if;
 end if;
 return new;
end $$;
revoke all on function public.pm_cancel_order() from public,anon,authenticated;
create trigger pm_cancel before update of status,launch_order on public.pingme_kit_orders
for each row execute function public.pm_cancel_order();
