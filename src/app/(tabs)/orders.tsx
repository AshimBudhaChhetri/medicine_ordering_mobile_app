import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect } from "expo-router";
import { CheckCircleIcon, ClockCountdownIcon, ChatTextIcon, PaperclipIcon, XCircleIcon } from "phosphor-react-native";
import { useCallback, useMemo, useState } from "react";
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { OrderReviewSheet } from "../../components/OrderReviewSheet";
import { OrderDocumentsModal } from "../../components/OrderDocumentsModal";
import { OrderFulfillmentPie } from "../../components/OrderFulfillmentPie";
import { OrderCardSkeleton } from "../../components/Skeleton";
import { TopBar } from "../../components/TopBar";
import { useAuth } from "../../context/AuthContext";
import { useRequests } from "../../context/RequestContext";
import { useResponsive } from "../../hooks/useResponsive";
import { Order } from "../../types/order";

type StatusFilter = "ALL" | "PENDING" | "APPROVED" | "REJECTED";

export default function OrdersScreen() {
  const { isSuperAdmin } = useAuth();
  const { requests, orders, isLoading, refreshOrders } = useRequests();
  const { gutter, contentMaxWidth } = useResponsive();

  const [activeFilter, setActiveFilter] = useState<StatusFilter>("ALL");
  const [search, setSearch] = useState("");
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Modal sheet states
  const [reviewOrder, setReviewOrder] = useState<{ id: string; orderNo: string } | null>(null);
  const [documentsOrder, setDocumentsOrder] = useState<{ id: string; orderNo: string } | null>(null);

  useFocusEffect(
    useCallback(() => {
      refreshOrders().catch(() => { });
    }, [refreshOrders])
  );

  const onRefresh = useCallback(async () => {
    setIsRefreshing(true);
    await refreshOrders(undefined, { force: true }).catch(() => { });
    setIsRefreshing(false);
  }, [refreshOrders]);

  // Status counts calculated from orders
  const counts = useMemo(() => {
    const list = orders && orders.length > 0 ? orders : requests.map((r) => r.rawOrder).filter(Boolean);
    let all = list.length;
    let pending = 0;
    let approved = 0;
    let rejected = 0;

    for (const order of list) {
      const s = (order?.status || "").toLowerCase();
      if (s === "pending") pending++;
      else if (s === "approved") approved++;
      else if (s === "rejected") rejected++;
    }

    return { all, pending, approved, rejected };
  }, [orders, requests]);

  // Filtered orders list
  const filteredOrders = useMemo(() => {
    const query = search.trim().toLowerCase();
    const sourceOrders: Order[] =
      orders && orders.length > 0
        ? orders
        : (requests.map((r) => r.rawOrder).filter(Boolean) as Order[]);

    return sourceOrders.filter((order) => {
      if (!order) return false;
      const statusNorm = (order.status || "").toLowerCase();
      const matchesStatus =
        activeFilter === "ALL" || statusNorm === activeFilter.toLowerCase();

      if (!matchesStatus) return false;

      if (!query) return true;

      const orderNo = (order.orderNo || "").toLowerCase();
      const stockistName = (order.stockist?.name || "").toLowerCase();
      const toStockistName = (order.toStockist?.name || "").toLowerCase();
      const hasProduct = order.items?.some((i) =>
        (i.productName || "").toLowerCase().includes(query)
      );

      return (
        orderNo.includes(query) ||
        stockistName.includes(query) ||
        toStockistName.includes(query) ||
        hasProduct
      );
    });
  }, [orders, requests, activeFilter, search]);

  const renderOrderCard = ({ item }: { item: Order }) => {
    const status = (item.status || "pending").toLowerCase();
    const stockistName = item.stockist?.name || "Ram Pharma";
    const stockistLocation = item.stockist?.location || "KTM";
    const toStockistName = item.toStockist?.name || "Shree Pharma";
    const toStockistLocation = item.toStockist?.location || "BKT";
    const itemCount = item.items?.length || item.itemCount || 4;
    const grandTotal = item.grandTotal ?? 4900;

    return (
      <View style={styles.cardShadow}>
        <View style={styles.cardContainer}>
          {/* Left main clickable area */}
          <Pressable
            style={styles.cardLeftContent}
            onPress={() =>
              router.push({
                pathname: "/request/[id]",
                params: { id: item.id },
              })
            }
          >
            {/* Line 1: Stockist name and location */}
            <View style={styles.stockistRow}>
              <Text style={styles.stockistName} numberOfLines={1}>
                {stockistName}
              </Text>
              {stockistLocation ? (
                <Text style={styles.locationTag}>{stockistLocation}</Text>
              ) : null}
            </View>

            {/* Line 2: Transfer row — only shown for STOCKIST_TRANSFER orders */}
            {item.orderType === "STOCKIST_TRANSFER" && (
              <View style={styles.transferRow}>
                <MaterialCommunityIcons name="swap-horizontal" size={18} color="#111827" />
                <Text style={styles.toStockistName} numberOfLines={1}>
                  {toStockistName}
                </Text>
                {toStockistLocation ? (
                  <Text style={styles.locationTag}>{toStockistLocation}</Text>
                ) : null}
              </View>
            )}

            {/* Line 3: Status icon + Items count + Total amount */}
            <View style={styles.metaRow}>
              {status === "approved" ? (
                <CheckCircleIcon size={20} color="#2AC000" weight="fill" />
              ) : status === "rejected" ? (
                <XCircleIcon size={20} color="#EF4444" weight="fill" />
              ) : (
                <ClockCountdownIcon size={20} color="#ffc814ff" weight="fill" />
              )}

              <View style={styles.metaItem}>
                <MaterialCommunityIcons name="pill" size={14} color="#9CA3AF" />
                <Text style={styles.metaText}>{itemCount}</Text>
              </View>

              <View style={styles.metaItem}>
                {/* <MaterialCommunityIcons name="currency-inr" size={14} color="#9CA3AF" /> */}
                <Text style={styles.metaText}>Rs. {grandTotal}</Text>
              </View>

              {item.fulfillment?.isPartial && (
                <View style={styles.metaPie} pointerEvents="none">
                  <OrderFulfillmentPie fulfillment={item.fulfillment} size={32} />
                </View>
              )}
            </View>
          </Pressable>

          {/* Right Action Button 1: Attachments / Documents (Light Blue) */}
          <Pressable
            style={({ pressed }) => [
              styles.actionBtnBlue,
              pressed ? styles.actionBtnBluePressed : styles.actionBtnBlueNormal,
            ]}
            onPress={() => setDocumentsOrder({ id: item.id, orderNo: item.orderNo })}
            accessibilityLabel="Attached documents"
          >
            {/* <MaterialCommunityIcons name="paperclip" size={22} color="#5e85d9ff" /> */}
            <PaperclipIcon size={22} color="#5e85d9ff" />
          </Pressable>

          {/* Right Action Button 2: Remarks / Chat (Light Yellow) */}
          <Pressable
            style={({ pressed }) => [
              styles.actionBtnGreen,
              pressed ? styles.actionBtnGreenPressed : styles.actionBtnGreenNormal,
            ]}
            onPress={() => setReviewOrder({ id: item.id, orderNo: item.orderNo })}
            accessibilityLabel="Comments and timeline"
          >
            {/* <MaterialCommunityIcons name="message-text-outline" size={22} color="#808080ff" /> */}
            <ChatTextIcon size={22} color="#808080ff" />
          </Pressable>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <TopBar />

      {/* Header Section: "Orders" Title + Status Pills */}
      <View
        style={[
          styles.headerSection,
          { paddingHorizontal: gutter },
          contentMaxWidth
            ? { width: "100%", maxWidth: contentMaxWidth, alignSelf: "center" }
            : undefined,
        ]}
      >
        <View style={styles.titleAndPillsGrid}>
          {/* Top Line: Title "Orders" on left, "rejected" and "pending" on right */}
          <View style={styles.headerTopLine}>
            <Text style={styles.screenTitle}>Orders</Text>
          </View>

          {/* Bottom Line of Pills: "All" and "approved" */}
          <View style={styles.headerBottomLine}>

            <Pressable
              style={[
                styles.filterPill,
                activeFilter === "ALL" ? styles.filterPillActive : styles.filterPillInactive,
              ]}
              onPress={() => setActiveFilter("ALL")}
            >
              <Text
                style={[
                  styles.pillLabel,
                  activeFilter === "ALL" ? styles.pillLabelActive : styles.pillLabelInactive,
                ]}
              >
                All{" "}
                <Text
                  style={activeFilter === "ALL" ? styles.pillCountActive : styles.pillCountInactive}
                >
                  {counts.all}
                </Text>
              </Text>
            </Pressable>
            <Pressable
              style={[
                styles.filterPill,
                activeFilter === "REJECTED" ? styles.filterPillRejectedActive : styles.filterPillInactive,
              ]}
              onPress={() => setActiveFilter(activeFilter === "REJECTED" ? "ALL" : "REJECTED")}
            >
              <Text
                style={[
                  styles.pillLabel,
                  activeFilter === "REJECTED" ? styles.pillLabelActive : styles.pillLabelInactive,
                ]}
              >
                rejected{" "}
                <Text
                  style={
                    activeFilter === "REJECTED" ? styles.pillCountActive : styles.pillCountInactive
                  }
                >
                  {counts.rejected}
                </Text>
              </Text>
            </Pressable>

            <Pressable
              style={[
                styles.filterPill,
                activeFilter === "PENDING" ? styles.filterPillPendingActive : counts.pending ? {
                  backgroundColor: "#e4d58c40",
                } : styles.filterPillInactive,
              ]}
              onPress={() => setActiveFilter(activeFilter === "PENDING" ? "ALL" : "PENDING")}
            >
              <Text
                style={[
                  styles.pillLabel,
                  activeFilter === "PENDING" ? styles.pillLabelActive : counts.pending ? {
                    color: "#ff7b00c2",
                    fontWeight: "400",
                  } : styles.pillLabelInactive,
                ]}
              >
                pending{" "}
                <Text
                  style={
                    activeFilter === "PENDING" ? styles.pillCountActive : counts.pending ? {
                      color: "#ff7b00ff",
                      fontWeight: "500",
                    } : styles.pillCountInactive
                  }
                >
                  {counts.pending}
                </Text>
              </Text>
            </Pressable>

            <Pressable
              style={[
                styles.filterPill,
                activeFilter === "APPROVED" ? styles.filterPillApprovedActive : styles.filterPillInactive,
              ]}
              onPress={() => setActiveFilter(activeFilter === "APPROVED" ? "ALL" : "APPROVED")}
            >
              <Text
                style={[
                  styles.pillLabel,
                  activeFilter === "APPROVED" ? styles.pillLabelActive : styles.pillLabelInactive,
                ]}
              >
                approved{" "}
                <Text
                  style={
                    activeFilter === "APPROVED" ? styles.pillCountActive : styles.pillCountInactive
                  }
                >
                  {counts.approved}
                </Text>
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Search Bar */}
        <View style={styles.searchBar}>
          <MaterialCommunityIcons name="magnify" size={20} color="#9CA3AF" />
          <TextInput
            style={styles.searchInput}
            value={search}
            onChangeText={setSearch}
            placeholder="Search"
            placeholderTextColor="#9CA3AF"
            returnKeyType="search"
            clearButtonMode="while-editing"
          />
        </View>
      </View>

      {/* Orders List */}
      <FlatList
        style={styles.list}
        data={filteredOrders}
        keyExtractor={(item) => item.id}
        renderItem={renderOrderCard}
        contentContainerStyle={[
          styles.listContent,
          { paddingHorizontal: gutter, paddingBottom: isSuperAdmin ? 24 : 104 },
        ]}
        refreshControl={
          <RefreshControl refreshing={isRefreshing} onRefresh={onRefresh} colors={["#2563EB"]} />
        }
        ListEmptyComponent={
          isLoading ? (
            <View style={styles.skeletonList}>
              {Array.from({ length: 5 }).map((_, index) => (
                <OrderCardSkeleton key={index} />
              ))}
            </View>
          ) : (
            <View style={styles.emptyContainer}>
              <MaterialCommunityIcons name="clipboard-text-outline" size={44} color="#9CA3AF" />
              <Text style={styles.emptyTitle}>No orders found</Text>
              <Text style={styles.emptySubtitle}>
                {search ? "Try searching with a different term." : "No orders match this status."}
              </Text>
            </View>
          )
        }
      />

      {/* Always visible "+ New Order" button — hidden for superadmin */}
      {!isSuperAdmin && (
        <View style={styles.floatingBottomContainer} pointerEvents="box-none">
          <LinearGradient
            colors={[
              "rgba(255, 255, 255, 0)",
              "rgba(255, 255, 255, 0.45)",
              "rgba(255, 255, 255, 0.9)",
              "#FFFFFF",
            ]}
            locations={[0, 0.35, 0.7, 1]}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          />
          <Pressable
            style={styles.newOrderButton}
            onPress={() => router.push("/new-request")}
            activeOpacity={0.9}
            accessibilityLabel="New Order"
          >
            <MaterialCommunityIcons name="plus-circle-outline" size={24} color="#000000" />
            <Text style={styles.newOrderText}>New Order</Text>
          </Pressable>
        </View>
      )}

      {/* Attached Documents Modal */}
      <OrderDocumentsModal
        visible={Boolean(documentsOrder)}
        orderId={documentsOrder?.id ?? null}
        orderNo={documentsOrder?.orderNo ?? null}
        onClose={() => setDocumentsOrder(null)}
      />

      {/* Remarks/Timeline Sheet Modal */}
      {reviewOrder && (
        <OrderReviewSheet
          visible={Boolean(reviewOrder)}
          orderId={reviewOrder.id}
          orderNo={reviewOrder.orderNo}
          onClose={() => setReviewOrder(null)}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  headerSection: {
    paddingTop: 12,
  },
  titleAndPillsGrid: {
    gap: 0,
  },
  headerTopLine: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  screenTitle: {
    fontSize: 18,
    fontWeight: "normal",
    color: "#000000",
    letterSpacing: -0.5,
  },
  pillsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  headerBottomLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 12,
  },
  filterPill: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 16,
  },
  filterPillActive: {
    backgroundColor: "#2563EB",
  },
  filterPillRejectedActive: {
    backgroundColor: "#f03636ff",
  },
  filterPillPendingActive: {
    backgroundColor: "#f09936ff",
  },
  filterPillApprovedActive: {
    backgroundColor: "#1f9930ff",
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
  list: {
    flex: 1,
    zIndex: 1,
  },
  listContent: {
    paddingTop: 6,
    paddingBottom: 104,
  },
  cardContainer: {
    flexDirection: "row",
    backgroundColor: "#F5F5F5",
    borderRadius: 15,
    overflow: "hidden",
  },
  cardShadow: {
    marginBottom: 14,
    borderRadius: 15,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 4,
    elevation: 1,
    backgroundColor: "transparent",
  },
  cardLeftContent: {
    flex: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    justifyContent: "space-between",
  },
  stockistRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  stockistName: {
    fontSize: 15,
    fontWeight: "500",
    color: "#111827",
  },
  locationTag: {
    fontSize: 10,
    fontWeight: "400",
    color: "#9CA3AF",
    marginLeft: 4,
  },
  transferRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 4,
  },
  toStockistName: {
    fontSize: 14,
    fontWeight: "500",
    color: "#111827",
    marginLeft: 6,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 10,
    gap: 12,
  },
  metaItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  metaText: {
    fontSize: 12,
    fontWeight: "400",
    color: "#9CA3AF",
  },
  metaPie: {
    marginLeft: "auto",
  },
  actionBtnBlue: {
    width: 52,
    backgroundColor: "#F8F9FA",
    justifyContent: "center",
    alignItems: "center",
  },
  actionBtnBlueNormal: {
    borderBottomWidth: 1.5,
    borderBottomColor: "#b2d6ffff",
    borderRightWidth: 0.2,
    borderRightColor: "#e1e1e1ff",
    borderLeftWidth: 0.2,
    borderLeftColor: "#e1e1e1ff",
  },
  actionBtnBluePressed: {
    borderTopWidth: 1.5,
    borderTopColor: "#c9d6e9ff",
    borderLeftWidth: 1.5,
    borderLeftColor: "#c9d6e9ff",
    borderRightWidth: 1.5,
    borderRightColor: "#c9d6e9ff",
    borderBottomWidth: 0,
    borderBottomColor: "transparent",
    backgroundColor: "#d4e2f5ff"
  },
  actionBtnGreen: {
    width: 52,
    backgroundColor: "#F8F9FA",
    justifyContent: "center",
    alignItems: "center",
    borderTopRightRadius: 15,
    borderBottomRightRadius: 15,
  },
  actionBtnGreenNormal: {
    borderBottomWidth: 1.5,
    borderBottomColor: "#25d3655e",
    borderRightWidth: 0.1,
    borderRightColor: "#25d3655e",
  },
  actionBtnGreenPressed: {
    borderTopWidth: 1.5,
    borderTopColor: "#25d3655e",
    borderLeftWidth: 1.5,
    borderLeftColor: "#25d3655e",
    borderRightWidth: 1.5,
    borderRightColor: "#25d3655e",
    borderBottomWidth: 0,
    borderBottomColor: "transparent",
    backgroundColor: "#25d36536",
  },
  floatingBottomContainer: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: 96,
    justifyContent: "flex-end",
    alignItems: "center",
    paddingBottom: 14,
    zIndex: 50,
  },
  newOrderButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 6,
    paddingHorizontal: 20,
  },
  newOrderText: {
    fontSize: 18,
    fontWeight: "500",
    color: "#000000",
  },
  skeletonList: {
    paddingTop: 6,
  },
  emptyContainer: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 48,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: "500",
    color: "#000000",
    marginTop: 12,
  },
  emptySubtitle: {
    fontSize: 13,
    fontWeight: "400",
    color: "#9CA3AF",
    marginTop: 4,
    textAlign: "center",
  },
});
