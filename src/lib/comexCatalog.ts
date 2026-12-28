// The lists live in shared/ so the server prices exactly what the app shows.
import type { AutoSavePlan, CatalogItem } from "../types/comex";
import catalog from "../../shared/catalog.json";
import plans from "../../shared/plans.json";
export const AUTOSAVE_PLANS: AutoSavePlan[] = plans.autoSave;
export const CATALOG = catalog as CatalogItem[];
export const STORE_PLANS = plans.store;
