import { NextRequest, NextResponse } from "next/server";
import { requerirPermiso } from "@/lib/auth";
import { codigoError } from "@/lib/andi/edicion-avisos";
import { buscarCuentaAndiPorEmail } from "@/lib/andi/consultas";
import { cuentaDeCorreo } from "@/lib/andi/detalle";
import type { CuentaAndi } from "@/lib/andi/modelo";

const EMAIL_VALIDO = /^[^\s@]{1,64}@[^\s@]{1,255}$/;

export async function GET(req: NextRequest) {
  const permiso = await requerirPermiso("verAndi");
  if (!permiso.ok) return permiso.respuesta;

  const email = (req.nextUrl.searchParams.get("email") ?? "").trim().toLowerCase();
  if (!EMAIL_VALIDO.test(email)) return NextResponse.json({ error: "Correo no válido" }, { status: 400 });

  try {
    const cuenta = (await buscarCuentaAndiPorEmail(email)) ?? (await cuentaPorCorreoAnterior(email));
    return NextResponse.json({ cuenta }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("[andi] cuenta por correo", codigoError(err));
    return NextResponse.json({ error: "No se pudo consultar ANDI" }, { status: 502 });
  }
}

// Si nadie usa hoy ese correo pero una cuenta lo tuvo antes, se muestra esa cuenta (marcada).
async function cuentaPorCorreoAnterior(email: string): Promise<CuentaAndi | null> {
  const vinculo = await cuentaDeCorreo(email);
  if (!vinculo?.esAnterior || !vinculo.actual) return null;
  const cuenta = await buscarCuentaAndiPorEmail(vinculo.actual);
  return cuenta && cuenta.cliente.id === vinculo.id ? { ...cuenta, porCorreoAnterior: true } : null;
}
