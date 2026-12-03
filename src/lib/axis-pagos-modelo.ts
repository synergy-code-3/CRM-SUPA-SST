import type { AccesoAndi } from "./andi/modelo";

// Reglas puras para decidir si alguien pagó, a partir de las compras de Axis
// (tabla purchases). Sin I/O.
//
// Axis casi nunca llena charged_amount_cents: la señal real es `status`.
// "club-sheet" es el registro migrado de la hoja del Club, no un cobro hecho
// en una plataforma, así que no cuenta como pago confirmado.

export type CompraAxis = {
  producto: string | null;
  plataforma: string;
  estado: string;
  montoCents: number | null;
  cobradoCents: number | null;
  // Precio de la liga en la misma moneda; Hotmart MXN guarda en montoCents el neto con retención (~14% menos).
  precioPublicoCents: number | null;
  // Cuenta de Stripe que cobró (metadata.cuenta_cobro), p. ej. "sinergeticos-llc-us" para USA.
  cuentaCobro: string | null;
  moneda: string | null;
  fecha: string;
  descuentoCents: number | null;
  codigoDescuento: string | null;
  // Id de la transacción en la plataforma de cobro: sirve para pedir un reembolso.
  referencia: string | null;
};

export type FilaCompraAxis = {
  product_name: string | null;
  source_system: string;
  status: string;
  amount_cents: string | number | null;
  charged_amount_cents: string | number | null;
  precio_publico_cents: string | number | null;
  cuenta_cobro: string | null;
  currency: string | null;
  purchased_at: Date | string;
  discount_cents: string | number | null;
  discount_code: string | null;
  source_session_id: string | null;
};

export type CategoriaCompra = "andi" | "apartado" | "parcial" | "otro";

export type NivelPago = "confirmado" | "manual" | "parcial" | "apartado" | "devuelto" | "otros" | "sin_pago";

export type VeredictoPago = { nivel: NivelPago; texto: string };

const PLATAFORMA_MANUAL = "club-sheet";
const ESTADO_PAGADO = "succeeded";
const ESTADOS_DEVUELTOS = ["refunded", "chargeback"];

const PLATAFORMAS: Record<string, string> = {
  "club-sheet": "Hoja del Club (registro manual)",
  kajabi: "Kajabi",
  hotmart: "Hotmart",
  synergyticket: "Synergy Ticket",
  "custom-stripe": "Stripe",
  mercadopago: "Mercado Pago",
};

const ESTADOS: Record<string, string> = {
  succeeded: "Pagado",
  refunded: "Reembolsado",
  chargeback: "Contracargo",
  duplicada: "Duplicada",
  failed: "Fallido",
};

export const etiquetaPlataformaAxis = (plataforma: string): string => PLATAFORMAS[plataforma] ?? plataforma;
export const etiquetaEstadoAxis = (estado: string): string => ESTADOS[estado] ?? estado;

// pg devuelve bigint como texto: sin este paso "5997" + 1 sería "59971".
const aNumero = (valor: string | number | null): number | null => {
  if (valor === null) return null;
  const n = Number(valor);
  return Number.isFinite(n) ? n : null;
};

export function filaACompra(fila: FilaCompraAxis): CompraAxis {
  return {
    producto: fila.product_name,
    plataforma: fila.source_system,
    estado: fila.status,
    montoCents: aNumero(fila.amount_cents),
    cobradoCents: aNumero(fila.charged_amount_cents),
    precioPublicoCents: aNumero(fila.precio_publico_cents),
    cuentaCobro: fila.cuenta_cobro,
    moneda: fila.currency,
    fecha: new Date(fila.purchased_at).toISOString(),
    descuentoCents: aNumero(fila.discount_cents),
    codigoDescuento: fila.discount_code,
    referencia: fila.source_session_id,
  };
}

const ES_APARTADO = /apartado/i;
const ES_PAIS_USA = /estados\s+unidos|united\s+states|^usa$|^eu$/i;
const ES_PRODUCTO_USA = /\busa\b/i;
const CUENTA_COBRO_USA = /-us$/i;
const LADA_USA = "+1";

// Datos de un contacto de Axis que dicen en qué mercado está. Una persona puede tener
// varios contactos sin fusionar (el mismo correo en dos fichas).
export type FichaContactoAxis = { pais: string | null; telefono: string | null; cuentaGhl: string | null };

