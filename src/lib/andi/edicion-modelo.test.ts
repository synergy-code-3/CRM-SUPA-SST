import { describe, expect, it } from "vitest";
import { camposCambiados, normalizarTelefono, validarCambioCorreo, validarContacto, variantesTelefono } from "./edicion-modelo";

const base = { nombre: "Ana Pérez", email: "Ana@Correo.com ", telefono: "+52 55 1234 5678" };

describe("validarContacto", () => {
  it("normaliza correo en minúsculas y teléfono sin separadores", () => {
    expect(validarContacto(base)).toEqual({
      ok: true,
      valor: { nombre: "Ana Pérez", email: "ana@correo.com", telefono: "+525512345678" },
    });
  });

  it("acepta teléfono vacío como null", () => {
    const r = validarContacto({ ...base, telefono: "  " });
    expect(r.ok && r.valor.telefono).toBeNull();
  });

  it.each([["A"], [" "], ["x".repeat(81)], ["Ana <b>"], ["Ana\u0000"]])("rechaza nombre inválido %#", (nombre) => {
    expect(validarContacto({ ...base, nombre }).ok).toBe(false);
  });

  it.each([["sin-arroba"], ["a@b"], [""], ["a@@b.com"], ["a<b>@x.com"], ["a b@x.com"], ["a\"@x.com"], [`${"a".repeat(250)}@x.com`]])("rechaza correo %#", (email) => {
    expect(validarContacto({ ...base, email }).ok).toBe(false);
  });

  it.each([["5512345678"], ["+0123456789"], ["+52abc"], ["+521"]])("rechaza teléfono %s", (telefono) => {
    expect(validarContacto({ ...base, telefono }).ok).toBe(false);
  });

  it("acepta un teléfono heredado sin + si no se tocó, pero no uno nuevo así", () => {
    const r = validarContacto({ ...base, telefono: "5215512345678" }, "5215512345678");
    expect(r.ok && r.valor.telefono).toBe("5215512345678");
    expect(validarContacto({ ...base, telefono: "5215599999999" }, "5215512345678").ok).toBe(false);
  });

  it("no revienta con entradas que no son objeto o con tipos raros", () => {
    expect(validarContacto(null).ok).toBe(false);
    expect(validarContacto({ nombre: 5, email: {}, telefono: [] }).ok).toBe(false);
  });
});

describe("camposCambiados", () => {
  const actual = { nombre: "Ana", email: "ana@x.com", telefono: null };
  it("sin cambios", () => expect(camposCambiados(actual, { ...actual })).toEqual([]));
  it("detecta cada campo", () => {
    expect(camposCambiados(actual, { nombre: "Ana B", email: "b@x.com", telefono: "+525512345678" })).toEqual(["nombre", "email", "telefono"]);
  });
  it("ignora mayúsculas del correo guardado", () => {
    expect(camposCambiados({ ...actual, email: "ANA@x.com" }, actual)).toEqual([]);
  });
});

describe("telefono", () => {
  it("normalizarTelefono quita separadores", () => expect(normalizarTelefono("(55) 1234-5678")).toBe("5512345678"));
  it("variantes con y sin +", () => expect(variantesTelefono("+525512345678")).toEqual(["+525512345678", "525512345678"]));
});

describe("validarCambioCorreo", () => {
  it("acepta confirmación igual (sin importar mayúsculas/espacios) y motivo", () => {
    expect(validarCambioCorreo({ emailConfirmacion: " Nuevo@X.com", motivo: "Lo pidió por WhatsApp" }, "nuevo@x.com")).toEqual({ ok: true, motivo: "Lo pidió por WhatsApp" });
  });
  it("rechaza confirmación distinta o vacía", () => {
    expect(validarCambioCorreo({ emailConfirmacion: "nuevo@x.co", motivo: "motivo largo" }, "nuevo@x.com").ok).toBe(false);
    expect(validarCambioCorreo({ motivo: "motivo largo" }, "nuevo@x.com").ok).toBe(false);
  });
  it.each([[""], ["abc"], ["x".repeat(301)], ["con\u0000control"]])("rechaza motivo inválido %#", (motivo) => {
    expect(validarCambioCorreo({ emailConfirmacion: "nuevo@x.com", motivo }, "nuevo@x.com").ok).toBe(false);
  });
});
