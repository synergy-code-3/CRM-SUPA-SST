import { beforeEach, describe, expect, it, vi } from "vitest";

const ID = "11111111-1111-4111-8111-111111111111";
const SB = "22222222-2222-4222-8222-222222222222";
const previo = { id: ID, supabase_id: SB, email: "viejo@x.com", phone: "+525512345678", display_name: "Ana" };

const m = vi.hoisted(() => ({
  lectura: vi.fn(),
  escritura: vi.fn(),
  correoEnAuth: vi.fn(),
  cambiarAuth: vi.fn(),
  abrir: vi.fn(),
  cerrar: vi.fn(),
  fueDeOtra: vi.fn(),
  tablaAlias: { existe: false },
}));

vi.mock("./db", () => ({ conLecturaAndi: (fn: (db: unknown) => unknown) => fn({ query: m.lectura }) }));
vi.mock("./db-escritura", () => ({ conEscrituraAndi: (fn: (db: unknown) => unknown) => fn({ query: m.escritura }) }));
vi.mock("./auth-admin", () => ({
  correoEnAuth: m.correoEnAuth,
  cambiarCorreoEnAuth: m.cambiarAuth,
  CorreoEnUsoError: class CorreoEnUsoError extends Error {},
}));
vi.mock("./edicion-auditoria", () => ({ abrirRastro: m.abrir, cerrarRastro: m.cerrar }));
vi.mock("./correos-anteriores", () => ({ correoFueDeOtraCuenta: m.fueDeOtra }));

import { editarContactoAndi } from "./edicion";
import { CorreoEnUsoError } from "./auth-admin";

const ADMIN = { id: "33333333-3333-4333-8333-333333333333", nombre: "Admin" };
const entrada = { nombre: "Ana", email: "nuevo@x.com", telefono: "+525512345678", emailConfirmacion: "nuevo@x.com", motivo: "Lo pidió por WhatsApp" };

type Resp = { rows: unknown[]; rowCount?: number };
const comunes = (sql: string): Resp | null => {
  if (sql.includes("to_regclass")) return { rows: [{ existe: m.tablaAlias.existe }] };
  if (sql.startsWith("SET LOCAL")) return { rows: [] };
  if (/SAVEPOINT/.test(sql)) return { rows: [] };
  return null;
};

function lecturaNormal(avisos = 0) {
  m.lectura.mockImplementation(async (sql: string) => {
    const c = comunes(sql);
    if (c) return c;
    if (sql.includes("FROM users WHERE id")) return { rows: [previo] };
    if (sql.includes("count(*)")) return { rows: [{ n: avisos }] };
    return { rowCount: 0, rows: [] };
  });
}

