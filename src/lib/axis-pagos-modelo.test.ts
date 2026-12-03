import { describe, expect, it } from "vitest";
import { avisosCoherencia, fechaPrimeraCompraAndi, accesoSegunAxis, esMembresiaClub, categoriaCompra, correosDeContacto, fechaPrimeraCompra, filaACompra, veredictoPago, esRegistroManual, mercadoDeCliente, senalesUsa, montoDeCompra, totalesPorMoneda, etiquetaPlataformaAxis, etiquetaEstadoAxis, type CompraAxis, type FichaContactoAxis, type MembresiaAxis } from "./axis-pagos-modelo";
import type { AccesoAndi } from "./andi/modelo";

const compra = (parcial: Partial<CompraAxis>): CompraAxis => ({
  producto: "Club Sinergético 12 meses",
  plataforma: "hotmart",
  descuentoCents: null,
  codigoDescuento: null,
  referencia: null,
  estado: "succeeded",
  montoCents: 599700,
  cobradoCents: null,
  precioPublicoCents: null,
  cuentaCobro: null,
  moneda: "MXN",
  fecha: "2026-01-10T00:00:00.000Z",
  ...parcial,
});

describe("filaACompra", () => {
  it("convierte los bigint que pg entrega como texto a número", () => {
    const r = filaACompra({
      product_name: "Club", source_system: "custom-stripe", status: "succeeded",
      amount_cents: "599700", charged_amount_cents: "500000", currency: "MXN",
      discount_cents: "99700", discount_code: "PROMO", source_session_id: "HP123", precio_publico_cents: "599700", cuenta_cobro: "sinergeticos-llc-us",
      purchased_at: new Date("2026-01-10T12:00:00Z"),
    });
    expect(r.montoCents).toBe(599700);
    expect(r.cobradoCents).toBe(500000);
    expect(r.descuentoCents).toBe(99700);
    expect(r.precioPublicoCents).toBe(599700);
    expect(r.cuentaCobro).toBe("sinergeticos-llc-us");
    expect(r.codigoDescuento).toBe("PROMO");
    expect(r.referencia).toBe("HP123");
    expect(r.fecha).toBe("2026-01-10T12:00:00.000Z");
  });

  it("deja null el monto cobrado cuando Axis no lo llenó", () => {
    const r = filaACompra({
      product_name: null, source_system: "hotmart", status: "succeeded",
      amount_cents: 100, charged_amount_cents: null, currency: null, purchased_at: "2026-01-10T12:00:00Z",
      discount_cents: null, discount_code: null, source_session_id: null, precio_publico_cents: null, cuenta_cobro: null,
    });
    expect(r.cobradoCents).toBeNull();
    expect(r.producto).toBeNull();
  });
});

describe("veredictoPago", () => {
  it("confirma el pago aunque charged_amount_cents venga vacío", () => {
    expect(veredictoPago([compra({ cobradoCents: null })]).nivel).toBe("confirmado");
  });

  it("no toma como pago confirmado un registro de la hoja del Club", () => {
    expect(veredictoPago([compra({ plataforma: "club-sheet" })]).nivel).toBe("manual");
  });

  it("prefiere el pago de plataforma sobre el registro manual", () => {
    const v = veredictoPago([compra({ plataforma: "club-sheet" }), compra({ plataforma: "kajabi" })]);
    expect(v.nivel).toBe("confirmado");
  });

  it("marca reembolso o contracargo cuando no queda un pago vigente", () => {
    expect(veredictoPago([compra({ estado: "refunded" })]).nivel).toBe("devuelto");
    expect(veredictoPago([compra({ estado: "chargeback" })]).nivel).toBe("devuelto");
  });

  it("ignora compras duplicadas y fallidas", () => {
    expect(veredictoPago([compra({ estado: "duplicada" }), compra({ estado: "failed" })]).nivel).toBe("sin_pago");
  });

  it("sin compras no hay pago", () => {
    expect(veredictoPago([]).nivel).toBe("sin_pago");
  });
});

describe("etiquetas", () => {
  it("traduce lo conocido y deja pasar lo desconocido", () => {
    expect(etiquetaPlataformaAxis("custom-stripe")).toBe("Stripe");
    expect(etiquetaPlataformaAxis("otra")).toBe("otra");
    expect(etiquetaEstadoAxis("refunded")).toBe("Reembolsado");
    expect(etiquetaEstadoAxis("raro")).toBe("raro");
  });
});

