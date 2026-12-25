-- =====================================================================
--  JORNADA DE JUVENTUD SP · Estructura de la base de datos (Supabase)
--  Supabase → SQL Editor → New query → pega TODO → Run
--  Se puede ejecutar más de una vez sin romper nada ni perder datos.
-- =====================================================================

-- ---------- GENTE Y USUARIOS ----------
create table if not exists public.members (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  active boolean not null default true,
  created_at timestamptz default now()
);
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  username text not null unique,
  email text,                                   -- para «He olvidado mi contraseña»
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  is_admin boolean not null default false,
  member_id uuid references public.members(id) on delete set null,
  created_at timestamptz default now()
);

-- ---------- LA JORNADA (una sola fila) ----------
create table if not exists public.jornada (
  id int primary key default 1 check (id = 1),
  title text not null default 'Jornada de Juventud y Familia',
  date date,
  start_time text not null default '09:00',
  place text not null default 'Colegio Salesianos de Triana',
  address text not null default 'C/ Evangelista, 44 (Triana, Sevilla). Entrada por la puerta azul de garaje, para coches y peatones',
  lat double precision default 37.38006,
  lng double precision default -6.00637,
  info text,
  signup_open boolean not null default true,
  rosario_time text,
  rosario_point text,
  status text not null default 'preparacion' check (status in ('preparacion','en_curso','terminada','repartida')),
  list_start text,                              -- hora a la que se pulsó «Pasar lista»
  end_time text,
  pot_cents int not null default 0,
  repartido_cents int not null default 0,
  sobrante_cents int not null default 0,
  cash jsonb,
  updated_at timestamptz default now()
);
insert into public.jornada (id) values (1) on conflict do nothing;

create table if not exists public.settings (
  id int primary key default 1 check (id = 1),
  data jsonb not null default '{}'::jsonb
);
insert into public.settings (id) values (1) on conflict do nothing;

-- ---------- ACTIVIDADES Y REPARTO DE TAREAS ----------
create table if not exists public.areas (
  key text primary key,
  name text not null,
  icon text not null default '⭐',
  roles jsonb not null default '["Encargado","Ayudante"]'::jsonb,
  sort int not null default 100,
  active boolean not null default true,
  public_label text,                            -- si tiene texto, sale en el formulario «Apúntate»
  note text
);
create table if not exists public.assignments (
  id uuid primary key default gen_random_uuid(),
  area text not null references public.areas(key) on delete cascade,
  member_id uuid not null references public.members(id) on delete cascade,
  role text not null,
  note text,
  is_manager boolean not null default false,    -- responsable: puede gestionar su actividad en la app
  from_time text,
  to_time text,
  created_at timestamptz default now()
);
create index if not exists assignments_member on public.assignments(member_id);

-- ---------- PASAR LISTA ----------
create table if not exists public.attendance (
  member_id uuid primary key references public.members(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','present','absent')),
  arrive text,
  "leave" text,
  late_min int not null default 0,
  early_min int not null default 0,
  present_min int not null default 0,
  weight numeric not null default 0,
  amount_cents int not null default 0,
  notified_cents int
);
create table if not exists public.checkin_codes (
  kind text primary key check (kind in ('in','out')),
  code text not null,
  prev text,
  updated_at timestamptz default now()
);

-- ---------- TORNEOS ----------
create table if not exists public.torneos (
  sport text primary key check (sport in ('futbol','voley')),
  config jsonb not null default '{}'::jsonb,
  fee_cents int not null default 0,
  drawn_at timestamptz
);
insert into public.torneos (sport) values ('futbol'), ('voley') on conflict do nothing;
create table if not exists public.teams (
  id uuid primary key default gen_random_uuid(),
  sport text not null check (sport in ('futbol','voley')),
  name text not null,
  grp text,
  lot double precision not null default random(),   -- sorteo para el último desempate
  created_at timestamptz default now()
);
-- Contacto y pago de cada equipo: solo lo ven los admin y los responsables de ese deporte
create table if not exists public.team_admin (
  team_id uuid primary key references public.teams(id) on delete cascade,
  contact text,
  phone text,
  players text,
  paid boolean not null default false,
  paid_cents int not null default 0,
  paid_at timestamptz
);
create table if not exists public.matches (
  id uuid primary key default gen_random_uuid(),
  sport text not null check (sport in ('futbol','voley')),
  phase text not null default 'grupo' check (phase in ('grupo','ko','extra')),
  grp text,
  round int not null default 1,
  slot text,                                    -- hueco del cuadro: R8-1, R4-1, R2-1 (final), R3-1 (3.er puesto)
  home_id uuid references public.teams(id) on delete set null,
  away_id uuid references public.teams(id) on delete set null,
  home_src text,                                -- de dónde sale: 1A, 2B, W:R4-1, L:R4-1
  away_src text,
  score_h int, score_a int,
  pen_h int, pen_a int,
  court text,
  start_time text,
  dur int not null default 20,
  status text not null default 'prog' check (status in ('prog','live','done')),
  referee text,
  created_at timestamptz default now()
);

-- ---------- DINERO ----------
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  cat text not null default 'comida' check (cat in ('comida','bebida','cafe')),
  name text not null,
  price_cents int not null default 0,
  active boolean not null default true,
  sort int not null default 100
);
alter table public.products add column if not exists agotado boolean not null default false;
create table if not exists public.tickets (
  id uuid primary key default gen_random_uuid(),
  num bigint generated by default as identity,
  items jsonb not null,                         -- [{id,name,n,c}]
  total_cents int not null check (total_cents >= 0),
  pay text not null default 'efectivo' check (pay in ('efectivo','bizum')),
  voided boolean not null default false,
  created_by uuid default auth.uid(),
  created_at timestamptz default now()
);
-- Pedidos: cada ticket lleva una clave secreta (la del QR) y se recoge en una o varias comandas
create or replace function public.nuevo_token() returns text language sql volatile set search_path = public as $$
  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + (get_byte(b, i) % 32), 1), '')
  from (select decode(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'hex') b) x, unnest(array[0,1,2,3,4,5,10,11,12,13,14,15]) i;
