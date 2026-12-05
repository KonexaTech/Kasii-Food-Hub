-- Additive only. Apply to the dedicated Kasii QA branch, never Kota or Delivery.
ALTER TABLE public.kfh_menu_items ADD COLUMN IF NOT EXISTS package_weight_grams integer CHECK(package_weight_grams>0);
ALTER TABLE public.kfh_menu_items ADD COLUMN IF NOT EXISTS stock_quantity integer CHECK(stock_quantity>=0);
ALTER TABLE public.kfh_menu_items ADD COLUMN IF NOT EXISTS photograph_url text;
ALTER TABLE public.kfh_menu_items ADD COLUMN IF NOT EXISTS category text CHECK(category IN ('shisanyama','traditional','takeaways','catering'));
ALTER TABLE public.kfh_menu_items ADD COLUMN IF NOT EXISTS customizations jsonb NOT NULL DEFAULT '[]'::jsonb CHECK(jsonb_typeof(customizations)='array');
ALTER TABLE public.kfh_shops ADD COLUMN IF NOT EXISTS pickup_lat double precision CHECK(pickup_lat BETWEEN -90 AND 90);
ALTER TABLE public.kfh_shops ADD COLUMN IF NOT EXISTS pickup_lng double precision CHECK(pickup_lng BETWEEN -180 AND 180);
ALTER TABLE public.kfh_shops ADD COLUMN IF NOT EXISTS business_hours jsonb NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(business_hours)='object');
ALTER TABLE public.kfh_orders ADD COLUMN IF NOT EXISTS package_weight_grams integer CHECK(package_weight_grams>0);
ALTER TABLE public.kfh_orders ADD COLUMN IF NOT EXISTS completion_verified boolean NOT NULL DEFAULT false;
ALTER TABLE public.kfh_orders ADD COLUMN IF NOT EXISTS commission_eligible boolean NOT NULL DEFAULT false;
CREATE TABLE IF NOT EXISTS public.kfh_service_requests (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 request_id uuid NOT NULL,
 customer_subject text NOT NULL,
 shop_id uuid NOT NULL REFERENCES public.kfh_shops(id),
 kind text NOT NULL CHECK(kind IN ('catering','booking')),
 customer_name text NOT NULL CHECK(length(customer_name) BETWEEN 2 AND 100),
 customer_phone text NOT NULL CHECK(length(customer_phone) BETWEEN 1 AND 30),
 event_at timestamptz NOT NULL,
 guests integer NOT NULL CHECK(guests BETWEEN 1 AND 10000),
 requirements text NOT NULL CHECK(length(requirements) BETWEEN 1 AND 2000),
 status text NOT NULL DEFAULT 'requested' CHECK(status IN ('requested','quoted','accepted','rejected','cancelled','confirmed')),
 quoted_cents integer CHECK(quoted_cents>0),
 quote_expires_at timestamptz,
 owner_note text NOT NULL DEFAULT '' CHECK(length(owner_note)<=2000),
 test_request boolean NOT NULL DEFAULT true CHECK(test_request=true),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(customer_subject,request_id)
);
ALTER TABLE public.kfh_service_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kfh_service_requests FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.kfh_service_requests FROM PUBLIC;
CREATE POLICY kfh_service_read ON public.kfh_service_requests FOR SELECT USING (
 customer_subject=NULLIF(current_setting('app.current_subject',true),'') OR
 EXISTS(SELECT 1 FROM public.kfh_shops s WHERE s.id=shop_id AND s.owner_subject=NULLIF(current_setting('app.current_subject',true),'')) OR
 EXISTS(SELECT 1 FROM public.kfh_admins a WHERE a.subject=NULLIF(current_setting('app.current_subject',true),''))
);
CREATE POLICY kfh_service_insert ON public.kfh_service_requests FOR INSERT WITH CHECK (
 customer_subject=NULLIF(current_setting('app.current_subject',true),'') AND
 EXISTS(SELECT 1 FROM public.kfh_shops s WHERE s.id=shop_id AND s.approved=true)
);
CREATE POLICY kfh_service_update ON public.kfh_service_requests FOR UPDATE USING (
 customer_subject=NULLIF(current_setting('app.current_subject',true),'') OR
 EXISTS(SELECT 1 FROM public.kfh_shops s WHERE s.id=shop_id AND s.owner_subject=NULLIF(current_setting('app.current_subject',true),''))
) WITH CHECK (
 customer_subject=NULLIF(current_setting('app.current_subject',true),'') OR
 EXISTS(SELECT 1 FROM public.kfh_shops s WHERE s.id=shop_id AND s.owner_subject=NULLIF(current_setting('app.current_subject',true),''))
);
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='kfh_worker') THEN
  GRANT SELECT,INSERT,UPDATE ON public.kfh_service_requests TO kfh_worker;
 END IF;
END $$;
CREATE INDEX IF NOT EXISTS kfh_service_calendar_idx ON public.kfh_service_requests(shop_id,event_at);
-- Reporting never includes synthetic orders, unverified completion or ineligible orders.
-- security_invoker preserves the caller's RLS; no change to historical commission rows.
CREATE OR REPLACE VIEW public.kfh_beta_commission_report WITH (security_invoker=true) AS
 SELECT shop_id,count(*)::integer AS completed_eligible_orders,(count(*)*300)::bigint AS commission_cents
 FROM public.kfh_orders
 WHERE status='completed' AND test_order=false AND completion_verified=true AND commission_eligible=true
 GROUP BY shop_id;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='kfh_worker') THEN
  GRANT SELECT ON public.kfh_beta_commission_report TO kfh_worker;
 END IF;
END $$;
