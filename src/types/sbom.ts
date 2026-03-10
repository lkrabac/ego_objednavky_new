// SBOM types - manual definitions (Supabase types.ts is auto-generated)

export type SbomOrderStatus =
  | "sbom_draft"
  | "sbom_prijate"
  | "sbom_potvrdene"
  | "sbom_vybavovane"
  | "sbom_pripravene"
  | "sbom_odoslane";

export type SbomDocumentStatus = "uploaded" | "processing" | "ready" | "error";

export type SbomPageType = "diagram" | "parts_table" | "intro" | "unknown";

export interface SbomCategory {
  id: string;
  name: string;
  description: string | null;
  created_at: string;
  updated_at: string;
}

export interface SbomDocument {
  id: string;
  category_id: string;
  title: string;
  storage_path: string;
  file_name: string;
  status: SbomDocumentStatus;
  page_count: number | null;
  error_message: string | null;
  created_at: string;
  updated_at: string;
}

export interface SbomPage {
  id: string;
  document_id: string;
  page_index: number;
  page_type: SbomPageType;
  diagram_code: string | null;
  model_section_id: string | null;
  created_at: string;
}

export interface SbomModelIndex {
  id: string;
  document_id: string;
  model: string | null;
  version: string | null;
  sn_start: string | null;
  sn_end: string | null;
  year: string | null;
  created_at: string;
}

export interface SbomModelSection {
  id: string;
  document_id: string;
  model_key: string;
  start_page: number;
  end_page: number;
  created_at: string;
}

export interface SbomPartsCatalogItem {
  id: string;
  document_id: string;
  model_key: string;
  article_number: string;
  part_number: string | null;
  description: string | null;
  default_qty: number;
  source_page_index: number | null;
  technical_notes: string | null;
  replacement: string | null;
  created_at: string;
}

export interface SbomOrder {
  id: string;
  order_number: string;
  dealer_id: string;
  status: SbomOrderStatus;
  category_id: string | null;
  document_id: string | null;
  model_key: string | null;
  note: string | null;
  created_at: string;
  updated_at: string;
}

export interface SbomOrderItem {
  id: string;
  order_id: string;
  article_number: string;
  part_number: string | null;
  description: string | null;
  quantity: number;
  source_page_index: number | null;
  created_at: string;
}

export interface SbomOrderStatusHistory {
  id: string;
  order_id: string;
  old_status: SbomOrderStatus | null;
  new_status: SbomOrderStatus;
  changed_by: string;
  changed_at: string;
}

export interface SbomCartItem {
  article_number: string;
  part_number: string | null;
  description: string | null;
  quantity: number;
  source_page_index: number | null;
  model_key: string;
}
