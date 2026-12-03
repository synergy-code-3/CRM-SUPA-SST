import { NextRequest, NextResponse } from "next/server";
import { requerirPermiso } from "@/lib/auth";
import { listarUsuariosAndi } from "@/lib/andi/consultas-usuarios";
import { parsearParamsUsuarios } from "@/lib/andi/usuarios-modelo";

const SIN_CACHE = { headers: { "Cache-Control": "no-store" } };

export async function GET(req: NextRequest) {
  const permiso = await requerirPermiso("verAndi");
  if (!permiso.ok) return permiso.respuesta;

  try {
    const lista = await listarUsuariosAndi(parsearParamsUsuarios(req.nextUrl.searchParams));
    return NextResponse.json(lista, SIN_CACHE);
  } catch (err) {
    console.error("[andi] listar usuarios", err);
    return NextResponse.json({ error: "No se pudo consultar ANDI" }, { status: 502 });
  }
}