// Por qué se considera cliente de USA; vacío = no hay señal. Mismo orden que `pais_bucket` de Axis
// (país, lada, cuenta GHL) más lo que dicen sus compras: la cuenta de Stripe de USA y el nombre del producto.
export function senalesUsa(fichas: readonly FichaContactoAxis[], compras: readonly CompraAxis[]): string[] {
  const senales = new Set<string>();
  for (const f of fichas) {
    if (f.pais && ES_PAIS_USA.test(f.pais.trim())) senales.add("País: Estados Unidos");
    if (f.telefono?.startsWith(LADA_USA)) senales.add("Teléfono con lada +1");
    if (f.cuentaGhl?.toLowerCase() === "usa") senales.add("Cuenta GHL de USA");
  }
  if (compras.some((c) => c.cuentaCobro !== null && CUENTA_COBRO_USA.test(c.cuentaCobro))) senales.add("Cobro en la cuenta de Stripe de USA");
  if (compras.some((c) => c.producto !== null && ES_PRODUCTO_USA.test(c.producto))) senales.add("Producto de USA");
  return [...senales];
}

const ES_LIQUIDACION = /liquidar/i;
const ES_PARCIAL = /seguimiento|restante|inscripci[oó]n inicial/i;
// Incluye "ClubSinergetico" sin espacio, el typo "Singergetico" y las membresías Skool del Club.
const ES_CLUB_O_ANDI = /\bandi\b|club\s*(sinerg|singerg)|membres[ií]a\s+skool|club\s+completo|club\s+\S+\s*\|\s*\d+\s*meses\s+skool/i;

// ANDI / Synergy Education vende la membresía del Club: en Axis aparece como
// "Club Sinergético …" o "Sistema ANDI …". Un "apartado" es un anticipo y
// "seguimiento / restante / inscripción inicial" son pagos parciales: ninguno es
// el pago completo. "Liquidar … con apartado" sí es el pago final. Todo lo demás
// (boletos de eventos, VIP, MBA, certificaciones) no cuenta como haber pagado ANDI.
export function categoriaCompra(producto: string | null): CategoriaCompra {
  if (!producto || !ES_CLUB_O_ANDI.test(producto)) return "otro";
  if (ES_LIQUIDACION.test(producto)) return "andi";
  if (ES_PARCIAL.test(producto)) return "parcial";
  return ES_APARTADO.test(producto) ? "apartado" : "andi";
}

// La boletera no cobra: sus altas de Club (id "synergyticket:club…") son registros a mano,
// igual que la hoja del Club. Un cobro real de Synergy Ticket trae otro id.
const PREFIJO_ALTA_BOLETERA = "synergyticket:club";

export const esRegistroManual = (c: CompraAxis): boolean =>
  c.plataforma === PLATAFORMA_MANUAL || (c.plataforma === "synergyticket" && (c.referencia ?? "").startsWith(PREFIJO_ALTA_BOLETERA));

export type TipoMonto = "cobrado" | "precio de lista" | "precio público" | "neto" | "precio";

// Qué monto mostrar y de qué clase es: en Axis casi nunca viene lo cobrado, y el resto
// puede ser precio de lista (registro manual), neto de retención (Hotmart MXN) o precio.
export function montoDeCompra(c: CompraAxis): { cents: number | null; tipo: TipoMonto } {
  if (c.cobradoCents !== null) return { cents: c.cobradoCents, tipo: "cobrado" };
  if (esRegistroManual(c)) return { cents: c.montoCents, tipo: "precio de lista" };
  if (c.precioPublicoCents !== null) return { cents: c.precioPublicoCents, tipo: "precio público" };
  if (c.montoCents === null) return { cents: null, tipo: "precio" };
  const esNeto = c.plataforma === "hotmart" && c.moneda?.toLowerCase() === "mxn";
  return { cents: c.montoCents, tipo: esNeto ? "neto" : "precio" };
}

export type TotalMoneda = { moneda: string; cents: number };

// Suma por moneda (nunca mezcladas: Hotmart trae COP, CLP, PEN…) de lo realmente cobrado
// por ANDI / Club: sin registros manuales, devueltos ni compras de otros productos.
export function totalesPorMoneda(compras: readonly CompraAxis[]): TotalMoneda[] {
  const totales = new Map<string, number>();
  for (const c of compras) {
    const { cents } = montoDeCompra(c);
    if (c.estado !== ESTADO_PAGADO || esRegistroManual(c) || categoriaCompra(c.producto) === "otro" || cents === null) continue;
    const moneda = (c.moneda ?? "MXN").toUpperCase();
    totales.set(moneda, (totales.get(moneda) ?? 0) + cents);
  }
  return [...totales].map(([moneda, cents]) => ({ moneda, cents }));
}

