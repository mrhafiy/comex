export type TabId = "buy" | "shop" | "p2p" | "vault" | "desk";
export type TradeSide = "BUY" | "SELL";
export type UserRole = "OWNER" | "MANAGER" | "STAFF" | "USER";
export type FulfillMode = "COUNTER_PICKUP" | "DELIVERY";

export interface GoldBar {
  id?: number;
  bar_code: string;
  serial_number: string;
  refinery: string;
  grams: number;
  tokens_issued: number;
  vault_location: string;
}

export interface CatalogItem {
  id: string;
  name: string;
  purity: "999 (24K)" | "916 (22K)";
  category: "BULLION" | "JEWELLERY";
  style: "WAFER" | "INGOT" | "CHARM" | "RING" | "BRACELET";
  imageUrl?: string;
  cmx: number;
  grams: number;
  fee: number;
  badge: string;
  desc: string;
}

export interface ComexOrder {
  id: number;
  order_code: string;
  order_type: string;
  pi_username: string;
  cmxgold_amount: number;
  item_label: string;
  fulfillment_mode: string;
  status: string;
  recipient_name?: string;
  recipient_phone?: string;
  delivery_address?: string;
}

export interface P2PListing {
  id: number;
  listing_code: string;
  seller_username: string;
  buyer_username?: string;
  cmxgold_amount: number;
  price_per_cmx_usd: number;
  currency: string;
  payment_method: string;
  payment_details?: string;
  payment_ref?: string;
  status: string;
}

export interface StaffMember {
  id: number;
  pi_username: string;
  role: UserRole;
}

export interface PioneerProfile {
  pi_username: string;
  tier: "MEMBER" | "SILVER" | "GOLD" | "SOVEREIGN";
  loyalty_cmx: number;
  total_orders: number;
  total_grams: number;
}

export interface AutoSavePlan {
  serviceId: number;
  label: string;
  piMonthly: number;
  cmxMonthly: number;
  gramsMonthly: number;
  monthsTo1g: number;
}
