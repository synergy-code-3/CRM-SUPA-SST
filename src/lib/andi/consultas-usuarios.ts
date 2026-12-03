// Consultas de SOLO LECTURA: usuarios de ANDI con rol distinto de estudiante
// y/o permisos especiales (tabla staff_grants). Todas parametrizadas.
import { conLecturaAndi } from "./db";
import type { DetalleUsuarioAndi, ListaUsuariosAndi, ParamsUsuarios, UsuarioAndiFila } from "./usuarios-modelo";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Es "del equipo" quien no es estudiante o tiene al menos un permiso especial.
const ES_DEL_EQUIPO = `(u.role::text <> 'STUDENT' OR EXISTS (SELECT 1 FROM staff_grants g0 WHERE g0.user_id = u.id))`;

const SQL_PERMISOS_DE_USUARIO = `COALESCE((SELECT array_agg(g.permission::text ORDER BY g.permission::text)
                                          FROM staff_grants g WHERE g.user_id = u.id), '{}')`;

const iso = (f: Date): string => f.toISOString();
const escaparLike = (texto: string): string => texto.replace(/[\\%_]/g, (c) => `\\${c}`);

type FilaUsuario = {
  id: string;
  display_name: string | null;
  email: string | null;
  phone: string | null;
  rol: string;
  permisos: string[];
  created_at: Date;
};

const aUsuario = (f: FilaUsuario): UsuarioAndiFila => ({
  id: f.id,
  nombre: f.display_name,
  email: f.email,
  telefono: f.phone,
  rol: f.rol,
  permisos: f.permisos,
  creadoEn: iso(f.created_at),
});

function condiciones(p: ParamsUsuarios): { donde: string; valores: unknown[] } {
  const valores: unknown[] = [];
  const parametro = (valor: unknown): string => {
    valores.push(valor);
    return "$" + valores.length;
  };
  const lista = ["u.is_test = false", ES_DEL_EQUIPO];
  if (p.q) {
    const patron = parametro(`%${escaparLike(p.q)}%`);
    lista.push(`(u.display_name ILIKE ${patron} OR u.email ILIKE ${patron} OR u.phone ILIKE ${patron})`);
  }
  if (p.rol !== "todos") lista.push(`u.role::text = ${parametro(p.rol)}`);
  if (p.permisos.length > 0) {
    lista.push(
      `EXISTS (SELECT 1 FROM staff_grants gf WHERE gf.user_id = u.id AND gf.permission::text = ANY(${parametro(p.permisos)}::text[]))`,
    );
  }
  return { donde: lista.join(" AND "), valores };
}

export function listarUsuariosAndi(p: ParamsUsuarios): Promise<ListaUsuariosAndi> {
  return conLecturaAndi(async (db) => {
    const { donde, valores } = condiciones(p);
    const limite = "$" + (valores.length + 1);
    const desplazamiento = "$" + (valores.length + 2);
    const { rows } = await db.query<FilaUsuario & { total: number }>(
      `SELECT u.id, u.display_name, u.email, u.phone, u.role::text AS rol, u.created_at,
              ${SQL_PERMISOS_DE_USUARIO} AS permisos,
              count(*) OVER()::int AS total
         FROM users u
        WHERE ${donde}
        ORDER BY (u.role::text = 'ADMIN') DESC, u.display_name NULLS LAST, u.id
        LIMIT ${limite} OFFSET ${desplazamiento}`,
      [...valores, p.tamano, (p.pagina - 1) * p.tamano],
    );
    return { usuarios: rows.map(aUsuario), total: rows[0]?.total ?? 0, pagina: p.pagina, tamano: p.tamano };
  });
}

// Los permisos que existen hoy en ANDI (el enum crece con migraciones).
export function listarPermisosAndi(): Promise<string[]> {
  return conLecturaAndi(async (db) => {
    const { rows } = await db.query<{ permiso: string }>(
      `SELECT e.enumlabel AS permiso
         FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid
        WHERE t.typname = 'StaffPermission'
        ORDER BY e.enumsortorder`,
    );
    return rows.map((r) => r.permiso);
  });
}

export function obtenerUsuarioAndi(id: string): Promise<DetalleUsuarioAndi | null> {
  if (!UUID.test(id)) return Promise.resolve(null);
  return conLecturaAndi(async (db) => {
    const { rows } = await db.query<FilaUsuario>(
      `SELECT u.id, u.display_name, u.email, u.phone, u.role::text AS rol, u.created_at,
              ${SQL_PERMISOS_DE_USUARIO} AS permisos
         FROM users u WHERE u.id = $1 AND ${ES_DEL_EQUIPO}`,
      [id],
    );
    const u = rows[0];
    if (!u) return null;
    const otorgados = await db.query<{ permiso: string; otorgado_por: string | null; created_at: Date }>(
      `SELECT g.permission::text AS permiso, COALESCE(b.display_name, b.email) AS otorgado_por, g.created_at
         FROM staff_grants g LEFT JOIN users b ON b.id = g.granted_by_id
        WHERE g.user_id = $1
        ORDER BY g.created_at DESC`,
      [id],
    );
    return {
      usuario: aUsuario(u),
      permisosOtorgados: otorgados.rows.map((r) => ({ permiso: r.permiso, otorgadoPor: r.otorgado_por, desde: iso(r.created_at) })),
    };
  });
}