export function veredictoPago(compras: readonly CompraAxis[]): VeredictoPago {
  const deCategoria = (categoria: CategoriaCompra) => compras.filter((c) => categoriaCompra(c.producto) === categoria);
  const andiPagadas = deCategoria("andi").filter((c) => c.estado === ESTADO_PAGADO);
  const reales = andiPagadas.filter((c) => !esRegistroManual(c));
  if (reales.length > 0) {
    return { nivel: "confirmado", texto: `Pagó ANDI / Club: ${reales.length} compra(s) confirmada(s)` };
  }
  if (andiPagadas.length > 0) {
    return { nivel: "manual", texto: "Solo aparece en la hoja del Club (registro manual); no hay cobro de una plataforma" };
  }
  if (deCategoria("parcial").some((c) => c.estado === ESTADO_PAGADO && !esRegistroManual(c))) {
    return { nivel: "parcial", texto: "Solo tiene pagos parciales (inscripción, seguimiento o restante); no hay un pago completo de ANDI / Club identificado" };
  }
  if (deCategoria("apartado").some((c) => c.estado === ESTADO_PAGADO)) {
    return { nivel: "apartado", texto: "Solo tiene un apartado (anticipo); no hay pago completo de ANDI / Club" };
  }
  const relevantes = [...deCategoria("andi"), ...deCategoria("parcial"), ...deCategoria("apartado")];
  if (relevantes.some((c) => ESTADOS_DEVUELTOS.includes(c.estado))) {
    return { nivel: "devuelto", texto: "Tuvo un pago de ANDI / Club, pero fue reembolsado o contracargado" };
  }
  if (compras.some((c) => c.estado === ESTADO_PAGADO)) {
    return { nivel: "otros", texto: "Tiene pagos en Axis, pero de otros productos (eventos, VIP, etc.); ninguno es de ANDI / Club" };
  }
  return { nivel: "sin_pago", texto: "Sin pagos de ANDI / Club registrados en Axis" };
}

// Fecha de la compra más antigua; null si no hay compras.
export function fechaPrimeraCompra(compras: readonly CompraAxis[]): string | null {
  if (compras.length === 0) return null;
  return compras.reduce((min, c) => (c.fecha < min ? c.fecha : min), compras[0].fecha);
}

// Correo principal primero y sin repetidos, en minúsculas.
export function correosDeContacto(principal: string, conocidos: readonly string[]): string[] {
  return [...new Set([principal, ...conocidos].map((c) => c.trim().toLowerCase()).filter(Boolean))];
}

export type MercadoCliente = "USA" | "MXN";

const ES_PAIS_MEXICO = /m[eé]xico/i;
const LADA_MEXICO = "+52";

// Mercado en que se le vende: USA si hay cualquier señal de USA; MXN por país, lada, cuenta GHL
// o un cobro real en pesos; null si no se puede saber (otro país o sin datos).
export function mercadoDeCliente(fichas: readonly FichaContactoAxis[], compras: readonly CompraAxis[]): MercadoCliente | null {
  if (senalesUsa(fichas, compras).length > 0) return "USA";
  const porFicha = fichas.some(
    (f) => (f.pais !== null && ES_PAIS_MEXICO.test(f.pais)) || f.telefono?.startsWith(LADA_MEXICO) || f.cuentaGhl?.toLowerCase() === "mexico",
  );
  const pagoEnPesos = compras.some((c) => c.estado === ESTADO_PAGADO && !esRegistroManual(c) && c.moneda?.toLowerCase() === "mxn");
  return porFicha || pagoEnPesos ? "MXN" : null;
}

// Membresías del Club en Axis (tabla memberships). Axis la arma sobre todo con
// las hojas del Club y de Skool; fin_acceso es el año de Club (inscripción +
// 12 meses) y es lo que ANDI importó para dar acceso.
export type MembresiaAxis = {
  fuente: string;
  tabla: string;
  cohorte: string | null;
  tipo: string | null;
  estado: string;
  inicio: string | null;
  vencimiento: string | null;
  finAcceso: string | null;
};

export type NivelAcceso = "vigente" | "vencido" | "revocado" | "sin_membresia";

