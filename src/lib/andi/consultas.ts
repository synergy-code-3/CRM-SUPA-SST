// Consultas de SOLO LECTURA a la base de ANDI. Todas parametrizadas.
import type { PoolClient } from "pg";
import { conLecturaAndi } from "./db";
import { mercadoDeCompra } from "./modelo";
import type {
  AccesoAndi,
  ClienteAndiFila,
  CuentaAndi,
  DetalleClienteAndi,
  ListaClientesAndi,
  PagoAndi,
  ParamsLista,
} from "./modelo";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const FILTRO_CLUB_SQL: Record<ParamsLista["club"], string> = {
  todos: "TRUE",
  activo: "u.membership_status = 'ACTIVE' AND (u.membership_expires_at IS NULL OR u.membership_expires_at >= now())",
  vencido: "u.membership_status = 'ACTIVE' AND u.membership_expires_at < now()",
  sin: "u.membership_status = 'NONE'",
  otro: "u.membership_status IN ('PAST_DUE','CANCELED','PAUSED')",
};

// Estados de compra que se muestran y cuentan (lista y detalle usan el mismo criterio).
const ESTADOS_COMPRA_SQL = "'PAID','PENDING_CLAIM','UNMATCHED','REFUNDED','CHARGEBACK'";

const iso = (f: Date | null): string | null => (f ? f.toISOString() : null);

function escaparLike(texto: string): string {
  return texto.replace(/[\\%_]/g, (c) => `\\${c}`);
}

type FilaCliente = {
  id: string;
  display_name: string | null;
  email: string | null;
  phone: string | null;
  membership_status: string;
  membership_expires_at: Date | null;
  producto: string | null;
  created_at: Date;
  compras: number;
  compra_market: string | null;
  compra_moneda: string | null;
};

function aCliente(f: FilaCliente): ClienteAndiFila {
  return {
    id: f.id,
    nombre: f.display_name,
    email: f.email,
    telefono: f.phone,
    membresiaEstado: f.membership_status,
    membresiaVence: iso(f.membership_expires_at),
    producto: f.producto,
    creadoEn: f.created_at.toISOString(),
    compras: f.compras,
    mercado: mercadoDeCompra(f.compra_market, f.compra_moneda),
  };
}

// Mercado y moneda de la compra más reciente: lista, ficha y cuenta lo leen igual.
const SQL_ULTIMA_COMPRA = (columna: string): string => `(SELECT ${columna} FROM purchases pu
                WHERE pu.user_id = u.id AND pu.status IN (${ESTADOS_COMPRA_SQL})
                ORDER BY pu.created_at DESC LIMIT 1)`;
const SQL_MERCADO_COMPRA = `${SQL_ULTIMA_COMPRA("pu.market::text")} AS compra_market,
              ${SQL_ULTIMA_COMPRA("lower(pu.currency)")} AS compra_moneda`;

const SQL_COMPRAS_USUARIO = `(SELECT count(*)::int FROM purchases pu
                WHERE pu.user_id = u.id AND pu.status IN (${ESTADOS_COMPRA_SQL}))`;

// Arma el WHERE con parámetros: nunca se concatena texto del usuario.
function condicionesLista(p: ParamsLista): { donde: string; valores: unknown[] } {
  const valores: unknown[] = [];
  const parametro = (valor: unknown): string => {
    valores.push(valor);
    return "$" + valores.length;
  };
  const condiciones = ["u.is_test = false", FILTRO_CLUB_SQL[p.club]];
  if (p.q) {
    const patron = parametro(`%${escaparLike(p.q)}%`);
    condiciones.push(`(u.display_name ILIKE ${patron} OR u.email ILIKE ${patron} OR u.phone ILIKE ${patron})`);
  }
  if (p.fuente !== "todos") condiciones.push(`u.membership_source::text = ${parametro(p.fuente)}`);
  if (p.planes.length > 0) condiciones.push(`mp.name = ANY(${parametro(p.planes)}::text[])`);
  if (p.compras === "con") condiciones.push(`${SQL_COMPRAS_USUARIO} > 0`);
  if (p.compras === "sin") condiciones.push(`${SQL_COMPRAS_USUARIO} = 0`);
  if (p.desde) condiciones.push(`u.created_at >= ${parametro(p.desde)}::date`);
  if (p.hasta) condiciones.push(`u.created_at < ${parametro(p.hasta)}::date + 1`);
  if (p.venceAntes) condiciones.push(`u.membership_expires_at < ${parametro(p.venceAntes)}::date`);
  return { donde: condiciones.join(" AND "), valores };
}

