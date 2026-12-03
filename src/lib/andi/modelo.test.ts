import { describe, expect, it } from "vitest";
import { estadoClub, etiquetaProveedor, formatearMonto, mercadoDeCompra, parsearParamsLista, totalesPorMoneda, type PagoAndi } from "./modelo";

const AHORA = new Date("2026-12-02T12:00:00Z");

describe("estadoClub", () => {
  it("activo con vencimiento futuro", () => {
    expect(estadoClub("ACTIVE", new Date("2027-01-01"), AHORA)).toEqual({ clave: "activo", etiqueta: "Activo" });
  });
  it("activo sin vencimiento (vitalicio)", () => {
    expect(estadoClub("ACTIVE", null, AHORA).clave).toBe("activo");
  });
  it("activo con vencimiento pasado se considera vencido", () => {
    expect(estadoClub("ACTIVE", new Date("2026-11-01"), AHORA).clave).toBe("vencido");
  });
  it("sin membresía", () => {
    expect(estadoClub("NONE", null, AHORA)).toEqual({ clave: "sin", etiqueta: "Sin Club" });
  });
  it("cancelado y pausado conservan su etiqueta", () => {
    expect(estadoClub("CANCELED", new Date("2027-01-01"), AHORA).etiqueta).toBe("Cancelado");
    expect(estadoClub("PAUSED", null, AHORA).etiqueta).toBe("Pausado");
    expect(estadoClub("PAST_DUE", null, AHORA).etiqueta).toBe("Pago pendiente");
  });
});

describe("formatearMonto", () => {
  it("convierte centavos a moneda", () => {
    expect(formatearMonto(599700, "mxn")).toContain("5,997.00");
  });
  it("devuelve guion si no hay monto", () => {
    expect(formatearMonto(null, "mxn")).toBe("—");
  });
});

describe("etiquetaProveedor", () => {
  it("traduce proveedores conocidos y deja pasar los desconocidos", () => {
    expect(etiquetaProveedor("STRIPE_MX")).toBe("Stripe México");
    expect(etiquetaProveedor("OTRO")).toBe("OTRO");
    expect(etiquetaProveedor(null)).toBe("—");
  });
});

describe("parsearParamsLista", () => {
  const vacio = { q: "", club: "todos", fuente: "todos", compras: "todos", planes: [], desde: "", hasta: "", venceAntes: "", pagina: 1, tamano: 100 };
  it("usa valores por defecto", () => {
    expect(parsearParamsLista(new URLSearchParams())).toEqual(vacio);
  });
  it("sanea página, tamaño y filtros inválidos", () => {
    const p = parsearParamsLista(new URLSearchParams("q=%20ana%20&club=hack&fuente=x&compras=y&pagina=-4&tamano=9999"));
    expect(p).toEqual({ ...vacio, q: "ana" });
  });
  it("acepta filtros válidos, planes y fechas", () => {
    const p = parsearParamsLista(new URLSearchParams("club=otro&fuente=APPLE&compras=con&planes=Anual,Mensual&desde=2026-01-02&hasta=2026-12-31&venceAntes=2027-01-01"));
    expect(p).toMatchObject({ club: "otro", fuente: "APPLE", compras: "con", planes: ["Anual", "Mensual"], desde: "2026-01-02", hasta: "2026-12-31", venceAntes: "2027-01-01" });
  });
  it("descarta fechas inválidas", () => {
    expect(parsearParamsLista(new URLSearchParams("desde=ayer&hasta=2026-13-45")).desde).toBe("");
    expect(parsearParamsLista(new URLSearchParams("hasta=2026-13-45")).hasta).toBe("");
  });
  it("ignora búsquedas de un solo carácter y topa la página", () => {
    const p = parsearParamsLista(new URLSearchParams("q=a&pagina=999999"));
    expect(p.q).toBe("");
    expect(p.pagina).toBe(1000);
  });
  it("recorta búsquedas larguísimas", () => {
    expect(parsearParamsLista(new URLSearchParams(`q=${"a".repeat(500)}`)).q).toHaveLength(80);
  });
});

describe("totalesPorMoneda", () => {
  const base: PagoAndi = {
    id: "1", fecha: null, concepto: "x", proveedor: null, idPago: null, montoCentavos: 1000, moneda: "MXN",
    estado: "PAID", mesesSinIntereses: null, reembolsadoCentavos: 0, origen: "plataforma", esPrueba: false,
  };
  it("suma cobrado y reembolsado por moneda", () => {
    const t = totalesPorMoneda([base, { ...base, id: "2", montoCentavos: 500, reembolsadoCentavos: 500, estado: "REFUNDED" }, { ...base, id: "3", moneda: "USD" }]);
    expect(t).toEqual([{ moneda: "MXN", cobrado: 1500, reembolsado: 500 }, { moneda: "USD", cobrado: 1000, reembolsado: 0 }]);
  });
  it("una fila de reembolso resta y no cuenta como cobro", () => {
    expect(totalesPorMoneda([base, { ...base, id: "2", estado: "REFUND", montoCentavos: 400 }])).toEqual([{ moneda: "MXN", cobrado: 1000, reembolsado: 400 }]);
  });
  it("cuenta como cobradas las compras por reclamar", () => {
    expect(totalesPorMoneda([{ ...base, estado: "PENDING_CLAIM" }])).toEqual([{ moneda: "MXN", cobrado: 1000, reembolsado: 0 }]);
  });
  it("ignora pruebas, fallidos y montos vacíos", () => {
    expect(totalesPorMoneda([{ ...base, esPrueba: true }, { ...base, id: "2", estado: "FAILED" }, { ...base, id: "3", montoCentavos: null }])).toEqual([]);
  });
});

describe("mercadoDeCompra", () => {
  it("usa el mercado de la compra", () => {
    expect(mercadoDeCompra("US", "usd")).toBe("USA");
    expect(mercadoDeCompra("MX", "mxn")).toBe("MXN");
  });

  it("si la compra no trae mercado, lo deduce de la moneda", () => {
    expect(mercadoDeCompra(null, "USD")).toBe("USA");
    expect(mercadoDeCompra(null, "mxn")).toBe("MXN");
  });

  it("el mercado manda sobre la moneda", () => {
    expect(mercadoDeCompra("US", null)).toBe("USA");
  });

  it("null sin compra o con una moneda que no es de ninguno de los dos mercados", () => {
    expect(mercadoDeCompra(null, null)).toBeNull();
    expect(mercadoDeCompra(null, "cop")).toBeNull();
  });
});