export type AccesoAxis = { nivel: NivelAcceso; finAcceso: string | null };

// MAS, MBA y BGI son programas aparte que ANDI deja en Skool/Kajabi.
const TABLAS_OTROS_PROGRAMAS = ["mas", "mba", "bgi"];
const ESTADO_REVOCADA = "revocada";

export const esMembresiaClub = (m: MembresiaAxis): boolean =>
  !(m.fuente === "skool-sheet" && TABLAS_OTROS_PROGRAMAS.includes(m.tabla));

// Misma regla que el importador de ANDI: el fin_acceso más reciente de las
// membresías no revocadas. `hoy` es YYYY-MM-DD; el último día aún cuenta.
export function accesoSegunAxis(membresias: readonly MembresiaAxis[], hoy: string): AccesoAxis {
  const club = membresias.filter(esMembresiaClub);
  const vigentes = club.filter((m) => m.estado !== ESTADO_REVOCADA && m.finAcceso);
  if (vigentes.length === 0) {
    const revocada = club.some((m) => m.estado === ESTADO_REVOCADA);
    return { nivel: revocada ? "revocado" : "sin_membresia", finAcceso: null };
  }
  const finAcceso = vigentes.reduce((max, m) => (m.finAcceso! > max ? m.finAcceso! : max), vigentes[0].finAcceso!);
  return { nivel: finAcceso >= hoy ? "vigente" : "vencido", finAcceso };
}

// Primera compra que de verdad es de ANDI / Club (incluye apartados).
export function fechaPrimeraCompraAndi(compras: readonly CompraAxis[]): string | null {
  return fechaPrimeraCompra(compras.filter((c) => categoriaCompra(c.producto) !== "otro"));
}

const DIAS_POR_MES = 30.44;
const MESES_ANUAL = 12;
const MARGEN_MESES = 1;

// "3 meses" → 3; "1 año" / "anual" → 12; null si el nombre no dice la duración.
function mesesDelPlan(producto: string | null): number | null {
  if (!producto) return null;
  const meses = /(\d+)\s*mes/i.exec(producto);
  if (meses) return Number(meses[1]);
  return /\b1\s*a[ñn]o\b|anual/i.test(producto) ? MESES_ANUAL : null;
}

const estaActivo = (a: AccesoAndi, ahora: Date): boolean =>
  a.estado === "ACTIVE" && !a.esPrueba && (a.hasta === null || new Date(a.hasta) >= ahora);

const mesesDelAcceso = (a: AccesoAndi): number | null =>
  a.hasta ? Math.round((new Date(a.hasta).getTime() - new Date(a.desde).getTime()) / 86_400_000 / DIAS_POR_MES) : null;

// Cruza lo que Axis dice que pagó con lo que ANDI le dio. `accesos` null = no
// tiene cuenta en ANDI. Devuelve avisos para quien revisa; vacío = todo cuadra.
export function avisosCoherencia(compras: readonly CompraAxis[], accesos: readonly AccesoAndi[] | null, ahora: Date): string[] {
  const pagosReales = compras.filter(
    (c) => categoriaCompra(c.producto) === "andi" && c.estado === ESTADO_PAGADO && !esRegistroManual(c),
  );
  const activos = (accesos ?? []).filter((a) => estaActivo(a, ahora));
  const avisos: string[] = [];

  if (pagosReales.length > 0 && accesos === null) avisos.push("Pagó ANDI / Club en Axis, pero no tiene cuenta en ANDI.");
  else if (pagosReales.length > 0 && activos.length === 0) avisos.push("Pagó ANDI / Club en Axis, pero su acceso en ANDI no está activo.");
  if (pagosReales.length === 0 && activos.length > 0) {
    avisos.push("Tiene acceso en ANDI sin un pago de ANDI / Club confirmado en Axis (acceso manual o por otra vía).");
  }
  if (pagosReales.length > 0 && activos.length > 0) {
    const comprados = Math.max(0, ...pagosReales.map((c) => mesesDelPlan(c.producto) ?? 0));
    const otorgados = Math.max(0, ...activos.map((a) => mesesDelAcceso(a) ?? 0));
    if (comprados > 0 && otorgados > 0 && Math.abs(otorgados - comprados) > MARGEN_MESES) {
      avisos.push(`Compró un plan de ${comprados} meses; el acceso otorgado en ANDI es de unos ${otorgados} meses.`);
    }
  }
  return avisos;
}
