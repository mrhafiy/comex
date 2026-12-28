import { session } from "./session.svelte";
import { market } from "./market.svelte";
import { shop } from "./shop.svelte";
import { offers } from "./offers.svelte";
import { orderStore } from "./orders.svelte";
import { team } from "./team.svelte";

export function startApp() {
  market.loadVault();
  shop.loadCatalog();
  offers.loadP2p();
  shop.loadVendors();
  session.loadSdk();
}

export async function refreshAll() {
  await Promise.all([orderStore.loadOrders(), team.loadCustomers()]);
}
