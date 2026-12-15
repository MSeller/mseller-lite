import { describe, expect, it } from "@jest/globals";

import type { ConsolidadoZona } from "../../types/preparacion";
import {
  estadoProductos,
  lineKey,
  lineasGuardadas,
  pedidosDeConsolidado,
  type PedidoPicking,
} from "../pickingGroups";

const rows = (pedidos: PedidoPicking[]) =>
  pedidos.map((p) => [p.key, p.nombreCliente ?? null, p.productos.map((x) => [x.codigoProducto, x.cantidadTotal])]);

// A backend without `pedidos`: the split is per client only.
const porCliente: ConsolidadoZona[] = [
  {
    zonaNombre: "Secos",
    productos: [
      {
        codigoProducto: "CAS",
        nombreProducto: "Casabe",
        cantidadTotal: 3,
        unidad: "UND",
        distribucion: [
          { codigoCliente: "C2", nombreCliente: "Colmado Beta", cantidad: 2 },
          { codigoCliente: "C1", nombreCliente: "Colmado Alfa", cantidad: 1 },
        ],
      },
    ],
  },
  {
    zonaNombre: "Galletas",
    productos: [
      {
        codigoProducto: "GAL",
        nombreProducto: "Galletas",
        cantidadTotal: 2,
        distribucion: [
          { codigoCliente: "C1", nombreCliente: "Colmado Alfa", cantidad: 2 },
          { codigoCliente: "C3", cantidad: 0 },
        ],
      },
    ],
  },
];

// The same route from a backend that sends `pedidos`: C1 has two orders.
const porPedido: ConsolidadoZona[] = [
  {
    zonaNombre: "Secos",
    productos: [
      {
        ...porCliente[0].productos[0],
        cantidadTotal: 7,
        pedidos: [
          { noPedidoStr: "V1-0002", secuenciaEntrega: 1, codigoCliente: "C2", nombreCliente: "Colmado Beta", direccion: " Calle 5 #12 ", ciudad: "Santiago", cantidad: 2 },
          { noPedidoStr: "V1-0003", secuenciaEntrega: 2, codigoCliente: "C1", nombreCliente: "Colmado Alfa", cantidad: 4 },
          { noPedidoStr: "V1-0001", secuenciaEntrega: 3, codigoCliente: "C1", nombreCliente: "Colmado Alfa", cantidad: 1 },
        ],
      },
    ],
  },
  {
    zonaNombre: "Galletas",
    productos: [
      {
        ...porCliente[1].productos[0],
        pedidos: [
          { noPedidoStr: "V1-0001", secuenciaEntrega: 3, codigoCliente: "C1", nombreCliente: "Colmado Alfa", cantidad: 2 },
          { noPedidoStr: "V1-0009", secuenciaEntrega: 4, codigoCliente: "C3", cantidad: 0 },
        ],
      },
    ],
  },
];

describe("pedidosDeConsolidado", () => {
  it("lists the orders in delivery sequence with their customer and address", () => {
    const pedidos = pedidosDeConsolidado(porPedido);

    expect(rows(pedidos)).toEqual([
      ["V1-0002", "Colmado Beta", [["CAS", 2]]],
      ["V1-0003", "Colmado Alfa", [["CAS", 4]]],
      ["V1-0001", "Colmado Alfa", [["CAS", 1], ["GAL", 2]]],
    ]);
    expect(pedidos[0]).toMatchObject({
      noPedidoStr: "V1-0002",
      secuenciaEntrega: 1,
      codigoCliente: "C2",
      direccion: "Calle 5 #12",
      ciudad: "Santiago",
    });
    expect(pedidos[1].direccion).toBeUndefined();
    expect(pedidos[0].productos[0].unidad).toBe("UND");
  });

  it("leaves a blank customer name out so the code can stand in", () => {
    const pedidos = pedidosDeConsolidado([
      {
        zonaNombre: "Z",
        productos: [
          {
            codigoProducto: "P",
            nombreProducto: "P",
            cantidadTotal: 1,
            distribucion: [],
            pedidos: [{ noPedidoStr: "7", secuenciaEntrega: 1, codigoCliente: "C9", nombreCliente: " ", cantidad: 1 }],
          },
        ],
      },
    ]);
    expect(pedidos[0]).toMatchObject({ key: "7", codigoCliente: "C9", nombreCliente: undefined });
  });

  it("falls back to one entry per customer on a backend without pedidos", () => {
    const pedidos = pedidosDeConsolidado(porCliente);

    expect(rows(pedidos)).toEqual([
      ["C1", "Colmado Alfa", [["CAS", 1], ["GAL", 2]]],
      ["C2", "Colmado Beta", [["CAS", 2]]],
    ]);
    expect(pedidos[0].noPedidoStr).toBeUndefined();
  });
});

describe("estadoProductos", () => {
  const casabe = {
    codigoProducto: "CAS",
    nombreProducto: "Casabe",
    cantidadTotal: 7,
    distribucion: [],
    pedidos: [
      { noPedidoStr: "P1", secuenciaEntrega: 1, codigoCliente: "C1", cantidad: 3 },
      { noPedidoStr: "P2", secuenciaEntrega: 2, codigoCliente: "C2", cantidad: 4, cantidadPreparada: 4 },
    ],
  } as any;
  const vacio = { confirmados: new Set<string>(), sinExistencia: new Set<string>(), cantidades: {} };

  it("reads the saved lines and needs every order before the product is done", () => {
    const guardadas = lineasGuardadas([{ productos: [casabe] }] as unknown as ConsolidadoZona[]);
    expect(guardadas).toEqual({ [lineKey("P2", "CAS")]: 4 });
    expect(estadoProductos([casabe], guardadas, vacio).confirmados.has("CAS")).toBe(false);

    const todas = { ...guardadas, [lineKey("P1", "CAS")]: 2 };
    const estado = estadoProductos([casabe], todas, vacio);
    expect(estado.confirmados.has("CAS")).toBe(true);
    expect(estado.cantidades.CAS).toBe(6);
    expect(estado.sinExistencia.has("CAS")).toBe(false);
  });

  it("is out of stock when every order was confirmed at 0, and keeps route-wide confirmations", () => {
    const ceros = { [lineKey("P1", "CAS")]: 0, [lineKey("P2", "CAS")]: 0 };
    expect(estadoProductos([casabe], ceros, vacio).sinExistencia.has("CAS")).toBe(true);

    const ruta = { confirmados: new Set(["CAS"]), sinExistencia: new Set<string>(), cantidades: { CAS: 7 } };
    const estado = estadoProductos([casabe], {}, ruta);
    expect(estado.confirmados.has("CAS")).toBe(true);
    expect(estado.cantidades.CAS).toBe(7);
  });
});
