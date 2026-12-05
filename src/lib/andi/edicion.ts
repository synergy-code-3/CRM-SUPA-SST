// Edición de nombre, teléfono y correo de un cliente de ANDI.
// Orden: 0) rastro abierto en el CRM  1) Auth (correo de login)  2) users en una transacción corta
//        3) si falla, se revierte Auth  4) se cierra el rastro.
// Con Auth cambiado primero, el syncVerifiedEmail de ANDI no revierte el correo en el siguiente login.
// Membresía, accesos, compras y pagos de la plataforma van por id de cuenta: no dependen del correo.
import type { PoolClient } from "pg";
import { conLecturaAndi } from "./db";
import { conEscrituraAndi } from "./db-escritura";
import { cambiarCorreoEnAuth, correoEnAuth, CorreoEnUsoError } from "./auth-admin";
import {
  camposCambiados, validarCambioCorreo, validarContacto, variantesTelefono, type CampoContacto, type ContactoAndi,
} from "./edicion-modelo";
import { abrirRastro, cerrarRastro, type CierreRastro } from "./edicion-auditoria";
import { avisosPorCorreo, codigoError } from "./edicion-avisos";
import { correoFueDeOtraCuenta } from "./correos-anteriores";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Tabla de correos anteriores propuesta a ANDI. Mientras no exista, el CRM no la toca.
const TABLA_ALIAS = "public.user_email_aliases";

type FilaUsuario = { id: string; supabase_id: string | null; email: string | null; phone: string | null; display_name: string | null };

export type Autor = { id: string; nombre: string };
export type Migrados = { reclamos: number; aliasGuardado: boolean };
type Codigo = 400 | 404 | 409 | 500 | 502 | 503;

export type ResultadoEdicion =
  | { estado: "ok"; contacto: ContactoAndi; campos: CampoContacto[]; migrados: Migrados }
  | { estado: "sin-cambios" }
  | { estado: "confirmar"; avisos: string[] }
  | { estado: "error"; codigo: Codigo; mensaje: string };

const SIN_MIGRAR: Migrados = { reclamos: 0, aliasGuardado: false };

const falla = (codigo: Codigo, mensaje: string): ResultadoEdicion => ({ estado: "error", codigo, mensaje });

const aContacto = (f: FilaUsuario): ContactoAndi => ({ nombre: f.display_name ?? "", email: f.email ?? "", telefono: f.phone });

const minus = (v: string | null): string => (v ?? "").trim().toLowerCase();

class ConflictoEdicion extends Error {}

const SQL_USUARIO = "SELECT id, supabase_id, email, phone, display_name FROM users WHERE id = $1";

function leerUsuario(db: PoolClient, id: string): Promise<FilaUsuario | undefined> {
  return db.query<FilaUsuario>(SQL_USUARIO, [id]).then((r) => r.rows[0]);
}

async function existeTablaAlias(db: PoolClient): Promise<boolean> {
  const r = await db.query<{ existe: boolean }>("SELECT to_regclass($1) IS NOT NULL AS existe", [TABLA_ALIAS]);
  return r.rows[0]?.existe === true;
}

async function hayColision(db: PoolClient, id: string, nuevo: ContactoAndi, campos: CampoContacto[]): Promise<string | null> {
  if (campos.includes("email")) {
    const r = await db.query("SELECT 1 FROM users WHERE lower(email) = $1 AND id <> $2 LIMIT 1", [nuevo.email, id]);
    if (r.rowCount) return "Ese correo ya lo usa otra cuenta de ANDI.";
    if (await existeTablaAlias(db)) {
      const a = await db.query("SELECT 1 FROM user_email_aliases WHERE email = $1 AND user_id <> $2 LIMIT 1", [nuevo.email, id]);
      if (a.rowCount) return "Ese correo fue de otra cuenta de ANDI (correo anterior): no se puede usar.";
    }
  }
  if (campos.includes("telefono") && nuevo.telefono) {
    const r = await db.query("SELECT 1 FROM users WHERE phone = ANY($1::text[]) AND id <> $2 LIMIT 1", [variantesTelefono(nuevo.telefono), id]);
    if (r.rowCount) return "Ese teléfono ya lo usa otra cuenta de ANDI.";
  }
  return null;
}

