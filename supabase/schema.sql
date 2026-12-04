-- Synergy CRM — esquema inicial para Supabase.
-- Correr una sola vez en el SQL Editor del dashboard (Database → SQL Editor → New query).

create extension if not exists pg_trgm;

create table if not exists clientes (
  id text primary key, -- correo normalizado (lowercase, trim)
  nombre text not null,
  email text not null,
  telefono text,
  pais text,
  ciudad text,
  notas text,
  fecha_inscripcion timestamptz,
  fin_acceso timestamptz,
  boletos_sin_informacion boolean not null default false,
  -- Fila del CSV de origen donde cayó por última vez este correo. Define el
  -- orden de la lista principal: la fila más alta = la más reciente.
  orden_csv bigint not null default 0,

  fecha_evento text,
  evento text,
  acceso_plataforma text,
  tipo_membresia text,
  vencimiento_skool text, -- texto libre tal como viene del CSV (D/M/YYYY)
  vencimiento_skool_fecha date, -- misma fecha, parseada, para filtrar/ordenar
  invitacion_skool text,
  contacto_whats text,
  llamada text,
  notas_soporte text,

  -- Región derivada del evento (tabla de inventario de boletos) o, si el
  -- evento no está catalogado, del país capturado a mano. Se recalcula en
  -- cada migración/reasignación de boletos.
  region text not null default 'LATAM' check (region in ('MX', 'US', 'LATAM')),

  accesos jsonb not null default '{
    "general": {"activo": false, "cantidad": 0, "variante": null},
    "vip": {"activo": false, "cantidad": 0, "variante": null},
    "black": {"activo": false, "cantidad": 0, "variante": null}
  }'::jsonb,

  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

create index if not exists idx_clientes_orden_csv on clientes (orden_csv desc);
create index if not exists idx_clientes_evento on clientes (evento);
create index if not exists idx_clientes_tipo_membresia on clientes (tipo_membresia);
create index if not exists idx_clientes_acceso_plataforma on clientes (acceso_plataforma);
create index if not exists idx_clientes_region on clientes (region);
create index if not exists idx_clientes_fecha_inscripcion on clientes (fecha_inscripcion);
create index if not exists idx_clientes_vencimiento_skool_fecha on clientes (vencimiento_skool_fecha);
create index if not exists idx_clientes_nombre_trgm on clientes using gin (nombre gin_trgm_ops);
create index if not exists idx_clientes_email_trgm on clientes using gin (email gin_trgm_ops);

create table if not exists eventos_timeline (
  -- text, no uuid: los eventos de la importación masiva usan ids propios
  -- ("import-correo@..."), los generados por la app sí son UUID v4 pero se
  -- guardan igual como texto.
  id text primary key default gen_random_uuid()::text,
  cliente_id text not null references clientes (id) on delete cascade,
  tipo text not null,
  detalle text,
  autor text not null,
  fecha timestamptz not null default now()
);

create index if not exists idx_eventos_cliente_id on eventos_timeline (cliente_id, fecha);
create index if not exists idx_eventos_fecha on eventos_timeline (fecha desc);
create index if not exists idx_eventos_tipo on eventos_timeline (tipo);

-- RLS activo sin policies: bloquea cualquier acceso vía la publishable key
-- (anon). Toda la app pasa por el servidor de Next.js usando la secret key,
-- que ignora RLS. Si más adelante agregas acceso directo desde el
-- navegador, tendrás que crear policies explícitas aquí.
alter table clientes enable row level security;
alter table eventos_timeline enable row level security;

-- Integración con Kajabi: id del contacto en Kajabi, para no tener que
-- rebuscarlo por correo en cada alta/otorgamiento de oferta.
alter table clientes add column if not exists kajabi_contact_id text;

-- Clasificación propia del CRM (independiente de los tags de Kajabi),
-- capturada opcionalmente al dar de alta un cliente desde el formulario.
alter table clientes add column if not exists etiqueta text;

-- Tags del cliente (distintos de "etiqueta"): clasificación libre que se
-- asigna después, desde el panel del cliente — no en el alta. Un cliente
-- puede tener varios.
alter table clientes add column if not exists tags jsonb not null default '[]'::jsonb;

-- Catálogos administrables desde "Biblioteca" (menú lateral): las listas de
-- Eventos, Etiquetas y Tags que alimentan los desplegables con buscador de
-- toda la app. Cualquiera puede agregar opciones nuevas ahí sin tocar código.
create table if not exists catalogo_opciones (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('evento', 'etiqueta', 'tag')),
  valor text not null,
  creado_en timestamptz not null default now(),
  unique (tipo, valor)
);
alter table catalogo_opciones enable row level security;

insert into catalogo_opciones (tipo, valor) values
  ('evento', 'BOOTCAMP'),
  ('evento', 'WMDL-MX'),
  ('evento', 'WJS-MX'),
  ('evento', 'USA-WMDL'),
  ('evento', 'USA-WJS'),
  ('evento', 'EPUS - DALLAS'),
  ('evento', 'EPUS - AUSTIN'),
  ('evento', 'EPUS - SAN ANTONIO'),
  ('evento', 'EPUS - HOUSTON'),
  ('evento', 'EPUS - TAMPA'),
  ('evento', 'EPUS - ORLANDO'),
  ('evento', 'EPUS - MIAMI'),
  ('evento', 'EPUS - NEWARK'),
  ('evento', 'EPUS - CHICAGO'),
  ('evento', 'EPUS - BOSTON'),
  ('evento', 'EPUS - PHILADELPHIA'),
  ('evento', 'EPUS - SAN JOSE'),
  ('evento', 'EPUS - L.A.'),
  ('evento', 'EPUS - SAN DIEGO'),
  ('evento', 'EPUS - PHOENIX'),
  ('evento', 'EPUS - ATLANTA'),
  ('evento', 'EPUS - LAS VEGAS'),
  ('evento', 'EPUS - SACRAMENTO'),
  ('evento', 'EPUS - SAN FRANCISCO'),
  ('evento', 'EPUS - WASHINGTON'),
  ('evento', 'EPMX - GDL'),
  ('evento', 'EPMX - CDMX'),
  ('evento', 'EPMX - QRO'),
  ('evento', 'EPMX - MTY'),
  ('evento', 'EPMX - LEON'),
  ('evento', 'EPMX - PUEBLA'),
  ('evento', 'EPMX - AGS'),
  ('evento', 'EPMX - TOLUCA'),
  ('evento', 'EPMX - MORELIA'),
  ('evento', 'Equipo Sinergéticos'),
  ('evento', 'BGI'),
  ('evento', 'COL-WJS'),
  ('evento', 'PERU-WJS'),
  ('evento', 'EXTERNO'),
  ('evento', 'SYNERGY'),
  ('evento', 'SIN EVENTO-MX'),
  ('evento', 'SIN EVENTO-USA'),
  ('evento', 'COMITE'),
  ('evento', 'PLAN CORP. WEBINAR'),
  ('evento', 'EPUS - DENVER'),
  ('evento', 'EPUS - FRESNO'),
  ('evento', 'EPPERU - LIMA'),
  ('evento', 'EPCOL - MEDELLIN'),
  ('evento', 'EPCOL - BOGOTA'),
  ('evento', 'EPUS - SALT LAKE'),
  ('evento', 'EPUS - ALBUQUERQUE'),
  ('evento', 'EPUS - SEATTLE'),
  ('evento', 'LATAM SUR-JS'),
  ('evento', 'LATAM CENTRO-JS'),
  ('evento', 'EPUS - PORTLAND'),
  ('evento', 'EPUS - JACKSONVILLE'),
  ('evento', 'EPUS - WEST PALM'),
  ('evento', 'EPUS - BALTIMORE'),
  ('evento', 'EPMX - CHIHUAHUA'),
  ('evento', 'WJS- EUR'),
  ('evento', 'EPMX - SLP'),
  ('evento', 'EPMX - VTA'),
  ('evento', 'EPMX - PACH'),
  ('evento', 'EPMX - HMO'),
  ('evento', 'EPUS - CHARLOTTE'),
  ('evento', 'EPCA - TORONTO'),
  ('evento', 'EPMX - JUAREZ'),
  ('evento', 'EPMX-CHIHUAHUA'),
  ('evento', 'EPMX-TIJUANA'),
  ('evento', 'EPMX-MERIDA'),
  ('evento', 'EPMX-CANCUN'),
  ('evento', 'EPCA - VANCOUVER'),
  ('evento', 'EPUSA-REPUBLICA DOMINICANA'),
  ('evento', 'EPMX-REY'),
  ('evento', 'VIP-SU'),
  ('evento', 'GRAL-SU'),
  ('evento', 'EPMX-MXL'),
  ('etiqueta', 'BLACK ACCESS'),
  ('etiqueta', 'MÁS+'),
  ('etiqueta', 'Renovacion'),
  ('etiqueta', 'Equipo Sinergéticos'),
  ('etiqueta', 'BGI'),
  ('etiqueta', 'REVOCADO'),
  ('etiqueta', 'BECA'),
  ('etiqueta', 'MÁS+ USA'),
  ('etiqueta', 'MBA'),
  ('etiqueta', 'LegendarIA MX'),
  ('etiqueta', 'LegendarIA US'),
  ('etiqueta', 'LegendarIA LATAM')
on conflict (tipo, valor) do nothing;

-- Cursor de la sincronización periódica con Kajabi (reemplaza al webhook
-- nativo, sin permiso disponible para esta cuenta): guarda hasta qué
-- momento ya se revisó, para no reprocesar clientes en cada corrida ni,
-- sobre todo, reprocesar el historial completo la primera vez que corre.
create table if not exists kajabi_sync_estado (
  clave text primary key,
  valor text,
  actualizado_en timestamptz not null default now()
);
alter table kajabi_sync_estado enable row level security;

