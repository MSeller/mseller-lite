import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { RefreshControl, StyleSheet, useWindowDimensions, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  ActivityIndicator,
  SegmentedButtons,
  Snackbar,
  Text,
  useTheme,
} from "react-native-paper";
import { gutterFor, type CustomTheme } from "@/constants/Theme";
import { useTranslation } from "@/hooks/useTranslation";
import EmptyState from "../../../components/ui/EmptyState";
import PreparacionCerradaBanner from "../../../components/preparacion/PreparacionCerradaBanner";
import ProgressHeader from "../../../components/preparacion/ProgressHeader";
import ZoneProductList from "../../../components/preparacion/ZoneProductList";
import { preparacionService } from "../../../services/preparacionService";
import {
  ConsolidadoProducto,
  ConsolidadoResponse,
} from "../../../types/preparacion";
import SectionAccessGate from "../../../components/navigation/SectionAccessGate";
import { groupConsolidadoByPedido, type PickingMode } from "../../../utils/pickingGroups";
import { preparacionAbierta } from "../../../utils/routeLoading";

function PickingScreen() {
  const theme = useTheme() as CustomTheme;
  const { width } = useWindowDimensions();
  const styles = useMemo(() => createStyles(theme, gutterFor(width)), [theme, width]);
  const router = useRouter();
  const { t } = useTranslation();
  const { rutaId, confirmedProduct, confirmedQty, preparacionCerrada } = useLocalSearchParams<{
    rutaId: string;
    confirmedProduct?: string;
    confirmedQty?: string;
    /** Set (to a timestamp) by confirmar-producto when the backend answered 409 PREPARACION_CERRADA. */
    preparacionCerrada?: string;
  }>();
  const numericRutaId = parseInt(rutaId ?? "0", 10);
  const isValidRutaId = Number.isFinite(numericRutaId) && numericRutaId > 0;

  const [data, setData] = useState<ConsolidadoResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  // A 409 PREPARACION_CERRADA closes picking even if the consolidado predates the status field.
  const [cerradaPorServidor, setCerradaPorServidor] = useState(false);

  const [pickedQtys, setPickedQtys] = useState<Record<string, number>>({});
  const [confirmedProducts, setConfirmedProducts] = useState<Set<string>>(new Set());
  const [mode, setMode] = useState<PickingMode>("total");

  // Focus reloads overlap: only the latest request writes state, so an older answer cannot
  // reopen a route a newer one reported closed.
  const requestRef = useRef(0);

  const loadConsolidado = useCallback(async () => {
    if (!isValidRutaId) {
      setError(t("preparacion.invalidRouteId"));
      setLoading(false);
      return;
    }
    const request = ++requestRef.current;
    const current = () => request === requestRef.current;
    try {
      setError("");
      const response = await preparacionService.getConsolidado(numericRutaId);
      if (!current()) return;
      setData(response);
      const productos = response.zonas.flatMap((z) => z.productos);
      // Confirmations live on the backend (MSE-257): a product it reports as confirmed shows
      // its prepared quantity. Confirmations made in this session stay too — an older
      // backend does not send `confirmado` yet.
      setConfirmedProducts((prev) => {
        const next = new Set(prev);
        productos.forEach((p) => {
          if (p.confirmado) next.add(p.codigoProducto);
        });
        return next;
      });
      // New products start at 0; counts already entered are kept.
      setPickedQtys((prev) => {
        const next = { ...prev };
        productos.forEach((p) => {
          if (p.confirmado && p.cantidadPreparada != null) {
            next[p.codigoProducto] = p.cantidadPreparada;
          } else if (!(p.codigoProducto in next)) {
            next[p.codigoProducto] = 0;
          }
        });
        return next;
      });
    } catch (err: any) {
      if (!current()) return;
      setError(
        err.response?.data?.message ||
          err.message ||
          t("preparacion.errorLoadingPicking")
      );
    } finally {
      if (current()) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [numericRutaId, isValidRutaId, t]);

  // Reload on every visit: picking may have advanced (or the route been closed) elsewhere.
  useFocusEffect(
    useCallback(() => {
      loadConsolidado();
    }, [loadConsolidado])
  );

  // Back from confirmar-producto after a 409 PREPARACION_CERRADA: show the list read-only.
  useEffect(() => {
    if (preparacionCerrada) {
      setCerradaPorServidor(true);
      setSuccess(t("preparacion.alreadyPrepared"));
    }
  }, [preparacionCerrada, t]);

  const abierta = !cerradaPorServidor && preparacionAbierta(data?.status);

  // Handle confirmed product returning from confirmar-producto screen
  useEffect(() => {
    if (confirmedProduct) {
      setConfirmedProducts((prev) => new Set(prev).add(confirmedProduct));
      if (confirmedQty) {
        setPickedQtys((prev) => ({
          ...prev,
          [confirmedProduct]: parseFloat(confirmedQty) || 0,
        }));
      }
      setSuccess(`${confirmedProduct} — ${t("preparacion.confirmed")}`);
    }
  }, [confirmedProduct, confirmedQty, t]);

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    loadConsolidado();
  }, [loadConsolidado]);

  // Route-wide product by code: in the by-order view a row carries one order's share, but
  // confirming is still per product for the whole route.
  const productosRuta = useMemo(() => {
    const map = new Map<string, ConsolidadoProducto>();
    data?.zonas.forEach((z) => z.productos.forEach((p) => map.set(p.codigoProducto, p)));
    return map;
  }, [data]);

  const grupos = useMemo(
    () =>
      mode === "pedido"
        ? groupConsolidadoByPedido(data?.zonas ?? [], (noPedido, cliente) =>
            t("preparacion.ui.orderGroupTitle", { noPedido, cliente })
          )
        : data?.zonas ?? [],
    [data, mode, t]
  );

  const handleProductPress = useCallback(
    (row: ConsolidadoProducto) => {
      if (!abierta || confirmedProducts.has(row.codigoProducto)) return;
      const producto = productosRuta.get(row.codigoProducto) ?? row;

      // Navigate to confirmar-producto screen for qty entry and confirmation
      router.push({
        pathname: "/preparacion/[rutaId]/confirmar-producto" as any,
        params: {
          rutaId: rutaId ?? "0",
          codigoProducto: producto.codigoProducto,
          descripcion: producto.nombreProducto,
          cantidadTotal: producto.cantidadTotal.toString(),
          unidad: producto.unidad ?? "",
        },
      });
    },
    [abierta, confirmedProducts, productosRuta, rutaId, router]
  );


  const totalProductos = useMemo(
    () => data?.zonas.reduce((sum, z) => sum + z.productos.length, 0) ?? 0,
    [data]
  );

  const productosPreparados = confirmedProducts.size;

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
      <ZoneProductList
        // Its own collapse state per view: zone and order names are different keys.
        key={mode}
        zonas={grupos}
        showPickedQty={mode === "total"}
        pickedQtys={pickedQtys}
        confirmedProducts={confirmedProducts}
        confirmingZone={null}
        onProductPress={abierta ? handleProductPress : undefined}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />
        }
        ListHeaderComponent={
          <View>
            {!abierta && <PreparacionCerradaBanner status={data?.status} />}
            <ProgressHeader
              totalProductos={totalProductos}
              productosPreparados={productosPreparados}
              noRuta={data?.noRuta ?? `#${rutaId}`}
              live={abierta}
            />
            {!!data && (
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
            )}
          </View>
        }
        ListEmptyComponent={
          // Without data the snackbar alone left an empty page; the failure gets its own state.
          !data && !!error ? (
            <EmptyState
              icon="alert-circle-outline"
              title={t("preparacion.errorLoadingPicking")}
              message={error}
              action={{ label: t("common.retry"), icon: "refresh", onPress: loadConsolidado }}
            />
          ) : undefined
        }
      />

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
    modeSwitch: {
      marginHorizontal: gutter,
      marginBottom: spacing.sm,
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