$$;
alter table public.tickets add column if not exists token text not null default public.nuevo_token();
create unique index if not exists tickets_token on public.tickets(token);
alter table public.jornada add column if not exists bar_code text not null default public.nuevo_token();   -- el QR impreso de la barra
create table if not exists public.comandas (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.tickets(id) on delete cascade,
  num bigint not null,
  items jsonb not null,                         -- [{id,name,n}]
  status text not null default 'nueva' check (status in ('nueva','lista','entregada','devuelta')),
  source text not null default 'cliente' check (source in ('cliente','barra','caja')),
  created_at timestamptz not null default now(),
  ready_at timestamptz,
  done_at timestamptz
);
alter table public.comandas drop constraint if exists comandas_status_check;
alter table public.comandas add constraint comandas_status_check check (status in ('nueva','preparando','lista','entregada','devuelta'));
alter table public.comandas add column if not exists prep_at timestamptz;
alter table public.jornada add column if not exists pantallas boolean not null default true;   -- la app sabe así que ya están las pantallas
-- Lo que enseña la pantalla del cliente de cada caja
create table if not exists public.caja_pantalla (
  caja int primary key check (caja between 1 and 9),
  data jsonb,
  at timestamptz not null default now()
);
alter table public.jornada add column if not exists pant_code text not null default public.nuevo_token();   -- clave de las pantallas en tablet o móvil, sin usuario
alter table public.comandas add column if not exists editada_at timestamptz;
alter table public.tickets add column if not exists cambios jsonb not null default '[]';   -- [{op,at,by,dif,antes}]
create index if not exists comandas_ticket on public.comandas(ticket_id);
create table if not exists public.gastos (
  id uuid primary key default gen_random_uuid(),
  cat text not null default 'comida' check (cat in ('comida','bebida','colegio','otros')),
  concept text not null,
  price_cents int not null default 0,
  qty numeric not null default 1,
  unit text,
  bought boolean not null default true,         -- false = previsto, todavía no se ha pagado
  created_at timestamptz default now()
);
create table if not exists public.cartera (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('prestamo','donacion')),   -- prestamo = se devuelve entero
  concept text not null,
  amount_cents int not null check (amount_cents >= 0),
  returned boolean not null default false,
  created_at timestamptz default now()
);
create table if not exists public.ingresos (
  id uuid primary key default gen_random_uuid(),
  area text references public.areas(key) on delete set null,
  concept text not null,
  amount_cents int not null,
  created_by uuid default auth.uid(),
  created_at timestamptz default now()
);
create table if not exists public.vendors (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  sells text,
  spot text,
  phone text,
  created_at timestamptz default now()
);

alter table public.vendors add column if not exists owner text;   -- responsable del puesto

-- ---------- APUNTADOS DESDE EL ENLACE PÚBLICO ----------
create table if not exists public.signups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  surname text not null,
  email text not null,
  activities text[] not null default '{}',
  detail text,                                  -- nombre del equipo, qué vende, etc.
  companions int not null default 0,
  realidad text,
  consent_at timestamptz not null default now(),
  status text not null default 'pending' check (status in ('pending','ok','no')),
  mailed_at timestamptz,
  admin_notified boolean not null default false,
  created_at timestamptz default now()
);

-- ---------- AVISOS, COPIAS E INTERNOS ----------
create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz default now(),
  author uuid default auth.uid() references auth.users(id) on delete set null,
  title text,
  body text not null,
  audience text not null default 'all' check (audience in ('all','admins'))
);
create table if not exists public.push_subscriptions (
  endpoint text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  p256dh text not null,
  auth text not null,
  created_at timestamptz default now()
);
create table if not exists public.backups (
  id bigint generated always as identity primary key,
  created_at timestamptz default now(),
  data jsonb not null
);
create table if not exists public.cron_state (key text primary key, value text, updated_at timestamptz default now());
create table if not exists public.app_secrets (key text primary key, value text not null);   -- solo la usa la función de avisos
insert into public.app_secrets values ('cron_secret', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')) on conflict do nothing;

-- ---------- FUNCIONES ----------
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and is_admin and status = 'approved');
$$;
create or replace function public.is_approved() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and status = 'approved');
$$;
create or replace function public.my_member() returns uuid
language sql stable security definer set search_path = public as $$
  select member_id from profiles where id = auth.uid() and status = 'approved';
