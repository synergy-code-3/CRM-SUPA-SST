// Lo que depende del correo actual en ANDI y conviene saber ANTES de cambiarlo.
// Solo lectura (rol crm_lectura). Si una revisión falla, también se avisa: nunca se cambia a ciegas.
import type { PoolClient } from "pg";

// Sin datos personales: los mensajes de pg y de Auth suelen traer el correo o el teléfono.
export function codigoError(err: unknown): string {
  const e = err as { code?: unknown; name?: unknown };
  return typeof e?.code === "string" ? e.code : typeof e?.name === "string" ? e.name : "desconocido";
}

// porCuenta: el parámetro es el id de la cuenta; porCorreo: el correo actual (minúsculas); ambos: los dos.
type Revision = { sql: string; usa: "cuenta" | "correo" | "ambos"; texto: (n: number) => string };

const parametros = (usa: Revision["usa"], id: string, correo: string): unknown[] =>
  usa === "cuenta" ? [id] : usa === "correo" ? [correo] : [id, correo];

const REVISIONES: Revision[] = [
  {
    sql: "SELECT count(*)::int AS n FROM pending_access_claims WHERE user_id = $1 AND status = 'PENDING'",
    usa: "cuenta",
    texto: (n) => `Tiene ${n} reclamo(s) de acceso pendiente(s): pasarán al correo nuevo y la persona tendrá que pedir un código nuevo.`,
  },
  {
    sql: `SELECT count(*)::int AS n FROM credit_grant_outbox
           WHERE (user_id = $1 OR lower(email) = $2) AND status IN ('SENT','PENDING','FAILED')`,
    usa: "ambos",
    texto: (n) =>
      `Tiene ${n} movimiento(s) de créditos en el banco con el correo actual. El banco identifica la cartera por correo: ` +
      "los créditos no se borran, pero con el correo nuevo ANDI puede mostrar 0 hasta que el banco cambie el correo de esa cartera.",
  },
  {
    sql: "SELECT count(*)::int AS n FROM purchases WHERE status = 'PENDING_CLAIM' AND user_id IS NULL AND lower(claim_email) = $1",
    usa: "correo",
    texto: (n) =>
      `Hay ${n} compra(s) por reclamar con el correo actual: el código para reclamarlas se manda a ese correo. ` +
      "Finanzas puede reenviarlo al correo nuevo desde ANDI.",
  },
];

const REVISION_PAGOS: Revision = {
  sql: "SELECT count(*)::int AS n FROM external_payments WHERE lower(email) = $1",
  usa: "correo",
  texto: (n) =>
    `Tiene ${n} pago(s) de Stripe/Hotmart/Whop registrados con el correo actual. El CRM los seguirá mostrando en la ficha; ` +
    "ANDI puede dejarlos sin cuenta en una reimportación hasta que ANDI guarde correos anteriores.",
};

async function tablaAliasExiste(db: PoolClient): Promise<boolean> {
  const r = await db.query<{ existe: boolean }>("SELECT to_regclass('public.user_email_aliases') IS NOT NULL AS existe");
  return r.rows[0]?.existe === true;
}

export async function avisosPorCorreo(db: PoolClient, id: string, correoViejo: string): Promise<string[]> {
  const avisos: string[] = [];
  let sinRevisar = false;
  const revisiones = (await tablaAliasExiste(db)) ? REVISIONES : [...REVISIONES, REVISION_PAGOS];
  for (const { sql, usa, texto } of revisiones) {
    // Un error dentro de una transacción la aborta: el savepoint deja seguir con las demás revisiones.
    await db.query("SAVEPOINT revision");
    try {
      const r = await db.query<{ n: number }>(sql, parametros(usa, id, correoViejo));
      await db.query("RELEASE SAVEPOINT revision");
      if ((r.rows[0]?.n ?? 0) > 0) avisos.push(texto(r.rows[0].n));
    } catch (err) {
      await db.query("ROLLBACK TO SAVEPOINT revision");
      console.error("[andi] revisión previa al cambio de correo", codigoError(err));
      sinRevisar = true;
    }
  }
  if (sinRevisar) avisos.push("No se pudo revisar todo lo que depende del correo actual (reclamos, créditos, compras o pagos).");
  return avisos;
}
