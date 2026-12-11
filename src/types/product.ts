export interface CatalogOption {
  id: string;
  name: string;
  description?: string;
}

export interface CatalogOptions {
  units: CatalogOption[];
  types: CatalogOption[];
}

export interface Product {
  id: string;
  name: string;
  description?: string | null;
  unitId: string;
  unit: string;
  typeId: string;
  type: string;
  rate: string;
  batch: string;
  expiry: string;
  amount: number;
  remarks?: string | null;
  images?: string[] | null;
  imageUrl?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProductQueryParams {
  name?: string;
  batch?: string;
}

export interface CreateProductInput {
  name: string;
  unitId?: string;
  typeId?: string;
  rate: number;
  batch?: string;
  expiry?: string;
  amount?: number;
  remarks?: string;
  imageUrl?: string;
}
