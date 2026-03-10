import type { SbomOrderStatus, SbomDocumentStatus, SbomPageType } from "@/types/sbom";

export const SBOM_ORDER_STATUS_LABELS: Record<SbomOrderStatus, string> = {
  sbom_draft: "Draft",
  sbom_prijate: "Prijaté",
  sbom_potvrdene: "Potvrdené",
  sbom_vybavovane: "Vybavované",
  sbom_pripravene: "Pripravené na odoslanie",
  sbom_odoslane: "Odoslané",
};

export const SBOM_ORDER_STATUS_COLORS: Record<SbomOrderStatus, string> = {
  sbom_draft: "bg-muted text-muted-foreground",
  sbom_prijate: "bg-info text-info-foreground",
  sbom_potvrdene: "bg-primary text-primary-foreground",
  sbom_vybavovane: "bg-warning text-warning-foreground",
  sbom_pripravene: "bg-accent text-accent-foreground",
  sbom_odoslane: "bg-success text-success-foreground",
};

export const SBOM_STATUS_TRANSITIONS: Record<SbomOrderStatus, SbomOrderStatus[]> = {
  sbom_draft: ["sbom_prijate"],
  sbom_prijate: ["sbom_potvrdene"],
  sbom_potvrdene: ["sbom_vybavovane"],
  sbom_vybavovane: ["sbom_pripravene"],
  sbom_pripravene: ["sbom_odoslane"],
  sbom_odoslane: [],
};

export const SBOM_DEALER_EDITABLE_STATUSES: SbomOrderStatus[] = [
  "sbom_draft",
  "sbom_prijate",
  "sbom_potvrdene",
];

export const SBOM_ORDERED_STATUSES: SbomOrderStatus[] = [
  "sbom_draft",
  "sbom_prijate",
  "sbom_potvrdene",
  "sbom_vybavovane",
  "sbom_pripravene",
  "sbom_odoslane",
];

export const SBOM_DOCUMENT_STATUS_LABELS: Record<SbomDocumentStatus, string> = {
  uploaded: "Nahraté",
  processing: "Spracováva sa",
  ready: "Pripravené",
  error: "Chyba",
};

export const SBOM_DOCUMENT_STATUS_COLORS: Record<SbomDocumentStatus, string> = {
  uploaded: "bg-muted text-muted-foreground",
  processing: "bg-warning text-warning-foreground",
  ready: "bg-success text-success-foreground",
  error: "bg-destructive text-destructive-foreground",
};

export const SBOM_PAGE_TYPE_LABELS: Record<SbomPageType, string> = {
  diagram: "Diagram",
  parts_table: "Tabuľka dielov",
  intro: "Úvod",
  unknown: "Neznámy",
};