describe("fechaPrimeraCompra", () => {
  it("devuelve la fecha más antigua sin importar el orden", () => {
    const r = fechaPrimeraCompra([compra({ fecha: "2026-10-30T20:39:15.000Z" }), compra({ fecha: "2026-01-05T10:00:00.000Z" })]);
    expect(r).toBe("2026-01-05T10:00:00.000Z");
  });

  it("es null sin compras", () => {
    expect(fechaPrimeraCompra([])).toBeNull();
  });
});

describe("correosDeContacto", () => {
  it("pone el principal primero y quita repetidos", () => {
    expect(correosDeContacto("Karla@A.com", ["karlaeyes@hotmail.com", "karla@a.com"])).toEqual(["karla@a.com", "karlaeyes@hotmail.com"]);
  });
});

describe("categoriaCompra", () => {
  it("reconoce el Club y Sistema ANDI como ANDI", () => {
    for (const p of ["CLUB SINERGETICO GENERAL MÉXICO", "Club Sinergético 3 meses", "CLUB SINERGÉTICO MX JS | 1 AÑO", "Sistema ANDI · 3 meses · 1 boleto general Synergy"]) {
      expect(categoriaCompra(p)).toBe("andi");
    }
  });

  it("separa los apartados del Club o de ANDI como anticipo", () => {
    for (const p of ["APARTADO CLUB SINERGETICO SEED MX JS", "Sistema ANDI · apartado de $1,000 · congela el precio 30 días", "Apartado Club Sinergético $1000"]) {
      expect(categoriaCompra(p)).toBe("apartado");
    }
  });

  it("deja como otro lo que no es ANDI: eventos, VIP, MBA, certificación", () => {
    for (const p of ["ACCESO VIP SEED JS", "SYNERGY MBA APARTADO", "Certificación Legendar IA", "APARTADO BLACK ACCESS SYNERGY ULIMITED MX 2026", null]) {
      expect(categoriaCompra(p)).toBe("otro");
    }
  });
});

describe("veredictoPago centrado en ANDI", () => {
  const andi = (parcial: Partial<CompraAxis> = {}) => compra({ producto: "Club Sinergético 3 meses", ...parcial });

  it("no da por pagado ANDI si solo pagó un evento", () => {
    expect(veredictoPago([compra({ producto: "ACCESO VIP SEED JS" })]).nivel).toBe("otros");
  });

  it("un apartado no es pago completo", () => {
    expect(veredictoPago([compra({ producto: "APARTADO CLUB SINERGETICO SEED MX JS" })]).nivel).toBe("apartado");
  });

  it("el pago de ANDI gana sobre apartado y otros productos", () => {
    const v = veredictoPago([compra({ producto: "ACCESO VIP SEED" }), compra({ producto: "APARTADO CLUB SINERGETICO SEED MX JS" }), andi()]);
    expect(v.nivel).toBe("confirmado");
  });

  it("el reembolso de otro producto no cuenta como devuelto de ANDI", () => {
    expect(veredictoPago([compra({ producto: "ACCESO VIP SEED", estado: "refunded" })]).nivel).toBe("sin_pago");
  });

  it("reembolso del Club sí es devuelto", () => {
    expect(veredictoPago([andi({ estado: "refunded" })]).nivel).toBe("devuelto");
  });
});

const membresia = (parcial: Partial<MembresiaAxis> = {}): MembresiaAxis => ({
  fuente: "club-sheet",
  tabla: "club_members",
  cohorte: "Registro Club",
  tipo: "3M | HOTMART",
  estado: "activa",
  inicio: "2026-10-30",
  vencimiento: "2027-01-30",
  finAcceso: "2027-10-30",
  ...parcial,
});

describe("esMembresiaClub", () => {
  it("no toma MAS, MBA ni BGI de Skool como Club", () => {
    for (const tabla of ["mas", "mba", "bgi"]) expect(esMembresiaClub(membresia({ fuente: "skool-sheet", tabla }))).toBe(false);
  });

  it("sí toma las hojas del Club, la ticketera y las cohortes de Skool del Club", () => {
    expect(esMembresiaClub(membresia())).toBe(true);
    expect(esMembresiaClub(membresia({ fuente: "synergyticket" }))).toBe(true);
    expect(esMembresiaClub(membresia({ fuente: "skool-sheet", tabla: "presenciales" }))).toBe(true);
  });
});

