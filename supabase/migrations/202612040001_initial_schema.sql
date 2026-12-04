create extension if not exists pgcrypto;

create type public.staff_role as enum ('admin', 'staff');
create type public.attendance_status as enum ('present', 'late', 'absent', 'excused');

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  created_at timestamptz not null default now()
);

insert into public.organizations (id, slug, name)
values ('5cf25fb4-204c-41d4-92e8-76bf628a17a5', 'gtec', 'GTEC')
on conflict (slug) do nothing;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete restrict,
  email text not null,
  full_name text not null default '',
  role public.staff_role not null default 'staff',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, organization_id)
);

create table public.classes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  class_code text not null,
  name text not null,
  section text not null default '',
  created_at timestamptz not null default now(),
  unique (id, organization_id),
  unique (organization_id, class_code)
);

create table public.students (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  class_id uuid,
  student_number text not null,
  full_name text not null,
  email text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, organization_id),
  unique (organization_id, student_number),
  constraint students_class_same_organization
    foreign key (class_id, organization_id)
    references public.classes (id, organization_id)
    on delete set null (class_id)
);

create table public.attendance_sessions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  class_id uuid not null,
  session_date date not null,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, organization_id),
  unique (organization_id, class_id, session_date),
  constraint sessions_class_same_organization
    foreign key (class_id, organization_id)
    references public.classes (id, organization_id)
    on delete cascade,
  constraint sessions_creator_same_organization
    foreign key (created_by, organization_id)
    references public.profiles (id, organization_id)
    on delete set null (created_by)
);

create table public.attendance_records (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  session_id uuid not null,
  student_id uuid not null,
  status public.attendance_status not null,
  marked_by uuid,
  marked_at timestamptz not null default now(),
  unique (session_id, student_id),
  constraint records_session_same_organization
    foreign key (session_id, organization_id)
    references public.attendance_sessions (id, organization_id)
    on delete cascade,
  constraint records_student_same_organization
    foreign key (student_id, organization_id)
    references public.students (id, organization_id)
    on delete cascade,
  constraint records_marker_same_organization
    foreign key (marked_by, organization_id)
    references public.profiles (id, organization_id)
    on delete set null (marked_by)
);

create index students_class_idx on public.students (organization_id, class_id);
create index attendance_sessions_date_idx on public.attendance_sessions (organization_id, session_date desc);
create index attendance_records_student_idx on public.attendance_records (organization_id, student_id);

create function public.current_organization_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.organization_id
  from public.profiles as p
  where p.id = (select auth.uid())
$$;

create function public.is_workspace_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles as p
    where p.id = (select auth.uid())
      and p.role = 'admin'
  )
$$;

revoke all on function public.current_organization_id() from public;
revoke all on function public.is_workspace_admin() from public;
grant execute on function public.current_organization_id() to authenticated;
grant execute on function public.is_workspace_admin() to authenticated;

create function public.provision_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  gtec_organization_id uuid;
begin
  select o.id into gtec_organization_id
  from public.organizations as o
  where o.slug = 'gtec';

  if gtec_organization_id is null then
    raise exception 'GTEC organization is not configured';
  end if;

  insert into public.profiles (id, organization_id, email, full_name)
  values (
    new.id,
    gtec_organization_id,
    lower(new.email),
    coalesce(new.raw_user_meta_data ->> 'full_name', '')
  )
  on conflict (id) do update
    set email = excluded.email,
        updated_at = now();

  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.provision_profile();

create function public.sync_profile_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is distinct from old.email then
    update public.profiles
    set email = lower(new.email),
        updated_at = now()
    where id = new.id;
  end if;
  return new;
end;
$$;

create trigger on_auth_user_email_updated
after update of email on auth.users
for each row execute function public.sync_profile_email();

create function public.prevent_cross_class_attendance()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  session_class_id uuid;
  student_class_id uuid;
begin
  select s.class_id into session_class_id
  from public.attendance_sessions as s
  where s.id = new.session_id
    and s.organization_id = new.organization_id;

  select st.class_id into student_class_id
  from public.students as st
  where st.id = new.student_id
    and st.organization_id = new.organization_id;

  if session_class_id is null or student_class_id is distinct from session_class_id then
    raise exception 'Student must belong to the attendance session class';
  end if;

  return new;
end;
$$;

create trigger attendance_record_class_guard
before insert or update of organization_id, session_id, student_id on public.attendance_records
for each row execute function public.prevent_cross_class_attendance();