export function listarClientesAndi(p: ParamsLista): Promise<ListaClientesAndi> {
  return conLecturaAndi(async (db) => {
    const { donde, valores } = condicionesLista(p);
    const limite = "$" + (valores.length + 1);
    const desplazamiento = "$" + (valores.length + 2);
    const { rows } = await db.query<FilaCliente & { total: number }>(
      `SELECT u.id, u.display_name, u.email, u.phone, u.membership_status, u.membership_expires_at,
              mp.name AS producto, u.created_at,
              ${SQL_COMPRAS_USUARIO} AS compras,
              ${SQL_MERCADO_COMPRA},
              count(*) OVER()::int AS total
         FROM users u
         LEFT JOIN membership_products mp ON mp.id = u.membership_product_id
        WHERE ${donde}
        ORDER BY u.created_at DESC, u.id
        LIMIT ${limite} OFFSET ${desplazamiento}`,
      [...valores, p.tamano, (p.pagina - 1) * p.tamano],
    );
    return { clientes: rows.map(aCliente), total: rows[0]?.total ?? 0, pagina: p.pagina, tamano: p.tamano };
  });
}

export function listarPlanesAndi(): Promise<string[]> {
  return conLecturaAndi(async (db) => {
    const { rows } = await db.query<{ name: string }>("SELECT name FROM membership_products ORDER BY name");
    return rows.map((r) => r.name);
  });
}

type FilaPago = {
  id: string;
  fecha: Date | null;
  concepto: string | null;
  proveedor: string | null;
  id_pago: string | null;
  monto: number | null;
  moneda: string | null;
  estado: string;
  meses: number | null;
  reembolsado: number;
  es_prueba: boolean;
};

function aPago(f: FilaPago, origen: PagoAndi["origen"]): PagoAndi {
  return {
    id: f.id,
    fecha: iso(f.fecha),
    concepto: f.concepto ?? "Sin descripción",
    proveedor: f.proveedor,
    idPago: f.id_pago,
    montoCentavos: f.monto,
    moneda: f.moneda,
    estado: f.estado,
    mesesSinIntereses: f.meses,
    reembolsadoCentavos: f.reembolsado,
    origen,
    esPrueba: f.es_prueba,
  };
}

// Compras de la plataforma (con el proveedor real si existe su cobro espejo).
const SQL_COMPRAS = `
  SELECT pu.id, coalesce(pu.paid_at, pu.created_at) AS fecha, pr.name AS concepto,
         coalesce(ep.provider::text, pu.channel::text) AS proveedor,
         coalesce(ep.provider_payment_id, pu.payment_intent_id) AS id_pago,
         coalesce(pu.charged_amount_cents, pu.list_amount_cents) AS monto, upper(pu.currency) AS moneda,
         pu.status::text AS estado, pu.installment_months AS meses,
         greatest(coalesce((SELECT sum(sr.amount_cents)::int FROM staff_refunds sr WHERE sr.purchase_id = pu.id), 0),
                 coalesce(ep.refunded_amount_cents, 0)) AS reembolsado,
         false AS es_prueba
    FROM purchases pu
    LEFT JOIN products pr ON pr.id = pu.product_id
    LEFT JOIN LATERAL (SELECT e.provider, e.provider_payment_id, e.refunded_amount_cents FROM external_payments e
                        WHERE e.purchase_id = pu.id ORDER BY e.paid_at LIMIT 1) ep ON TRUE
   WHERE pu.user_id = $1 AND pu.status IN (${ESTADOS_COMPRA_SQL})`;

// Cobros de membresía/créditos que no pertenecen a una compra (evita duplicar).
const SQL_PAGOS_PLATAFORMA = `
  SELECT p.id, p.created_at AS fecha, coalesce(mp.name, pr.name, p.type::text) AS concepto,
         coalesce(p.processor, p.source::text) AS proveedor,
         coalesce(p.processor_payment_id, p.payment_intent_id, p.invoice_id) AS id_pago,
         p.amount_cents AS monto, upper(p.currency) AS moneda,
         CASE WHEN p.type = 'REFUND' THEN 'REFUND' ELSE p.status::text END AS estado,
         p.installment_months AS meses,
         CASE WHEN p.status = 'REFUNDED' THEN p.amount_cents ELSE 0 END AS reembolsado,
         p.is_sandbox AS es_prueba
    FROM payments p
    LEFT JOIN membership_products mp ON mp.id = p.product_id
    LEFT JOIN products pr ON pr.id = p.catalog_product_id
   WHERE p.user_id = $1
     AND NOT EXISTS (SELECT 1 FROM purchases pu WHERE pu.payment_id = p.id)`;