describe("accesoSegunAxis (misma regla que ANDI)", () => {
  const hoy = "2026-12-02";

  it("toma el fin de acceso más reciente de las membresías no revocadas", () => {
    const r = accesoSegunAxis([membresia({ finAcceso: "2027-01-01" }), membresia({ finAcceso: "2028-05-27" })], hoy);
    expect(r).toMatchObject({ nivel: "vigente", finAcceso: "2028-05-27" });
  });

  it("vence cuando el fin de acceso ya pasó", () => {
    expect(accesoSegunAxis([membresia({ finAcceso: "2026-12-01" })], hoy).nivel).toBe("vencido");
  });

  it("el último día todavía cuenta como vigente", () => {
    expect(accesoSegunAxis([membresia({ finAcceso: "2026-12-02" })], hoy).nivel).toBe("vigente");
  });

  it("ignora las revocadas, pero las distingue de no tener membresía", () => {
    expect(accesoSegunAxis([membresia({ estado: "revocada", finAcceso: "2028-01-01" })], hoy).nivel).toBe("revocado");
    expect(accesoSegunAxis([], hoy).nivel).toBe("sin_membresia");
  });

  it("una revocada no le quita la vigente que tenga en otra fila", () => {
    const r = accesoSegunAxis([membresia({ estado: "revocada", finAcceso: "2028-01-01" }), membresia({ finAcceso: "2027-03-01" })], hoy);
    expect(r).toMatchObject({ nivel: "vigente", finAcceso: "2027-03-01" });
  });

  it("MAS, MBA y BGI no dan acceso al Club", () => {
    expect(accesoSegunAxis([membresia({ fuente: "skool-sheet", tabla: "mba", finAcceso: "2028-01-01" })], hoy).nivel).toBe("sin_membresia");
  });

  it("sin fin de acceso no se puede decir que esté vigente", () => {
    expect(accesoSegunAxis([membresia({ finAcceso: null })], hoy).nivel).toBe("sin_membresia");
  });
});

describe("fechaPrimeraCompraAndi", () => {
  it("ignora compras que no son de ANDI / Club", () => {
    const r = fechaPrimeraCompraAndi([
      compra({ producto: "Certificación Legendar IA", fecha: "2026-10-06T00:00:00.000Z" }),
      compra({ producto: "Sistema ANDI · 3 meses", fecha: "2026-11-12T00:00:00.000Z" }),
    ]);
    expect(r).toBe("2026-11-12T00:00:00.000Z");
  });

  it("es null si no hay compras de ANDI / Club", () => {
    expect(fechaPrimeraCompraAndi([compra({ producto: "ACCESO VIP SEED" })])).toBeNull();
  });
});

describe("avisosCoherencia", () => {
  const ahora = new Date("2026-12-02T12:00:00Z");
  const acceso = (parcial: Partial<AccesoAndi> = {}): AccesoAndi => ({
    programa: "Comunidad Club Sinergético", estado: "ACTIVE", desde: "2026-11-30T00:00:00.000Z",
    hasta: "2027-11-30T00:00:00.000Z", origen: "ADMIN", esPrueba: false, motivo: null, ...parcial,
  });
  const sistemaAndi = (parcial: Partial<CompraAxis> = {}) => compra({ producto: "Sistema ANDI · 3 meses · 1 boleto", plataforma: "custom-stripe", ...parcial });

  it("no avisa nada cuando pagó y el acceso coincide con el plan", () => {
    const hasta = "2027-03-01T00:00:00.000Z";
    expect(avisosCoherencia([sistemaAndi()], [acceso({ desde: "2026-12-01T00:00:00.000Z", hasta })], ahora)).toEqual([]);
  });

  it("avisa cuando el acceso otorgado es mucho más largo que el plan comprado", () => {
    const r = avisosCoherencia([sistemaAndi()], [acceso()], ahora);
    expect(r).toHaveLength(1);
    expect(r[0]).toContain("3 meses");
    expect(r[0]).toContain("12");
  });

  it("avisa cuando pagó y no tiene cuenta en ANDI", () => {
    expect(avisosCoherencia([sistemaAndi()], null, ahora)[0]).toContain("no tiene cuenta");
  });

  it("avisa cuando pagó y su acceso en ANDI ya no está activo", () => {
    const r = avisosCoherencia([sistemaAndi()], [acceso({ estado: "REVOKED" })], ahora);
    expect(r[0]).toContain("no está activo");
  });

  it("avisa cuando tiene acceso sin pago de ANDI / Club confirmado en Axis", () => {
    const r = avisosCoherencia([compra({ producto: "ACCESO VIP SEED" })], [acceso()], ahora);
    expect(r[0]).toContain("sin un pago");
  });

  it("no cuenta como acceso activo el de prueba ni el ya vencido", () => {
    const r = avisosCoherencia([], [acceso({ esPrueba: true }), acceso({ hasta: "2026-01-01T00:00:00.000Z" })], ahora);
    expect(r).toEqual([]);
  });

  it("sin compras de ANDI y sin cuenta no hay nada que avisar", () => {
    expect(avisosCoherencia([], null, ahora)).toEqual([]);
  });
});

