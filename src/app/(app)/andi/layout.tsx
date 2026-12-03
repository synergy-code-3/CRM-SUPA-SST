"use client";

import { ShieldAlert } from "lucide-react";
import { useSesion } from "@/lib/session-context";
import { tienePermiso } from "@/lib/permisos";

export default function AndiLayout({ children }: { children: React.ReactNode }) {
  const { usuario } = useSesion();

  if (!usuario || !tienePermiso(usuario.rol, "verAndi")) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-2xl border border-silver bg-surface px-6 py-16 text-center">
        <ShieldAlert className="h-8 w-8 text-muted" strokeWidth={1.5} />
        <h1 className="text-base font-medium text-foreground">ANDI</h1>
        <p className="text-sm text-muted">No tienes acceso a esta sección.</p>
      </div>
    );
  }

  return <>{children}</>;
}
