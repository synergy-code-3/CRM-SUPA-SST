import { describe, expect, it } from "vitest";
import { correosAnteriores, cuentaUnica } from "./correos-anteriores-modelo";

const ed = (antes: string | null, despues: string, en = "2026-12-01T00:00:00Z") => ({ en, antes: antes === null ? null : { email: antes }, despues: { email: despues } });
const correos = (r: { email: string }[]) => r.map((c) => c.email);

describe("correosAnteriores", () => {
  it("lista los correos que la cuenta dejó, del más reciente al más antiguo, sin repetir, con su fecha", () => {
    const r = correosAnteriores([ed("b@x.com", "c@x.com", "2026-12-03T00:00:00Z"), ed("a@x.com", "b@x.com"), ed("A@x.com ", "b@x.com")], "c@x.com", new Set());
    expect(r).toEqual([{ email: "b@x.com", dejadoEn: "2026-12-03T00:00:00Z" }, { email: "a@x.com", dejadoEn: "2026-12-01T00:00:00Z" }]);
  });
  it("no incluye el correo actual (volvió a uno anterior)", () => {
    expect(correos(correosAnteriores([ed("a@x.com", "b@x.com"), ed("b@x.com", "a@x.com")], "a@x.com", new Set()))).toEqual(["b@x.com"]);
  });
  it("excluye correos que tocan a otra persona", () => {
    expect(correosAnteriores([ed("a@x.com", "b@x.com")], "b@x.com", new Set(["a@x.com"]))).toEqual([]);
  });
  it("tolera filas sin correo o con datos raros", () => {
    expect(correosAnteriores([ed(null, "b@x.com"), { antes: { email: 5 }, despues: null }], "b@x.com", new Set())).toEqual([]);
  });
});

describe("cuentaUnica", () => {
  it("una cuenta", () => expect(cuentaUnica(["u1", "u1"])).toBe("u1"));
  it("ambiguo o vacío = ninguna", () => {
    expect(cuentaUnica(["u1", "u2"])).toBeNull();
    expect(cuentaUnica([])).toBeNull();
  });
});
