import { describe, expect, it } from "@jest/globals";

import {
  cargaHabilitada,
  estadoFacturacion,
  isEsperandoFacturacion,
} from "../routeLoading";

describe("cargaHabilitada", () => {
  it("unlocks loading once the invoices are assigned to the driver", () => {
    expect(cargaHabilitada({ facturasGeneradas: true, facturasAsignadas: true })).toBe(true);
  });

  it("keeps loading locked while the invoices are not assigned", () => {
    expect(cargaHabilitada({ facturasGeneradas: false, facturasAsignadas: false })).toBe(false);
    expect(cargaHabilitada({ facturasGeneradas: true, facturasAsignadas: false })).toBe(false);
  });

  it("allows loading when an older backend sends no flag", () => {
    expect(cargaHabilitada({})).toBe(true);
  });

  it("is false without data", () => {
    expect(cargaHabilitada(null)).toBe(false);
    expect(cargaHabilitada(undefined)).toBe(false);
  });
});

describe("estadoFacturacion", () => {
  it("distinguishes waiting, generated and assigned", () => {
    expect(estadoFacturacion({ facturasGeneradas: false, facturasAsignadas: false })).toBe("esperando");
    expect(estadoFacturacion({ facturasGeneradas: true, facturasAsignadas: false })).toBe("generadas");
    expect(estadoFacturacion({ facturasGeneradas: true, facturasAsignadas: true })).toBe("asignadas");
  });

  it("treats a missing flag (older backend) as assigned", () => {
    expect(estadoFacturacion({})).toBe("asignadas");
  });
});

describe("isEsperandoFacturacion", () => {
  it("matches the 409 ESPERANDO_FACTURACION response", () => {
    expect(
      isEsperandoFacturacion({
        response: { status: 409, data: { message: "La ruta está esperando facturación", code: "ESPERANDO_FACTURACION" } },
      })
    ).toBe(true);
  });

  it("ignores other conflicts and errors", () => {
    expect(isEsperandoFacturacion({ response: { status: 409, data: { code: "OTRO" } } })).toBe(false);
    expect(isEsperandoFacturacion({ response: { status: 400, data: { code: "ESPERANDO_FACTURACION" } } })).toBe(false);
    expect(isEsperandoFacturacion(new Error("Network Error"))).toBe(false);
    expect(isEsperandoFacturacion(null)).toBe(false);
    expect(isEsperandoFacturacion(undefined)).toBe(false);
  });
});
