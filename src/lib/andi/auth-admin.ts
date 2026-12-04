// Admin API de Supabase Auth del proyecto de ANDI (secret key): solo para cambiar el correo de login.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let cliente: SupabaseClient | null = null;

function obtenerCliente(): SupabaseClient {
  if (cliente) return cliente;
  const url = process.env.ANDI_SUPABASE_URL;
  const clave = process.env.ANDI_SUPABASE_SECRET_KEY;
  if (!url || !clave) throw new Error("Faltan ANDI_SUPABASE_URL / ANDI_SUPABASE_SECRET_KEY");
  cliente = createClient(url, clave, { auth: { persistSession: false, autoRefreshToken: false } });
  return cliente;
}

export class CorreoEnUsoError extends Error {}

export async function correoEnAuth(supabaseId: string): Promise<string | null> {
  const { data, error } = await obtenerCliente().auth.admin.getUserById(supabaseId);
  if (error) throw error;
  return data.user?.email?.toLowerCase() ?? null;
}

// email_confirm: true deja el correo confirmado sin pedirle código a la persona.
export async function cambiarCorreoEnAuth(supabaseId: string, email: string): Promise<void> {
  const { error } = await obtenerCliente().auth.admin.updateUserById(supabaseId, { email, email_confirm: true });
  if (!error) return;
  if (error.code === "email_exists" || /already (been )?registered|already exists/i.test(error.message)) {
    throw new CorreoEnUsoError(error.message);
  }
  throw error;
}
