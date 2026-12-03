import { NextResponse } from "next/server";
import { requerirPermiso } from "@/lib/auth";
import { listarPermisosAndi } from "@/lib/andi/consultas-usuarios";

export async function GET() {
  const permiso = await requerirPermiso("verAndi");
  if (!permiso.ok) return permiso.respuesta;

  try {
    return NextResponse.json({ permisos: await listarPermisosAndi() }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("[andi] listar permisos", err);
    return NextResponse.json({ error: "No se pudo consultar ANDI" }, { status: 502 });
  }
}
