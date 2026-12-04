// Reglas puras de "correos anteriores" de una cuenta de ANDI (sin I/O).

export type EdicionCorreo = { en?: unknown; antes: { email?: unknown } | null; despues: { email?: unknown } | null };
export type CorreoAnterior = { email: string; dejadoEn: string | null };

export const limpioCorreo = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim().toLowerCase() : null);

// Las ediciones vienen de la más reciente a la más antigua. Cada correo que la cuenta dejó de usar es un
// correo anterior, salvo el actual y los que tocan a otra persona (excluidos): así nunca se juntan datos ajenos.
export function correosAnteriores(ediciones: readonly EdicionCorreo[], actual: string | null, excluidos: ReadonlySet<string>): CorreoAnterior[] {
  const vigente = limpioCorreo(actual);
  const vistos = new Map<string, CorreoAnterior>();
  for (const e of ediciones) {
    const viejo = limpioCorreo(e.antes?.email);
    if (!viejo || viejo === vigente || excluidos.has(viejo) || vistos.has(viejo)) continue;
    vistos.set(viejo, { email: viejo, dejadoEn: typeof e.en === "string" ? e.en : null });
  }
  return [...vistos.values()];
}

// Un correo anterior pertenece a UNA sola cuenta: si el rastro lo liga a varias, no se atribuye a ninguna.
export function cuentaUnica(ids: readonly unknown[]): string | null {
  const distintos = new Set(ids.filter((i): i is string => typeof i === "string"));
  return distintos.size === 1 ? [...distintos][0] : null;
}
