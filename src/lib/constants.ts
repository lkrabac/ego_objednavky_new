import type { Database } from "@/integrations/supabase/types";

type OrderStatus = Database["public"]["Enums"]["order_status"];
type PaymentTerms = Database["public"]["Enums"]["payment_terms"];
type ProductCategory = Database["public"]["Enums"]["product_category"];
type DiscountGroup = Database["public"]["Enums"]["discount_group"];

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  draft: "Draft",
  prijate: "Prijaté",
  potvrdene: "Potvrdené",
  vybavovane: "Vybavované",
  pripravene_na_odoslanie: "Pripravené na odoslanie",
  odoslane: "Odoslané",
};

export const ORDER_STATUS_COLORS: Record<OrderStatus, string> = {
  draft: "bg-muted text-muted-foreground",
  prijate: "bg-info text-info-foreground",
  potvrdene: "bg-primary text-primary-foreground",
  vybavovane: "bg-warning text-warning-foreground",
  pripravene_na_odoslanie: "bg-accent text-accent-foreground",
  odoslane: "bg-success text-success-foreground",
};

export const PAYMENT_TERMS_LABELS: Record<PaymentTerms, string> = {
  normal_21: "Normálna splatnosť (21 dní)",
  fast_3: "Rýchla splatnosť (3 dni)",
};

export const CATEGORY_LABELS: Record<ProductCategory, string> = {
  stroje: "Stroje",
  baterie_ridery_traktory: "Batérie / Ridery / Traktory",
  prislusenstvo: "Príslušenstvo",
};

export const DISCOUNT_GROUP_LABELS: Record<DiscountGroup, string> = {
  K1: "K1",
  K2: "K2",
  K3: "K3",
  K4: "K4",
  DOVEZIEM_TO: "DOVEZIEM.TO",
  ANGLICKY_TRAVNIK: "Anglický Trávnik",
};

export const DEALER_EDITABLE_STATUSES: OrderStatus[] = ["draft", "prijate", "potvrdene"];

export const STATUS_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  draft: ["prijate"],
  prijate: ["potvrdene"],
  potvrdene: ["vybavovane"],
  vybavovane: ["pripravene_na_odoslanie"],
  pripravene_na_odoslanie: ["odoslane"],
  odoslane: [],
};

export const ORDERED_STATUSES: OrderStatus[] = [
  "draft", "prijate", "potvrdene", "vybavovane", "pripravene_na_odoslanie", "odoslane",
];

export function calculatePrices(
  retailPriceWithVat: number,
  discountPercent: number,
  vatRate: number,
  quantity: number
) {
  const unitPriceWithVat = retailPriceWithVat * (1 - discountPercent / 100);
  const unitPriceWithoutVat = unitPriceWithVat / (1 + vatRate / 100);
  const totalWithVat = unitPriceWithVat * quantity;
  const totalWithoutVat = unitPriceWithoutVat * quantity;
  return { unitPriceWithVat, unitPriceWithoutVat, totalWithVat, totalWithoutVat };
}

export function removeDiacritics(str: string): string {
  return str.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

const SKU_CATEGORY_MAP: { prefixes: string[]; category: ProductCategory }[] = [
  { prefixes: ["ZT", "TR"], category: "baterie_ridery_traktory" },
  { prefixes: ["BA", "CH", "CHV", "CCH", "BH", "BHX", "CHX", "PGX", "HC"], category: "baterie_ridery_traktory" },
];

const PRISLUSENSTVO_KEYWORDS = [
  "noz", "nôž", "žací", "zaci", "lišta", "lista", "lanko", "filter", "olej",
  "koleso", "remen", "klin", "sviečka", "sviecka", "hadica", "tryska",
  "náhradný", "nahradny", "diel", "sada", "adaptér", "adapter",
];

export function detectCategoryBySku(sku: string, name?: string): ProductCategory {
  const skuUpper = sku.toUpperCase();
  for (const mapping of SKU_CATEGORY_MAP) {
    for (const prefix of mapping.prefixes) {
      if (skuUpper.startsWith(prefix)) {
        return mapping.category;
      }
    }
  }
  // Try name-based detection for prislusenstvo
  if (name) {
    const nameLower = removeDiacritics(name);
    for (const kw of PRISLUSENSTVO_KEYWORDS) {
      if (nameLower.includes(removeDiacritics(kw))) {
        return "prislusenstvo";
      }
    }
  }
  // Default: stroje (nadstavce and everything else)
  return "stroje";
}
