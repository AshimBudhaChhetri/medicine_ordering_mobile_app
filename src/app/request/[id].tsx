import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { OrderDocumentsModal } from "../../components/OrderDocumentsModal";
import { OrderReviewSheet } from "../../components/OrderReviewSheet";
import { DetailSkeleton } from "../../components/Skeleton";
import { getMediaUrl } from "../../config/api";
import { useAuth } from "../../context/AuthContext";
import { useRequests } from "../../context/RequestContext";
import { useResponsive } from "../../hooks/useResponsive";
import { documentService } from "../../services/documentService";
import { orderService } from "../../services/orderService";
import { Order, OrderItem, OrderItemStatus, OrderStatus } from "../../types/order";
import { convertTextStyleToRNTextStyle } from "expo-router/build/utils/font.js";

function formatMoney(value: number | string | null | undefined): string {
  if (value == null) return "—";
  const n = typeof value === "string" ? Number(value) : value;
  if (Number.isNaN(n)) return "—";
  return `Rs.${n.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatNumber(value: number | string | null | undefined): string {
  if (value == null) return "—";
  const n = typeof value === "string" ? Number(value) : value;
  if (Number.isNaN(n)) return "—";
  return n.toLocaleString("en-IN", { maximumFractionDigits: 2 });
}

function formatDateTime(value?: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

function stockistLabel(order: Order): string {
  const fromArea = order.stockist?.area?.name;
  const from = fromArea
    ? `${order.stockist.name}, ${fromArea}`
    : order.stockist?.name || "Direct Order";

  if (order.orderType === "STOCKIST_TRANSFER") {
    const toArea = order.toStockist?.area?.name;
    const to = order.toStockist
      ? toArea
        ? `${order.toStockist.name}, ${toArea}`
        : order.toStockist.name
      : "Unknown destination";
    return `${from} → ${to}`;
  }

  return from;
}

function stockistLocationLabel(order: Order): string {
  if (order.orderType === "STOCKIST_TRANSFER") {
    const fromLoc = order.stockist?.location || "—";
    const toLoc = order.toStockist?.location || "Unknown";
    return `${fromLoc} → ${toLoc}`;
  }
  return order.stockist?.location || "—";
}

const OVERVIEW_GRADIENTS: Record<OrderStatus, readonly [string, string, string]> = {
  approved: ["#D1FAE5", "#ECFDF5", "#FFFFFF"],
  rejected: ["#FEE2E2", "#FEF2F2", "#FFFFFF"],
  pending: ["#FEF3C7", "#FFFBEB", "#FFFFFF"],
};

const STATUS_CONFIG: Record<
  OrderStatus,
  {
    label: string;
    bg: string;
    icon: keyof typeof MaterialCommunityIcons.glyphMap;
  }
> = {
  pending: {
    label: "Pending",
    bg: "#EAB308",
    icon: "circle-outline",
  },
  approved: {
    label: "Approved",
    bg: "#16A34A",
    icon: "check-circle-outline",
  },
  rejected: {
    label: "Rejected",
    bg: "#DC2626",
    icon: "close-circle-outline",
  },
};

function AllocateQtyControl({
  item,
  resetKey,
  onCommit,
  onValidationError,
}: {
  item: OrderItem;
  resetKey: number;
  onCommit: (item: OrderItem, nextQty: number) => void;
  onValidationError: (message: string) => void;
}) {
  const allocated = item.allocatedQuantity ?? item.quantity;
  const [draft, setDraft] = useState<string | null>(null);

  useEffect(() => {
    setDraft(null);
  }, [resetKey, allocated]);

  const displayValue = draft !== null ? draft : String(allocated);
  const parsedDisplay = displayValue.trim() !== "" ? Number(displayValue) : NaN;
  const current = Number.isInteger(parsedDisplay) ? parsedDisplay : allocated;

  const commitDraft = () => {
    if (draft === null) return;
    const trimmed = draft.trim();
    if (trimmed === "") {
      onValidationError("Enter a whole number.");
      setDraft(null);
      return;
    }
    const next = Number(trimmed);
    if (!Number.isInteger(next) || next < 0) {
      onValidationError("Enter a whole number.");
      setDraft(null);
      return;
    }
    if (next > item.quantity) {
      onValidationError(`Cannot exceed requested quantity (${item.quantity}).`);
      setDraft(null);
      return;
    }
    setDraft(null);
    if (next !== allocated) {
      onCommit(item, next);
    }
  };

  const step = (delta: number) => {
    const parsedDraft =
      draft !== null && draft.trim() !== "" ? Number(draft) : NaN;
    const base = Number.isInteger(parsedDraft) ? parsedDraft : allocated;
    const next = base + delta;
    if (next < 0) {
      onValidationError("Quantity cannot be negative.");
      setDraft(null);
      return;
    }
    if (next > item.quantity) {
      onValidationError(`Cannot exceed requested quantity (${item.quantity}).`);
      setDraft(null);
      return;
    }
    setDraft(null);
    if (next !== allocated) {
      onCommit(item, next);
    }
  };

  return (
    <View style={styles.stepperRow}>
      <Pressable
        style={({ pressed }) => [
          styles.stepperBtn,
          current <= 0 && styles.stepperBtnDisabled,
          pressed && current > 0 && { opacity: 0.65 },
        ]}
        onPress={() => step(-1)}
        disabled={current <= 0}
        accessibilityLabel={`Decrease allocated quantity for ${item.productName}`}
      >
        <MaterialCommunityIcons
          name="minus"
          size={20}
          color={current <= 0 ? "#9CA3AF" : "#000000"}
        />
      </Pressable>

      <TextInput
        style={styles.stepperInput}
        value={displayValue}
        onChangeText={setDraft}
        onBlur={commitDraft}
        onSubmitEditing={commitDraft}
        keyboardType="number-pad"
        returnKeyType="done"
        selectTextOnFocus
        accessibilityLabel={`Allocated quantity for ${item.productName}`}
      />

      <Pressable
        style={({ pressed }) => [
          styles.stepperBtn,
          current >= item.quantity && styles.stepperBtnDisabled,
          pressed && current < item.quantity && { opacity: 0.65 },
        ]}
        onPress={() => step(1)}
        disabled={current >= item.quantity}
        accessibilityLabel={`Increase allocated quantity for ${item.productName}`}
      >
        <MaterialCommunityIcons
          name="plus"
          size={20}
          color={current >= item.quantity ? "#9CA3AF" : "#000000"}
        />
      </Pressable>
    </View>
  );
}

export default function OrderDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { isSuperAdmin } = useAuth();
  const { orders, getOrderById, syncOrder, approveOrder, rejectOrder } =
    useRequests();
  const { isTablet, gutter, contentMaxWidth } = useResponsive();

  const cachedOrder = useMemo(
    () => (id ? orders.find((o) => o.id === id) ?? null : null),
    [id, orders]
  );

  const [order, setOrder] = useState<Order | null>(cachedOrder);
  const [hasDocuments, setHasDocuments] = useState(false);
  const [isLoading, setIsLoading] = useState(!cachedOrder);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isActionLoading, setIsActionLoading] = useState(false);
  const [isRemarksOpen, setIsRemarksOpen] = useState(false);
  const [isDocumentsOpen, setIsDocumentsOpen] = useState(false);
  const [isRejectModalOpen, setIsRejectModalOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [isStatusModalOpen, setIsStatusModalOpen] = useState(false);
  const [allocationResetKey, setAllocationResetKey] = useState(0);
  const [toast, setToast] = useState<{
    message: string;
    tone: "error" | "success";
  } | null>(null);

  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const allocationSeqRef = useRef(0);
  const allocationInFlightRef = useRef(0);
  const rollbackSnapshotRef = useRef<Order | null>(null);
  const orderRef = useRef<Order | null>(order);

  useEffect(() => {
    orderRef.current = order;
  }, [order]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const showToast = useCallback(
    (message: string, tone: "error" | "success" = "error") => {
      setToast({ message, tone });
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      toastTimerRef.current = setTimeout(() => {
        setToast(null);
      }, 3200);
    },
    []
  );

  const loadData = useCallback(async () => {
    if (!id) return;
    try {
      const [foundOrder, attachedDocs] = await Promise.all([
        getOrderById(id),
        documentService.getOrderDocuments(id).catch(() => []),
      ]);
      if (allocationInFlightRef.current === 0) {
        setOrder(foundOrder ?? null);
      }
      setHasDocuments((attachedDocs?.length ?? 0) > 0);
    } catch {
      if (!orderRef.current) setOrder(null);
    } finally {
      setIsLoading(false);
    }
  }, [id, getOrderById]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  const onRefresh = useCallback(async () => {
    setIsRefreshing(true);
    await loadData();
    setIsRefreshing(false);
  }, [loadData]);

  const handleApprove = async () => {
    if (!id || isActionLoading) return;
    try {
      setIsActionLoading(true);
      const updated = await approveOrder(id);
      setOrder(updated);
      setIsStatusModalOpen(false);
      showToast(`Order ${updated.orderNo} approved`, "success");
    } catch (err: any) {
      showToast(err?.message || "Failed to approve order", "error");
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleRejectSubmit = async () => {
    if (!id || isActionLoading) return;
    try {
      setIsActionLoading(true);
      const trimmed = rejectReason.trim();
      const updated = await rejectOrder(id, trimmed || undefined);
      setOrder(updated);
      setRejectReason("");
      setIsRejectModalOpen(false);
      showToast(`Order ${updated.orderNo} rejected`, "success");
    } catch (err: any) {
      showToast(err?.message || "Failed to reject order", "error");
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleUpdateAllocation = async (item: OrderItem, nextQty: number) => {
    const currentOrder = orderRef.current;
    if (!currentOrder || currentOrder.status !== "pending") return;

    if (allocationInFlightRef.current === 0) {
      rollbackSnapshotRef.current = currentOrder;
    }

    const seq = ++allocationSeqRef.current;
    allocationInFlightRef.current += 1;

    const updatedItems = currentOrder.items.map((candidate) => {
      if (candidate.id !== item.id) return candidate;
      const nextStatus: OrderItemStatus =
        nextQty >= candidate.quantity ? "FULFILLED" : "PARTIAL";
      const nextAmount = Number((candidate.rate * nextQty).toFixed(2));
      return {
        ...candidate,
        allocatedQuantity: nextQty,
        status: nextStatus,
        amount: nextAmount,
      };
    });

    const nextGrandTotal = Number(
      updatedItems.reduce((sum, entry) => sum + entry.amount, 0).toFixed(2)
    );

    const optimisticOrder: Order = {
      ...currentOrder,
      items: updatedItems,
      grandTotal: nextGrandTotal,
    };

    setOrder(optimisticOrder);
    syncOrder(optimisticOrder);

    let failed = false;
    try {
      const serverOrder = await orderService.updateItemAllocation(
        currentOrder.id,
        item.id,
        nextQty
      );
      if (seq === allocationSeqRef.current) {
        setOrder(serverOrder);
        syncOrder(serverOrder);
      }
    } catch (err: any) {
      failed = true;
      showToast(err?.message || "Failed to update allocated quantity.", "error");
      if (seq === allocationSeqRef.current && rollbackSnapshotRef.current) {
        const rollback = rollbackSnapshotRef.current;
        setOrder(rollback);
        syncOrder(rollback);
        setAllocationResetKey((k) => k + 1);
      }
    } finally {
      allocationInFlightRef.current = Math.max(
        0,
        allocationInFlightRef.current - 1
      );
      if (allocationInFlightRef.current === 0) {
        if (failed) {
          const fresh = await getOrderById(currentOrder.id);
          if (fresh) {
            setOrder(fresh);
            syncOrder(fresh);
            setAllocationResetKey((k) => k + 1);
          }
        }
        rollbackSnapshotRef.current = null;
      }
    }
  };

  if (isLoading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View
          style={[
            styles.skeletonContainer,
            { paddingHorizontal: gutter, maxWidth: contentMaxWidth },
          ]}
        >
          <DetailSkeleton />
        </View>
      </SafeAreaView>
    );
  }

  if (!order) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centered}>
          <MaterialCommunityIcons
            name="file-document-remove-outline"
            size={48}
            color="#9CA3AF"
          />
          <Text style={styles.notFoundTitle}>Order not found</Text>
          <Text style={styles.notFoundText}>
            This order may have been deleted or is not accessible.
          </Text>
          <Pressable
            style={styles.backSimpleButton}
            onPress={() => router.back()}
          >
            <Text style={styles.backSimpleText}>Go Back</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const normalizedStatus: OrderStatus =
    order.status === "approved" || order.status === "rejected"
      ? order.status
      : "pending";
  const isPending = normalizedStatus === "pending";
  const isTransfer = order.orderType === "STOCKIST_TRANSFER";
  const statusMeta = STATUS_CONFIG[normalizedStatus];

  const totalRequested =
    order.totalQuantity ||
    order.items.reduce((sum, item) => sum + item.quantity, 0);
  const totalAllocated = order.items.reduce(
    (sum, item) => sum + (item.allocatedQuantity ?? item.quantity),
    0
  );
  const remainingDemand = Math.max(0, totalRequested - totalAllocated);
  const fullyAllocated = order.items.filter((item) => {
    const alloc = item.allocatedQuantity ?? item.quantity;
    return (item.status ?? (alloc >= item.quantity ? "FULFILLED" : "PARTIAL")) === "FULFILLED";
  }).length;
  const partiallyAllocated = order.items.filter((item) => {
    const alloc = item.allocatedQuantity ?? item.quantity;
    return (item.status ?? (alloc >= item.quantity ? "FULFILLED" : "PARTIAL")) === "PARTIAL";
  }).length;

  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "bottom"]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={onRefresh}
            colors={["#000000"]}
          />
        }
        contentContainerStyle={[
          styles.scrollContent,
          { paddingHorizontal: gutter },
        ]}
      >
        <View
          style={[
            styles.container,
            { maxWidth: contentMaxWidth, alignSelf: "center", width: "100%" },
          ]}
        >
          {/* Header Row */}
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <Pressable
                style={({ pressed }) => [
                  styles.backButton,
                  pressed && { opacity: 0.7 },
                ]}
                onPress={() => router.back()}
                hitSlop={8}
                accessibilityLabel="Back to orders"
              >
                <MaterialCommunityIcons
                  name="arrow-left"
                  size={20}
                  color="#000000"
                />
              </Pressable>

              <Text style={styles.pageTitle}>Order Details</Text>

              <Pressable
                style={({ pressed }) => [
                  styles.remarksButton,
                  Boolean(order.rejectionReason) && styles.remarksButtonHighlighted,
                  pressed && { opacity: 0.7 },
                ]}
                onPress={() => setIsRemarksOpen(true)}
                accessibilityLabel="Comments and timeline"
              >
                <MaterialCommunityIcons
                  name="message-text-outline"
                  size={18}
                  color={order.rejectionReason ? "#B91C1C" : "#000000"}
                />
              </Pressable>

              <Pressable
                style={({ pressed }) => [
                  styles.remarksButton,
                  hasDocuments && styles.documentsButtonHighlighted,
                  pressed && { opacity: 0.7 },
                ]}
                onPress={() => setIsDocumentsOpen(true)}
                accessibilityLabel="Attached documents"
              >
                <MaterialCommunityIcons
                  name="paperclip"
                  size={18}
                  color="#000000"
                />
              </Pressable>
            </View>

            {isSuperAdmin && isPending && (
              <View style={styles.headerActions}>
                <Pressable
                  style={({ pressed }) => [
                    styles.rejectButton,
                    isActionLoading && styles.btnDisabled,
                    pressed && { opacity: 0.75 },
                  ]}
                  onPress={() => setIsRejectModalOpen(true)}
                  disabled={isActionLoading}
                >
                  <MaterialCommunityIcons
                    name="close-octagon-outline"
                    size={16}
                    color="#DC2626"
                  />
                  <Text style={styles.rejectButtonText}>Reject</Text>
                </Pressable>

                <Pressable
                  style={({ pressed }) => [
                    styles.approveButton,
                    isActionLoading && styles.btnDisabled,
                    pressed && { opacity: 0.85 },
                  ]}
                  onPress={handleApprove}
                  disabled={isActionLoading}
                >
                  {isActionLoading ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <MaterialCommunityIcons
                      name="check"
                      size={16}
                      color="#FFFFFF"
                    />
                  )}
                  <Text style={styles.approveButtonText}>Approve</Text>
                </Pressable>
              </View>
            )}
          </View>

          {/* Top Overview Card with Status Gradient */}
          <LinearGradient
            colors={OVERVIEW_GRADIENTS[normalizedStatus]}
            start={{ x: 0, y: 1 }}
            end={{ x: 1, y: 0 }}
            style={styles.overviewCard}
          >
            {/* Stockist / Transfer + Status Badge */}
            <View style={styles.overviewBlock}>
              <View style={styles.overviewIconBox}>
                <MaterialCommunityIcons
                  name="storefront-outline"
                  size={20}
                  color="#000000"
                />
              </View>

              <View style={styles.overviewTextCol}>
                <Text style={styles.metaLabel}>
                  {isTransfer ? "Transfer" : "Stockist"}
                </Text>
                <View style={styles.stockistTitleRow}>
                  <Text style={styles.stockistName}>{stockistLabel(order)}</Text>
                  <Pressable
                    style={({ pressed }) => [
                      styles.statusPill,
                      { backgroundColor: statusMeta.bg },
                      pressed && { opacity: 0.85 },
                    ]}
                    onPress={() => setIsStatusModalOpen(true)}
                    accessibilityLabel={`Status ${statusMeta.label}. Tap for details`}
                  >
                    <MaterialCommunityIcons
                      name={statusMeta.icon}
                      size={14}
                      color="#FFFFFF"
                    />
                    <Text style={styles.statusPillText}>{statusMeta.label}</Text>
                  </Pressable>
                </View>

                <View style={styles.inlineMetaRow}>
                  <MaterialCommunityIcons
                    name="map-marker-outline"
                    size={14}
                    color="#636363ff"
                  />
                  <Text style={styles.metaLightText} numberOfLines={2}>
                    {stockistLocationLabel(order)}
                  </Text>
                </View>
              </View>
            </View>

            <View style={styles.sectionDivider} />

            {/* Order Number + Meta + Grand Total */}
            <View style={styles.overviewBottomRow}>
              <View style={styles.orderMetaLeft}>
                <View style={styles.overviewIconBox}>
                  <MaterialCommunityIcons
                    name="file-document-outline"
                    size={20}
                    color="#000000"
                  />
                </View>

                <View style={styles.overviewTextCol}>
                  <Text style={styles.orderNoText}>{order.orderNo}</Text>

                  <View style={styles.inlineMetaRow}>
                    <MaterialCommunityIcons
                      name="calendar-plus"
                      size={13}
                      color="#636363ff"
                    />
                    <Text style={styles.metaNormalText}>
                      {formatDateTime(order.createdAt)}
                    </Text>
                  </View>

                  <View style={styles.inlineMetaRow}>
                    <MaterialCommunityIcons
                      name="account-outline"
                      size={13}
                      color="#636363ff"
                    />
                    <Text style={styles.metaNormalText}>
                      {order.createdBy?.name || "MR"}
                      {order.createdBy?.role ? ` (${order.createdBy.role})` : ""}
                    </Text>
                  </View>

                  {order.approvedBy && (
                    <View style={styles.inlineMetaRow}>
                      <MaterialCommunityIcons
                        name="shield-check-outline"
                        size={13}
                        color="#636363ff"
                      />
                      <Text style={styles.metaNormalText}>
                        {order.approvedBy.name}
                      </Text>
                    </View>
                  )}
                  {order.approvedBy && (
                    <View style={styles.inlineMetaRow}>
                      <MaterialCommunityIcons
                        name="calendar-check"
                        size={13}
                        color="#636363ff"
                      />
                      <Text style={styles.metaNormalText}>
                        {order.approvedAt
                          ? `${formatDateTime(order.approvedAt)}`
                          : ""}
                      </Text>
                    </View>
                  )}
                </View>
              </View>

              <View style={styles.grandTotalCol}>
                <Text style={styles.metaLightText}>Grand total</Text>
                <Text style={styles.grandTotalValue}>
                  {formatMoney(order.grandTotal)}
                </Text>
              </View>
            </View>
          </LinearGradient>

          {/* Summary + Allocation Breakdown Cards */}
          <View style={[styles.summaryGrid, isTablet && styles.summaryGridTablet]}>
            <View style={[styles.card, isTablet && styles.summaryGridCardTablet]}>
              <View style={styles.cardHeaderRow}>
                <MaterialCommunityIcons
                  name="file-document-outline"
                  size={18}
                  color="#000000"
                />
                <Text style={styles.cardTitle}>Order summary</Text>
              </View>

              <View style={styles.summaryRows}>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>Total items</Text>
                  <Text style={styles.summaryValue}>
                    {formatNumber(order.itemCount || order.items.length)}
                  </Text>
                </View>

                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>Total requested qty</Text>
                  <Text style={styles.summaryValue}>
                    {formatNumber(totalRequested)}
                  </Text>
                </View>

                <View style={[styles.summaryRow, styles.summaryRowHighlight]}>
                  <Text style={styles.summaryLabelHighlight}>
                    Total allocated qty
                  </Text>
                  <Text style={styles.summaryValue}>
                    {formatNumber(totalAllocated)}
                  </Text>
                </View>

                <View style={[styles.summaryRow, styles.summaryRowLast]}>
                  <Text style={styles.summaryLabel}>Remaining demand</Text>
                  <Text style={styles.summaryValue}>
                    {formatNumber(remainingDemand)}
                  </Text>
                </View>
              </View>
            </View>

            <View style={[styles.card, isTablet && styles.summaryGridCardTablet]}>
              <View style={styles.cardHeaderRow}>
                <MaterialCommunityIcons
                  name="chart-pie"
                  size={18}
                  color="#000000"
                />
                <Text style={styles.cardTitle}>Allocation breakdown</Text>
              </View>

              <View style={styles.summaryRows}>
                <View style={styles.summaryRow}>
                  <View style={styles.breakdownLabelGroup}>
                    <MaterialCommunityIcons
                      name="check-circle-outline"
                      size={17}
                      color="#059669"
                    />
                    <Text style={styles.summaryLabel}>Fully allocated</Text>
                  </View>
                  <Text style={styles.summaryValue}>
                    {formatNumber(fullyAllocated)}
                  </Text>
                </View>

                <View style={[styles.summaryRow, styles.summaryRowLast]}>
                  <View style={styles.breakdownLabelGroup}>
                    <MaterialCommunityIcons
                      name="circle-slice-4"
                      size={17}
                      color="#D97706"
                    />
                    <Text style={styles.summaryLabel}>Partially allocated</Text>
                  </View>
                  <Text style={styles.summaryValue}>
                    {formatNumber(partiallyAllocated)}
                  </Text>
                </View>
              </View>
            </View>
          </View>

          {/* Order Items Card */}
          <View style={styles.itemsCard}>
            <View style={styles.itemsCardHeader}>
              <Text style={styles.cardTitle}>
                Order items ({order.items.length})
              </Text>
            </View>

            {order.items.length === 0 ? (
              <View style={styles.emptyItemsBox}>
                <Text style={styles.emptyDocText}>No items on this order</Text>
              </View>
            ) : (
              order.items.map((item, index) => {
                const allocated = item.allocatedQuantity ?? item.quantity;
                const itemStatus: OrderItemStatus =
                  item.status ??
                  (allocated >= item.quantity ? "FULFILLED" : "PARTIAL");
                const thumbUrl = getMediaUrl(item.productImage);

                return (
                  <View
                    key={item.id || item.productId || String(index)}
                    style={[
                      styles.itemBlock,
                      index < order.items.length - 1 && styles.itemBlockBorder,
                    ]}
                  >
                    <View style={styles.itemTopRow}>
                      <Text style={styles.itemIndex}>#{index + 1}</Text>

                      <View style={styles.itemThumb}>
                        {thumbUrl ? (
                          <Image
                            source={{ uri: thumbUrl }}
                            style={styles.itemThumbImg}
                            contentFit="cover"
                          />
                        ) : (
                          <MaterialCommunityIcons
                            name="pill"
                            size={18}
                            color="#000000"
                          />
                        )}
                      </View>

                      <View style={styles.itemNameCol}>
                        <Text style={styles.itemName}>{item.productName}</Text>
                        {item.productType ? (
                          <Text style={styles.itemType}>{item.productType}</Text>
                        ) : null}
                      </View>

                      <View
                        style={[
                          styles.itemStatusPill,
                          itemStatus === "FULFILLED"
                            ? styles.itemStatusFulfilled
                            : styles.itemStatusPartial,
                        ]}
                      >
                        <Text style={styles.itemStatusText}>
                          {itemStatus === "FULFILLED" ? "Fulfilled" : "Partial"}
                        </Text>
                      </View>
                    </View>

                    {/* Faint Bordered Metrics Strip */}
                    <View style={styles.metricsStrip}>
                      <View style={[styles.metricCell, styles.metricCellBorder]}>
                        <Text style={styles.metricLabel}>Requested Qty</Text>
                        <Text style={styles.metricValue}>
                          {formatNumber(item.quantity)}
                        </Text>
                      </View>

                      <View style={[styles.metricCell, styles.metricCellBorder]}>
                        <Text style={styles.metricLabel}>Rate</Text>
                        <Text style={styles.metricValue}>
                          {formatMoney(item.rate)}
                        </Text>
                      </View>

                      <View style={styles.metricCell}>
                        <Text style={styles.metricLabel}>Amount</Text>
                        <Text style={styles.metricValueBold}>
                          {formatMoney(item.amount)}
                        </Text>
                        {item.bonus > 0 ? (
                          <Text style={styles.bonusText}>
                            +{item.bonus} bonus
                          </Text>
                        ) : null}
                      </View>
                    </View>

                    {/* Allocation Row */}
                    <View style={styles.allocationRow}>
                      <Text style={styles.allocationLabel}>
                        {isSuperAdmin && isPending ? "Allocate Qty" : "Allocated Qty"}
                      </Text>

                      {isSuperAdmin && isPending ? (
                        <AllocateQtyControl
                          item={item}
                          resetKey={allocationResetKey}
                          onCommit={handleUpdateAllocation}
                          onValidationError={(msg) => showToast(msg, "error")}
                        />
                      ) : (
                        <Text style={styles.allocationReadonlyValue}>
                          {formatNumber(allocated)}
                        </Text>
                      )}
                    </View>
                  </View>
                );
              })
            )}
          </View>
        </View>
      </ScrollView>

      {/* Non-blocking Toast Banner */}
      {toast && (
        <View
          pointerEvents="none"
          style={[
            styles.toastBanner,
            toast.tone === "error"
              ? styles.toastError
              : styles.toastSuccess,
          ]}
        >
          <MaterialCommunityIcons
            name={
              toast.tone === "error"
                ? "alert-circle-outline"
                : "check-circle-outline"
            }
            size={18}
            color="#000000"
          />
          <Text style={styles.toastText}>{toast.message}</Text>
        </View>
      )}

      {/* Remarks & Timeline Sheet */}
      <OrderReviewSheet
        visible={isRemarksOpen}
        orderId={order.id}
        orderNo={order.orderNo}
        onClose={() => {
          setIsRemarksOpen(false);
          loadData();
        }}
      />

      {/* Attached Documents Sheet */}
      <OrderDocumentsModal
        visible={isDocumentsOpen}
        orderId={order.id}
        orderNo={order.orderNo}
        onClose={() => {
          setIsDocumentsOpen(false);
          loadData();
        }}
      />

      {/* Reject Reason Modal (Cross-platform iOS + Android) */}
      <Modal
        visible={isRejectModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!isActionLoading) setIsRejectModalOpen(false);
        }}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Reject order</Text>
            <Text style={styles.modalSubtitle}>
              Optionally add a reason the stockist will see.
            </Text>

            <Text style={styles.modalLabel}>Reason</Text>
            <TextInput
              style={styles.modalTextarea}
              value={rejectReason}
              onChangeText={setRejectReason}
              placeholder="Optional rejection reason"
              placeholderTextColor="#9CA3AF"
              multiline
              numberOfLines={3}
              textAlignVertical="top"
              editable={!isActionLoading}
            />

            <View style={styles.modalActions}>
              <Pressable
                style={styles.modalCancelBtn}
                onPress={() => setIsRejectModalOpen(false)}
                disabled={isActionLoading}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </Pressable>

              <Pressable
                style={[
                  styles.modalRejectBtn,
                  isActionLoading && styles.btnDisabled,
                ]}
                onPress={handleRejectSubmit}
                disabled={isActionLoading}
              >
                {isActionLoading ? (
                  <ActivityIndicator size="small" color="#DC2626" />
                ) : (
                  <MaterialCommunityIcons
                    name="check"
                    size={16}
                    color="#DC2626"
                  />
                )}
                <Text style={styles.modalRejectText}>Reject order</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Status Info & Rejected Re-Approve Modal */}
      <Modal
        visible={isStatusModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!isActionLoading) setIsStatusModalOpen(false);
        }}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => !isActionLoading && setIsStatusModalOpen(false)}
        >
          <Pressable style={styles.modalCard} onPress={() => { }}>
            <View style={styles.statusModalHeader}>
              <Text style={styles.modalTitle}>Order status</Text>
              <View
                style={[styles.statusPill, { backgroundColor: statusMeta.bg }]}
              >
                <MaterialCommunityIcons
                  name={statusMeta.icon}
                  size={14}
                  color="#FFFFFF"
                />
                <Text style={styles.statusPillText}>{statusMeta.label}</Text>
              </View>
            </View>

            <Text style={styles.modalMetaLine}>
              Created at {formatDateTime(order.createdAt)}
            </Text>
            {order.approvedAt && (
              <Text style={styles.modalMetaLine}>
                {normalizedStatus === "approved" ? "Approved" : "Reviewed"} on{" "}
                {formatDateTime(order.approvedAt)}
              </Text>
            )}

            {isSuperAdmin && normalizedStatus === "rejected" && (
              <Pressable
                style={[
                  styles.reApproveBtn,
                  isActionLoading && styles.btnDisabled,
                ]}
                onPress={handleApprove}
                disabled={isActionLoading}
              >
                {isActionLoading ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <MaterialCommunityIcons
                    name="check"
                    size={16}
                    color="#FFFFFF"
                  />
                )}
                <Text style={styles.reApproveBtnText}>Approve</Text>
              </Pressable>
            )}

            <Pressable
              style={styles.modalCloseBtn}
              onPress={() => setIsStatusModalOpen(false)}
              disabled={isActionLoading}
            >
              <Text style={styles.modalCancelText}>Close</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  scrollContent: {
    paddingTop: 10,
    paddingBottom: 48,
  },
  container: {
    flex: 1,
    gap: 14,
  },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 30,
  },
  skeletonContainer: {
    flex: 1,
    width: "100%",
    alignSelf: "center",
    paddingTop: 16,
  },
  notFoundTitle: {
    marginTop: 12,
    fontSize: 17,
    fontWeight: "500",
    color: "#000000",
  },
  notFoundText: {
    marginTop: 6,
    fontSize: 13,
    fontWeight: "300",
    color: "#000000",
    textAlign: "center",
  },
  backSimpleButton: {
    marginTop: 18,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#FFFFFF",
  },
  backSimpleText: {
    fontSize: 14,
    fontWeight: "500",
    color: "#000000",
  },
  header: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  backButton: {
    width: 36,
    height: 36,
    justifyContent: "center",
    alignItems: "center",
  },
  pageTitle: {
    fontSize: 20,
    fontWeight: "500",
    color: "#000000",
  },
  remarksButton: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#FFFFFF",
    justifyContent: "center",
    alignItems: "center",
  },
  remarksButtonHighlighted: {
    backgroundColor: "#FEE2E2",
    borderColor: "#FCA5A5",
  },
  documentsButtonHighlighted: {
    backgroundColor: "#EFF6FF",
    borderColor: "#BFDBFE",
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  rejectButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#FECACA",
    backgroundColor: "#FEF2F2",
  },
  rejectButtonText: {
    fontSize: 13,
    fontWeight: "500",
    color: "#DC2626",
  },
  approveButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#000000",
    backgroundColor: "#000000",
  },
  approveButtonText: {
    fontSize: 13,
    fontWeight: "500",
    color: "#FFFFFF",
  },
  btnDisabled: {
    opacity: 0.55,
  },
  overviewCard: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    padding: 16,
    gap: 14,
  },
  overviewBlock: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  overviewBottomRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
  },
  orderMetaLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  overviewIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "rgba(255, 255, 255, 0.85)",
    justifyContent: "center",
    alignItems: "center",
  },
  overviewTextCol: {
    flex: 1,
    gap: 4,
  },
  stockistTitleRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
  },
  stockistName: {
    fontSize: 15,
    fontWeight: "500",
    color: "#000000",
  },
  statusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
  },
  statusPillText: {
    fontSize: 12,
    fontWeight: "500",
    color: "#FFFFFF",
  },
  orderNoText: {
    fontSize: 14,
    fontWeight: "500",
    color: "#000000",
    marginBottom: 2,
  },
  inlineMetaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 4,
  },
  metaLabel: {
    fontSize: 12,
    fontWeight: "300",
    color: "#000000",
  },
  metaLightText: {
    fontSize: 12,
    fontWeight: "300",
    color: "#636363ff",
  },
  metaNormalText: {
    fontSize: 12,
    fontWeight: "400",
    color: "#636363ff",
  },
  grandTotalCol: {
    alignItems: "flex-end",
    gap: 2,
  },
  grandTotalValue: {
    fontSize: 15,
    fontWeight: "500",
    color: "#000000",
    fontVariant: ["tabular-nums"],
  },
  sectionDivider: {
    height: 1,
    backgroundColor: "#E5E7EB",
  },
  summaryGrid: {
    gap: 14,
  },
  summaryGridTablet: {
    flexDirection: "row",
    alignItems: "stretch",
  },
  summaryGridCardTablet: {
    flex: 1,
  },
  card: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#FFFFFF",
    padding: 16,
    gap: 12,
  },
  cardHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: "500",
    color: "#000000",
  },
  summaryRows: {
    gap: 8,
  },
  summaryRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#E5E7EB",
  },
  summaryRowLast: {
    borderBottomWidth: 0,
    paddingBottom: 0,
  },
  summaryRowHighlight: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#BFDBFE",
    borderBottomWidth: 1,
    borderBottomColor: "#BFDBFE",
    backgroundColor: "#EFF6FF",
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  summaryLabel: {
    fontSize: 13,
    fontWeight: "300",
    color: "#000000",
  },
  summaryLabelHighlight: {
    fontSize: 13,
    fontWeight: "400",
    color: "#000000",
  },
  summaryValue: {
    fontSize: 14,
    fontWeight: "500",
    color: "#000000",
    fontVariant: ["tabular-nums"],
  },
  breakdownLabelGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  itemsCard: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#FFFFFF",
    overflow: "hidden",
  },
  itemsCardHeader: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: "#E5E7EB",
  },
  emptyItemsBox: {
    padding: 24,
    alignItems: "center",
  },
  itemBlock: {
    padding: 14,
    gap: 12,
  },
  itemBlockBorder: {
    borderBottomWidth: 1,
    borderBottomColor: "#E5E7EB",
  },
  itemTopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  itemIndex: {
    width: 24,
    fontSize: 12,
    fontWeight: "300",
    color: "#000000",
    fontVariant: ["tabular-nums"],
  },
  itemThumb: {
    width: 38,
    height: 38,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#F9FAFB",
    justifyContent: "center",
    alignItems: "center",
    overflow: "hidden",
  },
  itemThumbImg: {
    width: "100%",
    height: "100%",
  },
  itemNameCol: {
    flex: 1,
    gap: 2,
  },
  itemName: {
    fontSize: 14,
    fontWeight: "500",
    color: "#000000",
  },
  itemType: {
    fontSize: 12,
    fontWeight: "300",
    color: "#000000",
  },
  itemStatusPill: {
    width: 74,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  itemStatusFulfilled: {
    backgroundColor: "#ECFDF5",
    borderColor: "#6EE7B7",
  },
  itemStatusPartial: {
    backgroundColor: "#FFFBEB",
    borderColor: "#FCD34D",
  },
  itemStatusText: {
    fontSize: 12,
    fontWeight: "400",
    color: "#000000",
  },
  metricsStrip: {
    flexDirection: "row",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#FAFAFA",
  },
  metricCell: {
    flex: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 2,
  },
  metricCellBorder: {
    borderRightWidth: 1,
    borderRightColor: "#E5E7EB",
  },
  metricLabel: {
    fontSize: 11,
    fontWeight: "300",
    color: "#000000",
  },
  metricValue: {
    fontSize: 13,
    fontWeight: "400",
    color: "#000000",
    fontVariant: ["tabular-nums"],
  },
  metricValueBold: {
    fontSize: 13,
    fontWeight: "500",
    color: "#000000",
    fontVariant: ["tabular-nums"],
  },
  bonusText: {
    fontSize: 11,
    fontWeight: "300",
    color: "#000000",
  },
  allocationRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  allocationLabel: {
    fontSize: 13,
    fontWeight: "400",
    color: "#000000",
  },
  allocationReadonlyValue: {
    fontSize: 14,
    fontWeight: "500",
    color: "#000000",
    fontVariant: ["tabular-nums"],
  },
  stepperRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  stepperBtn: {
    width: 44,
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#FFFFFF",
    justifyContent: "center",
    alignItems: "center",
  },
  stepperBtnDisabled: {
    opacity: 0.45,
  },
  stepperInput: {
    width: 72,
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#FFFFFF",
    textAlign: "center",
    fontSize: 15,
    fontWeight: "500",
    color: "#000000",
    paddingHorizontal: 8,
    fontVariant: ["tabular-nums"],
  },
  emptyDocText: {
    fontSize: 13,
    fontWeight: "300",
    color: "#000000",
  },
  toastBanner: {
    position: "absolute",
    left: 16,
    right: 16,
    bottom: 20,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  toastError: {
    backgroundColor: "#FEF2F2",
    borderColor: "#FCA5A5",
  },
  toastSuccess: {
    backgroundColor: "#ECFDF5",
    borderColor: "#6EE7B7",
  },
  toastText: {
    flex: 1,
    fontSize: 13,
    fontWeight: "400",
    color: "#000000",
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.4)",
    justifyContent: "center",
    padding: 20,
  },
  modalCard: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#FFFFFF",
    padding: 18,
    gap: 12,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: "500",
    color: "#000000",
  },
  modalSubtitle: {
    fontSize: 13,
    fontWeight: "300",
    color: "#000000",
  },
  modalLabel: {
    fontSize: 13,
    fontWeight: "400",
    color: "#000000",
  },
  modalTextarea: {
    minHeight: 80,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#FFFFFF",
    padding: 10,
    fontSize: 14,
    fontWeight: "400",
    color: "#000000",
  },
  modalActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 10,
    marginTop: 4,
  },
  modalCancelBtn: {
    paddingHorizontal: 14,
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    justifyContent: "center",
    alignItems: "center",
  },
  modalCancelText: {
    fontSize: 13,
    fontWeight: "400",
    color: "#000000",
  },
  modalRejectBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#FECACA",
    backgroundColor: "#FEF2F2",
    justifyContent: "center",
  },
  modalRejectText: {
    fontSize: 13,
    fontWeight: "500",
    color: "#DC2626",
  },
  statusModalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  modalMetaLine: {
    fontSize: 13,
    fontWeight: "300",
    color: "#000000",
  },
  reApproveBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#16A34A",
    backgroundColor: "#16A34A",
    marginTop: 4,
  },
  reApproveBtnText: {
    fontSize: 14,
    fontWeight: "500",
    color: "#FFFFFF",
  },
  modalCloseBtn: {
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    justifyContent: "center",
    alignItems: "center",
  },
});
