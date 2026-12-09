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

import { stockistService } from "../services/stockistService";
import { CreateStockistInput, Stockist } from "../types/stockist";
import { useAuth } from "./AuthContext";

export interface StockistApprovalRequest {
  id: string;
  name: string;
  location: string;
  contactPerson?: string;
  phone?: string;
  email?: string;
  address?: string;
  notes?: string;
  submittedDate: string;
  status: "PENDING" | "REJECTED";
  rejectionReason?: string;
}

type RefreshOptions = { force?: boolean };

export type StockistContextType = {
  stockists: Stockist[];
  /** Alias for stockists to support existing screens seamlessly */
  approvedStockists: Stockist[];
  approvalRequests: StockistApprovalRequest[];
  isLoading: boolean;
  error: string | null;
  refreshStockists: (options?: RefreshOptions) => Promise<void>;
  getStockistById: (id: string) => Promise<Stockist | undefined>;
  addStockist: (input: CreateStockistInput) => Promise<Stockist>;
  /** Compatible signature with previous mock implementation */
  addStockistRequest: (stockist: {
    name: string;
    location?: string;
    address?: string;
    contactPerson?: string;
    phone?: string;
    email?: string;
    notes?: string;
  }) => Promise<Stockist>;
};

const StockistContext = createContext<StockistContextType | undefined>(
  undefined
);

export function StockistProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated, user } = useAuth();
  const queryClient = useQueryClient();
  const userId = user?.id ?? "anon";

  const stockistsKey = useMemo(() => ["stockists", userId] as const, [userId]);
  const detailKey = useCallback(
    (id: string) => ["stockist", userId, id] as const,
    [userId]
  );

  const stockistsQuery = useQuery({
    queryKey: stockistsKey,
    queryFn: () => stockistService.getStockists(),
    enabled: isAuthenticated,
  });

  const refreshStockists = useCallback(
    async (options?: RefreshOptions) => {
      if (!isAuthenticated) return;
      if (stockistsQuery.isFetching) return;
      if (!options?.force && !stockistsQuery.isStale) return;
      await queryClient.refetchQueries({ queryKey: stockistsKey });
    },
    [
      isAuthenticated,
      stockistsQuery.isFetching,
      stockistsQuery.isStale,
      queryClient,
      stockistsKey,
    ]
  );

  const addStockistMutation = useMutation({
    mutationFn: (input: CreateStockistInput) =>
      stockistService.createStockist(input),
    onSuccess: (newStockist) => {
      queryClient.setQueryData<Stockist[]>(stockistsKey, (prev) => {
        const base = prev ?? [];
        return [
          newStockist,
          ...base.filter((stockist) => stockist.id !== newStockist.id),
        ];
      });
      queryClient.invalidateQueries({ queryKey: stockistsKey });
    },
  });

  const addStockist = useCallback(
    (input: CreateStockistInput) => addStockistMutation.mutateAsync(input),
    [addStockistMutation]
  );

  const getStockistById = useCallback(
    async (id: string): Promise<Stockist | undefined> => {
      const cachedList = queryClient.getQueryData<Stockist[]>(stockistsKey);
      const existing = cachedList?.find((stockist) => stockist.id === id);
      if (existing) {
        return existing;
      }
      try {
        const fetched = await queryClient.fetchQuery({
          queryKey: detailKey(id),
          queryFn: () => stockistService.getStockist(id),
        });
        if (fetched) {
          queryClient.setQueryData<Stockist[]>(stockistsKey, (prev) => {
            const base = prev ?? [];
            if (base.some((stockist) => stockist.id === fetched.id)) {
              return base.map((stockist) =>
                stockist.id === fetched.id ? fetched : stockist
              );
            }
            return [fetched, ...base];
          });
          return fetched;
        }
      } catch {
        // Fallback below
      }
      return undefined;
    },
    [queryClient, stockistsKey, detailKey]
  );

  const addStockistRequest = useCallback(
    async (form: {
      name: string;
      location?: string;
      address?: string;
      contactPerson?: string;
      phone?: string;
      email?: string;
      notes?: string;
    }): Promise<Stockist> => {
      const loc =
        form.location?.trim() || form.address?.trim() || "Location not specified";
      return addStockist({
        name: form.name.trim(),
        location: loc,
      });
    },
    [addStockist]
  );

  const stockists = isAuthenticated ? stockistsQuery.data ?? [] : [];

  return (
    <StockistContext.Provider
      value={{
        stockists,
        approvedStockists: stockists,
        approvalRequests: [],
        isLoading: isAuthenticated && stockistsQuery.isPending,
        error: stockistsQuery.error?.message ?? null,
        refreshStockists,
        getStockistById,
        addStockist,
        addStockistRequest,
      }}
    >
      {children}
    </StockistContext.Provider>
  );
}

export function useStockists() {
  const context = useContext(StockistContext);
  if (!context) {
    throw new Error("useStockists must be used inside StockistProvider");
  }
  return context;
}
