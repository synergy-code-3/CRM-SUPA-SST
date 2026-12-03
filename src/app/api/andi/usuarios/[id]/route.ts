import { NextRequest, NextResponse } from "next/server";
import { requerirPermiso } from "@/lib/auth";
import { obtenerUsuarioAndi } from "@/lib/andi/consultas-usuarios";

const SIN_CACHE = { headers: { "Cache-Control": "no-store" } };

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const permiso = await requerirPermiso("verAndi");
  if (!permiso.ok) return permiso.respuesta;

  const { id } = await params;
  try {
    const detalle = await obtenerUsuarioAndi(id);
    if (!detalle) return NextResponse.json({ error: "No encontrado" }, { status: 404 });
    return NextResponse.json(detalle, SIN_CACHE);
  } catch (err) {
    console.error("[andi] detalle usuario", err);
    return NextResponse.json({ error: "No se pudo consultar ANDI" }, { status: 502 });
  }
}
