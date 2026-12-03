// Consulta de pagos en Axis directo a su BD (solo lectura), por correo. Mismo
// criterio de búsqueda que /api/internal/historial-cliente de Axis: el correo
// puede ser el principal del contacto o uno de los fusionados.
import { conLecturaAxis } from "@/lib/axis-db";
import { filaACompra, mercadoDeCliente, senalesUsa, type CompraAxis, type MercadoCliente, type FilaCompraAxis, type MembresiaAxis } from "@/lib/axis-pagos-modelo";

const EMAIL_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const COMPRAS_MAX = 200;

export type PagosAxis = {
  contacto: { nombre: string | null; email: string; emailsConocidos: string[]; senalesUsa: string[] };
  compras: CompraAxis[];
  membresias: MembresiaAxis[];
};

type FilaContacto = {
  id: string; email_normalized: string; emails: string[] | null; full_name: string | null;
  country: string | null; phone_e164: string | null; ghl_account: string | null;
};

const SQL_CONTACTOS = `
  SELECT id, email_normalized, emails, full_name, country, phone_e164, ghl_account
  FROM contacts
  WHERE email_normalized = $1 OR emails @> ARRAY[$1]::text[]
  ORDER BY last_activity_at DESC NULLS LAST
  LIMIT 5`;

const SQL_COMPRAS = `
  SELECT product_name, source_system, status, amount_cents, charged_amount_cents, currency, purchased_at,
         discount_cents, discount_code, source_session_id, precio_publico_cents, metadata->>'cuenta_cobro' AS cuenta_cobro
  FROM purchases
  WHERE contact_id = ANY($1::uuid[])
  ORDER BY purchased_at DESC
  LIMIT ${COMPRAS_MAX}`;

// Fechas como texto YYYY-MM-DD desde SQL: un Date de pg correría el día por zona horaria.
const SQL_MEMBRESIAS = `
  SELECT source_system AS fuente, source_table AS tabla, cohorte, tipo_membresia AS tipo, estado,
         to_char(inicio AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS inicio,
         to_char(vencimiento, 'YYYY-MM-DD') AS vencimiento,
         to_char(fin_acceso, 'YYYY-MM-DD') AS "finAcceso"
  FROM memberships
  WHERE contact_id = ANY($1::uuid[])
  ORDER BY fin_acceso DESC NULLS LAST`;

// null = Axis no conoce ese correo (caso normal, no es un error).
export async function obtenerPagosAxis(emailCrudo: string): Promise<PagosAxis | null> {
  const email = emailCrudo.trim().toLowerCase();
  if (!EMAIL_VALIDO.test(email)) throw new Error("Correo no válido");

  return conLecturaAxis(async (cliente) => {
    const contactos = (await cliente.query<FilaContacto>(SQL_CONTACTOS, [email])).rows;
    if (contactos.length === 0) return null;
    const compras = (await cliente.query<FilaCompraAxis>(SQL_COMPRAS, [contactos.map((c) => c.id)])).rows;
    const membresias = (await cliente.query<MembresiaAxis>(SQL_MEMBRESIAS, [contactos.map((c) => c.id)])).rows;
    const principal = contactos[0];
    const comprasAxis = compras.map(filaACompra);
    const fichas = contactos.map((c) => ({ pais: c.country, telefono: c.phone_e164, cuentaGhl: c.ghl_account }));
    return {
      contacto: {
        nombre: principal.full_name,
        email: principal.email_normalized,
        emailsConocidos: principal.emails ?? [],
        senalesUsa: senalesUsa(fichas, comprasAxis),
      },
      compras: comprasAxis,
      membresias,
    };
  });
}

const CORREOS_MAX = 200;
const COMPRAS_LISTA_MAX = 5000;

// Solo por correo principal: `emails &&` no tiene índice y recorre toda la tabla (cientos de miles de filas).
const SQL_CONTACTOS_LISTA = `
  SELECT id, email_normalized, emails, full_name, country, phone_e164, ghl_account
  FROM contacts
  WHERE email_normalized = ANY($1::text[])`;

const SQL_COMPRAS_LISTA = `
  SELECT contact_id, product_name, source_system, status, amount_cents, charged_amount_cents, currency, purchased_at,
         discount_cents, discount_code, source_session_id, precio_publico_cents, metadata->>'cuenta_cobro' AS cuenta_cobro
  FROM purchases
  WHERE contact_id = ANY($1::uuid[]) AND status = 'succeeded'
  LIMIT ${COMPRAS_LISTA_MAX}`;

// Mercado (USA / MXN) de varios correos con solo 2 consultas, para la lista de clientes de ANDI.
// Un correo que Axis no conoce, o sin señales, no aparece en el resultado.
export async function mercadosPorCorreo(correos: readonly string[]): Promise<Map<string, MercadoCliente>> {
  const emails = [...new Set(correos.map((c) => c.trim().toLowerCase()).filter((c) => EMAIL_VALIDO.test(c)))].slice(0, CORREOS_MAX);
  const resultado = new Map<string, MercadoCliente>();
  if (emails.length === 0) return resultado;

  return conLecturaAxis(async (cliente) => {
    const contactos = (await cliente.query<FilaContacto>(SQL_CONTACTOS_LISTA, [emails])).rows;
    if (contactos.length === 0) return resultado;
    const filas = (await cliente.query<FilaCompraAxis & { contact_id: string }>(SQL_COMPRAS_LISTA, [contactos.map((c) => c.id)])).rows;
    for (const email of emails) {
      const suyos = contactos.filter((c) => c.email_normalized === email);
      const ids = new Set(suyos.map((c) => c.id));
      const compras = filas.filter((f) => ids.has(f.contact_id)).map(filaACompra);
      const mercado = mercadoDeCliente(suyos.map((c) => ({ pais: c.country, telefono: c.phone_e164, cuentaGhl: c.ghl_account })), compras);
      if (mercado) resultado.set(email, mercado);
    }
    return resultado;
  });
}
