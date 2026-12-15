import type {
  ConsolidadoDistribucion,
  ConsolidadoProducto,
  ConsolidadoZona,
} from "../types/preparacion";

/** How the picking list is laid out: the route totalized by zone, or one order at a time. */
export type PickingMode = "total" | "pedido";

/** One order to pick: who it goes to and only its own products and quantities. */
export interface PedidoPicking {
  /** Unique per order (the order number, or the customer code on an older backend). */
  key: string;
  /** Absent on a backend without the per-order breakdown: the group is then a customer. */
  noPedidoStr?: string;
  secuenciaEntrega: number;
  codigoCliente: string;
  nombreCliente?: string;
  direccion?: string;
  ciudad?: string;
  productos: ConsolidadoProducto[];
}

const clean = (text?: string | null) => text?.trim() || undefined;

const pushLine = (
  pedidos: Map<string, PedidoPicking>,
  make: () => Omit<PedidoPicking, "productos">,
  key: string,
  producto: ConsolidadoProducto,
  cantidad: number,
  distribucion: ConsolidadoDistribucion[]
) => {
  let pedido = pedidos.get(key);
  if (!pedido) {
    pedido = { ...make(), productos: [] };
    pedidos.set(key, pedido);
  }
  pedido.productos.push({ ...producto, cantidadTotal: cantidad, distribucion });
};

/**
 * Splits the consolidated picking list (zone → product) into the route's orders, in
 * delivery sequence: each carries its customer, delivery address and only that order's
 * products and quantities. Products keep their code, so confirming one is still the same
 * per-product confirmation as in the totalized view.
 *
 * Uses the per-order breakdown (`pedidos`) when the backend sends it. A backend without it
 * only reports the split per client, so the fallback is one entry per customer, sorted by
 * name — two orders of one customer then show as one.
 */
export function pedidosDeConsolidado(zonas: ConsolidadoZona[]): PedidoPicking[] {
  const pedidos = new Map<string, PedidoPicking>();
  const porPedido = zonas.some((z) => z.productos.some((p) => Array.isArray(p.pedidos)));

  for (const zona of zonas) {
    for (const producto of zona.productos) {
      if (porPedido) {
        for (const pedido of producto.pedidos ?? []) {
          if (!(pedido.cantidad > 0)) continue;
          const nombre = clean(pedido.nombreCliente);
          pushLine(
            pedidos,
            () => ({
              key: pedido.noPedidoStr,
              noPedidoStr: pedido.noPedidoStr,
              secuenciaEntrega: pedido.secuenciaEntrega,
              codigoCliente: pedido.codigoCliente,
              nombreCliente: nombre,
              direccion: clean(pedido.direccion),
              ciudad: clean(pedido.ciudad),
            }),
            pedido.noPedidoStr,
            producto,
            pedido.cantidad,
            [{ codigoCliente: pedido.codigoCliente, nombreCliente: nombre, cantidad: pedido.cantidad }]
          );
        }
      } else {
        for (const dist of producto.distribucion ?? []) {
          if (!(dist.cantidad > 0)) continue;
          pushLine(
            pedidos,
            () => ({
              key: dist.codigoCliente,
              secuenciaEntrega: 0,
              codigoCliente: dist.codigoCliente,
              nombreCliente: clean(dist.nombreCliente),
            }),
            dist.codigoCliente,
            producto,
            dist.cantidad,
            [dist]
          );
        }
      }
    }
  }

  const nameKey = (p: PedidoPicking) => (p.nombreCliente ?? p.codigoCliente).toLocaleLowerCase();
  return [...pedidos.values()].sort(
    (a, b) =>
      a.secuenciaEntrega - b.secuenciaEntrega ||
      (a.noPedidoStr ?? "").localeCompare(b.noPedidoStr ?? "") ||
      nameKey(a).localeCompare(nameKey(b)) ||
      a.codigoCliente.localeCompare(b.codigoCliente)
  );
}
