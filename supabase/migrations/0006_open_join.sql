-- 로그인해 이름을 적으면 승인 없이 뷰어가 된다.
create or replace function public.request_join(p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_status text;
begin
  if auth.uid() is null then
    raise exception '로그인이 필요해요' using errcode = '42501';
  end if;
  select status into v_status from public.members where id = auth.uid() for update;
  if v_status in ('active', 'inactive') then
    perform public.fail('이미 가입했거나 비활성화된 계정이에요');
  end if;
  insert into public.members(id, name, status) values (auth.uid(), btrim(p_name), 'active')
  on conflict (id) do update set name = excluded.name, status = 'active' where public.members.status = 'pending';
end $$;

-- 승인을 기다리던 사람도 뷰어로 바꾼다. 비활성 회원은 그대로 둔다.
update public.members set status = 'active' where status = 'pending';

drop function public.approve_member(uuid);
