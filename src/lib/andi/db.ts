// Conexión de SOLO LECTURA a la base de datos de ANDI (Postgres de su Supabase).
// Usa un rol con permisos únicamente de SELECT (ver ANDI_DATABASE_URL en
// .env.example) y además cada consulta corre dentro de BEGIN READ ONLY, así
// que aunque el rol tuviera más permisos, este módulo no puede escribir.
// Pool perezoso: Next importa los route.ts durante el build y no debe fallar
// por falta de variables.
import { Pool, types, type PoolClient } from "pg";

const TIMEOUT_CONSULTA_MS = 15_000;
const TIMEOUT_CONEXION_MS = 5_000;
const TIMEOUT_INACTIVO_MS = 30_000;
const CONEXIONES_MAX = 3;

// Verifica el certificado del servidor. Con el pooler de Supabase hace falta su
// CA (ANDI_DATABASE_CA). Solo si no se puede, ANDI_DB_SSL_INSECURE=1 lo omite.
export function opcionesSsl(): { ca: string; rejectUnauthorized: true } | { rejectUnauthorized: boolean } {
  // En .env el PEM va en una línea, con los saltos escritos como \n.
  const ca = process.env.ANDI_DATABASE_CA?.replace(/\\n/g, "\n");
  if (ca) return { ca, rejectUnauthorized: true };
  return { rejectUnauthorized: process.env.ANDI_DB_SSL_INSECURE !== "1" };
}

// ANDI guarda las fechas como timestamp sin zona, siempre en UTC. node-pg las
// leería en la hora local del servidor y correría los días y el estado del Club.
const OID_TIMESTAMP = 1114;
types.setTypeParser(OID_TIMESTAMP, (valor) => new Date(`${valor.replace(" ", "T")}Z`));

let pool: Pool | null = null;

function obtenerPool(): Pool {
  if (pool) return pool;
  const connectionString = process.env.ANDI_DATABASE_URL;
  if (!connectionString) throw new Error("Falta ANDI_DATABASE_URL en las variables de entorno");
  pool = new Pool({
    connectionString,
    max: CONEXIONES_MAX,
    ssl: opcionesSsl(),
    statement_timeout: TIMEOUT_CONSULTA_MS,
    connectionTimeoutMillis: TIMEOUT_CONEXION_MS,
    idleTimeoutMillis: TIMEOUT_INACTIVO_MS,
  });
  pool.on("error", (err) => console.error("[andi] error en conexión inactiva", err));
  return pool;
}

export async function conLecturaAndi<T>(fn: (cliente: PoolClient) => Promise<T>): Promise<T> {
  const cliente = await obtenerPool().connect();
  let errorLiberar: Error | undefined;
  try {
    await cliente.query("BEGIN READ ONLY");
    const resultado = await fn(cliente);
    await cliente.query("COMMIT");
    return resultado;
  } catch (err) {
    await cliente.query("ROLLBACK").catch((e: Error) => { errorLiberar = e; });
    throw err;
  } finally {
    cliente.release(errorLiberar);
  }
}
