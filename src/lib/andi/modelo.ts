// Tipos y reglas puras de la sección ANDI (sin I/O: lo usan la API y el navegador).

export type ClaveEstadoClub = "activo" | "vencido" | "sin" | "otro";
export type FiltroClub = "todos" | "activo" | "vencido" | "sin" | "otro";
export type FiltroFuente = "todos" | "ADMIN" | "CHECKOUT" | "APPLE" | "GOOGLE";
export type FiltroCompras = "todos" | "con" | "sin";

const FILTROS_CLUB: readonly FiltroClub[] = ["todos", "activo", "vencido", "sin", "otro"];
const FILTROS_FUENTE: readonly FiltroFuente[] = ["todos", "ADMIN", "CHECKOUT", "APPLE", "GOOGLE"];
const FILTROS_COMPRAS: readonly FiltroCompras[] = ["todos", "con", "sin"];
const FECHA_ISO = /^\d{4}-\d{2}-\d{2}$/;
const PLANES_MAX = 20;
const TAMANO_DEFECTO = 100;
const TAMANO_MAX = 100;
const LARGO_MAX_BUSQUEDA = 80;
const LARGO_MIN_BUSQUEDA = 2;
const PAGINA_MAX = 1000;

export function estadoClub(
  status: string,
  venceEl: Date | null,
  ahora: Date,
): { clave: ClaveEstadoClub; etiqueta: string } {
  if (status === "ACTIVE") {
    return venceEl && venceEl < ahora
      ? { clave: "vencido", etiqueta: "Vencido" }
      : { clave: "activo", etiqueta: "Activo" };
  }
  if (status === "NONE") return { clave: "sin", etiqueta: "Sin Club" };
  const etiquetas: Record<string, string> = { CANCELED: "Cancelado", PAUSED: "Pausado", PAST_DUE: "Pago pendiente" };
  return { clave: "otro", etiqueta: etiquetas[status] ?? status };
}

export function formatearMonto(centavos: number | null, moneda: string | null): string {
  if (centavos == null) return "—";
  return new Intl.NumberFormat("es-MX", { style: "currency", currency: (moneda ?? "mxn").toUpperCase() }).format(centavos / 100);
}

const PROVEEDORES: Record<string, string> = {
  STRIPE_MX: "Stripe México",
  STRIPE_MX_MSI: "Stripe México (meses)",
  STRIPE_US: "Stripe Estados Unidos",
  HOTMART: "Hotmart",
  WHOP: "Whop",
  MERCADOPAGO: "Mercado Pago",
  CHECKOUT: "Pago en la plataforma",
  WEB_CHECKOUT: "Checkout web",
  PAYMENT_LINK: "Link de pago",
  MANUAL: "Manual",
  IMPORT: "Importado",
  IAP: "App (Apple/Google)",
  APPLE: "Apple",
  GOOGLE: "Google Play",
  ADMIN: "Manual (admin)",
};

export function etiquetaProveedor(proveedor: string | null): string {
  if (!proveedor) return "—";
  return PROVEEDORES[proveedor] ?? proveedor;
}

export type ParamsLista = {
  q: string;
  club: FiltroClub;
  fuente: FiltroFuente;
  compras: FiltroCompras;
  planes: string[];
  desde: string;
  hasta: string;
  venceAntes: string;
  pagina: number;
  tamano: number;
};

function elegir<T extends string>(valor: string | null, validos: readonly T[], porDefecto: T): T {
  return validos.includes(valor as T) ? (valor as T) : porDefecto;
}

function fechaValida(valor: string | null): string {
  return valor && FECHA_ISO.test(valor) && !Number.isNaN(Date.parse(valor)) ? valor : "";
}

export function parsearParamsLista(params: URLSearchParams): ParamsLista {
  const pagina = Number.parseInt(params.get("pagina") ?? "", 10);
  const tamano = Number.parseInt(params.get("tamano") ?? "", 10);
  const q = (params.get("q") ?? "").trim().slice(0, LARGO_MAX_BUSQUEDA);
  const planes = (params.get("planes") ?? "")
    .split(",")
    .map((p) => p.trim().slice(0, LARGO_MAX_BUSQUEDA))
    .filter(Boolean)
    .slice(0, PLANES_MAX);
  return {
    q: q.length >= LARGO_MIN_BUSQUEDA ? q : "",
    club: elegir(params.get("club"), FILTROS_CLUB, "todos"),
    fuente: elegir(params.get("fuente"), FILTROS_FUENTE, "todos"),
    compras: elegir(params.get("compras"), FILTROS_COMPRAS, "todos"),
    planes,
    desde: fechaValida(params.get("desde")),
    hasta: fechaValida(params.get("hasta")),
    venceAntes: fechaValida(params.get("venceAntes")),
    pagina: Number.isFinite(pagina) && pagina > 0 ? Math.min(pagina, PAGINA_MAX) : 1,
    tamano: Number.isFinite(tamano) && tamano > 0 ? Math.min(tamano, TAMANO_MAX) : TAMANO_DEFECTO,
  };
}

