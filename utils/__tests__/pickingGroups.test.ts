import { describe, expect, it } from "@jest/globals";

import type { ConsolidadoZona } from "../../types/preparacion";
import { groupConsolidadoByPedido } from "../pickingGroups";

const title = (noPedido: string, cliente?: string) => `Pedido ${noPedido} · ${cliente}`;
const rows = (groups: ConsolidadoZona[]) =>
  groups.map((g) => [g.zonaNombre, g.productos.map((p) => [p.codigoProducto, p.cantidadTotal])]);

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
          { noPedidoStr: "V1-0002", secuenciaEntrega: 1, codigoCliente: "C2", nombreCliente: "Colmado Beta", cantidad: 2 },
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

describe("groupConsolidadoByPedido", () => {
  it("groups by order in delivery sequence when the backend sends pedidos", () => {
    const groups = groupConsolidadoByPedido(porPedido, title);

    expect(rows(groups)).toEqual([
      ["Pedido V1-0002 · Colmado Beta", [["CAS", 2]]],
      ["Pedido V1-0003 · Colmado Alfa", [["CAS", 4]]],
      ["Pedido V1-0001 · Colmado Alfa", [["CAS", 1], ["GAL", 2]]],
    ]);
    expect(groups[0].productos[0].unidad).toBe("UND");
  });

  it("titles an order without a customer name by its code", () => {
    const groups = groupConsolidadoByPedido(
      [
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
      ],
      title
    );
    expect(groups.map((g) => g.zonaNombre)).toEqual(["Pedido 7 · C9"]);
  });

  it("falls back to one group per client on a backend without pedidos", () => {
    const groups = groupConsolidadoByPedido(porCliente, title);

    expect(rows(groups)).toEqual([
      ["Colmado Alfa · C1", [["CAS", 1], ["GAL", 2]]],
      ["Colmado Beta · C2", [["CAS", 2]]],
    ]);
  });
});
