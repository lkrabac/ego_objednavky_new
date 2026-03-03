ALTER TABLE public.order_items ADD COLUMN confirmed_quantity integer DEFAULT null;
ALTER TABLE public.order_items ADD COLUMN admin_note text DEFAULT null;