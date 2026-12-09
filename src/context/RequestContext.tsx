import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useMemo,
} from "react";

import { orderService } from "../services/orderService";
import {
  CreateOrderInput,
  Order,
  OrderListResponse,
  OrderQueryParams,
  OrderStatus,
  OrderType,
} from "../types/order";
import { useAuth } from "./AuthContext";

export type RequestStatus = "PENDING" | "PROCESSING" | "COMPLETED" | "CANCELLED" | OrderStatus;

export type MedicineRequestItem = {
  medicineId: string;
  medicineName: string;
  quantity: number;
  bonus?: number;
  unitPrice: number;
  subtotal: number;
};

export interface MedicineRequestCompatibility {
  id: string;
  requestNumber: string;
  orderType: OrderType;
  stockistId: string;
  stockistName: string;
  toStockistName?: string;
  items: MedicineRequestItem[];
  totalItems: number;
  totalAmount: number;
  note?: string;
  status: RequestStatus;
  createdAt: string;
  rawOrder: Order;
}

type RefreshOptions = { force?: boolean };

export type RequestContextType = {
  orders: Order[];
  /** Alias mapped to UI-friendly format for backwards compatibility */
  requests: MedicineRequestCompatibility[];
  total: number;
  isLoading: boolean;
  error: string | null;
  refreshOrders: (
    params?: OrderQueryParams,
    options?: RefreshOptions
  ) => Promise<void>;
  createOrder: (input: CreateOrderInput) => Promise<Order>;
  getOrderById: (id: string) => Promise<Order | undefined>;
  syncOrder: (order: Order) => void;
  approveOrder: (id: string) => Promise<Order>;
  rejectOrder: (id: string, reason?: string) => Promise<Order>;
  createRequest: (input: {
    stockistId: string;
    stockistName?: string;
    items: {
      medicineId?: string;
      medicineName: string;
      quantity: number;
      bonus?: number;
      unitPrice: number;
      subtotal?: number;
    }[];
    note?: string;
  }) => Promise<Order>;
};

const RequestContext = createContext<RequestContextType | undefined>(undefined);

function mapOrderToRequest(order: Order): MedicineRequestCompatibility {
  return {
    id: order.id,
    requestNumber: order.orderNo,
    orderType: order.orderType,
    stockistId: order.stockist?.id || "",
    stockistName: order.stockist?.name || "Unknown Stockist",
    toStockistName: order.toStockist?.name,
    items: order.items.map((item) => ({
      medicineId: item.productId || item.id,
      medicineName: item.productName,
      quantity: item.quantity,
      bonus: item.bonus,
      unitPrice: item.rate,
      subtotal: item.amount,
    })),
    totalItems: order.totalQuantity || order.itemCount || order.items.length,
    totalAmount: order.grandTotal,
    note: order.rejectionReason || undefined,
    status: order.status,
    createdAt: new Date(order.createdAt).toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }),
    rawOrder: order,
  };
}

