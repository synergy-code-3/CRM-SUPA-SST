// Une lo que ANDI y Axis guardan con los distintos correos que ha tenido una misma cuenta de ANDI.
import { correosDeOtrasCuentas, cuentaAndiBasica, obtenerClienteAndi, pagosPorCorreosAnteriores } from "@/lib/andi/consultas";
import { correosAnterioresDe, cuentaQueUsabaCorreo } from "@/lib/andi/correos-anteriores";
import type { DetalleClienteAndi } from "@/lib/andi/modelo";

export async function detalleConCorreosAnteriores(id: string): Promise<DetalleClienteAndi | null> {
  const detalle = await obtenerClienteAndi(id);
  if (!detalle) return null;
  const anteriores = await correosAnterioresDe(id, detalle.cliente.email, correosDeOtrasCuentas);
  if (anteriores.length === 0) return { ...detalle, cliente: { ...detalle.cliente, correosAnteriores: [] } };
  const extra = await pagosPorCorreosAnteriores(id, anteriores);
  const pagos = [...detalle.pagos, ...extra].sort((a, b) => (b.fecha ?? "").localeCompare(a.fecha ?? ""));
  return { ...detalle, cliente: { ...detalle.cliente, correosAnteriores: anteriores.map((a) => a.email) }, pagos };
}

// Cuenta de ANDI de un correo: la que lo usa hoy o, si ya no lo usa nadie, la que lo tuvo antes.
export async function cuentaDeCorreo(email: string): Promise<{ id: string; actual: string | null; esAnterior: boolean } | null> {
  const hoy = await cuentaAndiBasica({ email });
  if (hoy) return { id: hoy.id, actual: hoy.email, esAnterior: false };
  const id = await cuentaQueUsabaCorreo(email);
  if (!id) return null;
  const cuenta = await cuentaAndiBasica({ id });
  return cuenta ? { id: cuenta.id, actual: cuenta.email, esAnterior: true } : null;
}

// Los otros correos de la misma cuenta (actual y anteriores), sin el que se pidió. Si algo falla, ninguno:
// la consulta a Axis sigue con el correo pedido.
export async function otrosCorreosDeLaCuenta(email: string): Promise<string[]> {
  const pedido = email.trim().toLowerCase();
  try {
    const cuenta = await cuentaDeCorreo(pedido);
    if (!cuenta) return [];
    const anteriores = await correosAnterioresDe(cuenta.id, cuenta.actual, correosDeOtrasCuentas);
    return [...new Set([cuenta.actual, ...anteriores.map((a) => a.email)].filter((c): c is string => !!c && c !== pedido))];
  } catch (err) {
    console.error("[andi] otros correos de la cuenta", err instanceof Error ? err.name : "error");
    return [];
  }
}
