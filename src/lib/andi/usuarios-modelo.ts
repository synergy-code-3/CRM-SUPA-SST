// Tipos y reglas puras de "Usuarios" de ANDI: quienes tienen un rol distinto
// de estudiante y/o permisos especiales (staff_grants). Sin I/O.

export type FiltroRolUsuario = "todos" | "ADMIN" | "INSTRUCTOR" | "STUDENT";

const ROLES: readonly FiltroRolUsuario[] = ["todos", "ADMIN", "INSTRUCTOR", "STUDENT"];
const PERMISO_VALIDO = /^[A-Z][A-Z0-9_]{1,59}$/;
const LARGO_MAX_BUSQUEDA = 80;
const LARGO_MIN_BUSQUEDA = 2;
const PERMISOS_MAX = 20;
const PAGINA_MAX = 1000;
const TAMANO_DEFECTO = 100;
const TAMANO_MAX = 100;

const ROLES_ETIQUETA: Record<string, string> = {
  ADMIN: "Administrador",
  INSTRUCTOR: "Instructor",
  STUDENT: "Estudiante con permisos",
};

const PERMISOS_ETIQUETA: Record<string, string> = {
  STUDENTS_READ: "Ver alumnos",
  STUDENTS_GRANT: "Dar accesos a alumnos",
  CATALOG: "Catálogo y contenido",
  LIVE: "Clases en vivo",
  COMMUNITY_MOD: "Moderar comunidad",
  SALES: "Ventas",
  FINANCE: "Finanzas",
  SUPPORT_INBOX: "Bandeja de soporte",
  TEAM: "Equipo",
  MAILING: "Redactar correos",
  BGI_REVIEW: "Revisiones de BGI",
  BGI_COACH: "Coach de BGI",
};

export const etiquetaRol = (rol: string): string => ROLES_ETIQUETA[rol] ?? rol;
export const etiquetaPermiso = (permiso: string): string => PERMISOS_ETIQUETA[permiso] ?? permiso;

export type ParamsUsuarios = {
  q: string;
  rol: FiltroRolUsuario;
  permisos: string[];
  pagina: number;
  tamano: number;
};

export function parsearParamsUsuarios(params: URLSearchParams): ParamsUsuarios {
  const q = (params.get("q") ?? "").trim().slice(0, LARGO_MAX_BUSQUEDA);
  const rol = params.get("rol") as FiltroRolUsuario | null;
  const pagina = Number.parseInt(params.get("pagina") ?? "", 10);
  const tamano = Number.parseInt(params.get("tamano") ?? "", 10);
  return {
    q: q.length >= LARGO_MIN_BUSQUEDA ? q : "",
    rol: rol && ROLES.includes(rol) ? rol : "todos",
    permisos: (params.get("permisos") ?? "")
      .split(",")
      .map((p) => p.trim())
      .filter((p) => PERMISO_VALIDO.test(p))
      .slice(0, PERMISOS_MAX),
    pagina: Number.isFinite(pagina) && pagina > 0 ? Math.min(pagina, PAGINA_MAX) : 1,
    tamano: Number.isFinite(tamano) && tamano > 0 ? Math.min(tamano, TAMANO_MAX) : TAMANO_DEFECTO,
  };
}

export type UsuarioAndiFila = {
  id: string;
  nombre: string | null;
  email: string | null;
  telefono: string | null;
  rol: string;
  permisos: string[];
  creadoEn: string;
};

export type PermisoOtorgado = { permiso: string; otorgadoPor: string | null; desde: string };

export type DetalleUsuarioAndi = {
  usuario: UsuarioAndiFila;
  permisosOtorgados: PermisoOtorgado[];
};

export type ListaUsuariosAndi = { usuarios: UsuarioAndiFila[]; total: number; pagina: number; tamano: number };
