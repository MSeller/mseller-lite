import React, { useMemo } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { Icon, Text, useTheme } from "react-native-paper";

import { gutterFor, type CustomTheme } from "@/constants/Theme";
import { useTranslation } from "@/hooks/useTranslation";
import type { PedidoPicking } from "../../utils/pickingGroups";
import { direccionDe } from "./OrderCard";

interface Props {
  pedido: PedidoPicking;
  /** Position in delivery order, from 1, and how many orders the route has. */
  position: number;
  count: number;
  confirmed: number;
  onAllOrders: () => void;
}

/**
 * Heads the one order being picked: the customer's name large, where it is going, and how
 * far along the order is, so the picker knows whose order they are filling.
 */
const OrderFocusHeader: React.FC<Props> = ({ pedido, position, count, confirmed, onAllOrders }) => {
  const theme = useTheme() as CustomTheme;
  const { width, height } = useWindowDimensions();
  const compact = height < 720;
  const styles = useMemo(
    () => createStyles(theme, gutterFor(width), compact),
    [theme, width, compact]
  );
  const { t } = useTranslation();
  const { colors, status } = theme.custom;

  const total = pedido.productos.length;
  const done = total > 0 && confirmed >= total;
  const direccion = direccionDe(pedido);
  const overline = [
    t("preparacion.ui.orderPosition", { position, count }),
    pedido.noPedidoStr ? t("preparacion.ui.orderNumber", { noPedido: pedido.noPedidoStr }) : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <View style={styles.container}>
      <Pressable
        onPress={onAllOrders}
        hitSlop={8}
        accessibilityRole="button"
        style={styles.allOrders}
      >
        <Icon source="format-list-bulleted" size={18} color={colors.tint} />
        <Text style={styles.allOrdersLabel}>{t("preparacion.ui.allOrders")}</Text>
      </Pressable>

      <Text style={styles.overline}>{overline}</Text>
      <Text style={styles.name} accessibilityRole="header">
        {pedido.nombreCliente ?? pedido.codigoCliente}
      </Text>
      {!!direccion && (
        <View style={styles.addressRow}>
          <Icon source="map-marker-outline" size={18} color={colors.inkSecondary} />
          <Text style={styles.address}>{direccion}</Text>
        </View>
      )}
      <View style={styles.progressRow}>
        {done && <Icon source="check-circle" size={16} color={status.positive.base} />}
        <Text style={[styles.progress, done && styles.progressDone]}>
          {done
            ? t("preparacion.ui.orderComplete")
            : t("preparacion.ui.orderProgress", { confirmed, total })}
        </Text>
        {pedido.nombreCliente && <Text style={styles.code}>{pedido.codigoCliente}</Text>}
      </View>
    </View>
  );
};

const createStyles = (theme: CustomTheme, gutter: number, compact: boolean) => {
  const { colors, spacing, type, hairline, status } = theme.custom;
  return StyleSheet.create({
    container: {
      paddingHorizontal: gutter,
      paddingTop: compact ? spacing.sm : spacing.md,
      paddingBottom: spacing.md,
      gap: spacing.xs,
      borderBottomWidth: hairline,
      borderBottomColor: colors.hairline,
    },
    allOrders: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.xs,
      alignSelf: "flex-start",
      marginBottom: spacing.xs,
    },
    allOrdersLabel: { ...type.bodySmall, fontWeight: "600", color: colors.tint },
    overline: { ...type.overline },
    name: compact ? { ...type.rowTitle, fontWeight: "700" } : { ...type.largeTitle },
    addressRow: { flexDirection: "row", alignItems: "flex-start", gap: spacing.xs },
    address: { ...type.body, flexShrink: 1 },
    progressRow: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
    progress: { ...type.bodySmall, fontWeight: "600" },
    progressDone: { color: status.positive.base },
    code: { ...type.caption, marginLeft: "auto" },
  });
};

export default OrderFocusHeader;
