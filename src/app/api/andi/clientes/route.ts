import { NextRequest, NextResponse } from "next/server";
import { requerirPermiso } from "@/lib/auth";
import { listarClientesAndi } from "@/lib/andi/consultas";
import { parsearParamsLista } from "@/lib/andi/modelo";

const SIN_CACHE = { headers: { "Cache-Control": "no-store" } };

export async function GET(req: NextRequest) {
  const permiso = await requerirPermiso("verAndi");
  if (!permiso.ok) return permiso.respuesta;

  try {
    const lista = await listarClientesAndi(parsearParamsLista(req.nextUrl.searchParams));
    return NextResponse.json(lista, SIN_CACHE);
  } catch (err) {
    console.error("[andi] listar clientes", err);
    return NextResponse.json({ error: "No se pudo consultar ANDI" }, { status: 502 });
  }
}
