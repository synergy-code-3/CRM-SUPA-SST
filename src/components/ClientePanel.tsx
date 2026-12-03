"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  X,
  Pencil,
  Save,
  XCircle,
  Send,
  Headset,
  CalendarClock,
  PartyPopper,
  Ticket,
  MessagesSquare,
  PhoneCall,
  Copy,
  Check,
  MessageCircle,
  Phone,
  CalendarDays,
  ShieldCheck,
  Crown,
  Gem,
  User,
  LayoutGrid,
  ClipboardList,
  StickyNote,
  Activity,
  Plus,
  RefreshCw,
  AlertTriangle,
  Trash2,
  IdCard,
  MapPin,
  LogIn,
  Clock,
  Mail,
  PauseCircle,
  PlayCircle,
  Gift,
  Ban,
  ShoppingBag,
  ExternalLink,
  Undo2,
  Award,
  Lock,
  Globe,
} from "lucide-react";
import type { Accesos, Cliente, EventoTimeline, OfertaOtorgada, SolicitudUpgradeMembresia } from "@/lib/types";
import { ESTADOS_MENSAJE_BIENVENIDA_WA } from "@/lib/types";
import { useSesion } from "@/lib/session-context";
import { tienePermiso } from "@/lib/permisos";
import { AccesosSynergy } from "./AccesosSynergy";
import { HojaClienteAcciones } from "./HojaClienteAcciones";
import { Timeline } from "./Timeline";
import { ComboboxBuscador, type OpcionCombobox } from "./ComboboxBuscador";
import type { PerfilKajabi } from "@/lib/kajabi";
import { LOGO_NECESITA_FONDO_SOLIDO, RUTA_LOGO_EVENTO, logoParaCliente } from "@/lib/logo-eventos";
import { estadoApartado50, finAccesoConEtiqueta, formatearFechaSkool } from "@/lib/fechas";
import type { ConvertidoVsl } from "@/lib/vsl-soporte";
import type { HistorialAxis } from "@/lib/axis";

type Tab = "resumen" | "accesos" | "seguimiento" | "notas" | "actividad" | "kajabi" | "vsl";

const TABS: { key: Tab; label: string; icon: typeof User }[] = [
  { key: "resumen", label: "Resumen", icon: LayoutGrid },
  { key: "accesos", label: "Accesos", icon: ShieldCheck },
  { key: "vsl", label: "Historial", icon: ShoppingBag },
  { key: "kajabi", label: "Perfil de Kajabi", icon: IdCard },
  { key: "seguimiento", label: "Seguimiento", icon: ClipboardList },
  { key: "notas", label: "Notas", icon: StickyNote },
  { key: "actividad", label: "Actividad", icon: Activity },
];

type Form = {
  nombre: string;
  // clientes.id (URL del perfil, llave de Kajabi histórica) nunca cambia —
  // esto es la columna "email" separada, editable de verdad. Al guardar con
  // un valor distinto, el back deja el correo viejo en Notas, actualiza el
  // contacto en Kajabi y manda una invitación nueva de Skool — ver
  // actualizarDatosCliente en db.ts.
  email: string;
  telefono: string;
  pais: string;
  ciudad: string;
  notas: string;
  evento: string;
  etiqueta: string;
  fechaEvento: string;
  accesoPlataforma: string;
  tipoMembresia: string;
  vencimientoSkool: string;
  invitacionSkool: string;
  llamada: string;
  notasSoporte: string;
  // Ya no se muestra en el formulario — se manda tal cual para no perder el
  // ancla en clientes MÁS+ (vitalicio, sin "Fin de acceso" editable). Para
  // todos los demás, el campo editable de verdad es finAcceso.
  fechaRenovacion: string;
  // "Fin de acceso" editable (ver finAccesoDeseado en db.ts). Vacío para
  // clientes MÁS+ — esos no tienen fecha que editar.
  finAcceso: string;
};

function isoAFechaInput(iso: string | null): string {
  return iso ? iso.slice(0, 10) : "";
}

function formDeCliente(c: Cliente | null): Form {
  return {
    nombre: c?.nombre ?? "",
    email: c?.email ?? "",
    telefono: c?.telefono ?? "",
    pais: c?.pais ?? "",
    ciudad: c?.ciudad ?? "",
    notas: c?.notas ?? "",
    evento: c?.evento ?? "",
    etiqueta: c?.etiqueta ?? "",
    fechaEvento: c?.fechaEvento ?? "",
    accesoPlataforma: c?.accesoPlataforma ?? "",
    tipoMembresia: c?.tipoMembresia ?? "",
    vencimientoSkool: c?.vencimientoSkool ?? "",
    invitacionSkool: c?.invitacionSkool ?? "",
    llamada: c?.llamada ?? "",
    notasSoporte: c?.notasSoporte ?? "",
    fechaRenovacion: isoAFechaInput(c?.fechaRenovacion ?? null),
    finAcceso: (() => {
      if (!c) return "";
      const info = finAccesoConEtiqueta(c.fechaInscripcion, c.fechaRenovacion, c.etiqueta, c.etiquetaAsignadaEn, c.etiquetasExtra);
      return info.vitalicio || !info.fecha ? "" : isoAFechaInput(info.fecha.toISOString());
    })(),
  };
}

const ACCESO_LABEL: Record<keyof Accesos, string> = {
  general: "General",
  vip: "VIP",
  black: "Black Access",
};

const OPCIONES_MEMBRESIA: OpcionCombobox[] = ["3 Meses", "6 Meses", "12 Meses"].map((m) => ({ valor: m, etiqueta: m }));

const OPCIONES_INVITACION_SKOOL: OpcionCombobox[] = [{ valor: "Invitación enviada", etiqueta: "Invitación enviada" }];

const OPCIONES_LLAMADA: OpcionCombobox[] = [
  { valor: "Si", etiqueta: "Sí" },
  { valor: "No", etiqueta: "No" },
  { valor: "No contesto", etiqueta: "No contestó" },
];

function formatearDireccion(d: PerfilKajabi["direccion"]): string[] {
  if (!d) return [];
  const linea1 = [d.calle1, d.calle2].filter(Boolean).join(", ");
  const linea2 = [d.ciudad, d.estado, d.codigoPostal].filter(Boolean).join(", ");
  return [linea1, linea2, d.pais].filter((l): l is string => !!l);
}

// Axis manda los montos en centavos (igual que Stripe) — 599700 = $5,997.00.
function formatearCentavos(cents: number | null, currency: string | null): string | null {
  if (cents == null) return null;
  const monto = (cents / 100).toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return currency ? `${monto} ${currency.toUpperCase()}` : monto;
}

// Mismo criterio que el resto del panel (finAcceso en Form, el aviso de
// "actualiza Kajabi a mano"): vitalicio para MÁS+, +1 año de bono para
// Black Access, la fecha calculada normal para cualquier otro caso.
function textoFinAcceso(c: Cliente): string {
  const info = finAccesoConEtiqueta(c.fechaInscripcion, c.fechaRenovacion, c.etiqueta, c.etiquetaAsignadaEn, c.etiquetasExtra);
  if (info.vitalicio) return "Vitalicio";
  return info.fecha ? formatearFechaSkool(info.fecha) : "—";
}

function textoAcceso(lista: Accesos[keyof Accesos]): string {
  if (lista.length === 0) return "Sin acceso";
  return lista.map((d) => `${d.cantidad}${d.variante ? ` · ${d.variante}` : ""}`).join(" + ");
}

function diferenciasAccesos(anterior: Accesos, nuevo: Accesos): { nivel: keyof Accesos; de: string; a: string }[] {
  return (Object.keys(nuevo) as (keyof Accesos)[])
    .filter((nivel) => JSON.stringify(anterior[nivel]) !== JSON.stringify(nuevo[nivel]))
    .map((nivel) => ({ nivel, de: textoAcceso(anterior[nivel]), a: textoAcceso(nuevo[nivel]) }));
}

type EstadoKajabi = "cargando" | "activa" | "revocada" | "sin_contacto" | "error";