$$;
-- ¿Soy responsable de esta actividad? (los admin lo son de todas)
create or replace function public.manages(a text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or exists (select 1 from assignments where area = a and is_manager and member_id = public.my_member());
$$;
create or replace function public.in_area(a text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or exists (select 1 from assignments where area = a and member_id = public.my_member());
$$;
create or replace function public.team_sport(t uuid) returns text
language sql stable security definer set search_path = public as $$ select sport from teams where id = t; $$;

create or replace function public.username_available(u text) returns boolean
language sql stable security definer set search_path = public as $$
  select not exists (select 1 from profiles where lower(username) = lower(u));
$$;

-- Quién está ahora mismo en la jornada (sin horas ni dinero)
create or replace function public.presentes() returns setof uuid
language sql stable security definer set search_path = public as $$
  select member_id from attendance where public.is_approved() and status = 'present' and "leave" is null
    and (select status from jornada where id = 1) = 'en_curso';
$$;

-- Fichar llegada o salida con el QR que enseña el responsable
create or replace function public.fichar(p_kind text, p_code text) returns text
language plpgsql security definer set search_path = public as $$
declare mid uuid; j record; c record; a record; hm text;
begin
  mid := public.my_member();
  if mid is null then raise exception 'Tu usuario no está asociado a ningún nombre de la lista'; end if;
  select * into j from jornada where id = 1;
  if j.status <> 'en_curso' then raise exception 'Ahora mismo no se está pasando lista'; end if;
  select * into c from checkin_codes where kind = p_kind;
  if c is null or (p_code is distinct from c.code and p_code is distinct from c.prev) or c.updated_at < now() - interval '20 seconds' then
    raise exception 'Código caducado. Escanea el QR otra vez';
  end if;
  select * into a from attendance where member_id = mid;
  hm := to_char(now() at time zone 'Europe/Madrid', 'HH24:MI');
  if p_kind = 'in' then
    if a is not null and a.status = 'present' then return coalesce(a.arrive, j.list_start); end if;
    insert into attendance (member_id, status, arrive) values (mid, 'present', hm)
      on conflict (member_id) do update set status = 'present', arrive = excluded.arrive, "leave" = null;
  else
    if a is null or a.status <> 'present' then raise exception 'No constas como llegado: pide que te marquen primero'; end if;
    if a."leave" is not null then return a."leave"; end if;
    update attendance set "leave" = hm where member_id = mid;
  end if;
  return hm;
end $$;

-- Datos que ve cualquiera con el enlace «Apúntate» (nada personal)
create or replace function public.jornada_publica() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('title', title, 'date', date, 'start_time', start_time, 'place', place, 'address', address,
    'lat', lat, 'lng', lng, 'info', info, 'signup_open', signup_open,
    'options', (select coalesce(jsonb_agg(jsonb_build_object('key', key, 'label', public_label, 'icon', icon) order by sort), '[]'::jsonb)
                from areas where active and coalesce(public_label, '') <> ''))
  from jornada where id = 1;
$$;
create or replace function public.apuntarse(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_mail text; v_name text; v_sur text; v_act text[];
begin
  if not (select signup_open from jornada where id = 1) then raise exception 'Las inscripciones están cerradas'; end if;
  v_name := left(trim(coalesce(p->>'name','')), 60); v_sur := left(trim(coalesce(p->>'surname','')), 80);
  v_mail := lower(left(trim(coalesce(p->>'email','')), 120));
  if length(v_name) < 2 or length(v_sur) < 2 then raise exception 'Escribe tu nombre y apellidos'; end if;
  if v_mail !~ '^[^@\s,;<>]+@[^@\s,;<>]+\.[^@\s,;<>]+$' then raise exception 'El correo no parece correcto'; end if;
  if coalesce((p->>'consent')::boolean, false) is not true then raise exception 'Falta aceptar el uso de tus datos'; end if;
  select coalesce(array_agg(a.key), '{}') into v_act from areas a
    where a.active and coalesce(a.public_label,'') <> '' and (p->'activities') ? a.key;
  if cardinality(v_act) = 0 then raise exception 'Elige al menos una actividad o motivo'; end if;
  if exists (select 1 from signups where email = v_mail and lower(name) = lower(v_name) and lower(surname) = lower(v_sur) and status <> 'no') then
    raise exception 'Ya estabas apuntado con este nombre y correo'; end if;
  -- Freno contra envíos masivos
  if (select count(*) from signups where email = v_mail) >= 8 or (select count(*) from signups where created_at > now() - interval '10 minutes') >= 80 then
    raise exception 'Demasiados apuntes seguidos. Prueba dentro de unos minutos'; end if;
  insert into signups (name, surname, email, activities, detail, companions, realidad)
  values (v_name, v_sur, v_mail, v_act, nullif(left(trim(coalesce(p->>'detail','')), 300), ''),
    greatest(0, least(50, coalesce((p->>'companions')::int, 0))), nullif(left(trim(coalesce(p->>'realidad','')), 120), ''))
  returning id into v_id;
  return v_id;
end $$;

-- ---------- PEDIDOS DE LA BARRA ----------
-- Lo que queda por pedir de un ticket
create or replace function public.ticket_queda(p_id uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', i->>'id', 'name', i->>'name', 'n', (i->>'n')::int, 'c', (i->>'c')::int,
      'queda', (i->>'n')::int - coalesce((select sum((x->>'n')::int) from comandas k, jsonb_array_elements(k.items) x
        where k.ticket_id = p_id and k.status <> 'devuelta' and x->>'id' = i->>'id'), 0)) order by o), '[]'::jsonb)
  from tickets t, jsonb_array_elements(t.items) with ordinality e(i, o) where t.id = p_id;
$$;
-- Crea la comanda. Bloquea el ticket mientras tanto: así nadie puede pedir dos veces lo mismo.
create or replace function public.crear_comanda(p_ticket uuid, p_items jsonb, p_id uuid, p_source text, p_status text) returns uuid
language plpgsql security definer set search_path = public as $$
declare t record; q jsonb; r record; pedido int; its jsonb := '[]'::jsonb;
begin
  select * into t from tickets where id = p_ticket for update;
  if t is null then raise exception 'No encontramos ese pedido'; end if;
  if exists (select 1 from comandas where id = p_id) then return p_id; end if;      -- reintento de la misma comanda
  if t.voided then raise exception 'Ese ticket está anulado'; end if;
  q := ticket_queda(p_ticket);
  for r in select x->>'id' id, x->>'name' name, (x->>'queda')::int queda from jsonb_array_elements(q) x loop
    select coalesce(sum((y->>'n')::int), 0) into pedido from jsonb_array_elements(p_items) y where y->>'id' = r.id;
    if pedido < 0 then raise exception 'Cantidad no válida'; end if;
    if pedido > r.queda then raise exception 'De «%» solo quedan % por recoger', r.name, r.queda; end if;
    if pedido > 0 then its := its || jsonb_build_object('id', r.id, 'name', r.name, 'n', pedido); end if;
  end loop;
  if jsonb_array_length(its) = 0 then raise exception 'No has elegido nada, o ya está todo pedido'; end if;
  insert into comandas (id, ticket_id, num, items, source, status, ready_at, done_at)
  values (p_id, p_ticket, t.num, its, p_source, p_status, case when p_status = 'entregada' then now() end, case when p_status = 'entregada' then now() end);
  return p_id;
end $$;
-- Lo que enseña una tablet o un móvil puesto de pantalla (sin usuario): p_caja = nº de caja, o nada para la barra
create or replace function public.pantalla_ver(p_clave text, p_caja int default null) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when p_caja is null then jsonb_build_object('title', j.title, 'comandas',
      (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'num', c.num, 'status', c.status, 'created_at', c.created_at, 'prep_at', c.prep_at, 'ready_at', c.ready_at) order by c.created_at), '[]'::jsonb)
       from comandas c where c.status in ('nueva','preparando','lista') or (c.status = 'entregada' and c.done_at > now() - interval '2 minutes')))
    else jsonb_build_object('title', j.title, 'at', p.at, 'data', p.data, 'products',
      (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'cat', x.cat, 'price_cents', x.price_cents, 'sort', x.sort, 'active', true) order by x.sort), '[]'::jsonb)
       from products x where x.active and x.price_cents > 0 and not x.agotado)) end
  from jornada j left join caja_pantalla p on p.caja = p_caja
  where j.id = 1 and j.pant_code = p_clave;
