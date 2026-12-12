create function public.fc_access(p text,m text,w boolean) returns boolean language sql stable security definer set search_path='' as $$
select exists(select 1 from public.allowed_users u join public.projects pr on pr.id=p and pr.active
left join public.project_members pm on pm.project_id=p and lower(pm.email)=lower(u.email)
where lower(u.email)=lower(auth.jwt()->>'email') and (u.role='admin' or
case when m='quality' then pm.quality_access else pm.precom_access end =any(case when w then array['edit'] else array['edit','view'] end)))
$$;
revoke all on function public.fc_access(text,text,boolean) from public,anon;
grant execute on function public.fc_access(text,text,boolean) to authenticated;
create table public.fc_obra(
 id uuid primary key default gen_random_uuid(),project_id text not null references public.projects(id),
 module text not null check(module in ('quality','precom')),
 kind text not null check(kind in ('Campo','Documentos','Equipos','Cierre','Punch','ITR')),
 data jsonb not null check(jsonb_typeof(data)='object' and octet_length(data::text)<50000),
 photo text check(length(photo)<1500000 and photo like 'data:image/jpeg;base64,%'),
 version int not null default 1,updated_at timestamptz not null default now(),author uuid not null default auth.uid(),
 check(module='quality' or kind in ('Cierre','Punch','ITR')));
create index fc_obra_project on public.fc_obra(project_id,module,id);
create table public.fc_history (like public.fc_obra including defaults,primary key(id,version));
alter table public.fc_obra enable row level security;
alter table public.fc_history enable row level security;
revoke all on public.fc_obra,public.fc_history from public,anon,authenticated;
grant select,insert,update on public.fc_obra to authenticated;
grant select on public.fc_history to authenticated;
create policy fc_view on public.fc_obra for select to authenticated using(public.fc_access(project_id,module,false));
create policy fc_insert on public.fc_obra for insert to authenticated with check(public.fc_access(project_id,module,true));
create policy fc_update on public.fc_obra for update to authenticated using(public.fc_access(project_id,module,true)) with check(public.fc_access(project_id,module,true));
create policy fc_audit on public.fc_history for select to authenticated using(public.fc_access(project_id,module,true) and exists(select 1 from public.allowed_users where lower(email)=lower(auth.jwt()->>'email') and role='admin'));
create function public.fc_revision() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE' then
 if (new.id,new.project_id,new.module,new.kind) is distinct from (old.id,old.project_id,old.module,old.kind) then raise exception 'Identidad de registro inmutable'; end if;
 new.version=old.version+1;
 else new.version=1; end if;
 new.author=auth.uid();new.updated_at=clock_timestamp();
 insert into public.fc_history select new.*;
 return new;
end $$;
revoke all on function public.fc_revision() from public,anon,authenticated;
create trigger fc_revision before insert or update on public.fc_obra for each row execute function public.fc_revision();
create function public.fc_summary() returns table(project_id text,total bigint,liberadas bigint,pendientes bigint) language sql stable security invoker set search_path='' as $$
select r.project_id,count(*),count(*) filter(where data->>'Calidad'='Finalizada'),count(*) filter(where data->>'Calidad' is distinct from 'Finalizada' or data->>'Smart' is distinct from 'Firmado') from public.fc_obra r where kind='Campo' group by r.project_id
$$;
revoke all on function public.fc_summary() from public,anon;
grant execute on function public.fc_summary() to authenticated;
