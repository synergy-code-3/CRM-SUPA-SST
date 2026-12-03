import { NextRequest, NextResponse } from "next/server";
import { requerirPermiso } from "@/lib/auth";
import { listarClientesAndi } from "@/lib/andi/consultas";
import { parsearParamsLista } from "@/lib/andi/modelo";
import { mercadosPorCorreo } from "@/lib/axis-pagos";

const SIN_CACHE = { headers: { "Cache-Control": "no-store" } };

export async function GET(req: NextRequest) {
  const permiso = await requerirPermiso("verAndi");
  if (!permiso.ok) return permiso.respuesta;

  try {
    const lista = await listarClientesAndi(parsearParamsLista(req.nextUrl.searchParams));
    // Si Axis falla, la lista sale igual y solo queda sin etiqueta de mercado.
    const mercados = await mercadosPorCorreo(lista.clientes.flatMap((c) => (c.email ? [c.email] : []))).catch((err) => {
      console.error("[andi] mercado desde Axis", err);
      return new Map<string, "USA" | "MXN">();
    });
    const clientes = lista.clientes.map((c) => ({ ...c, mercado: (c.email && mercados.get(c.email.toLowerCase())) || null }));
    return NextResponse.json({ ...lista, clientes }, SIN_CACHE);
  } catch (err) {
    console.error("[andi] listar clientes", err);
    return NextResponse.json({ error: "No se pudo consultar ANDI" }, { status: 502 });
  }
}