$$;
-- Lo que ve el cliente con su QR (sin usuario y sin datos personales)
create or replace function public.ticket_ver(p_token text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('num', t.num, 'total', t.total_cents, 'voided', t.voided, 'at', t.created_at, 'title', (select title from jornada where id = 1),
    'items', ticket_queda(t.id),
    'comandas', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'items', c.items, 'status', c.status, 'at', c.created_at) order by c.created_at), '[]'::jsonb)
                 from comandas c where c.ticket_id = t.id and c.status <> 'devuelta'))
  from tickets t where t.token = p_token;
$$;
-- El cliente pide al escanear el QR de la barra
create or replace function public.pedir(p_token text, p_bar text, p_items jsonb, p_id uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare tid uuid;
begin
  if p_bar is distinct from (select bar_code from jornada where id = 1) then raise exception 'Ese no es el QR de la barra'; end if;
  select id into tid from tickets where token = p_token; if tid is null then raise exception 'No encontramos ese pedido'; end if;
  return crear_comanda(tid, p_items, p_id, 'cliente', 'nueva');
end $$;
-- La barra o la caja piden por el cliente (sin móvil o sin cobertura)
create or replace function public.pedir_equipo(p_ticket uuid, p_items jsonb, p_id uuid, p_ya boolean) returns uuid
language plpgsql security definer set search_path = public as $$
begin
  if not (in_area('barra') or in_area('caja')) then raise exception 'Solo la barra o la caja'; end if;
  return crear_comanda(p_ticket, p_items, p_id, case when in_area('barra') then 'barra' else 'caja' end, case when p_ya then 'entregada' else 'nueva' end);
end $$;
create or replace function public.comanda_estado(p_id uuid, p_status text) returns void
language plpgsql security definer set search_path = public as $$
declare s text;
begin
  if not (in_area('barra') or in_area('caja')) then raise exception 'Solo la barra o la caja'; end if;
  select status into s from comandas where id = p_id for update; if s is null or s = p_status then return; end if;
  if s = 'devuelta' then raise exception 'Esa comanda ya se devolvió al ticket'; end if;
  if s = 'entregada' and p_status = 'devuelta' then raise exception 'Ya está entregada'; end if;
  update comandas set status = p_status, prep_at = case when p_status = 'nueva' then null else coalesce(prep_at, now()) end,
    ready_at = case when p_status in ('nueva','preparando') then null else coalesce(ready_at, now()) end,
    done_at = case when p_status = 'entregada' then now() end where id = p_id;
end $$;
-- Cualquiera de la barra puede quitar algo del menú porque se ha acabado, sin poder tocar nombres ni precios
create or replace function public.marcar_agotado(p_id uuid, p_agotado boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (in_area('barra') or manages('caja')) then raise exception 'Solo la barra puede marcar algo como agotado'; end if;
  update products set agotado = coalesce(p_agotado, false) where id = p_id;
end $$;
-- Al anular un ticket, lo que estuviera por preparar se quita de la barra
create or replace function public.ticket_anulado() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.voided and not old.voided then update comandas set status = 'devuelta' where ticket_id = new.id and status in ('nueva','preparando','lista'); end if;
  return new;
end $$;
drop trigger if exists al_anular on public.tickets;
create trigger al_anular after update on public.tickets for each row execute function public.ticket_anulado();
-- La caja cambia un ticket ya cobrado: lo entregado no se toca, y lo que estuviera por hacer se corrige también en la barra
create or replace function public.editar_ticket(p_id uuid, p_antes jsonb, p_items jsonb, p_op uuid) returns void
language plpgsql security definer set search_path = public as $$
declare t record; r record; k record; p record; quiero jsonb; tengo jsonb; antes jsonb; its jsonb := '[]'; mas jsonb := '[]'; cits jsonb;
  n int; dado int; quitar int; aqui int; tocada uuid; total int; e record;
begin
  if not in_area('caja') then raise exception 'Solo la caja puede cambiar un ticket'; end if;
  select * into t from tickets where id = p_id for update;
  if t is null then raise exception 'No encontramos ese ticket'; end if;
  if exists (select 1 from jsonb_array_elements(t.cambios) x where x->>'op' = p_op::text) then return; end if;   -- reintento del mismo cambio
  if t.voided then raise exception 'Ese ticket está anulado'; end if;
  if exists (select 1 from jsonb_array_elements(p_items) x where (x->>'n')::int not between 0 and 99) then raise exception 'Cantidad no válida'; end if;
  select coalesce(jsonb_object_agg(x->>'id', (x->>'n')::int), '{}') into quiero from jsonb_array_elements(p_items) x where (x->>'n')::int > 0;
  select coalesce(jsonb_object_agg(x->>'id', (x->>'n')::int), '{}') into antes from jsonb_array_elements(p_antes) x;
  select coalesce(jsonb_object_agg(x->>'id', (x->>'n')::int), '{}') into tengo from jsonb_array_elements(t.items) x;
  if antes <> tengo then raise exception 'Alguien acaba de cambiar este ticket. Ábrelo otra vez'; end if;
  if quiero = tengo then raise exception 'No has cambiado nada'; end if;
  -- lo que ya estaba en el ticket conserva su precio
  for r in select x->>'id' id, x->>'name' name, (x->>'n')::int n, (x->>'c')::int c from jsonb_array_elements(t.items) x loop
    n := coalesce((quiero->>r.id)::int, 0);
    select coalesce(sum((y->>'n')::int) filter (where c.status = 'entregada'), 0), coalesce(sum((y->>'n')::int), 0) - n into dado, quitar
      from comandas c, jsonb_array_elements(c.items) y where c.ticket_id = p_id and c.status <> 'devuelta' and y->>'id' = r.id;
    if n < dado then raise exception 'De «%» ya se han entregado %', r.name, dado; end if;
    if n > r.n then
      if exists (select 1 from products where id::text = r.id and agotado) then raise exception '«%» está agotado', r.name; end if;
      mas := mas || jsonb_build_object('id', r.id, 'name', r.name, 'n', n - r.n);
    end if;
    for k in select id, items from comandas where ticket_id = p_id and status in ('nueva','preparando','lista') order by status = 'nueva' desc, created_at desc loop
      exit when quitar <= 0;
      select coalesce(sum((y->>'n')::int), 0) into aqui from jsonb_array_elements(k.items) y where y->>'id' = r.id;
      continue when aqui = 0;
      aqui := least(aqui, quitar); quitar := quitar - aqui; tocada := k.id;
      select coalesce(jsonb_agg(case when y->>'id' = r.id then jsonb_set(y, '{n}', to_jsonb((y->>'n')::int - aqui)) else y end) filter (where y->>'id' <> r.id or (y->>'n')::int > aqui), '[]')
        into cits from jsonb_array_elements(k.items) y;
      update comandas set items = cits, editada_at = now() where id = k.id;
    end loop;
    if n > 0 then its := its || jsonb_build_object('id', r.id, 'name', r.name, 'n', n, 'c', r.c); end if;
  end loop;
  -- lo nuevo, al precio de ahora
  for e in select key id, value::int n from jsonb_each_text(quiero) where not tengo ? key loop
    select * into p from products where id::text = e.id and active and price_cents > 0;
    if p is null then raise exception 'Eso ya no está a la venta'; end if;
    if p.agotado then raise exception '«%» está agotado', p.name; end if;
    its := its || jsonb_build_object('id', e.id, 'name', p.name, 'n', e.n, 'c', p.price_cents);
    mas := mas || jsonb_build_object('id', e.id, 'name', p.name, 'n', e.n);
  end loop;
  -- lo que se añade entra en el pedido que ya esté en la barra, si aún no se ha entregado
  if tocada is null and jsonb_array_length(mas) > 0 then
    select id into tocada from comandas where ticket_id = p_id and status in ('nueva','preparando','lista') order by created_at desc limit 1;
  end if;
  if tocada is not null and jsonb_array_length(mas) > 0 then
    select items into cits from comandas where id = tocada;
    select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'n', s.n)) into cits
      from (select y->>'id' id, max(y->>'name') name, sum((y->>'n')::int) n from jsonb_array_elements(cits || mas) y group by 1 order by min(y->>'name')) s;
    update comandas set items = cits, status = case when status = 'lista' then 'preparando' else status end, ready_at = null, editada_at = now() where id = tocada;
  end if;
  update comandas set status = 'devuelta' where ticket_id = p_id and items = '[]'::jsonb;
  select coalesce(sum((x->>'n')::int * (x->>'c')::int), 0) into total from jsonb_array_elements(its) x;
  update tickets set items = case when its = '[]' then items else its end, total_cents = case when its = '[]' then total_cents else total end, voided = (its = '[]'),
    cambios = cambios || jsonb_build_object('op', p_op, 'at', now(), 'by', auth.uid(), 'dif', total - t.total_cents, 'antes', t.items) where id = p_id;
