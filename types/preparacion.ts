// =============================================
// Preparación (O2D Wave Picking) Types
// =============================================

/** Route status in the O2D workflow */
export type RutaPreparacionStatus =
  | "borrador"
  | "confirmada"
  | "en_preparacion"
  | "lista_despacho"
  | "en_ruta"
  | "completada"
  | "cancelada";

/** Route summary shown in the Preparación tab list */
/**
 * Office invoicing state of a route in `lista_despacho` (MSE-255). After picking, the office
 * generates the invoices ("Generar Facturas") and then releases them to the driver ("Asignar
 * Facturas"); only then may the truck be loaded. Both are absent on a backend older than
 * MSE-255 — see `cargaHabilitada` in utils/routeLoading.
 */
export interface FacturacionFlags {
  /** The office generated the route's invoices. */
  facturasGeneradas?: boolean;
  /** The office released the invoices to the driver: the truck may be loaded. */
  facturasAsignadas?: boolean;
}

export interface RutaPreparacion extends FacturacionFlags {
  rutaId: number;
  noRuta: string;
  status: RutaPreparacionStatus;
  fechaRuta: string;
  distribuidor: string;
  vehiculo: string;
  totalPedidos: number;
  totalProductos: number;
  productosPreparados: number;
}

// ---- M1: Consolidated Picking ----

export interface ConsolidadoDistribucion {
  codigoCliente: string;
  nombreCliente?: string;
  cantidad: number;
}

/** One order's demand for a product. */
export interface ConsolidadoPedido {
  noPedidoStr: string;
  secuenciaEntrega: number;
  codigoCliente: string;
  nombreCliente?: string | null;
  cantidad: number;
}

export interface ConsolidadoProducto {
  codigoProducto: string;
  nombreProducto: string;
  ubicacion?: string;
  cantidadTotal: number;
  unidad?: string;
  /** Per client: what product confirmation distributes. */
  distribucion: ConsolidadoDistribucion[];
  /** Per order, by delivery sequence. Absent on a backend older than this field. */
  pedidos?: ConsolidadoPedido[];
  /** Quantity already prepared, summed across orders (MSE-257). Absent on older backends. */
  cantidadPreparada?: number;
  /**
   * Every order line with this product has a picking confirmation (MSE-257). Absent on
   * older backends — treated as not confirmed.
   */
  confirmado?: boolean;
}

export interface ConsolidadoZona {
  zonaId?: number;
  zonaNombre: string;
  productos: ConsolidadoProducto[];
}

export interface ConsolidadoResponse {
  rutaId: number;
  noRuta: string;
  /**
   * Route status (MSE-257). Picking is only open while confirmada / en_preparacion; see
   * `preparacionAbierta` in utils/routeLoading. Absent on older backends.
   */
  status?: RutaPreparacionStatus;
  zonas: ConsolidadoZona[];
}

// ---- M2: Confirm & Distribute ----

export interface DistribucionCliente {
  codigoCliente: string;
  cantidad: number;
}

export interface ConfirmarProductoRequest {
  rutaId: number;
  codigoProducto: string;
  cantidadTotal: number;
  distribucion?: DistribucionCliente[];
  observacion?: string;
}

// ---- M4: Summary ----

export interface SummaryProducto {
  codigoProducto: string;
  descripcion: string;
  cantidadSolicitada: number;
  cantidadConfirmada: number;
  unidad: string;
}

export interface SummaryZona {
  zona: string;
  productos: SummaryProducto[];
}

export interface SummaryClienteProducto {
  codigoProducto: string;
  descripcion: string;
  cantidadSolicitada: number;
  cantidadConfirmada: number;
}

export interface SummaryCliente {
  codigoCliente: string;
  nombreCliente: string;
  productos: SummaryClienteProducto[];
}

export interface SummaryResponse {
  rutaId: number;
  noRuta: string;
  zonas: SummaryZona[];
  clientes: SummaryCliente[];
}

// ---- M5: Truck Loading (Carga) ----

export interface CargaProducto {
  codigoProducto: string;
  descripcion: string;
  cantidad: number;
  unidad: string;
}

export interface CargaCliente {
  rutaDetalleId: number;
  codigoCliente: string;
  nombreCliente: string;
  direccion?: string | null;
  referenciaDireccion?: string | null;
  /**
   * The invoice number the driver is loading. Real once the office has generated and assigned
   * the invoices (MSE-255); until then the carga endpoints answer 409 ESPERANDO_FACTURACION.
   */
  noFactura: string;
  noPedidoStr: string;
  secuenciaEntrega: number;
  totalBultos: number;
  confirmado: boolean;
  /** True when this invoice was confirmed loaded but with a reported shortage. */
  conIncidencia: boolean;
  /** Reason/note captured on confirm-with-issue (or decline). */
  cargaObservacion?: string | null;
  productos: CargaProducto[];
}

export interface CargaResponse extends FacturacionFlags {
  rutaId: number;
  noRuta: string;
  vehiculoPlaca?: string | null;
  vehiculoTipo?: string | null;
  vehiculoDescripcion?: string | null;
  codigoDistribuidor?: string | null;
  nombreDistribuidor?: string | null;
  clientes: CargaCliente[];
  /** Driver load view only: active stops still waiting for an invoice (not listed). 0 on the warehouse view. */
  pendientesFacturar?: number;
}

/** An item that could not be loaded (missing/short) — reported via confirm-with-issue. */
export interface ItemCargaFaltante {
  codigoProducto: string;
  cantidadFaltante: number;
}

/** Body for confirming a load. Send itemsFaltantes to confirm-with-issue. */
export interface ConfirmarCargaBody {
  items?: ItemCargaConfirmacion[];
  itemsFaltantes?: ItemCargaFaltante[];
  observacion?: string;
}

export interface ConfirmarCargaResponse {
  confirmado: boolean;
  totalClientes: number;
  clientesConfirmados: number;
  rutaDespachada: boolean;
}

export interface ItemCargaConfirmacion {
  codigoProducto: string;
  cantidadCargada: number;
}
