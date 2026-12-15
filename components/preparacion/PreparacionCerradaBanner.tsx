import React from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { Icon, Text, useTheme } from "react-native-paper";

import { gutterFor, type CustomTheme } from "@/constants/Theme";
import { useTranslation } from "@/hooks/useTranslation";
import type { RutaPreparacionStatus } from "../../types/preparacion";
import { preparacionCompletada } from "../../utils/routeLoading";
import RouteStatusChip from "../routes/RouteStatusChip";

interface Props {
  /** Route status; undefined when only a 409 PREPARACION_CERRADA told us it is closed. */
  status?: RutaPreparacionStatus;
}

/**
 * Shown on Preparación › Picking / Inventario when the route is no longer open for picking
 * (MSE-257): the list below is a read-only record of what was prepared. A full-bleed strip,
 * like the rows around it, rather than a boxed card.
 */
const PreparacionCerradaBanner: React.FC<Props> = ({ status }) => {
  const theme = useTheme() as CustomTheme;
  const { width } = useWindowDimensions();
  const { t } = useTranslation();
  const { status: tones, spacing, type, touchTarget } = theme.custom;
  // A cancelled or draft route was never prepared: say it is unavailable, not "completed".
  const completada = status == null || preparacionCompletada(status);
  const tone = completada ? tones.positive : tones.neutral;
  const title = completada ? t("preparacion.preparationClosedTitle") : t("preparacion.preparationUnavailableTitle");
  const hint = t("preparacion.preparationClosedHint");

  return (
    <View
      style={[
        styles.banner,
        {
          backgroundColor: tone.container,
          paddingHorizontal: gutterFor(width),
          paddingVertical: spacing.md,
          gap: spacing.md,
          minHeight: touchTarget,
        },
      ]}
      accessible
      accessibilityRole="summary"
      accessibilityLabel={`${title}. ${hint}`}
    >
      <Icon source={completada ? "clipboard-check-outline" : "lock-outline"} size={22} color={tone.onContainer} />
      <View style={styles.text}>
        <Text style={[type.rowTitle, { color: tone.onContainer }]}>{title}</Text>
        <Text style={[type.bodySmall, { color: tone.onContainer }]}>{hint}</Text>
      </View>
      {!!status && <RouteStatusChip status={status} />}
    </View>
  );
};

const styles = StyleSheet.create({
  banner: { flexDirection: "row", alignItems: "center" },
  text: { flex: 1, minWidth: 0 },
});

export default PreparacionCerradaBanner;
