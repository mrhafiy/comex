// Shapes of the data passed between the app and the API.
export type TabId = "buy" | "shop" | "stores" | "p2p" | "vault" | "desk";
export type TradeSide = "BUY" | "SELL";
export type UserRole = "OWNER" | "MANAGER" | "ACCOUNTANT" | "STAFF" | "USER";
export type FulfillMode = "COUNTER_PICKUP" | "DELIVERY" | "INSURED_COURIER" | "VAULT_HOLD";

export interface GoldBar {
  id?: number;
  bar_code: string;
  serial_number: string;
  refinery: string;
  grams: number;
  tokens_issued: number;
  vault_location: string;
  status?: string;
  assay_hash?: string;
}

export interface CatalogItem {
  id: string;
  name: string;
  purity: "916 (22K)" | "999 (24K)";
  category: "JEWELLERY" | "BULLION";
  style: "RING" | "CHARM" | "BRACELET" | "WAFER" | "INGOT";
  cmx: number;
  grams: number;
  fee: number;
  badge: string;
  desc: string;
  imageUrl?: string;
  image_url?: string;
  vendor_slug?: string;
  vendor_name?: string;
  stock_status?: string;
}

export interface ComexOrder {
  id: number;
  order_code: string;
  pi_username: string;
  wallet_address?: string;
  order_type: "BUY_GOLD" | "SELL_GOLD" | "PHYSICAL_CLAIM";
  cmxgold_amount: number;
  item_label: string;
  fulfillment_mode: string;
  recipient_name?: string;
  recipient_phone?: string;
  delivery_address?: string;
  tx_hash?: string;
  status: "PENDING" | "COMPLETED" | "SHIPPED" | "CANCELLED" | "AWAITING_PAYMENT_CHECK";
  tracking_number?: string;
  bar_serial?: string;
  fulfillment_note?: string;
  created_at?: string;
}

export interface P2PListing {
  id: number;
  listing_code: string;
  seller_username: string;
  cmxgold_amount: number;
  /** In π when currency is "PI", otherwise US dollars (older bank offers). */
  price_per_cmx_usd: number;
  currency: string;
  /** What to send and where. Only the buyer of a Pi offer gets this. */
  no_fee?: boolean;
  pay?: { to: string; amount: number; note: string };
  payment_method: string;
  /** Empty unless you are the buyer, the seller or an admin. */
  payment_details: string;
  buyer_username?: string;
  payment_ref?: string;
  status: "OPEN" | "ESCROW_LOCKED" | "PAID_PENDING_RELEASE" | "RELEASING" | "COMPLETED" | "CANCELLED";
  created_at?: string;
}

export interface StaffMember {
  id: number;
  pi_username: string;
  role: Exclude<UserRole, "USER">;
  added_by: string;
  pi_wallet?: string;
  profit_share_pct?: number;
  salary_pi?: number;
  total_paid_pi?: number;
  is_accountant?: boolean;
  last_paid_at?: string;
}

export interface ActivityRow {
  id: number;
  created_at: string;
  actor_pi_username: string;
  actor_role: string;
  action: string;
  target_ref?: string | null;
  meta_json?: string | null;
  shop_name?: string | null;
}
export interface StaffPayout {
  id: number;
  staff_id?: number;
  pi_username: string;
  payout_type: string;
  amount_pi: number;
  tx_hash?: string;
  paid_by: string;
  note?: string;
  created_at?: string;
}

export interface PioneerProfile {
  pi_username: string;
  tier: "MEMBER" | "SILVER" | "GOLD" | "SOVEREIGN";
  loyalty_cmx: number;
  total_orders: number;
  total_grams: number;
  wallet_pubkey?: string;
  full_name?: string;
  phone?: string;
  shipping_address?: string;
  crm_tags?: string;
  crm_notes?: string;
  genesis_tokens?: number[];
  bonus_cmx?: number;
}

export interface AutoSavePlan {
  serviceId: number;
  label: string;
  cmxMonthly: number;
  gramsMonthly: number;
  monthsTo1g: number;
}
