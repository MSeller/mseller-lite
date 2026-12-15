import type {
  ConsolidadoDistribucion,
  ConsolidadoProducto,
  ConsolidadoZona,
} from "../types/preparacion";

/** How the picking list is laid out: the route totalized by zone, or one group per order. */
export type PickingMode = "total" | "pedido";

/** Section title of one order: number and customer, e.g. "Pedido 1234 · Colmado Alfa". */
export type PedidoTitleFormatter = (noPedido: string, cliente?: string) => string;

interface Group {
  title: string;
  sortKey: [number, string, string];
  productos: ConsolidadoProducto[];
}

const pushLine = (
  groups: Map<string, Group>,
  key: string,
  make: () => Omit<Group, "productos">,
  producto: ConsolidadoProducto,
  cantidad: number,
  distribucion: ConsolidadoDistribucion[]
) => {
  let group = groups.get(key);
  if (!group) {
    group = { ...make(), productos: [] };
    groups.set(key, group);
  }
  group.productos.push({ ...producto, cantidadTotal: cantidad, distribucion });
};

const compareKeys = (a: Group, b: Group) =>
  a.sortKey[0] - b.sortKey[0] ||
  a.sortKey[1].localeCompare(b.sortKey[1]) ||
  a.sortKey[2].localeCompare(b.sortKey[2]);

/**
 * Regroups the consolidated picking list (zone → product) into one group per order: each
 * group lists the products of that order with only that order's quantity. Products keep
 * their code, so confirming one is still the same per-product confirmation as in the
 * totalized view.
 *
 * Uses the per-order breakdown (`pedidos`) when the backend sends it, sorted by delivery
 * sequence. A backend without it only reports the split per client, so the fallback groups
 * by client — two orders of one client on the route then show as one group.
 */
export function groupConsolidadoByPedido(
  zonas: ConsolidadoZona[],
  formatPedidoTitle: PedidoTitleFormatter
): ConsolidadoZona[] {
  const groups = new Map<string, Group>();
  const porPedido = zonas.some((z) => z.productos.some((p) => Array.isArray(p.pedidos)));

  for (const zona of zonas) {
    for (const producto of zona.productos) {
      if (porPedido) {
        for (const pedido of producto.pedidos ?? []) {
          if (!(pedido.cantidad > 0)) continue;
          const nombre = pedido.nombreCliente?.trim() || undefined;
          pushLine(
            groups,
            pedido.noPedidoStr,
            () => ({
              title: formatPedidoTitle(pedido.noPedidoStr, nombre ?? pedido.codigoCliente),
              sortKey: [pedido.secuenciaEntrega, "", pedido.noPedidoStr],
            }),
            producto,
            pedido.cantidad,
            [{ codigoCliente: pedido.codigoCliente, nombreCliente: nombre, cantidad: pedido.cantidad }]
          );
        }
      } else {
        for (const dist of producto.distribucion ?? []) {
          if (!(dist.cantidad > 0)) continue;
          const nombre = dist.nombreCliente?.trim() || undefined;
          pushLine(
            groups,
            dist.codigoCliente,
            () => ({
              // The code keeps two customers with the same name apart (it is also the collapse key).
              title: nombre ? `${nombre} · ${dist.codigoCliente}` : dist.codigoCliente,
              sortKey: [0, (nombre ?? dist.codigoCliente).toLocaleLowerCase(), dist.codigoCliente],
            }),
            producto,
            dist.cantidad,
            [dist]
          );
        }
      }
    }
  }

  return [...groups.values()]
    .sort(compareKeys)
    .map(({ title, productos }) => ({ zonaNombre: title, productos }));
}