-- Archivado (no borrado real): al "eliminar" un cliente desde el CRM se
-- borra de verdad en Kajabi, pero aquí solo se marca con la fecha — sale de
-- la lista principal pero conserva su fila y su timeline completa para
-- poder auditar quién lo eliminó y cuándo.
alter table clientes add column if not exists eliminado_en timestamptz;
create index if not exists idx_clientes_eliminado_en on clientes (eliminado_en);

-- Autenticación propia del CRM (no Supabase Auth): usuarios internos con
-- contraseña propia (bcrypt) y rol fijo (admin/coordinador/abeja). El
-- login/JWT se maneja en la app (src/lib/auth.ts) — esta tabla es la única
-- fuente de verdad de credenciales y permisos.
create table if not exists usuarios (
  id uuid primary key default gen_random_uuid(),
  email text not null unique, -- normalizado (lowercase/trim) por la app, igual que clientes.id
  nombre text not null, -- se usa como "autor" en eventos_timeline
  password_hash text not null,
  rol text not null check (rol in ('admin', 'coordinador', 'abeja')),
  activo boolean not null default true,
  -- Se incrementa en cada cambio de rol/activo/password: invalida de
  -- inmediato cualquier sesión (JWT) ya emitida para este usuario.
  token_version integer not null default 1,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  ultimo_login timestamptz
);
alter table usuarios enable row level security;

-- Pausa de membresía: revoca el acceso en Kajabi de inmediato pero "congela"
-- los días que le quedaban, para que al reanudar no se le regale un año
-- completo de nuevo. fin_acceso_al_pausar es una foto de fin_acceso tomada
-- justo al pausar — de ahí se calculan los días restantes al reanudar.
alter table clientes add column if not exists pausado_en timestamptz;
alter table clientes add column if not exists fin_acceso_al_pausar timestamptz;

-- Teléfonos de compradores de Hotmart en espera: Kajabi le otorga la oferta
-- automático (vía su propia integración con Hotmart) sin pasar el teléfono,
-- y el sincronizador de Kajabi (cada ~15 min) suele crear al cliente
-- DESPUÉS de que ya llegó el webhook de Hotmart con el teléfono real. Se
-- guarda aquí hasta que el cliente exista, y ese sincronizador lo recoge.
create table if not exists hotmart_pendientes (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  telefono text not null,
  producto text,
  recibido_en timestamptz not null default now()
);
create index if not exists idx_hotmart_pendientes_email on hotmart_pendientes (email);
alter table hotmart_pendientes enable row level security;

-- Migración desde la forma vieja (email como primary key, una sola fila por
-- correo): se dejaba pisar una compra pendiente por otra si llegaban dos
-- antes de que el cliente existiera (ej. compra el paquete chico y luego el
-- upgrade el mismo día). Idempotente — no hace nada si ya se corrió antes.
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_name = 'hotmart_pendientes' and column_name = 'id'
  ) then
    alter table hotmart_pendientes add column id uuid not null default gen_random_uuid();
    alter table hotmart_pendientes drop constraint hotmart_pendientes_pkey;
    alter table hotmart_pendientes add primary key (id);
  end if;
end $$;

-- Solicitudes de alta de cliente: los vendedores (admin/coordinador/abeja)
-- ya no mandan los datos del cliente por WhatsApp, los llenan aquí junto con
-- el comprobante de pago. Queda "pendiente" hasta que un admin la revisa y
-- aprueba (ahí sí se crea el cliente de verdad, con sus efectos en
-- Kajabi/Skool/GHL) o la rechaza.
create table if not exists solicitudes_cliente (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  correo_pago text not null,
  correo_acceso text not null,
  telefono text not null,
  pais text,
  evento text not null,
  tipo_membresia text not null,
  -- Rutas dentro del bucket privado "comprobantes-pago" (Supabase Storage),
  -- no URLs públicas — se firman al vuelo para mostrarlas.
  comprobantes text[] not null default '{}',
  estado text not null default 'pendiente' check (estado in ('pendiente', 'aprobada', 'rechazada')),
  solicitado_por_id uuid not null references usuarios (id),
  solicitado_por_nombre text not null,
  nota_revision text,
  revisado_por text,
  revisado_en timestamptz,
  cliente_id text references clientes (id),
  creado_en timestamptz not null default now()
);
create index if not exists idx_solicitudes_estado on solicitudes_cliente (estado, creado_en desc);
create index if not exists idx_solicitudes_solicitado_por on solicitudes_cliente (solicitado_por_id);
alter table solicitudes_cliente enable row level security;

-- Solicitud de "upgrade" de un cliente YA existente (3/6 Meses → 12 Meses de
-- Skool) — a diferencia de solicitudes_cliente (alta de un cliente nuevo),
-- esta es la que dispara el botón "Solicitar upgrade a 12 meses" del perfil
-- (ClientePanel.tsx), pensado para quien no puede editar clientes
-- directamente (abeja, y coordinador en el Club). Al aprobarla solo se
-- cambia tipo_membresia + se recalcula vencimiento_skool — ver
-- aprobarUpgradeMembresia (db.ts) — sin tocar Kajabi ni accesos.
create table if not exists solicitudes_upgrade_membresia (
  id uuid primary key default gen_random_uuid(),
  cliente_id text not null references clientes (id),
  -- Foto del tipo de membresía al momento de solicitar — por si cambia antes
  -- de que se revise, para que quede claro qué se estaba pidiendo.
  membresia_actual text not null,
  -- Rutas dentro del bucket privado "comprobantes-pago" (mismo bucket que
  -- solicitudes_cliente), no URLs públicas — se firman al vuelo al revisar.
  comprobantes text[] not null default '{}',
  notas text,
  estado text not null default 'pendiente' check (estado in ('pendiente', 'aprobada', 'rechazada')),
  solicitado_por_id uuid not null references usuarios (id),
  solicitado_por_nombre text not null,
  nota_revision text,
  revisado_por text,
  revisado_en timestamptz,
  creado_en timestamptz not null default now()
);
create index if not exists idx_solicitudes_upgrade_cliente on solicitudes_upgrade_membresia (cliente_id, estado);
alter table solicitudes_upgrade_membresia enable row level security;

-- "Otras Ofertas": roster independiente de clientes (Club Sinergético). Un
-- registro por persona (correo normalizado como id) — mismo criterio que
-- clientes.id, pero en su propio espacio: la misma persona puede existir en
-- ambas tablas como registros no relacionados, a propósito (no se mezclan
-- las listas del Club y de otras ofertas).
create table if not exists otras_ofertas_clientes (
  id text primary key, -- correo normalizado (lowercase, trim)
  nombre text not null,
  email text not null,
  telefono text,
  tags jsonb not null default '[]'::jsonb,
  etiqueta text,
  orden_csv bigint not null default 0,
  kajabi_contact_id text,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);
create index if not exists idx_otras_ofertas_clientes_orden_csv on otras_ofertas_clientes (orden_csv desc);
create index if not exists idx_otras_ofertas_clientes_nombre_trgm on otras_ofertas_clientes using gin (nombre gin_trgm_ops);
create index if not exists idx_otras_ofertas_clientes_email_trgm on otras_ofertas_clientes using gin (email gin_trgm_ops);
alter table otras_ofertas_clientes enable row level security;

-- Historial de ofertas otorgadas a un registro de otras_ofertas_clientes,
-- fechado. Reimportar a la misma persona con otra oferta NUNCA pisa una fila
-- anterior — siempre agrega una nueva, para saber cuándo se otorgó cada una.
create table if not exists otras_ofertas_otorgadas (
  id uuid primary key default gen_random_uuid(),
  cliente_id text not null references otras_ofertas_clientes (id) on delete cascade,
  oferta_id text not null,
  oferta_titulo text not null,
  fecha_otorgada timestamptz not null default now(),
  fin_acceso timestamptz not null, -- fecha_otorgada + 365 días
  otorgado_por text not null,
  revocado_en timestamptz, -- null = sigue activa; se puede revocar desde el detalle del cliente
  revocado_por text
);
create index if not exists idx_otras_ofertas_otorgadas_cliente_id on otras_ofertas_otorgadas (cliente_id, fecha_otorgada desc);
alter table otras_ofertas_otorgadas enable row level security;

-- Ofertas EXTRA (no la del Club) otorgadas a un cliente del Club Sinergético
-- ya existente, desde su panel o su alta. FK a `clientes`, no a
-- otras_ofertas_clientes — son dos rosters completamente distintos.
create table if not exists clientes_ofertas (
  id uuid primary key default gen_random_uuid(),
  cliente_id text not null references clientes (id) on delete cascade,
  oferta_id text not null,
  oferta_titulo text not null,
  fecha_otorgada timestamptz not null default now(),
  fin_acceso timestamptz not null,
  otorgado_por text not null,
  revocado_en timestamptz, -- null = sigue activa; se puede revocar desde el panel del cliente
  revocado_por text
);
create index if not exists idx_clientes_ofertas_cliente_id on clientes_ofertas (cliente_id, fecha_otorgada desc);
alter table clientes_ofertas enable row level security;

-- Perfil de usuario autogestionado: teléfono(s) y foto se piden al iniciar
-- sesión si faltan (ver Sidebar.tsx / MiPerfilModal.tsx), tanto para
-- usuarios nuevos (autoregistro) como para los ya existentes. Array, no un
-- solo texto: cada quien puede agregar más de un teléfono a su perfil.
alter table usuarios add column if not exists telefonos text[] not null default '{}';
alter table usuarios add column if not exists foto_url text;

