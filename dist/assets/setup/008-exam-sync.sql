-- Pure Practice | Run once in the site's Supabase SQL Editor.
begin;
create table if not exists public.pp_exam_library (
  owner_id uuid primary key references public.pp_profiles(id) on delete cascade,
  revision bigint not null default 0,
  library jsonb not null default '{"rows":[],"priority":{},"deleted":[]}'::jsonb
);
alter table public.pp_exam_library enable row level security;
revoke all on public.pp_exam_library from public, anon, authenticated;

-- Pass no changes to read. Reject stale writes and sessions switched mid-sync.
create or replace function public.pp_sync_exams(p_owner uuid, p_revision bigint default null, p_library jsonb default null)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare
  uid uuid := auth.uid();
  r public.pp_exam_library;
begin
  if uid is null or uid is distinct from p_owner then
    raise sqlstate 'PT403' using message='请重新登录原账号';
  end if;
  insert into public.pp_exam_library(owner_id) values(uid) on conflict do nothing;
  if p_library is null then
    select * into strict r from public.pp_exam_library where owner_id=uid;
  else
    if jsonb_typeof(p_library->'rows') is distinct from 'array'
       or jsonb_typeof(p_library->'deleted') is distinct from 'array'
       or jsonb_typeof(p_library->'priority') is distinct from 'object'
       or octet_length(p_library::text)>10000000 then
      raise sqlstate 'PT400' using message='请检查试卷记录格式及大小';
    end if;
    update public.pp_exam_library set library=p_library, revision=revision+1
      where owner_id=uid and revision=p_revision returning * into r;
    if not found then
      raise sqlstate 'PT409' using message='记录已更新，请重新合并';
    end if;
  end if;
  return jsonb_build_object('revision',r.revision,'library',r.library);
end;
$$;
revoke all on function public.pp_sync_exams(uuid,bigint,jsonb) from public,anon,authenticated;
grant execute on function public.pp_sync_exams(uuid,bigint,jsonb) to authenticated;
commit;
