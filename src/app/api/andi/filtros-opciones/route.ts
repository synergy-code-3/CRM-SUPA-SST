import { NextResponse } from "next/server";
import { requerirPermiso } from "@/lib/auth";
import { listarPlanesAndi } from "@/lib/andi/consultas";

export async function GET() {
  const permiso = await requerirPermiso("verAndi");
  if (!permiso.ok) return permiso.respuesta;

  try {
    return NextResponse.json({ planes: await listarPlanesAndi() }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("[andi] opciones de filtros", err);
    return NextResponse.json({ error: "No se pudo consultar ANDI" }, { status: 502 });
  }
}
