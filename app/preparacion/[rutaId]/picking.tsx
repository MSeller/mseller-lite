import { useIsFocused } from "@react-navigation/native";
import { useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useState } from "react";
import {
  BackHandler,
  FlatList,
  RefreshControl,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  ActivityIndicator,
  IconButton,
  SegmentedButtons,
  Snackbar,
  Text,
  useTheme,
} from "react-native-paper";
import { gutterFor, type CustomTheme } from "@/constants/Theme";
import { useTranslation } from "@/hooks/useTranslation";
import EmptyState from "../../../components/ui/EmptyState";
import ProgressHeader from "../../../components/preparacion/ProgressHeader";
import ZoneProductList from "../../../components/preparacion/ZoneProductList";
import OrderCard from "../../../components/preparacion/OrderCard";
import OrderFocusHeader from "../../../components/preparacion/OrderFocusHeader";
import ProductCard from "../../../components/preparacion/ProductCard";
import PrepFooter from "../../../components/preparacion/PrepFooter";
import type { RouteHeaderOptions } from "./_layout";
import { preparacionService } from "../../../services/preparacionService";
import {
  ConsolidadoProducto,
  ConsolidadoResponse,
} from "../../../types/preparacion";
import SectionAccessGate from "../../../components/navigation/SectionAccessGate";
import {
  estadoProductos,
  lineasGuardadas,
  lineKey,
  pedidosDeConsolidado,
  type PedidoPicking,
  type PickingMode,
} from "../../../utils/pickingGroups";
import { resolveScannedProduct } from "../../../utils/pickingScan";
import { useBarcodeScanner } from "../../../hooks/useBarcodeScanner";
import BarcodeScanSheet from "../../../components/scan/BarcodeScanSheet";

