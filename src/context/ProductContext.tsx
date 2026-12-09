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

import { productService } from "../services/productService";
import {
  CatalogOptions,
  CreateProductInput,
  Product,
  ProductQueryParams,
} from "../types/product";
import { useAuth } from "./AuthContext";

export type RefreshOptions = { force?: boolean };

export type ProductContextType = {
  products: Product[];
  catalogOptions: CatalogOptions | null;
  isLoading: boolean;
  error: string | null;
  refreshProducts: (
    params?: ProductQueryParams,
    options?: RefreshOptions
  ) => Promise<void>;
  addProduct: (input: CreateProductInput) => Promise<Product>;
};

const ProductContext = createContext<ProductContextType | undefined>(undefined);

export function ProductProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated, user } = useAuth();
  const queryClient = useQueryClient();
  const userId = user?.id ?? "anon";

  const productsKey = useMemo(() => ["products", userId] as const, [userId]);
  const optionsKey = useMemo(
    () => ["catalog-options", userId] as const,
    [userId]
  );

  const productsQuery = useQuery({
    queryKey: productsKey,
    queryFn: () => productService.getProducts(),
    enabled: isAuthenticated,
  });

  const optionsQuery = useQuery({
    queryKey: optionsKey,
    queryFn: () =>
      productService
        .getCatalogOptions()
        .catch(() => ({ units: [], types: [] })),
    enabled: isAuthenticated,
    staleTime: 5 * 60_000,
  });

  const refreshProducts = useCallback(
    async (_params?: ProductQueryParams, options?: RefreshOptions) => {
      if (!isAuthenticated) return;
      if (productsQuery.isFetching) return;
      if (!options?.force && !productsQuery.isStale) return;
      await queryClient.refetchQueries({ queryKey: productsKey });
    },
    [
      isAuthenticated,
      productsQuery.isFetching,
      productsQuery.isStale,
      queryClient,
      productsKey,
    ]
  );

  const addProductMutation = useMutation({
    mutationFn: (input: CreateProductInput) =>
      productService.createProduct(input),
    onSuccess: (created) => {
      queryClient.setQueryData<Product[]>(productsKey, (prev) =>
        prev
          ? [created, ...prev.filter((item) => item.id !== created.id)]
          : [created]
      );
      queryClient.invalidateQueries({ queryKey: productsKey });
    },
  });

  const addProduct = useCallback(
    (input: CreateProductInput) => addProductMutation.mutateAsync(input),
    [addProductMutation]
  );

  return (
    <ProductContext.Provider
      value={{
        products: isAuthenticated ? productsQuery.data ?? [] : [],
        catalogOptions: optionsQuery.data ?? null,
        isLoading: isAuthenticated && productsQuery.isPending,
        error: productsQuery.error?.message ?? null,
        refreshProducts,
        addProduct,
      }}
    >
      {children}
    </ProductContext.Provider>
  );
}

export function useProducts() {
  const context = useContext(ProductContext);
  if (!context) {
    throw new Error("useProducts must be used inside ProductProvider");
  }
  return context;
}