// Cobros importados de Stripe/Hotmart/Whop sin compra asociada.
const SQL_PAGOS_EXTERNOS = `
  SELECT e.id, e.paid_at AS fecha, e.description AS concepto, e.provider::text AS proveedor,
         e.provider_payment_id AS id_pago, e.amount_cents AS monto, upper(e.currency) AS moneda,
         e.status::text AS estado, e.installment_months AS meses,
         e.refunded_amount_cents AS reembolsado, e.is_test AS es_prueba
    FROM external_payments e
   WHERE e.user_id = $1
     AND NOT EXISTS (SELECT 1 FROM purchases pu
                      WHERE pu.id = e.purchase_id AND pu.user_id = $1 AND pu.status IN (${ESTADOS_COMPRA_SQL}))
     AND NOT EXISTS (SELECT 1 FROM payments p
                      WHERE p.user_id = e.user_id AND p.processor_payment_id = e.provider_payment_id)`;

const SQL_ACCESOS = `
  SELECT g.name AS programa, en.status::text AS estado, en.starts_at, en.ends_at, en.source::text AS origen, en.is_sandbox, en.reason AS motivo
    FROM entitlements en JOIN programs g ON g.id = en.program_id
   WHERE en.user_id = $1
   ORDER BY en.starts_at DESC`;

async function leerPagos(db: PoolClient, id: string): Promise<PagoAndi[]> {
  // En serie: pg no admite consultas simultáneas sobre una misma conexión.
  const compras = await db.query<FilaPago>(SQL_COMPRAS, [id]);
  const plataforma = await db.query<FilaPago>(SQL_PAGOS_PLATAFORMA, [id]);
  const externos = await db.query<FilaPago>(SQL_PAGOS_EXTERNOS, [id]);
  const todos = [
    ...compras.rows.map((f) => aPago(f, "plataforma")),
    ...plataforma.rows.map((f) => aPago(f, "plataforma")),
    ...externos.rows.map((f) => aPago(f, "externo")),
  ];
  return todos.sort((a, b) => (b.fecha ?? "").localeCompare(a.fecha ?? ""));
}

async function leerAccesos(db: PoolClient, id: string): Promise<AccesoAndi[]> {
  const { rows } = await db.query<{ programa: string; estado: string; starts_at: Date; ends_at: Date | null; origen: string; is_sandbox: boolean; motivo: string | null }>(
    SQL_ACCESOS,
    [id],
  );
  return rows.map((r) => ({
    programa: r.programa,
    estado: r.estado,
    desde: r.starts_at.toISOString(),
    hasta: iso(r.ends_at),
    origen: r.origen,
    esPrueba: r.is_sandbox,
    motivo: r.motivo,
  }));
}

export function obtenerClienteAndi(id: string): Promise<DetalleClienteAndi | null> {
  if (!UUID.test(id)) return Promise.resolve(null);
  return conLecturaAndi(async (db) => {
    const { rows } = await db.query<
      FilaCliente & { membership_source: string | null; membership_renews_at: Date | null; is_test: boolean }
    >(
      `SELECT u.id, u.display_name, u.email, u.phone, u.membership_status, u.membership_expires_at,
              mp.name AS producto, u.created_at, u.membership_source::text AS membership_source,
              u.membership_renews_at, u.is_test,
              (SELECT count(*)::int FROM purchases pu
                WHERE pu.user_id = u.id AND pu.status IN (${ESTADOS_COMPRA_SQL})) AS compras,
              ${SQL_MERCADO_COMPRA}
         FROM users u LEFT JOIN membership_products mp ON mp.id = u.membership_product_id
        WHERE u.id = $1`,
      [id],
    );
    const u = rows[0];
    if (!u) return null;
    const pagos = await leerPagos(db, id);
    const accesos = await leerAccesos(db, id);
    return {
      cliente: {
        ...aCliente(u),
        membresiaFuente: u.membership_source,
        renuevaEl: iso(u.membership_renews_at),
        esPrueba: u.is_test,
      },
      pagos,
      accesos,
    };
  });
}

const EMAIL_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// null = ese correo no tiene cuenta en ANDI (caso normal).
export function buscarCuentaAndiPorEmail(emailCrudo: string): Promise<CuentaAndi | null> {
  const email = emailCrudo.trim().toLowerCase();
  if (!EMAIL_VALIDO.test(email)) return Promise.resolve(null);
  return conLecturaAndi(async (db) => {
    const { rows } = await db.query<FilaCliente & { role: string; is_test: boolean; membership_source: string | null }>(
      `SELECT u.id, u.display_name, u.email, u.phone, u.membership_status, u.membership_expires_at,
              mp.name AS producto, u.created_at, u.role::text AS role, u.is_test,
              u.membership_source::text AS membership_source,
              ${SQL_COMPRAS_USUARIO} AS compras,
              ${SQL_MERCADO_COMPRA}
         FROM users u
         LEFT JOIN membership_products mp ON mp.id = u.membership_product_id
        WHERE lower(u.email) = $1
        ORDER BY u.created_at
        LIMIT 1`,
      [email],
    );
    const fila = rows[0];
    if (!fila) return null;
    const accesos = await leerAccesos(db, fila.id);
    return { cliente: aCliente(fila), rol: fila.role, esPrueba: fila.is_test, membresiaFuente: fila.membership_source, accesos };
  });
}