describe("registros manuales de la boletera", () => {
  const boletera = (parcial: Partial<CompraAxis> = {}) => compra({ plataforma: "synergyticket", referencia: "synergyticket:club:abc", ...parcial });

  it("el alta manual de la boletera no es un cobro", () => {
    expect(esRegistroManual(boletera())).toBe(true);
    expect(esRegistroManual(compra({ plataforma: "club-sheet" }))).toBe(true);
    expect(esRegistroManual(compra({ plataforma: "hotmart" }))).toBe(false);
    expect(esRegistroManual(compra({ plataforma: "synergyticket", referencia: "pi_123" }))).toBe(false);
  });

  it("veredicto manual y no confirmado cuando solo está en la boletera", () => {
    expect(veredictoPago([boletera()]).nivel).toBe("manual");
  });

  it("no cuenta la boletera como pago real al cruzar con ANDI", () => {
    const acceso: AccesoAndi = { programa: "Club", estado: "ACTIVE", desde: "2026-01-01T00:00:00.000Z", hasta: null, origen: "ADMIN", esPrueba: false, motivo: null };
    const r = avisosCoherencia([boletera()], [acceso], new Date("2026-06-01T00:00:00.000Z"));
    expect(r[0]).toContain("sin un pago");
  });
});

describe("categoriaCompra: parciales, liquidaciones y variantes de nombre", () => {
  it("seguimiento, restante e inscripción inicial son pagos parciales", () => {
    for (const p of [
      "Club Sinergético | USA |  SEGUIMIENTO $1499 USD", "Club Sinergético 50% SEGUIMIENTO USD",
      "Club Sinergético | USA |  INSCRIPCION INICIAL 499 USD SEED USA JS", "Restante ClubSinergetico MX",
      "Restante Membresia Skool - 3 Meses", "SEGUIMIENTO CLUB USA | 3 MESES SKOOL",
    ]) expect(categoriaCompra(p)).toBe("parcial");
  });

  it("liquidar el Club con apartado es el pago final, no un anticipo", () => {
    expect(categoriaCompra("Liquidar Club Sinergético con apartado de $200")).toBe("andi");
  });

  it("reconoce nombres sin espacio, con typo o de Skool", () => {
    for (const p of ["CLUB COMPLETO MX | 3 MESES SKOOL", "ClubSinergetico MX", "Certificación Legendaria Club Singergetico"]) {
      expect(categoriaCompra(p)).toBe("andi");
    }
  });

  it("sigue dejando fuera eventos y certificaciones sin Club", () => {
    for (const p of ["RESTANTE DE PAGO PRESENCIAL 1199", "Seguimiento MAS", "Liquidación Acceso Black"]) {
      expect(categoriaCompra(p)).toBe("otro");
    }
  });
});

describe("veredictoPago con pagos parciales", () => {
  it("solo parciales: ni confirmado ni apartado", () => {
    expect(veredictoPago([compra({ producto: "Seguimiento Club Sinergético $3,997 MXN" })]).nivel).toBe("parcial");
  });

  it("un pago completo gana sobre los parciales", () => {
    const v = veredictoPago([compra({ producto: "Seguimiento Club Sinergético $3,997 MXN" }), compra({ producto: "Club Sinergético 3 meses" })]);
    expect(v.nivel).toBe("confirmado");
  });
});

describe("montoDeCompra", () => {
  it("prefiere lo cobrado", () => {
    expect(montoDeCompra(compra({ cobradoCents: 500000 }))).toEqual({ cents: 500000, tipo: "cobrado" });
  });

  it("en Hotmart MXN usa el precio público y no el neto", () => {
    expect(montoDeCompra(compra({ montoCents: 516983, precioPublicoCents: 599700 }))).toEqual({ cents: 599700, tipo: "precio público" });
  });

  it("marca el neto de Hotmart MXN cuando no hay precio público", () => {
    expect(montoDeCompra(compra({ montoCents: 516983 })).tipo).toBe("neto");
  });

  it("el registro manual es precio de lista", () => {
    expect(montoDeCompra(compra({ plataforma: "club-sheet" })).tipo).toBe("precio de lista");
  });

  it("sin ningún monto devuelve null", () => {
    expect(montoDeCompra(compra({ montoCents: null }))).toEqual({ cents: null, tipo: "precio" });
  });
});

