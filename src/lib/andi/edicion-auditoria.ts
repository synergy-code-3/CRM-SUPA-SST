// Rastro de las ediciones de contacto de ANDI, en la base del CRM (guarda datos personales: es a propósito).
// Se abre ANTES de tocar nada (resultado 'pendiente'): si no se puede abrir, la edición no se hace.
// Al terminar se cierra con ok / error / inconsistente. Una fila que quede 'pendiente' es una anomalía a revisar.
import { supabase } from "@/lib/supabase";
import type { CampoContacto, ContactoAndi } from "./edicion-modelo";

export type ResultadoRastro = "ok" | "error" | "inconsistente";

export type AperturaRastro = {
  andiUserId: string;
  autor: { id: string; nombre: string };
  antes: ContactoAndi;
  despues: ContactoAndi;
  campos: CampoContacto[];
  motivo: string | null;
};

export type CierreRastro = { resultado: ResultadoRastro; despues: ContactoAndi; detalle: string | null };

// Correos en minúsculas: así se buscan los correos anteriores (antes->>'email').
const normal = (c: ContactoAndi): ContactoAndi => ({ ...c, email: c.email.trim().toLowerCase() });

export class RastroNoDisponibleError extends Error {}

export async function abrirRastro(a: AperturaRastro): Promise<number> {
  const { data, error } = await supabase
    .from("andi_ediciones")
    .insert({
      andi_user_id: a.andiUserId,
      autor: a.autor.nombre,
      autor_id: a.autor.id,
      campos: a.campos,
      antes: normal(a.antes),
      despues: normal(a.despues),
      resultado: "pendiente",
      motivo: a.motivo,
    })
    .select("id")
    .single();
  if (error || !data) throw new RastroNoDisponibleError(error?.code ?? "sin fila");
  return data.id as number;
}

export async function cerrarRastro(id: number, c: CierreRastro): Promise<void> {
  try {
    const { error } = await supabase
      .from("andi_ediciones")
      .update({ resultado: c.resultado, despues: normal(c.despues), detalle: c.detalle })
      .eq("id", id);
    if (error) console.error("[andi] cierre de rastro", id, error.code ?? "error");
  } catch (err) {
    console.error("[andi] cierre de rastro", id, err instanceof Error ? err.name : "error");
  }
}