// Correos (en minúsculas) que hoy son el correo de OTRA cuenta de ANDI, o su correo anterior (si ANDI ya
// guarda correos anteriores en user_email_aliases).
export function correosDeOtrasCuentas(correos: string[], exceptoId: string): Promise<Set<string>> {
  if (correos.length === 0 || !UUID.test(exceptoId)) return Promise.resolve(new Set());
  return conLecturaAndi(async (db) => {
    const { rows } = await db.query<{ email: string }>(
      "SELECT lower(email) AS email FROM users WHERE lower(email) = ANY($1::text[]) AND id <> $2",
      [correos, exceptoId],
    );
    const hayAlias = await db.query<{ existe: boolean }>("SELECT to_regclass('public.user_email_aliases') IS NOT NULL AS existe");
    const alias = hayAlias.rows[0]?.existe
      ? (await db.query<{ email: string }>("SELECT email FROM user_email_aliases WHERE email = ANY($1::text[]) AND user_id <> $2", [correos, exceptoId])).rows
      : [];
    return new Set([...rows, ...alias].map((r) => r.email));
  });
}

// Cobros de proveedor hechos con correos anteriores que ANDI dejó sin cuenta (user_id NULL tras una
// reimportación). Los enlazados a esta cuenta ya salen en leerPagos; los de otra cuenta no se tocan; los que
// ya aparecen como compra o pago de esta cuenta no se repiten.
const SQL_PAGOS_CORREO_ANTERIOR = `
  SELECT e.id, e.paid_at AS fecha, e.description AS concepto, e.provider::text AS proveedor,
         e.provider_payment_id AS id_pago, e.amount_cents AS monto, upper(e.currency) AS moneda,
         e.status::text AS estado, e.installment_months AS meses,
         e.refunded_amount_cents AS reembolsado, e.is_test AS es_prueba, lower(e.email) AS correo
    FROM external_payments e
   WHERE e.user_id IS NULL AND lower(e.email) = ANY($2::text[])
     AND NOT EXISTS (SELECT 1 FROM purchases pu
                      WHERE pu.id = e.purchase_id AND pu.user_id = $1 AND pu.status IN (${ESTADOS_COMPRA_SQL}))
     AND NOT EXISTS (SELECT 1 FROM payments p
                      WHERE p.user_id = $1 AND p.processor_payment_id = e.provider_payment_id)
   ORDER BY e.paid_at DESC NULLS LAST
   LIMIT 500`;

export function pagosPorCorreosAnteriores(id: string, anteriores: { email: string; dejadoEn: string | null }[]): Promise<PagoAndi[]> {
  if (anteriores.length === 0 || !UUID.test(id)) return Promise.resolve([]);
  const dejadoEn = new Map(anteriores.map((a) => [a.email, a.dejadoEn]));
  return conLecturaAndi(async (db) => {
    const { rows } = await db.query<FilaPago & { correo: string }>(SQL_PAGOS_CORREO_ANTERIOR, [id, [...dejadoEn.keys()]]);
    return rows.map((f) => {
      const cambio = dejadoEn.get(f.correo) ?? null;
      const posterior = !!(cambio && f.fecha && f.fecha.getTime() > Date.parse(cambio));
      return { ...aPago(f, "externo"), correoAnterior: f.correo, posteriorAlCambio: posterior };
    });
  });
}

// Id y correo actual de la cuenta de ANDI con ese correo (o por id). null si no existe.
export function cuentaAndiBasica(por: { email: string } | { id: string }): Promise<{ id: string; email: string | null } | null> {
  if ("id" in por && !UUID.test(por.id)) return Promise.resolve(null);
  return conLecturaAndi(async (db) => {
    const { rows } = "id" in por
      ? await db.query<{ id: string; email: string | null }>("SELECT id, lower(email) AS email FROM users WHERE id = $1", [por.id])
      : await db.query<{ id: string; email: string | null }>(
          "SELECT id, lower(email) AS email FROM users WHERE lower(email) = $1 ORDER BY created_at LIMIT 1",
          [por.email.trim().toLowerCase()],
        );
    return rows[0] ?? null;
  });
}