-- Se marca la primera vez que un admin activa la cuenta (activo pasa a
-- true) y ya no se toca después. Con el autoregistro dejando entrar al
-- usuario para ver la pantalla de "acceso pendiente" (ya no se le niega el
-- login mientras espera aprobación), "nunca inició sesión" deja de servir
-- para distinguir un autoregistro recién llegado de una cuenta que un
-- admin desactivó después de haberla aprobado alguna vez — esta columna sí
-- se queda fija para siempre y no depende de si ya inició sesión.
alter table usuarios add column if not exists primera_aprobacion_en timestamptz;

-- Preferencia personal (no la decide un admin): apaga la mascota
-- AsistenteAbeja.tsx para ese usuario, desde "Mi perfil". Default true —
-- nadie la pierde hasta que la apague a propósito.
alter table usuarios add column if not exists abeja_activa boolean not null default true;

-- Control de acceso por usuario a las subplataformas (workspaces del
-- Sidebar: "club", "certificaciones", "community-manager", "coordinacion" —
-- mismos ids que WORKSPACES en Sidebar.tsx), encima del control por rol que
-- ya existe en permisos.ts. null = sin restricción adicional (todos los
-- usuarios existentes quedan igual que antes al migrar); un array (aunque
-- esté vacío) es la lista blanca que un admin marcó a mano desde Usuarios.
-- Nunca aplica a un admin (siempre ve todas las que su rol ya permite).
alter table usuarios add column if not exists subplataformas_permitidas text[];

-- "Fin de acceso" deja de ser un dato guardado aparte (clientes.fin_acceso
-- queda como columna legado, ya no se lee ni se escribe): a partir de
-- ahora se calcula siempre como (fecha_renovacion si existe, si no
-- fecha_inscripcion) + 1 año — ver finAccesoCalculado() en
-- src/lib/fechas.ts. fecha_renovacion la pone el botón "Renovar" de este
-- CRM (o se corrige a mano en el perfil), sin tocar fecha_inscripcion —
-- son dos fechas separadas a propósito.
alter table clientes add column if not exists fecha_renovacion timestamptz;

-- "accesos" pasa de un objeto único por categoría a una LISTA por categoría
-- (general/vip/black), porque algunos eventos reales dan boletos en MX y en
-- US a la vez al mismo cliente — con un solo detalle por categoría se
-- perdía uno de los dos. Las filas ya guardadas con la forma vieja se leen
-- bien igual (normalizarAccesos() en src/lib/supabase-map.ts las sube sola
-- al leer), no hace falta migrarlas todas de golpe — pero si se quiere
-- limpio desde ya, correr `npm run asignar-boletos` las reescribe.
alter table clientes alter column accesos set default '{"general": [], "vip": [], "black": []}'::jsonb;

-- Cuando un admin corrige los accesos a mano ("Editar accesos"), esta
-- columna queda en true — mientras esté así, ningún recálculo automático
-- (recalcularAccesos, ni el job masivo `npm run asignar-boletos`) vuelve a
-- tocar los boletos de ese cliente. Se libera con el botón "Volver a
-- calcular automático" del panel.
alter table clientes add column if not exists accesos_editado_manual boolean not null default false;

-- Id del "lead" en el CRM de VSL (equipo de Soporte) que originó esta
-- solicitud, cuando se creó sola por la sincronización automática (no a
-- mano por un vendedor) — ver src/lib/sincronizar-vsl.ts. Único: evita
-- crear una solicitud duplicada del mismo lead en cada corrida del cron.
-- NULL para toda solicitud llenada normal por el formulario.
alter table solicitudes_cliente add column if not exists lead_id_vsl text unique;

-- Etiqueta opcional (mismo catálogo que clientes.etiqueta) — para casos como
-- "MÁS+"/"BLACK ACCESS" que ya no van en evento (ver calcularAccesos en
-- boletos.ts): se le suman a los accesos que le tocan por evento, no los
-- reemplazan. Se copia al cliente real al aprobar la solicitud.
alter table solicitudes_cliente add column if not exists etiqueta text;

-- Cuándo se asignó la etiqueta ACTUAL del cliente (null = nunca se asignó
-- por este flujo, ej. los 769 clientes migrados el 2026-09-02 desde el CSV,
-- cuyo evento MÁS+/BLACK ACCESS se movió a etiqueta con un script — ver
-- migrar-etiqueta en el historial de scripts). Sirve para que
-- finAccesoConEtiqueta() (fechas.ts) sepa si debe ajustar "Fin de acceso"
-- (+1 año para Black Access, "Vitalicia" para MÁS+) — SOLO para etiquetas
-- asignadas de aquí en adelante, no para las migradas (esas ya traían la
-- fecha de inscripción ajustada a mano desde el CSV de origen).
alter table clientes add column if not exists etiqueta_asignada_en timestamptz;

-- Avisos internos del equipo: solo admin crea/edita/borra (permiso
-- gestionarAvisos), pero todos los roles los ven (permiso verAvisos). Cada
-- aviso nuevo se le muestra como ventana emergente bloqueante a todo
-- usuario que no sea el autor, hasta que confirme "Enterado" — ver
-- avisos_confirmaciones. El polling de GET /api/avisos/pendientes (cada
-- ~30s desde Sidebar.tsx) es lo que lo acerca a "tiempo real" sin
-- depender de websockets, que el proyecto no usa hoy.
create table if not exists avisos (
  id uuid primary key default gen_random_uuid(),
  titulo text not null,
  mensaje text not null,
  autor_id uuid not null references usuarios (id) on delete cascade,
  autor_nombre text not null, -- copiado al crear, mismo criterio que "autor" en eventos_timeline
  creado_en timestamptz not null default now(),
  editado_en timestamptz -- null = nunca se editó
);
create index if not exists idx_avisos_creado_en on avisos (creado_en desc);
alter table avisos enable row level security;

-- Quién confirmó "Enterado" cada aviso, y cuándo — solo visible para admin
-- (se muestra como nota debajo del aviso en /avisos). Borrar el aviso
-- borra en cascada sus confirmaciones; editar el aviso NO las toca.
create table if not exists avisos_confirmaciones (
  id uuid primary key default gen_random_uuid(),
  aviso_id uuid not null references avisos (id) on delete cascade,
  usuario_id uuid not null references usuarios (id) on delete cascade,
  usuario_nombre text not null,
  confirmado_en timestamptz not null default now(),
  unique (aviso_id, usuario_id)
);
alter table avisos_confirmaciones enable row level security;

-- Avisos generados por el sistema (ej. reconciliación automática de Kajabi,
-- ver /api/cron/sincronizar-kajabi) no tienen un usuario real detrás — se
-- guardan con autor_id null y autor_nombre "Kajabi" (ver
-- crearAvisoAutomatico en src/lib/avisos.ts).
alter table avisos alter column autor_id drop not null;

-- Cursor de progreso para la reconciliación de clientes vencidos que
-- recuperaron la oferta de Kajabi por fuera del CRM (ver
-- /api/cron/sincronizar-kajabi) — a diferencia de actualizado_en, este
-- campo SIEMPRE avanza en cada revisión (haya encontrado algo o no), para
-- no quedarse revisando siempre a los mismos primero.
alter table clientes add column if not exists revisado_oferta_en timestamptz;

-- Avisos operativos (ej. reactivaciones automáticas de Kajabi) que solo le
-- interesan al equipo admin — el resto de los roles ni los ve en /avisos ni
-- les aparece la ventana emergente de "Enterado" para ellos. Los avisos
-- normales (los que publica el equipo a mano) se quedan en false, visibles
-- para todos como siempre.
alter table avisos add column if not exists solo_admin boolean not null default false;

-- Snapshot de cada importación de CSV (ImportarClientesModal) — antes la
-- tabla de resultados solo vivía en el estado del navegador: si alguien
-- cerraba la ventana sin descargarla (pasó de verdad, un import real de 120
-- filas se perdió porque se le dio clic fuera del cuadro), no había forma
-- de recuperar quién se dio de alta, quién ya existía y quién falló. "filas"
-- guarda exactamente las mismas columnas que el CSV exportado (Nombre,
-- Correo, Teléfono, CRM, Motivo, Skool, WhatsApp) para poder reconstruir esa
-- descarga después desde la sección de Actividad.
create table if not exists importaciones_csv (
  id uuid primary key default gen_random_uuid(),
  autor text not null,
  filas jsonb not null,
  total integer not null,
  creados integer not null,
  ya_existian integer not null,
  errores integer not null,
  creado_en timestamptz not null default now()
);
create index if not exists idx_importaciones_csv_creado_en on importaciones_csv (creado_en desc);
alter table importaciones_csv enable row level security;

