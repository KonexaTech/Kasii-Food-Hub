-- Dedicated Kasii QA only. Additive; existing orders and financial rows are preserved.
CREATE TABLE public.kfh_checkout_quotes (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 customer_subject text NOT NULL,
 shop_id uuid NOT NULL REFERENCES public.kfh_shops(id),
 fulfillment_type text NOT NULL CHECK(fulfillment_type IN ('pickup','delivery')),
 snapshot jsonb NOT NULL CHECK(jsonb_typeof(snapshot)='object'),
 expires_at timestamptz NOT NULL DEFAULT now()+interval '5 minutes',
 created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.kfh_checkout_quotes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kfh_checkout_quotes FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.kfh_checkout_quotes FROM PUBLIC;
CREATE POLICY kfh_quote_customer_read ON public.kfh_checkout_quotes FOR SELECT USING(customer_subject=NULLIF(current_setting('app.current_subject',true),''));
CREATE POLICY kfh_quote_customer_insert ON public.kfh_checkout_quotes FOR INSERT WITH CHECK(customer_subject=NULLIF(current_setting('app.current_subject',true),'') AND EXISTS(SELECT 1 FROM public.kfh_shops s WHERE s.id=shop_id AND s.approved=true));
ALTER TABLE public.kfh_orders ADD COLUMN checkout_quote_id uuid REFERENCES public.kfh_checkout_quotes(id);
ALTER TABLE public.kfh_orders ADD COLUMN checkout_fingerprint text CHECK(checkout_fingerprint ~ '^[a-f0-9]{64}$');
CREATE UNIQUE INDEX kfh_orders_checkout_quote_unique ON public.kfh_orders(checkout_quote_id) WHERE checkout_quote_id IS NOT NULL;
ALTER TABLE public.kfh_order_items ADD COLUMN customization_ids jsonb NOT NULL DEFAULT '[]'::jsonb CHECK(jsonb_typeof(customization_ids)='array');
ALTER TABLE public.kfh_order_items ADD COLUMN unit_weight_grams integer CHECK(unit_weight_grams>0);
CREATE TABLE public.kfh_delivery_quotes (
 order_id uuid PRIMARY KEY REFERENCES public.kfh_orders(id),
 pickup_lat double precision NOT NULL CHECK(pickup_lat BETWEEN -90 AND 90),
 pickup_lon double precision NOT NULL CHECK(pickup_lon BETWEEN -180 AND 180),
 dropoff_lat double precision NOT NULL CHECK(dropoff_lat BETWEEN -90 AND 90),
 dropoff_lon double precision NOT NULL CHECK(dropoff_lon BETWEEN -180 AND 180),
 route_distance_m integer NOT NULL CHECK(route_distance_m>0),
 distance_method text NOT NULL CHECK(distance_method='gps_straight_line_estimate'),
 weight_grams integer NOT NULL CHECK(weight_grams>0),
 currency text NOT NULL DEFAULT 'ZAR' CHECK(currency='ZAR'),
 fee_cents integer NOT NULL CHECK(fee_cents>=0),
 payout_cents integer NOT NULL CHECK(payout_cents>=0 AND payout_cents<=fee_cents),
 payment_verified boolean NOT NULL DEFAULT false CHECK(payment_verified=false),
 cash_on_delivery_approved boolean NOT NULL DEFAULT true CHECK(cash_on_delivery_approved=true),
 test_quote boolean NOT NULL DEFAULT true CHECK(test_quote=true),
 dispatch_ready boolean NOT NULL DEFAULT true,
 not_before timestamptz,
 approved_at timestamptz NOT NULL DEFAULT now(),
 approved_by text NOT NULL CHECK(length(approved_by)>0),
 CHECK(NOT(pickup_lat=0 AND pickup_lon=0)),
 CHECK(NOT(dropoff_lat=0 AND dropoff_lon=0))
);
ALTER TABLE public.kfh_delivery_quotes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kfh_delivery_quotes FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.kfh_delivery_quotes FROM PUBLIC;
CREATE POLICY kfh_dispatch_quote_read ON public.kfh_delivery_quotes FOR SELECT USING(EXISTS(SELECT 1 FROM public.kfh_orders o JOIN public.kfh_shops s ON s.id=o.shop_id WHERE o.id=order_id AND (o.customer_subject=NULLIF(current_setting('app.current_subject',true),'') OR s.owner_subject=NULLIF(current_setting('app.current_subject',true),''))));
CREATE POLICY kfh_dispatch_quote_insert ON public.kfh_delivery_quotes FOR INSERT WITH CHECK(EXISTS(SELECT 1 FROM public.kfh_orders o WHERE o.id=order_id AND o.customer_subject=NULLIF(current_setting('app.current_subject',true),'') AND o.test_order=true AND o.fulfillment_type='delivery'));
CREATE OR REPLACE FUNCTION public.kfh_keep_approved_quote_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 RAISE EXCEPTION 'Approved delivery quote is immutable';
END $$;
CREATE TRIGGER kfh_approved_quote_immutable BEFORE UPDATE OR DELETE ON public.kfh_delivery_quotes FOR EACH ROW EXECUTE FUNCTION public.kfh_keep_approved_quote_immutable();
CREATE TRIGGER kfh_checkout_quote_immutable BEFORE UPDATE OR DELETE ON public.kfh_checkout_quotes FOR EACH ROW EXECUTE FUNCTION public.kfh_keep_approved_quote_immutable();
CREATE POLICY kfh_customer_stock_reservation ON public.kfh_menu_items FOR UPDATE USING(available=true AND EXISTS(
 SELECT 1 FROM public.kfh_checkout_quotes q WHERE q.id::text=NULLIF(current_setting('app.reserve_quote',true),'')
 AND q.customer_subject=NULLIF(current_setting('app.current_subject',true),'') AND q.shop_id=kfh_menu_items.shop_id AND q.expires_at>now()
 AND q.snapshot->'lines' @> jsonb_build_array(jsonb_build_object('itemId',kfh_menu_items.id::text))
)) WITH CHECK(available=true);
CREATE OR REPLACE FUNCTION public.kfh_guard_stock_reservation() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE quantity integer;
BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname=current_user AND rolsuper) THEN RETURN NEW; END IF;
 IF EXISTS(SELECT 1 FROM public.kfh_shops s WHERE s.id=OLD.shop_id AND s.owner_subject=NULLIF(current_setting('app.current_subject',true),'')) THEN RETURN NEW; END IF;
 SELECT i.quantity INTO quantity FROM public.kfh_order_items i JOIN public.kfh_orders o ON o.id=i.order_id
 WHERE o.id::text=NULLIF(current_setting('app.reserve_order',true),'') AND o.customer_subject=NULLIF(current_setting('app.current_subject',true),'') AND i.menu_item_id=OLD.id;
 IF quantity IS NULL OR OLD.stock_quantity IS NULL OR NEW.stock_quantity IS NULL OR NEW.stock_quantity<>OLD.stock_quantity-quantity
 OR (to_jsonb(NEW)-'stock_quantity') IS DISTINCT FROM (to_jsonb(OLD)-'stock_quantity') THEN
  RAISE EXCEPTION 'Only an owned order stock reservation is permitted';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER kfh_stock_reservation_guard BEFORE UPDATE ON public.kfh_menu_items FOR EACH ROW EXECUTE FUNCTION public.kfh_guard_stock_reservation();
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='kfh_worker') THEN
  GRANT SELECT,INSERT ON public.kfh_checkout_quotes,public.kfh_delivery_quotes TO kfh_worker;
 END IF;
END $$;
