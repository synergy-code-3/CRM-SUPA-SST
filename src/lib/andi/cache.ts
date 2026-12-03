// Caché en memoria para las vistas de ANDI. Envuelve crearCacheDeVista (vive
// mientras la pestaña esté abierta, no sobrevive a un refresco completo) y le
// añade una vigencia: dentro de ella el dato se usa sin volver a consultar a
// ANDI; pasada la vigencia se pinta al instante y se refresca en segundo plano.
import { crearCacheDeVista } from "@/lib/cache-vista";

export const VIGENCIA_CACHE_MS = 5 * 60 * 1000;

export type EntradaCacheAndi<T> = { valor: T; fresco: boolean };

export function crearCacheAndi<T>() {
  const base = crearCacheDeVista<{ valor: T; guardadoEn: number }>();
  return {
    obtener(clave: string): EntradaCacheAndi<T> | undefined {
      const entrada = base.obtener(clave);
      if (!entrada) return undefined;
      return { valor: entrada.valor, fresco: Date.now() - entrada.guardadoEn < VIGENCIA_CACHE_MS };
    },
    guardar(clave: string, valor: T): void {
      base.guardar(clave, { valor, guardadoEn: Date.now() });
    },
    limpiar(): void {
      base.limpiar();
    },
  };
}
