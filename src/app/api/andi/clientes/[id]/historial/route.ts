import { NextRequest, NextResponse } from "next/server";
import { requerirPermiso } from "@/lib/auth";
import { historialDeCambiosAndi } from "@/lib/andi/historial";
import { codigoError } from "@/lib/andi/edicion-avisos";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const permiso = await requerirPermiso("verAndi");
  if (!permiso.ok) return permiso.respuesta;

  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ error: "No encontrado" }, { status: 404 });
  try {
    const cambios = await historialDeCambiosAndi(id);
    return NextResponse.json({ cambios }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("[andi] historial de cambios", codigoError(err));
    return NextResponse.json({ error: "No se pudo leer el historial de cambios" }, { status: 502 });
  }
}
