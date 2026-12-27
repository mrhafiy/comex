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
  status?: string;
  vault_location?: string;
  assay_hash?: string;
}

export interface CatalogItem {
  id: string;
  name: string;
  purity: string;
  category: string;
  style: string;
  cmx: number;
  grams: number;
  fee: number;
  badge: string;
  desc: string;
  image_url?: string;
  imageUrl?: string;
  vendor_slug?: string;
  vendor_name?: string;
  stock_status?: string;
}

export interface ComexOrder {
  id: number;
  pi_username: string;
  order_type: string;
  cmxgold_amount: number;
  usd_amount?: number;
  pi_amount?: number;
  status: string;
  item_id?: string;
  fulfill_mode?: string;
  handover_pin?: string;
  vendor_slug?: string;
  created_at?: string;
}

export interface P2PListing {
  id: number;
  seller_username: string;
  cmxgold_qty: number;
  ask_usd_per_cmx: number;
  payment_method: string;
  payment_details?: string;
  status: string;
  buyer_username?: string;
  escrow_txid?: string;
  created_at?: string;
}

export interface StaffMember {
  id: number;
  pi_username: string;
  role: UserRole;
  is_accountant?: boolean;
  profit_share_pct?: number;
  salary_pi?: number;
}

export interface PioneerProfile {
  pi_username: string;
  full_name?: string;
  phone?: string;
  shipping_address?: string;
  wallet_pubkey?: string;
  tier?: string;
  bonus_cmx?: number;
  loyalty_cmx?: number;
  crm_notes?: string;
  crm_tags?: string;
}

export interface AutoSavePlan {
  serviceId: number;
  label: string;
  piMonthly: number;
  cmxMonthly: number;
  gramsMonthly: number;
  monthsTo1g: number;
}
