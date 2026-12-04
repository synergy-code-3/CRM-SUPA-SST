// Reglas puras para editar el contacto de un cliente de ANDI (sin I/O).

export type ContactoAndi = { nombre: string; email: string; telefono: string | null };
export type CampoContacto = keyof ContactoAndi;

const NOMBRE_MIN = 2;
const NOMBRE_MAX = 80;
const EMAIL_MAX = 254;
const EMAIL_VALIDO = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*\.[A-Za-z]{2,}$/;
const NOMBRE_PROHIBIDO = /[<>\u0000-\u001f\u007f]/;
const TELEFONO_E164 = /^\+[1-9]\d{9,14}$/;
const SEPARADORES_TELEFONO = /[\s\-().]/g;

export type ValidacionContacto = { ok: true; valor: ContactoAndi } | { ok: false; error: string };

function texto(valor: unknown): string {
  return typeof valor === "string" ? valor.trim() : "";
}

export function normalizarTelefono(crudo: string): string | null {
  const limpio = crudo.replace(SEPARADORES_TELEFONO, "");
  return limpio === "" ? null : limpio;
}

// telefonoActual: un teléfono heredado sin "+" que no se tocó se acepta tal cual (si no, nadie podría
// editar el nombre de esas cuentas sin corregir antes el teléfono).
export function validarContacto(entrada: unknown, telefonoActual: string | null = null): ValidacionContacto {
  const e = (entrada ?? {}) as Record<string, unknown>;
  const nombre = texto(e.nombre).normalize("NFC");
  if (nombre.length < NOMBRE_MIN || nombre.length > NOMBRE_MAX) {
    return { ok: false, error: `El nombre debe tener entre ${NOMBRE_MIN} y ${NOMBRE_MAX} caracteres.` };
  }
  if (NOMBRE_PROHIBIDO.test(nombre)) return { ok: false, error: "El nombre tiene caracteres no permitidos." };
  const email = texto(e.email).toLowerCase();
  if (email.length > EMAIL_MAX || !EMAIL_VALIDO.test(email)) {
    return { ok: false, error: "El correo no es válido." };
  }
  const telefono = normalizarTelefono(texto(e.telefono));
  const sinTocar = telefono !== null && telefonoActual !== null && telefono === normalizarTelefono(telefonoActual);
  if (telefono !== null && !sinTocar && !TELEFONO_E164.test(telefono)) {
    return { ok: false, error: "El teléfono debe ir en formato internacional, por ejemplo +5215512345678." };
  }
  return { ok: true, valor: { nombre, email, telefono: sinTocar ? telefonoActual : telefono } };
}

export function camposCambiados(actual: ContactoAndi, nuevo: ContactoAndi): CampoContacto[] {
  const normal = (c: ContactoAndi) => ({ nombre: c.nombre.trim(), email: c.email.trim().toLowerCase(), telefono: c.telefono ?? null });
  const a = normal(actual);
  const n = normal(nuevo);
  return (Object.keys(n) as CampoContacto[]).filter((campo) => a[campo] !== n[campo]);
}

// Formas con y sin "+": ANDI tiene filas heredadas guardadas sin el signo.
export function variantesTelefono(telefono: string): string[] {
  return [telefono, telefono.replace(/^\+/, "")];
}

const MOTIVO_MIN = 5;
const MOTIVO_MAX = 300;

// Solo cuando cambia el correo: se escribe dos veces (un error de dedo deja a la persona fuera de su cuenta)
// y se pide el motivo, que queda en el rastro.
export function validarCambioCorreo(entrada: unknown, emailNuevo: string): { ok: true; motivo: string } | { ok: false; error: string } {
  const e = (entrada ?? {}) as Record<string, unknown>;
  if (texto(e.emailConfirmacion).toLowerCase() !== emailNuevo) {
    return { ok: false, error: "Los dos correos no coinciden. Escribe el correo nuevo igual en ambos campos." };
  }
  const motivo = texto(e.motivo).normalize("NFC");
  if (motivo.length < MOTIVO_MIN || motivo.length > MOTIVO_MAX || /[\u0000-\u001f\u007f]/.test(motivo)) {
    return { ok: false, error: `Escribe el motivo del cambio de correo (entre ${MOTIVO_MIN} y ${MOTIVO_MAX} caracteres).` };
  }
  return { ok: true, motivo };
}
