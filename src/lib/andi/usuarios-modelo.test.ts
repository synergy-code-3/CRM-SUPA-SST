import { describe, expect, it } from "vitest";
import { etiquetaPermiso, etiquetaRol, parsearParamsUsuarios } from "./usuarios-modelo";

describe("etiquetaRol", () => {
  it("traduce los roles conocidos", () => {
    expect(etiquetaRol("ADMIN")).toBe("Administrador");
    expect(etiquetaRol("INSTRUCTOR")).toBe("Instructor");
    expect(etiquetaRol("STUDENT")).toBe("Estudiante con permisos");
  });
  it("deja pasar un rol desconocido", () => {
    expect(etiquetaRol("OTRO")).toBe("OTRO");
  });
});

describe("etiquetaPermiso", () => {
  it("traduce los permisos conocidos", () => {
    expect(etiquetaPermiso("SUPPORT_INBOX")).toBe("Bandeja de soporte");
    expect(etiquetaPermiso("FINANCE")).toBe("Finanzas");
  });
  it("deja pasar un permiso desconocido", () => {
    expect(etiquetaPermiso("NUEVO_PERMISO")).toBe("NUEVO_PERMISO");
  });
});

describe("parsearParamsUsuarios", () => {
  const vacio = { q: "", rol: "todos", permisos: [], pagina: 1, tamano: 100 };
  it("usa valores por defecto", () => {
    expect(parsearParamsUsuarios(new URLSearchParams())).toEqual(vacio);
  });
  it("acepta rol y permisos válidos", () => {
    const p = parsearParamsUsuarios(new URLSearchParams("rol=ADMIN&permisos=FINANCE,SALES&q=ana"));
    expect(p).toMatchObject({ rol: "ADMIN", permisos: ["FINANCE", "SALES"], q: "ana" });
  });
  it("descarta roles inválidos y permisos con formato raro", () => {
    const p = parsearParamsUsuarios(new URLSearchParams("rol=ROOT&permisos=FINANCE,drop table;,sales"));
    expect(p.rol).toBe("todos");
    expect(p.permisos).toEqual(["FINANCE"]);
  });
  it("topa la página y el tamaño, e ignora búsquedas de un carácter", () => {
    const p = parsearParamsUsuarios(new URLSearchParams("q=a&pagina=99999&tamano=9999"));
    expect(p).toMatchObject({ q: "", pagina: 1000, tamano: 100 });
  });
});
