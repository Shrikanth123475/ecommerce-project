import { api } from "./api";

export type Product = {
  id: number;
  name: string;
  description: string | null;
  price: number;
  quantity: number;
  imageUrl: string | null;
  category: string | null;
  brand: string | null;
  seller: string | null;
  distributor: string | null;
  warranty: string | null;
  specifications: string | null;
  /** Original price before discount (null = not discounted). */
  mrp: number | null;
  /** Gallery photos (hero first). */
  images: string[];
  /** Clothing sizes, e.g. ["S","M","L"] (empty for other products). */
  sizes: string[];
  /** JSON string: {"columns": [...], "rows": [[...]]} */
  sizeChart: string | null;
  /** Campaign tags: sale50, clearance, festive */
  offers: string[];
};

export type OfferTag = "sale50" | "clearance" | "festive";

export type SortOption = "" | "priceLow" | "priceHigh";

export type ProductFilters = {
  search?: string;
  category?: string;
  brand?: string;
  sort?: SortOption;
};

export async function getProducts({ search, category, brand, sort }: ProductFilters = {}) {
  const { data } = await api.get<Product[]>("/products/filter", {
    params: {
      search: search || undefined,
      category: category || undefined,
      brand: brand || undefined,
      sort: sort || undefined,
    },
  });
  return data;
}

// Merchant only: just the products the logged-in merchant owns (the public list shows everyone's).
export async function getMyProducts() {
  const { data } = await api.get<Product[]>("/merchant/products");
  return data;
}

export async function getProduct(id: number | string) {
  const { data } = await api.get<Product>(`/products/${id}`);
  return data;
}

export async function getCategories() {
  const { data } = await api.get<string[]>("/products/categories");
  return data;
}

export async function getBrands() {
  const { data } = await api.get<string[]>("/products/brands");
  return data;
}

// Merchant-only (the backend answers 403 for customers). PUT replaces every field,
// so always send the whole product, not just the edited fields.
export type ProductInput = Partial<Omit<Product, "id">> & Pick<Product, "name" | "price" | "quantity">;

export async function createProduct(input: ProductInput) {
  const { data } = await api.post<Product>("/products", input);
  return data;
}

export async function updateProduct(id: number, input: ProductInput) {
  const { data } = await api.put<Product>(`/products/${id}`, input);
  return data;
}

export async function deleteProduct(id: number) {
  await api.delete(`/products/${id}`);
}
