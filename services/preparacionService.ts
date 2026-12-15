import {
  CargaResponse,
  ConfirmarCargaBody,
  ConfirmarCargaResponse,
  ConfirmarProductoRequest,
  ConsolidadoResponse,
  RutaPreparacion,
  SummaryResponse,
} from "../types/preparacion";
import { restClient } from "./api";
import { MOCK_RUTAS_PREPARACION } from "./mocks/routesFixtures";

/**
 * Preparación Service — handles all O2D wave-picking API calls.
 * All endpoints target Consumo.Api (/consumo/preparacion).
 */
/** Development builds started with `EXPO_PUBLIC_MOCK_ROUTES=true` list sample routes. */
const MOCK_ROUTES = __DEV__ && process.env.EXPO_PUBLIC_MOCK_ROUTES === "true";

class PreparacionService {
  private readonly baseEndpoint = "/consumo/preparacion";

  /** List routes available for picking (en_preparacion / lista_despacho) */
  async getRutasPreparacion(): Promise<RutaPreparacion[]> {
    if (MOCK_ROUTES) return MOCK_RUTAS_PREPARACION;
    const response = await restClient.get<RutaPreparacion[]>(
      `${this.baseEndpoint}/rutas`
    );
    return response.data;
  }

  /** M1 — Get consolidated picking list grouped by zone */
  async getConsolidado(rutaId: number): Promise<ConsolidadoResponse> {
    const response = await restClient.get<ConsolidadoResponse>(
      `${this.baseEndpoint}/${rutaId}/consolidado`
    );
    return response.data;
  }

  /** M2 — Confirm picked product and distribute across clients */
  async confirmarProducto(data: ConfirmarProductoRequest): Promise<void> {
    await restClient.post(`${this.baseEndpoint}/confirmar-producto`, data);
  }

  /** Mark route preparation as complete */
  async completarPreparacion(rutaId: number): Promise<void> {
    await restClient.post(`${this.baseEndpoint}/${rutaId}/completar`);
  }

  /** M4 — Get preparation summary (zone + per-client breakdown) */
  async getSummary(rutaId: number): Promise<SummaryResponse> {
    const response = await restClient.get<SummaryResponse>(
      `${this.baseEndpoint}/${rutaId}/resumen`
    );
    return response.data;
  }

  /**
   * M5 — Truck loading view (LIFO order). Answers 409 ESPERANDO_FACTURACION until the office
   * assigns the invoices to the driver (MSE-255).
   */
  async getCarga(rutaId: number): Promise<CargaResponse> {
    const response = await restClient.get<CargaResponse>(
      `${this.baseEndpoint}/${rutaId}/carga`
    );
    return response.data;
  }

  /**
   * M5 — Confirm one invoice is loaded. Pass itemsFaltantes to confirm-with-issue (report a
   * shortage). Driver only (`confirmLoad`); 409 ESPERANDO_FACTURACION before the invoices are assigned.
   */
  async confirmarCarga(
    rutaId: number,
    rutaDetalleId: number,
    body?: ConfirmarCargaBody
  ): Promise<ConfirmarCargaResponse> {
    const { data } = await restClient.post<ConfirmarCargaResponse>(
      `${this.baseEndpoint}/${rutaId}/confirmar-carga/${rutaDetalleId}`,
      body ?? undefined
    );
    return data;
  }

  /**
   * Decline (hold back) one invoice at load time — excluded from this route. Driver only
   * (`confirmLoad`); 409 ESPERANDO_FACTURACION before the invoices are assigned.
   */
  async rechazarCarga(
    rutaId: number,
    rutaDetalleId: number,
    observacion?: string
  ): Promise<ConfirmarCargaResponse> {
    const { data } = await restClient.post<ConfirmarCargaResponse>(
      `${this.baseEndpoint}/${rutaId}/rechazar-carga/${rutaDetalleId}`,
      observacion ? { observacion } : undefined
    );
    return data;
  }
}

export const preparacionService = new PreparacionService();
