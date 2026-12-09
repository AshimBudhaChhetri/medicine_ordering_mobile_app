import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";

import {
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { SafeAreaView } from "react-native-safe-area-context";

import { StockistCardSkeleton } from "../../components/Skeleton";
import { TopBar } from "../../components/TopBar";
import { useAuth } from "../../context/AuthContext";
import { useRequests } from "../../context/RequestContext";
import { useStockists } from "../../context/StockistContext";
import { useResponsive } from "../../hooks/useResponsive";
import { colors } from "../../theme/colors";

export default function StockistsScreen() {
  const { isSuperAdmin } = useAuth();
  const { stockists, isLoading, refreshStockists } = useStockists();
  const { requests, refreshOrders } = useRequests();

  const [search, setSearch] = useState("");
  const [selectedArea, setSelectedArea] = useState<string>("ALL");
  const [isRefreshing, setIsRefreshing] = useState(false);

  const { isTablet, gutter, contentMaxWidth } = useResponsive();

  // Re-fetch stockists and orders whenever the tab comes into focus
  useFocusEffect(
    useCallback(() => {
      refreshStockists().catch(() => { });
      refreshOrders().catch(() => { });
    }, [refreshStockists, refreshOrders])
  );

  const onRefresh = useCallback(async () => {
    setIsRefreshing(true);
    await Promise.all([
      refreshStockists({ force: true }).catch(() => { }),
      refreshOrders(undefined, { force: true }).catch(() => { }),
    ]);
    setIsRefreshing(false);
  }, [refreshStockists, refreshOrders]);

  // Map orders count by stockist ID
  const ordersCountMap = useMemo(() => {
    const map: Record<string, number> = {};
    for (const req of requests) {
      if (req.stockistId) {
        map[req.stockistId] = (map[req.stockistId] || 0) + 1;
      }
    }
    return map;
  }, [requests]);

  // Unique areas (with stockist counts) for the filter pills
  const areaOptions = useMemo(() => {
    const map = new Map<string, { id: string; name: string; count: number }>();
    for (const stockist of stockists) {
      const id = stockist.area?.id ?? stockist.areaId ?? "unassigned";
      const name = stockist.area?.name ?? "Unassigned";
      const existing = map.get(id);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(id, { id, name, count: 1 });
      }
    }
    const areas = Array.from(map.values()).sort((a, b) =>
      a.name.localeCompare(b.name)
    );
    return [{ id: "ALL", name: "All", count: stockists.length }, ...areas];
  }, [stockists]);

  // Filter stockists
  const filteredStockists = useMemo(() => {
    const query = search.trim().toLowerCase();

    return stockists.filter((stockist) => {
      if (selectedArea !== "ALL") {
        const areaId = stockist.area?.id ?? stockist.areaId ?? "unassigned";
        if (areaId !== selectedArea) return false;
      }

      if (!query) return true;

      return (
        stockist.name.toLowerCase().includes(query) ||
        stockist.location.toLowerCase().includes(query)
      );
    });
  }, [search, stockists, selectedArea]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <TopBar />
      <FlatList
        key={isTablet ? "stockists-tablet" : "stockists-phone"}
        data={filteredStockists}
        keyExtractor={(item) => item.id}
        numColumns={isTablet ? 2 : 1}
        columnWrapperStyle={isTablet ? styles.stockistRow : undefined}
        renderItem={({ item: stockist }) => {
          const totalOrders = ordersCountMap[stockist.id] || 0;
          const createdDate = stockist.createdAt
            ? new Date(stockist.createdAt).toLocaleDateString("en-GB", {
              day: "2-digit",
              month: "short",
              year: "numeric",
            })
            : undefined;

          return (
            <View
              style={[
                styles.stockistItem,
                isTablet && styles.stockistItemTablet,
              ]}
            >
              <Pressable
                style={({ pressed }) => [
                  styles.itemCard,
                  pressed && { opacity: 0.88 },
                ]}
                onPress={() =>
                  router.push({
                    pathname: "/stockist/[id]",
                    params: { id: stockist.id },
                  })
                }
              >
                {/* Icon */}
                <View style={styles.itemImageBox}>
                  <MaterialCommunityIcons
                    name="storefront-outline"
                    size={26}
                    color="#9CA3AF"
                  />
                </View>

                {/* Info */}
                <View style={styles.itemInfo}>
                  <Text style={styles.itemTitle} numberOfLines={1}>
                    {stockist.name}
                  </Text>
                  <Text style={styles.itemSubtitle} numberOfLines={1}>
                    {stockist.location}
                  </Text>
                  {totalOrders > 0 && (
                    <Text style={styles.itemMeta}>
                      {totalOrders} {totalOrders === 1 ? "order" : "orders"} placed
                    </Text>
                  )}
                </View>

                {/* New Order shortcut */}
                <Pressable
                  style={styles.newOrderBtn}
                  onPress={(e) => {
                    e.stopPropagation();
                    router.push({
                      pathname: "/(tabs)/new-request",
                      params: { stockistId: stockist.id },
                    });
                  }}
                  hitSlop={8}
                >
                  <MaterialCommunityIcons name="plus" size={18} color="#7a7a7aff" />
                </Pressable>
              </Pressable>
            </View>
          );
        }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.scrollContent,
          { paddingHorizontal: gutter },
          contentMaxWidth
            ? {
              width: "100%",
              maxWidth: contentMaxWidth,
              alignSelf: "center",
            }
            : undefined,
        ]}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={onRefresh}
            tintColor={colors.primary}
          />
        }
        initialNumToRender={6}
        maxToRenderPerBatch={8}
        windowSize={7}
        removeClippedSubviews={Platform.OS === "android"}
        ListHeaderComponent={
          <View>
            {/* HEADER */}
            <View style={styles.header}>
              <View style={styles.headerText}>
                <Text style={styles.title}>Stockists</Text>
              </View>

              {/* Add New Stockist */}
              {isSuperAdmin && (
                <Pressable
                  style={({ pressed }) => [
                    styles.addIconButton,
                    pressed && styles.buttonPressed,
                  ]}
                  onPress={() => router.push("/stockist/add")}
                  hitSlop={8}
                  accessibilityLabel="Add New Stockist"
                >
                  <MaterialCommunityIcons name="plus" size={24} color="#000000ff" />
                </Pressable>
              )}
            </View>

            {/* AREA FILTER PILLS */}
            {areaOptions.length > 1 && (
              <ScrollView
                horizontal
                nestedScrollEnabled
                showsHorizontalScrollIndicator={false}
                style={styles.pillScroll}
                contentContainerStyle={styles.filterPills}
              >
                {areaOptions.map((area) => {
                  const isActive = selectedArea === area.id;
                  return (
                    <Pressable
                      key={area.id}
                      onPress={() => setSelectedArea(area.id)}
                      style={[
                        styles.filterPill,
                        isActive
                          ? styles.filterPillActive
                          : styles.filterPillInactive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.pillLabel,
                          isActive
                            ? styles.pillLabelActive
                            : styles.pillLabelInactive,
                        ]}
                      >
                        {area.name}{" "}
                        <Text
                          style={
                            isActive
                              ? styles.pillCountActive
                              : styles.pillCountInactive
                          }
                        >
                          {area.count}
                        </Text>
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            )}

            {/* SEARCH */}
            <View style={styles.searchBar}>
              <MaterialCommunityIcons
                name="magnify"
                size={20}
                color="#9CA3AF"
              />

              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder="Search"
                placeholderTextColor="#9CA3AF"
                style={styles.searchInput}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="search"
                clearButtonMode="while-editing"
              />

              {search.length > 0 && (
                <Pressable onPress={() => setSearch("")} hitSlop={8}>
                  <MaterialCommunityIcons
                    name="close-circle"
                    size={18}
                    color="#9CA3AF"
                  />
                </Pressable>
              )}
            </View>

            {/* LIST HEADER */}
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionLabel}>Registered Stockists</Text>
              <Text style={styles.sectionCount}>
                {filteredStockists.length}
              </Text>
            </View>
          </View>
        }
        ListEmptyComponent={
          isLoading && !isRefreshing && stockists.length === 0 ? (
            <View
              style={[
                styles.cardGrid,
                isTablet ? styles.cardGridTablet : undefined,
              ]}
            >
              {Array.from({ length: 4 }).map((_, index) => (
                <View
                  key={index}
                  style={[
                    styles.cardWrapper,
                    isTablet ? styles.cardWrapperTablet : undefined,
                  ]}
                >
                  <StockistCardSkeleton />
                </View>
              ))}
            </View>
          ) : (
            <View style={styles.emptyState}>
              <View style={styles.emptyIcon}>
                <MaterialCommunityIcons
                  name="store-search-outline"
                  size={38}
                  color={colors.primary}
                />
              </View>

              <Text style={styles.emptyTitle}>No stockists found</Text>
              <Text style={styles.emptyText}>
                {search.trim().length > 0
                  ? "Try using a different search term."
                  : selectedArea !== "ALL"
                    ? "No stockists in this area."
                    : isSuperAdmin
                      ? "Add your first stockist to start placing orders."
                      : "No stockists have been assigned to your areas yet."}
              </Text>

              {isSuperAdmin && (
                <Pressable
                  style={styles.emptyAddButton}
                  onPress={() => router.push("/stockist/add")}
                >
                  <MaterialCommunityIcons
                    name="plus"
                    size={18}
                    color="#FFFFFF"
                  />
                  <Text style={styles.emptyAddText}>Add Stockist</Text>
                </Pressable>
              )}
            </View>
          )
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  scrollContent: {
    flexGrow: 1,
    paddingTop: 12,
    paddingBottom: 30,
  },
  container: {
    width: "100%",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  headerText: {
    flex: 1,
  },
  title: {
    fontSize: 18,
    fontStyle: "italic",
    fontWeight: "normal",
    color: "#000000",
    letterSpacing: -0.5,
  },
  subtitle: {
    marginTop: 4,
    fontSize: 13,
    color: colors.textSecondary,
    fontWeight: "400",
  },
  addIconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonPressed: {
    opacity: 0.85,
    backgroundColor: "#edededff"
  },
  filterPills: {
    flexDirection: "row",
    gap: 8,
    paddingRight: 14,
    paddingBottom: 12,
  },
  pillScroll: {
    flexGrow: 0,
  },
  filterPill: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 16,
  },
  filterPillActive: {
    backgroundColor: colors.primary,
  },
  filterPillInactive: {
    backgroundColor: "#F3F4F6",
  },
  pillLabel: {
    fontSize: 13,
  },
  pillLabelActive: {
    color: "#FFFFFF",
    fontWeight: "500",
  },
  pillLabelInactive: {
    color: "#9CA3AF",
    fontWeight: "400",
  },
  pillCountActive: {
    color: "#FFFFFF",
    fontWeight: "500",
  },
  pillCountInactive: {
    color: "#6B7280",
    fontWeight: "500",
  },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F3F4F6",
    borderRadius: 24,
    height: 44,
    paddingHorizontal: 14,
    marginTop: 0,
    marginBottom: 12,
  },
  searchInput: {
    flex: 1,
    marginLeft: 8,
    fontSize: 15,
    color: "#000000",
    fontWeight: "400",
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  sectionLabel: {
    fontSize: 14,
    fontWeight: "500",
    color: colors.text,
  },
  sectionCount: {
    fontSize: 12,
    fontWeight: "500",
    color: colors.primary,
    backgroundColor: colors.primarySoft,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  cardGrid: {
    gap: 12,
  },
  cardGridTablet: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 16,
  },
  cardWrapper: {
    width: "100%",
  },
  cardWrapperTablet: {
    width: "48%",
  },
  stockistRow: {
    gap: 16,
    marginBottom: 16,
  },
  stockistItem: {
    width: "100%",
    marginBottom: 10,
  },
  stockistItemTablet: {
    flex: 1,
    width: undefined,
    marginBottom: 0,
  },
  itemCard: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 16,
    backgroundColor: "#F9FAFB",
    overflow: "hidden",
    minHeight: 68,
  },
  itemImageBox: {
    width: 68,
    alignSelf: "stretch",
    backgroundColor: "#F3F4F6",
    justifyContent: "center",
    alignItems: "center",
  },
  itemInfo: {
    flex: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    justifyContent: "center",
  },
  itemTitle: {
    fontSize: 15,
    fontWeight: "500",
    color: "#000000",
  },
  itemSubtitle: {
    fontSize: 12,
    fontWeight: "300",
    color: "#000000",
    opacity: 0.6,
    marginTop: 2,
  },
  itemMeta: {
    fontSize: 11,
    fontWeight: "400",
    color: "#2563EB",
    marginTop: 3,
  },
  newOrderBtn: {
    width: 46,
    height: 46,
    borderRadius: 6,
    backgroundColor: "#e4e4e4ff",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 14,
  },
  emptyState: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 20,
    padding: 30,
    alignItems: "center",
    marginVertical: 12,
  },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: "500",
    color: "#000000",
  },
  emptyText: {
    fontSize: 13,
    color: colors.textSecondary,
    textAlign: "center",
    marginTop: 4,
    lineHeight: 18,
    fontWeight: "400",
  },
  emptyAddButton: {
    marginTop: 16,
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 9,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  emptyAddText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "500",
  },
});