create function public.save_attendance_record(
  p_student_id uuid,
  p_session_date date,
  p_status public.attendance_status
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid := auth.uid();
  caller_organization_id uuid;
  student_class_id uuid;
  session_id uuid;
  record_id uuid;
begin
  select p.organization_id into caller_organization_id
  from public.profiles as p
  where p.id = caller_id
    and p.role in ('admin', 'staff');

  if caller_organization_id is null then
    raise exception 'A GTEC staff account is required to mark attendance';
  end if;

  select s.class_id into student_class_id
  from public.students as s
  where s.id = p_student_id
    and s.organization_id = caller_organization_id;

  if not found or student_class_id is null then
    raise exception 'Assign this student to a class before taking attendance';
  end if;

  insert into public.attendance_sessions (organization_id, class_id, session_date, created_by)
  values (caller_organization_id, student_class_id, p_session_date, caller_id)
  on conflict (organization_id, class_id, session_date) do nothing
  returning id into session_id;

  if session_id is null then
    select s.id into session_id
    from public.attendance_sessions as s
    where s.organization_id = caller_organization_id
      and s.class_id = student_class_id
      and s.session_date = p_session_date;
  end if;

  insert into public.attendance_records (
    organization_id, session_id, student_id, status, marked_by
  )
  values (caller_organization_id, session_id, p_student_id, p_status, caller_id)
  on conflict (session_id, student_id) do update
    set status = excluded.status,
        marked_by = excluded.marked_by,
        marked_at = now()
  returning id into record_id;

  return record_id;
end;
$$;

create function public.clear_attendance_record(p_student_id uuid, p_session_date date)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid := auth.uid();
  caller_organization_id uuid;
  student_class_id uuid;
  session_id uuid;
begin
  select p.organization_id into caller_organization_id
  from public.profiles as p
  where p.id = caller_id
    and p.role in ('admin', 'staff');

  if caller_organization_id is null then
    raise exception 'A GTEC staff account is required to change attendance';
  end if;

  select s.class_id into student_class_id
  from public.students as s
  where s.id = p_student_id
    and s.organization_id = caller_organization_id;

  if not found then
    raise exception 'Student was not found in this GTEC workspace';
  end if;
  if student_class_id is null then
    return true;
  end if;

  select s.id into session_id
  from public.attendance_sessions as s
  where s.organization_id = caller_organization_id
    and s.class_id = student_class_id
    and s.session_date = p_session_date;

  if session_id is not null then
    delete from public.attendance_records as r
    where r.organization_id = caller_organization_id
      and r.session_id = session_id
      and r.student_id = p_student_id;
  end if;

  return true;
end;
$$;

revoke all on function public.save_attendance_record(uuid, date, public.attendance_status) from public;
revoke all on function public.clear_attendance_record(uuid, date) from public;
grant execute on function public.save_attendance_record(uuid, date, public.attendance_status) to authenticated;
grant execute on function public.clear_attendance_record(uuid, date) to authenticated;

create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

create trigger students_set_updated_at
before update on public.students
for each row execute function public.set_updated_at();

create trigger attendance_sessions_set_updated_at
before update on public.attendance_sessions
for each row execute function public.set_updated_at();

alter table public.organizations enable row level security;
alter table public.profiles enable row level security;
alter table public.classes enable row level security;
alter table public.students enable row level security;
alter table public.attendance_sessions enable row level security;
alter table public.attendance_records enable row level security;

create policy "members read their organization"
on public.organizations for select to authenticated
using (id = (select public.current_organization_id()));

create policy "members read organization profiles"
on public.profiles for select to authenticated
using (organization_id = (select public.current_organization_id()));

create policy "members read organization classes"
on public.classes for select to authenticated
using (organization_id = (select public.current_organization_id()));

create policy "admins add organization classes"
on public.classes for insert to authenticated
with check (
  organization_id = (select public.current_organization_id())
  and (select public.is_workspace_admin())
);

create policy "admins update organization classes"
on public.classes for update to authenticated
using (
  organization_id = (select public.current_organization_id())
  and (select public.is_workspace_admin())
)
with check (
  organization_id = (select public.current_organization_id())
  and (select public.is_workspace_admin())
);

create policy "staff read organization students"
on public.students for select to authenticated
using (organization_id = (select public.current_organization_id()));

create policy "staff add organization students"
on public.students for insert to authenticated
with check (organization_id = (select public.current_organization_id()));

create policy "staff update organization students"
on public.students for update to authenticated
using (organization_id = (select public.current_organization_id()))
with check (organization_id = (select public.current_organization_id()));

create policy "admins remove organization students"
on public.students for delete to authenticated
using (
  organization_id = (select public.current_organization_id())
  and (select public.is_workspace_admin())
);

create policy "staff read organization sessions"
on public.attendance_sessions for select to authenticated
using (organization_id = (select public.current_organization_id()));

create policy "staff read organization attendance"
on public.attendance_records for select to authenticated
using (organization_id = (select public.current_organization_id()));

grant select on public.organizations to authenticated;
grant select on public.profiles to authenticated;
grant select on public.classes to authenticated;
grant insert (organization_id, class_code, name, section) on public.classes to authenticated;
grant update (class_code, name, section) on public.classes to authenticated;
grant select on public.students to authenticated;
grant insert (organization_id, class_id, student_number, full_name, email) on public.students to authenticated;
grant update (class_id, student_number, full_name, email) on public.students to authenticated;
grant select on public.attendance_sessions to authenticated;
grant select on public.attendance_records to authenticated;
