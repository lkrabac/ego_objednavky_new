import type { Database } from "@/integrations/supabase/types";

export type SbomOrderStatus = Database["public"]["Enums"]["sbom_order_status"];

export const SBOM_STATUS_LABELS: Record<string, { label: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
  draft: { label: "Draft", variant: "outline" },
  prijate: { label: "Prijaté", variant: "secondary" },
  potvrdene: { label: "Potvrdené", variant: "default" },
  vybavovane: { label: "Vybavované", variant: "default" },
  pripravene_na_odoslanie: { label: "Pripravené na odoslanie", variant: "default" },
  odoslane: { label: "Odoslané", variant: "default" },
};

export const SBOM_ORDERED_STATUSES: SbomOrderStatus[] = [
  "draft",
  "prijate",
  "potvrdene",
  "vybavovane",
  "pripravene_na_odoslanie",
  "odoslane",
];

export const SBOM_TIMELINE_STATUSES: SbomOrderStatus[] = [
  "prijate",
  "potvrdene",
  "vybavovane",
  "pripravene_na_odoslanie",
  "odoslane",
];

export const SBOM_STATUS_TRANSITIONS: Record<string, string[]> = {
  draft: ["prijate"],
  prijate: ["potvrdene"],
  potvrdene: ["vybavovane"],
  vybavovane: ["pripravene_na_odoslanie"],
  pripravene_na_odoslanie: ["odoslane"],
  odoslane: [],
};

/** Dealer can edit in these statuses */
export const SBOM_DEALER_EDITABLE_STATUSES: SbomOrderStatus[] = ["draft", "prijate", "potvrdene"];
