export interface Stockist {
  id: string;
  name: string;
  location: string;
  isActive?: boolean;
  areaId?: string;
  area?: { id: string; name: string };
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateStockistInput {
  name: string;
  location: string;
}

