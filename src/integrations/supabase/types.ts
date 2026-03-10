export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      delivery_addresses: {
        Row: {
          city: string
          contact_person: string | null
          country: string
          created_at: string
          dealer_id: string
          id: string
          is_default: boolean
          label: string
          phone: string | null
          street: string
          zip: string
        }
        Insert: {
          city: string
          contact_person?: string | null
          country?: string
          created_at?: string
          dealer_id: string
          id?: string
          is_default?: boolean
          label: string
          phone?: string | null
          street: string
          zip: string
        }
        Update: {
          city?: string
          contact_person?: string | null
          country?: string
          created_at?: string
          dealer_id?: string
          id?: string
          is_default?: boolean
          label?: string
          phone?: string | null
          street?: string
          zip?: string
        }
        Relationships: []
      }
      discount_rates: {
        Row: {
          category: Database["public"]["Enums"]["product_category"]
          discount_group: Database["public"]["Enums"]["discount_group"]
          fast_rate: number
          id: string
          normal_rate: number
        }
        Insert: {
          category: Database["public"]["Enums"]["product_category"]
          discount_group: Database["public"]["Enums"]["discount_group"]
          fast_rate: number
          id?: string
          normal_rate: number
        }
        Update: {
          category?: Database["public"]["Enums"]["product_category"]
          discount_group?: Database["public"]["Enums"]["discount_group"]
          fast_rate?: number
          id?: string
          normal_rate?: number
        }
        Relationships: []
      }
      inventory_current: {
        Row: {
          quantity: number
          sku: string
          updated_at: string | null
        }
        Insert: {
          quantity: number
          sku: string
          updated_at?: string | null
        }
        Update: {
          quantity?: number
          sku?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      inventory_history: {
        Row: {
          id: number
          quantity: number
          sku: string
          synced_at: string | null
        }
        Insert: {
          id?: never
          quantity: number
          sku: string
          synced_at?: string | null
        }
        Update: {
          id?: never
          quantity?: number
          sku?: string
          synced_at?: string | null
        }
        Relationships: []
      }
      order_items: {
        Row: {
          admin_note: string | null
          category_snapshot: Database["public"]["Enums"]["product_category"]
          confirmed_quantity: number | null
          created_at: string
          discount_percent: number
          id: string
          name_snapshot: string
          order_id: string
          product_id: string | null
          quantity: number
          sku_snapshot: string
          unit_price_with_vat: number
        }
        Insert: {
          admin_note?: string | null
          category_snapshot: Database["public"]["Enums"]["product_category"]
          confirmed_quantity?: number | null
          created_at?: string
          discount_percent?: number
          id?: string
          name_snapshot: string
          order_id: string
          product_id?: string | null
          quantity?: number
          sku_snapshot: string
          unit_price_with_vat: number
        }
        Update: {
          admin_note?: string | null
          category_snapshot?: Database["public"]["Enums"]["product_category"]
          confirmed_quantity?: number | null
          created_at?: string
          discount_percent?: number
          id?: string
          name_snapshot?: string
          order_id?: string
          product_id?: string | null
          quantity?: number
          sku_snapshot?: string
          unit_price_with_vat?: number
        }
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      order_status_history: {
        Row: {
          changed_at: string
          changed_by: string
          id: string
          new_status: Database["public"]["Enums"]["order_status"]
          old_status: Database["public"]["Enums"]["order_status"] | null
          order_id: string
        }
        Insert: {
          changed_at?: string
          changed_by: string
          id?: string
          new_status: Database["public"]["Enums"]["order_status"]
          old_status?: Database["public"]["Enums"]["order_status"] | null
          order_id: string
        }
        Update: {
          changed_at?: string
          changed_by?: string
          id?: string
          new_status?: Database["public"]["Enums"]["order_status"]
          old_status?: Database["public"]["Enums"]["order_status"] | null
          order_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_status_history_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          created_at: string
          dealer_id: string
          delivery_address_id: string | null
          delivery_address_snapshot: Json | null
          id: string
          invoice_url: string | null
          is_backorder: boolean
          note: string | null
          order_number: string
          parent_order_id: string | null
          payment_terms: Database["public"]["Enums"]["payment_terms"]
          status: Database["public"]["Enums"]["order_status"]
          updated_at: string
          vat_rate: number
        }
        Insert: {
          created_at?: string
          dealer_id: string
          delivery_address_id?: string | null
          delivery_address_snapshot?: Json | null
          id?: string
          invoice_url?: string | null
          is_backorder?: boolean
          note?: string | null
          order_number: string
          parent_order_id?: string | null
          payment_terms?: Database["public"]["Enums"]["payment_terms"]
          status?: Database["public"]["Enums"]["order_status"]
          updated_at?: string
          vat_rate?: number
        }
        Update: {
          created_at?: string
          dealer_id?: string
          delivery_address_id?: string | null
          delivery_address_snapshot?: Json | null
          id?: string
          invoice_url?: string | null
          is_backorder?: boolean
          note?: string | null
          order_number?: string
          parent_order_id?: string | null
          payment_terms?: Database["public"]["Enums"]["payment_terms"]
          status?: Database["public"]["Enums"]["order_status"]
          updated_at?: string
          vat_rate?: number
        }
        Relationships: [
          {
            foreignKeyName: "orders_delivery_address_id_fkey"
            columns: ["delivery_address_id"]
            isOneToOne: false
            referencedRelation: "delivery_addresses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_parent_order_id_fkey"
            columns: ["parent_order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          active: boolean
          category: Database["public"]["Enums"]["product_category"]
          created_at: string
          id: string
          name: string
          retail_price_with_vat: number
          sku: string
          updated_at: string
        }
        Insert: {
          active?: boolean
          category: Database["public"]["Enums"]["product_category"]
          created_at?: string
          id?: string
          name: string
          retail_price_with_vat: number
          sku: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          category?: Database["public"]["Enums"]["product_category"]
          created_at?: string
          id?: string
          name?: string
          retail_price_with_vat?: number
          sku?: string
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          approved: boolean
          company_name: string
          created_at: string
          dic: string | null
          discount_group: Database["public"]["Enums"]["discount_group"]
          email: string | null
          ico: string | null
          id: string
          updated_at: string
        }
        Insert: {
          approved?: boolean
          company_name?: string
          created_at?: string
          dic?: string | null
          discount_group?: Database["public"]["Enums"]["discount_group"]
          email?: string | null
          ico?: string | null
          id: string
          updated_at?: string
        }
        Update: {
          approved?: boolean
          company_name?: string
          created_at?: string
          dic?: string | null
          discount_group?: Database["public"]["Enums"]["discount_group"]
          email?: string | null
          ico?: string | null
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin" | "dealer"
      discount_group:
        | "K1"
        | "K2"
        | "K3"
        | "K4"
        | "DOVEZIEM_TO"
        | "ANGLICKY_TRAVNIK"
      order_status:
        | "draft"
        | "prijate"
        | "potvrdene"
        | "vybavovane"
        | "pripravene_na_odoslanie"
        | "odoslane"
      payment_terms: "normal_21" | "fast_3"
      product_category: "stroje" | "baterie_ridery_traktory" | "prislusenstvo"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "dealer"],
      discount_group: [
        "K1",
        "K2",
        "K3",
        "K4",
        "DOVEZIEM_TO",
        "ANGLICKY_TRAVNIK",
      ],
      order_status: [
        "draft",
        "prijate",
        "potvrdene",
        "vybavovane",
        "pripravene_na_odoslanie",
        "odoslane",
      ],
      payment_terms: ["normal_21", "fast_3"],
      product_category: ["stroje", "baterie_ridery_traktory", "prislusenstvo"],
    },
  },
} as const