export function RequestProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated, user } = useAuth();
  const queryClient = useQueryClient();
  const userId = user?.id ?? "anon";

  const ordersKey = useMemo(() => ["orders", userId] as const, [userId]);
  const detailKey = useCallback(
    (id: string) => ["order", userId, id] as const,
    [userId]
  );

  const ordersQuery = useQuery({
    queryKey: ordersKey,
    queryFn: () => orderService.getOrders(),
    enabled: isAuthenticated,
  });

  const syncOrder = useCallback(
    (updated: Order) => {
      queryClient.setQueryData<OrderListResponse>(ordersKey, (prev) => {
        const base = prev ?? { orders: [], total: 0 };
        const exists = base.orders.some((order) => order.id === updated.id);
        return {
          orders: exists
            ? base.orders.map((order) =>
                order.id === updated.id ? updated : order
              )
            : [updated, ...base.orders],
          total: exists ? base.total : base.total + 1,
        };
      });
    },
    [queryClient, ordersKey]
  );

  const refreshOrders = useCallback(
    async (_params?: OrderQueryParams, options?: RefreshOptions) => {
      if (!isAuthenticated) return;
      if (ordersQuery.isFetching) return;
      if (!options?.force && !ordersQuery.isStale) return;
      await queryClient.refetchQueries({ queryKey: ordersKey });
    },
    [
      isAuthenticated,
      ordersQuery.isFetching,
      ordersQuery.isStale,
      queryClient,
      ordersKey,
    ]
  );

  const createOrderMutation = useMutation({
    mutationFn: (input: CreateOrderInput) => orderService.createOrder(input),
    onSuccess: (newOrder) => {
      queryClient.setQueryData<OrderListResponse>(ordersKey, (prev) => {
        const base = prev ?? { orders: [], total: 0 };
        return {
          orders: [
            newOrder,
            ...base.orders.filter((order) => order.id !== newOrder.id),
          ],
          total: base.total + 1,
        };
      });
      queryClient.invalidateQueries({ queryKey: ordersKey });
    },
  });

  const approveOrderMutation = useMutation({
    mutationFn: (id: string) => orderService.approveOrder(id),
    onSuccess: (updated) => syncOrder(updated),
  });

  const rejectOrderMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason?: string }) =>
      orderService.rejectOrder(id, reason),
    onSuccess: (updated) => syncOrder(updated),
  });

  const createOrder = useCallback(
    (input: CreateOrderInput) => createOrderMutation.mutateAsync(input),
    [createOrderMutation]
  );

  const approveOrder = useCallback(
    (id: string) => approveOrderMutation.mutateAsync(id),
    [approveOrderMutation]
  );

  const rejectOrder = useCallback(
    (id: string, reason?: string) =>
      rejectOrderMutation.mutateAsync({ id, reason }),
    [rejectOrderMutation]
  );

  const getOrderById = useCallback(
    async (id: string): Promise<Order | undefined> => {
      try {
        const fetched = await queryClient.fetchQuery({
          queryKey: detailKey(id),
          queryFn: () => orderService.getOrder(id),
        });
        syncOrder(fetched);
        return fetched;
      } catch {
        return (
          queryClient.getQueryData<Order>(detailKey(id)) ??
          queryClient
            .getQueryData<OrderListResponse>(ordersKey)
            ?.orders.find((order) => order.id === id)
        );
      }
    },
    [queryClient, detailKey, syncOrder, ordersKey]
  );

  const createRequest = useCallback(
    async (input: {
      stockistId: string;
      stockistName?: string;
      items: {
        medicineId?: string;
        medicineName: string;
        quantity: number;
        bonus?: number;
        unitPrice: number;
        subtotal?: number;
      }[];
      note?: string;
    }): Promise<Order> => {
      const payload: CreateOrderInput = {
        stockistId: input.stockistId,
        items: input.items.map((item) => ({
          productName: item.medicineName,
          quantity: item.quantity,
          bonus: item.bonus ?? 0,
          rate: item.unitPrice,
          productId: item.medicineId,
        })),
      };
      return createOrder(payload);
    },
    [createOrder]
  );

  const orders = isAuthenticated ? ordersQuery.data?.orders ?? [] : [];
  const requests = useMemo(() => orders.map(mapOrderToRequest), [orders]);

  return (
    <RequestContext.Provider
      value={{
        orders,
        requests,
        total: isAuthenticated ? ordersQuery.data?.total ?? 0 : 0,
        isLoading: isAuthenticated && ordersQuery.isPending,
        error: ordersQuery.error?.message ?? null,
        refreshOrders,
        createOrder,
        getOrderById,
        syncOrder,
        approveOrder,
        rejectOrder,
        createRequest,
      }}
    >
      {children}
    </RequestContext.Provider>
  );
}

export function useRequests() {
  const context = useContext(RequestContext);
  if (!context) {
    throw new Error("useRequests must be used inside RequestProvider");
  }
  return context;
}
