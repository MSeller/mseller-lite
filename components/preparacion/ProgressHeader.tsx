import React from "react";
import { useWindowDimensions } from "react-native";
import { useTheme } from "react-native-paper";

import { gutterFor, type CustomTheme } from "@/constants/Theme";
import { useTranslation } from "@/hooks/useTranslation";
import ProgressSummaryCard from "./ProgressSummaryCard";

interface ProgressHeaderProps {
  totalProductos: number;
  productosPreparados: number;
  noRuta: string;
  /** False once the route is past preparation: no live-session dot or label. Defaults to true. */
  live?: boolean;
}

/** Picking progress above the zone list: the route's summary card. */
const ProgressHeader: React.FC<ProgressHeaderProps> = ({
  totalProductos,
  productosPreparados,
  noRuta,
  live = true,
}) => {
  const theme = useTheme() as CustomTheme;
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const gutter = gutterFor(width);
  const { spacing } = theme.custom;

  return (
    <ProgressSummaryCard
      overline={live ? `${t("preparacion.activeRoute")} · ${t("preparacion.liveSession")}` : t("preparacion.activeRoute")}
      title={noRuta}
      done={productosPreparados}
      total={totalProductos}
      caption={t("preparacion.productsPicked")}
      live={live}
      style={{ marginHorizontal: gutter, marginTop: spacing.md, marginBottom: spacing.sm }}
    />
  );
};

export default ProgressHeader;