-- Nota libre que el vendedor deja al llenar la Solicitud (ej. "pagó con
-- tarjeta de su hermana", "pidió factura") — se le muestra al admin que la
-- revisa, y al aprobarla queda también en las Notas del perfil del cliente
-- (ver POST /api/solicitudes/[id]/aprobar).
alter table solicitudes_cliente add column if not exists notas text;

-- "Certificaciones" (Legendar-IA): roster independiente de clientes (Club
-- Sinergético y Otras Ofertas), recreado dentro de este CRM a partir del
-- CRM aparte que llevaba estos socios. Solo la base de socios confirmados
-- — sin el pipeline de seguimiento/leads de ese otro CRM (ver
-- src/lib/certificaciones.ts). Un registro por persona (correo normalizado
-- como id), mismo criterio que clientes.id.
create table if not exists certificaciones_clientes (
  id text primary key, -- correo normalizado (lowercase, trim)
  nombre text not null,
  email text,
  telefono text,
  telefono_busqueda text, -- últimos 10 dígitos, para encontrar por teléfono si el correo cambió
  region text, -- MX | US | LATAM | PRES_USA | PRES_MX | BLACK | VSL_MX | VSL_US | VSL_LATAM
  estado text not null default 'NUEVO', -- NUEVO | INVITACION_ENVIADA | ACTIVO | VENCIDO
  notas text,
  fecha_llegada timestamptz not null default now(),
  fecha_invitacion timestamptz,
  fecha_aceptacion timestamptz,
  fecha_vencimiento timestamptz,
  mensaje_bienvenida text not null default 'PENDIENTE', -- PENDIENTE | ENVIADA | INVALIDO
  pausada boolean not null default false,
  fecha_pausa timestamptz,
  tags text[] not null default '{}',
  etiquetas text[] not null default '{}', -- certificaciones asignadas (catálogo "certificacion")
  vendedor text, -- informativo, viene de la hoja de ventas
  monto text,
  total_abonado numeric not null default 0,
  fecha_primer_abono timestamptz,
  creado_por text not null,
  creado_por_rol text not null,
  eliminado boolean not null default false,
  fecha_eliminacion timestamptz,
  creado_en timestamptz not null default now()
);
create index if not exists idx_certificaciones_clientes_nombre_trgm on certificaciones_clientes using gin (nombre gin_trgm_ops);
create index if not exists idx_certificaciones_clientes_email_trgm on certificaciones_clientes using gin (email gin_trgm_ops);
create index if not exists idx_certificaciones_clientes_telefono_busqueda on certificaciones_clientes (telefono_busqueda);
alter table certificaciones_clientes enable row level security;

-- Timeline de un cliente de Certificaciones — mismo patrón que eventos_timeline.
create table if not exists certificaciones_eventos (
  id uuid primary key default gen_random_uuid(),
  cliente_id text not null references certificaciones_clientes (id) on delete cascade,
  tipo text not null,
  nota text,
  autor text not null,
  creado_en timestamptz not null default now()
);
create index if not exists idx_certificaciones_eventos_cliente_id on certificaciones_eventos (cliente_id, creado_en);
alter table certificaciones_eventos enable row level security;

-- Abonos parciales sobre el monto de un cliente de Certificaciones.
create table if not exists certificaciones_abonos (
  id uuid primary key default gen_random_uuid(),
  cliente_id text not null references certificaciones_clientes (id) on delete cascade,
  monto numeric not null,
  moneda text,
  nota text,
  autor text not null,
  creado_en timestamptz not null default now()
);
create index if not exists idx_certificaciones_abonos_cliente_id on certificaciones_abonos (cliente_id, creado_en);
alter table certificaciones_abonos enable row level security;

-- Biblioteca gana 2 catálogos para Certificaciones (certificaciones
-- asignables y su propio catálogo de tags, aparte del de Club) — el check
-- de tipo, no solo el enum de TypeScript, tiene que permitirlos.

-- "Motivo" en Moderación de Community Manager: lista base fija en el
-- componente (Spam/Ofensas/...) + lo que cada usuario vaya agregando acá.

-- "Palabras clave más comunes" (Community Manager): además de la lista
-- fija de palabras vacías en community-manager.ts, cada quien puede
-- descartar una palabra puntual desde la propia gráfica.

-- Solicitudes de alta para Certificaciones — mismo patrón que
-- solicitudes_cliente (Club), pero sin la separación correo de pago/acceso
-- (Certificaciones solo tiene un correo) ni evento (usa region en su
-- lugar). Alimentada por el mismo formulario que ya usa Club (una abeja
-- llena + comprobante, admin revisa) y por la sincronización de VSL
-- (leads que compraron "Certificación LEGENDAR·IA" en vez de "Club
-- Sinergético" — ver src/lib/sincronizar-vsl.ts).
create table if not exists solicitudes_certificacion (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  correo text not null,
  telefono text not null,
  region text,
  monto text,
  etiqueta text, -- certificación del catálogo "certificacion", opcional
  notas text,
  comprobantes text[] not null default '{}',
  estado text not null default 'pendiente' check (estado in ('pendiente', 'aprobada', 'rechazada')),
  solicitado_por_id uuid not null references usuarios (id),
  solicitado_por_nombre text not null,
  nota_revision text,
  revisado_por text,
  revisado_en timestamptz,
  cliente_id text references certificaciones_clientes (id),
  lead_id_vsl text unique,
  creado_en timestamptz not null default now()
);
create index if not exists idx_solicitudes_certificacion_estado on solicitudes_certificacion (estado, creado_en desc);
create index if not exists idx_solicitudes_certificacion_solicitado_por on solicitudes_certificacion (solicitado_por_id);
alter table solicitudes_certificacion enable row level security;

-- Nuevo estado para solicitudes del Club con correo inválido detectado por
-- un admin (ver marcarSolicitudCorreoInvalido en solicitudes.ts) — el
-- vendedor la corrige y reenvía desde "/solicitudes" (sección "Solicitudes
-- inválidas") → vuelve a 'pendiente'. Solo aplica a solicitudes_cliente
-- (Club), no a solicitudes_certificacion.

-- Aviso dirigido a un solo usuario (ej. "tu solicitud tiene correo
-- inválido") en vez de transmitido a todos/admins — null mantiene el
-- comportamiento actual (broadcast por rol vía solo_admin). Un aviso con
-- destinatario_id IGNORA solo_admin: se le muestra solo a esa persona (ver
-- listarAvisosPendientes en avisos.ts).
alter table avisos add column if not exists destinatario_id uuid references usuarios (id) on delete cascade;

-- Estilo del popup: true = ventana emergente en tonos rojo/urgente (ver
-- AvisoPendienteModal en Sidebar.tsx). false = estilo neutro actual, sin
-- cambios de comportamiento para los avisos existentes.
alter table avisos add column if not exists urgente boolean not null default false;

-- Reserva de acceso a Synergy Unlimited 2027: un cliente puede pedir que su
-- acceso calculado este año NO se use ahora, sino que se le respete para la
-- edición del próximo año. Mientras esté activo, congela los accesos
-- (recalcularAccesos/actualizarAccesos en db.ts lo respetan igual que
-- accesos_editado_manual, pero es un concepto aparte: aquí ni siquiera se
-- puede editar a mano) y lo hace aparecer en la pestaña "Guardan acceso
-- SU27" de Otras Ofertas — sin sacarlo de la lista normal de Clientes.
-- guarda_acceso_su27_en es la fecha en que se activó, mismo patrón que
-- pausado_en.
alter table clientes add column if not exists guarda_acceso_su27 boolean not null default false;
alter table clientes add column if not exists guarda_acceso_su27_en timestamptz;

-- Accesos a Synergy Unlimited editados a mano en Certificaciones (mismo
-- formato que clientes.accesos: {general, vip, black}). null = los que toquen
-- por región (ver accesosDeRegion en certificaciones-tipos.ts).
alter table certificaciones_clientes add column if not exists accesos jsonb;

-- Etiquetas ADICIONALES a "etiqueta" (que sigue siendo un solo valor, con su
-- fecha de asignación para el caso de los migrados del CSV) — para cuando un
-- cliente necesita más de una a la vez (ej. ya era MÁS+ y compró Black
-- Access encima). Este campo es enteramente nuevo, así que ninguna de sus
-- etiquetas tiene el problema de los migrados: siempre aplican su bono de
-- inmediato (ver calcularAccesos en boletos.ts y finAccesoConEtiqueta en
-- fechas.ts).
alter table clientes add column if not exists etiquetas_extra text[] not null default '{}';

-- "Apartado 50%" (solo evento USA-WJS): al darlo de alta con ese evento se
-- le otorga el acceso completo de una vez, pero arranca un temporizador de
-- 30 días para liquidar el otro 50%. Mientras apartado_50 sea true, la fila
-- se pinta en rojo pasados los 30 días desde apartado_50_en y aparece en la
-- ventana emergente de "apartados vencidos" (ver listarApartadosVencidos en
-- db.ts) hasta que un admin lo revoque o "apague" el temporizador a mano
-- (porque ya liquidó) — cualquiera de los dos limpia estos dos campos.
alter table clientes add column if not exists apartado_50 boolean not null default false;
alter table clientes add column if not exists apartado_50_en timestamptz;

-- Casilla del formulario de Solicitud (visible solo cuando evento =
-- "USA-WJS"): si el vendedor la marca, al aprobar la solicitud el alta
-- nueva se crea con apartado_50 activo — ver crearCliente en db.ts.
alter table solicitudes_cliente add column if not exists apartado_50 boolean not null default false;

-- Reemplaza destinatario_id (un solo usuario) por una lista — permite elegir
-- "General" (arreglo vacío, se transmite por rol como antes) o "Personal"
-- (uno o varios usuarios elegidos a mano) al crear un aviso. destinatario_id
-- se deja de usar pero no se borra (legado, por si algo viejo lo referencia);
-- se migra su valor una sola vez (el update es idempotente: una vez que
-- destinatarios_ids ya tiene algo, no lo vuelve a tocar).
alter table avisos add column if not exists destinatarios_ids uuid[] not null default '{}';
update avisos set destinatarios_ids = array[destinatario_id]
  where destinatario_id is not null and destinatarios_ids = '{}';

-- Imagen opcional adjunta al aviso (bucket público "avisos-imagenes", igual
-- criterio que avatares: no es información sensible, se guarda la URL
-- pública directo, sin firmar).
alter table avisos add column if not exists imagen_url text;

-- Landing de bienvenida (popup embebido en GHL): registra cada envío y, si
-- encuentra coincidencia por correo o por teléfono contra un cliente ya
-- existente, marca en clientes que esa persona ya entró — ver
-- POST /api/webhooks/landing. telefono_norm (últimos 10 dígitos, sin
-- importar el formato con que haya quedado guardado el teléfono — con/sin
-- "+", con espacios, etc.) es lo que permite emparejar por teléfono con un
-- índice, en vez de comparar formato por formato en cada consulta.
alter table clientes add column if not exists telefono_norm text
  generated always as (right(regexp_replace(coalesce(telefono, ''), '\D', '', 'g'), 10)) stored;
create index if not exists idx_clientes_telefono_norm on clientes (telefono_norm);

alter table clientes add column if not exists landing_registrado_en timestamptz;
alter table clientes add column if not exists landing_ultimo_envio timestamptz;
alter table clientes add column if not exists landing_envios integer not null default 0;

create table if not exists landing_registros (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  email text not null,
  telefono text not null,
  telefono_norm text not null,
  -- Se llena solo si hubo una única coincidencia (ver estado) — si no, se
  -- deja null a propósito: no hay forma segura de adivinar a cuál cliente
  -- pertenece.
  cliente_id text references clientes (id),
  estado text not null default 'sin_coincidencia'
    check (estado in ('enlazado', 'sin_coincidencia', 'revision')),
  pagina text,
  ip text,
  user_agent text,
  envios integer not null default 1,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  -- Mismo correo+teléfono que vuelve a enviar el popup actualiza su propio
  -- registro (sube "envios") en vez de duplicarse.
  unique (email, telefono_norm)
);
create index if not exists idx_landing_registros_cliente on landing_registros (cliente_id);
create index if not exists idx_landing_registros_estado on landing_registros (estado);
alter table landing_registros enable row level security;

-- Community Manager — un registro de publicación por cada vez que se
-- revisa una publicación en Moderación, con sus comentarios. Esto es lo
-- que alimenta Estadísticas (ver obtenerEstadisticas en
-- src/lib/community-manager.ts) — ya no son datos de ejemplo.
create table if not exists cm_publicaciones (
  id uuid primary key default gen_random_uuid(),
  plataforma text not null check (plataforma in ('facebook', 'instagram', 'tiktok', 'skool')),
  enlace text not null,
  tipo_publicacion text not null,
  fecha_revision date not null,
  cantidad_comentarios integer not null default 0,
  cantidad_interacciones integer not null default 0,
  es_pauta boolean not null default false,
  notas text,
  creado_por_id uuid references usuarios (id),
  creado_por_nombre text not null,
  creado_en timestamptz not null default now()
);
create index if not exists idx_cm_publicaciones_plataforma on cm_publicaciones (plataforma, creado_en desc);
alter table cm_publicaciones enable row level security;

-- plataforma queda copiada aquí también (no solo en cm_publicaciones) para
-- no tener que hacer join al calcular Estadísticas por red — supabase-js no
-- hace joins ad-hoc fácilmente sin una vista aparte.
create table if not exists cm_comentarios (
  id uuid primary key default gen_random_uuid(),
  publicacion_id uuid not null references cm_publicaciones (id) on delete cascade,
  plataforma text not null check (plataforma in ('facebook', 'instagram', 'tiktok', 'skool')),
  usuario text not null,
  comentario text not null,
  accion text not null default 'Sin acción' check (accion in ('Sin acción', 'Eliminado', 'Respuesta')),
  motivo text,
  captura_url text,
  creado_en timestamptz not null default now()
);
create index if not exists idx_cm_comentarios_plataforma on cm_comentarios (plataforma, creado_en desc);
create index if not exists idx_cm_comentarios_publicacion on cm_comentarios (publicacion_id);
alter table cm_comentarios enable row level security;

-- "Comentarios borrados" se lleva como Número agregado por publicación
-- (así lo manejaban en Sheets: no detallan cada uno) — las filas de
-- cm_comentarios son solo ejemplos puntuales para "Motivos de eliminación"
-- e Historial, no el conteo real. Ver obtenerEstadisticas en
-- src/lib/community-manager.ts: "Comentarios revisados"/"Comentarios
-- borrados" suman cantidad_comentarios/cantidad_borrados de aquí, no
-- cuentan filas de cm_comentarios.
alter table cm_publicaciones add column if not exists cantidad_borrados integer not null default 0;

-- Para poder identificar (y, si hace falta, revertir) lo que se trajo de
-- la migración del Sheets histórico, separado de lo que se vaya
-- registrando real desde el formulario.
alter table cm_publicaciones add column if not exists migrado_de_sheets boolean not null default false;
alter table cm_comentarios add column if not exists migrado_de_sheets boolean not null default false;

-- El Sheets histórico ("Webinar") deja de tener fecha por publicación en un
-- tramo largo (dejaron de anotarla) — se migra igual, sin inventar una
-- fecha, en vez de perder ese historial de comentarios/interacciones.
alter table cm_publicaciones alter column fecha_revision drop not null;

-- "Respuesta" se suma a Acción (además de "Sin acción"/"Eliminado"): hay
-- comentarios que no se borran ni se dejan tal cual, se les contesta.

-- Skool es distinto a las redes sociales: no hay "publicaciones" ni
-- "comentarios borrados" — es un registro de atención (qué preguntaron,
-- qué se respondió). Tabla aparte de cm_publicaciones/cm_comentarios
-- porque el modelo no tiene nada en común.
create table if not exists cm_skool_atenciones (
  id uuid primary key default gen_random_uuid(),
  fecha date not null,
  usuario text not null,
  pregunta text not null,
  respuesta text not null,
  creado_por_id uuid references usuarios (id),
  creado_por_nombre text not null,
  creado_en timestamptz not null default now()
);
create index if not exists idx_cm_skool_atenciones_fecha on cm_skool_atenciones (creado_en desc);
alter table cm_skool_atenciones enable row level security;

-- Coordinación Académica — portado desde una app aparte (Firebase/Firestore,
-- "Coordinacion-Club-Sinergetico"). Workspace solo-admin (ver permisos.ts,
-- verCoordinacion): mentorías del Club, sus mentores y el calendario de
-- eventos internos. Giras y Grupos de Comunidad NO tienen tabla propia —
-- se consultan en vivo del mismo Google Sheet que ya usaban (ver
-- src/lib/coordinacion.ts), así que siempre están al día sin duplicar datos.
create table if not exists coord_mentores (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  rango text not null check (rango in ('Director', 'Lider', 'Abeja')),
  especialidad text,
  descripcion text,
  activo boolean not null default true,
  creado_en timestamptz not null default now()
);
alter table coord_mentores enable row level security;

-- La app vieja tenía "Creación"/"Difusión"/"Retroalimentación" como 3
-- pantallas de menú, pero las 3 editaban el MISMO documento — aquí es una
-- sola tabla con todos los campos. "estado" (creada/confirmada/concluida/
-- cancelada) era manual y alimentaba un tablero Kanban — se quitan ambos:
-- `concluida` se fija sola en el servidor al guardar la Retro (ver
-- guardarRetroMentoria en src/lib/coordinacion.ts), no hay "cancelada"
-- (para eso se borra el registro).
create table if not exists coord_mentorias (
  id uuid primary key default gen_random_uuid(),
  mentor_id uuid references coord_mentores (id),
  tipo_mentoria text not null check (tipo_mentoria in ('lunes-prin', 'lunes-sin', 'martes', 'miercoles', 'jueves', 'viernes')),
  tema text,
  fecha date not null,
  hora text,
  material boolean not null default false,
  notas text,
  copy_previa text,
  copy_plataforma text,
  aud_inicial integer,
  aud_media integer,
  aud_final integer,
  obs_pub text,
  ideas text,
  preguntas text,
  concluida boolean not null default false,
  creado_por_id uuid references usuarios (id),
  creado_por_nombre text not null,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz
);
create index if not exists idx_coord_mentorias_fecha on coord_mentorias (fecha desc);
alter table coord_mentorias enable row level security;

-- El checklist de difusión (Canva/Telegram/WhatsApp/Marketing/Skool) en la
-- app vieja vivía SOLO en localStorage de cada navegador — nunca
-- sincronizaba entre usuarios. Aquí sí es una tabla real compartida.
create table if not exists coord_mentoria_difusion (
  mentoria_id uuid primary key references coord_mentorias (id) on delete cascade,
  canva boolean not null default false,
  telegram boolean not null default false,
  whatsapp boolean not null default false,
  marketing boolean not null default false,
  skool boolean not null default false
);
alter table coord_mentoria_difusion enable row level security;

-- Eventos internos del calendario de Coordinación (reuniones, webinars) —
-- distinto de "Giras" (que no tiene tabla, viene del Sheet) y distinto de
-- las mentorías (coord_mentorias) y los avisos del Club (tabla avisos).
create table if not exists coord_eventos (
  id uuid primary key default gen_random_uuid(),
  titulo text not null,
  fecha date not null,
  color text,
  hora_inicio text,
  hora_fin text,
  enlace text,
  invitados text,
  notas text,
  descripcion text,
  creado_por_id uuid references usuarios (id),
  creado_por_nombre text not null,
  creado_en timestamptz not null default now()
);
create index if not exists idx_coord_eventos_fecha on coord_eventos (fecha desc);
alter table coord_eventos enable row level security;

-- Generador de flyers de mentorías (porte de una herramienta local que ya
-- funcionaba, fuera de este CRM). Las imágenes base suben una sola vez a
-- Supabase Storage (bucket coord-flyer-assets, público — no es información
-- sensible) en vez de quedarse en localStorage del navegador como el
-- prototipo original, para que estén disponibles sin importar desde qué
-- compu se entre. "fondo" = una imagen por tipo de mentoría (las 6 de
-- TIPOS_MENTORIA_VALIDOS); "foto" = una imagen por mentor, por nombre
-- (texto libre, se cruza contra coord_mentores.nombre al armar el flyer,
-- no FK directa porque el nombre en la planeación pegada puede no calzar
-- exacto con el catálogo). Subir de nuevo para la misma etiqueta reemplaza
-- a la anterior (upsert), no se acumulan versiones viejas.
create table if not exists coord_flyer_assets (
  id uuid primary key default gen_random_uuid(),
  categoria text not null check (categoria in ('fondo', 'foto')),
  etiqueta text not null, -- tipo_mentoria (fondo) o nombre del mentor (foto)
  archivo_nombre text not null,
  ruta text not null, -- path dentro del bucket coord-flyer-assets
  subido_por text not null,
  creado_en timestamptz not null default now(),
  unique (categoria, etiqueta)
);
alter table coord_flyer_assets enable row level security;

-- Ajustes de tamaño/posición del editor de flyers (arrastrar foto/tema/
-- nombre, sliders de zoom y tamaño) — uno por tipo de mentoría, igual que el
-- prototipo, pero guardado en Supabase en vez de localStorage para que el
-- ajuste hecho en una compu se vea igual en la otra.
create table if not exists coord_flyer_layouts (
  tipo_mentoria text primary key check (tipo_mentoria in ('lunes-prin', 'lunes-sin', 'martes', 'miercoles', 'jueves', 'viernes')),
  cfg jsonb not null,
  actualizado_en timestamptz not null default now()
);
alter table coord_flyer_layouts enable row level security;

-- PNG final del flyer de cada mentoría (ya con tema/nombre/fecha acomodados
-- a mano desde el editor) — se guarda al presionar "Guardar" en Flyers, en
-- vez de solo descargarlo, para poder verlo después desde la pestaña
-- Difusión de esa misma mentoría.
alter table coord_mentorias add column if not exists flyer_url text;

-- Captura de Datos — portado desde una app aparte ("Escáner de hojas") que
-- lee con IA fotos/PDF de hojas de inscripción en papel. A diferencia de la
-- app original (un solo operador, guarda en el disco de esa computadora),
-- aquí varias personas pueden trabajar el mismo evento en paralelo: cada
-- una "toma" la siguiente hoja libre (bloqueo con "for update skip locked",
-- ver tomar_hoja_libre más abajo) y la confirma. Solo admin por ahora (ver
-- verCapturaDatos en permisos.ts) — "varias personas a la vez" hoy es
-- "varios admins a la vez".
create table if not exists cap_eventos (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  fecha date,                          -- fecha del evento (en bases ya creadas: alter table cap_eventos add column if not exists fecha date)
  destino jsonb not null,              -- { id, url, nombre } carpeta principal de Drive
  origen text not null check (origen in ('drive', 'local')),
  carpeta_fotos_id text,               -- subcarpeta de Drive donde se suben fotos locales (si aplica)
  estado text not null default 'abierto' check (estado in ('abierto', 'confirmado')),
  drive jsonb,                         -- { hojaId, hojaUrl, filas, gid } una vez guardado en Drive
  creado_por uuid references usuarios (id),
  creado_en timestamptz not null default now(),
  confirmado_por uuid references usuarios (id),
  confirmado_en timestamptz
);

create table if not exists cap_evento_asignaciones (
  evento_id uuid references cap_eventos (id) on delete cascade,
  usuario_id uuid references usuarios (id),
  primary key (evento_id, usuario_id)
);

-- Cada foto/página de PDF de una hoja de inscripción. `campos` es el dato en
-- vivo mientras la hoja está pendiente/leída (el autoguardado es un PATCH
-- periódico aquí mismo — no hay tabla de borradores aparte, a propósito: no
-- tiene sentido duplicar el mismo dato en dos lados).
create table if not exists cap_hojas (
  id uuid primary key default gen_random_uuid(),
  evento_id uuid not null references cap_eventos (id) on delete cascade,
  estatus text not null check (estatus in ('Completo', 'Apartado', 'Interesado')),
  origen jsonb not null,                -- nombreOriginal/driveId/pagina/paginas/w/h
  estado text not null default 'pendiente'
    check (estado in ('pendiente', 'leida', 'confirmada', 'no_valida')),
  bloqueada_por uuid references usuarios (id),
  bloqueada_hasta timestamptz,
  campos jsonb,                         -- SheetFields
  voucher_box jsonb,
  adjuntas jsonb not null default '[]', -- Adjunta[] — otro pago/foto de la misma ficha, solo lectura
  confirmada_por uuid references usuarios (id),
  confirmada_en timestamptz,
  folio text generated always as (campos ->> 'folio') stored,
  version int not null default 1
);
create unique index if not exists cap_hojas_folio_por_evento on cap_hojas (evento_id, folio)
  where folio is not null and folio <> '' and estado = 'confirmada';
create index if not exists idx_cap_hojas_evento on cap_hojas (evento_id);

-- Cambios hechos a una hoja DESPUÉS de confirmada (corrección posterior) —
-- auditoría, no se usa para deshacer automáticamente.
create table if not exists cap_hojas_historial (
  id bigserial primary key,
  hoja_id uuid references cap_hojas (id) on delete cascade,
  usuario_id uuid references usuarios (id),
  antes jsonb,
  despues jsonb,
  en timestamptz not null default now()
);

-- Reabrir un evento ya confirmado — solo admin, queda registro de quién y
-- por qué. Al volver a confirmar se reemplazan el Excel y la Hoja de Drive.
create table if not exists cap_eventos_reaperturas (
  id bigserial primary key,
  evento_id uuid references cap_eventos (id),
  admin_id uuid references usuarios (id),
  motivo text,
  en timestamptz not null default now()
);

-- Huellas de imágenes que la IA ya determinó que NO son una hoja de
-- registro (recibo, foto suelta, etc.) — se recuerdan para no volver a
-- intentar leerlas ni dejarlas colar al Excel/Drive.
create table if not exists cap_imagenes_no_validas (huella text primary key, en timestamptz not null default now());

-- Historial de movimientos importantes de Captura de Datos (solo lo ve un admin): crear, guardar en Drive, cerrar,
-- reabrir y borrar eventos; confirmar y corregir hojas. NO lleva llaves foráneas a propósito: el rastro debe
-- sobrevivir al borrado del evento, de la hoja o del usuario (por eso guarda también sus nombres). Se purga solo
-- (cron semanal, ver RETENCION_AUDITORIA_DIAS en captura-datos/auditoria.ts).
create table if not exists cap_auditoria (
  id bigserial primary key,
  en timestamptz not null default now(),
  usuario_id uuid,
  usuario_nombre text,
  evento_id uuid,
  evento_nombre text,
  hoja_id uuid,
  accion text not null,
  detalle jsonb
);
create index if not exists idx_cap_auditoria_evento on cap_auditoria (evento_id, id desc);
create index if not exists idx_cap_auditoria_en on cap_auditoria (en);
-- Búsqueda del historial (ilike '%texto%'): sin estos índices trigram cada tecla recorre toda la tabla.
create index if not exists idx_cap_auditoria_busq_evento on cap_auditoria using gin (evento_nombre gin_trgm_ops);
create index if not exists idx_cap_auditoria_busq_usuario on cap_auditoria using gin (usuario_nombre gin_trgm_ops);
create index if not exists idx_cap_auditoria_busq_folio on cap_auditoria using gin ((detalle ->> 'folio') gin_trgm_ops);
create index if not exists idx_cap_auditoria_busq_motivo on cap_auditoria using gin ((detalle ->> 'motivo') gin_trgm_ops);
create index if not exists idx_cap_auditoria_busq_nombre_antes on cap_auditoria using gin ((detalle -> 'cambios' -> 'nombre' ->> 'antes') gin_trgm_ops);
create index if not exists idx_cap_auditoria_busq_nombre_despues on cap_auditoria using gin ((detalle -> 'cambios' -> 'nombre' ->> 'despues') gin_trgm_ops);
create index if not exists idx_cap_hojas_busq_nombre on cap_hojas using gin ((campos ->> 'nombre') gin_trgm_ops);
alter table cap_auditoria enable row level security;

-- Borrar un evento que alguna vez se reabrió fallaba por la FK de reaperturas (sin ON DELETE); el borrado es directo.

alter table cap_eventos enable row level security;
alter table cap_evento_asignaciones enable row level security;
alter table cap_hojas enable row level security;
alter table cap_hojas_historial enable row level security;
alter table cap_eventos_reaperturas enable row level security;
alter table cap_imagenes_no_validas enable row level security;

-- Certificaciones: "Revocar acceso" (reembolsos u otros casos donde hay que
-- sacar al cliente de la lista normal de inmediato) — a diferencia de la
-- papelera (eliminado/fecha_eliminacion, pensada para corregir un alta por
-- error, se puede restaurar en 30 días o se borra para siempre), esto es un
-- estado aparte sin plazo de purga automática, con el motivo guardado a
-- mano. Certificaciones no tiene integración con Kajabi (a diferencia del
-- Club) ni con Skool desde este botón — quitar el acceso real en Skool se
-- sigue haciendo a mano, esto solo saca al cliente de la lista y lo manda a
-- "Revocados".
alter table certificaciones_clientes add column if not exists revocado boolean not null default false;
alter table certificaciones_clientes add column if not exists fecha_revocacion timestamptz;
alter table certificaciones_clientes add column if not exists motivo_revocacion text;

-- Captura de Datos: máximo cuatro personas por estado (Completo, Apartado, Interesado) en un evento abierto:
-- dos desde el inicio y dos desde el final de las hojas de ese estado. Cada persona captura un estado a la vez.
-- cap_evento_capturistas guarda quién captura, en qué estado y en qué sentido (inverso = desde la última hoja).
-- Se considera activa a la persona con actividad en los últimos 15 minutos o con una hoja tomada y vigente.
create table if not exists cap_evento_capturistas (
  evento_id uuid not null references cap_eventos (id) on delete cascade,
  usuario_id uuid not null references usuarios (id) on delete cascade,
  inverso boolean not null default false,
  ultima_actividad timestamptz not null default now(),
  primary key (evento_id, usuario_id)
);
alter table cap_evento_capturistas add column if not exists estatus text;
alter table cap_evento_capturistas enable row level security;
create index if not exists idx_cap_evento_capturistas_usuario on cap_evento_capturistas (usuario_id);

-- En una transacción: las funciones nuevas nunca quedan visibles con el EXECUTE por defecto (antes del revoke).
begin;
alter table cap_hojas add column if not exists tomada_en timestamptz;
alter table cap_hojas add column if not exists guardados_toma int not null default 0;
drop function if exists tomar_hoja_libre(uuid, uuid, boolean);
drop function if exists tomar_hoja_libre(uuid, uuid);
drop function if exists registrar_capturista(uuid, uuid);

-- Registra (o renueva) a la persona como capturista del estado y devuelve su sentido: 'normal' | 'inverso' | 'lleno'.
-- Quien ya capturaba ese estado conserva su sentido; si cambia de estado se reasigna. Nuevos: hasta 2 normales y 2 inversos
-- (se reparte al sentido con menos gente, empatando va 'normal'); una quinta persona recibe 'lleno'.
-- Un evento ya cerrado no limita a nadie. El candado serializa llegadas simultáneas.
create or replace function registrar_capturista(p_evento uuid, p_usuario uuid, p_estatus text)
returns text
language plpgsql
as $$
declare
  v_normales int;
  v_inversos int;
  v_mio boolean;
  v_inverso boolean;
begin
  if not exists (select 1 from cap_eventos where id = p_evento and estado = 'abierto') then
    return 'normal';
  end if;
  perform pg_advisory_xact_lock(hashtext(p_evento::text));

  with activos as (
    select c.usuario_id, c.inverso from cap_evento_capturistas c
    where c.evento_id = p_evento and c.estatus = p_estatus
      and (
        c.ultima_actividad > now() - interval '15 minutes'
        or exists (
          select 1 from cap_hojas h
          where h.evento_id = p_evento and h.bloqueada_por = c.usuario_id
            and h.estado in ('pendiente', 'leida') and h.bloqueada_hasta > now()
        )
      )
  )
  select
    count(*) filter (where usuario_id <> p_usuario and not inverso),
    count(*) filter (where usuario_id <> p_usuario and inverso),
    (array_agg(inverso) filter (where usuario_id = p_usuario))[1]
  into v_normales, v_inversos, v_mio
  from activos;

  if v_mio is not null then
    v_inverso := v_mio;
  elsif v_normales >= 2 and v_inversos >= 2 then
    return 'lleno';
  elsif v_normales >= 2 then
    v_inverso := true;
  elsif v_inversos >= 2 then
    v_inverso := false;
  else
    v_inverso := v_inversos < v_normales;
  end if;

  insert into cap_evento_capturistas (evento_id, usuario_id, inverso, ultima_actividad, estatus)
  values (p_evento, p_usuario, v_inverso, now(), p_estatus)
  on conflict (evento_id, usuario_id) do update
    set inverso = excluded.inverso, ultima_actividad = excluded.ultima_actividad, estatus = excluded.estatus;
  return case when v_inverso then 'inverso' else 'normal' end;
end;
$$;

-- Toma la siguiente hoja libre de un estado del evento sin que dos personas tomen la misma ("for update skip locked").
-- El bloqueo expira solo a los 10 minutos si nadie la confirma ni la libera a mano.
-- Si la persona ya tiene una hoja vigente de ese estado, se la devuelve (renovando el bloqueo). Las que tuviera
-- vigentes de otro estado se sueltan. Orden = el de la pantalla (por id); si registrar_capturista la manda desde el final,
-- el contrario. Una quinta persona en el mismo estado recibe el error 'evento_lleno'.
create or replace function tomar_hoja_libre(p_evento uuid, p_usuario uuid, p_estatus text)
returns cap_hojas
language plpgsql
as $$
declare
  fila cap_hojas;
  v_modo text;
  v_inverso boolean;
begin
  v_modo := registrar_capturista(p_evento, p_usuario, p_estatus);
  if v_modo = 'lleno' then
    raise exception 'evento_lleno';
  end if;
  v_inverso := v_modo = 'inverso';

  update cap_hojas set bloqueada_por = null, bloqueada_hasta = null
  where evento_id = p_evento and bloqueada_por = p_usuario and estatus <> p_estatus
    and estado in ('pendiente', 'leida') and bloqueada_hasta > now();

  update cap_hojas set bloqueada_hasta = now() + interval '10 minutes'
  where id = (
    select id from cap_hojas
    where evento_id = p_evento and estatus = p_estatus and estado in ('pendiente', 'leida')
      and bloqueada_por = p_usuario and bloqueada_hasta > now()
    order by case when v_inverso then null else id end, case when v_inverso then id end desc
    limit 1
    for update skip locked
  )
  returning * into fila;
  if fila.id is not null then
    return fila;
  end if;

  update cap_hojas set bloqueada_por = p_usuario, bloqueada_hasta = now() + interval '10 minutes', tomada_en = now(), guardados_toma = 0
  where id = (
    select id from cap_hojas
    where evento_id = p_evento and estatus = p_estatus and estado in ('pendiente', 'leida')
      and (bloqueada_hasta is null or bloqueada_hasta < now())
    order by case when v_inverso then null else id end, case when v_inverso then id end desc
    limit 1
    for update skip locked
  )
  returning * into fila;
  return fila;
end;
$$;

-- Postgres da EXECUTE a PUBLIC por defecto: solo la secret key del servidor (service_role) debe poder llamarlas.
revoke execute on function registrar_capturista(uuid, uuid, text) from public, anon, authenticated;
grant execute on function registrar_capturista(uuid, uuid, text) to service_role;
revoke execute on function tomar_hoja_libre(uuid, uuid, text) from public, anon, authenticated;
grant execute on function tomar_hoja_libre(uuid, uuid, text) to service_role;
commit;
-- PostgREST guarda en caché las firmas de las funciones: se recarga para que vea las nuevas sin esperar.
notify pgrst, 'reload schema';

-- Bases creadas antes de existir la fecha del evento (no hace nada si la columna ya está).
alter table cap_eventos add column if not exists fecha date;

-- Captura de Datos: índices de rendimiento (folio ya confirmado en cualquier evento, y tablas hijas por evento/hoja/usuario).
create index if not exists idx_cap_hojas_folio_confirmada on cap_hojas (folio)
  where estado = 'confirmada' and folio is not null and folio <> '';
create index if not exists idx_cap_hojas_historial_hoja on cap_hojas_historial (hoja_id);
create index if not exists idx_cap_reaperturas_evento on cap_eventos_reaperturas (evento_id);
create index if not exists idx_cap_asignaciones_usuario on cap_evento_asignaciones (usuario_id);

-- Integración con el CRM de Renovaciones (sistema aparte, nos consulta los
-- clientes inactivos vía GET /api/externo/renovaciones/inactivos y nos
-- avisa cuando alguno renueva vía POST /api/externo/renovaciones/solicitud-
-- acceso). Esa solicitud NO renueva sola — queda pendiente aquí hasta que
-- un admin la aprueba desde Solicitudes, y al aprobarla se dispara
-- EXACTAMENTE el mismo flujo que el botón "Renovar" del perfil
-- (renovarMembresia + otorgarAccesoKajabiYSkool).
create table if not exists solicitudes_renovacion_externa (
  id uuid primary key default gen_random_uuid(),
  -- Id que manda el CRM de Renovaciones — único, para que reintentos del
  -- otro sistema (ej. por timeout de red) no creen solicitudes duplicadas.
  solicitud_id_externo text not null unique,
  cliente_id text not null references clientes (id),
  etiqueta text not null default 'renovacion',
  renovado_por text,
  fecha_externa timestamptz,
  -- Copia de las notas que mandó el otro sistema al momento de la solicitud
  -- (snapshot) — informativo, no se escribe en el timeline del cliente.
  notas_cliente jsonb not null default '[]'::jsonb,
  estado text not null default 'pendiente' check (estado in ('pendiente', 'aprobada', 'rechazada')),
  resuelta_por text,
  resuelta_en timestamptz,
  creado_en timestamptz not null default now()
);
create index if not exists idx_solicitudes_renovacion_externa_estado on solicitudes_renovacion_externa (estado, creado_en desc);
alter table solicitudes_renovacion_externa enable row level security;

-- Distingue un cliente marcado "Revocado" desde siempre (CSV histórico, el
-- filtro "Revocados" de /clientes sigue siendo para estos) de uno al que se
-- le quitó el acceso con el botón "Revocar acceso" de este CRM a partir de
-- ahora — esos deben contar como "Inactivos", no como "Revocados" (ver
-- revocarAccesoCliente en db.ts). No se toca el texto "Revocado" que ya
-- escribe ese botón en acceso_plataforma porque calcularAccesos() (boletos.ts)
-- depende de ese literal para anular los boletos del cliente.
alter table clientes add column if not exists acceso_revocado_manual_en timestamptz;

-- Auditoría de performance (2026-10-27): el índice btree de
-- idx_clientes_acceso_plataforma no sirve para los .ilike() que usan los
-- filtros de Estado (activos/revocados/inactivos) en aplicarFiltrosClientes
-- — con 25k+ filas eso forzaba un seq scan en cada filtro (la causa más
-- probable del "statement timeout" que vimos al agregar la columna de
-- arriba). trigram sí acelera ILIKE, mismo patrón que nombre/email.
create index if not exists idx_clientes_acceso_plataforma_trgm on clientes using gin (acceso_plataforma gin_trgm_ops);
-- Parcial porque casi todas las filas tienen esta columna en null — solo
-- indexa las pocas que sí importan para el filtro.
create index if not exists idx_clientes_acceso_revocado_manual_en on clientes (acceso_revocado_manual_en) where acceso_revocado_manual_en is not null;
-- El filtro de Etiquetas (resolverEtiquetasExtra en db.ts) usa .overlaps()
-- sobre esta columna de arreglo sin índice.
create index if not exists idx_clientes_etiquetas_extra on clientes using gin (etiquetas_extra);

-- Búsquedas rápidas (2026-11-02): ilike '%texto%' solo usa índice si la columna tiene trigram, y un OR entre
-- columnas solo usa índices si TODAS las columnas del OR lo tienen (antes faltaban teléfono, notas y la línea de tiempo).
create index if not exists idx_clientes_telefono_trgm on clientes using gin (telefono gin_trgm_ops);
create index if not exists idx_clientes_notas_trgm on clientes using gin (notas gin_trgm_ops);
create index if not exists idx_clientes_notas_soporte_trgm on clientes using gin (notas_soporte gin_trgm_ops);
create index if not exists idx_eventos_detalle_trgm on eventos_timeline using gin (detalle gin_trgm_ops);
create index if not exists idx_eventos_autor_trgm on eventos_timeline using gin (autor gin_trgm_ops);
create index if not exists idx_otras_ofertas_clientes_telefono_trgm on otras_ofertas_clientes using gin (telefono gin_trgm_ops);
create index if not exists idx_certificaciones_clientes_telefono_trgm on certificaciones_clientes using gin (telefono gin_trgm_ops);
create index if not exists idx_certificaciones_clientes_telefono_busqueda_trgm on certificaciones_clientes using gin (telefono_busqueda gin_trgm_ops);
create index if not exists idx_certificaciones_clientes_notas_trgm on certificaciones_clientes using gin (notas gin_trgm_ops);
create index if not exists idx_certificaciones_eventos_nota_trgm on certificaciones_eventos using gin (nota gin_trgm_ops);

-- Hojas confirmadas de un cliente (perfil > Seguimiento y soporte), por correo o teléfono.
create index if not exists idx_cap_hojas_cliente_correo on cap_hojas ((campos ->> 'correo'))
  where estado = 'confirmada';
create index if not exists idx_cap_hojas_cliente_telefono on cap_hojas ((campos ->> 'telefono'))
  where estado = 'confirmada';

-- Buckets privados de Storage (los públicos —avatares, avisos-imagenes, cm-capturas, coord-flyer-assets— los crea
-- el código al primer uso). Idempotente.
insert into storage.buckets (id, name, public)
values ('comprobantes-pago', 'comprobantes-pago', false),
       ('cap-fotos', 'cap-fotos', false),
       ('cap-excel', 'cap-excel', false),
       ('cap-historial', 'cap-historial', false)
on conflict (id) do nothing;

analyze clientes;
analyze eventos_timeline;
analyze cap_hojas;

-- OPTIMIZACIÓN FASE 2 — limpieza (idempotente)
begin;
set local lock_timeout = '3s'; -- si hay una transacción larga abierta falla en vez de bloquear a la app: reintentar luego

do $$
begin
  -- El índice solo sobra si el unique (aviso_id, usuario_id) existe de verdad en esta base.
  if exists (select 1 from pg_constraint where conrelid = 'avisos_confirmaciones'::regclass and contype = 'u'
             and pg_get_constraintdef(oid) = 'UNIQUE (aviso_id, usuario_id)') then
    drop index if exists public.idx_avisos_confirmaciones_aviso_id;
  end if;

  -- Cada constraint se recrea solo si NO existe, no está validado o su definición difiere EXACTAMENTE de la final.
  if not exists (select 1 from pg_constraint where conrelid = 'catalogo_opciones'::regclass and conname = 'catalogo_opciones_tipo_check' and convalidated
      and pg_get_constraintdef(oid) = 'CHECK ((tipo = ANY (ARRAY[''evento''::text, ''etiqueta''::text, ''tag''::text, ''certificacion''::text, ''tag_certificaciones''::text, ''motivo_cm''::text, ''palabra_descartada_cm''::text])))') then
    alter table catalogo_opciones drop constraint if exists catalogo_opciones_tipo_check;
    alter table catalogo_opciones add constraint catalogo_opciones_tipo_check
      check (tipo in ('evento','etiqueta','tag','certificacion','tag_certificaciones','motivo_cm','palabra_descartada_cm')) not valid;
    alter table catalogo_opciones validate constraint catalogo_opciones_tipo_check;
  end if;

  if not exists (select 1 from pg_constraint where conrelid = 'solicitudes_cliente'::regclass and conname = 'solicitudes_cliente_estado_check' and convalidated
      and pg_get_constraintdef(oid) = 'CHECK ((estado = ANY (ARRAY[''pendiente''::text, ''aprobada''::text, ''rechazada''::text, ''correo_invalido''::text])))') then
    alter table solicitudes_cliente drop constraint if exists solicitudes_cliente_estado_check;
    alter table solicitudes_cliente add constraint solicitudes_cliente_estado_check
      check (estado in ('pendiente','aprobada','rechazada','correo_invalido')) not valid;
    alter table solicitudes_cliente validate constraint solicitudes_cliente_estado_check;
  end if;

  if not exists (select 1 from pg_constraint where conrelid = 'cm_comentarios'::regclass and conname = 'cm_comentarios_accion_check' and convalidated
      and pg_get_constraintdef(oid) = 'CHECK ((accion = ANY (ARRAY[''Sin acción''::text, ''Eliminado''::text, ''Respuesta''::text])))') then
    alter table cm_comentarios drop constraint if exists cm_comentarios_accion_check;
    alter table cm_comentarios add constraint cm_comentarios_accion_check check (accion in ('Sin acción','Eliminado','Respuesta')) not valid;
    alter table cm_comentarios validate constraint cm_comentarios_accion_check;
  end if;

  if not exists (select 1 from pg_constraint where conrelid = 'cap_eventos_reaperturas'::regclass and conname = 'cap_eventos_reaperturas_evento_id_fkey' and convalidated
      and pg_get_constraintdef(oid) = 'FOREIGN KEY (evento_id) REFERENCES cap_eventos(id) ON DELETE CASCADE') then
    alter table cap_eventos_reaperturas drop constraint if exists cap_eventos_reaperturas_evento_id_fkey;
    alter table cap_eventos_reaperturas add constraint cap_eventos_reaperturas_evento_id_fkey
      foreign key (evento_id) references cap_eventos (id) on delete cascade not valid;
    alter table cap_eventos_reaperturas validate constraint cap_eventos_reaperturas_evento_id_fkey;
  end if;
end $$;
commit;

-- OPTIMIZACIÓN FASE 3 — índices nuevos (idempotente)
begin;
set local lock_timeout = '3s';
-- Filtro de Etiquetas en Clientes (db.ts:406-408): sin índice, seq scan.
create index if not exists idx_clientes_etiqueta on clientes (etiqueta) where etiqueta is not null;
-- listarApartadosVencidos (db.ts:1420-1427)
create index if not exists idx_clientes_apartado_50_en on clientes (apartado_50_en) where apartado_50 and eliminado_en is null;
-- Otras Ofertas: filtros por etiqueta y tag (db.ts:2702-2703, 2738-2739)
create index if not exists idx_otras_ofertas_clientes_etiqueta on otras_ofertas_clientes (etiqueta) where etiqueta is not null;
create index if not exists idx_otras_ofertas_clientes_tags on otras_ofertas_clientes using gin (tags);
commit;

analyze clientes;
analyze otras_ofertas_clientes;

-- Rastro de las ediciones de contacto (nombre, correo, teléfono) de clientes de ANDI hechas desde el CRM.
-- Se abre ANTES de tocar ANDI (resultado 'pendiente') y se cierra al final: sin rastro no hay cambio.
-- Guarda datos personales antes/después a propósito: de aquí salen los "correos anteriores" de cada cuenta
-- (para seguir rastreando pagos y compras hechas con ellos) y sirve para reparar si Auth y la ficha quedan
-- distintos (resultado 'inconsistente'). Correos en minúsculas. Sin llaves foráneas: ANDI es otra base.
create table if not exists andi_ediciones (
  id bigserial primary key,
  en timestamptz not null default now(),
  andi_user_id uuid not null,
  autor text not null,
  autor_id uuid,
  campos text[] not null,
  antes jsonb not null,
  despues jsonb not null,
  resultado text not null,
  detalle text,
  motivo text
);
alter table andi_ediciones add column if not exists autor_id uuid;
alter table andi_ediciones add column if not exists motivo text;
alter table andi_ediciones drop constraint if exists andi_ediciones_resultado_check;
alter table andi_ediciones add constraint andi_ediciones_resultado_check
  check (resultado in ('pendiente','ok','error','inconsistente'));
create index if not exists idx_andi_ediciones_usuario on andi_ediciones (andi_user_id, id desc);
-- Buscar a qué cuenta perteneció un correo (como correo de antes o de después).
create index if not exists idx_andi_ediciones_correo_antes on andi_ediciones ((antes ->> 'email')) where resultado = 'ok';
create index if not exists idx_andi_ediciones_correo_despues on andi_ediciones ((despues ->> 'email')) where resultado = 'ok';
alter table andi_ediciones enable row level security;
