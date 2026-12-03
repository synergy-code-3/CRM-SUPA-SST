import { NextRequest, NextResponse } from "next/server";
import { requerirPermiso } from "@/lib/auth";
import { obtenerPagosAxis } from "@/lib/axis-pagos";

const EMAIL_VALIDO = /^[^\s@]{1,64}@[^\s@]{1,255}$/;

export async function GET(req: NextRequest) {
  const permiso = await requerirPermiso("verAndi");
  if (!permiso.ok) return permiso.respuesta;

  const email = (req.nextUrl.searchParams.get("email") ?? "").trim().toLowerCase();
  if (!EMAIL_VALIDO.test(email)) return NextResponse.json({ error: "Correo no válido" }, { status: 400 });

  try {
    const pagos = await obtenerPagosAxis(email);
    return NextResponse.json({ pagos }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("[andi] pagos axis", err);
    return NextResponse.json({ error: "No se pudo consultar Axis" }, { status: 502 });
  }
}