end $$;
-- Los números vuelven a empezar en el 1 (solo si no queda ningún ticket)
create or replace function public.reiniciar_numeros() returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Solo administradores'; end if;
  if exists (select 1 from tickets) then raise exception 'Todavía hay tickets'; end if;
  alter table public.tickets alter column num restart with 1;
end $$;

create or replace function public.claim_push(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.is_approved() then raise exception 'No autorizado'; end if;
  delete from push_subscriptions where endpoint = p_endpoint and user_id <> auth.uid();
  insert into push_subscriptions (endpoint, user_id, p256dh, auth) values (p_endpoint, auth.uid(), p_p256dh, p_auth)
  on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth, user_id = excluded.user_id;
end $$;
create or replace function public.push_counts() returns table(user_id uuid, n bigint)
language sql stable security definer set search_path = public as $$
  select s.user_id, count(*) from push_subscriptions s where public.is_admin() group by s.user_id;
$$;
create or replace function public.set_my_email(p_email text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'No autorizado'; end if;
  if trim(p_email) !~ '^[^@\s,;<>]+@[^@\s,;<>]+\.[^@\s,;<>]+$' then raise exception 'El correo no parece correcto'; end if;
  update profiles set email = lower(trim(p_email)) where id = auth.uid();
end $$;
create or replace function public.admin_set_password(uid uuid, new_password text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.is_admin() then raise exception 'Solo administradores'; end if;
  if length(new_password) < 6 then raise exception 'La contraseña debe tener al menos 6 caracteres'; end if;
  update auth.users set encrypted_password = extensions.crypt(new_password, extensions.gen_salt('bf')), updated_at = now() where id = uid;
end $$;

-- Al registrarse queda «pendiente». El PRIMERO que se registra es administrador.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare first_user boolean;
begin
  perform pg_advisory_xact_lock(7321);
  select not exists (select 1 from profiles where is_admin) into first_user;
  insert into profiles (id, full_name, username, email, status, is_admin)
  values (new.id, left(coalesce(new.raw_user_meta_data->>'full_name', ''), 100),
    lower(coalesce(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1))),
    lower(nullif(trim(coalesce(new.raw_user_meta_data->>'contact_email', '')), '')),
    case when first_user then 'approved' else 'pending' end, first_user);
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- ---------- PERMISOS (Row Level Security) ----------
do $$ declare t text; r record; begin
  foreach t in array array['members','profiles','jornada','settings','areas','assignments','attendance','checkin_codes','torneos','teams','team_admin','matches',
    'products','tickets','comandas','caja_pantalla','gastos','cartera','ingresos','vendors','signups','announcements','push_subscriptions','backups','cron_state','app_secrets'] loop
    execute format('alter table public.%I enable row level security', t);
    for r in select policyname from pg_policies where schemaname = 'public' and tablename = t loop
      execute format('drop policy %I on public.%I', r.policyname, t);
    end loop;
  end loop;
  -- Los administradores lo gestionan todo
  foreach t in array array['members','jornada','settings','areas','assignments','attendance','checkin_codes','torneos','teams','team_admin','matches',
    'products','tickets','comandas','gastos','cartera','ingresos','vendors','signups','announcements','backups'] loop
    execute format('create policy adm on public.%I for all using (public.is_admin()) with check (public.is_admin())', t);
  end loop;
  -- Lo que ven todos los usuarios aceptados
  foreach t in array array['members','jornada','settings','areas','assignments','torneos','teams','matches','products','vendors'] loop
    execute format('create policy lee on public.%I for select using (public.is_approved())', t);
  end loop;
end $$;

create policy ve on public.profiles for select using (id = auth.uid() or public.is_admin());
create policy cambia on public.profiles for update using (public.is_admin()) with check (public.is_admin());
create policy borra on public.profiles for delete using (public.is_admin());
create policy mia on public.attendance for select using (member_id = public.my_member());
create policy lee on public.announcements for select using (public.is_approved() and (audience = 'all' or public.is_admin()));
create policy mio on public.push_subscriptions for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Responsables: cada uno su actividad (no pueden nombrar a otros responsables)
create policy resp_i on public.assignments for insert with check (public.manages(area) and not is_manager);
create policy resp_u on public.assignments for update using (public.manages(area) and not is_manager) with check (public.manages(area) and not is_manager);
create policy resp_d on public.assignments for delete using (public.manages(area) and not is_manager);
create policy resp on public.torneos for update using (public.manages(sport)) with check (public.manages(sport));
create policy resp on public.teams for all using (public.manages(sport)) with check (public.manages(sport));
create policy resp on public.matches for all using (public.manages(sport)) with check (public.manages(sport));
create policy resp on public.team_admin for all using (public.manages(public.team_sport(team_id))) with check (public.manages(public.team_sport(team_id)));
create policy resp on public.products for all using (public.manages('barra') or public.manages('caja')) with check (public.manages('barra') or public.manages('caja'));
create policy resp on public.vendors for all using (public.manages('mercadillo')) with check (public.manages('mercadillo'));
-- Caja: cobra cualquiera que esté asignado a la caja; anulan los responsables
create policy caja_ve on public.tickets for select using (public.in_area('caja') or public.in_area('barra'));
create policy caja on public.caja_pantalla for all using (public.in_area('caja')) with check (public.in_area('caja'));
create policy ve on public.comandas for select using (public.in_area('caja') or public.in_area('barra'));
create policy caja_i on public.tickets for insert with check (public.in_area('caja') and created_by = auth.uid());
create policy caja_u on public.tickets for update using (public.manages('caja')) with check (public.manages('caja'));
-- Ingresos de cada actividad (bingo, tómbola…): los apunta su responsable
create policy resp on public.ingresos for all using (public.manages(area)) with check (public.manages(area));
-- Apuntados: cada responsable ve los de su actividad; la capilla, todo su equipo
create policy resp on public.signups for select using (
  exists (select 1 from unnest(activities) x where public.manages(x)) or ('capilla' = any(activities) and public.in_area('capilla')));

-- ---------- TIEMPO REAL ----------
do $$ declare t text; begin
  foreach t in array array['members','profiles','jornada','settings','areas','assignments','attendance','torneos','teams','team_admin','matches','products','tickets','gastos','cartera','ingresos','vendors','signups','announcements','comandas','caja_pantalla'] loop
    begin execute format('alter publication supabase_realtime add table public.%I', t); exception when others then null; end;
  end loop;
end $$;

-- ---------- ACCESO A TABLAS Y FUNCIONES ----------
grant usage on schema public to anon, authenticated, service_role;
revoke all on all tables in schema public from anon;
grant select, insert, update, delete on all tables in schema public to authenticated;
revoke all on public.app_secrets, public.cron_state from anon, authenticated;
grant usage, select on all sequences in schema public to authenticated;
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated, service_role;
revoke execute on function public.crear_comanda(uuid, jsonb, uuid, text, text) from authenticated;
grant execute on function public.pantalla_ver(text, int), public.ticket_ver(text), public.pedir(text, text, jsonb, uuid) to anon;
grant execute on function public.jornada_publica(), public.apuntarse(jsonb), public.username_available(text) to anon;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

-- ---------- DATOS DE PARTIDA (del Excel del año pasado; solo la primera vez) ----------
do $$ begin
  if exists (select 1 from public.app_secrets where key = 'datos_iniciales') then return; end if;
  insert into public.areas (key, name, icon, roles, sort, active, public_label) values
    ('futbol','Fútbol sala','⚽','["Encargado","Árbitro","Clasificaciones","Balones"]',10,true,'Fútbol sala (apuntar un equipo)'),
    ('voley','Voleibol','🏐','["Encargado","Árbitro","Clasificaciones","Balones"]',20,true,'Voleibol (apuntar un equipo)'),
    ('barra','Barra','🍔','["Encargado","Cocinero","Ayudante de barra"]',30,true,null),
    ('caja','Caja de tickets','🎟️','["Encargado","Cajero"]',40,true,null),
    ('capilla','Capilla','🙏','["Encargado","Organizar el rosario","Avisar a los asistentes"]',50,true,'Rezo del rosario en la capilla'),
    ('organizacion','Organización general','🧹','["Recados","Balones que salen del colegio","Tirar la basura","Limpieza y recogida","Puerta de acceso","Llaves del garaje","Cuestiones organizativas","Otros"]',60,true,null),
    ('mercadillo','Mercadillo','🛍️','["Encargado","Ayudante"]',70,true,'Mercadillo (vender mis cosas)'),
    ('bingo','Bingo','🎱','["Encargado","Ayudante"]',80,true,null),
    ('asistir','Asistir','👋','["Encargado"]',90,true,'Venir a pasar el día'),
    ('tombola','Tómbola','🎁','["Encargado","Ayudante"]',110,false,null),
    ('arco','Tiro con arco','🏹','["Encargado","Ayudante"]',120,false,null),
    ('pato','Pesca del pato','🦆','["Encargado","Ayudante"]',130,false,null),
    ('metalico','Rompecabezas metálico','🧩','["Encargado","Ayudante"]',140,false,null),
    ('puzzle','Concurso de puzzle','🧩','["Encargado","Ayudante"]',150,false,null),
    ('enigmas','Enigmas matemáticos','🔢','["Encargado","Ayudante"]',160,false,null),
    ('futbolin','Futbolín','🕹️','["Encargado","Ayudante"]',170,false,null),
    ('fifa','Torneo FIFA','🎮','["Encargado","Ayudante"]',180,false,null),
    ('impostor','Juego del impostor','🕵️','["Encargado","Ayudante"]',190,false,null)
  on conflict do nothing;
  insert into public.products (cat, name, price_cents, sort) values
    ('comida','Tortilla',250,1), ('comida','Montadito de lomo',250,2), ('comida','Montadito de pollo al whisky',250,3), ('comida','Hamburguesa',250,4),
    ('comida','Bocadillo mexicano',300,5), ('comida','Papas aliñás',250,6), ('comida','Tortilla de camarones',300,7), ('comida','Paella',300,8),
    ('bebida','Cerveza',100,1), ('bebida','Cerveza sin',100,2), ('bebida','Coca-Cola',100,3), ('bebida','Coca-Cola Zero',100,4),
    ('bebida','Fanta naranja',100,5), ('bebida','Fanta limón',100,6), ('bebida','Agua',100,7), ('bebida','Tinto con Casera',100,8),
    ('cafe','Café',0,1), ('cafe','Dulces',0,2);
  insert into public.gastos (cat, concept, price_cents, qty, unit, bought) values
    ('comida','Pollo',570,11,'kg',false), ('comida','Cabeza de lomo',377,20,'kg',false), ('comida','Hamburguesas',1095,3,'cajas de 32',false),
    ('comida','Tortilla',699,15,'tortillas de 1,3 kg',false), ('comida','Pan',19,500,'piezas',false),
    ('colegio','Alquiler del colegio',15000,1,null,false), ('colegio','Persona que nos lo deja',5000,1,null,false);
  insert into public.app_secrets values ('datos_iniciales', now()::text);
end $$;

-- ---------- PERFILES QUE FALTEN ----------
insert into public.profiles (id, full_name, username, status, is_admin)
select u.id, coalesce(u.raw_user_meta_data->>'full_name', ''), lower(coalesce(u.raw_user_meta_data->>'username', split_part(u.email, '@', 1))), 'pending', false
from auth.users u where not exists (select 1 from public.profiles p where p.id = u.id) on conflict do nothing;
update public.profiles set status = 'approved', is_admin = true
where id = (select id from public.profiles order by created_at limit 1) and not exists (select 1 from public.profiles where is_admin);

-- ---------- AVISOS AUTOMÁTICOS (cada 5 minutos) ----------
do $$ begin
  create extension if not exists pg_cron;
  create extension if not exists pg_net;
  perform cron.schedule('jornada-avisos', '*/5 * * * *', $c$
    select net.http_post(url := u.value, body := '{"type":"reminders"}'::jsonb,
      headers := jsonb_build_object('Content-Type','application/json','x-cron-secret', s.value))
    from public.app_secrets u, public.app_secrets s where u.key = 'fn_url' and s.key = 'cron_secret' $c$);
exception when others then raise notice 'Avisos automáticos sin programar: %', sqlerrm; end $$;

select 'Listo ✅' as resultado;