export function ClientePanel({
  clienteId,
  onClose,
  onClienteActualizado,
  onClienteEliminado,
}: {
  clienteId: string;
  onClose: () => void;
  onClienteActualizado: (cliente: Cliente) => void;
  onClienteEliminado?: (id: string) => void;
}) {
  const { usuario } = useSesion();
  const puedeEditar = !!usuario && tienePermiso(usuario.rol, "editarCliente");
  const puedeEditarAccesos = !!usuario && tienePermiso(usuario.rol, "editarAccesos");
  const puedeAgregarNota = !!usuario && tienePermiso(usuario.rol, "agregarNota");
  const puedeEliminar = !!usuario && tienePermiso(usuario.rol, "eliminarCliente");
  const puedeRenovar = !!usuario && tienePermiso(usuario.rol, "renovarMembresia");
  const puedePausar = !!usuario && tienePermiso(usuario.rol, "pausarMembresia");
  const puedeRevocarAcceso = !!usuario && tienePermiso(usuario.rol, "revocarAccesoCliente");
  const puedeVerActividad = !!usuario && tienePermiso(usuario.rol, "verActividad");
  const [cliente, setCliente] = useState<Cliente | null>(null);
  // Cruce informativo con Certificaciones (roster aparte, ver
  // /api/clientes/[id]) — si este correo también es socio de Legendar-IA.
  const [esMiembroLegendaria, setEsMiembroLegendaria] = useState(false);
  const [eventos, setEventos] = useState<EventoTimeline[]>([]);
  const [cargando, setCargando] = useState(true);
  const [tab, setTab] = useState<Tab>("resumen");
  const [editando, setEditando] = useState(false);
  const [form, setForm] = useState<Form>(formDeCliente(null));
  const [guardando, setGuardando] = useState(false);
  // Snapshot del cliente justo antes del último "Guardar" de la tarjeta de
  // datos — permite deshacer ese guardado con un clic sin tener que volver
  // a escribir todo a mano. Un solo nivel (no es un historial completo):
  // se reemplaza en cada guardado nuevo y se limpia al deshacer.
  const [ultimoCambioDatos, setUltimoCambioDatos] = useState<Cliente | null>(null);
  const [deshaciendo, setDeshaciendo] = useState(false);
  const [editandoAccesos, setEditandoAccesos] = useState(false);
  const [borradorAccesos, setBorradorAccesos] = useState<Accesos | null>(null);
  const [confirmandoAccesos, setConfirmandoAccesos] = useState(false);
  const [guardandoAccesos, setGuardandoAccesos] = useState(false);
  const [liberandoAccesosManual, setLiberandoAccesosManual] = useState(false);
  const [nota, setNota] = useState("");
  const [enviandoNota, setEnviandoNota] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiado, setCopiado] = useState<"email" | "telefono" | null>(null);
  const [tagsCatalogo, setTagsCatalogo] = useState<string[]>([]);
  const [catalogoEventos, setCatalogoEventos] = useState<OpcionCombobox[]>([]);
  const [catalogoEtiquetas, setCatalogoEtiquetas] = useState<OpcionCombobox[]>([]);
  const [guardandoTag, setGuardandoTag] = useState<string | null>(null);
  const [agregandoEtiquetaExtra, setAgregandoEtiquetaExtra] = useState(false);
  const [quitandoEtiquetaExtra, setQuitandoEtiquetaExtra] = useState<string | null>(null);
  const [nuevaEtiquetaExtra, setNuevaEtiquetaExtra] = useState("");
  const [estadoKajabi, setEstadoKajabi] = useState<EstadoKajabi>("cargando");
  const [pasoRenovar, setPasoRenovar] = useState<0 | 1 | 2>(0);
  const [renovando, setRenovando] = useState(false);
  const [pasoRenovacionAnticipada, setPasoRenovacionAnticipada] = useState<0 | 1 | 2>(0);
  const [renovandoAnticipada, setRenovandoAnticipada] = useState(false);
  const [apagandoApartado50, setApagandoApartado50] = useState(false);
  const [pasoActivarOferta, setPasoActivarOferta] = useState<0 | 1 | 2>(0);
  const [activandoOferta, setActivandoOferta] = useState(false);
  const [pasoEliminar, setPasoEliminar] = useState<0 | 1 | 2>(0);
  const [eliminando, setEliminando] = useState(false);
  const [pasoEnviarWa, setPasoEnviarWa] = useState<0 | 1>(0);
  const [enviandoWa, setEnviandoWa] = useState(false);
  const [esperandoConfirmacionWa, setEsperandoConfirmacionWa] = useState(false);
  const [puntosEnviando, setPuntosEnviando] = useState(0);
  const [pasoPausar, setPasoPausar] = useState<0 | 1>(0);
  const [pausando, setPausando] = useState(false);
  const [pasoReanudar, setPasoReanudar] = useState<0 | 1>(0);
  const [reanudando, setReanudando] = useState(false);
  const [pasoRevocarAcceso, setPasoRevocarAcceso] = useState<0 | 1>(0);
  const [revocandoAcceso, setRevocandoAcceso] = useState(false);
  // Reserva de acceso SU27 (congela accesos, ver AccesoBadge/AccesosSynergy
  // más abajo) — vive en un pill del header, sin espacio para el panel de
  // confirmación de 2 pasos que usa Pausar/Reanudar, así que usa
  // window.confirm() en su lugar (mismo criterio que "Rechazar" en
  // Solicitudes).
  const [guardandoSu27, setGuardandoSu27] = useState(false);
  const [quitandoSu27, setQuitandoSu27] = useState(false);
  const [perfilKajabi, setPerfilKajabi] = useState<PerfilKajabi | null>(null);
  const [cargandoPerfilKajabi, setCargandoPerfilKajabi] = useState(false);
  const [errorPerfilKajabi, setErrorPerfilKajabi] = useState<string | null>(null);
  const [intentadoPerfilKajabi, setIntentadoPerfilKajabi] = useState(false);
  const [historicoVsl, setHistoricoVsl] = useState<ConvertidoVsl[] | null>(null);
  const [cargandoHistoricoVsl, setCargandoHistoricoVsl] = useState(false);
  const [errorHistoricoVsl, setErrorHistoricoVsl] = useState<string | null>(null);
  const [intentadoHistoricoVsl, setIntentadoHistoricoVsl] = useState(false);
  // "sin dato" (contacto no encontrado en Axis, 404) vs null (todavía no se
  // intentó consultar) son casos distintos — por eso el estado usa
  // undefined como "no consultado" en vez de reusar null para ambos.
  const [historialAxis, setHistorialAxis] = useState<HistorialAxis | null | undefined>(undefined);
  const [cargandoHistorialAxis, setCargandoHistorialAxis] = useState(false);
  const [errorHistorialAxis, setErrorHistorialAxis] = useState<string | null>(null);
  const [intentadoHistorialAxis, setIntentadoHistorialAxis] = useState(false);
  const puedeOtorgarOferta = !!usuario && tienePermiso(usuario.rol, "otorgarOferta");
  const [ofertasClub, setOfertasClub] = useState<OfertaOtorgada[]>([]);
  const [catalogoOfertasKajabi, setCatalogoOfertasKajabi] = useState<OpcionCombobox[]>([]);
  const [cargandoCatalogoOfertas, setCargandoCatalogoOfertas] = useState(false);
  const [mostrarAgregarOferta, setMostrarAgregarOferta] = useState(false);
  const [ofertaElegida, setOfertaElegida] = useState("");
  const [otorgandoOferta, setOtorgandoOferta] = useState(false);
  const [confirmandoRevocarId, setConfirmandoRevocarId] = useState<string | null>(null);
  const [revocandoOfertaId, setRevocandoOfertaId] = useState<string | null>(null);
  const puedeSolicitarUpgrade = !!usuario && tienePermiso(usuario.rol, "solicitarUpgradeMembresia");
  const [solicitudUpgrade, setSolicitudUpgrade] = useState<
    (SolicitudUpgradeMembresia & { comprobantesUrl: string[] }) | null
  >(null);
  const [mostrarFormUpgrade, setMostrarFormUpgrade] = useState(false);
  const [archivoUpgrade, setArchivoUpgrade] = useState<File | null>(null);
  const [notaUpgrade, setNotaUpgrade] = useState("");
  const [enviandoUpgrade, setEnviandoUpgrade] = useState(false);
  const [errorUpgrade, setErrorUpgrade] = useState<string | null>(null);
  const [resolviendoUpgrade, setResolviendoUpgrade] = useState<"aprobar" | "rechazar" | null>(null);

  const mostrandoEnviandoWa = enviandoWa || esperandoConfirmacionWa;
  useEffect(() => {
    if (!mostrandoEnviandoWa) {
      setPuntosEnviando(0);
      return;
    }
    const intervalo = setInterval(() => setPuntosEnviando((p) => (p + 1) % 4), 400);
    return () => clearInterval(intervalo);
  }, [mostrandoEnviandoWa]);

  useEffect(() => {
    fetch("/api/biblioteca?tipo=tag")
      .then((r) => r.json())
      .then((data) => setTagsCatalogo(data.opciones ?? []))
      .catch(() => setTagsCatalogo([]));
  }, []);

  useEffect(() => {
    fetch("/api/biblioteca?tipo=evento")
      .then((r) => r.json())
      .then((data) => setCatalogoEventos((data.opciones ?? []).map((v: string) => ({ valor: v, etiqueta: v }))))
      .catch(() => setCatalogoEventos([]));
  }, []);

  useEffect(() => {
    fetch("/api/biblioteca?tipo=etiqueta")
      .then((r) => r.json())
      .then((data) => setCatalogoEtiquetas((data.opciones ?? []).map((v: string) => ({ valor: v, etiqueta: v }))))
      .catch(() => setCatalogoEtiquetas([]));
  }, []);

  // Ref (no dep de efecto) para poder llamar la versión más reciente de
  // onClienteActualizado desde el efecto de carga sin que ese efecto se
  // vuelva a disparar cada vez que ClientesPage se re-renderiza (su versión
  // de la función no está memoizada con useCallback).
  const onClienteActualizadoRef = useRef(onClienteActualizado);
  useEffect(() => {
    onClienteActualizadoRef.current = onClienteActualizado;
  }, [onClienteActualizado]);

  const clienteIdRef = useRef(clienteId);
  useEffect(() => {
    clienteIdRef.current = clienteId;
  }, [clienteId]);

  useEffect(() => {
    let cancelado = false;
    setCargando(true);
    setTab("resumen");
    setEstadoKajabi("cargando");
    setPasoRenovar(0);
    setPasoEliminar(0);
    setPasoPausar(0);
    setPasoReanudar(0);
    setPasoRevocarAcceso(0);
    setPasoEnviarWa(0);
    setEsperandoConfirmacionWa(false);
    setPerfilKajabi(null);
    setErrorPerfilKajabi(null);
    setIntentadoPerfilKajabi(false);
    setHistoricoVsl(null);
    setErrorHistoricoVsl(null);
    setIntentadoHistoricoVsl(false);
    setHistorialAxis(undefined);
    setErrorHistorialAxis(null);
    setIntentadoHistorialAxis(false);
    setOfertasClub([]);
    setEsMiembroLegendaria(false);
    setMostrarAgregarOferta(false);
    setOfertaElegida("");
    setConfirmandoRevocarId(null);
    setError(null);
    setUltimoCambioDatos(null);
    setSolicitudUpgrade(null);
    setMostrarFormUpgrade(false);
    setArchivoUpgrade(null);
    setNotaUpgrade("");
    setErrorUpgrade(null);
    Promise.all([
      fetch(`/api/clientes/${encodeURIComponent(clienteId)}`),
      fetch(`/api/clientes/${encodeURIComponent(clienteId)}/eventos`),
      fetch(`/api/clientes/${encodeURIComponent(clienteId)}/ofertas`),
      fetch(`/api/clientes/${encodeURIComponent(clienteId)}/solicitudes-upgrade`),
    ])
      .then(async ([clienteResRaw, eventosResRaw, ofertasResRaw, upgradeResRaw]) => {
        if (cancelado) return;
        if (!clienteResRaw.ok) {
          const data = await clienteResRaw.json().catch(() => ({}));
          throw new Error(data.error ?? "No se pudo cargar el cliente");
        }
        // eventos/ofertas/upgrade son secundarios: si fallan, el panel igual
        // se abre con el cliente (listas vacías) en vez de tumbarse por completo.
        const [clienteRes, eventosRes, ofertasRes, upgradeRes] = await Promise.all([
          clienteResRaw.json(),
          eventosResRaw.ok ? eventosResRaw.json() : Promise.resolve({ eventos: [] }),
          ofertasResRaw.ok ? ofertasResRaw.json() : Promise.resolve({ ofertas: [] }),
          upgradeResRaw.ok ? upgradeResRaw.json() : Promise.resolve({ solicitud: null }),
        ]);
        if (cancelado) return;
        setCliente(clienteRes.cliente);
        setEsMiembroLegendaria(!!clienteRes.esMiembroLegendaria);
        setEventos(eventosRes.eventos ?? []);
        setOfertasClub(ofertasRes.ofertas ?? []);
        setSolicitudUpgrade(upgradeRes.solicitud ?? null);
        setForm(formDeCliente(clienteRes.cliente));
        setCargando(false);
        // La fila de la lista se queda con la foto de cuando se cargó (o de
        // cuando se creó el cliente) — si algo cambió desde entonces en
        // segundo plano (ej. el webhook real de confirmación de WhatsApp),
        // esta es la única forma de que la lista se entere sin recargar toda
        // la página.
        onClienteActualizadoRef.current(clienteRes.cliente);
      })
      .catch((err) => {
        if (cancelado) return;
        setCargando(false);
        setError(err instanceof Error ? err.message : "No se pudo cargar el cliente");
      });
    fetch(`/api/clientes/${encodeURIComponent(clienteId)}/kajabi-estado`)
      .then((r) => r.json())
      .then((data) => {
        if (!cancelado) setEstadoKajabi(data.estado ?? "error");
      })
      .catch(() => {
        if (!cancelado) setEstadoKajabi("error");
      });
    return () => {
      cancelado = true;
    };
  }, [clienteId]);

  useEffect(() => {
    // `intentadoPerfilKajabi` (no `perfilKajabi`) es lo que evita reintentar:
    // si la consulta falla, perfilKajabi se queda en null para siempre, y
    // usar esa variable en la guarda reintentaría en bucle infinito sin
    // llegar nunca a mostrar el error.
    //
    // Importante: `cargandoPerfilKajabi` NO va en las dependencias. Este
    // mismo efecto lo pone en `true` al arrancar, y si estuviera en la
    // lista, ese cambio dispararía la limpieza del efecto (cancelado=true)
    // casi de inmediato — la respuesta real llega después, pero se ignora
    // porque `cancelado` ya quedó en true. Por eso se quedaba en
    // "Consultando…" para siempre aunque la petición sí terminaba con 200.
    if (tab !== "kajabi" || intentadoPerfilKajabi) return;
    let cancelado = false;
    setCargandoPerfilKajabi(true);
    setErrorPerfilKajabi(null);
    fetch(`/api/clientes/${encodeURIComponent(clienteId)}/kajabi-perfil`)
      .then((r) => r.json())
      .then((data) => {
        if (cancelado) return;
        if (data.perfil) setPerfilKajabi(data.perfil);
        else setErrorPerfilKajabi(data.error ?? "No se pudo consultar Kajabi");
      })
      .catch(() => {
        if (!cancelado) setErrorPerfilKajabi("No se pudo consultar Kajabi");
      })
      .finally(() => {
        if (!cancelado) {
          setCargandoPerfilKajabi(false);
          setIntentadoPerfilKajabi(true);
        }
      });
    return () => {
      cancelado = true;
    };
  }, [tab, clienteId, intentadoPerfilKajabi]);

  useEffect(() => {
    if (tab !== "vsl" || intentadoHistoricoVsl) return;
    let cancelado = false;
    setCargandoHistoricoVsl(true);
    setErrorHistoricoVsl(null);
    fetch(`/api/clientes/${encodeURIComponent(clienteId)}/vsl-historico`)
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error ?? "No se pudo consultar el CRM de VSL");
        return data;
      })
      .then((data) => {
        if (!cancelado) setHistoricoVsl(data.historico ?? []);
      })
      .catch((err) => {
        if (!cancelado) setErrorHistoricoVsl(err instanceof Error ? err.message : "No se pudo consultar el CRM de VSL");
      })
      .finally(() => {
        if (!cancelado) {
          setCargandoHistoricoVsl(false);
          setIntentadoHistoricoVsl(true);
        }
      });
    return () => {
      cancelado = true;
    };
  }, [tab, clienteId, intentadoHistoricoVsl]);

  useEffect(() => {
    if (tab !== "vsl" || intentadoHistorialAxis) return;
    let cancelado = false;
    setCargandoHistorialAxis(true);
    setErrorHistorialAxis(null);
    fetch(`/api/clientes/${encodeURIComponent(clienteId)}/axis-historial`)
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error ?? "No se pudo consultar el CRM de Axis");
        return data;
      })
      .then((data) => {
        if (!cancelado) setHistorialAxis(data.historial ?? null);
      })
      .catch((err) => {
        if (!cancelado) setErrorHistorialAxis(err instanceof Error ? err.message : "No se pudo consultar el CRM de Axis");
      })
      .finally(() => {
        if (!cancelado) {
          setCargandoHistorialAxis(false);
          setIntentadoHistorialAxis(true);
        }
      });
    return () => {
      cancelado = true;
    };
  }, [tab, clienteId, intentadoHistorialAxis]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function guardar() {
    if (!cliente || !puedeEditar) return;
    const clienteAntesDeGuardar = cliente;
    setGuardando(true);
    setError(null);
    // form.finAcceso arranca con el valor ya calculado (etiqueta original del
    // cliente), no vacío — si el admin edita solo otro campo (ej. la
    // etiqueta) sin tocar "Fin de acceso", ese valor viejo se reenviaría tal
    // cual y el back lo reinterpretaría con la etiqueta NUEVA, moviendo
    // fecha_renovacion sin que nadie haya pedido eso. Solo se manda como
    // edición real si de verdad cambió contra lo que tenía el cliente antes
    // de entrar a editar.
    const infoFinAccesoOriginal = finAccesoConEtiqueta(
      cliente.fechaInscripcion,
      cliente.fechaRenovacion,
      cliente.etiqueta,
      cliente.etiquetaAsignadaEn,
      cliente.etiquetasExtra
    );
    const finAccesoOriginal =
      infoFinAccesoOriginal.vitalicio || !infoFinAccesoOriginal.fecha
        ? ""
        : isoAFechaInput(infoFinAccesoOriginal.fecha.toISOString());
    const finAccesoFueEditado = form.finAcceso !== finAccesoOriginal;
    const res = await fetch(`/api/clientes/${encodeURIComponent(cliente.id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tipo: "datos", ...form, finAcceso: finAccesoFueEditado ? form.finAcceso : "" }),
    });
    const data = await res.json();
    setGuardando(false);
    if (!res.ok) {
      setError(data.error ?? "No se pudieron guardar los cambios");
      return;
    }
    setCliente(data.cliente);
    onClienteActualizado(data.cliente);
    setEditando(false);
    setUltimoCambioDatos(clienteAntesDeGuardar);
    // Solo cuando la etiqueta se acaba de convertir en Black Access en este
    // guardado — no en cada edición suelta que no tenga nada que ver con
    // esto.
    if (
      clienteAntesDeGuardar.etiqueta?.trim().toLowerCase() !== "black access" &&
      data.cliente.etiqueta?.trim().toLowerCase() === "black access"
    ) {
      avisarActualizarFinAccesoEnKajabi(data.cliente);
    }
    const eventosRes = await fetch(`/api/clientes/${encodeURIComponent(cliente.id)}/eventos`).then((r) =>
      r.json()
    );
    setEventos(eventosRes.eventos ?? []);
  }

  // Deshace el último "Guardar" de la tarjeta de datos, restaurando los
  // valores que tenía el cliente justo antes de ese guardado. Manda
  // finAcceso vacío a propósito: así el back cae siempre al camino de
  // fechaRenovacion cruda (formDeCliente ya la trae exacta del snapshot),
  // en vez de re-derivarla a través de finAccesoDeseado — es la forma más
  // fiel de devolver exactamente lo que había antes, sin importar qué campo
  // haya cambiado el guardado que se está deshaciendo.
  async function deshacerUltimoCambio() {
    if (!cliente || !ultimoCambioDatos || !puedeEditar) return;
    setDeshaciendo(true);
    setError(null);
    const formPrevio = formDeCliente(ultimoCambioDatos);
    const res = await fetch(`/api/clientes/${encodeURIComponent(cliente.id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tipo: "datos", ...formPrevio, finAcceso: "" }),
    });
    const data = await res.json();
    setDeshaciendo(false);
    if (!res.ok) {
      setError(data.error ?? "No se pudo deshacer el cambio");
      return;
    }
    setCliente(data.cliente);
    onClienteActualizado(data.cliente);
    setForm(formDeCliente(data.cliente));
    setUltimoCambioDatos(null);
    const eventosRes = await fetch(`/api/clientes/${encodeURIComponent(cliente.id)}/eventos`).then((r) =>
      r.json()
    );
    setEventos(eventosRes.eventos ?? []);
  }

  function cancelarEdicion() {
    setEditando(false);
    setForm(formDeCliente(cliente));
  }

  function iniciarEdicionAccesos() {
    if (!cliente || !puedeEditarAccesos) return;
    setBorradorAccesos(cliente.accesos);
    setEditandoAccesos(true);
    setConfirmandoAccesos(false);
  }

  function cancelarEdicionAccesos() {
    setEditandoAccesos(false);
    setConfirmandoAccesos(false);
    setBorradorAccesos(null);
  }

  async function confirmarGuardarAccesos() {
    if (!cliente || !borradorAccesos || !puedeEditarAccesos) return;
    setGuardandoAccesos(true);
    setError(null);
    const res = await fetch(`/api/clientes/${encodeURIComponent(cliente.id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tipo: "accesos", accesos: borradorAccesos }),
    });
    const data = await res.json();
    setGuardandoAccesos(false);
    if (!res.ok) {
      setError(data.error ?? "No se pudo actualizar los accesos");
      return;
    }
    setCliente(data.cliente);
    onClienteActualizado(data.cliente);
    cancelarEdicionAccesos();
    const eventosRes = await fetch(`/api/clientes/${encodeURIComponent(cliente.id)}/eventos`).then((r) =>
      r.json()
    );
    setEventos(eventosRes.eventos ?? []);
  }

  async function confirmarLiberarAccesosManual() {
    if (!cliente || !puedeEditarAccesos) return;
    if (!window.confirm("Esto va a recalcular los accesos automáticamente, reemplazando la corrección manual. ¿Confirmas?")) {
      return;
    }
    setLiberandoAccesosManual(true);
    setError(null);
    const res = await fetch(`/api/clientes/${encodeURIComponent(cliente.id)}/liberar-accesos-manual`, {
      method: "POST",
    });
    const data = await res.json();
    setLiberandoAccesosManual(false);
    if (!res.ok) {
      setError(data.error ?? "No se pudo liberar los accesos");
      return;
    }
    setCliente(data.cliente);
    onClienteActualizado(data.cliente);
    const eventosRes = await fetch(`/api/clientes/${encodeURIComponent(cliente.id)}/eventos`).then((r) =>
      r.json()
    );
    setEventos(eventosRes.eventos ?? []);
  }

  async function confirmarRenovar() {
    if (!cliente || !puedeRenovar) return;
    if (pasoRenovar < 2) {
      setPasoRenovar((p) => (p + 1) as 0 | 1 | 2);
      return;
    }
    setRenovando(true);
    setError(null);
    const res = await fetch(`/api/clientes/${encodeURIComponent(cliente.id)}/renovar`, {
      method: "POST",
    });
    const data = await res.json();
    setRenovando(false);
    setPasoRenovar(0);
    if (!res.ok) {
      setError(data.error ?? "No se pudo renovar la membresía");
      return;
    }
    const avisos: string[] = [];
    if (data.avisoKajabi) avisos.push(`Kajabi: ${data.avisoKajabi}`);
    if (data.avisoSkool) avisos.push(`Skool: ${data.avisoSkool}`);
    if (avisos.length) {
      window.alert(`La membresía se renovó en el CRM, pero hubo problemas:\n\n${avisos.join("\n")}`);
    }
    setCliente(data.cliente);
    setForm(formDeCliente(data.cliente));
    onClienteActualizado(data.cliente);
    setEstadoKajabi(data.avisoKajabi ? "revocada" : "activa");
    avisarActualizarFinAccesoEnKajabi(data.cliente);
    const eventosRes = await fetch(`/api/clientes/${encodeURIComponent(cliente.id)}/eventos`).then((r) =>
      r.json()
    );
    setEventos(eventosRes.eventos ?? []);
  }

  // Para "Registrar renovación anticipada" — el cliente ya pagó, pero la
  // oferta sigue activa en Kajabi (ver el aviso arriba del botón): a
  // diferencia de confirmarRenovar(), esto NUNCA toca Kajabi, solo el fin de
  // acceso, la suma de accesos por país (ver registrarRenovacionAnticipadaSinTocarKajabi
  // en db.ts) y el reenvío de la invitación de Skool.
  async function confirmarRenovacionAnticipada() {
    if (!cliente || !puedeRenovar) return;
    if (pasoRenovacionAnticipada < 2) {
      setPasoRenovacionAnticipada((p) => (p + 1) as 0 | 1 | 2);
      return;
    }
    setRenovandoAnticipada(true);
    setError(null);
    const res = await fetch(`/api/clientes/${encodeURIComponent(cliente.id)}/renovacion-anticipada`, {
      method: "POST",
    });
    const data = await res.json();
    setRenovandoAnticipada(false);
    setPasoRenovacionAnticipada(0);
    if (!res.ok) {
      setError(data.error ?? "No se pudo registrar la renovación anticipada");
      return;
    }
    if (data.avisoSkool) {
      window.alert(`Se registró la renovación en el CRM, pero hubo un problema con Skool:\n\n${data.avisoSkool}`);
    }
    setCliente(data.cliente);
    setForm(formDeCliente(data.cliente));
    onClienteActualizado(data.cliente);
    avisarActualizarFinAccesoEnKajabi(data.cliente);
    const eventosRes = await fetch(`/api/clientes/${encodeURIComponent(cliente.id)}/eventos`).then((r) =>
      r.json()
    );
    setEventos(eventosRes.eventos ?? []);
  }

  // "Apagar el temporizador" de Apartado 50% — el cliente ya liquidó el
  // otro 50%, se cancela la cuenta regresiva de 30 días sin tocar el acceso.
  async function apagarApartado50() {
    if (!cliente) return;
    setApagandoApartado50(true);
    setError(null);
    const res = await fetch(`/api/clientes/${encodeURIComponent(cliente.id)}/apagar-apartado50`, {
      method: "POST",
    });
    const data = await res.json();
    setApagandoApartado50(false);
    if (!res.ok) {
      setError(data.error ?? "No se pudo apagar el temporizador");
      return;
    }
    setCliente(data.cliente);
    setForm(formDeCliente(data.cliente));
    onClienteActualizado(data.cliente);
  }

  // "Solicitar upgrade a 12 meses" — para quien no puede editar el cliente
  // directo (el botón solo se muestra en ese caso, ver el render). Requiere
  // comprobante de pago, igual que la Solicitud de alta.
  async function enviarSolicitudUpgrade() {
    if (!cliente || !archivoUpgrade) return;
    setEnviandoUpgrade(true);
    setErrorUpgrade(null);
    const body = new FormData();
    body.append("comprobantes", archivoUpgrade);
    if (notaUpgrade.trim()) body.set("notas", notaUpgrade.trim());
    const res = await fetch(`/api/clientes/${encodeURIComponent(cliente.id)}/solicitudes-upgrade`, {
      method: "POST",
      body,
    });
    const data = await res.json();
    setEnviandoUpgrade(false);
    if (!res.ok) {
      setErrorUpgrade(data.error ?? "No se pudo enviar la solicitud");
      return;
    }
    setMostrarFormUpgrade(false);
    setArchivoUpgrade(null);
    setNotaUpgrade("");
    // No tenemos aquí la URL firmada del comprobante recién subido — no hace
    // falta: en este punto quien lo ve es quien mismo lo acaba de solicitar,
    // ya sabe qué adjuntó. El admin la ve completa al recargar/entrar él.
    setSolicitudUpgrade({ ...data.solicitud, comprobantesUrl: [] });
  }

  async function resolverUpgrade(accion: "aprobar" | "rechazar") {
    if (!cliente || !solicitudUpgrade) return;
    if (accion === "rechazar" && !window.confirm("¿Rechazar esta solicitud de upgrade?")) return;
    setResolviendoUpgrade(accion);
    setErrorUpgrade(null);
    const res = await fetch(`/api/solicitudes-upgrade/${solicitudUpgrade.id}/${accion}`, { method: "POST" });
    const data = await res.json();
    setResolviendoUpgrade(null);
    if (!res.ok) {
      setErrorUpgrade(data.error ?? "No se pudo resolver la solicitud");
      return;
    }
    setSolicitudUpgrade(null);
    if (accion === "aprobar" && data.cliente) {
      setCliente(data.cliente);
      setForm(formDeCliente(data.cliente));
      onClienteActualizado(data.cliente);
    }
  }

  // Bloque de "Solicitar upgrade a 12 meses" / tarjeta de revisión del
  // admin — reutilizado en la tarjeta "Accesos y Membresías" (resumen, como
  // botón) y en "Seguimiento y soporte" (como enlace de texto), para no
  // duplicar esta lógica en dos lados.
  function bloqueUpgrade({ comoBoton = false }: { comoBoton?: boolean } = {}) {
    if (!cliente) return null;
    const membresiaActual = cliente.tipoMembresia?.trim().toLowerCase();
    const esUpgradeable = membresiaActual === "3 meses" || membresiaActual === "6 meses";

    if (solicitudUpgrade?.estado === "pendiente") {
      return (
        <div className="rounded-lg border border-warning/30 bg-warning/10 p-3">
          <p className="mb-1 text-xs font-medium text-foreground">
            Upgrade a 12 Meses solicitado por {solicitudUpgrade.solicitadoPorNombre}
          </p>
          {solicitudUpgrade.notas && <p className="mb-2 text-xs text-muted">Nota: {solicitudUpgrade.notas}</p>}
          {solicitudUpgrade.comprobantesUrl.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-2">
              {solicitudUpgrade.comprobantesUrl.map((url, i) => (
                <a
                  key={url}
                  href={url}
                  target="_blank"
                  rel="noreferrer"
                  className="ease-spring text-xs font-medium text-primary underline transition hover:text-primary-deep"
                >
                  Ver comprobante{solicitudUpgrade.comprobantesUrl.length > 1 ? ` ${i + 1}` : ""}
                </a>
              ))}
            </div>
          )}
          {puedeEditar ? (
            <div className="flex gap-2">
              <button
                onClick={() => resolverUpgrade("rechazar")}
                disabled={!!resolviendoUpgrade}
                className="ease-spring rounded-lg border border-silver px-3 py-1.5 text-xs font-medium text-muted transition hover:text-foreground disabled:opacity-50"
              >
                {resolviendoUpgrade === "rechazar" ? "Rechazando…" : "Rechazar"}
              </button>
              <button
                onClick={() => resolverUpgrade("aprobar")}
                disabled={!!resolviendoUpgrade}
                className="ease-spring rounded-lg brand-plate px-3 py-1.5 text-xs font-medium text-white transition disabled:opacity-50"
              >
                {resolviendoUpgrade === "aprobar" ? "Aprobando…" : "Aceptar upgrade"}
              </button>
            </div>
          ) : (
            <p className="text-xs text-muted">Pendiente de revisión.</p>
          )}
        </div>
      );
    }

    if (!puedeEditar && puedeSolicitarUpgrade && esUpgradeable) {
      // El formulario en sí es una ventana emergente (SolicitarUpgradeModal,
      // más abajo) — mientras está abierta no hace falta repetir el botón
      // aquí.
      if (mostrarFormUpgrade) return null;
      return comoBoton ? (
        <button
          onClick={() => setMostrarFormUpgrade(true)}
          className="ease-spring w-full rounded-lg border border-primary/30 bg-primary-dim px-3 py-2 text-xs font-medium text-primary transition hover:bg-primary/15"
        >
          Solicitar upgrade a 12 meses
        </button>
      ) : (
        <button
          onClick={() => setMostrarFormUpgrade(true)}
          className="ease-spring text-xs font-medium text-primary transition hover:text-primary-deep"
        >
          Solicitar upgrade a 12 meses
        </button>
      );
    }

    return null;
  }

  // Mismo flujo que confirmarRenovar, pero para "Activar oferta" — la
  // persona pagó de nuevo sin que se trate como renovación (sin etiqueta,
  // boletos calculados por su evento, no por la regla fija de país).
  async function confirmarActivarOferta() {
    if (!cliente || !puedeRenovar) return;
    if (pasoActivarOferta < 2) {
      setPasoActivarOferta((p) => (p + 1) as 0 | 1 | 2);
      return;
    }
    setActivandoOferta(true);
    setError(null);
    const res = await fetch(`/api/clientes/${encodeURIComponent(cliente.id)}/activar-oferta`, {
      method: "POST",
    });
    const data = await res.json();
    setActivandoOferta(false);
    setPasoActivarOferta(0);
    if (!res.ok) {
      setError(data.error ?? "No se pudo activar la oferta");
      return;
    }
    const avisos: string[] = [];
    if (data.avisoKajabi) avisos.push(`Kajabi: ${data.avisoKajabi}`);
    if (data.avisoSkool) avisos.push(`Skool: ${data.avisoSkool}`);
    if (avisos.length) {
      window.alert(`Se le dio acceso en el CRM, pero hubo problemas:\n\n${avisos.join("\n")}`);
    }
    setCliente(data.cliente);
    setForm(formDeCliente(data.cliente));
    onClienteActualizado(data.cliente);
    setEstadoKajabi(data.avisoKajabi ? "revocada" : "activa");
    avisarActualizarFinAccesoEnKajabi(data.cliente);
    const eventosRes = await fetch(`/api/clientes/${encodeURIComponent(cliente.id)}/eventos`).then((r) =>
      r.json()
    );
    setEventos(eventosRes.eventos ?? []);
  }

  async function confirmarPausar() {
    if (!cliente || !puedePausar) return;
    if (pasoPausar < 1) {
      setPasoPausar(1);
      return;
    }
    setPausando(true);
    setError(null);
    const res = await fetch(`/api/clientes/${encodeURIComponent(cliente.id)}/pausar`, {
      method: "POST",
    });
    const data = await res.json();
    setPausando(false);
    setPasoPausar(0);
    if (!res.ok) {
      setError(data.error ?? "No se pudo pausar la membresía");
      return;
    }
    if (data.avisoKajabi) {
      window.alert(`La membresía se pausó en el CRM, pero no se pudo revocar en Kajabi: ${data.avisoKajabi}`);
    }
    setCliente(data.cliente);
    onClienteActualizado(data.cliente);
    setEstadoKajabi("revocada");
    const eventosRes = await fetch(`/api/clientes/${encodeURIComponent(cliente.id)}/eventos`).then((r) =>
      r.json()
    );
    setEventos(eventosRes.eventos ?? []);
  }

  async function confirmarReanudar() {
    if (!cliente || !puedePausar) return;
    if (pasoReanudar < 1) {
      setPasoReanudar(1);
      return;
    }
    setReanudando(true);
    setError(null);
    const res = await fetch(`/api/clientes/${encodeURIComponent(cliente.id)}/reanudar`, {
      method: "POST",
    });
    const data = await res.json();
    setReanudando(false);
    setPasoReanudar(0);
    if (!res.ok) {
      setError(data.error ?? "No se pudo reanudar la membresía");
      return;
    }
    setCliente(data.cliente);
    setForm(formDeCliente(data.cliente));
    onClienteActualizado(data.cliente);
    if (data.avisoKajabi) {
      window.alert(`No se pudo otorgar el acceso en Kajabi al reanudar: ${data.avisoKajabi}`);
    } else {
      setEstadoKajabi("activa");
      window.alert(
        `Recuerda cambiar la fecha de vencimiento en Kajabi a: ${new Date(data.fechaCalculada).toLocaleDateString("es-MX")} (le quedaban ${data.diasRestantes} días cuando se pausó).`
      );
    }
    const eventosRes = await fetch(`/api/clientes/${encodeURIComponent(cliente.id)}/eventos`).then((r) =>
      r.json()
    );
    setEventos(eventosRes.eventos ?? []);
  }

  async function confirmarGuardarSu27() {
    if (!cliente || !puedeEditarAccesos) return;
    if (
      !window.confirm(
        "¿Guardar el acceso de este cliente para Synergy Unlimited 2027? Esto congela sus accesos (no se van a poder editar ni recalcular solos) hasta que se lo quites."
      )
    ) {
      return;
    }
    setGuardandoSu27(true);
    setError(null);
    const res = await fetch(`/api/clientes/${encodeURIComponent(cliente.id)}/guardar-su27`, { method: "POST" });
    const data = await res.json();
    setGuardandoSu27(false);
    if (!res.ok) {
      setError(data.error ?? "No se pudo guardar el acceso para SU27");
      return;
    }
    setCliente(data.cliente);
    onClienteActualizado(data.cliente);
    const eventosRes = await fetch(`/api/clientes/${encodeURIComponent(cliente.id)}/eventos`).then((r) => r.json());
    setEventos(eventosRes.eventos ?? []);
  }

  async function confirmarQuitarSu27() {
    if (!cliente || !puedeEditarAccesos) return;
    if (!window.confirm("¿Quitar la reserva de SU27? Sus accesos vuelven a poder editarse y recalcularse solos.")) {
      return;
    }
    setQuitandoSu27(true);
    setError(null);
    const res = await fetch(`/api/clientes/${encodeURIComponent(cliente.id)}/quitar-su27`, { method: "POST" });
    const data = await res.json();
    setQuitandoSu27(false);
    if (!res.ok) {
      setError(data.error ?? "No se pudo quitar la reserva de SU27");
      return;
    }
    setCliente(data.cliente);
    onClienteActualizado(data.cliente);
    const eventosRes = await fetch(`/api/clientes/${encodeURIComponent(cliente.id)}/eventos`).then((r) => r.json());
    setEventos(eventosRes.eventos ?? []);
  }

  async function confirmarRevocarAcceso() {
    if (!cliente || !puedeRevocarAcceso) return;
    if (pasoRevocarAcceso < 1) {
      setPasoRevocarAcceso(1);
      return;
    }
    setRevocandoAcceso(true);
    setError(null);
    const res = await fetch(`/api/clientes/${encodeURIComponent(cliente.id)}/revocar-acceso`, {
      method: "POST",
    });
    const data = await res.json();
    setRevocandoAcceso(false);
    setPasoRevocarAcceso(0);
    if (!res.ok) {
      setError(data.error ?? "No se pudo revocar el acceso");
      return;
    }
    if (data.avisoKajabi) {
      window.alert(`El acceso se revocó en el CRM, pero hubo un problema en Kajabi: ${data.avisoKajabi}`);
    }
    setCliente(data.cliente);
    setForm(formDeCliente(data.cliente));
    onClienteActualizado(data.cliente);
    setEstadoKajabi("revocada");
    const eventosRes = await fetch(`/api/clientes/${encodeURIComponent(cliente.id)}/eventos`).then((r) =>
      r.json()
    );
    setEventos(eventosRes.eventos ?? []);
  }

  function abrirAgregarOferta() {
    if (!puedeOtorgarOferta) return;
    setMostrarAgregarOferta(true);
    setOfertaElegida("");
    if (catalogoOfertasKajabi.length > 0) return;
    setCargandoCatalogoOfertas(true);
    fetch("/api/kajabi/ofertas")
      .then((r) => r.json())
      .then((data) => {
        const ofertas: { id: string; titulo: string }[] = data.ofertas ?? [];
        setCatalogoOfertasKajabi(ofertas.map((o) => ({ valor: o.id, etiqueta: o.titulo })));
      })
      .catch(() => setError("No se pudo consultar el catálogo de ofertas de Kajabi"))
      .finally(() => setCargandoCatalogoOfertas(false));
  }

  async function confirmarAgregarOferta() {
    if (!cliente || !puedeOtorgarOferta || !ofertaElegida) return;
    const ofertaTitulo = catalogoOfertasKajabi.find((o) => o.valor === ofertaElegida)?.etiqueta ?? ofertaElegida;
    setOtorgandoOferta(true);
    setError(null);
    const res = await fetch(`/api/clientes/${encodeURIComponent(cliente.id)}/otorgar-oferta`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ofertaId: ofertaElegida, ofertaTitulo }),
    });
    const data = await res.json();
    setOtorgandoOferta(false);
    if (!res.ok) {
      window.alert(`No se pudo otorgar la oferta: ${data.error ?? "error desconocido"}`);
      return;
    }
    setOfertasClub(data.ofertas ?? []);
    setMostrarAgregarOferta(false);
    setOfertaElegida("");
    const eventosRes = await fetch(`/api/clientes/${encodeURIComponent(cliente.id)}/eventos`).then((r) => r.json());
    setEventos(eventosRes.eventos ?? []);
  }

  async function confirmarRevocarOferta(grantId: string) {
    if (!cliente || !puedeOtorgarOferta) return;
    if (confirmandoRevocarId !== grantId) {
      setConfirmandoRevocarId(grantId);
      return;
    }
    setRevocandoOfertaId(grantId);
    setError(null);
    const res = await fetch(`/api/clientes/${encodeURIComponent(cliente.id)}/revocar-oferta`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ofertaGrantId: grantId }),
    });
    const data = await res.json();
    setRevocandoOfertaId(null);
    setConfirmandoRevocarId(null);
    if (!res.ok) {
      window.alert(`No se pudo revocar la oferta: ${data.error ?? "error desconocido"}`);
      return;
    }
    setOfertasClub(data.ofertas ?? []);
    const eventosRes = await fetch(`/api/clientes/${encodeURIComponent(cliente.id)}/eventos`).then((r) => r.json());
    setEventos(eventosRes.eventos ?? []);
  }

  async function confirmarEliminar() {
    if (!cliente || !puedeEliminar) return;
    if (pasoEliminar < 2) {
      setPasoEliminar((p) => (p + 1) as 0 | 1 | 2);
      return;
    }
    setEliminando(true);
    setError(null);
    const res = await fetch(`/api/clientes/${encodeURIComponent(cliente.id)}/eliminar`, {
      method: "POST",
    });
    const data = await res.json();
    setEliminando(false);
    if (!res.ok) {
      setError(data.error ?? "No se pudo eliminar el cliente");
      setPasoEliminar(0);
      return;
    }
    if (data.avisoKajabi) {
      window.alert(
        `El cliente se archivó en el CRM, pero no se pudo eliminar en Kajabi: ${data.avisoKajabi}`
      );
    }
    onClienteEliminado?.(cliente.id);
    onClose();
  }

  async function toggleTag(tag: string, activo: boolean) {
    if (!cliente || !puedeEditar) return;
    const nuevos = activo ? [...cliente.tags, tag] : cliente.tags.filter((t) => t !== tag);
    setGuardandoTag(tag);
    setError(null);
    const res = await fetch(`/api/clientes/${encodeURIComponent(cliente.id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tipo: "tags", tags: nuevos }),
    });
    const data = await res.json();
    setGuardandoTag(null);
    if (!res.ok) {
      setError(data.error ?? "No se pudo actualizar los tags");
      return;
    }
    setCliente(data.cliente);
    onClienteActualizado(data.cliente);
    const eventosRes = await fetch(`/api/clientes/${encodeURIComponent(cliente.id)}/eventos`).then((r) =>
      r.json()
    );
    setEventos(eventosRes.eventos ?? []);
  }

  // Etiquetas EXTRA (además de la principal) — ver agregarEtiquetaExtra/
  // quitarEtiquetaExtra en db.ts. Guardan solo (no dependen del botón
  // "Guardar" de la tarjeta), igual que los tags de arriba.
  async function agregarEtiquetaExtra(etiqueta: string) {
    if (!cliente || !puedeEditar || !etiqueta.trim()) return;
    setAgregandoEtiquetaExtra(true);
    setError(null);
    const res = await fetch(`/api/clientes/${encodeURIComponent(cliente.id)}/etiquetas-extra`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ etiqueta }),
    });
    const data = await res.json();
    setAgregandoEtiquetaExtra(false);
    if (!res.ok) {
      setError(data.error ?? "No se pudo agregar la etiqueta");
      return;
    }
    setCliente(data.cliente);
    onClienteActualizado(data.cliente);
    const eventosRes = await fetch(`/api/clientes/${encodeURIComponent(cliente.id)}/eventos`).then((r) => r.json());
    setEventos(eventosRes.eventos ?? []);
  }

  async function quitarEtiquetaExtra(etiqueta: string) {
    if (!cliente || !puedeEditar) return;
    if (!window.confirm(`¿Quitar la etiqueta "${etiqueta}"?`)) return;
    setQuitandoEtiquetaExtra(etiqueta);
    setError(null);
    const res = await fetch(
      `/api/clientes/${encodeURIComponent(cliente.id)}/etiquetas-extra?etiqueta=${encodeURIComponent(etiqueta)}`,
      { method: "DELETE" }
    );
    const data = await res.json();
    setQuitandoEtiquetaExtra(null);
    if (!res.ok) {
      setError(data.error ?? "No se pudo quitar la etiqueta");
      return;
    }
    setCliente(data.cliente);
    onClienteActualizado(data.cliente);
    const eventosRes = await fetch(`/api/clientes/${encodeURIComponent(cliente.id)}/eventos`).then((r) => r.json());
    setEventos(eventosRes.eventos ?? []);
  }

  async function enviarNota() {
    if (!cliente || !puedeAgregarNota || !nota.trim()) return;
    setEnviandoNota(true);
    setError(null);
    const res = await fetch(`/api/clientes/${encodeURIComponent(cliente.id)}/eventos`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nota }),
    });
    const data = await res.json();
    setEnviandoNota(false);
    if (!res.ok) {
      setError(data.error ?? "No se pudo agregar la nota");
      return;
    }
    setEventos(data.eventos);
    setNota("");
  }

  async function confirmarEnviarWa() {
    if (!cliente || !puedeEditar) return;
    if (pasoEnviarWa < 1) {
      setPasoEnviarWa(1);
      return;
    }
    const clienteId = cliente.id;
    // IDs de los eventos que ya existían antes de mandar — así, al hacer
    // polling después, se detecta el evento nuevo de confirmación de GHL sin
    // depender de comparar fechas (evita problemas de reloj desincronizado
    // entre el navegador y el servidor).
    const idsEventosAntes = new Set(eventos.map((e) => e.id));

    setEnviandoWa(true);
    setError(null);
    setPasoEnviarWa(0);
    const res = await fetch(`/api/clientes/${encodeURIComponent(clienteId)}/reenviar-bienvenida-wa`, {
      method: "POST",
    });
    const data = await res.json();
    setEnviandoWa(false);
    if (!res.ok) {
      setError(data.error ?? "No se pudo reenviar el mensaje de bienvenida");
      window.alert(`No se pudo enviar el mensaje de bienvenida por WhatsApp: ${data.error ?? "error desconocido"}`);
      return;
    }
    if (data.aviso) {
      // El alta en GHL falló de entrada (ni siquiera llegó a intentar
      // mandarlo) — no hay Workflow corriendo del cual esperar confirmación.
      setError(`No se pudo reenviar por WhatsApp — quedó en Pendiente: ${data.aviso}`);
      window.alert(
        `No se envió el mensaje de bienvenida por WhatsApp: ${data.aviso}\n\nRevisa el número del cliente, o puedes intentar enviarlo manual.`
      );
      setCliente(data.cliente);
      onClienteActualizado(data.cliente);
      return;
    }
    // A propósito NO se actualiza cliente.contactoWhats todavía con el valor
    // optimista del servidor — mientras se espera la confirmación real de
    // GHL, la UI muestra "Enviando…" en vez de un "Enviado" que podría
    // desdecirse unos segundos después.
    esperarConfirmacionWa(clienteId, idsEventosAntes);
  }

  // Hace polling de la timeline hasta encontrar el evento que registra el
  // webhook de confirmación real de GHL (ver /api/webhooks/ghl-bienvenida-wa),
  // en vez de asumir "Enviado" apenas se logra agregar el tag en GHL. Cada
  // corrida corre en su propio cierre (clienteId capturado al llamar) para
  // no pisar el perfil de otro cliente si el usuario cambia de panel a media
  // espera — por eso siempre compara contra clienteIdRef antes de aplicar
  // el resultado.
  async function esperarConfirmacionWa(clienteId: string, idsEventosAntes: Set<string>): Promise<void> {
    setEsperandoConfirmacionWa(true);
    const INTERVALO_MS = 3000;
    const MAX_INTENTOS = 30; // ~90s — el Workflow real ha tardado entre 13 y 46s en probarse, con margen

    for (let intento = 0; intento < MAX_INTENTOS; intento++) {
      await new Promise((resolve) => setTimeout(resolve, INTERVALO_MS));
      if (clienteIdRef.current !== clienteId) return; // cambiaron de cliente, se aborta

      const eventosRes = await fetch(`/api/clientes/${encodeURIComponent(clienteId)}/eventos`)
        .then((r) => r.json())
        .catch(() => null);
      const eventosNuevos: EventoTimeline[] = eventosRes?.eventos ?? [];
      const confirmacion = eventosNuevos.find((e) => e.autor === "GHL" && !idsEventosAntes.has(e.id));
      if (!confirmacion) continue;

      if (clienteIdRef.current !== clienteId) return;
      const clienteRes = await fetch(`/api/clientes/${encodeURIComponent(clienteId)}`)
        .then((r) => r.json())
        .catch(() => null);
      if (clienteIdRef.current !== clienteId) return;

      setEsperandoConfirmacionWa(false);
      setEventos(eventosNuevos);
      if (clienteRes?.cliente) {
        setCliente(clienteRes.cliente);
        onClienteActualizado(clienteRes.cliente);
      }
      if (confirmacion.detalle.includes("no se pudo entregar")) {
        window.alert(
          "No se envió el mensaje de bienvenida por WhatsApp.\n\nRevisa el número del cliente, o puedes intentar enviarlo manual."
        );
      }
      return;
    }

    // Se acabó el tiempo de espera sin noticias de GHL — no se asume nada,
    // solo se refresca con lo último que haya en la base y se avisa.
    if (clienteIdRef.current !== clienteId) return;
    setEsperandoConfirmacionWa(false);
    const clienteRes = await fetch(`/api/clientes/${encodeURIComponent(clienteId)}`)
      .then((r) => r.json())
      .catch(() => null);
    if (clienteIdRef.current !== clienteId) return;
    if (clienteRes?.cliente) {
      setCliente(clienteRes.cliente);
      onClienteActualizado(clienteRes.cliente);
    }
    setError("No se pudo confirmar a tiempo si el WhatsApp se envió — revisa el estado en unos minutos.");
  }

  async function cambiarEstadoWa(nuevoEstado: string) {
    if (!cliente || !puedeEditar || nuevoEstado === cliente.contactoWhats) return;
    setError(null);
    const res = await fetch(`/api/clientes/${encodeURIComponent(cliente.id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tipo: "mensaje-bienvenida-wa", estado: nuevoEstado }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? "No se pudo actualizar el estado del mensaje de bienvenida");
      return;
    }
    setCliente(data.cliente);
    onClienteActualizado(data.cliente);
    const eventosRes = await fetch(`/api/clientes/${encodeURIComponent(cliente.id)}/eventos`).then((r) =>
      r.json()
    );
    setEventos(eventosRes.eventos ?? []);
  }

  // Kajabi no se entera solo de que "Fin de acceso" cambió aquí (renovar o
  // agregar Black Access no le mandan una fecha de vencimiento a Kajabi,
  // que la maneja por su cuenta) — así que toca recordarle al admin ir a
  // actualizarla a mano en el perfil de Kajabi de la persona, con la fecha
  // exacta que le toca (misma que se calcula para "Fin de acceso" aquí).
  function avisarActualizarFinAccesoEnKajabi(c: Cliente) {
    const info = finAccesoConEtiqueta(c.fechaInscripcion, c.fechaRenovacion, c.etiqueta, c.etiquetaAsignadaEn, c.etiquetasExtra);
    if (info.vitalicio || !info.fecha) return;
    window.alert(
      `No olvides ir a Kajabi y actualizar a mano la fecha de "Fin de acceso" en el perfil de ${c.nombre} a: ${info.fecha.toLocaleDateString("es-MX")}.`
    );
  }

  function copiar(valor: string, campo: "email" | "telefono") {
    navigator.clipboard.writeText(valor).then(() => {
      setCopiado(campo);
      setTimeout(() => setCopiado(null), 1500);
    });
  }

  const tieneAcceso = cliente
    ? cliente.accesos.general.length > 0 || cliente.accesos.vip.length > 0 || cliente.accesos.black.length > 0
    : false;

  const notasRegistradas = eventos
    .filter((e) => e.tipo === "NOTA")
    .sort((a, b) => b.fecha.localeCompare(a.fecha));

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button
        aria-label="Cerrar panel"
        onClick={onClose}
        className="animate-fade-in-fast absolute inset-0 bg-foreground/30 backdrop-blur-[2px]"
      />
      <div className="animate-slide-in-right relative flex h-full w-full flex-col bg-surface shadow-2xl sm:w-[520px]">
        {cargando ? (
          <div className="flex flex-1 items-center justify-center text-sm text-muted">Cargando…</div>
        ) : !cliente ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
            <p className="text-sm text-danger">{error ?? "No se pudo cargar el cliente"}</p>
            <button
              onClick={onClose}
              className="ease-spring rounded-lg border border-silver px-3 py-1.5 text-xs font-medium text-muted transition hover:text-foreground"
            >
              Cerrar
            </button>
          </div>
        ) : (
          <>
            <div className="relative flex-none overflow-hidden text-white">
              {/* Fondo: logo del evento/etiqueta del cliente (Club Sinergético
                  por default). Ese logo es un PNG blanco transparente, así
                  que necesita su propio fondo sólido oscuro detrás — los
                  demás ya son imágenes autocontenidas. */}
              <div
                className={`absolute inset-0 bg-cover bg-center ${
                  logoParaCliente(cliente.evento, cliente.etiqueta, cliente.etiquetasExtra) === LOGO_NECESITA_FONDO_SOLIDO
                    ? "bg-[#050b1f]"
                    : ""
                }`}
                style={{ backgroundImage: `url(${RUTA_LOGO_EVENTO[logoParaCliente(cliente.evento, cliente.etiqueta, cliente.etiquetasExtra)]})` }}
                aria-hidden="true"
              />
              {/* Degradado oscuro encima de la imagen para que el texto
                  blanco se lea bien sin importar qué tan clara sea. */}
              <div
                className="absolute inset-0 bg-gradient-to-b from-black/70 via-black/55 to-black/75"
                aria-hidden="true"
              />
              <div className="relative px-6 pb-5 pt-[calc(1.5rem+env(safe-area-inset-top))]">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2">
                  <div className="flex h-12 w-12 flex-none items-center justify-center rounded-full border border-white/20 bg-black/30 text-lg font-semibold text-white shadow-sm backdrop-blur-sm">
                    {cliente.nombre.charAt(0).toUpperCase()}
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    {esMiembroLegendaria && (
                      <span
                        title="También es socio de Certificaciones (Legendar-IA)"
                        className="flex items-center gap-1 rounded-full border border-white/15 bg-black/30 px-2 py-0.5 text-[10px] font-medium text-white backdrop-blur-sm"
                      >
                        <Award className="h-2.5 w-2.5" strokeWidth={2} />
                        LEGENDAR-IA
                      </span>
                    )}
                    {cliente.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full border border-white/15 bg-black/30 px-2 py-0.5 text-[10px] font-medium text-white backdrop-blur-sm"
                      >
                        {tag}
                      </span>
                    ))}
                    {puedeEditar && (
                      <TagsPopover
                        tagsCatalogo={tagsCatalogo}
                        tagsCliente={cliente.tags}
                        guardandoTag={guardandoTag}
                        onToggle={toggleTag}
                      />
                    )}
                  </div>
                </div>
                <button
                  onClick={onClose}
                  className="ease-spring rounded-full p-1.5 text-white/80 transition hover:bg-white/10 hover:text-white"
                >
                  <X className="h-5 w-5" strokeWidth={1.75} />
                </button>
              </div>

              <div className="mt-4 w-fit max-w-full rounded-xl border border-white/15 bg-black/30 px-3 py-2.5 backdrop-blur-sm">
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-semibold text-white">{cliente.nombre}</h2>
                  <span
                    className={`flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                      tieneAcceso
                        ? "border-success/30 bg-success/25 text-white"
                        : "border-white/15 bg-white/10 text-white"
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${tieneAcceso ? "bg-success" : "bg-white/50"}`}
                    />
                    {tieneAcceso ? "Activo" : "Sin acceso"}
                  </span>
                </div>

                <div className="mt-1 flex flex-col gap-0.5 text-sm text-white">
                  <button
                    onClick={() => copiar(cliente.email, "email")}
                    className="ease-spring -ml-1 flex w-fit items-center gap-1.5 rounded-md px-1 py-0.5 text-left transition hover:bg-white/10"
                  >
                    {cliente.email}
                    {copiado === "email" ? (
                      <Check className="h-3 w-3" strokeWidth={2} />
                    ) : (
                      <Copy className="h-3 w-3 opacity-70" strokeWidth={1.75} />
                    )}
                  </button>
                  {cliente.telefono && (
                    <button
                      onClick={() => copiar(cliente.telefono ?? "", "telefono")}
                      className="ease-spring -ml-1 flex w-fit items-center gap-1.5 rounded-md px-1 py-0.5 text-left transition hover:bg-white/10"
                    >
                      {cliente.telefono}
                      {copiado === "telefono" ? (
                        <Check className="h-3 w-3" strokeWidth={2} />
                      ) : (
                        <Copy className="h-3 w-3 opacity-70" strokeWidth={1.75} />
                      )}
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <span className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-black/30 px-2.5 py-1.5 text-xs font-medium text-white backdrop-blur-sm">
                  <CalendarDays className="h-3.5 w-3.5" strokeWidth={1.75} />
                  Cliente desde{" "}
                  {new Date(cliente.fechaInscripcion ?? cliente.creadoEn).toLocaleDateString("es-MX")}
                </span>
                {cliente.telefono && (
                  <>
                    <a
                      href={`https://wa.me/${cliente.telefono.replace(/[^0-9]/g, "")}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ease-spring flex items-center gap-1.5 rounded-lg border border-white/15 bg-black/30 px-2.5 py-1.5 text-xs font-medium text-white backdrop-blur-sm transition hover:bg-black/50"
                    >
                      <MessageCircle className="h-3.5 w-3.5" strokeWidth={1.75} />
                      WhatsApp
                    </a>
                    <a
                      href={`tel:${cliente.telefono}`}
                      className="ease-spring flex items-center gap-1.5 rounded-lg border border-white/15 bg-black/30 px-2.5 py-1.5 text-xs font-medium text-white backdrop-blur-sm transition hover:bg-black/50"
                    >
                      <Phone className="h-3.5 w-3.5" strokeWidth={1.75} />
                      Llamar
                    </a>
                  </>
                )}
                {!puedeEditar ? null : !editando ? (
                  <div className="ml-auto flex items-center gap-2">
                    {puedeEditarAccesos &&
                      (cliente.guardaAccesoSu27 ? (
                        <button
                          onClick={confirmarQuitarSu27}
                          disabled={quitandoSu27}
                          title="Sus accesos están congelados — clic para quitar la reserva"
                          className="ease-spring flex items-center gap-1.5 rounded-lg border border-warning/40 bg-warning/20 px-2.5 py-1.5 text-xs font-medium text-warning backdrop-blur-sm transition hover:bg-warning/30 disabled:opacity-50"
                        >
                          <Lock className="h-3.5 w-3.5" strokeWidth={1.75} />
                          {quitandoSu27 ? "Quitando…" : "Guardando SU27 — Quitar"}
                        </button>
                      ) : (
                        <button
                          onClick={confirmarGuardarSu27}
                          disabled={guardandoSu27}
                          title="Congela sus accesos y lo reserva para Synergy Unlimited 2027"
                          className="ease-spring flex items-center gap-1.5 rounded-lg border border-white/20 bg-black/35 px-2.5 py-1.5 text-xs font-medium text-white backdrop-blur-sm transition hover:bg-black/55 disabled:opacity-50"
                        >
                          <CalendarClock className="h-3.5 w-3.5" strokeWidth={1.75} />
                          {guardandoSu27 ? "Guardando…" : "Guardar para SU27"}
                        </button>
                      ))}
                    {ultimoCambioDatos && (
                      <button
                        onClick={deshacerUltimoCambio}
                        disabled={deshaciendo}
                        title="Deshace el último guardado de datos del cliente"
                        className="ease-spring flex items-center gap-1.5 rounded-lg border border-white/20 bg-black/35 px-2.5 py-1.5 text-xs font-medium text-white backdrop-blur-sm transition hover:bg-black/55 disabled:opacity-50"
                      >
                        <Undo2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                        {deshaciendo ? "Deshaciendo…" : "Deshacer último cambio"}
                      </button>
                    )}
                    <button
                      onClick={() => setEditando(true)}
                      className="ease-spring flex items-center gap-1.5 rounded-lg border border-white/20 bg-black/35 px-2.5 py-1.5 text-xs font-medium text-white backdrop-blur-sm transition hover:bg-black/55"
                    >
                      <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                      Editar
                    </button>
                  </div>
                ) : (
                  <div className="ml-auto flex items-center gap-2">
                    <button
                      onClick={cancelarEdicion}
                      className="ease-spring flex items-center gap-1.5 rounded-lg border border-white/15 bg-black/30 px-2.5 py-1.5 text-xs font-medium text-white backdrop-blur-sm transition hover:bg-black/50"
                    >
                      <XCircle className="h-3.5 w-3.5" strokeWidth={1.75} />
                      Cancelar
                    </button>
                    <button
                      onClick={guardar}
                      disabled={guardando || !form.nombre.trim()}
                      className="ease-spring flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0037c7] transition disabled:opacity-50"
                    >
                      <Save className="h-3.5 w-3.5" strokeWidth={1.75} />
                      {guardando ? "Guardando…" : "Guardar"}
                    </button>
                  </div>
                )}
              </div>
              </div>
            </div>

            <nav className="flex flex-none gap-1 overflow-x-auto border-b border-silver/70 bg-surface-2 px-3 py-1.5">
              {TABS.map(({ key, label, icon: Icon }) => (
                <button
                  key={key}
                  onClick={() => setTab(key)}
                  className={`ease-spring flex flex-none items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    tab === key
                      ? "bg-surface text-primary-deep shadow-sm"
                      : "text-muted hover:text-foreground"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" strokeWidth={1.75} />
                  {label}
                </button>
              ))}
            </nav>

            <div className="flex-1 overflow-y-auto px-6 py-6">
              {error && (
                <div className="animate-fade-in-fast mb-5 rounded-xl border border-danger/30 bg-danger/10 px-4 py-2.5 text-sm text-danger">
                  {error}
                </div>
              )}

              {tab === "resumen" && (
                <div className="space-y-5">
                  <Tarjeta titulo="Accesos y membresías">
                    {cliente.guardaAccesoSu27 && (
                      <p className="mb-3 flex items-center gap-1.5 rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-warning">
                        <Lock className="h-3.5 w-3.5 flex-none" strokeWidth={1.75} />
                        Accesos congelados — guardados para Synergy Unlimited 2027.
                      </p>
                    )}
                    <div className="grid grid-cols-3 gap-1.5">
                      <AccesoBadge
                        icon={ShieldCheck}
                        label="General"
                        detalle={cliente.accesos.general}
                        tono="primary"
                        congelado={cliente.guardaAccesoSu27}
                      />
                      <AccesoBadge
                        icon={Crown}
                        label="VIP"
                        detalle={cliente.accesos.vip}
                        tono="warning"
                        congelado={cliente.guardaAccesoSu27}
                      />
                      <AccesoBadge
                        icon={Gem}
                        label="Black"
                        detalle={cliente.accesos.black}
                        tono="black"
                        congelado={cliente.guardaAccesoSu27}
                      />
                    </div>
                    <dl className="mt-3.5 grid grid-cols-2 gap-3 border-t border-silver/60 pt-3.5 text-sm">
                      <CampoValor label="Membresía Skool" valor={cliente.tipoMembresia} />
                      <CampoValor label="Vence Skool" valor={cliente.vencimientoSkool} />
                      <CampoValor label="Fecha de fin de acceso" valor={textoFinAcceso(cliente)} />
                      <div className="flex items-end">{bloqueUpgrade({ comoBoton: true })}</div>
                    </dl>
                    <button
                      onClick={() => setTab("accesos")}
                      className="ease-spring mt-2.5 text-xs font-medium text-primary transition hover:text-primary-deep"
                    >
                      {cliente.guardaAccesoSu27
                        ? "Ver accesos (congelados) →"
                        : puedeEditarAccesos
                          ? "Editar accesos →"
                          : "Ver accesos →"}
                    </button>
                  </Tarjeta>

                  <Tarjeta titulo="Estado y próximos pasos">
                    <ul className="space-y-2.5 text-sm">
                      <li className="border-b border-silver/60 pb-2.5">
                        <div className="flex items-center justify-between gap-3">
                          <p className="text-xs font-medium text-muted">Mensaje de Bienvenida WA</p>
                          {puedeEditar && (
                            <button
                              onClick={confirmarEnviarWa}
                              disabled={!cliente.telefono || mostrandoEnviandoWa}
                              title={!cliente.telefono ? "El cliente no tiene teléfono registrado" : "Reenviar mensaje de bienvenida"}
                              className="ease-spring flex-none rounded-lg border border-silver px-2.5 py-1 text-xs font-medium text-foreground transition hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              Enviar
                            </button>
                          )}
                        </div>
                        <SelectorEstadoWa
                          valor={cliente.contactoWhats}
                          onChange={cambiarEstadoWa}
                          soloLectura={!puedeEditar}
                          enviando={mostrandoEnviandoWa}
                          puntos={puntosEnviando}
                        />
                        {pasoEnviarWa === 1 && (
                          <div className="mt-2 rounded-lg border border-primary/30 bg-primary-dim/40 p-3">
                            <p className="mb-2.5 text-xs text-foreground">
                              ¿Reenviar el mensaje de bienvenida por WhatsApp a <strong>{cliente.telefono}</strong>?
                            </p>
                            <div className="flex gap-2">
                              <button
                                onClick={() => setPasoEnviarWa(0)}
                                className="ease-spring rounded-lg border border-silver px-3 py-1.5 text-xs font-medium text-muted transition hover:text-foreground"
                              >
                                Cancelar
                              </button>
                              <button
                                onClick={confirmarEnviarWa}
                                disabled={enviandoWa}
                                className="ease-spring rounded-lg brand-plate px-3 py-1.5 text-xs font-medium text-white transition disabled:opacity-50"
                              >
                                {enviandoWa ? "Enviando…" : "Confirmar y enviar"}
                              </button>
                            </div>
                          </div>
                        )}
                      </li>
                      <EstadoFila
                        ok={cliente.accesoPlataforma === "Si"}
                        label="Acceso a la plataforma"
                        valor={cliente.accesoPlataforma}
                      />
                      <EstadoFila
                        ok={
                          cliente.invitacionSkool?.trim().toLowerCase() === "invitación enviada" ||
                          cliente.invitacionSkool?.trim().toLowerCase() === "invitacion enviada"
                        }
                        label="Invitación Skool"
                        valor={cliente.invitacionSkool}
                      />
                      <EstadoFila ok={!!cliente.llamada} label="Llamada de seguimiento" valor={cliente.llamada} />
                    </ul>
                  </Tarjeta>

                  <Tarjeta titulo="Datos del cliente">
                    {!editando ? (
                      <dl className="space-y-2.5 text-sm">
                        <CampoValor label="País" valor={cliente.pais} />
                        <CampoValor label="Evento" valor={cliente.evento} />
                        <CampoValor label="Etiqueta" valor={cliente.etiqueta} />
                      </dl>
                    ) : null}

                    {/* Otras etiquetas: se guardan solas (no dependen del botón
                        "Guardar" de arriba), igual que Tags — para cuando un
                        cliente necesita más de una a la vez (ej. ya era MÁS+ y
                        además compró Black Access). */}
                    <div className={!editando ? "mt-3" : "mt-3 border-t border-silver/60 pt-3"}>
                      <p className="mb-1.5 text-xs font-medium uppercase tracking-wider text-muted">
                        Otras etiquetas
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {cliente.etiquetasExtra.map((e) => (
                          <span
                            key={e}
                            className="inline-flex items-center gap-1 rounded-full bg-primary-dim px-2.5 py-1 text-xs font-medium text-primary-deep"
                          >
                            {e}
                            {puedeEditar && (
                              <button
                                onClick={() => quitarEtiquetaExtra(e)}
                                disabled={quitandoEtiquetaExtra === e}
                                aria-label={`Quitar etiqueta ${e}`}
                                className="ease-spring rounded-full p-0.5 transition hover:bg-primary/20 disabled:opacity-50"
                              >
                                <X className="h-3 w-3" strokeWidth={2} />
                              </button>
                            )}
                          </span>
                        ))}
                        {cliente.etiquetasExtra.length === 0 && (
                          <span className="text-xs text-muted">Ninguna</span>
                        )}
                      </div>
                      {puedeEditar && (
                        <div className="mt-2 flex items-center gap-2">
                          <div className="flex-1">
                            <ComboboxBuscador
                              opciones={catalogoEtiquetas.filter(
                                (o) =>
                                  o.valor.trim().toLowerCase() !== (cliente.etiqueta?.trim().toLowerCase() ?? "") &&
                                  !cliente.etiquetasExtra.some((e) => e.trim().toLowerCase() === o.valor.trim().toLowerCase())
                              )}
                              valor={nuevaEtiquetaExtra}
                              onChange={setNuevaEtiquetaExtra}
                              placeholder="Elegir etiqueta…"
                              disabled={agregandoEtiquetaExtra}
                            />
                          </div>
                          <button
                            onClick={async () => {
                              const valor = nuevaEtiquetaExtra;
                              setNuevaEtiquetaExtra("");
                              await agregarEtiquetaExtra(valor);
                            }}
                            disabled={!nuevaEtiquetaExtra || agregandoEtiquetaExtra}
                            className="ease-spring flex-none rounded-lg border border-silver px-3 py-1.5 text-xs font-medium text-foreground transition hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            {agregandoEtiquetaExtra ? "Agregando…" : "+ Agregar"}
                          </button>
                        </div>
                      )}
                    </div>

                    {editando && (
                      <div className="space-y-3">
                        <Campo label="Nombre">
                          <Input value={form.nombre} onChange={(v) => setForm((f) => ({ ...f, nombre: v }))} />
                        </Campo>
                        <Campo label="Correo">
                          <Input value={form.email} onChange={(v) => setForm((f) => ({ ...f, email: v }))} />
                        </Campo>
                        <Campo label="Teléfono">
                          <Input
                            value={form.telefono}
                            onChange={(v) => setForm((f) => ({ ...f, telefono: v }))}
                          />
                        </Campo>
                        <Campo label="País">
                          <Input value={form.pais} onChange={(v) => setForm((f) => ({ ...f, pais: v }))} />
                        </Campo>
                        <Campo label="Etiqueta">
                          <ComboboxBuscador
                            opciones={catalogoEtiquetas}
                            valor={form.etiqueta}
                            onChange={(etiqueta) => setForm((f) => ({ ...f, etiqueta }))}
                            placeholder="Seleccionar etiqueta…"
                            etiquetaVacio="— Ninguna —"
                          />
                        </Campo>
                      </div>
                    )}
                  </Tarjeta>

                  <Tarjeta titulo="Notas recientes">
                    {notasRegistradas.length === 0 ? (
                      <p className="text-sm text-muted">Todavía no hay notas agregadas.</p>
                    ) : (
                      <ul className="space-y-3">
                        {notasRegistradas.slice(0, 3).map((n) => (
                          <NotaItem key={n.id} evento={n} />
                        ))}
                      </ul>
                    )}
                    <button
                      onClick={() => setTab("notas")}
                      className="ease-spring mt-2.5 text-xs font-medium text-primary transition hover:text-primary-deep"
                    >
                      Ver todas / agregar nota →
                    </button>
                  </Tarjeta>

                  {puedeEliminar && (
                  <Tarjeta titulo="Zona de peligro">
                    {cliente.eliminadoEn ? (
                      <p className="text-sm text-muted">
                        Este cliente fue eliminado el{" "}
                        {new Date(cliente.eliminadoEn).toLocaleString("es-MX", {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })}
                        .
                      </p>
                    ) : pasoEliminar === 0 ? (
                      <button
                        onClick={confirmarEliminar}
                        className="ease-spring flex items-center gap-1.5 rounded-lg border border-danger/40 px-3 py-1.5 text-xs font-medium text-danger transition hover:bg-danger/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                        Eliminar cliente
                      </button>
                    ) : pasoEliminar === 1 ? (
                      <div className="rounded-lg border border-danger/30 bg-danger/5 p-3">
                        <p className="mb-2.5 text-xs text-foreground">
                          Esto va a borrar de forma <strong>permanente</strong> el contacto en Kajabi, y va a
                          archivar a {cliente.nombre} en el CRM (sale de la lista principal, pero su historial
                          queda guardado en Eliminados). ¿Confirmas?
                        </p>
                        <div className="flex gap-2">
                          <button
                            onClick={() => setPasoEliminar(0)}
                            className="ease-spring rounded-lg border border-silver px-3 py-1.5 text-xs font-medium text-muted transition hover:text-foreground"
                          >
                            Cancelar
                          </button>
                          <button
                            onClick={confirmarEliminar}
                            className="ease-spring rounded-lg bg-danger px-3 py-1.5 text-xs font-medium text-white transition"
                          >
                            Sí, continuar
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-lg border border-danger/30 bg-danger/5 p-3">
                        <p className="mb-2.5 text-xs font-medium text-danger">
                          Última confirmación — el borrado en Kajabi no se puede deshacer.
                        </p>
                        <div className="flex gap-2">
                          <button
                            onClick={() => setPasoEliminar(0)}
                            className="ease-spring rounded-lg border border-silver px-3 py-1.5 text-xs font-medium text-muted transition hover:text-foreground"
                          >
                            Cancelar
                          </button>
                          <button
                            onClick={confirmarEliminar}
                            disabled={eliminando}
                            className="ease-spring rounded-lg bg-danger px-3 py-1.5 text-xs font-medium text-white transition disabled:opacity-50"
                          >
                            {eliminando ? "Eliminando…" : "Confirmar eliminación"}
                          </button>
                        </div>
                      </div>
                    )}
                  </Tarjeta>
                  )}
                </div>
              )}

              {tab === "accesos" && (
                <div className="space-y-5">
                  <Tarjeta titulo="Estado en Kajabi">
                    {cliente.pausadoEn ? (
                      <div className="space-y-3">
                        <p className="flex items-center gap-1.5 text-sm text-warning">
                          <PauseCircle className="h-4 w-4" strokeWidth={1.75} />
                          Membresía pausada desde el{" "}
                          {new Date(cliente.pausadoEn).toLocaleDateString("es-MX")} — acceso revocado en Kajabi.
                        </p>
                        {!puedePausar ? null : pasoReanudar === 0 && (
                          <button
                            onClick={confirmarReanudar}
                            className="ease-spring flex items-center gap-1.5 rounded-lg brand-plate px-3 py-1.5 text-xs font-medium text-white transition"
                          >
                            <PlayCircle className="h-3.5 w-3.5" strokeWidth={1.75} />
                            Reanudar membresía
                          </button>
                        )}
                        {pasoReanudar === 1 && (
                          <div className="rounded-lg border border-primary/30 bg-primary-dim/40 p-3">
                            <p className="mb-2.5 text-xs text-foreground">
                              Esto va a otorgar de nuevo la oferta en Kajabi y a recalcular Fin de acceso en el
                              CRM según los días que le quedaban cuando se pausó. ¿Confirmas?
                            </p>
                            <div className="flex gap-2">
                              <button
                                onClick={() => setPasoReanudar(0)}
                                className="ease-spring rounded-lg border border-silver px-3 py-1.5 text-xs font-medium text-muted transition hover:text-foreground"
                              >
                                Cancelar
                              </button>
                              <button
                                onClick={confirmarReanudar}
                                disabled={reanudando}
                                className="ease-spring rounded-lg brand-plate px-3 py-1.5 text-xs font-medium text-white transition disabled:opacity-50"
                              >
                                {reanudando ? "Reanudando…" : "Sí, reanudar"}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      <>
                        {estadoKajabi === "cargando" && (
                          <p className="text-sm text-muted">Consultando en Kajabi…</p>
                        )}
                        {estadoKajabi === "activa" && (
                          <div className="space-y-3">
                            <p className="flex items-center gap-1.5 text-sm text-success">
                              <Check className="h-4 w-4" strokeWidth={2} />
                              Oferta activa en Kajabi
                            </p>
                            {cliente.apartado50 && (() => {
                              const estado = estadoApartado50(cliente);
                              if (!estado) return null;
                              return (
                                <div
                                  className={`rounded-lg border p-3 ${
                                    estado.vencido
                                      ? "border-danger/40 bg-danger/10"
                                      : "border-warning/30 bg-warning/10"
                                  }`}
                                >
                                  <p className="mb-2 text-xs font-medium text-foreground">
                                    {estado.vencido
                                      ? `Apartado 50% vencido — pasaron ${-estado.diasRestantes} días desde el límite (${formatearFechaSkool(estado.fechaLimite)})`
                                      : `Apartado 50% activo — faltan ${estado.diasRestantes} días para liquidar (límite: ${formatearFechaSkool(estado.fechaLimite)})`}
                                  </p>
                                  {puedeEditar && (
                                    <button
                                      onClick={apagarApartado50}
                                      disabled={apagandoApartado50}
                                      className="ease-spring rounded-lg border border-silver bg-surface px-3 py-1.5 text-xs font-medium text-foreground transition hover:bg-surface-2 disabled:opacity-50"
                                    >
                                      {apagandoApartado50 ? "Apagando…" : "Apagar temporizador (ya liquidó)"}
                                    </button>
                                  )}
                                </div>
                              );
                            })()}
                            {!puedePausar ? null : pasoPausar === 0 && (
                              <button
                                onClick={confirmarPausar}
                                className="ease-spring flex items-center gap-1.5 rounded-lg border border-silver px-3 py-1.5 text-xs font-medium text-foreground transition hover:bg-surface-2"
                              >
                                <PauseCircle className="h-3.5 w-3.5" strokeWidth={1.75} />
                                Pausar membresía
                              </button>
                            )}
                            {pasoPausar === 1 && (
                              <div className="rounded-lg border border-danger/30 bg-danger/5 p-3">
                                <p className="mb-2.5 text-xs text-foreground">
                                  Esto va a revocar el acceso en Kajabi ahora mismo. Los días que le quedan se
                                  guardan para cuando se reanude. ¿Confirmas?
                                </p>
                                <div className="flex gap-2">
                                  <button
                                    onClick={() => setPasoPausar(0)}
                                    className="ease-spring rounded-lg border border-silver px-3 py-1.5 text-xs font-medium text-muted transition hover:text-foreground"
                                  >
                                    Cancelar
                                  </button>
                                  <button
                                    onClick={confirmarPausar}
                                    disabled={pausando}
                                    className="ease-spring rounded-lg bg-danger px-3 py-1.5 text-xs font-medium text-white transition disabled:opacity-50"
                                  >
                                    {pausando ? "Pausando…" : "Sí, pausar"}
                                  </button>
                                </div>
                              </div>
                            )}
                            {/* Renovación anticipada: el cliente ya pagó de verdad, pero su
                                oferta en Kajabi sigue activa (no venció) — a diferencia del botón
                                normal de "Renovar" (que sí revoca y vuelve a otorgar en Kajabi),
                                esto NUNCA toca Kajabi: solo suma un año al fin de acceso actual,
                                suma los accesos de la renovación a los que ya tenía, y reenvía la
                                invitación de Skool (ver confirmarRenovacionAnticipada). */}
                            {!puedeRenovar || pasoPausar !== 0 ? null : pasoRenovacionAnticipada === 0 && (
                              <button
                                onClick={confirmarRenovacionAnticipada}
                                className="ease-spring flex items-center gap-1.5 rounded-lg border border-silver px-3 py-1.5 text-xs font-medium text-foreground transition hover:bg-surface-2"
                              >
                                <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} />
                                Registrar renovación anticipada
                              </button>
                            )}
                            {pasoRenovacionAnticipada === 1 && (
                              <div className="rounded-lg border border-warning/30 bg-warning/5 p-3">
                                <p className="mb-2.5 text-xs text-foreground">
                                  Úsalo solo si ya pagó una renovación real antes de que le venciera. No
                                  toca Kajabi (ya tiene la oferta activa, no hay nada que otorgar) — solo
                                  le suma un año a su fin de acceso actual (no lo reinicia desde hoy),
                                  suma los accesos de la renovación a los que ya tenía y reenvía la
                                  invitación de Skool. ¿Confirmas?
                                </p>
                                <div className="flex gap-2">
                                  <button
                                    onClick={() => setPasoRenovacionAnticipada(0)}
                                    className="ease-spring rounded-lg border border-silver px-3 py-1.5 text-xs font-medium text-muted transition hover:text-foreground"
                                  >
                                    Cancelar
                                  </button>
                                  <button
                                    onClick={confirmarRenovacionAnticipada}
                                    className="ease-spring rounded-lg bg-warning px-3 py-1.5 text-xs font-medium text-white transition"
                                  >
                                    Sí, continuar
                                  </button>
                                </div>
                              </div>
                            )}
                            {pasoRenovacionAnticipada === 2 && (
                              <div className="rounded-lg border border-danger/30 bg-danger/5 p-3">
                                <p className="mb-2.5 text-xs font-medium text-danger">
                                  Última confirmación — esta acción no se puede deshacer fácilmente.
                                </p>
                                <div className="flex gap-2">
                                  <button
                                    onClick={() => setPasoRenovacionAnticipada(0)}
                                    className="ease-spring rounded-lg border border-silver px-3 py-1.5 text-xs font-medium text-muted transition hover:text-foreground"
                                  >
                                    Cancelar
                                  </button>
                                  <button
                                    onClick={confirmarRenovacionAnticipada}
                                    disabled={renovandoAnticipada}
                                    className="ease-spring rounded-lg bg-danger px-3 py-1.5 text-xs font-medium text-white transition disabled:opacity-50"
                                  >
                                    {renovandoAnticipada ? "Renovando…" : "Confirmar renovación"}
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                        {estadoKajabi === "sin_contacto" && (
                          <p className="text-sm text-muted">Todavía no tiene contacto en Kajabi.</p>
                        )}
                        {estadoKajabi === "error" && (
                          <p className="text-sm text-muted">No se pudo verificar el estado en Kajabi.</p>
                        )}
                        {estadoKajabi === "revocada" && (
                      <div className="space-y-3">
                        <p className="flex items-center gap-1.5 text-sm text-danger">
                          <AlertTriangle className="h-4 w-4" strokeWidth={1.75} />
                          La oferta ya no está activa en Kajabi.
                        </p>
                        {!puedeRenovar ? null : pasoRenovar === 0 && pasoActivarOferta === 0 && (
                          <div className="flex flex-wrap gap-2">
                            <button
                              onClick={confirmarRenovar}
                              className="ease-spring flex items-center gap-1.5 rounded-lg brand-plate px-3 py-1.5 text-xs font-medium text-white transition"
                            >
                              <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} />
                              Renovar membresía
                            </button>
                            <button
                              onClick={confirmarActivarOferta}
                              className="ease-spring flex items-center gap-1.5 rounded-lg border border-silver px-3 py-1.5 text-xs font-medium text-foreground transition hover:bg-surface-2"
                            >
                              <ShoppingBag className="h-3.5 w-3.5" strokeWidth={1.75} />
                              Activar oferta
                            </button>
                          </div>
                        )}
                        {pasoRenovar === 1 && (
                          <div className="rounded-lg border border-danger/30 bg-danger/5 p-3">
                            <p className="mb-2.5 text-xs text-foreground">
                              Esto va a otorgar la oferta en Kajabi, reenviar la invitación de Skool, poner la
                              etiqueta &quot;Renovación&quot; y actualizar Fin de acceso a un año desde hoy.
                              ¿Confirmas?
                            </p>
                            <div className="flex gap-2">
                              <button
                                onClick={() => setPasoRenovar(0)}
                                className="ease-spring rounded-lg border border-silver px-3 py-1.5 text-xs font-medium text-muted transition hover:text-foreground"
                              >
                                Cancelar
                              </button>
                              <button
                                onClick={confirmarRenovar}
                                className="ease-spring rounded-lg bg-danger px-3 py-1.5 text-xs font-medium text-white transition"
                              >
                                Sí, continuar
                              </button>
                            </div>
                          </div>
                        )}
                        {pasoRenovar === 2 && (
                          <div className="rounded-lg border border-danger/30 bg-danger/5 p-3">
                            <p className="mb-2.5 text-xs font-medium text-danger">
                              Última confirmación — esta acción no se puede deshacer fácilmente.
                            </p>
                            <div className="flex gap-2">
                              <button
                                onClick={() => setPasoRenovar(0)}
                                className="ease-spring rounded-lg border border-silver px-3 py-1.5 text-xs font-medium text-muted transition hover:text-foreground"
                              >
                                Cancelar
                              </button>
                              <button
                                onClick={confirmarRenovar}
                                disabled={renovando}
                                className="ease-spring rounded-lg bg-danger px-3 py-1.5 text-xs font-medium text-white transition disabled:opacity-50"
                              >
                                {renovando ? "Renovando…" : "Confirmar renovación"}
                              </button>
                            </div>
                          </div>
                        )}
                        {pasoActivarOferta === 1 && (
                          <div className="rounded-lg border border-silver bg-surface-2 p-3">
                            <p className="mb-2.5 text-xs text-foreground">
                              Esto va a otorgar la oferta en Kajabi, reenviar la invitación de Skool y ajustar
                              Fin de acceso — sin poner la etiqueta ni la regla fija de boletos de una
                              renovación: sus boletos se calculan por su evento, y &quot;Acceso a plataforma&quot;
                              queda en &quot;Si&quot;. Úsalo cuando volvió a pagar el Club, pero no es una
                              renovación. ¿Confirmas?
                            </p>
                            <div className="flex gap-2">
                              <button
                                onClick={() => setPasoActivarOferta(0)}
                                className="ease-spring rounded-lg border border-silver px-3 py-1.5 text-xs font-medium text-muted transition hover:text-foreground"
                              >
                                Cancelar
                              </button>
                              <button
                                onClick={confirmarActivarOferta}
                                className="ease-spring rounded-lg brand-plate px-3 py-1.5 text-xs font-medium text-white transition"
                              >
                                Sí, continuar
                              </button>
                            </div>
                          </div>
                        )}
                        {pasoActivarOferta === 2 && (
                          <div className="rounded-lg border border-silver bg-surface-2 p-3">
                            <p className="mb-2.5 text-xs font-medium text-foreground">
                              Última confirmación — esta acción no se puede deshacer fácilmente.
                            </p>
                            <div className="flex gap-2">
                              <button
                                onClick={() => setPasoActivarOferta(0)}
                                className="ease-spring rounded-lg border border-silver px-3 py-1.5 text-xs font-medium text-muted transition hover:text-foreground"
                              >
                                Cancelar
                              </button>
                              <button
                                onClick={confirmarActivarOferta}
                                disabled={activandoOferta}
                                className="ease-spring rounded-lg brand-plate px-3 py-1.5 text-xs font-medium text-white transition disabled:opacity-50"
                              >
                                {activandoOferta ? "Activando…" : "Confirmar activación"}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                      </>
                    )}

                    {puedeRevocarAcceso && cliente.accesoPlataforma?.trim().toLowerCase() !== "no" && (
                      <div className="mt-3 border-t border-silver/60 pt-3">
                        {pasoRevocarAcceso === 0 && (
                          <button
                            onClick={confirmarRevocarAcceso}
                            className="ease-spring flex items-center gap-1.5 rounded-lg border border-danger/40 px-3 py-1.5 text-xs font-medium text-danger transition hover:bg-danger/10"
                          >
                            <Ban className="h-3.5 w-3.5" strokeWidth={1.75} />
                            Revocar acceso
                          </button>
                        )}
                        {pasoRevocarAcceso === 1 && (
                          <div className="rounded-lg border border-danger/30 bg-danger/5 p-3">
                            <p className="mb-2.5 text-xs text-foreground">
                              Esto va a revocar la oferta del Club Sinergético en Kajabi ahora mismo y a poner
                              &quot;Acceso a la plataforma&quot; en &quot;No&quot; — a diferencia de Pausar, no
                              guarda días pendientes para reanudar después. Úsalo para reembolsos u otros casos
                              donde el acceso debe quitarse ya. ¿Confirmas?
                            </p>
                            <div className="flex gap-2">
                              <button
                                onClick={() => setPasoRevocarAcceso(0)}
                                className="ease-spring rounded-lg border border-silver px-3 py-1.5 text-xs font-medium text-muted transition hover:text-foreground"
                              >
                                Cancelar
                              </button>
                              <button
                                onClick={confirmarRevocarAcceso}
                                disabled={revocandoAcceso}
                                className="ease-spring rounded-lg bg-danger px-3 py-1.5 text-xs font-medium text-white transition disabled:opacity-50"
                              >
                                {revocandoAcceso ? "Revocando…" : "Sí, revocar acceso"}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </Tarjeta>

                  <Tarjeta titulo="Otras ofertas">
                    {ofertasClub.length === 0 && !mostrarAgregarOferta && (
                      <p className="text-sm text-muted">
                        Este cliente no tiene ninguna oferta adicional a la del Club.
                      </p>
                    )}
                    {ofertasClub.length > 0 && (
                      <ul className="mb-3 space-y-2">
                        {ofertasClub.map((o) => (
                          <li
                            key={o.id}
                            className="flex items-center justify-between gap-2 rounded-lg border border-silver px-3 py-2"
                          >
                            <div className="min-w-0">
                              <p className="flex items-center gap-1.5 truncate text-sm text-foreground">
                                <Gift
                                  className={`h-3.5 w-3.5 flex-none ${o.revocadoEn ? "text-muted" : "text-success"}`}
                                  strokeWidth={1.75}
                                />
                                {o.ofertaTitulo}
                              </p>
                              <p className="text-xs text-muted">
                                Otorgada el {new Date(o.fechaOtorgada).toLocaleDateString("es-MX")} por {o.otorgadoPor}
                                {o.revocadoEn &&
                                  ` — revocada el ${new Date(o.revocadoEn).toLocaleDateString("es-MX")} por ${o.revocadoPor}`}
                              </p>
                            </div>
                            {puedeOtorgarOferta && !o.revocadoEn && (
                              <>
                                {confirmandoRevocarId === o.id ? (
                                  <div className="flex flex-none items-center gap-1.5">
                                    <button
                                      onClick={() => setConfirmandoRevocarId(null)}
                                      className="ease-spring rounded-lg border border-silver px-2 py-1 text-xs font-medium text-muted transition hover:text-foreground"
                                    >
                                      Cancelar
                                    </button>
                                    <button
                                      onClick={() => confirmarRevocarOferta(o.id)}
                                      disabled={revocandoOfertaId === o.id}
                                      className="ease-spring rounded-lg bg-danger px-2 py-1 text-xs font-medium text-white transition disabled:opacity-50"
                                    >
                                      {revocandoOfertaId === o.id ? "Revocando…" : "Sí, revocar"}
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    onClick={() => confirmarRevocarOferta(o.id)}
                                    className="ease-spring flex-none rounded-lg border border-silver px-2 py-1 text-xs font-medium text-muted transition hover:bg-surface-2 hover:text-foreground"
                                  >
                                    Revocar
                                  </button>
                                )}
                              </>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}

                    {puedeOtorgarOferta && !mostrarAgregarOferta && (
                      <button
                        onClick={abrirAgregarOferta}
                        className="ease-spring flex items-center gap-1.5 rounded-lg border border-silver px-3 py-1.5 text-xs font-medium text-foreground transition hover:bg-surface-2"
                      >
                        <Gift className="h-3.5 w-3.5" strokeWidth={1.75} />
                        Agregar oferta
                      </button>
                    )}

                    {mostrarAgregarOferta && (
                      <div className="rounded-lg border border-primary/30 bg-primary-dim/40 p-3">
                        <p className="mb-2 text-xs font-medium text-muted">Elegir oferta de Kajabi</p>
                        <ComboboxBuscador
                          opciones={catalogoOfertasKajabi}
                          valor={ofertaElegida}
                          onChange={setOfertaElegida}
                          placeholder={cargandoCatalogoOfertas ? "Cargando ofertas…" : "Seleccionar oferta…"}
                          disabled={cargandoCatalogoOfertas}
                        />
                        <div className="mt-2.5 flex gap-2">
                          <button
                            onClick={() => setMostrarAgregarOferta(false)}
                            className="ease-spring rounded-lg border border-silver px-3 py-1.5 text-xs font-medium text-muted transition hover:text-foreground"
                          >
                            Cancelar
                          </button>
                          <button
                            onClick={confirmarAgregarOferta}
                            disabled={!ofertaElegida || otorgandoOferta}
                            className="ease-spring rounded-lg brand-plate px-3 py-1.5 text-xs font-medium text-white transition disabled:opacity-50"
                          >
                            {otorgandoOferta ? "Otorgando…" : "Otorgar oferta"}
                          </button>
                        </div>
                      </div>
                    )}
                  </Tarjeta>

                  <Tarjeta titulo="Accesos a Synergy Unlimited">
                    {cliente.guardaAccesoSu27 && (
                      <div className="mb-3 flex items-center gap-1.5 rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-warning">
                        <Lock className="h-3.5 w-3.5 flex-none" strokeWidth={1.75} />
                        Accesos congelados — guardados para Synergy Unlimited 2027. No se pueden editar ni se
                        recalculan solos mientras esté activa esta reserva.
                      </div>
                    )}
                    {!editandoAccesos && !cliente.guardaAccesoSu27 && cliente.accesosEditadoManual && (
                      <div className="mb-3 flex items-center justify-between gap-2 rounded-lg bg-primary-dim/50 px-3 py-2 text-xs text-primary-deep">
                        <span>Editados a mano — no se recalculan solos.</span>
                        {puedeEditarAccesos && (
                          <button
                            onClick={confirmarLiberarAccesosManual}
                            disabled={liberandoAccesosManual}
                            className="ease-spring flex-none font-medium underline decoration-dotted underline-offset-2 transition hover:text-primary disabled:opacity-50"
                          >
                            {liberandoAccesosManual ? "Recalculando…" : "Volver a calcular automático"}
                          </button>
                        )}
                      </div>
                    )}
                    <AccesosSynergy
                      valor={editandoAccesos && borradorAccesos ? borradorAccesos : cliente.accesos}
                      onChange={setBorradorAccesos}
                      soloLectura={cliente.guardaAccesoSu27 || !editandoAccesos}
                      sinInformacion={!editandoAccesos && cliente.boletosSinInformacion}
                    />

                    {puedeEditarAccesos && !editandoAccesos && !cliente.guardaAccesoSu27 && (
                      <button
                        onClick={iniciarEdicionAccesos}
                        className="ease-spring mt-3 text-xs font-medium text-primary transition hover:text-primary-deep"
                      >
                        Editar accesos →
                      </button>
                    )}

                    {editandoAccesos && !confirmandoAccesos && (
                      <div className="mt-3 flex gap-2">
                        <button
                          onClick={cancelarEdicionAccesos}
                          className="ease-spring rounded-lg border border-silver px-3 py-1.5 text-xs font-medium text-muted transition hover:text-foreground"
                        >
                          Cancelar
                        </button>
                        <button
                          onClick={() => setConfirmandoAccesos(true)}
                          disabled={
                            !borradorAccesos || diferenciasAccesos(cliente.accesos, borradorAccesos).length === 0
                          }
                          className="ease-spring rounded-lg brand-plate px-3 py-1.5 text-xs font-medium text-white transition disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          Guardar cambios
                        </button>
                      </div>
                    )}

                    {editandoAccesos && confirmandoAccesos && borradorAccesos && (
                      <div className="mt-3 rounded-lg border border-primary/30 bg-primary-dim/40 p-3">
                        <p className="mb-2 text-xs font-medium text-foreground">Confirma el cambio de accesos:</p>
                        <ul className="mb-2.5 space-y-1 text-xs text-foreground">
                          {diferenciasAccesos(cliente.accesos, borradorAccesos).map((d) => (
                            <li key={d.nivel}>
                              <span className="font-medium">{ACCESO_LABEL[d.nivel]}:</span> {d.de} → {d.a}
                            </li>
                          ))}
                        </ul>
                        <div className="flex gap-2">
                          <button
                            onClick={() => setConfirmandoAccesos(false)}
                            className="ease-spring rounded-lg border border-silver px-3 py-1.5 text-xs font-medium text-muted transition hover:text-foreground"
                          >
                            Volver a editar
                          </button>
                          <button
                            onClick={confirmarGuardarAccesos}
                            disabled={guardandoAccesos}
                            className="ease-spring rounded-lg brand-plate px-3 py-1.5 text-xs font-medium text-white transition disabled:opacity-50"
                          >
                            {guardandoAccesos ? "Guardando…" : "Confirmar y guardar"}
                          </button>
                        </div>
                      </div>
                    )}
                  </Tarjeta>

                  {(() => {
                    const infoFinAcceso = finAccesoConEtiqueta(
                      cliente.fechaInscripcion,
                      cliente.fechaRenovacion,
                      cliente.etiqueta,
                      cliente.etiquetaAsignadaEn,
                      cliente.etiquetasExtra
                    );
                    const esBlackAccess =
                      (!!cliente.etiquetaAsignadaEn && cliente.etiqueta?.trim().toLowerCase() === "black access") ||
                      cliente.etiquetasExtra.some((e) => e.trim().toLowerCase() === "black access");
                    return (
                      <Tarjeta titulo="Acceso a plataforma (histórico)">
                        {!editando ? (
                          <dl className="space-y-2.5 text-sm">
                            <CampoValor label="Registrado en el CSV de origen" valor={cliente.accesoPlataforma} />
                            <CampoValor
                              label="Fecha de renovación"
                              valor={
                                cliente.fechaRenovacion
                                  ? new Date(cliente.fechaRenovacion).toLocaleDateString("es-MX")
                                  : null
                              }
                            />
                            <CampoValor
                              label="Fin de acceso (calculado)"
                              valor={
                                infoFinAcceso.vitalicio
                                  ? "Membresía Vitalicia"
                                  : infoFinAcceso.fecha
                                    ? infoFinAcceso.fecha.toLocaleDateString("es-MX")
                                    : null
                              }
                            />
                          </dl>
                        ) : (
                          <div className="space-y-3">
                            <Campo label="Acceso a plataforma">
                              <Input
                                value={form.accesoPlataforma}
                                onChange={(v) => setForm((f) => ({ ...f, accesoPlataforma: v }))}
                              />
                            </Campo>
                            {infoFinAcceso.vitalicio ? (
                              <Campo label="Fin de acceso">
                                <p className="py-1.5 text-sm text-muted">
                                  Membresía Vitalicia — no editable (etiqueta MÁS+, no tiene fecha de fin de acceso).
                                </p>
                              </Campo>
                            ) : (
                              <>
                                <Campo label="Fin de acceso">
                                  <input
                                    type="date"
                                    value={form.finAcceso}
                                    onChange={(e) => setForm((f) => ({ ...f, finAcceso: e.target.value }))}
                                    className="w-full rounded-lg border border-silver bg-surface-2 px-3 py-1.5 text-sm outline-none ring-primary/30 focus:ring-2"
                                  />
                                </Campo>
                                <p className="text-xs text-muted">
                                  Al guardar, la fecha de renovación se recalcula sola por debajo para que
                                  &quot;Fin de acceso&quot; quede exactamente en lo que pongas aquí
                                  {esBlackAccess ? " (el año extra de Black Access ya está incluido en esta fecha)" : ""}.
                                </p>
                              </>
                            )}
                          </div>
                        )}
                      </Tarjeta>
                    );
                  })()}
                </div>
              )}

              {tab === "seguimiento" && (
                <Tarjeta titulo="Seguimiento y soporte" acciones={<HojaClienteAcciones clienteId={clienteId} />}>
                  {!editando ? (
                    <dl className="space-y-2.5 text-sm">
                      <DatoFila icon={PartyPopper} label="Evento" valor={cliente.evento} />
                      <DatoFila icon={CalendarClock} label="Fecha del evento" valor={cliente.fechaEvento} />
                      <DatoFila icon={Ticket} label="Tipo de membresía" valor={cliente.tipoMembresia} />
                      {bloqueUpgrade()}
                      <DatoFila
                        icon={CalendarClock}
                        label="Vencimiento Skool"
                        valor={cliente.vencimientoSkool}
                      />
                      <DatoFila
                        icon={MessagesSquare}
                        label="Invitación de Skool"
                        valor={cliente.invitacionSkool}
                      />
                      <div>
                        <div className="flex items-center justify-between gap-3">
                          <span className="flex items-center gap-2 text-muted">
                            <MessageCircle className="h-3.5 w-3.5 flex-none" strokeWidth={1.75} />
                            Mensaje de Bienvenida WA
                          </span>
                          {puedeEditar && (
                            <button
                              onClick={confirmarEnviarWa}
                              disabled={!cliente.telefono || mostrandoEnviandoWa}
                              title={!cliente.telefono ? "El cliente no tiene teléfono registrado" : "Reenviar mensaje de bienvenida"}
                              className="ease-spring flex-none rounded-lg border border-silver px-2.5 py-1 text-xs font-medium text-foreground transition hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              Enviar
                            </button>
                          )}
                        </div>
                        <SelectorEstadoWa
                          valor={cliente.contactoWhats}
                          onChange={cambiarEstadoWa}
                          soloLectura={!puedeEditar}
                          enviando={mostrandoEnviandoWa}
                          puntos={puntosEnviando}
                        />
                      </div>
                      {pasoEnviarWa === 1 && (
                        <div className="rounded-lg border border-primary/30 bg-primary-dim/40 p-3">
                          <p className="mb-2.5 text-xs text-foreground">
                            ¿Reenviar el mensaje de bienvenida por WhatsApp a <strong>{cliente.telefono}</strong>?
                          </p>
                          <div className="flex gap-2">
                            <button
                              onClick={() => setPasoEnviarWa(0)}
                              className="ease-spring rounded-lg border border-silver px-3 py-1.5 text-xs font-medium text-muted transition hover:text-foreground"
                            >
                              Cancelar
                            </button>
                            <button
                              onClick={confirmarEnviarWa}
                              disabled={enviandoWa}
                              className="ease-spring rounded-lg brand-plate px-3 py-1.5 text-xs font-medium text-white transition disabled:opacity-50"
                            >
                              {enviandoWa ? "Enviando…" : "Confirmar y enviar"}
                            </button>
                          </div>
                        </div>
                      )}
                      <DatoFila icon={PhoneCall} label="Llamada" valor={cliente.llamada} />
                      <DatoFila
                        icon={Globe}
                        label="Landing de bienvenida"
                        valor={
                          cliente.landingRegistradoEn
                            ? `Sí — ${new Date(cliente.landingRegistradoEn).toLocaleDateString("es-MX")}${
                                cliente.landingEnvios > 1 ? ` (${cliente.landingEnvios} envíos)` : ""
                              }`
                            : "No"
                        }
                      />
                    </dl>
                  ) : (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 gap-2">
                        <Campo label="Evento">
                          <ComboboxBuscador
                            opciones={catalogoEventos}
                            valor={form.evento}
                            onChange={(evento) => setForm((f) => ({ ...f, evento }))}
                            placeholder="Seleccionar evento…"
                          />
                        </Campo>
                        <Campo label="Fecha del evento">
                          <Input
                            value={form.fechaEvento}
                            onChange={(v) => setForm((f) => ({ ...f, fechaEvento: v }))}
                          />
                        </Campo>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <Campo label="Tipo de membresía">
                          <ComboboxBuscador
                            opciones={OPCIONES_MEMBRESIA}
                            valor={form.tipoMembresia}
                            onChange={(v) => setForm((f) => ({ ...f, tipoMembresia: v }))}
                            placeholder="Seleccionar…"
                            etiquetaVacio="— Sin definir —"
                          />
                        </Campo>
                        <Campo label="Vencimiento Skool">
                          <Input
                            value={form.vencimientoSkool}
                            onChange={(v) => setForm((f) => ({ ...f, vencimientoSkool: v }))}
                          />
                        </Campo>
                      </div>
                      <Campo label="Invitación de Skool">
                        <ComboboxBuscador
                          opciones={OPCIONES_INVITACION_SKOOL}
                          valor={form.invitacionSkool}
                          onChange={(v) => setForm((f) => ({ ...f, invitacionSkool: v }))}
                          placeholder="Seleccionar…"
                          etiquetaVacio="— Sin invitar —"
                        />
                      </Campo>
                      <Campo label="Llamada">
                        <ComboboxBuscador
                          opciones={OPCIONES_LLAMADA}
                          valor={form.llamada}
                          onChange={(v) => setForm((f) => ({ ...f, llamada: v }))}
                          placeholder="Seleccionar…"
                        />
                      </Campo>
                    </div>
                  )}
                </Tarjeta>
              )}

              {tab === "kajabi" && (
                <div className="space-y-5">
                  <Tarjeta titulo="Perfil de Kajabi">
                    {cargandoPerfilKajabi ? (
                      <p className="text-sm text-muted">Consultando en Kajabi…</p>
                    ) : errorPerfilKajabi ? (
                      <div className="space-y-2">
                        <p className="text-sm text-danger">{errorPerfilKajabi}</p>
                        <button
                          onClick={() => setIntentadoPerfilKajabi(false)}
                          className="ease-spring flex items-center gap-1.5 rounded-lg border border-silver px-2.5 py-1 text-xs font-medium text-foreground transition hover:bg-surface-2"
                        >
                          <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} />
                          Reintentar
                        </button>
                      </div>
                    ) : perfilKajabi && !perfilKajabi.encontrado ? (
                      <p className="text-sm text-muted">Este cliente todavía no tiene contacto en Kajabi.</p>
                    ) : perfilKajabi ? (
                      <dl className="space-y-2.5 text-sm">
                        <CampoValor label="Nombre en Kajabi" valor={perfilKajabi.nombre} />
                        <DatoFila icon={Mail} label="Correo" valor={perfilKajabi.email} />
                        <DatoFila icon={Phone} label="Teléfono" valor={perfilKajabi.telefono} />
                        <DatoFila
                          icon={MapPin}
                          label="Dirección"
                          valor={formatearDireccion(perfilKajabi.direccion).join(" · ") || null}
                        />
                        <CampoValor
                          label="Suscrito a marketing"
                          valor={
                            perfilKajabi.suscritoMarketing === null
                              ? null
                              : perfilKajabi.suscritoMarketing
                                ? "Sí"
                                : "No"
                          }
                        />
                      </dl>
                    ) : null}
                  </Tarjeta>

                  {!cargandoPerfilKajabi && perfilKajabi?.encontrado && (
                    <>
                      <Tarjeta titulo="Ofertas otorgadas actualmente">
                        {perfilKajabi.ofertas.length === 0 ? (
                          <p className="text-sm text-muted">No tiene ninguna oferta otorgada ahora mismo.</p>
                        ) : (
                          <ul className="space-y-1.5">
                            {perfilKajabi.ofertas.map((o) => (
                              <li key={o.id} className="flex items-center gap-2 text-sm text-foreground">
                                <ShieldCheck className="h-3.5 w-3.5 flex-none text-success" strokeWidth={1.75} />
                                {o.titulo}
                              </li>
                            ))}
                          </ul>
                        )}
                      </Tarjeta>

                      <Tarjeta titulo="Actividad en la plataforma">
                        <dl className="space-y-2.5 text-sm">
                          <DatoFila
                            icon={LogIn}
                            label="Inicios de sesión"
                            valor={perfilKajabi.signInCount === null ? null : String(perfilKajabi.signInCount)}
                          />
                          <DatoFila
                            icon={Clock}
                            label="Última actividad"
                            valor={
                              perfilKajabi.ultimaActividad
                                ? new Date(perfilKajabi.ultimaActividad).toLocaleString("es-MX", {
                                    dateStyle: "medium",
                                    timeStyle: "short",
                                  })
                                : null
                            }
                          />
                        </dl>
                      </Tarjeta>
                    </>
                  )}
                </div>
              )}

              {tab === "vsl" && (
                <div className="space-y-5">
                  {/* Timeline general (CRM "Synergy Axis") — primer contacto,
                      eventos/boletos, compras, y estado de Synergy Unlimited. */}
                  <Tarjeta titulo="Historial">
                    {cargandoHistorialAxis ? (
                      <p className="text-sm text-muted">Consultando en el CRM de Axis…</p>
                    ) : errorHistorialAxis ? (
                      <div className="space-y-2">
                        <p className="text-sm text-danger">{errorHistorialAxis}</p>
                        <button
                          onClick={() => setIntentadoHistorialAxis(false)}
                          className="ease-spring flex items-center gap-1.5 rounded-lg border border-silver px-2.5 py-1 text-xs font-medium text-foreground transition hover:bg-surface-2"
                        >
                          <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} />
                          Reintentar
                        </button>
                      </div>
                    ) : historialAxis === null ? (
                      <p className="text-sm text-muted">Sin historial en el CRM de Axis para este correo.</p>
                    ) : historialAxis ? (
                      <div className="space-y-5">
                        <dl className="space-y-2.5 text-sm">
                          {historialAxis.contacto.primerContacto && (
                            <DatoFila
                              icon={CalendarClock}
                              label="Primer contacto"
                              valor={`${new Date(historialAxis.contacto.primerContacto.fecha).toLocaleDateString("es-MX")} · ${historialAxis.contacto.primerContacto.fuenteSistema}${historialAxis.contacto.primerContacto.utmSource ? ` · ${historialAxis.contacto.primerContacto.utmSource}` : ""}`}
                            />
                          )}
                          <DatoFila
                            icon={Clock}
                            label="Última actividad"
                            valor={
                              historialAxis.contacto.ultimaActividad
                                ? new Date(historialAxis.contacto.ultimaActividad).toLocaleString("es-MX", {
                                    dateStyle: "medium",
                                    timeStyle: "short",
                                  })
                                : null
                            }
                          />
                          {historialAxis.contacto.ubicacion && (
                            <DatoFila icon={MapPin} label="Ubicación" valor={historialAxis.contacto.ubicacion} />
                          )}
                          {historialAxis.contacto.ltvCents != null && (
                            <CampoValor
                              label="Valor total de compras (LTV)"
                              valor={formatearCentavos(historialAxis.contacto.ltvCents, null)}
                            />
                          )}
                        </dl>

                        {historialAxis.eventos.length > 0 && (
                          <div>
                            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Eventos</p>
                            <ul className="space-y-2">
                              {historialAxis.eventos.map((e, i) => (
                                <li key={i} className="rounded-lg border border-silver px-3 py-2 text-sm">
                                  <p className="font-medium text-foreground">{e.titulo}</p>
                                  <p className="mt-0.5 text-xs text-muted">
                                    {new Date(e.fecha).toLocaleDateString("es-MX")}
                                    {e.tipoAcceso ? ` · ${e.tipoAcceso}` : ""}
                                    {formatearCentavos(e.montoCents, e.currency) ? ` · ${formatearCentavos(e.montoCents, e.currency)}` : ""}
                                  </p>
                                  {e.escaneado !== null && (
                                    <p
                                      className={`mt-1 flex items-center gap-1 text-xs ${e.escaneado ? "text-success" : "text-muted"}`}
                                    >
                                      {e.escaneado ? (
                                        <Check className="h-3 w-3" strokeWidth={2} />
                                      ) : (
                                        <AlertTriangle className="h-3 w-3" strokeWidth={1.75} />
                                      )}
                                      {e.escaneado
                                        ? `Boleto escaneado el ${e.escaneadoEn ? new Date(e.escaneadoEn).toLocaleDateString("es-MX") : ""}`
                                        : "Boleto sin escanear"}
                                    </p>
                                  )}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {historialAxis.compras.length > 0 && (
                          <div>
                            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Compras</p>
                            <ul className="space-y-2">
                              {historialAxis.compras.map((c, i) => (
                                <li key={i} className="rounded-lg border border-silver px-3 py-2 text-sm">
                                  <div className="flex items-start justify-between gap-2">
                                    <p className="font-medium text-foreground">{c.producto}</p>
                                    <span className="flex-none rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-medium text-muted">
                                      {c.estado}
                                    </span>
                                  </div>
                                  <p className="mt-0.5 text-xs text-muted">
                                    {new Date(c.fecha).toLocaleDateString("es-MX")} · {c.plataforma}
                                    {formatearCentavos(c.montoCents, c.currency) ? ` · ${formatearCentavos(c.montoCents, c.currency)}` : ""}
                                  </p>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        <div>
                          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
                            Synergy Unlimited
                          </p>
                          <span
                            className={`flex w-fit items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${
                              historialAxis.synergyUnlimited.elegible
                                ? "bg-success/15 text-success"
                                : "bg-warning/15 text-warning"
                            }`}
                          >
                            {historialAxis.synergyUnlimited.elegible ? (
                              <Check className="h-3.5 w-3.5" strokeWidth={2} />
                            ) : (
                              <AlertTriangle className="h-3.5 w-3.5" strokeWidth={1.75} />
                            )}
                            {historialAxis.synergyUnlimited.elegible ? "Elegible" : "No elegible"}
                            {historialAxis.synergyUnlimited.motivo ? ` — ${historialAxis.synergyUnlimited.motivo}` : ""}
                          </span>

                          {historialAxis.synergyUnlimited.boletosEntregados.length > 0 && (
                            <ul className="mt-2.5 space-y-2">
                              {historialAxis.synergyUnlimited.boletosEntregados.map((b, i) => (
                                <li
                                  key={i}
                                  className="flex items-center justify-between gap-2 rounded-lg border border-silver px-3 py-2 text-sm"
                                >
                                  <div className="flex items-center gap-1.5 text-foreground">
                                    <Ticket className="h-3.5 w-3.5 flex-none text-muted" strokeWidth={1.75} />
                                    {b.categoria} · {b.pais.toUpperCase()}
                                    {b.esTitular ? "" : ` (${b.asignadoNombre ?? "invitado"})`}
                                    <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-medium text-muted">
                                      {b.estado}
                                    </span>
                                  </div>
                                  {b.ticketUrl && (
                                    <a
                                      href={b.ticketUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="ease-spring flex flex-none items-center gap-1 text-xs font-medium text-primary transition hover:text-primary-deep"
                                    >
                                      Ver boleto
                                      <ExternalLink className="h-3 w-3" strokeWidth={1.75} />
                                    </a>
                                  )}
                                </li>
                              ))}
                            </ul>
                          )}

                          {historialAxis.synergyUnlimited.derechosCalculados.length > 0 &&
                            historialAxis.synergyUnlimited.boletosEntregados.length === 0 && (
                              <p className="mt-2 text-xs text-muted">
                                Tiene derecho a{" "}
                                {historialAxis.synergyUnlimited.derechosCalculados
                                  .map((d) => `${d.cantidad} ${d.categoria} (${d.pais.toUpperCase()})`)
                                  .join(", ")}
                                , pero todavía no se le ha entregado ningún boleto.
                              </p>
                            )}
                        </div>
                      </div>
                    ) : null}
                  </Tarjeta>

                  <Tarjeta titulo="Historial de compras (VSL)">
                    {cargandoHistoricoVsl ? (
                      <p className="text-sm text-muted">Consultando en el CRM de VSL…</p>
                    ) : errorHistoricoVsl ? (
                      <div className="space-y-2">
                        <p className="text-sm text-danger">{errorHistoricoVsl}</p>
                        <button
                          onClick={() => setIntentadoHistoricoVsl(false)}
                          className="ease-spring flex items-center gap-1.5 rounded-lg border border-silver px-2.5 py-1 text-xs font-medium text-foreground transition hover:bg-surface-2"
                        >
                          <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} />
                          Reintentar
                        </button>
                      </div>
                    ) : historicoVsl && historicoVsl.length === 0 ? (
                      <p className="text-sm text-muted">
                        Sin compras registradas para este correo en el CRM de VSL.
                      </p>
                    ) : historicoVsl ? (
                      <ul className="space-y-2.5">
                        {historicoVsl.map((c) => (
                          <li key={c.leadId} className="rounded-lg border border-silver px-3 py-2.5 text-sm">
                            <div className="flex items-start justify-between gap-2">
                              <p className="font-medium text-foreground">{c.producto}</p>
                              <span
                                className={`flex-none rounded-full px-2 py-0.5 text-[11px] font-medium ${
                                  c.accesoDado ? "bg-success/15 text-success" : "bg-warning/15 text-warning"
                                }`}
                              >
                                {c.accesoDado ? "Acceso dado" : "Acceso pendiente"}
                              </span>
                            </div>
                            <dl className="mt-1.5 space-y-1 text-xs text-muted">
                              {c.fechaVenta && (
                                <p>
                                  Vendido el {new Date(c.fechaVenta).toLocaleDateString("es-MX")}
                                  {c.vendedor ? ` · ${c.vendedor}` : ""}
                                </p>
                              )}
                              {c.monto != null && (
                                <p>
                                  {c.monto.toLocaleString("es-MX")}
                                  {c.moneda ? ` ${c.moneda}` : ""} · {c.fuenteVenta}
                                </p>
                              )}
                              {c.notas && <p className="whitespace-pre-wrap text-foreground/80">{c.notas}</p>}
                            </dl>
                            {c.comprobanteUrl && (
                              <a
                                href={c.comprobanteUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="ease-spring mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-primary transition hover:text-primary-deep"
                              >
                                Ver comprobante →
                              </a>
                            )}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </Tarjeta>
                </div>
              )}

              {tab === "notas" && (
                <div className="space-y-5">
                  {puedeAgregarNota && (
                  <Tarjeta titulo="Agregar nota">
                    <div className="flex gap-2">
                      <input
                        value={nota}
                        onChange={(e) => setNota(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && enviarNota()}
                        placeholder="Escribe una nota…"
                        className="flex-1 rounded-lg border border-silver bg-surface-2 px-3 py-2 text-sm outline-none ring-primary/30 focus:ring-2"
                      />
                      <button
                        onClick={enviarNota}
                        disabled={enviandoNota || !nota.trim()}
                        className="ease-spring flex items-center justify-center rounded-lg brand-plate px-3 text-white transition disabled:opacity-40"
                      >
                        <Send className="h-4 w-4" strokeWidth={1.75} />
                      </button>
                    </div>
                  </Tarjeta>
                  )}

                  <Tarjeta titulo="Notas generales">
                    {!editando ? (
                      <p className="whitespace-pre-wrap text-sm text-foreground">
                        {cliente.notas || <span className="text-muted">Sin notas</span>}
                      </p>
                    ) : (
                      <textarea
                        value={form.notas}
                        onChange={(e) => setForm((f) => ({ ...f, notas: e.target.value }))}
                        rows={4}
                        className="w-full resize-none rounded-lg border border-silver bg-surface-2 px-3 py-1.5 text-sm outline-none ring-primary/30 focus:ring-2"
                      />
                    )}
                  </Tarjeta>

                  <Tarjeta titulo="Notas de soporte técnico">
                    {!editando ? (
                      <p className="flex items-start gap-1.5 whitespace-pre-wrap text-sm text-foreground">
                        <Headset className="mt-0.5 h-3.5 w-3.5 flex-none text-muted" strokeWidth={1.75} />
                        {cliente.notasSoporte || <span className="text-muted">Sin notas de soporte</span>}
                      </p>
                    ) : (
                      <textarea
                        value={form.notasSoporte}
                        onChange={(e) => setForm((f) => ({ ...f, notasSoporte: e.target.value }))}
                        rows={4}
                        className="w-full resize-none rounded-lg border border-silver bg-surface-2 px-3 py-1.5 text-sm outline-none ring-primary/30 focus:ring-2"
                      />
                    )}
                  </Tarjeta>

                  <Tarjeta titulo="Notas registradas">
                    {notasRegistradas.length === 0 ? (
                      <p className="text-sm text-muted">Todavía no hay notas agregadas.</p>
                    ) : (
                      <ul className="space-y-3">
                        {notasRegistradas.map((n) => (
                          <NotaItem key={n.id} evento={n} />
                        ))}
                      </ul>
                    )}
                  </Tarjeta>
                </div>
              )}

              {tab === "actividad" && (
                <div>
                  {puedeAgregarNota && (
                  <div className="mb-4 flex gap-2">
                    <input
                      value={nota}
                      onChange={(e) => setNota(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && enviarNota()}
                      placeholder="Agregar una nota…"
                      className="flex-1 rounded-lg border border-silver bg-surface-2 px-3 py-2 text-sm outline-none ring-primary/30 focus:ring-2"
                    />
                    <button
                      onClick={enviarNota}
                      disabled={enviandoNota || !nota.trim()}
                      className="ease-spring flex items-center justify-center rounded-lg brand-plate px-3 text-white transition disabled:opacity-40"
                    >
                      <Send className="h-4 w-4" strokeWidth={1.75} />
                    </button>
                  </div>
                  )}
                  {puedeVerActividad && (
                    <div className="mb-3 flex justify-end">
                      <Link
                        href={`/actividad?cliente=${encodeURIComponent(clienteId)}`}
                        className="ease-spring text-xs font-medium text-primary transition hover:text-primary-deep"
                      >
                        Ver reporte completo →
                      </Link>
                    </div>
                  )}
                  <Timeline eventos={eventos} />
                </div>
              )}
            </div>
          </>
        )}
      </div>
      {mostrarFormUpgrade && cliente && (
        <SolicitarUpgradeModal
          cliente={cliente}
          archivo={archivoUpgrade}
          onCambiarArchivo={setArchivoUpgrade}
          nota={notaUpgrade}
          onCambiarNota={setNotaUpgrade}
          error={errorUpgrade}
          enviando={enviandoUpgrade}
          onCancelar={() => {
            setMostrarFormUpgrade(false);
            setArchivoUpgrade(null);
            setNotaUpgrade("");
            setErrorUpgrade(null);
          }}
          onEnviar={enviarSolicitudUpgrade}
        />
      )}
    </div>
  );
}

// Ventana emergente de "Solicitar upgrade a 12 meses" — los datos del
// cliente van pre-llenados (de solo lectura, no se editan aquí) y solo
// falta adjuntar el comprobante de pago y, si quiere, una nota.
function SolicitarUpgradeModal({
  cliente,
  archivo,
  onCambiarArchivo,
  nota,
  onCambiarNota,
  error,
  enviando,
  onCancelar,
  onEnviar,
}: {
  cliente: Cliente;
  archivo: File | null;
  onCambiarArchivo: (archivo: File | null) => void;
  nota: string;
  onCambiarNota: (nota: string) => void;
  error: string | null;
  enviando: boolean;
  onCancelar: () => void;
  onEnviar: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-foreground/30 p-6 backdrop-blur-[2px]"
      onClick={(e) => e.target === e.currentTarget && onCancelar()}
    >
      <div className="shell w-full max-w-sm rounded-[2rem] p-2 diffused-lg animate-fade-in">
        <div className="core rounded-[calc(2rem-0.5rem)] p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-foreground">Solicitar upgrade a 12 meses</h2>
            <button
              onClick={onCancelar}
              className="ease-spring rounded-full p-1.5 text-muted transition hover:bg-surface-2"
            >
              <XCircle className="h-4.5 w-4.5" strokeWidth={1.75} />
            </button>
          </div>

          <div className="mb-4 space-y-2 rounded-xl border border-silver bg-surface-2 p-3 text-sm">
            <CampoValor label="Cliente" valor={cliente.nombre} />
            <CampoValor label="Correo" valor={cliente.email} />
            <CampoValor label="Membresía actual" valor={cliente.tipoMembresia} />
          </div>

          <div className="space-y-3">
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-muted">Comprobante de pago *</span>
              <input
                type="file"
                accept="image/*,application/pdf"
                onChange={(e) => onCambiarArchivo(e.target.files?.[0] ?? null)}
                className="block w-full text-xs"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-muted">Nota (opcional)</span>
              <textarea
                value={nota}
                onChange={(e) => onCambiarNota(e.target.value)}
                rows={3}
                className="w-full resize-none rounded-lg border border-silver bg-surface-2 px-3 py-1.5 text-sm outline-none ring-primary/30 focus:ring-2"
              />
            </label>
          </div>

          {error && <p className="mt-3 text-xs text-danger">{error}</p>}

          <div className="mt-5 flex gap-2">
            <button
              onClick={onCancelar}
              className="ease-spring flex-1 rounded-xl border border-silver px-4 py-2.5 text-sm font-medium text-muted transition hover:text-foreground"
            >
              Cancelar
            </button>
            <button
              onClick={onEnviar}
              disabled={!archivo || enviando}
              className="ease-spring flex-1 rounded-xl brand-plate px-4 py-2.5 text-sm font-medium text-white transition disabled:opacity-40"
            >
              {enviando ? "Enviando…" : "Enviar solicitud"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function Tarjeta({ titulo, acciones, children }: { titulo: string; acciones?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="shell rounded-2xl p-2 diffused">
      <div className="core rounded-[calc(1rem-0.25rem)] p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-[0.15em] text-muted">{titulo}</h3>
          {acciones}
        </div>
        {children}
      </div>
    </section>
  );
}

function AccesoBadge({
  icon: Icon,
  label,
  detalle,
  tono,
  congelado,
}: {
  icon: typeof ShieldCheck;
  label: string;
  detalle: Accesos["general"];
  tono: "primary" | "warning" | "black";
  // Reserva de acceso SU27 activa (cliente.guardaAccesoSu27): se sigue
  // mostrando la cantidad (es lo que tiene guardado), pero en gris y sin el
  // color de la categoría, para que se note que está congelado.
  congelado?: boolean;
}) {
  const activeClass =
    tono === "primary"
      ? "general-plate text-white"
      : tono === "warning"
        ? "vip-plate text-white"
        : "black-plate text-white";
  const activo = detalle.length > 0;
  return (
    <div
      className={`flex flex-col items-center gap-1.5 rounded-xl border px-2 py-3.5 text-center ${
        congelado
          ? "border-silver bg-surface-2 text-muted opacity-60"
          : activo
            ? `${activeClass} border-transparent`
            : "border-silver bg-surface-2 text-muted"
      }`}
    >
      {congelado ? <Lock className="h-5 w-5" strokeWidth={1.75} /> : <Icon className="h-5 w-5" strokeWidth={1.75} />}
      <span className="text-sm font-semibold">{label}</span>
      {activo && (
        <span className="text-xs opacity-80">
          {detalle.map((d) => `${d.cantidad}${d.variante ? ` · ${d.variante}` : ""}`).join(" + ")}
        </span>
      )}
    </div>
  );
}

function EstadoFila({ ok, label, valor }: { ok: boolean; label: string; valor: string | null }) {
  return (
    <li className="flex items-center justify-between gap-3 border-b border-silver/60 pb-2.5 last:border-0 last:pb-0">
      <span className="flex items-center gap-2 text-foreground">
        <span
          className={`flex h-4 w-4 flex-none items-center justify-center rounded-full ${
            ok ? "bg-success/20 text-success" : "bg-silver text-muted"
          }`}
        >
          <Check className="h-2.5 w-2.5" strokeWidth={3} />
        </span>
        {label}
      </span>
      <span className="text-xs text-muted">{valor || "Sin registro"}</span>
    </li>
  );
}

function NotaItem({ evento }: { evento: EventoTimeline }) {
  return (
    <li className="border-b border-silver/60 pb-3 last:border-0 last:pb-0">
      <p className="whitespace-pre-wrap text-sm text-foreground">{evento.detalle}</p>
      <p className="mt-1 text-xs text-muted">
        {new Date(evento.fecha).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short" })} ·{" "}
        {evento.autor}
      </p>
    </li>
  );
}

export function DatoFila({
  icon: Icon,
  label,
  valor,
}: {
  icon: typeof Phone;
  label: string;
  valor: string | null;
}) {
  return (
    <div className="flex items-start gap-2 text-foreground">
      <Icon className="mt-0.5 h-3.5 w-3.5 flex-none text-muted" strokeWidth={1.75} />
      <span>
        <span className="text-muted">{label}: </span>
        {valor || <span className="text-muted">—</span>}
      </span>
    </div>
  );
}

function CampoValor({ label, valor }: { label: string; valor: string | null }) {
  return (
    <div>
      <p className="text-xs font-medium text-muted">{label}</p>
      <p className="text-foreground">{valor || <span className="text-muted">—</span>}</p>
    </div>
  );
}

function Input({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <input
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="w-full rounded-lg border border-silver bg-surface-2 px-3 py-1.5 text-sm outline-none ring-primary/30 focus:ring-2"
    />
  );
}

function Campo({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-muted">{label}</span>
      {children}
    </label>
  );
}

// Desplegable de "Mensaje de Bienvenida WA" — siempre editable al instante
// (guarda en cuanto cambia), no depende del modo "Editar" general del
// panel, igual que el botón "Enviar" que vive al lado.
function SelectorEstadoWa({
  valor,
  onChange,
  soloLectura,
  enviando,
  puntos,
}: {
  valor: string | null;
  onChange: (v: string) => void;
  soloLectura?: boolean;
  // Mientras se espera la confirmación real de GHL, se muestra "Enviando…"
  // animado en vez del valor guardado — que podría desdecirse en segundos.
  enviando?: boolean;
  puntos?: number;
}) {
  if (enviando) {
    return (
      <p className="text-foreground">
        Enviando<span className="inline-block w-[1.5em] text-left">{".".repeat(puntos ?? 0)}</span>
      </p>
    );
  }
  // Sin valor guardado (nunca se intentó, o llegó por un camino que todavía
  // no toca este campo) se lee como "Pendiente" — nunca como "Enviado". Ojo
  // con el <select> de abajo: si `value` no coincide con ninguna <option>,
  // el navegador muestra la primera opción de la lista igual, sin que eso
  // signifique que ese es el valor real — por eso se normaliza aquí antes.
  const valorMostrado = valor || "Pendiente";
  if (soloLectura) {
    return <p className="text-foreground">{valorMostrado}</p>;
  }
  const esConocido = (ESTADOS_MENSAJE_BIENVENIDA_WA as readonly string[]).includes(valorMostrado);
  return (
    <select
      value={valorMostrado}
      onChange={(e) => onChange(e.target.value)}
      className="mt-1 w-full rounded-lg border border-silver bg-surface-2 px-2 py-1 text-sm text-foreground outline-none ring-primary/30 focus:ring-2"
    >
      {!esConocido && <option value={valorMostrado}>{valorMostrado} (anterior)</option>}
      {ESTADOS_MENSAJE_BIENVENIDA_WA.map((op) => (
        <option key={op} value={op}>
          {op}
        </option>
      ))}
    </select>
  );
}

function TagsPopover({
  tagsCatalogo,
  tagsCliente,
  guardandoTag,
  onToggle,
}: {
  tagsCatalogo: string[];
  tagsCliente: string[];
  guardandoTag: string | null;
  onToggle: (tag: string, activo: boolean) => void;
}) {
  const [abierto, setAbierto] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onClickFuera(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setAbierto(false);
    }
    document.addEventListener("mousedown", onClickFuera);
    return () => document.removeEventListener("mousedown", onClickFuera);
  }, []);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setAbierto((a) => !a)}
        aria-label="Agregar o quitar tags"
        className="ease-spring flex h-5 w-5 items-center justify-center rounded-full border border-white/15 bg-black/30 text-white backdrop-blur-sm transition hover:bg-black/50"
      >
        <Plus className="h-3 w-3" strokeWidth={2.5} />
      </button>

      {abierto && (
        <div className="animate-fade-in-fast absolute left-0 top-[calc(100%+6px)] z-20 w-56 rounded-xl border border-silver bg-surface p-1.5 shadow-xl">
          {tagsCatalogo.length === 0 ? (
            <p className="px-2.5 py-2 text-xs text-muted">
              Todavía no hay tags en la Biblioteca. Agrégalos desde el menú lateral.
            </p>
          ) : (
            <div className="max-h-56 overflow-y-auto">
              {tagsCatalogo.map((tag) => {
                const activo = tagsCliente.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => onToggle(tag, !activo)}
                    disabled={guardandoTag === tag}
                    className={`ease-spring flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition disabled:opacity-50 ${
                      activo ? "bg-primary-dim font-medium text-primary-deep" : "text-foreground hover:bg-surface-2"
                    }`}
                  >
                    <span
                      className={`flex h-4 w-4 flex-none items-center justify-center rounded border ${
                        activo ? "border-primary bg-primary text-white" : "border-silver"
                      }`}
                    >
                      {activo && <Check className="h-3 w-3" strokeWidth={3} />}
                    </span>
                    <span className="truncate">{tag}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
