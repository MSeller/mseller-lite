import { useIsFocused } from "@react-navigation/native";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useMemo, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Icon, Snackbar, Text, useTheme } from "react-native-paper";
import PrepFooter from "../../../components/preparacion/PrepFooter";
import QuantityStepper from "../../../components/preparacion/QuantityStepper";
import AppButton from "../../../components/ui/AppButton";
import BrandGradient from "../../../components/ui/BrandGradient";
import BarcodeScanSheet from "../../../components/scan/BarcodeScanSheet";
import { useBarcodeScanner } from "../../../hooks/useBarcodeScanner";
import { matchScanToCode, resolveScannedProduct } from "../../../utils/pickingScan";
import SectionAccessGate from "../../../components/navigation/SectionAccessGate";
import { gutterFor, type CustomTheme } from "../../../constants/Theme";
import { useTranslation } from "../../../hooks/useTranslation";
import { preparacionService } from "../../../services/preparacionService";

function ConfirmarProductoScreen() {
  const theme = useTheme() as CustomTheme;
  const { width, height } = useWindowDimensions();
  // Zebra handhelds (about 640pt tall): the stepper must sit above the fold, so the title shrinks.
  const compact = height < 720;
  const styles = useMemo(
    () => createStyles(theme, gutterFor(width), compact),
    [theme, width, compact]
  );
  const { status } = theme.custom;
  const router = useRouter();
  const { t } = useTranslation();
  const params = useLocalSearchParams<{
    rutaId: string;
    codigoProducto: string;
    descripcion: string;
    cantidadTotal: string;
    unidad: string;
    scanned?: string;
    /** Set when confirming one order's share from the by-order view. */
    noPedidoStr?: string;
    cliente?: string;
  }>();
  const isFocused = useIsFocused();

  // Products without a description on the backend arrive with an empty name; show the code.
  const nombre = params.descripcion?.trim();
  const unidad = params.unidad?.trim() ?? "";
  const rutaId = parseInt(params.rutaId ?? "0", 10);
  const noPedidoStr = params.noPedidoStr?.trim() || undefined;
  const cantidadTotal = parseFloat(params.cantidadTotal ?? "0");

  // Opened by a scan, the count starts at that unit; opened by a tap, at the full quantity.
  const openedByScan = params.scanned === "1";
  const [scanCount, setScanCount] = useState(openedByScan ? 1 : 0);
  const [cantidadPreparada, setCantidadPreparada] = useState(
    (openedByScan ? Math.min(1, cantidadTotal) : cantidadTotal).toString()
  );
  const [cameraOpen, setCameraOpen] = useState(false);
  const [observacion, setObservacion] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const parsedCantidad = parseFloat(cantidadPreparada) || 0;
  const diferencia = parsedCantidad - cantidadTotal;
  const hayDiferencia = Math.abs(diferencia) > 0.001;
  const excedido = parsedCantidad > cantidadTotal;
  const observacionRequerida = hayDiferencia && !observacion.trim();
  const canConfirm = parsedCantidad >= 0 && !excedido && !observacionRequerida && !loading;

  const adjustTotal = (delta: number) => {
    const newVal = Math.max(0, Math.min(cantidadTotal, parsedCantidad + delta));
    setCantidadPreparada(newVal.toString());
  };

  const titulo = nombre || params.codigoProducto || "";

  // Every read of this product adds one, up to what was requested; another product is refused.
  const handleScan = useCallback(
    async (scan: string) => {
      const codigo = params.codigoProducto ?? "";
      const match =
        matchScanToCode(scan, [codigo]) ?? (await resolveScannedProduct(scan, [codigo]));
      if (!match) {
        setError(t("preparacion.ui.scanWrongProduct", { name: titulo }));
        return;
      }
      setScanCount((prev) => {
        const next = prev + 1;
        setCantidadPreparada(Math.min(cantidadTotal, next).toString());
        return next;
      });
    },
    [cantidadTotal, params.codigoProducto, t, titulo]
  );

  useBarcodeScanner({
    onScan: handleScan,
    enabled: isFocused && !cameraOpen && !loading,
    minLength: 2,
  });

  const goBackConfirmed = (qty: number, nonStock: boolean) =>
    router.navigate({
      pathname: "/preparacion/[rutaId]/picking" as any,
      params: {
        rutaId: params.rutaId ?? "0",
        confirmedProduct: params.codigoProducto,
        confirmedQty: qty.toString(),
        confirmedPedido: noPedidoStr ?? "",
        nonStock: nonStock ? "1" : "",
      },
    });

  // Soft removal: the product is confirmed at 0 with a note, so no customer is billed for it
  // and the route can still be completed.
  const markNonStock = () => {
    Alert.alert(t("preparacion.ui.nonStockTitle"), t("preparacion.ui.nonStockBody"), [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("preparacion.ui.nonStockConfirm"),
        style: "destructive",
        onPress: async () => {
          try {
            setLoading(true);
            setError("");
            await preparacionService.confirmarProducto({
              rutaId,
              codigoProducto: params.codigoProducto ?? "",
              cantidadTotal: 0,
              observacion: t("preparacion.ui.nonStock"),
              noPedidoStr,
            });
            goBackConfirmed(0, true);
          } catch (err: any) {
            setError(err.response?.data?.message || t("preparacion.errorConfirmingProduct"));
          } finally {
            setLoading(false);
          }
        },
      },
    ]);
  };

  const handleConfirm = async () => {
    try {
      setLoading(true);
      setError("");
      // With an order, only its share is confirmed; without, the backend splits the route
      // total across the orders proportionally.
      await preparacionService.confirmarProducto({
        rutaId,
        codigoProducto: params.codigoProducto ?? "",
        cantidadTotal: parsedCantidad,
        observacion: hayDiferencia ? observacion : undefined,
        noPedidoStr,
      });
      // Navigate back with confirmed product info so picking screen updates
      goBackConfirmed(parsedCantidad, false);
    } catch (err: any) {
      console.error("Error confirming product:", err);
      setError(err.response?.data?.message || t("preparacion.errorConfirmingProduct"));
    } finally {
      setLoading(false);
    }
  };

  const formatQty = (qty: number) => `${qty}${unidad ? ` ${unidad}` : ""}`;

  return (
    // The route header above already clears the status bar.
    <SafeAreaView style={styles.container} edges={["left", "right"]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.container}
      >
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          {/* Product */}
          <View style={styles.hero}>
            <Text style={styles.overline} numberOfLines={2}>
              {noPedidoStr
                ? [t("preparacion.ui.orderNumber", { noPedido: noPedidoStr }), params.cliente?.trim()]
                    .filter(Boolean)
                    .join(" · ")
                : t("preparacion.ui.confirmProductTitle")}
            </Text>
            <Text style={styles.title} accessibilityRole="header">
              {titulo}
            </Text>
            {(!!nombre || !!unidad) && (
              <Text style={styles.meta}>
                {[nombre ? params.codigoProducto : null, unidad].filter(Boolean).join(" · ")}
              </Text>
            )}
          </View>

          {/* Quantity */}
          <View style={styles.section}>
            <View style={styles.qtyHeader}>
              <Text style={styles.overline}>{t("preparacion.ui.preparedQty")}</Text>
              <Text style={styles.requested}>
                {t("preparacion.ui.requestedAmount", { qty: formatQty(cantidadTotal) })}
              </Text>
            </View>
            <QuantityStepper
              value={cantidadPreparada}
              onChangeText={setCantidadPreparada}
              onDecrement={() => adjustTotal(-1)}
              onIncrement={() => adjustTotal(1)}
              decrementDisabled={parsedCantidad <= 0}
              incrementDisabled={parsedCantidad >= cantidadTotal}
              accessibilityLabel={t("preparacion.ui.preparedQty")}
              decrementLabel={t("preparacion.ui.decrease")}
              incrementLabel={t("preparacion.ui.increase")}
            />
            <View style={styles.actions}>
              <AppButton
                icon="barcode-scan"
                compact
                onPress={() => setCameraOpen(true)}
                disabled={loading}
              >
                {scanCount > 0
                  ? t("preparacion.ui.scanCounted", { count: scanCount })
                  : t("preparacion.ui.scan")}
              </AppButton>
              <AppButton
                icon="package-variant-remove"
                compact
                textColor={status.negative.base}
                onPress={markNonStock}
                disabled={loading}
              >
                {t("preparacion.ui.nonStockAction")}
              </AppButton>
            </View>

            {hayDiferencia && !excedido && (
              <View style={styles.statusRow} accessibilityRole="alert">
                <Icon source="alert" size={18} color={status.warning.base} />
                <Text style={[styles.statusText, { color: status.warning.base }]}>
                  {t("preparacion.ui.difference", { count: diferencia })}
                </Text>
              </View>
            )}
            {excedido && (
              <View style={styles.statusRow} accessibilityRole="alert">
                <Icon source="alert-circle" size={18} color={status.negative.base} />
                <Text style={[styles.statusText, { color: status.negative.base }]}>
                  {t("preparacion.ui.cannotExceed")}
                </Text>
              </View>
            )}
          </View>

          {/* Observation (required on difference) */}
          {hayDiferencia && !excedido && (
            <View style={styles.section}>
              <Text style={styles.overline}>{t("preparacion.ui.observationRequired")}</Text>
              <TextInput
                value={observacion}
                onChangeText={setObservacion}
                multiline
                numberOfLines={3}
                placeholder={t("preparacion.ui.observationPlaceholder")}
                placeholderTextColor={theme.custom.colors.inkTertiary}
                accessibilityLabel={t("preparacion.ui.observationRequired")}
                style={styles.observation}
                selectionColor={theme.custom.colors.tint}
              />
            </View>
          )}
          {/* Requested vs prepared */}
          <BrandGradient raised style={styles.summaryCard}>
            <View style={styles.summaryRow}>
              <View style={styles.summaryCell}>
                <Text style={styles.summaryOverline}>{t("preparacion.ui.requestedQty")}</Text>
                <Text style={styles.summaryFigure} numberOfLines={1} adjustsFontSizeToFit>
                  {formatQty(cantidadTotal)}
                </Text>
              </View>
              <View style={styles.summaryDivider} />
              <View style={styles.summaryCell}>
                <Text style={styles.summaryOverline}>{t("preparacion.ui.preparedQty")}</Text>
                <Text
                  style={[styles.summaryFigure, hayDiferencia && styles.summaryFigureAlert]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {formatQty(parsedCantidad)}
                </Text>
              </View>
            </View>
          </BrandGradient>
        </ScrollView>

        <PrepFooter
          label={t("preparacion.confirmProduct")}
          icon="check"
          onPress={handleConfirm}
          disabled={!canConfirm && !loading}
          loading={loading}
          secondary={{ label: t("common.cancel"), onPress: () => router.back(), disabled: loading }}
        />
      </KeyboardAvoidingView>

      <BarcodeScanSheet
        visible={cameraOpen}
        onDismiss={() => setCameraOpen(false)}
        onScan={handleScan}
        title={titulo}
        continuous
        feedback={
          scanCount > 0
            ? t("preparacion.ui.scanCounted", { count: scanCount })
            : t("preparacion.ui.scanHint")
        }
      />

      <Snackbar visible={!!error} onDismiss={() => setError("")} duration={4000}>
        {error}
      </Snackbar>
    </SafeAreaView>
  );
}

