-- Temporary members-only newsroom. No post or account details in public source.
begin;
create table public.newsroom_editors (
  user_id uuid primary key references auth.users(id) on delete cascade
);
create table public.newsroom_editions (
  slug uuid primary key default gen_random_uuid(),
  published date not null,
  body text not null check(length(btrim(body)) between 3 and 60000),
  visible boolean not null default false,
  revision integer not null default 1
);
alter table public.newsroom_editors enable row level security;
alter table public.newsroom_editions enable row level security;
revoke all on public.newsroom_editors,public.newsroom_editions from public,anon,authenticated;
grant select on public.newsroom_editors,public.newsroom_editions to authenticated;
create policy own_editor on public.newsroom_editors for select to authenticated
 using (user_id=(select auth.uid()) and (select auth.jwt()->>'is_anonymous') is distinct from 'true');
create policy member_news on public.newsroom_editions for select to authenticated
 using ((select auth.uid()) is not null and (select auth.jwt()->>'is_anonymous') is distinct from 'true'
   and ((visible and published <= (now() at time zone 'America/Los_Angeles')::date)
        or exists(select from public.newsroom_editors)));

create function public.newsroom_posts() returns jsonb
language sql stable security invoker set search_path='' as $$
  select jsonb_build_object('editor',exists(select from public.newsroom_editors),
    'posts',coalesce(jsonb_agg(to_jsonb(n) order by n.published desc,n.slug),'[]'::jsonb))
  from public.newsroom_editions n
$$;
create function public.newsroom_save(p_slug uuid,p_revision integer,p_day date,p_body text,p_visible boolean)
returns public.newsroom_editions
language plpgsql security definer set search_path='' as $$
declare saved public.newsroom_editions;
begin
  if (auth.jwt()->>'is_anonymous')='true' or not exists(
    select from public.newsroom_editors e where e.user_id=auth.uid() for share
  ) then raise exception 'Editor required' using errcode='42501'; end if;
  if p_visible and p_day>(now() at time zone 'America/Los_Angeles')::date then
    raise exception 'Choose today or an earlier date to publish'; end if;
  if p_slug is null and p_revision=0 then
    insert into public.newsroom_editions(published,body,visible)
    values(p_day,p_body,p_visible) returning * into saved;
  else
    update public.newsroom_editions set published=p_day,body=p_body,visible=p_visible,revision=revision+1
      where slug=p_slug and revision=p_revision returning * into saved;
    if not found then raise exception 'Edition changed' using errcode='40001';end if;
  end if;
  return saved;
end $$;
revoke all on function public.newsroom_posts(),public.newsroom_save(uuid,integer,date,text,boolean) from public,anon,authenticated;
grant execute on function public.newsroom_posts(),public.newsroom_save(uuid,integer,date,text,boolean) to authenticated;
notify pgrst,'reload schema';
commit;
