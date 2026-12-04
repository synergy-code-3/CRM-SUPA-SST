// Correos anteriores de una cuenta de ANDI, sacados del rastro del CRM (andi_ediciones).
// ANDI enlaza pagos y membresías de Axis por correo exacto: con esto el CRM sigue
// encontrando lo que se hizo con el correo viejo. Solo lectura: no escribe en ANDI.
// Regla de oro: si un correo toca a más de una persona, no se usa para unir datos.
import { supabase } from "@/lib/supabase";
import { correosAnteriores, cuentaUnica, limpioCorreo, type CorreoAnterior, type EdicionCorreo } from "./correos-anteriores-modelo";

const MAX_EDICIONES = 50;
const MAX_COINCIDENCIAS = 50;
const TABLA = "andi_ediciones";

async function edicionesDeCorreo(andiUserId: string): Promise<EdicionCorreo[]> {
  const { data, error } = await supabase
    .from(TABLA)
    .select("en, antes, despues")
    .eq("andi_user_id", andiUserId)
    .eq("resultado", "ok")
    .contains("campos", ["email"])
    .order("id", { ascending: false })
    .limit(MAX_EDICIONES);
  if (error) throw new Error(`andi_ediciones: ${error.code ?? "error"}`);
  return (data ?? []) as EdicionCorreo[];
}

type FilaRastro = { andi_user_id: string; antes: { email?: unknown } | null; despues: { email?: unknown } | null };

// Ediciones (de cualquier cuenta) donde alguno de estos correos fue el de antes o el de después.
async function rastroDeCorreos(correos: string[]): Promise<FilaRastro[]> {
  const consulta = (columna: "antes->>email" | "despues->>email") =>
    supabase.from(TABLA).select("andi_user_id, antes, despues").eq("resultado", "ok").in(columna, correos).limit(MAX_COINCIDENCIAS);
  const [a, d] = await Promise.all([consulta("antes->>email"), consulta("despues->>email")]);
  if (a.error || d.error) throw new Error(`andi_ediciones: ${(a.error ?? d.error)?.code ?? "error"}`);
  return [...(a.data ?? []), ...(d.data ?? [])] as FilaRastro[];
}

function correosDeFila(f: FilaRastro): string[] {
  return [limpioCorreo(f.antes?.email), limpioCorreo(f.despues?.email)].filter((c): c is string => c !== null);
}

export type BuscarOcupados = (correos: string[], exceptoId: string) => Promise<Set<string>>;

// Si el rastro no se puede leer, no hay correos anteriores (no se frena la ficha), y queda en el log.
export async function correosAnterioresDe(andiUserId: string, actual: string | null, ocupadosEnAndi: BuscarOcupados): Promise<CorreoAnterior[]> {
  try {
    const ediciones = await edicionesDeCorreo(andiUserId);
    const candidatos = correosAnteriores(ediciones, actual, new Set()).map((c) => c.email);
    if (candidatos.length === 0) return [];
    const [enAndi, rastro] = await Promise.all([ocupadosEnAndi(candidatos, andiUserId), rastroDeCorreos(candidatos)]);
    const deOtros = rastro.filter((f) => f.andi_user_id !== andiUserId).flatMap(correosDeFila);
    return correosAnteriores(ediciones, actual, new Set([...enAndi, ...deOtros]));
  } catch (err) {
    console.error("[andi] correos anteriores", err instanceof Error ? err.message : "error");
    return [];
  }
}

// Cuenta de ANDI que tuvo este correo, solo si el rastro lo liga a UNA sola cuenta.
export async function cuentaQueUsabaCorreo(email: string): Promise<string | null> {
  const correo = limpioCorreo(email);
  if (!correo) return null;
  try {
    return cuentaUnica((await rastroDeCorreos([correo])).map((f) => f.andi_user_id));
  } catch (err) {
    console.error("[andi] cuenta por correo anterior", err instanceof Error ? err.message : "error");
    return null;
  }
}

// ¿Este correo fue de otra cuenta según el rastro? Si no se puede saber, lanza: no se cambia a ciegas.
export async function correoFueDeOtraCuenta(email: string, andiUserId: string): Promise<boolean> {
  const correo = limpioCorreo(email);
  if (!correo) return false;
  return (await rastroDeCorreos([correo])).some((f) => f.andi_user_id !== andiUserId);
}