// Alguien (otro admin o la propia persona) tocó la fila desde que se leyó, y no fue para dejarla como la queremos.
function cambioAjeno(fila: FilaUsuario, antes: FilaUsuario, nuevo: ContactoAndi): boolean {
  const igualAntes = minus(fila.email) === minus(antes.email) && fila.phone === antes.phone && (fila.display_name ?? "") === (antes.display_name ?? "");
  return !igualAntes && minus(fila.email) !== nuevo.email;
}

// Reclamos de acceso: ANDI exige que su correo sea el de la cuenta, así que pasan al nuevo. El código ya se
// mandó al buzón anterior: se invalida para pedir uno nuevo. Créditos del banco y pagos de proveedor NO se
// reescriben: el banco identifica la cartera por el correo con que se creó (cambiarlo partiría los créditos).
async function moverReclamos(db: PoolClient, id: string, viejo: string, nuevo: string): Promise<number> {
  const r = await db.query(
    `UPDATE pending_access_claims
        SET email = $3, code_hash = NULL, code_expires_at = NULL, code_attempts = 0, code_sent_at = NULL,
            updated_at = (now() AT TIME ZONE 'UTC')
      WHERE user_id = $1 AND status = 'PENDING' AND lower(email) = $2`,
    [id, viejo, nuevo],
  );
  return r.rowCount ?? 0;
}

// Si la persona vuelve a un correo anterior, ese deja de ser alias antes de ser otra vez su correo principal.
async function soltarAlias(db: PoolClient, id: string, nuevo: string): Promise<void> {
  await db.query("DELETE FROM user_email_aliases WHERE email = $1 AND user_id = $2", [nuevo, id]);
}

// El correo viejo queda como correo anterior de la cuenta, para que ANDI siga enlazando lo que llegue con él.
// Sin alias si el viejo no es un correo o si otra cuenta lo tiene con otras mayúsculas: el trigger de ANDI lo rechazaría y tumbaría el cambio.
async function guardarAlias(db: PoolClient, id: string, viejo: string, autor: Autor): Promise<boolean> {
  if (!/^[^\s@]+@[^\s@]+$/.test(viejo) || viejo.length > 254) return false;
  const ajena = await db.query("SELECT 1 FROM users WHERE lower(btrim(email)) = $1 AND id <> $2 LIMIT 1", [viejo, id]);
  if (ajena.rowCount) return false;
  const r = await db.query(
    `INSERT INTO user_email_aliases (email, user_id, source, created_by) VALUES ($1, $2, 'crm-email-change', $3)
     ON CONFLICT (email) DO NOTHING`,
    [viejo, id, autor.nombre.trim().slice(0, 120) || null],
  );
  return (r.rowCount ?? 0) > 0;
}

// Solo se escriben las columnas que cambian: una edición ajena de otro campo no se pisa.
const SQL_UPDATE_USUARIO = `
  UPDATE users
     SET display_name = CASE WHEN $5 THEN $2 ELSE display_name END,
         phone        = CASE WHEN $6 THEN $3 ELSE phone END,
         email        = CASE WHEN $7 THEN $4 ELSE email END,
         updated_at   = (now() AT TIME ZONE 'UTC')
   WHERE id = $1
   RETURNING id, supabase_id, email, phone, display_name`;

type Actualizado = { contacto: ContactoAndi; migrados: Migrados };

