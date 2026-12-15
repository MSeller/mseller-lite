import React, { useMemo } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { Icon, Text, useTheme } from "react-native-paper";

import { gutterFor, type CustomTheme } from "@/constants/Theme";
import { useTranslation } from "@/hooks/useTranslation";
import type { PedidoPicking } from "../../utils/pickingGroups";

interface Props {
  pedido: PedidoPicking;
  /** Position in delivery order, from 1. */
  position: number;
  confirmed: number;
  onPress: () => void;
}

/** "Calle 5 #12 · Santiago", or null when the customer has no address on file. */
export const direccionDe = (pedido: PedidoPicking) =>
  [pedido.direccion, pedido.ciudad].filter(Boolean).join(" · ") || null;

/**
 * One order in the by-order list: who it is for and where it goes, read at arm's length on
 * a handheld, with its progress. Tapping it opens the order on its own.
 */
const OrderCard: React.FC<Props> = ({ pedido, position, confirmed, onPress }) => {
  const theme = useTheme() as CustomTheme;
  const { width } = useWindowDimensions();
  const styles = useMemo(() => createStyles(theme, gutterFor(width)), [theme, width]);
  const { t } = useTranslation();
  const { colors, status } = theme.custom;

  const total = pedido.productos.length;
  const done = total > 0 && confirmed >= total;
  const nombre = pedido.nombreCliente ?? pedido.codigoCliente;
  const direccion = direccionDe(pedido);
  const meta = [
    pedido.noPedidoStr ? t("preparacion.ui.orderNumber", { noPedido: pedido.noPedidoStr }) : null,
    pedido.nombreCliente ? pedido.codigoCliente : null,
    t("preparacion.ui.productCount", { count: total }),
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[nombre, direccion, meta, `${confirmed}/${total}`].filter(Boolean).join(", ")}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={[styles.badge, done && styles.badgeDone]}>
        {done ? (
          <Icon source="check" size={18} color={status.positive.base} />
        ) : (
          <Text style={styles.badgeText}>{position}</Text>
        )}
      </View>

      <View style={styles.info}>
        <Text style={styles.name}>{nombre}</Text>
        {!!direccion && (
          <View style={styles.addressRow}>
            <Icon source="map-marker-outline" size={16} color={colors.inkSecondary} />
            <Text style={styles.address}>{direccion}</Text>
          </View>
        )}
        <Text style={styles.meta}>{meta}</Text>
      </View>

      <View style={styles.right}>
        <Text style={[styles.progress, done && styles.progressDone]}>{`${confirmed}/${total}`}</Text>
        <Icon source="chevron-right" size={22} color={colors.tint} />
      </View>
    </Pressable>
  );
};

const createStyles = (theme: CustomTheme, gutter: number) => {
  const { colors, spacing, type, hairline, radius, status, touchTarget } = theme.custom;
  return StyleSheet.create({
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.md,
      paddingHorizontal: gutter,
      paddingVertical: spacing.md,
      backgroundColor: colors.background,
      borderBottomWidth: hairline,
      borderBottomColor: colors.hairline,
    },
    pressed: { backgroundColor: colors.fill },
    badge: {
      width: touchTarget - spacing.md,
      height: touchTarget - spacing.md,
      borderRadius: radius.pill,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.tintSoft,
    },
    badgeDone: { backgroundColor: status.positive.container },
    badgeText: { ...type.bodySmall, fontWeight: "700", color: colors.tint },
    info: { flex: 1, minWidth: 0, gap: spacing.xs },
    name: { ...type.rowTitle, fontWeight: "700" },
    addressRow: { flexDirection: "row", alignItems: "flex-start", gap: spacing.xs },
    address: { ...type.bodySmall, color: colors.ink, flexShrink: 1 },
    meta: { ...type.caption },
    right: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
    progress: { ...type.bodySmall, fontWeight: "600", fontVariant: ["tabular-nums"] },
    progressDone: { color: status.positive.base },
  });
};

export default OrderCard;