function escrituraNormal(extra?: (sql: string, params?: unknown[]) => Resp | undefined) {
  m.escritura.mockImplementation(async (sql: string, params?: unknown[]) => {
    const c = comunes(sql);
    if (c) return c;
    const e = extra?.(sql, params);
    if (e) return e;
    if (sql.includes("FOR NO KEY UPDATE")) return { rows: [previo] };
    if (sql.includes("UPDATE users")) return { rows: [{ ...previo, email: "nuevo@x.com" }] };
    return { rowCount: 0, rows: [] };
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  m.tablaAlias.existe = false;
  lecturaNormal();
  escrituraNormal();
  m.correoEnAuth.mockReset();
  m.correoEnAuth.mockResolvedValueOnce("viejo@x.com").mockResolvedValue("nuevo@x.com");
  m.cambiarAuth.mockResolvedValue(undefined);
  m.abrir.mockResolvedValue(7);
  m.cerrar.mockResolvedValue(undefined);
  m.fueDeOtra.mockResolvedValue(false);
});

const sqlsEscritura = (): string[] => m.escritura.mock.calls.map(([q]) => String(q));

describe("editarContactoAndi: orden y alcance", () => {
  it("cambia Auth primero y después users, y deja motivo en el rastro", async () => {
    const orden: string[] = [];
    m.cambiarAuth.mockImplementation(async () => { orden.push("auth"); });
    escrituraNormal((sql) => { if (sql.includes("FOR NO KEY UPDATE")) orden.push("users"); return undefined; });
    const r = await editarContactoAndi(ID, entrada, ADMIN, false);
    expect(r.estado).toBe("ok");
    expect(orden).toEqual(["auth", "users"]);
    expect(m.cambiarAuth).toHaveBeenCalledWith(SB, "nuevo@x.com");
    expect(m.abrir).toHaveBeenCalledWith(expect.objectContaining({ autor: ADMIN, motivo: "Lo pidió por WhatsApp" }));
    expect(m.cerrar).toHaveBeenCalledWith(7, expect.objectContaining({ resultado: "ok" }));
  });

  it("pasa los reclamos pendientes al correo nuevo invalidando el código, y NO toca créditos ni pagos", async () => {
    escrituraNormal((sql, params) => {
      if (sql.includes("pending_access_claims")) { expect(params).toEqual([ID, "viejo@x.com", "nuevo@x.com"]); return { rowCount: 2, rows: [] }; }
      return undefined;
    });
    const r = await editarContactoAndi(ID, entrada, ADMIN, true);
    expect(r).toMatchObject({ estado: "ok", migrados: { reclamos: 2, aliasGuardado: false } });
    expect(sqlsEscritura().find((q) => q.includes("pending_access_claims"))).toContain("code_hash = NULL");
    expect(sqlsEscritura().some((q) => /credit_grant_outbox|external_payments|purchases/.test(q))).toBe(false);
  });

  it("con la tabla de correos anteriores en ANDI: suelta el nuevo antes del UPDATE y guarda el viejo después", async () => {
    m.tablaAlias.existe = true;
    escrituraNormal((sql) => (sql.startsWith("INSERT INTO user_email_aliases") ? { rowCount: 1, rows: [] } : undefined));
    const r = await editarContactoAndi(ID, entrada, ADMIN, true);
    expect(r).toMatchObject({ estado: "ok", migrados: { aliasGuardado: true } });
    const qs = sqlsEscritura();
    const iDelete = qs.findIndex((q) => q.startsWith("DELETE FROM user_email_aliases"));
    const iUpdate = qs.findIndex((q) => q.includes("UPDATE users"));
    const iInsert = qs.findIndex((q) => q.startsWith("INSERT INTO user_email_aliases"));
    expect(iDelete).toBeGreaterThan(-1);
    const candados = m.escritura.mock.calls.filter(([q]) => String(q).includes("pg_advisory_xact_lock")).map(([, p]) => (p as string[])[0]);
    expect(candados).toEqual(["nuevo@x.com", "viejo@x.com"]);
    expect(qs.findIndex((q) => q.includes("pg_advisory_xact_lock"))).toBeLessThan(iDelete);
    expect(iDelete).toBeLessThan(iUpdate);
    expect(iUpdate).toBeLessThan(iInsert);
    const insert = m.escritura.mock.calls.find(([q]) => String(q).startsWith("INSERT INTO user_email_aliases"));
    expect(insert?.[1]).toEqual(["viejo@x.com", ID, "Admin"]);
  });

  it("no guarda el alias si otra cuenta tiene el correo viejo con otras mayúsculas (el trigger de ANDI lo rechazaría), y el cambio sigue", async () => {
    m.tablaAlias.existe = true;
    escrituraNormal((sql) => (sql.includes("lower(btrim(email))") ? { rowCount: 1, rows: [{}] } : undefined));
    const r = await editarContactoAndi(ID, entrada, ADMIN, true);
    expect(r).toMatchObject({ estado: "ok", migrados: { aliasGuardado: false } });
    expect(sqlsEscritura().some((q) => q.startsWith("INSERT INTO user_email_aliases"))).toBe(false);
  });

  it("rechaza un correo que es correo anterior de OTRA cuenta", async () => {
    m.tablaAlias.existe = true;
    m.lectura.mockImplementation(async (sql: string) => {
      const c = comunes(sql);
      if (c) return c;
      if (sql.includes("FROM users WHERE id")) return { rows: [previo] };
      if (sql.includes("FROM user_email_aliases")) return { rowCount: 1, rows: [{}] };
      return { rowCount: 0, rows: [{ n: 0 }] };
    });
    expect(await editarContactoAndi(ID, entrada, ADMIN, true)).toMatchObject({ estado: "error", codigo: 409 });
    expect(m.cambiarAuth).not.toHaveBeenCalled();
  });

  it("no toca Auth ni pide motivo si solo cambia el nombre", async () => {
    const r = await editarContactoAndi(ID, { nombre: "Ana B", email: "viejo@x.com", telefono: "+525512345678" }, ADMIN, false);
    expect(r.estado).toBe("ok");
    expect(m.cambiarAuth).not.toHaveBeenCalled();
    expect(sqlsEscritura().some((q) => q.includes("pending_access_claims"))).toBe(false);
  });

  it("devuelve sin-cambios si nada cambió", async () => {
    expect((await editarContactoAndi(ID, { ...entrada, email: "viejo@x.com" }, ADMIN, false)).estado).toBe("sin-cambios");
    expect(m.cambiarAuth).not.toHaveBeenCalled();
  });
});

describe("editarContactoAndi: protecciones del cambio de correo", () => {
  it("exige escribir el correo dos veces igual", async () => {
    const r = await editarContactoAndi(ID, { ...entrada, emailConfirmacion: "nuevo@x.co" }, ADMIN, true);
    expect(r).toMatchObject({ estado: "error", codigo: 400 });
    expect(m.cambiarAuth).not.toHaveBeenCalled();
  });

  it("exige motivo", async () => {
    expect(await editarContactoAndi(ID, { ...entrada, motivo: "" }, ADMIN, true)).toMatchObject({ codigo: 400 });
    expect(m.cambiarAuth).not.toHaveBeenCalled();
  });

  it("pide confirmación si hay cosas ligadas al correo actual, y no cambia nada hasta confirmar", async () => {
    lecturaNormal(2);
    const r = await editarContactoAndi(ID, entrada, ADMIN, false);
    expect(r.estado).toBe("confirmar");
    expect(m.cambiarAuth).not.toHaveBeenCalled();
    expect((await editarContactoAndi(ID, entrada, ADMIN, true)).estado).toBe("ok");
  });

  it("rechaza correo ya usado por otra cuenta de ANDI", async () => {
    m.lectura.mockImplementation(async (sql: string) => {
      const c = comunes(sql);
      if (c) return c;
      if (sql.includes("FROM users WHERE id")) return { rows: [previo] };
      if (sql.includes("lower(email) = $1 AND id <> $2")) return { rowCount: 1, rows: [{}] };
      return { rowCount: 0, rows: [{ n: 0 }] };
    });
    expect(await editarContactoAndi(ID, entrada, ADMIN, false)).toMatchObject({ estado: "error", codigo: 409 });
    expect(m.cambiarAuth).not.toHaveBeenCalled();
  });

  it("valida entrada, id y existencia", async () => {
    expect(await editarContactoAndi(ID, { ...entrada, email: "mal" }, ADMIN, false)).toMatchObject({ codigo: 400 });
    expect(await editarContactoAndi("no-uuid", entrada, ADMIN, false)).toMatchObject({ codigo: 404 });
    m.lectura.mockImplementation(async (sql: string) => comunes(sql) ?? { rows: [] });
    expect(await editarContactoAndi(ID, entrada, ADMIN, false)).toMatchObject({ codigo: 404 });
  });
});

describe("editarContactoAndi: rastro y personas", () => {
  it("no cambia nada si no se puede abrir el rastro", async () => {
    m.abrir.mockRejectedValue(new Error("PGRST205"));
    expect(await editarContactoAndi(ID, entrada, ADMIN, true)).toMatchObject({ estado: "error", codigo: 503 });
    expect(m.cambiarAuth).not.toHaveBeenCalled();
    expect(m.escritura).not.toHaveBeenCalled();
  });

  it("rechaza un correo que el rastro liga a otra persona", async () => {
    m.fueDeOtra.mockResolvedValue(true);
    expect(await editarContactoAndi(ID, entrada, ADMIN, true)).toMatchObject({ estado: "error", codigo: 409 });
    expect(m.abrir).not.toHaveBeenCalled();
  });

  it("no cambia si no se puede revisar el rastro de correos", async () => {
    m.fueDeOtra.mockRejectedValue(new Error("caído"));
    expect(await editarContactoAndi(ID, entrada, ADMIN, true)).toMatchObject({ estado: "error", codigo: 503 });
    expect(m.cambiarAuth).not.toHaveBeenCalled();
  });

  it("solo escribe las columnas que cambian", async () => {
    await editarContactoAndi(ID, { nombre: "Ana B", email: "viejo@x.com", telefono: "+525512345678" }, ADMIN, false);
    const update = m.escritura.mock.calls.find(([q]) => String(q).includes("UPDATE users"));
    expect(update?.[1]?.slice(4)).toEqual([true, false, false]);
  });

  it("acepta un teléfono heredado sin + que no se tocó", async () => {
    m.lectura.mockImplementation(async (sql: string) => {
      const c = comunes(sql);
      if (c) return c;
      if (sql.includes("FROM users WHERE id")) return { rows: [{ ...previo, phone: "5215512345678" }] };
      return { rowCount: 0, rows: [{ n: 0 }] };
    });
    const r = await editarContactoAndi(ID, { nombre: "Ana B", email: "viejo@x.com", telefono: "5215512345678" }, ADMIN, false);
    expect(r.estado).not.toBe("error");
  });
});

describe("editarContactoAndi: fallas y reversión", () => {
  const fallaEscritura = (err: Error) => m.escritura.mockImplementation(async (sql: string) => comunes(sql) ?? Promise.reject(err));

  it("revierte Auth si falla la escritura en users", async () => {
    fallaEscritura(new Error("boom"));
    const r = await editarContactoAndi(ID, entrada, ADMIN, false);
    expect(r).toMatchObject({ estado: "error", codigo: 502 });
    expect(m.cambiarAuth).toHaveBeenLastCalledWith(SB, "viejo@x.com");
    expect(m.cerrar).toHaveBeenCalledWith(7, expect.objectContaining({ resultado: "error" }));
  });

  it("marca inconsistente si tampoco se puede revertir Auth", async () => {
    fallaEscritura(new Error("boom"));
    m.cambiarAuth.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("sin red"));
    const r = await editarContactoAndi(ID, entrada, ADMIN, false);
    expect(r).toMatchObject({ estado: "error", codigo: 500 });
    expect(m.cerrar).toHaveBeenCalledWith(7, expect.objectContaining({ resultado: "inconsistente" }));
  });

  it("no revierte Auth si otro ya lo cambió a un tercer correo", async () => {
    fallaEscritura(new Error("boom"));
    m.correoEnAuth.mockReset();
    m.correoEnAuth.mockResolvedValueOnce("viejo@x.com").mockResolvedValue("tercero@x.com");
    await editarContactoAndi(ID, entrada, ADMIN, false);
    expect(m.cambiarAuth).toHaveBeenCalledTimes(1);
  });

  it("si el COMMIT se aplicó aunque falló la conexión, no revierte y da ok", async () => {
    fallaEscritura(new Error("conexión caída"));
    let lecturas = 0;
    m.lectura.mockImplementation(async (sql: string) => {
      const c = comunes(sql);
      if (c) return c;
      if (sql.includes("FROM users WHERE id")) return { rows: [++lecturas === 1 ? previo : { ...previo, email: "nuevo@x.com" }] };
      if (sql.includes("count(*)")) return { rows: [{ n: 0 }] };
      return { rowCount: 0, rows: [] };
    });
    const r = await editarContactoAndi(ID, entrada, ADMIN, false);
    expect(r.estado).toBe("ok");
    expect(m.cambiarAuth).toHaveBeenCalledTimes(1);
  });

  it("conflicto 409 sin tocar users si el correo ya existe en Auth", async () => {
    m.cambiarAuth.mockRejectedValue(new CorreoEnUsoError("exists"));
    const r = await editarContactoAndi(ID, entrada, ADMIN, false);
    expect(r).toMatchObject({ estado: "error", codigo: 409 });
    expect(m.cambiarAuth).toHaveBeenCalledTimes(1);
    expect(m.escritura).not.toHaveBeenCalled();
  });

  it("si otro admin cambió el correo mientras tanto, no pisa y lleva Auth al correo que tiene la ficha", async () => {
    escrituraNormal((sql) => (sql.includes("FOR NO KEY UPDATE") ? { rows: [{ ...previo, email: "otro@x.com" }] } : undefined));
    let lecturas = 0;
    m.lectura.mockImplementation(async (sql: string) => {
      const c = comunes(sql);
      if (c) return c;
      if (sql.includes("FROM users WHERE id")) return { rows: [++lecturas === 1 ? previo : { ...previo, email: "otro@x.com" }] };
      return { rowCount: 0, rows: [{ n: 0 }] };
    });
    const r = await editarContactoAndi(ID, entrada, ADMIN, false);
    expect(r).toMatchObject({ estado: "error", codigo: 409 });
    expect(m.cambiarAuth).toHaveBeenLastCalledWith(SB, "otro@x.com");
    expect(sqlsEscritura().some((q) => q.includes("UPDATE users"))).toBe(false);
  });

  it("si Auth ya tenía el correo nuevo (intento anterior u otro admin en curso) y falla users, no lo toca y avisa inconsistencia", async () => {
    fallaEscritura(new Error("boom"));
    m.correoEnAuth.mockReset();
    m.correoEnAuth.mockResolvedValue("nuevo@x.com");
    const r = await editarContactoAndi(ID, entrada, ADMIN, false);
    expect(r).toMatchObject({ estado: "error", codigo: 500 });
    expect(m.cambiarAuth).not.toHaveBeenCalled();
    expect(m.cerrar).toHaveBeenCalledWith(7, expect.objectContaining({ resultado: "inconsistente" }));
  });

  it("si el COMMIT de un cambio sin correo se aplicó aunque falló la conexión, da ok", async () => {
    fallaEscritura(new Error("conexión caída"));
    let lecturas = 0;
    m.lectura.mockImplementation(async (sql: string) => {
      const c = comunes(sql);
      if (c) return c;
      if (sql.includes("FROM users WHERE id")) return { rows: [++lecturas === 1 ? previo : { ...previo, display_name: "Ana María" }] };
      return { rowCount: 0, rows: [] };
    });
    const r = await editarContactoAndi(ID, { ...entrada, nombre: "Ana María", email: "viejo@x.com", emailConfirmacion: "viejo@x.com" }, ADMIN, false);
    expect(r.estado).toBe("ok");
    expect(m.cerrar).toHaveBeenCalledWith(7, expect.objectContaining({ resultado: "ok" }));
  });

  it("si falla guardar el alias, la transacción falla entera y Auth se revierte", async () => {
    m.tablaAlias.existe = true;
    escrituraNormal((sql) => {
      if (sql.includes("INSERT INTO user_email_aliases")) throw Object.assign(new Error("dup"), { code: "23505" });
      return undefined;
    });
    const r = await editarContactoAndi(ID, entrada, ADMIN, false);
    expect(r).toMatchObject({ estado: "error", codigo: 502 });
    expect(m.cambiarAuth).toHaveBeenLastCalledWith(SB, "viejo@x.com");
    expect(m.cerrar).toHaveBeenCalledWith(7, expect.objectContaining({ resultado: "error" }));
  });

  it("si la fila está ocupada (lock_timeout) no escribe users y revierte Auth", async () => {
    escrituraNormal((sql) => {
      if (sql.includes("FOR NO KEY UPDATE")) throw Object.assign(new Error("lock"), { code: "55P03" });
      return undefined;
    });
    const r = await editarContactoAndi(ID, entrada, ADMIN, false);
    expect(r).toMatchObject({ estado: "error", codigo: 502 });
    expect(sqlsEscritura().some((q) => q.includes("UPDATE users"))).toBe(false);
    expect(m.cambiarAuth).toHaveBeenLastCalledWith(SB, "viejo@x.com");
  });

  it("si falla cambiar Auth no toca users", async () => {
    m.cambiarAuth.mockRejectedValueOnce(new Error("sin red"));
    m.correoEnAuth.mockReset();
    m.correoEnAuth.mockResolvedValue("viejo@x.com");
    const r = await editarContactoAndi(ID, entrada, ADMIN, false);
    expect(r).toMatchObject({ estado: "error", codigo: 502 });
    expect(m.escritura).not.toHaveBeenCalled();
    expect(m.cambiarAuth).toHaveBeenCalledTimes(1);
  });

  it("sin cuenta de Auth (supabase_id nulo) cambia solo la ficha", async () => {
    const sinAuth = { ...previo, supabase_id: null };
    m.lectura.mockImplementation(async (sql: string) => comunes(sql) ?? (sql.includes("FROM users WHERE id") ? { rows: [sinAuth] } : { rowCount: 0, rows: [{ n: 0 }] }));
    escrituraNormal((sql) => (sql.includes("FOR NO KEY UPDATE") ? { rows: [sinAuth] } : undefined));
    const r = await editarContactoAndi(ID, entrada, ADMIN, false);
    expect(r.estado).toBe("ok");
    expect(m.correoEnAuth).not.toHaveBeenCalled();
    expect(m.cambiarAuth).not.toHaveBeenCalled();
  });

  it("sin la tabla de alias no toma candados ni toca user_email_aliases", async () => {
    const r = await editarContactoAndi(ID, entrada, ADMIN, false);
    expect(r).toMatchObject({ estado: "ok", migrados: { aliasGuardado: false } });
    expect(sqlsEscritura().some((q) => /advisory|user_email_aliases/.test(q))).toBe(false);
  });

  it("no guarda correos en el detalle de la auditoría", async () => {
    fallaEscritura(Object.assign(new Error("Key (email)=(nuevo@x.com) already exists"), { code: "23505" }));
    await editarContactoAndi(ID, entrada, ADMIN, false);
    expect(m.cerrar).toHaveBeenCalledWith(7, expect.objectContaining({ detalle: "23505" }));
  });
});
