ALTER TABLE public.orders ADD COLUMN is_backorder boolean NOT NULL DEFAULT false;
ALTER TABLE public.orders ADD COLUMN parent_order_id uuid REFERENCES public.orders(id);