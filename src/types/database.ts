export type UserRole = "super_admin" | "owner";

export type OrderStatus =
  | "new"
  | "preparing"
  | "ready"
  | "completed"
  | "rejected"
  | "cancelled";

export type PaymentMethod = "cash" | "jazzcash" | "easypaisa";
export type PaymentStatus = "unpaid" | "demo_paid" | "paid";

export interface Restaurant {
  id: string;
  name: string;
  slug: string;
  logo_url: string | null;
  address: string | null;
  phone: string | null;
  is_active: boolean;
  created_at: string;
}

export interface Profile {
  id: string;
  role: UserRole;
  restaurant_id: string | null;
  full_name: string | null;
  email: string | null;
}

export interface OwnerRestaurant {
  user_id: string;
  restaurant_id: string;
}

export interface DiningTable {
  id: string;
  restaurant_id: string;
  label: string;
  token: string;
  is_active: boolean;
  is_open: boolean;
  created_at: string;
}

export interface Category {
  id: string;
  restaurant_id: string;
  name: string;
  sort_order: number;
}

export interface MenuItem {
  id: string;
  restaurant_id: string;
  category_id: string | null;
  name: string;
  price: number;
  photo_url: string | null;
  is_available: boolean;
  created_at?: string;
}

export interface OrderItem {
  id: string;
  order_id: string;
  menu_item_id: string | null;
  name_snapshot: string;
  price_snapshot: number;
  quantity: number;
  note: string | null;
}

export interface Order {
  id: string;
  restaurant_id: string;
  table_id: string;
  order_number: string;
  status: OrderStatus;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  total: number;
  created_at: string;
  table?: { label: string } | null;
  order_items?: OrderItem[];
}

export interface MenuChange {
  id: string;
  restaurant_id: string;
  menu_item_id: string | null;
  changed_by: string | null;
  old_value: Record<string, unknown> | null;
  new_value: Record<string, unknown> | null;
  created_at: string;
  is_read: boolean;
  restaurant?: { name: string } | null;
}
