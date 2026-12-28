-- Apply only to the new order format. Existing activation and renewals stay unchanged.
alter table public.pingme_kit_orders add column launch_activated_at timestamptz;
create unique index pm_one_launch_per_code on public.pingme_kit_orders(upper(kit_code))
 where launch_order is not null and kit_code is not null and status <> 'cancelled';

create function public.pm_check_dispatch() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if new.launch_order is null then return new; end if;
 if old.status in ('dispatched','delivered') and
    (new.kit_code is distinct from old.kit_code or new.status not in ('dispatched','delivered')) then
  raise exception 'Dispatched order is bound';
 end if;
 if new.status in ('dispatched','delivered') and old.status not in ('dispatched','delivered') then
  if old.status not in ('paid','packed') then raise exception 'Confirm payment first'; end if;
  perform 1 from public.pingme_customers c where c.customer_id=new.kit_code
    and right(regexp_replace(c.mobile,'[^0-9]','','g'),10)=new.mobile
    and c.auth_user_id is null and c.status in ('Inactive','Testing') for update;
  if not found then raise exception 'Customer ID and mobile must match an unactivated account'; end if;
 end if;
 if old.status='new' and new.status='packed' then raise exception 'Confirm payment first'; end if;
 return new;
end $$;
revoke all on function public.pm_check_dispatch() from public,anon,authenticated;
create trigger pm_check_dispatch before update of status,kit_code on public.pingme_kit_orders
 for each row execute function public.pm_check_dispatch();

create function public.pm_finalize(p_customer_code text,p_auth_user_id uuid) returns boolean
language plpgsql security invoker set search_path='' as $$
declare o public.pingme_kit_orders; validity int; qty_credits int;
begin
 select * into o from public.pingme_kit_orders where launch_order is not null
  and upper(kit_code)=upper(p_customer_code) and status<>'cancelled' for update;
 if not found then return public.pingme_activation_finalize(p_customer_code,p_auth_user_id); end if;
 if o.status not in ('dispatched','delivered') or o.launch_activated_at is not null or p_auth_user_id is null then return false;end if;
 qty_credits:=(o.launch_order->>'credits')::int;
 select max((line->>'months')::int) into validity from jsonb_array_elements(o.launch_order->'lines') line
  where (line->>'credits')::int>0;
 if coalesce(validity,0)<1 or coalesce(qty_credits,0)<1 then return false;end if;
 update public.pingme_customers set auth_user_id=p_auth_user_id,status='Active',activation_date=current_date,
   subscription_expiry=greatest(subscription_expiry,(current_date+make_interval(months=>validity))::date),
   paid_credits=coalesce(paid_credits,0)+qty_credits,updated_at=now()
 where customer_id=p_customer_code and right(regexp_replace(mobile,'[^0-9]','','g'),10)=o.mobile
   and status in ('Inactive','Testing') and auth_user_id is null;
 if not found then return false;end if;
 update public.pingme_kit_orders set launch_activated_at=now() where id=o.id;
 return true;
end $$;
revoke all on function public.pm_finalize(text,uuid) from public,anon,authenticated;
grant execute on function public.pm_finalize(text,uuid) to service_role;