describe("totalesPorMoneda", () => {
  it("suma por separado cada moneda y solo cobros reales vigentes de ANDI", () => {
    const r = totalesPorMoneda([
      compra({ montoCents: 100000, moneda: "MXN" }),
      compra({ montoCents: 50000, moneda: "mxn", producto: "APARTADO CLUB SINERGETICO SEED MX JS" }),
      compra({ montoCents: 80000, moneda: "USD", plataforma: "kajabi" }),
      compra({ montoCents: 999999, plataforma: "club-sheet" }),
      compra({ montoCents: 777777, estado: "refunded" }),
      compra({ montoCents: 555555, producto: "ACCESO VIP SEED" }),
    ]);
    expect(r).toEqual([{ moneda: "MXN", cents: 150000 }, { moneda: "USD", cents: 80000 }]);
  });

  it("vacío sin cobros reales", () => {
    expect(totalesPorMoneda([compra({ plataforma: "club-sheet" })])).toEqual([]);
  });
});

describe("senalesUsa", () => {
  const ficha = (parcial: Partial<FichaContactoAxis> = {}): FichaContactoAxis => ({ pais: null, telefono: null, cuentaGhl: null, ...parcial });

  it("sin señales no es de USA", () => {
    expect(senalesUsa([ficha({ pais: "México", telefono: "+5215512345678" })], [compra({})])).toEqual([]);
  });

  it("lo detecta por el país, el teléfono +1 o la cuenta GHL de la ficha", () => {
    expect(senalesUsa([ficha({ pais: "Estados Unidos" })], [])).toEqual(["País: Estados Unidos"]);
    expect(senalesUsa([ficha({ telefono: "+19565551234" })], [])).toEqual(["Teléfono con lada +1"]);
    expect(senalesUsa([ficha({ cuentaGhl: "usa" })], [])).toEqual(["Cuenta GHL de USA"]);
  });

  it("lo detecta por la cuenta de cobro de Stripe de USA o por el nombre del producto", () => {
    expect(senalesUsa([], [compra({ plataforma: "custom-stripe", cuentaCobro: "sinergeticos-llc-us" })])).toEqual(["Cobro en la cuenta de Stripe de USA"]);
    expect(senalesUsa([], [compra({ producto: "Sistema ANDI · 3 meses · USA precio normal $799 USD" })])).toEqual(["Producto de USA"]);
    expect(senalesUsa([], [compra({ producto: "Club Sinergético | USA |  SEGUIMIENTO $1499 USD" })])).toEqual(["Producto de USA"]);
  });

  it("junta las señales de varias fichas sin repetir", () => {
    const r = senalesUsa([ficha({ pais: "Estados Unidos" }), ficha({ pais: "estados unidos", cuentaGhl: "usa" })], []);
    expect(r).toEqual(["País: Estados Unidos", "Cuenta GHL de USA"]);
  });

  it("no confunde USA con otras palabras ni lada +1x de otros países", () => {
    expect(senalesUsa([ficha({ pais: "Mexico", telefono: "+52155" })], [compra({ producto: "Club Sinergético MUSA" })])).toEqual([]);
  });
});

describe("mercadoDeCliente", () => {
  const ficha = (parcial: Partial<FichaContactoAxis> = {}): FichaContactoAxis => ({ pais: null, telefono: null, cuentaGhl: null, ...parcial });

  it("USA si hay alguna señal de USA, aunque también haya compras en pesos", () => {
    expect(mercadoDeCliente([ficha({ pais: "Estados Unidos" })], [compra({ moneda: "MXN" })])).toBe("USA");
  });

  it("MXN por país, lada +52 o cuenta GHL de México", () => {
    expect(mercadoDeCliente([ficha({ pais: "México" })], [])).toBe("MXN");
    expect(mercadoDeCliente([ficha({ telefono: "+5215512345678" })], [])).toBe("MXN");
    expect(mercadoDeCliente([ficha({ cuentaGhl: "mexico" })], [])).toBe("MXN");
  });

  it("MXN si pagó en pesos con un cobro real y no hay otra señal", () => {
    expect(mercadoDeCliente([ficha()], [compra({ moneda: "mxn" })])).toBe("MXN");
  });

  it("no toma el precio de lista de un registro manual como señal", () => {
    expect(mercadoDeCliente([ficha()], [compra({ plataforma: "club-sheet", moneda: "MXN" })])).toBeNull();
  });

  it("null cuando no se puede saber (otro país o sin datos)", () => {
    expect(mercadoDeCliente([ficha({ pais: "Colombia", telefono: "+57300" })], [compra({ moneda: "COP" })])).toBeNull();
    expect(mercadoDeCliente([], [])).toBeNull();
  });
});
