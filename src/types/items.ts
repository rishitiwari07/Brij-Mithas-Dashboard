export interface VariantOption {
  id: string;
  label: string;
  price: number;
  available: boolean;
}

export interface Variant {
  id: string;
  name: string;
  options: VariantOption[];
}

export interface ItemSchedule {
  days: string[];
  start: string;
  end: string;
}

export interface ItemImage {
  id: string;
  url: string;
  /** R2 object key â€” present for images uploaded to Cloudflare R2. */
  key?: string;
  alt?: string;
}

export interface Item {
  id: string;
  name: string;
  description: string | null;
  price: number;
  mrp: number;
  category_id: string | null;
  images: ItemImage[];
  in_stock: boolean;
  stock_qty: number;
  weight: number | null;
  weight_unit: string;
  timing_enabled: boolean;
  schedule: ItemSchedule;
  variants: Variant[];
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
  /** City allow-list; null = every city. */
  city_ids: string[] | null;
  /** Tab override; null = inherit the category's tabs. */
  tab_ids: string[] | null;
  // Joined fields â€” `category_id` references `menu_categories` (the categories
  // table was dropped on 2026-09-16), so this is that row.
  category?: MenuItem | null;
}

export interface MenuItem {
  id: string;
  name: string;
  name_hi: string | null;
  image_url: string | null;
  banner_object_key: string | null;
  item_count: number;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  /** City allow-list; null = every city. */
  city_ids: string[] | null;
  /** Tab membership; null/empty = no tabs (hidden). */
  tab_ids: string[] | null;
}

/**
 * What a category picker needs â€” a `menu_categories` row, narrowed. Used by the
 * Items page (filter chips), `CategoryFilters` and `AddItemForm` so they cannot
 * disagree about the shape.
 */
export type CategoryOption = Pick<MenuItem, "id" | "name" | "name_hi" | "image_url">;

export interface NewItemPayload {
  restaurant_id?: string;
  name: string;
  description?: string;
  price: number;
  mrp: number;
  category_id?: string | null;
  images?: ItemImage[];
  in_stock: boolean;
  stock_qty: number;
  weight?: number | null;
  weight_unit?: string;
  timing_enabled?: boolean;
  schedule?: ItemSchedule;
  variants?: Variant[];
  city_ids?: string[] | null;
  tab_ids?: string[] | null;
}

export interface Coupon {
  id: string;
  title: string;
  code: string;
  type: "percentage" | "flat" | "bogo" | "bulk" | "first-order";
  value: number;
  min_order: number;
  max_discount: number;
  start_date: string;
  end_date: string;
  usage_count: number;
  usage_limit: number;
  per_user_limit: number;
  description: string | null;
  bogo_buy: number;
  bogo_get: number;
  bulk_min_qty: number;
  bulk_discount_percent: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface NewCouponPayload {
  title: string;
  code: string;
  type: string;
  value?: number;
  min_order?: number;
  max_discount?: number;
  start_date?: string;
  end_date?: string;
  usage_limit?: number;
  per_user_limit?: number;
  description?: string;
  bogo_buy?: number;
  bogo_get?: number;
  bulk_min_qty?: number;
  bulk_discount_percent?: number;
}

export interface Review {
  id: string;
  customer_name: string;
  rating: number;
  comment: string;
  item_name: string | null;
  review_type?: "product" | "delivery";
  order_id?: string | null;
  order_code?: string | null;
  item_id?: string | null;
  is_verified: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export type PermissionLevel = "none" | "view" | "edit" | "manager";

export interface TeamMember {
  id: string;
  full_name: string;
  mobile: string;
  email: string | null;
  notes: string | null;
  permissions: Record<string, PermissionLevel>;
  status: "active" | "disabled" | "deactivated";
  created_at: string;
  updated_at: string;
}

export interface NewTeamMemberPayload {
  full_name: string;
  mobile: string;
  email?: string;
  notes?: string;
  permissions: Record<string, PermissionLevel>;
}