export type ClienteAndiFila = {
  id: string;
  nombre: string | null;
  email: string | null;
  telefono: string | null;
  membresiaEstado: string;
  membresiaVence: string | null;
  producto: string | null;
  creadoEn: string;
  compras: number;
  // Mercado de su compra más reciente en ANDI; null = no ha comprado en ANDI.
  mercado: MercadoAndi | null;
};

export type MercadoAndi = "USA" | "MXN";

// Mercado en el que compró en ANDI: el de la compra, y si no lo trae, el de su moneda.
export function mercadoDeCompra(market: string | null, currency: string | null): MercadoAndi | null {
  const clave = market ?? ({ usd: "US", mxn: "MX" } as Record<string, string>)[(currency ?? "").toLowerCase()] ?? null;
  if (clave === "US") return "USA";
  return clave === "MX" ? "MXN" : null;
}

export type PagoAndi = {
  id: string;
  fecha: string | null;
  concepto: string;
  proveedor: string | null;
  idPago: string | null;
  montoCentavos: number | null;
  moneda: string | null;
  estado: string;
  mesesSinIntereses: number | null;
  reembolsadoCentavos: number;
  origen: "plataforma" | "externo";
  esPrueba: boolean;
  // Pago del proveedor hecho con un correo anterior de la cuenta que ANDI ya no enlaza a ella.
  correoAnterior?: string;
  // Pagado con el correo anterior DESPUÉS de cambiarlo: revisar que sea de esta persona.
  posteriorAlCambio?: boolean;
};

export type AccesoAndi = {
  programa: string;
  estado: string;
  desde: string;
  hasta: string | null;
  origen: string;
  esPrueba: boolean;
  motivo: string | null;
};

export type DetalleClienteAndi = {
  cliente: ClienteAndiFila & { membresiaFuente: string | null; renuevaEl: string | null; esPrueba: boolean; correosAnteriores?: string[] };
  pagos: PagoAndi[];
  accesos: AccesoAndi[];
};

// Cuenta de ANDI encontrada por correo (para "Verificar pago").
export type CuentaAndi = {
  cliente: ClienteAndiFila;
  rol: string;
  esPrueba: boolean;
  membresiaFuente: string | null;
  accesos: AccesoAndi[];
  // El correo consultado ya no es el de la cuenta: fue un correo anterior suyo (cambiado desde el CRM).
  porCorreoAnterior?: boolean;
};

export type ListaClientesAndi = { clientes: ClienteAndiFila[]; total: number; pagina: number; tamano: number };

export function formatearFechaIso(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("es-MX", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "America/Mexico_City" });
}

const ESTADOS_COBRADOS = new Set(["PAID", "PENDING_CLAIM", "UNMATCHED", "SUCCEEDED", "PARTIALLY_REFUNDED", "REFUNDED", "CHARGEBACK", "DISPUTED"]);

/** Total cobrado y reembolsado por moneda (ignora pruebas y cobros que no se completaron). */
export function totalesPorMoneda(pagos: PagoAndi[]): { moneda: string; cobrado: number; reembolsado: number }[] {
  const acumulado = new Map<string, { cobrado: number; reembolsado: number }>();
  for (const p of pagos) {
    if (p.esPrueba || p.montoCentavos == null) continue;
    const esDevolucion = p.estado === "REFUND"; // fila de tipo reembolso: solo resta, no es un cobro
    if (!esDevolucion && !ESTADOS_COBRADOS.has(p.estado)) continue;
    const moneda = p.moneda ?? "MXN";
    const previo = acumulado.get(moneda) ?? { cobrado: 0, reembolsado: 0 };
    acumulado.set(moneda, {
      cobrado: previo.cobrado + (esDevolucion ? 0 : p.montoCentavos),
      reembolsado: previo.reembolsado + (esDevolucion ? p.montoCentavos : p.reembolsadoCentavos),
    });
  }
  return [...acumulado].map(([moneda, t]) => ({ moneda, ...t }));
}