function PickingScreen() {
  const theme = useTheme() as CustomTheme;
  const { width } = useWindowDimensions();
  const styles = useMemo(() => createStyles(theme, gutterFor(width)), [theme, width]);
  const router = useRouter();
  const { t } = useTranslation();
  const { rutaId, confirmedProduct, confirmedQty, confirmedPedido, nonStock } = useLocalSearchParams<{
    rutaId: string;
    confirmedProduct?: string;
    confirmedQty?: string;
    /** Set when only one order's share was confirmed. */
    confirmedPedido?: string;
    nonStock?: string;
  }>();
  const isFocused = useIsFocused();
  const navigation = useNavigation();
  const numericRutaId = parseInt(rutaId ?? "0", 10);
  const isValidRutaId = Number.isFinite(numericRutaId) && numericRutaId > 0;

  const [data, setData] = useState<ConsolidadoResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Confirmed for the whole route from Totals, this session.
  const [routeQtys, setRouteQtys] = useState<Record<string, number>>({});
  const [routeConfirmed, setRouteConfirmed] = useState<Set<string>>(new Set());
  const [routeNonStock, setRouteNonStock] = useState<Set<string>>(new Set());
  // Confirmed per order line (order + product): what the backend has saved, plus this session.
  const [lineas, setLineas] = useState<Record<string, number>>({});
  // Pickers fill one order at a time; the totals view is a tap away.
  const [mode, setMode] = useState<PickingMode>("pedido");
  const [cameraOpen, setCameraOpen] = useState(false);
  // The order being picked in By order; null shows the list of orders.
  const [pedidoKey, setPedidoKey] = useState<string | null>(null);

  const loadConsolidado = useCallback(async () => {
    if (!isValidRutaId) {
      setError(t("preparacion.invalidRouteId"));
      setLoading(false);
      return;
    }
    try {
      setError("");
      const response = await preparacionService.getConsolidado(numericRutaId);
      setData(response);
      // What each order already has confirmed, so a reload shows the saved state.
      const guardadas = lineasGuardadas(response.zonas);
      setLineas((prev) => ({ ...prev, ...guardadas }));
    } catch (err: any) {
      setError(
        err.response?.data?.message ||
          err.message ||
          t("preparacion.errorLoadingPicking")
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [numericRutaId, isValidRutaId, t]);

  useEffect(() => {
    loadConsolidado();
  }, [loadConsolidado]);

  // Handle confirmed product returning from confirmar-producto screen
  useEffect(() => {
    if (confirmedProduct) {
      const qty = parseFloat(confirmedQty ?? "") || 0;
      if (confirmedPedido) {
        setLineas((prev) => ({ ...prev, [lineKey(confirmedPedido, confirmedProduct)]: qty }));
      } else {
        setRouteConfirmed((prev) => new Set(prev).add(confirmedProduct));
        setRouteQtys((prev) => ({ ...prev, [confirmedProduct]: qty }));
        if (nonStock === "1") {
          setRouteNonStock((prev) => new Set(prev).add(confirmedProduct));
        }
      }
      setSuccess(
        `${confirmedProduct} — ${
          nonStock === "1" ? t("preparacion.ui.nonStock") : t("preparacion.confirmed")
        }`
      );
    }
  }, [confirmedProduct, confirmedQty, confirmedPedido, nonStock, t]);

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    loadConsolidado();
  }, [loadConsolidado]);

  // Route-wide product by code: in the by-order view a row carries only one order's share.
  const productosRuta = useMemo(() => {
    const map = new Map<string, ConsolidadoProducto>();
    data?.zonas.forEach((z) => z.productos.forEach((p) => map.set(p.codigoProducto, p)));
    return map;
  }, [data]);

  // A product is done when it was confirmed for the route, or every order that carries it was.
  const { confirmados: confirmedProducts, sinExistencia: nonStockProducts, cantidades: pickedQtys } =
    useMemo(
      () =>
        estadoProductos(productosRuta.values(), lineas, {
          confirmados: routeConfirmed,
          sinExistencia: routeNonStock,
          cantidades: routeQtys,
        }),
      [lineas, productosRuta, routeConfirmed, routeNonStock, routeQtys]
    );

  // One order's line: its own confirmation, or the product's for the whole route. A customer
  // group from an older backend has no order number, so only the route-wide state applies.
  const lineaListo = useCallback(
    (p: PedidoPicking, codigo: string) =>
      routeConfirmed.has(codigo) || (!!p.noPedidoStr && lineKey(p.noPedidoStr, codigo) in lineas),
    [lineas, routeConfirmed]
  );
  const lineaSinExistencia = useCallback(
    (p: PedidoPicking, codigo: string) =>
      routeNonStock.has(codigo) || (!!p.noPedidoStr && lineas[lineKey(p.noPedidoStr, codigo)] === 0),
    [lineas, routeNonStock]
  );

  const pedidos = useMemo(() => pedidosDeConsolidado(data?.zonas ?? []), [data]);
  const pedidoIndex = pedidoKey ? pedidos.findIndex((p) => p.key === pedidoKey) : -1;
  const pedido: PedidoPicking | null = mode === "pedido" && pedidoIndex >= 0 ? pedidos[pedidoIndex] : null;
  const confirmedIn = useCallback(
    (p: PedidoPicking) => p.productos.filter((x) => lineaListo(p, x.codigoProducto)).length,
    [lineaListo]
  );

  const closePedido = useCallback(() => setPedidoKey(null), []);

  // With an order open, back (the header arrow and Android's button) returns to the list of
  // orders instead of leaving the route.
  useLayoutEffect(() => {
    navigation.setOptions({
      onBackOverride: pedido ? closePedido : undefined,
    } as RouteHeaderOptions);
  }, [navigation, pedido, closePedido]);

  useEffect(() => {
    if (!pedido || !isFocused) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      closePedido();
      return true;
    });
    return () => sub.remove();
  }, [pedido, isFocused, closePedido]);

  const openProduct = useCallback(
    (row: ConsolidadoProducto, scanned = false, enPedido?: PedidoPicking) => {
      // Inside an order with a number, the picker confirms that order's share only, when the
      // backend supports it; an older one confirms the product for the whole route.
      const porPedido = data?.confirmacionPorPedido && enPedido?.noPedidoStr ? enPedido : undefined;
      if (porPedido ? lineaListo(porPedido, row.codigoProducto) : confirmedProducts.has(row.codigoProducto)) {
        return;
      }
      const producto = porPedido ? row : productosRuta.get(row.codigoProducto) ?? row;

      // Navigate to confirmar-producto screen for qty entry and confirmation
      router.push({
        pathname: "/preparacion/[rutaId]/confirmar-producto" as any,
        params: {
          rutaId: rutaId ?? "0",
          codigoProducto: producto.codigoProducto,
          descripcion: producto.nombreProducto,
          cantidadTotal: producto.cantidadTotal.toString(),
          unidad: producto.unidad ?? "",
          // Opened by a scan, the count starts at that one unit.
          scanned: scanned ? "1" : "",
          noPedidoStr: porPedido?.noPedidoStr ?? "",
          cliente: porPedido ? porPedido.nombreCliente ?? porPedido.codigoCliente : "",
        },
      });
    },
    [confirmedProducts, data?.confirmacionPorPedido, lineaListo, productosRuta, rutaId, router]
  );

  const handleProductPress = useCallback((row: ConsolidadoProducto) => openProduct(row), [openProduct]);

  const handleScan = useCallback(
    async (scan: string) => {
      const codigo = await resolveScannedProduct(scan, [...productosRuta.keys()]);
      const producto = codigo ? productosRuta.get(codigo) : undefined;
      if (!producto) {
        setError(t("preparacion.ui.scanNotInRoute", { code: scan.trim() }));
        return;
      }
      // Focused on one order, a product of another order is a mistake to catch.
      const fila = pedido?.productos.find((p) => p.codigoProducto === producto.codigoProducto);
      if (pedido && !fila) {
        setError(
          t("preparacion.ui.scanNotInOrder", {
            name: producto.nombreProducto?.trim() || producto.codigoProducto,
          })
        );
        return;
      }
      if (
        pedido && fila ? lineaListo(pedido, fila.codigoProducto) : confirmedProducts.has(producto.codigoProducto)
      ) {
        setError(
          t("preparacion.ui.scanAlreadyDone", {
            name: producto.nombreProducto?.trim() || producto.codigoProducto,
          })
        );
        return;
      }
      setCameraOpen(false);
      if (pedido && fila) openProduct(fila, true, pedido);
      else openProduct(producto, true);
    },
    [confirmedProducts, lineaListo, openProduct, pedido, productosRuta, t]
  );

  // The Zebra trigger. Off while the confirm screen (also in this navigator) or the camera
  // has the scan, so one read is handled once.
  useBarcodeScanner({ onScan: handleScan, enabled: isFocused && !!data && !cameraOpen, minLength: 2 });


  const totalProductos = useMemo(
    () => data?.zonas.reduce((sum, z) => sum + z.productos.length, 0) ?? 0,
    [data]
  );

  const productosPreparados = confirmedProducts.size;

  const refreshControl = <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />;

  const listHeader = (
    <View>
      <ProgressHeader
        totalProductos={totalProductos}
        productosPreparados={productosPreparados}
        noRuta={data?.noRuta ?? `#${rutaId}`}
      />
      {!!data && (
        <View style={styles.toolbar}>
          <SegmentedButtons
            value={mode}
            onValueChange={(value) => setMode(value as PickingMode)}
            density="medium"
            style={styles.modeSwitch}
            // Same brand tone as the documents filter, so the active view reads as selected.
            theme={{
              colors: {
                secondaryContainer: theme.colors.primaryContainer,
                onSecondaryContainer: theme.colors.onPrimaryContainer,
              },
            }}
            buttons={[
              {
                value: "total",
                label: t("preparacion.ui.modeTotal"),
                icon: "sigma",
              },
              {
                value: "pedido",
                label: t("preparacion.ui.modeByOrder"),
                icon: "clipboard-list-outline",
              },
            ]}
          />
          <IconButton
            icon="barcode-scan"
            mode="contained-tonal"
            onPress={() => setCameraOpen(true)}
            accessibilityLabel={t("preparacion.ui.scan")}
            style={styles.scanButton}
          />
        </View>
      )}
    </View>
  );

  const listEmpty =
    // Without data the snackbar alone left an empty page; the failure gets its own state.
    !data && !!error ? (
      <EmptyState
        icon="alert-circle-outline"
        title={t("preparacion.errorLoadingPicking")}
        message={error}
        action={{ label: t("common.retry"), icon: "refresh", onPress: loadConsolidado }}
      />
    ) : undefined;

  if (loading) {
    return (
      <SafeAreaView style={styles.centered} edges={["left", "right"]}>
        <ActivityIndicator size="large" color={theme.custom.colors.tint} />
        <Text style={styles.loadingText}>{t("preparacion.loadingPicking")}</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={["left", "right"]}>
      {mode === "total" ? (
        <ZoneProductList
          zonas={data?.zonas ?? []}
          pickedQtys={pickedQtys}
          confirmedProducts={confirmedProducts}
          nonStockProducts={nonStockProducts}
          confirmingZone={null}
          onProductPress={handleProductPress}
          refreshControl={refreshControl}
          ListHeaderComponent={listHeader}
          ListEmptyComponent={listEmpty}
        />
      ) : pedido ? (
        <>
          <FlatList
            // One order on screen: the customer and address on top, then only its products.
            key={pedido.key}
            data={pedido.productos}
            keyExtractor={(p) => p.codigoProducto}
            refreshControl={refreshControl}
            ListHeaderComponent={
              <OrderFocusHeader
                pedido={pedido}
                position={pedidoIndex + 1}
                count={pedidos.length}
                confirmed={confirmedIn(pedido)}
                onAllOrders={closePedido}
              />
            }
            renderItem={({ item }) => (
              <ProductCard
                producto={item}
                // Every row here is this order's; the header already says whose.
                qtyLabel={null}
                isConfirmed={lineaListo(pedido, item.codigoProducto)}
                isNonStock={lineaSinExistencia(pedido, item.codigoProducto)}
                onConfirm={() => openProduct(item, false, pedido)}
              />
            )}
          />
          <PrepFooter
            label={
              pedidoIndex < pedidos.length - 1
                ? t("preparacion.ui.nextOrder")
                : t("preparacion.ui.allOrders")
            }
            icon={pedidoIndex < pedidos.length - 1 ? "arrow-right" : "format-list-bulleted"}
            onPress={() =>
              pedidoIndex < pedidos.length - 1
                ? setPedidoKey(pedidos[pedidoIndex + 1].key)
                : closePedido()
            }
            secondary={
              pedidoIndex > 0
                ? {
                    label: t("preparacion.ui.previousOrder"),
                    onPress: () => setPedidoKey(pedidos[pedidoIndex - 1].key),
                  }
                : undefined
            }
          />
        </>
      ) : (
        <FlatList
          data={pedidos}
          keyExtractor={(p) => p.key}
          refreshControl={refreshControl}
          ListHeaderComponent={listHeader}
          ListEmptyComponent={listEmpty}
          renderItem={({ item, index }) => (
            <OrderCard
              pedido={item}
              position={index + 1}
              confirmed={confirmedIn(item)}
              onPress={() => setPedidoKey(item.key)}
            />
          )}
        />
      )}

      <Snackbar
        // The empty state already shows a failure with nothing loaded.
        visible={!!error && !!data}
        onDismiss={() => setError("")}
        duration={4000}
        action={{
          label: t("common.retry"),
          onPress: () => {
            setError("");
            loadConsolidado();
          },
        }}
      >
        {error}
      </Snackbar>

      <BarcodeScanSheet
        visible={cameraOpen}
        onDismiss={() => setCameraOpen(false)}
        onScan={handleScan}
        title={t("preparacion.ui.scanTitle")}
      />

      <Snackbar
        visible={!!success}
        onDismiss={() => setSuccess("")}
        duration={2500}
      >
        {success}
      </Snackbar>
    </SafeAreaView>
  );
}

const createStyles = (theme: CustomTheme, gutter: number) => {
  const { colors, spacing, type } = theme.custom;
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    centered: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      gap: spacing.lg,
      backgroundColor: colors.background,
    },
    loadingText: {
      ...type.bodySmall,
    },
    toolbar: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.sm,
      marginHorizontal: gutter,
      marginBottom: spacing.sm,
    },
    modeSwitch: {
      flex: 1,
    },
    scanButton: {
      margin: 0,
    },
  });
};

export default function PickingScreenRoute() {
  const { t } = useTranslation();
  return (
    <SectionAccessGate section="picking" message={t("preparacion.pickingNotAllowed")}>
      <PickingScreen />
    </SectionAccessGate>
  );
}
