import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { PencilSimpleIcon, TrashIcon } from "phosphor-react-native";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { DetailSkeleton } from "../../components/Skeleton";
import { getMediaUrl } from "../../config/api";
import { useAuth } from "../../context/AuthContext";
import { useProducts } from "../../context/ProductContext";
import { useResponsive } from "../../hooks/useResponsive";
import { productService } from "../../services/productService";
import { colors } from "../../theme/colors";
import { Product } from "../../types/product";

export default function ProductDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { isSuperAdmin } = useAuth();
  const { products, refreshProducts } = useProducts();
  const { gutter, contentMaxWidth } = useResponsive();

  const [product, setProduct] = useState<Product | null>(() => {
    return products.find((item) => item.id === id) || null;
  });
  const [isLoading, setIsLoading] = useState(!product);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [activeImage, setActiveImage] = useState(0);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [activeOverlayIndex, setActiveOverlayIndex] = useState<number | null>(null);

  const loadProduct = useCallback(async () => {
    if (!id) return;
    const memory = products.find((item) => item.id === id);
    if (memory) {
      setProduct(memory);
      setIsLoading(false);
      return;
    }
    await refreshProducts(undefined, { force: true }).catch(() => { });
    setIsLoading(false);
  }, [id, products, refreshProducts]);

  useEffect(() => {
    const memory = products.find((item) => item.id === id);
    if (memory) {
      setProduct(memory);
      setIsLoading(false);
    } else {
      loadProduct();
    }
  }, [id, products, loadProduct]);

  useEffect(() => {
    setActiveImage(0);
    setActiveOverlayIndex(null);
  }, [id]);

  const onRefresh = useCallback(async () => {
    setIsRefreshing(true);
    await refreshProducts(undefined, { force: true }).catch(() => { });
    setIsRefreshing(false);
  }, [refreshProducts]);

  const rawImages = useMemo(() => {
    return product?.images && product.images.length > 0
      ? product.images
      : product?.imageUrl
        ? [product.imageUrl]
        : [];
  }, [product]);

  const images = useMemo(() => {
    return rawImages.map((u) => getMediaUrl(u)).filter((u): u is string => Boolean(u));
  }, [rawImages]);

  const imageWidth = Math.min(
    (contentMaxWidth ?? Dimensions.get("window").width) - gutter * 2,
    720
  );
  const imageHeight = Math.round(imageWidth * 0.75);

  const pickAndUploadImage = useCallback(async () => {
    const result = await DocumentPicker.getDocumentAsync({
      type: ["image/*"],
      copyToCacheDirectory: true,
    });
    if (result.canceled || !result.assets?.length) return null;
    const asset = result.assets[0];
    const name =
      asset.name ||
      `product.${(asset.mimeType?.split("/")[1] || "jpg").replace("jpeg", "jpg")}`;
    const formData = new FormData();
    if (Platform.OS === "web") {
      const res = await fetch(asset.uri);
      const blob = await res.blob();
      formData.append("file", blob, name);
    } else {
      formData.append("file", new File(asset.uri) as any, name);
    }
    const uploaded = await productService.uploadProductImage(formData);
    return uploaded.url;
  }, []);

  const handleAddImage = useCallback(async () => {
    if (!product || isUploadingImage) return;
    try {
      setIsUploadingImage(true);
      const url = await pickAndUploadImage();
      if (!url) return;
      const updated = await productService.updateProduct(product.id, {
        images: [...rawImages, url],
      });
      setProduct(updated);
      setActiveOverlayIndex(null);
      await refreshProducts(undefined, { force: true }).catch(() => {});
    } catch (err: any) {
      Alert.alert("Upload failed", err?.message ?? "Could not upload image.");
    } finally {
      setIsUploadingImage(false);
    }
  }, [product, isUploadingImage, pickAndUploadImage, rawImages, refreshProducts]);

  const handleReplaceImage = useCallback(
    async (index: number) => {
      if (!product || isUploadingImage) return;
      try {
        setIsUploadingImage(true);
        const url = await pickAndUploadImage();
        if (!url) return;
        const next = [...rawImages];
        next[index] = url;
        const updated = await productService.updateProduct(product.id, { images: next });
        setProduct(updated);
        setActiveOverlayIndex(null);
        await refreshProducts(undefined, { force: true }).catch(() => {});
      } catch (err: any) {
        Alert.alert("Update failed", err?.message ?? "Could not update image.");
      } finally {
        setIsUploadingImage(false);
      }
    },
    [product, isUploadingImage, pickAndUploadImage, rawImages, refreshProducts]
  );

  const handleDeleteImage = useCallback(
    async (index: number) => {
      if (!product || isUploadingImage) return;
      try {
        setIsUploadingImage(true);
        const next = rawImages.filter((_, i) => i !== index);
        const updated = await productService.updateProduct(product.id, { images: next });
        setProduct(updated);
        setActiveOverlayIndex(null);
        setActiveImage((prev) => Math.max(0, Math.min(prev, next.length - 1)));
        await refreshProducts(undefined, { force: true }).catch(() => {});
      } catch (err: any) {
        Alert.alert("Delete failed", err?.message ?? "Could not delete image.");
      } finally {
        setIsUploadingImage(false);
      }
    },
    [product, isUploadingImage, rawImages, refreshProducts]
  );

  const addImageTile = (
    <Pressable
      onPress={handleAddImage}
      disabled={isUploadingImage}
      style={[styles.addImageBox, { width: imageWidth, height: imageHeight }]}
      accessibilityLabel="Add product image"
    >
      {isUploadingImage ? (
        <ActivityIndicator color={colors.primary} />
      ) : (
        <MaterialCommunityIcons name="image-plus" size={40} color={colors.primary} />
      )}
      <Text style={styles.addImageTitle}>
        {isUploadingImage ? "Uploading..." : "Add product image"}
      </Text>
      <Text style={styles.addImageSubtitle}>
        {images.length === 0 ? "Tap to choose an image" : "Add another image"}
      </Text>
    </Pressable>
  );

  if (isLoading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View
          style={[
            styles.skeletonContainer,
            { paddingHorizontal: gutter, maxWidth: contentMaxWidth ?? 900 },
          ]}
        >
          <DetailSkeleton />
        </View>
      </SafeAreaView>
    );
  }

  if (!product) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.notFound}>
          <MaterialCommunityIcons
            name="package-variant-closed-remove"
            size={48}
            color={colors.textMuted}
          />
          <Text style={styles.notFoundTitle}>Product not found</Text>
          <Text style={styles.notFoundSubtitle}>
            This product may have been removed or is unavailable.
          </Text>
          <Pressable style={styles.backButtonSimple} onPress={() => router.back()}>
            <Text style={styles.backButtonText}>Go Back</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const priceNum = parseFloat(product.rate) || 0;
  const isOutOfStock = product.amount <= 0;
  const isLowStock = !isOutOfStock && product.amount <= 10;
  const expiry = product.expiry
    ? new Date(product.expiry).toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    })
    : "—";

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.scrollContent, { paddingHorizontal: gutter }]}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={onRefresh}
            tintColor={colors.primary}
          />
        }
      >
        <View
          style={[
            styles.container,
            contentMaxWidth ? { maxWidth: 900, width: "100%", alignSelf: "center" } : undefined,
          ]}
        >
          <View style={styles.header}>
            <Pressable style={styles.backButton} onPress={() => router.back()}>
              <MaterialCommunityIcons name="arrow-left" size={23} color={colors.text} />
            </Pressable>
            <Text style={styles.pageTitle}>Product Details</Text>
          </View>

          <View style={styles.imageCard}>
            {images.length > 0 || isSuperAdmin ? (
              <>
                <ScrollView
                  horizontal
                  pagingEnabled
                  showsHorizontalScrollIndicator={false}
                  onMomentumScrollEnd={(e) => {
                    const idx = Math.round(e.nativeEvent.contentOffset.x / imageWidth);
                    setActiveImage(idx);
                    setActiveOverlayIndex(null);
                  }}
                >
                  {images.map((uri, idx) => (
                    <Pressable
                      key={`${uri}-${idx}`}
                      onPress={() => isSuperAdmin && setActiveOverlayIndex((cur) => (cur === idx ? null : idx))}
                      style={{ width: imageWidth, height: imageHeight }}
                    >
                      <Image
                        source={{ uri }}
                        style={{ width: imageWidth, height: imageHeight, backgroundColor: "#F3F4F6" }}
                        contentFit="contain"
                      />
                      {isSuperAdmin && activeOverlayIndex === idx && (
                        <View style={styles.imageOverlay}>
                          <Pressable
                            style={styles.overlayBtn}
                            onPress={() => handleReplaceImage(idx)}
                            disabled={isUploadingImage}
                            accessibilityLabel="Edit image"
                          >
                            <PencilSimpleIcon size={22} color="#FFFFFF" weight="bold" />
                          </Pressable>
                          <Pressable
                            style={[styles.overlayBtn, styles.overlayBtnDanger]}
                            onPress={() => handleDeleteImage(idx)}
                            disabled={isUploadingImage}
                            accessibilityLabel="Delete image"
                          >
                            <TrashIcon size={22} color="#FFFFFF" weight="bold" />
                          </Pressable>
                        </View>
                      )}
                    </Pressable>
                  ))}
                  {isSuperAdmin && addImageTile}
                </ScrollView>
                {(images.length + (isSuperAdmin ? 1 : 0)) > 1 && (
                  <View style={styles.dotsRow}>
                    {Array.from({ length: images.length + (isSuperAdmin ? 1 : 0) }).map((_, idx) => (
                      <View
                        key={idx}
                        style={[styles.dot, idx === activeImage && styles.dotActive]}
                      />
                    ))}
                  </View>
                )}
              </>
            ) : (
              <View style={[styles.imagePlaceholder, { height: imageHeight }]}>
                <MaterialCommunityIcons name="image-outline" size={56} color="#9CA3AF" />
                <Text style={styles.imagePlaceholderText}>No image</Text>
              </View>
            )}
          </View>

          <View style={styles.mainCard}>
            <View style={styles.titleRow}>
              <View style={styles.titleBlock}>
                <Text style={styles.productName}>{product.name}</Text>
                <Text style={styles.productMeta}>
                  {(product.type || "Product") + " · " + (product.unit || "Unit")}
                </Text>
              </View>
              {isSuperAdmin && (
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
                    {isOutOfStock ? "Out of stock" : `${product.amount} in stock`}
                  </Text>
                </View>
              )}
            </View>
            <Text style={styles.price}>Rs. {priceNum.toFixed(2)}</Text>
          </View>

          <Text style={styles.sectionTitle}>Product Information</Text>
          <View style={styles.detailsCard}>
            <DetailRow icon="shape-outline" label="Type" value={product.type || "—"} />
            <View style={styles.divider} />
            <DetailRow icon="package-variant-closed" label="Unit" value={product.unit || "—"} />
            <View style={styles.divider} />
            <DetailRow icon="barcode" label="Batch" value={product.batch || "—"} />
            <View style={styles.divider} />
            <DetailRow icon="calendar-outline" label="Expiry" value={expiry} />
            {isSuperAdmin && (
              <>
                <View style={styles.divider} />
                <DetailRow
                  icon="counter"
                  label="Stock Quantity"
                  value={String(product.amount ?? 0)}
                />
              </>
            )}
            {product.remarks ? (
              <>
                <View style={styles.divider} />
                <DetailRow icon="note-text-outline" label="Remarks" value={product.remarks} />
              </>
            ) : null}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function DetailRow({
  icon,
  label,
  value,
}: {
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  label: string;
  value: string;
}) {
  return (
    <View style={styles.detailRow}>
      <View style={styles.detailIcon}>
        <MaterialCommunityIcons name={icon} size={20} color={colors.primary} />
      </View>
      <View style={styles.detailText}>
        <Text style={styles.detailLabel}>{label}</Text>
        <Text style={styles.detailValue}>{value}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  scrollContent: { paddingTop: 8, paddingBottom: 60 },
  container: { flex: 1 },
  skeletonContainer: { flex: 1, width: "100%", alignSelf: "center", paddingTop: 16 },
  header: { flexDirection: "row", alignItems: "center", marginBottom: 20 },
  backButton: {
    width: 44,
    height: 44,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  pageTitle: { fontSize: 22, fontWeight: "600", color: colors.text },
  imageCard: {
    backgroundColor: colors.card,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
    marginBottom: 16,
  },
  imagePlaceholder: {
    backgroundColor: "#F3F4F6",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  imagePlaceholderText: { fontSize: 13, color: colors.textMuted, fontWeight: "400" },
  addImageBox: {
    borderWidth: 2,
    borderStyle: "dashed",
    borderColor: "#CBD5E1",
    backgroundColor: "#F8FAFC",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    padding: 16,
  },
  addImageTitle: { fontSize: 15, fontWeight: "600", color: colors.text },
  addImageSubtitle: { fontSize: 12, color: colors.textSecondary, fontWeight: "400" },
  imageOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0,0,0,0.38)",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 18,
  },
  overlayBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: "rgba(255,255,255,0.22)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.45)",
    alignItems: "center",
    justifyContent: "center",
  },
  overlayBtnDanger: {
    backgroundColor: "rgba(239,68,68,0.35)",
    borderColor: "rgba(239,68,68,0.6)",
  },
  dotsRow: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
    paddingVertical: 10,
  },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#D1D5DB" },
  dotActive: { backgroundColor: colors.primary, width: 16 },
  mainCard: {
    backgroundColor: colors.card,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 18,
  },
  titleRow: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  titleBlock: { flex: 1 },
  productName: { fontSize: 20, fontWeight: "600", color: colors.text },
  productMeta: { marginTop: 4, fontSize: 13, color: colors.textSecondary, fontWeight: "400" },
  price: { marginTop: 14, fontSize: 22, fontWeight: "600", color: colors.text },
  stockBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  stockBadgeIn: { backgroundColor: colors.successSoft, borderColor: colors.success },
  stockBadgeLow: { backgroundColor: colors.warningSoft, borderColor: colors.warning },
  stockBadgeOut: { backgroundColor: colors.dangerSoft, borderColor: colors.danger },
  stockBadgeText: { fontSize: 11, fontWeight: "500" },
  stockTextIn: { color: colors.success },
  stockTextLow: { color: colors.warning },
  stockTextOut: { color: colors.danger },
  sectionTitle: {
    marginTop: 24,
    marginBottom: 12,
    fontSize: 16,
    fontWeight: "600",
    color: colors.text,
  },
  detailsCard: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    paddingHorizontal: 16,
  },
  detailRow: { flexDirection: "row", alignItems: "center", paddingVertical: 14 },
  detailIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  detailText: { flex: 1 },
  detailLabel: { fontSize: 11, color: colors.textSecondary, fontWeight: "400" },
  detailValue: { marginTop: 2, fontSize: 14, fontWeight: "500", color: colors.text },
  divider: { height: 1, backgroundColor: colors.border },
  notFound: { flex: 1, alignItems: "center", justifyContent: "center", padding: 30 },
  notFoundTitle: { marginTop: 14, fontSize: 18, fontWeight: "600", color: colors.text },
  notFoundSubtitle: {
    marginTop: 6,
    fontSize: 13,
    color: colors.textSecondary,
    textAlign: "center",
    lineHeight: 18,
    fontWeight: "400",
  },
  backButtonSimple: {
    marginTop: 20,
    paddingHorizontal: 20,
    paddingVertical: 11,
    backgroundColor: colors.primary,
    borderRadius: 12,
  },
  backButtonText: { color: "#FFFFFF", fontWeight: "500" },
});
