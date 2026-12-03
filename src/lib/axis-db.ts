// Conexión de SOLO LECTURA a la base de datos de Synergy Axis (Postgres de su
// Supabase). Rol con SELECT únicamente sobre contacts y purchases (ver
// AXIS_DATABASE_URL en .env.example) y cada consulta corre dentro de
// BEGIN READ ONLY. Pool perezoso: Next importa los route.ts durante el build y
// no debe fallar por falta de variables.
import { Pool, type PoolClient } from "pg";

const TIMEOUT_CONSULTA_MS = 15_000;
const TIMEOUT_CONEXION_MS = 5_000;
const TIMEOUT_INACTIVO_MS = 30_000;
const CONEXIONES_MAX = 3;

// Verifica el certificado con la CA de Supabase (la misma que ANDI). Solo si no
// hay CA, se exige la cadena del sistema; no existe modo inseguro.
function opcionesSsl(): { ca?: string; rejectUnauthorized: true } {
  const ca = (process.env.AXIS_DATABASE_CA ?? process.env.ANDI_DATABASE_CA)?.replace(/\\n/g, "\n");
  return ca ? { ca, rejectUnauthorized: true } : { rejectUnauthorized: true };
}

let pool: Pool | null = null;

function obtenerPool(): Pool {
  if (pool) return pool;
  const connectionString = process.env.AXIS_DATABASE_URL;
  if (!connectionString) throw new Error("Falta AXIS_DATABASE_URL en las variables de entorno");
  pool = new Pool({
    connectionString,
    max: CONEXIONES_MAX,
    ssl: opcionesSsl(),
    statement_timeout: TIMEOUT_CONSULTA_MS,
    connectionTimeoutMillis: TIMEOUT_CONEXION_MS,
    idleTimeoutMillis: TIMEOUT_INACTIVO_MS,
  });
  pool.on("error", (err) => console.error("[axis-db] error en conexión inactiva", err));
  return pool;
}

export async function conLecturaAxis<T>(fn: (cliente: PoolClient) => Promise<T>): Promise<T> {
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
