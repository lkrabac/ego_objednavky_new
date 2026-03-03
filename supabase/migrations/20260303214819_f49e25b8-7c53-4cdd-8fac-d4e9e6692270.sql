
-- Initialize sequence from current max order number
DO $$
DECLARE
  max_num INTEGER;
BEGIN
  SELECT COALESCE(MAX(CAST(SUBSTRING(order_number FROM 5) AS INTEGER)), 0)
  INTO max_num
  FROM public.orders;
  
  EXECUTE format('CREATE SEQUENCE IF NOT EXISTS public.order_number_seq START WITH %s INCREMENT BY 1 NO CYCLE', max_num + 1);
END $$;

-- Replace the function to use sequence instead of MAX()
CREATE OR REPLACE FUNCTION public.generate_order_number()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  year_str TEXT;
  seq_num INTEGER;
BEGIN
  year_str := TO_CHAR(NOW(), 'YYYY');
  seq_num := nextval('order_number_seq');
  NEW.order_number := year_str || LPAD(seq_num::TEXT, 5, '0');
  RETURN NEW;
END;
$function$;
