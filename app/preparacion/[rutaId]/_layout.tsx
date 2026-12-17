import { usePreventRemove } from "@react-navigation/native";
import { Tabs, useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import React, { useMemo } from "react";
import { Alert, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon, IconButton, Text, useTheme } from "react-native-paper";
import type { CustomTheme } from "@/constants/Theme";
import { useNavigationAccess } from "@/hooks/useNavigationAccess";
import { useTranslation } from "@/hooks/useTranslation";

/**
 * Screen options a tab may set to take over the header's back arrow, e.g. the picking list
 * closing the open order before the arrow leaves the route.
 */
export interface RouteHeaderOptions {
  onBackOverride?: () => void;
}

function TabHeader({
  rutaId,
  showSummary,
  onBackOverride,
}: {
  rutaId: string;
  showSummary: boolean;
  onBackOverride?: () => void;
}) {
  const router = useRouter();
  const navigation = useNavigation();
  const theme = useTheme() as CustomTheme;
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { can } = useNavigationAccess();

  const handleBack = () => {
    if (onBackOverride) {
      onBackOverride();
      return;
    }
    // Pop the entire [rutaId] Tabs group off the Stack,
    // returning to the routes list. router.back() would just
    // switch tabs within the nested Tabs navigator.
    if (navigation.getParent()?.canGoBack()) {
      navigation.getParent()?.goBack();
    } else if (can("picking")) {
      router.replace({ pathname: "/(tabs)/routes", params: { section: "picking" } });
    } else {
      // A driver loads from Carga, not from Preparación.
      router.replace("/(tabs)/loading");
    }
  };

  return (
    <View style={[styles.header, { paddingTop: insets.top }]}>
      <IconButton
        icon="arrow-left"
        iconColor={theme.custom.colors.tint}
        size={24}
        onPress={handleBack}
        style={styles.backBtn}
        accessibilityLabel={t("common.back")}
      />

      <View style={styles.titleGroup}>
        <Text style={styles.moduleLabel} numberOfLines={1}>
          {t("preparacion.wavePicking")}
        </Text>
        <Text style={styles.routeTitle} numberOfLines={1} accessibilityRole="header">
          #{rutaId}
        </Text>
      </View>

      {/* Picking-only staff have no tab bar on the list; the summary stays one tap away. */}
      {showSummary && (
        <IconButton
          icon="clipboard-list-outline"
          iconColor={theme.custom.colors.tint}
          size={24}
          onPress={() =>
            router.navigate({
              pathname: "/preparacion/[rutaId]/summary",
              params: { rutaId },
            } as any)
          }
          style={styles.backBtn}
          accessibilityLabel={t("preparacion.ui.summary")}
        />
      )}
    </View>
  );
}

export default function RutaIdLayout() {
  const { rutaId } = useLocalSearchParams<{ rutaId: string }>();
  const theme = useTheme() as CustomTheme;
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { t } = useTranslation();
  const { can } = useNavigationAccess();
  // A fixed tab bar height overrides React Navigation's inset padding, which put the
  // tabs behind Android's navigation bar (and the iOS home indicator).
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  // Inventory pickers only prepare: the list and its confirm screen get the whole screen.
  const pickingOnly = can("picking") && !can("truckLoading");

  // Leaving the route drops the list's marks (they live on this screen only). Back arrow,
  // Android back and the swipe all remove this route, so one guard covers them.
  usePreventRemove(can("picking"), ({ data }) => {
    Alert.alert(t("preparacion.ui.exitTitle"), t("preparacion.ui.exitBody"), [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("preparacion.ui.exitConfirm"),
        style: "destructive",
        onPress: () => navigation.dispatch(data.action),
      },
    ]);
  });

  const tabBarStyle = [
    styles.tabBar,
    { height: 60 + insets.bottom, paddingBottom: 8 + insets.bottom },
  ];
  const pickingTabBar = pickingOnly ? { display: "none" as const } : tabBarStyle;
  // A tab's default link leaves the [rutaId] segment empty, so switching tabs opened
  // "Ruta undefined". Each tab links to its screen for this route explicitly.
  const tabHref = (screen: "picking" | "loading" | "summary") =>
    ({ pathname: `/preparacion/[rutaId]/${screen}`, params: { rutaId: rutaId ?? "" } }) as any;

  return (
    <Tabs
      screenOptions={{
        headerShown: true,
        header: ({ route, options }) => (
          <TabHeader
            rutaId={rutaId ?? ""}
            showSummary={pickingOnly && route.name === "picking"}
            onBackOverride={(options as RouteHeaderOptions).onBackOverride}
          />
        ),
        tabBarActiveTintColor: theme.custom.colors.tint,
        tabBarInactiveTintColor: theme.custom.colors.inkTertiary,
        tabBarStyle,
        tabBarLabelStyle: styles.tabBarLabel,
        sceneStyle: styles.scene,
      }}
    >
      <Tabs.Screen
        name="picking"
        options={{
          // Picking and its summary are the inventory team's job; each screen also gates itself.
          href: can("picking") ? tabHref("picking") : null,
          title: t("preparacion.tabPicking"),
          tabBarStyle: pickingTabBar,
          tabBarIcon: ({ color, size }) => (
            <Icon source="package-variant" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="loading"
        options={{
          // Inventory pickers prepare the route; loading it is the back office's job (drivers
          // load from Entregas). This only hides the tab — expo-router keeps the screen
          // routable — so loading.tsx is wrapped in SectionAccessGate as well.
          href: can("truckLoading") ? tabHref("loading") : null,
          title: t("preparacion.tabLoading"),
          tabBarIcon: ({ color, size }) => (
            <Icon source="truck-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="summary"
        options={{
          href: can("picking") ? tabHref("summary") : null,
          title: t("preparacion.tabInventory"),
          tabBarIcon: ({ color, size }) => (
            <Icon source="clipboard-list-outline" size={size} color={color} />
          ),
        }}
      />
      {/* Pushed on stack — not shown in tab bar */}
      <Tabs.Screen
        name="confirmar-producto"
        options={{ href: null, tabBarStyle: pickingTabBar }}
      />
    </Tabs>
  );
}

const createStyles = (theme: CustomTheme) => {
  const { colors, spacing, type, hairline, touchTarget } = theme.custom;
  return StyleSheet.create({
    header: {
      flexDirection: "row",
      alignItems: "center",
      paddingLeft: spacing.xs,
      paddingRight: spacing.lg,
      paddingBottom: spacing.xs,
      minHeight: touchTarget + spacing.sm,
      gap: spacing.xs,
      backgroundColor: colors.background,
      borderBottomWidth: hairline,
      borderBottomColor: colors.hairline,
    },
    backBtn: {
      margin: 0,
    },
    titleGroup: {
      flex: 1,
    },
    moduleLabel: {
      ...type.overline,
    },
    routeTitle: {
      ...type.rowTitle,
      fontWeight: "700",
    },
    tabBar: {
      paddingTop: spacing.xs,
      // A hairline rule marks the boundary. An upward shadow only smudges the
      // edge of the screen and reads as a rendering artefact on a light page.
      backgroundColor: colors.background,
      borderTopWidth: hairline,
      borderTopColor: colors.hairline,
      elevation: 0,
    },
    scene: {
      backgroundColor: colors.background,
    },
    // Weight only: the navigator supplies the size and the active/inactive colour.
    tabBarLabel: {
      fontWeight: "600",
    },
  });
};
