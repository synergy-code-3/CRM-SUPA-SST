"use client";

// Controles de filtro compartidos por las tablas del CRM (Club, ANDI…).
import { useEffect, useRef, useState } from "react";
import { Calendar, Check, ChevronDown, Search, X } from "lucide-react";

export function SelectUnico({
  prefijo,
  todasLabel,
  opciones,
  valor,
  onChange,
  anchoCompleto,
}: {
  prefijo: string;
  todasLabel: string;
  opciones: { valor: string; label: string }[];
  valor: string;
  onChange: (v: string) => void;
  anchoCompleto?: boolean;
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

  const activa = valor !== "todos";
  const texto = activa ? `${prefijo}: ${opciones.find((o) => o.valor === valor)?.label ?? valor}` : todasLabel;

  return (
    <div ref={ref} className={`relative ${anchoCompleto ? "w-full" : ""}`}>
      <button
        onClick={() => setAbierto((a) => !a)}
        className={`ease-spring flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
          anchoCompleto ? "w-full justify-between" : ""
        } ${
          activa
            ? "border-primary bg-primary-dim text-primary-deep"
            : "border-silver bg-surface-2 text-muted hover:border-silver-deep hover:text-foreground"
        }`}
      >
        <span className="truncate">{texto}</span>
        <ChevronDown className="h-3.5 w-3.5 flex-none" strokeWidth={1.75} />
      </button>

      {abierto && (
        <div className="animate-fade-in-fast absolute left-0 top-[calc(100%+6px)] z-20 w-56 rounded-xl border border-silver bg-surface p-1.5 shadow-xl">
          {opciones.map((o) => (
            <button
              key={o.valor}
              onClick={() => {
                onChange(o.valor);
                setAbierto(false);
              }}
              className={`ease-spring flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
                o.valor === valor ? "bg-primary-dim font-medium text-primary-deep" : "text-foreground hover:bg-surface-2"
              }`}
            >
              {o.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function MultiSelect({
  label,
  todasLabel,
  opciones,
  seleccion,
  onChange,
  anchoCompleto,
}: {
  label: string;
  todasLabel: string;
  opciones: string[];
  seleccion: string[];
  onChange: (v: string[]) => void;
  anchoCompleto?: boolean;
}) {
  const [abierto, setAbierto] = useState(false);
  const [busqueda, setBusqueda] = useState("");
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onClickFuera(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setAbierto(false);
    }
    document.addEventListener("mousedown", onClickFuera);
    return () => document.removeEventListener("mousedown", onClickFuera);
  }, []);

  useEffect(() => {
    if (!abierto) setBusqueda("");
  }, [abierto]);

  function toggle(op: string) {
    onChange(seleccion.includes(op) ? seleccion.filter((s) => s !== op) : [...seleccion, op]);
  }

  const opcionesFiltradas = busqueda.trim()
    ? opciones.filter((op) => op.toLowerCase().includes(busqueda.trim().toLowerCase()))
    : opciones;

  const texto =
    seleccion.length === 0
      ? todasLabel
      : seleccion.length === 1
        ? seleccion[0]
        : `${seleccion.length} ${label}`;

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setAbierto((a) => !a)}
        className={`ease-spring flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
          anchoCompleto ? "w-full justify-between" : "max-w-[180px]"
        } ${
          seleccion.length > 0
            ? "border-primary bg-primary-dim text-primary-deep"
            : "border-silver bg-surface-2 text-muted hover:border-silver-deep hover:text-foreground"
        }`}
      >
        <span className="truncate">{texto}</span>
        <ChevronDown className="h-3.5 w-3.5 flex-none" strokeWidth={1.75} />
      </button>

      {abierto && (
        <div className="animate-fade-in-fast absolute left-0 top-[calc(100%+6px)] z-20 w-64 rounded-xl border border-silver bg-surface p-1.5 shadow-xl">
          {opciones.length > 5 && (
            <div className="relative mb-1.5">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" strokeWidth={1.75} />
              <input
                autoFocus
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder={`Buscar ${label}…`}
                className="w-full rounded-lg border border-silver bg-surface-2 py-1.5 pl-8 pr-2 text-xs text-foreground outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>
          )}
          <div className="max-h-56 overflow-y-auto">
            {seleccion.length > 0 && (
              <button
                onClick={() => onChange([])}
                className="ease-spring mb-1 flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-danger transition hover:bg-danger/10"
              >
                <X className="h-3.5 w-3.5" strokeWidth={2} />
                Limpiar selección
              </button>
            )}
            {opcionesFiltradas.length === 0 ? (
              <p className="px-2.5 py-2 text-xs text-muted">
                {opciones.length === 0 ? "Sin opciones disponibles." : "Sin resultados."}
              </p>
            ) : (
              opcionesFiltradas.map((op) => {
                const activo = seleccion.includes(op);
                return (
                  <button
                    key={op}
                    onClick={() => toggle(op)}
                    className={`ease-spring flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
                      activo ? "bg-primary-dim text-primary-deep font-medium" : "text-foreground hover:bg-surface-2"
                    }`}
                  >
                    <span
                      className={`flex h-4 w-4 flex-none items-center justify-center rounded border ${
                        activo ? "border-primary bg-primary text-white" : "border-silver"
                      }`}
                    >
                      {activo && <Check className="h-3 w-3" strokeWidth={3} />}
                    </span>
                    <span className="truncate">{op}</span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function CampoFecha({
  icon: Icon,
  label,
  value,
  onChange,
}: {
  icon: typeof Calendar;
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <label className="flex items-center gap-1.5 text-xs font-medium text-muted">
      <Icon className="h-3.5 w-3.5" strokeWidth={1.75} />
      {label}
      <input
        type="date"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="rounded-lg border border-silver bg-surface-2 px-2 py-1 text-xs text-foreground outline-none focus:ring-2 focus:ring-primary/30"
      />
    </label>
  );
}
