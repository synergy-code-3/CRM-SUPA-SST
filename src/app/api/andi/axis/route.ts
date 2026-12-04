import { NextRequest, NextResponse } from "next/server";
import { requerirPermiso } from "@/lib/auth";
import { codigoError } from "@/lib/andi/edicion-avisos";
import { AXIS_CORREOS_MAX, obtenerPagosAxis } from "@/lib/axis-pagos";
import { otrosCorreosDeLaCuenta } from "@/lib/andi/detalle";

const EMAIL_VALIDO = /^[^\s@]{1,64}@[^\s@]{1,255}$/;

export async function GET(req: NextRequest) {
  const permiso = await requerirPermiso("verAndi");
  if (!permiso.ok) return permiso.respuesta;

  const email = (req.nextUrl.searchParams.get("email") ?? "").trim().toLowerCase();
  if (!EMAIL_VALIDO.test(email)) return NextResponse.json({ error: "Correo no válido" }, { status: 400 });

  try {
    // Si el correo es de una cuenta de ANDI que cambió de correo, se busca también con sus otros correos.
    const otrosCorreos = (await otrosCorreosDeLaCuenta(email)).slice(0, AXIS_CORREOS_MAX - 1);
    const pagos = await obtenerPagosAxis([email, ...otrosCorreos]);
    return NextResponse.json({ pagos, otrosCorreos }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("[andi] pagos axis", codigoError(err));
    return NextResponse.json({ error: "No se pudo consultar Axis" }, { status: 502 });
  }
}
