import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { Image } from "expo-image";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState, useEffect } from "react";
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

import { getMediaUrl } from "../../config/api";
import { useAuth } from "../../context/AuthContext";
import { useProducts } from "../../context/ProductContext";
import { useResponsive } from "../../hooks/useResponsive";
import { colors } from "../../theme/colors";
import { ProductCardSkeleton } from "../../components/Skeleton";
import { TopBar } from "../../components/TopBar";

export default function ProductsScreen() {
  const { isSuperAdmin } = useAuth();
  const { products, isLoading, refreshProducts, catalogOptions } = useProducts();
  const { isTablet, gutter, contentMaxWidth } = useResponsive();

  const [search, setSearch] = useState("");
  const [selectedType, setSelectedType] = useState<string>("ALL");
  const [isRefreshing, setIsRefreshing] = useState(false);

  useFocusEffect(
    useCallback(() => {
      refreshProducts().catch(() => { });
    }, [refreshProducts])
  );

  const onRefresh = useCallback(async () => {
    setIsRefreshing(true);
    await refreshProducts(undefined, { force: true }).catch(() => { });
    setIsRefreshing(false);
  }, [refreshProducts]);

  // Product types sourced from the backend catalogue, with counts from the
  // loaded products. Every active catalogue type is included, even ones that
  // currently have no products, so the pills always mirror the backend.
  const typeOptions = useMemo(() => {
    const byName = new Map<string, { name: string; count: number }>();

    for (const product of products) {
      const name = product.type?.trim();
      if (!name) continue;
      const key = name.toLowerCase();
      const existing = byName.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        byName.set(key, { name, count: 1 });
      }
    }

    for (const type of catalogOptions?.types ?? []) {
      const name = type.name?.trim();
      if (!name) continue;
      const key = name.toLowerCase();
      if (!byName.has(key)) {
        byName.set(key, { name, count: 0 });
      }
    }

    return Array.from(byName.values()).sort((a, b) =>
      a.name.localeCompare(b.name)
    );
  }, [products, catalogOptions]);

  const pillOptions = useMemo(
    () => [
      { name: "ALL", label: "All", count: products.length },
      ...typeOptions.map((type) => ({
        name: type.name,
        label: type.name,
        count: type.count,
      })),
    ],
    [typeOptions, products.length]
  );

  // Filtered products list
  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase();

    return products.filter((product) => {
      const matchesType =
        selectedType === "ALL" ||
        (product.type &&
          product.type.trim().toLowerCase() === selectedType.toLowerCase());

      if (!matchesType) return false;

      if (!query) return true;

      const nameMatch = product.name?.toLowerCase().includes(query);
      const batchMatch = product.batch?.toLowerCase().includes(query);
      const typeMatch = product.type?.toLowerCase().includes(query);
      const unitMatch = product.unit?.toLowerCase().includes(query);

      return nameMatch || batchMatch || typeMatch || unitMatch;
    });
  }, [products, search, selectedType]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <TopBar />
      <FlatList
        key={isTablet ? "products-tablet" : "products-phone"}
        data={filteredProducts}
        keyExtractor={(item) => item.id}
        numColumns={isTablet ? 2 : 1}
        columnWrapperStyle={isTablet ? styles.productRow : undefined}
        renderItem={({ item: product }) => {
          const priceNum = parseFloat(product.rate) || 0;
          const isOutOfStock = product.amount <= 0;
          const isLowStock = !isOutOfStock && product.amount <= 10;
          const imageUrl = getMediaUrl(product.images?.[0] ?? product.imageUrl);

          return (
            <View
              style={[
                styles.productItem,
                isTablet && styles.productItemTablet,
              ]}
            >
              <Pressable
                style={({ pressed }) => [
                  styles.itemCard,
                  pressed && { opacity: 0.88 },
                ]}
                onPress={() =>
                  router.push({
                    pathname: "/product/[id]",
                    params: { id: product.id },
                  })
                }
              >
                {/* Image Box */}
                <View style={styles.itemImageBox}>
                  {imageUrl ? (
                    <Image
                      source={{ uri: imageUrl }}
                      style={styles.itemImage}
                      contentFit="cover"
                    />
                  ) : (
                    <MaterialCommunityIcons
                      name="image-outline"
                      size={26}
                      color="#9CA3AF"
                    />
                  )}
                </View>

                {/* Info */}
                <View style={styles.itemInfo}>
                  <Text style={styles.itemTitle} numberOfLines={1}>
                    {product.name}
                  </Text>
                  <Text style={styles.itemSubtitle} numberOfLines={1}>
                    {product.type || "Medicine"} • {product.unit || "Unit"}
                  </Text>
                  <Text style={styles.itemPrice}>
                    Rs. {priceNum.toFixed(2)}
                  </Text>
                </View>

                {/* Stock Tag on the right */}
                {isSuperAdmin && (
                  <View style={styles.itemRightAction}>
                    <View
                      style={[
                        styles.stockBadge,
                        isOutOfStock
                          ? styles.stockBadgeOut
                          : isLowStock
                            ? styles.stockBadgeLow
                            : styles.stockBadgeIn,
                      ]}
                    >
                      <Text
                        style={[
                          styles.stockBadgeText,
                          isOutOfStock
                            ? styles.stockTextOut
                            : isLowStock
                              ? styles.stockTextLow
                              : styles.stockTextIn,
                        ]}
                      >
                        {isOutOfStock
                          ? "Out of stock"
                          : `${product.amount} in stock`}
                      </Text>
                    </View>
                  </View>
                )}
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
                <Text style={styles.title}>Products</Text>
              </View>

              {/* Admin Add Product Shortcut */}
              {isSuperAdmin && (
                <Pressable
                  style={({ pressed }) => [
                    styles.adminAddButton,
                    pressed && styles.buttonPressed,
                  ]}
                  onPress={() => router.push("/product/add")}
                  hitSlop={8}
                  accessibilityLabel="Add Product"
                >
                  <MaterialCommunityIcons name="plus" size={24} color="#000000" />
                </Pressable>
              )}
            </View>

            {/* TYPE FILTER PILLS */}
            {typeOptions.length > 0 && (
              <ScrollView
                horizontal
                nestedScrollEnabled
                showsHorizontalScrollIndicator={false}
                style={styles.pillScroll}
                contentContainerStyle={styles.filterRow}
              >
                {pillOptions.map((option) => {
                  const isSelected = selectedType === option.name;
                  return (
                    <Pressable
                      key={option.name}
                      onPress={() => setSelectedType(option.name)}
                      style={[
                        styles.filterPill,
                        isSelected
                          ? styles.filterPillActive
                          : styles.filterPillInactive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.pillLabel,
                          isSelected
                            ? styles.pillLabelActive
                            : styles.pillLabelInactive,
                        ]}
                      >
                        {option.label}{" "}
                        <Text
                          style={
                            isSelected
                              ? styles.pillCountActive
                              : styles.pillCountInactive
                          }
                        >
                          {option.count}
                        </Text>
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            )}

            {/* SEARCH BAR */}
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
          </View>
        }
        ListEmptyComponent={
          isLoading && !isRefreshing && products.length === 0 ? (
            <View style={[styles.grid, isTablet && styles.gridTablet]}>
              {Array.from({ length: 4 }).map((_, index) => (
                <View
                  key={index}
                  style={[
                    styles.cardWrapper,
                    isTablet && styles.cardWrapperTablet,
                  ]}
                >
                  <ProductCardSkeleton />
                </View>
              ))}
            </View>
          ) : (
            <View style={styles.emptyContainer}>
              <MaterialCommunityIcons
                name="package-variant"
                size={48}
                color={colors.textMuted}
              />
              <Text style={styles.emptyTitle}>No products found</Text>
              <Text style={styles.emptySubtitle}>
                Try adjusting your search query or selected filter.
              </Text>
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
    paddingTop: 12,
    paddingBottom: 100, // room for bottom bar and FAB
  },
  container: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  headerText: {
    flex: 1,
  },
  title: {
    fontSize: 18,
    fontWeight: "normal",
    color: "#000000",
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 13,
    fontWeight: "300",
    color: "#000000",
    marginTop: 2,
  },
  adminAddButton: {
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
  filterRow: {
    flexDirection: "row",
    gap: 8,
    paddingBottom: 12,
    paddingRight: 14,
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
  loadingContainer: {
    paddingVertical: 48,
    alignItems: "center",
  },
  grid: {
    flexDirection: "column",
    gap: 10,
  },
  gridTablet: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  productRow: {
    gap: 12,
    marginBottom: 12,
  },
  productItem: {
    width: "100%",
    marginBottom: 10,
  },
  productItemTablet: {
    flex: 1,
    width: undefined,
    marginBottom: 0,
  },
  cardWrapper: {
    width: "100%",
  },
  cardWrapperTablet: {
    width: "48.5%",
  },
  itemCard: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#F0F2F5",
    backgroundColor: "#F9FAFB",
    overflow: "hidden",
    minHeight: 68,
  },
  itemImageBox: {
    width: 68,
    height: 68,
    backgroundColor: "#F3F4F6",
    justifyContent: "center",
    alignItems: "center",
  },
  itemImage: {
    width: "100%",
    height: "100%",
  },
  itemInfo: {
    flex: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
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
  itemPrice: {
    fontSize: 13,
    fontWeight: "400",
    color: "#000000",
    marginTop: 3,
  },
  itemRightAction: {
    paddingRight: 14,
    justifyContent: "center",
    alignItems: "flex-end",
  },
  stockBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
  },
  stockBadgeIn: {
    backgroundColor: colors.successSoft,
    borderColor: colors.success,
  },
  stockBadgeLow: {
    backgroundColor: colors.warningSoft,
    borderColor: colors.warning,
  },
  stockBadgeOut: {
    backgroundColor: colors.dangerSoft,
    borderColor: colors.danger,
  },
  stockBadgeText: {
    fontSize: 11,
    fontWeight: "500",
  },
  stockTextIn: {
    color: colors.success,
  },
  stockTextLow: {
    color: colors.warning,
  },
  stockTextOut: {
    color: colors.danger,
  },
  emptyContainer: {
    paddingVertical: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: "500",
    color: "#000000",
    marginTop: 12,
  },
  emptySubtitle: {
    fontSize: 13,
    fontWeight: "300",
    color: "#000000",
    marginTop: 4,
    textAlign: "center",
    maxWidth: 260,
  },
});