const createStyles = (theme: CustomTheme, gutter: number, compact: boolean) => {
  const { colors, spacing, type, radius, hairline } = theme.custom;
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    scrollContent: { paddingBottom: spacing.xxl },
    hero: {
      paddingHorizontal: gutter,
      paddingTop: compact ? spacing.md : spacing.lg,
      gap: spacing.xs,
    },
    overline: { ...type.overline },
    title: compact ? { ...type.rowTitle, fontWeight: "700" } : { ...type.largeTitle },
    meta: { ...type.bodySmall },
    summaryCard: { marginHorizontal: gutter, marginTop: spacing.xl },
    summaryRow: { flexDirection: "row", alignItems: "stretch" },
    summaryCell: { flex: 1, padding: spacing.xl, gap: spacing.xs },
    summaryDivider: { width: hairline, backgroundColor: colors.onGradientDivider },
    summaryOverline: { ...type.overline, color: colors.onGradientSecondary },
    summaryFigure: { ...type.figure(28), color: colors.onGradient },
    summaryFigureAlert: { color: colors.onGradientAlert },
    section: {
      paddingHorizontal: gutter,
      paddingTop: compact ? spacing.md : spacing.xl,
      gap: compact ? spacing.sm : spacing.md,
    },
    qtyHeader: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" },
    requested: { ...type.caption },
    actions: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" },
    statusRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
    statusText: { ...type.bodySmall, fontWeight: "600", flexShrink: 1 },
    observation: {
      ...type.body,
      minHeight: 96,
      padding: spacing.md,
      paddingTop: spacing.md,
      textAlignVertical: "top",
      borderRadius: radius.control,
      backgroundColor: colors.fill,
    },
  });
};

export default function ConfirmarProductoRoute() {
  const { t } = useTranslation();
  return (
    <SectionAccessGate section="picking" message={t("preparacion.pickingNotAllowed")}>
      <ConfirmarProductoScreen />
    </SectionAccessGate>
  );
}