async function actualizarUsuario(antes: FilaUsuario, nuevo: ContactoAndi, campos: CampoContacto[], autor: Autor): Promise<Actualizado> {
  return conEscrituraAndi(async (db) => {
    const id = antes.id;
    // No dejar al operador esperando si ANDI tiene la fila ocupada; NO KEY para no frenar inserts con FK a users.
    await db.query("SET LOCAL lock_timeout = '3s'");
    const bloqueada = await db.query<FilaUsuario>(`${SQL_USUARIO} FOR NO KEY UPDATE`, [id]);
    const fila = bloqueada.rows[0];
    if (!fila || fila.supabase_id !== antes.supabase_id || cambioAjeno(fila, antes, nuevo)) {
      throw new ConflictoEdicion("El cliente cambió mientras se editaba. Vuelve a abrir la ficha e inténtalo de nuevo.");
    }
    const colision = await hayColision(db, id, nuevo, campos);
    if (colision) throw new ConflictoEdicion(colision);
    const viejo = minus(antes.email);
    const cambiaCorreo = campos.includes("email") && viejo !== "";
    const conAlias = cambiaCorreo && (await existeTablaAlias(db));
    if (conAlias) {
      // Mismos candados que el trigger de ANDI, en orden fijo y antes de escribir: un alta simultánea no se traba con este cambio.
      for (const k of [viejo, minus(nuevo.email)].sort()) {
        await db.query("SELECT pg_advisory_xact_lock(hashtextextended('user-email:' || $1, 0))", [k]);
      }
      await soltarAlias(db, id, nuevo.email);
    }
    const r = await db.query<FilaUsuario>(SQL_UPDATE_USUARIO, [
      id, nuevo.nombre, nuevo.telefono, nuevo.email, campos.includes("nombre"), campos.includes("telefono"), campos.includes("email"),
    ]);
    if (!cambiaCorreo) return { contacto: aContacto(r.rows[0]), migrados: SIN_MIGRAR };
    const reclamos = await moverReclamos(db, id, viejo, nuevo.email);
    const aliasGuardado = conAlias ? await guardarAlias(db, id, viejo, autor) : false;
    return { contacto: aContacto(r.rows[0]), migrados: { reclamos, aliasGuardado } };
  });
}

// Ficha como está hoy (undefined si no se pudo leer). Un COMMIT con la conexión caída puede
// haberse aplicado, y otro admin pudo cambiarla mientras tanto: se relee antes de revertir.
async function fichaActual(id: string): Promise<FilaUsuario | null | undefined> {
  try {
    return (await conLecturaAndi((db) => leerUsuario(db, id))) ?? null;
  } catch {
    return undefined;
  }
}

const quedoAplicado = (fila: FilaUsuario, nuevo: ContactoAndi, campos: CampoContacto[]): boolean =>
  !camposCambiados(aContacto(fila), nuevo).some((c) => campos.includes(c));

// Auth se lleva al correo que tiene la ficha, y solo si sigue con el que pusimos nosotros.
async function revertirAuth(supabaseId: string, destino: string, nuestro: string): Promise<boolean> {
  try {
    if ((await correoEnAuth(supabaseId)) !== nuestro) return true;
    await cambiarCorreoEnAuth(supabaseId, destino);
    return true;
  } catch (err) {
    console.error("[andi] no se pudo revertir el correo en Auth", codigoError(err));
    return false;
  }
}

// Auth ya traía el correo nuevo (de un intento anterior o de otro admin en curso): no se toca, para no
// deshacer un cambio ajeno, pero si queda distinto de la ficha se avisa en vez de decir "no se modificó nada".
async function authCoincide(supabaseId: string, nuevo: string): Promise<boolean> {
  try {
    return (await correoEnAuth(supabaseId)) !== nuevo;
  } catch {
    return true;
  }
}

async function revisarAntes(id: string, nuevo: ContactoAndi, campos: CampoContacto[], viejo: string): Promise<{ error: string | null; avisos: string[] }> {
  return conLecturaAndi(async (db) => {
    const error = await hayColision(db, id, nuevo, campos);
    const avisos = !error && campos.includes("email") && viejo ? await avisosPorCorreo(db, id, viejo) : [];
    return { error, avisos };
  });
}

// Un correo que el rastro liga a otra persona no se da a esta cuenta: se mezclarían sus pagos e historial.
async function correoDeOtraPersona(email: string, id: string): Promise<ResultadoEdicion | null> {
  try {
    return (await correoFueDeOtraCuenta(email, id)) ? falla(409, "Ese correo fue de otra cuenta de ANDI: no se puede usar.") : null;
  } catch {
    return falla(503, "No se pudo revisar el historial de correos. No se modificó nada; intenta de nuevo.");
  }
}

