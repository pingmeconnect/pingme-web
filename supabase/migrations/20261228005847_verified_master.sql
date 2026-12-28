-- Bind the existing verified administrator once. No user metadata changes.
-- Set pingme.master_email in this transaction from the audited Worker admin identity.
create table public.pm_master (
 singleton boolean primary key default true check(singleton),
 owner uuid unique not null references auth.users(id)
);
alter table public.pm_master enable row level security;
revoke all on public.pm_master from public,anon,authenticated,service_role;
grant select on public.pm_master to authenticated,service_role;
create policy own_master on public.pm_master for select to authenticated
 using(owner=(select auth.uid()) and public.pingme_is_admin());
do $seed$
declare candidate uuid; address text:=lower(trim(current_setting('pingme.master_email',true)));
begin
 select id into strict candidate from auth.users
 where lower(email)=address and email_confirmed_at is not null
 and deleted_at is null and (banned_until is null or banned_until<now());
 insert into public.pm_master(owner) values(candidate);
end $seed$;
alter policy master_catalog on public.pm_catalog
 using(exists(select from public.pm_master where owner=(select auth.uid())))
 with check(exists(select from public.pm_master where owner=(select auth.uid())));
alter policy master_campaign on public.pm_campaign
 using(exists(select from public.pm_master where owner=(select auth.uid())))
 with check(exists(select from public.pm_master where owner=(select auth.uid())));
