-- Run once in a dedicated Supabase project's SQL Editor.
-- Then seed the singleton board for the owner's Auth account (see PRIVATE-SETUP.md).
begin;

create table public.questlog_state (
    singleton boolean primary key default true check (singleton),
    owner_id uuid not null references auth.users (id) on delete restrict,
    revision integer not null default 0 check (revision >= 0),
    roles jsonb not null default '[]'::jsonb,
    vault jsonb not null default '{}'::jsonb,
    check (jsonb_typeof(roles) = 'array'),
    check (jsonb_typeof(vault) = 'object'),
    check (octet_length(roles::text) + octet_length(vault::text) <= 2000000)
);

alter table public.questlog_state enable row level security;

-- The browser may update only data fields; only an administrator can create
-- or reassign the one board in this project. There is no public access.
revoke all on public.questlog_state from public, anon, authenticated;
grant select (revision, roles, vault) on public.questlog_state to authenticated;
grant update (roles, vault) on public.questlog_state to authenticated;

create policy "owner reads board" on public.questlog_state
    for select to authenticated
    using ((select auth.uid()) = owner_id);

create policy "owner saves board" on public.questlog_state
    for update to authenticated
    using ((select auth.uid()) = owner_id)
    with check ((select auth.uid()) = owner_id);

create function public.questlog_next_revision() returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
    new.revision := old.revision + 1;
    return new;
end;
$$;
revoke all on function public.questlog_next_revision() from public, anon, authenticated;
create trigger questlog_next_revision before update on public.questlog_state
    for each row execute function public.questlog_next_revision();

commit;
