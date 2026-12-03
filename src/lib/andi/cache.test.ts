import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { crearCacheAndi, VIGENCIA_CACHE_MS } from "./cache";

describe("crearCacheAndi", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("devuelve undefined si la clave no existe", () => {
    expect(crearCacheAndi<number>().obtener("x")).toBeUndefined();
  });

  it("devuelve el valor guardado como fresco dentro de la vigencia", () => {
    const c = crearCacheAndi<string>();
    c.guardar("a", "hola");
    vi.advanceTimersByTime(VIGENCIA_CACHE_MS - 1);
    expect(c.obtener("a")).toEqual({ valor: "hola", fresco: true });
  });

  it("marca como no fresco, pero conserva el valor, al pasar la vigencia", () => {
    const c = crearCacheAndi<string>();
    c.guardar("a", "hola");
    vi.advanceTimersByTime(VIGENCIA_CACHE_MS + 1);
    expect(c.obtener("a")).toEqual({ valor: "hola", fresco: false });
  });

  it("guardar de nuevo renueva la vigencia", () => {
    const c = crearCacheAndi<string>();
    c.guardar("a", "uno");
    vi.advanceTimersByTime(VIGENCIA_CACHE_MS + 1);
    c.guardar("a", "dos");
    expect(c.obtener("a")).toEqual({ valor: "dos", fresco: true });
  });

  it("limpiar borra todo", () => {
    const c = crearCacheAndi<string>();
    c.guardar("a", "x");
    c.limpiar();
    expect(c.obtener("a")).toBeUndefined();
  });
});
