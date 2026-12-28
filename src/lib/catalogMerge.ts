import type { CatalogItem } from "../types/comex";

export function mergeCatalog(base: CatalogItem[], rows: any[], photos: Record<string, string>): CatalogItem[] {
  const map = new Map<string, CatalogItem>();
  for (const item of base) {
    map.set(item.id, { ...item, imageUrl: photos[item.id] || item.imageUrl });
  }
  for (const row of rows) {
    if (row.is_active === false) { map.delete(row.id); continue; }
    map.set(row.id, {
      id: row.id,
      name: row.name,
      purity: row.purity,
      category: row.category,
      style: row.style,
      cmx: Number(row.cmx),
      grams: Number(row.grams),
      fee: Number(row.fee),
      badge: row.badge,
      desc: row.description || "",
      imageUrl: row.image_data || photos[row.id] || map.get(row.id)?.imageUrl,
      vendor_id: row.vendor_id || null,
      vendor_name: row.vendor_name || "",
      stock_state: row.stock_state || "IN_STOCK",
      nft_asset_code: row.nft_asset_code || ""
    } as CatalogItem);
  }
  return [...map.values()];
}
