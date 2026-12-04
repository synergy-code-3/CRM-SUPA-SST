// Conexión de ESCRITURA a ANDI con el rol crm_escritura: solo UPDATE de
// display_name, phone, email y updated_at en users. Separada de db.ts, que es de solo lectura.
import { Pool, type PoolClient } from "pg";
import { opcionesSsl } from "./db";

const TIMEOUT_CONEXION_MS = 5_000;
const TIMEOUT_INACTIVO_MS = 30_000;
const CONEXIONES_MAX = 2;

let pool: Pool | null = null;

function obtenerPool(): Pool {
  if (pool) return pool;
  const connectionString = process.env.ANDI_WRITE_DATABASE_URL;
  if (!connectionString) throw new Error("Falta ANDI_WRITE_DATABASE_URL en las variables de entorno");
  pool = new Pool({
    connectionString,
    max: CONEXIONES_MAX,
    ssl: opcionesSsl(),
    connectionTimeoutMillis: TIMEOUT_CONEXION_MS,
    idleTimeoutMillis: TIMEOUT_INACTIVO_MS,
  });
  pool.on("error", (err) => console.error("[andi] error en conexión de escritura inactiva", err));
  return pool;
}

export async function conEscrituraAndi<T>(fn: (cliente: PoolClient) => Promise<T>): Promise<T> {
  const cliente = await obtenerPool().connect();
  let errorLiberar: Error | undefined;
  try {
    await cliente.query("BEGIN");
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
