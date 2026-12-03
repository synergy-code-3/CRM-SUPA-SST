import { NextRequest, NextResponse } from "next/server";
import { requerirPermiso } from "@/lib/auth";
import { obtenerClienteAndi } from "@/lib/andi/consultas";

const SIN_CACHE = { headers: { "Cache-Control": "no-store" } };

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const permiso = await requerirPermiso("verAndi");
  if (!permiso.ok) return permiso.respuesta;

  const { id } = await params;
  try {
    const detalle = await obtenerClienteAndi(id);
    if (!detalle) return NextResponse.json({ error: "No encontrado" }, { status: 404 });
    return NextResponse.json(detalle, SIN_CACHE);
  } catch (err) {
    console.error("[andi] detalle cliente", err);
    return NextResponse.json({ error: "No se pudo consultar ANDI" }, { status: 502 });
  }
}
