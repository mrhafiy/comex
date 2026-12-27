import type { AutoSavePlan, CatalogItem } from "../types/comex";
export const AUTOSAVE_PLANS: AutoSavePlan[] = [
  { serviceId: 663, label: "Micro Auto-Save", piMonthly: 1.2, cmxMonthly: 1, gramsMonthly: 0.01, monthsTo1g: 100 },
  { serviceId: 664, label: "Starter Auto-Save", piMonthly: 6, cmxMonthly: 5, gramsMonthly: 0.05, monthsTo1g: 20 },
  { serviceId: 665, label: "Saver Auto-Save", piMonthly: 12, cmxMonthly: 10, gramsMonthly: 0.1, monthsTo1g: 10 }
];
export const CATALOG: CatalogItem[] = [
  { id: "wafer1", name: "1g 999.9 Gold Wafer", purity: "999 (24K)", category: "BULLION", style: "WAFER", cmx: 100, grams: 1.0, fee: 12, badge: "LBMA ASSAY", desc: "Tamper-evident serialized 24K investment wafer." },
  { id: "wafer5", name: "5g 999.9 Sovereign Ingot", purity: "999 (24K)", category: "BULLION", style: "INGOT", cmx: 500, grams: 5.0, fee: 22, badge: "LOW PREMIUM", desc: "Minted 5.00g 999.9 fine bullion bar with assay card." },
  { id: "bar25", name: "25g 999.9 Cast Bullion Bar", purity: "999 (24K)", category: "BULLION", style: "INGOT", cmx: 2500, grams: 25.0, fee: 45, badge: "SERIALIZED", desc: "25.00g 999.9 investment bar with refinery assay certificate." },
  { id: "bar50", name: "50g 999.9 Minted Bullion Bar", purity: "999 (24K)", category: "BULLION", style: "INGOT", cmx: 5000, grams: 50.0, fee: 65, badge: "INSTITUTIONAL", desc: "50.00g 999.9 serialized bullion bar for vendor & vault reference." },
  { id: "charm1", name: "1g 916 Heritage Charm", purity: "916 (22K)", category: "JEWELLERY", style: "CHARM", cmx: 100, grams: 1.0, fee: 18, badge: "GIFT EDITION", desc: "Hand-finished 22K gold pendant charm in velvet box." },
  { id: "ring2", name: "2g 916 Classic Band Ring", purity: "916 (22K)", category: "JEWELLERY", style: "RING", cmx: 200, grams: 2.0, fee: 28, badge: "BESTSELLER", desc: "Solid 22K everyday signet band crafted in Malaysia." },
  { id: "ring5", name: "5g 916 Floral Lintang Ring", purity: "916 (22K)", category: "JEWELLERY", style: "RING", cmx: 500, grams: 5.0, fee: 38, badge: "ARTISAN 916", desc: "Traditional Terengganu-inspired filigree 22K statement ring." },
  { id: "brace5", name: "5g 916 Fine Chain Bracelet", purity: "916 (22K)", category: "JEWELLERY", style: "BRACELET", cmx: 500, grams: 5.0, fee: 45, badge: "SIGNATURE", desc: "Artisan-linked 916 gold bracelet with hallmarked clasp." }
];
