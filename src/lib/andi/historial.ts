// Historial de cambios de contacto de una cuenta de ANDI (tabla andi_ediciones del CRM). Solo se pide
// cuando alguien abre la pestaña "Historial de cambios": guarda datos personales y no se carga de más.
import { supabase } from "@/lib/supabase";

const MAX_FILAS = 100;

export type CambioAndi = {
  id: number;
  en: string;
  autor: string;
  campos: string[];
  antes: { nombre?: string; email?: string; telefono?: string | null };
  despues: { nombre?: string; email?: string; telefono?: string | null };
  resultado: "pendiente" | "ok" | "error" | "inconsistente";
  motivo: string | null;
};

export async function historialDeCambiosAndi(andiUserId: string): Promise<CambioAndi[]> {
  const { data, error } = await supabase
    .from("andi_ediciones")
    .select("id, en, autor, campos, antes, despues, resultado, motivo")
    .eq("andi_user_id", andiUserId)
    .order("id", { ascending: false })
    .limit(MAX_FILAS);
  if (error) throw new Error(`andi_ediciones: ${error.code ?? "error"}`);
  return (data ?? []) as CambioAndi[];
}
