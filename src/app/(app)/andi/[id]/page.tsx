import { redirect } from "next/navigation";

// Enlace directo a un cliente: abre la lista de ANDI con su panel desplegado.
export default async function AndiClientePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/andi?cliente=${encodeURIComponent(id)}`);
}