export async function editarContactoAndi(id: string, entrada: unknown, autor: Autor, confirmarAvisos: boolean): Promise<ResultadoEdicion> {
  if (!UUID.test(id)) return falla(404, "Cliente no encontrado.");
  const antes = await conLecturaAndi((db) => leerUsuario(db, id));
  if (!antes) return falla(404, "Cliente no encontrado.");
  const validacion = validarContacto(entrada, antes.phone);
  if (!validacion.ok) return falla(400, validacion.error);
  const nuevo = validacion.valor;
  const campos = camposCambiados(aContacto(antes), nuevo);
  if (campos.length === 0) return { estado: "sin-cambios" };

  let motivo: string | null = null;
  if (campos.includes("email")) {
    const cambio = validarCambioCorreo(entrada, nuevo.email);
    if (!cambio.ok) return falla(400, cambio.error);
    motivo = cambio.motivo;
    const ajeno = await correoDeOtraPersona(nuevo.email, id);
    if (ajeno) return ajeno;
  }
  const previo = await revisarAntes(id, nuevo, campos, minus(antes.email));
  if (previo.error) return falla(409, previo.error);
  if (previo.avisos.length > 0 && !confirmarAvisos) return { estado: "confirmar", avisos: previo.avisos };

  let rastro: number;
  try {
    rastro = await abrirRastro({ andiUserId: id, autor, antes: aContacto(antes), despues: nuevo, campos, motivo });
  } catch (err) {
    console.error("[andi] no se pudo abrir el rastro", codigoError(err));
    return falla(503, "No se pudo guardar el registro del cambio en el CRM. No se modificó nada.");
  }
  return aplicarCambios(antes, nuevo, campos, autor, rastro);
}

const detalleMigrados = (m: Migrados): string => `reclamos movidos: ${m.reclamos}; correo anterior guardado en ANDI: ${m.aliasGuardado ? "sí" : "no"}`;

async function aplicarCambios(antes: FilaUsuario, nuevo: ContactoAndi, campos: CampoContacto[], autor: Autor, rastro: number): Promise<ResultadoEdicion> {
  const cerrar = (c: CierreRastro) => cerrarRastro(rastro, c);
  const auth = { toca: campos.includes("email") && Boolean(antes.supabase_id), cambiado: false };
  try {
    if (auth.toca && antes.supabase_id) {
      auth.cambiado = (await correoEnAuth(antes.supabase_id)) !== nuevo.email;
      if (auth.cambiado) await cambiarCorreoEnAuth(antes.supabase_id, nuevo.email);
    }
    const { contacto, migrados } = await actualizarUsuario(antes, nuevo, campos, autor);
    await cerrar({ resultado: "ok", despues: contacto, detalle: detalleMigrados(migrados) });
    return { estado: "ok", contacto, campos, migrados };
  } catch (err) {
    return manejarFalla(err, antes, nuevo, campos, auth, cerrar);
  }
}

async function manejarFalla(
  err: unknown, antes: FilaUsuario, nuevo: ContactoAndi, campos: CampoContacto[], auth: { toca: boolean; cambiado: boolean },
  cerrar: (c: CierreRastro) => Promise<void>,
): Promise<ResultadoEdicion> {
  const viejo = aContacto(antes);
  if (err instanceof CorreoEnUsoError) {
    await cerrar({ resultado: "error", despues: viejo, detalle: "correo ya existe en Auth" });
    return falla(409, "Ese correo ya existe en el inicio de sesión de ANDI.");
  }
  const codigo = codigoError(err);
  console.error("[andi] edición de contacto", codigo);
  const ficha = await fichaActual(antes.id);
  if (ficha && quedoAplicado(ficha, nuevo, campos)) {
    await cerrar({ resultado: "ok", despues: aContacto(ficha), detalle: "commit confirmado tras error de conexión" });
    return { estado: "ok", contacto: aContacto(ficha), campos, migrados: SIN_MIGRAR };
  }
  const destino = (ficha ? minus(ficha.email) : "") || minus(viejo.email);
  const sb = auth.toca ? antes.supabase_id : null;
  const revertido = !sb ? true : auth.cambiado ? await revertirAuth(sb, destino, nuevo.email) : await authCoincide(sb, nuevo.email);
  await cerrar({ resultado: revertido ? "error" : "inconsistente", despues: viejo, detalle: codigo });
  if (!revertido) return falla(500, "El correo cambió en el inicio de sesión pero no en la ficha, y no se pudo revertir. Se dejó registro para repararlo a mano.");
  if (err instanceof ConflictoEdicion) return falla(409, err.message);
  return falla(502, "No se pudo guardar el cambio en ANDI. No se modificó nada.");
}
