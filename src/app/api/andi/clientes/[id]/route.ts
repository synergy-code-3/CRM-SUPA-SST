import { NextRequest, NextResponse } from "next/server";
import { requerirPermiso } from "@/lib/auth";
import { editarContactoAndi } from "@/lib/andi/edicion";
import { codigoError } from "@/lib/andi/edicion-avisos";
import { detalleConCorreosAnteriores } from "@/lib/andi/detalle";

const SIN_CACHE = { headers: { "Cache-Control": "no-store" } };

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const permiso = await requerirPermiso("verAndi");
  if (!permiso.ok) return permiso.respuesta;

  const { id } = await params;
  try {
    const detalle = await detalleConCorreosAnteriores(id);
    if (!detalle) return NextResponse.json({ error: "No encontrado" }, { status: 404 });
    return NextResponse.json(detalle, SIN_CACHE);
  } catch (err) {
    console.error("[andi] detalle cliente", codigoError(err));
    return NextResponse.json({ error: "No se pudo consultar ANDI" }, { status: 502 });
  }
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const permiso = await requerirPermiso("editarAndi");
  if (!permiso.ok) return permiso.respuesta;

  const cuerpo = await req.json().catch(() => null);
  const { id } = await params;
  try {
    const autor = { id: permiso.usuario.id, nombre: permiso.usuario.nombre };
    const r = await editarContactoAndi(id, cuerpo, autor, cuerpo?.confirmarAvisos === true);
    if (r.estado === "error") return NextResponse.json({ error: r.mensaje }, { status: r.codigo });
    return NextResponse.json(r, SIN_CACHE);
  } catch (err) {
    console.error("[andi] editar cliente", codigoError(err));
    return NextResponse.json({ error: "No se pudo guardar el cambio en ANDI" }, { status: 502 });
  }
}
