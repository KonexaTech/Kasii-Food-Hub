-- Isolated Kasii QA only. No source credentials or dispatch flags are enabled here.
CREATE TABLE public.kfh_delivery_queue (
 order_id uuid PRIMARY KEY REFERENCES public.kfh_orders(id),
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','sent','blocked')),
 attempts integer NOT NULL DEFAULT 0 CHECK(attempts>=0),
 next_attempt_at timestamptz NOT NULL DEFAULT now(),
 last_error_code text,
 lease_token uuid,
 lease_until timestamptz,
 created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.kfh_delivery_queue ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.kfh_delivery_queue FROM PUBLIC;
CREATE POLICY kfh_queue_participant_read ON public.kfh_delivery_queue FOR SELECT USING(EXISTS(
 SELECT 1 FROM public.kfh_orders o JOIN public.kfh_shops s ON s.id=o.shop_id WHERE o.id=order_id AND
 (s.owner_subject=NULLIF(current_setting('app.current_subject',true),'') OR EXISTS(SELECT 1 FROM public.kfh_admins a WHERE a.subject=NULLIF(current_setting('app.current_subject',true),'')))
));
CREATE FUNCTION public.kfh_queue_accepted_delivery() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 IF NEW.status='accepted' AND OLD.status IS DISTINCT FROM NEW.status AND NEW.fulfillment_type='delivery' AND NEW.checkout_quote_id IS NOT NULL THEN
  INSERT INTO public.kfh_delivery_queue(order_id) SELECT NEW.id WHERE EXISTS(SELECT 1 FROM public.kfh_delivery_quotes q WHERE q.order_id=NEW.id AND q.test_quote=true) ON CONFLICT(order_id) DO NOTHING;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.kfh_queue_accepted_delivery() FROM PUBLIC;
CREATE TRIGGER kfh_queue_accepted_delivery AFTER UPDATE OF status ON public.kfh_orders FOR EACH ROW EXECUTE FUNCTION public.kfh_queue_accepted_delivery();
-- Internal context is established only after server authentication or by the scheduler.
CREATE POLICY kfh_service_orders_read ON public.kfh_orders FOR SELECT USING(current_setting('app.delivery_service',true)='on' AND fulfillment_type='delivery');
CREATE POLICY kfh_service_orders_update ON public.kfh_orders FOR UPDATE USING(current_setting('app.delivery_service',true)='on' AND fulfillment_type='delivery') WITH CHECK(current_setting('app.delivery_service',true)='on' AND fulfillment_type='delivery');
CREATE POLICY kfh_service_shops_read ON public.kfh_shops FOR SELECT USING(current_setting('app.delivery_service',true)='on');
CREATE POLICY kfh_service_quotes_read ON public.kfh_delivery_quotes FOR SELECT USING(current_setting('app.delivery_service',true)='on');
CREATE POLICY kfh_service_queue ON public.kfh_delivery_queue FOR ALL USING(current_setting('app.delivery_service',true)='on') WITH CHECK(current_setting('app.delivery_service',true)='on');
CREATE POLICY kfh_service_dispatches ON public.kfh_delivery_dispatches FOR ALL USING(current_setting('app.delivery_service',true)='on') WITH CHECK(current_setting('app.delivery_service',true)='on');
CREATE POLICY kfh_service_delivery_state ON public.kfh_delivery_state FOR ALL USING(current_setting('app.delivery_service',true)='on') WITH CHECK(current_setting('app.delivery_service',true)='on');
CREATE POLICY kfh_service_delivery_events ON public.kfh_delivery_events FOR ALL USING(current_setting('app.delivery_service',true)='on') WITH CHECK(current_setting('app.delivery_service',true)='on');
CREATE POLICY kfh_service_status_events ON public.kfh_order_status_events FOR INSERT WITH CHECK(current_setting('app.delivery_service',true)='on' AND actor_role='system' AND EXISTS(SELECT 1 FROM public.kfh_orders o WHERE o.id=order_id AND o.fulfillment_type='delivery'));
CREATE POLICY kfh_service_notifications ON public.kfh_notifications FOR INSERT WITH CHECK(current_setting('app.delivery_service',true)='on' AND kind='order_status' AND EXISTS(SELECT 1 FROM public.kfh_orders o JOIN public.kfh_shops s ON s.id=o.shop_id WHERE o.id=order_id AND o.fulfillment_type='delivery' AND recipient_subject IN (o.customer_subject,s.owner_subject)));
CREATE FUNCTION public.kfh_guard_queued_rejection() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.status='rejected' AND OLD.status IS DISTINCT FROM NEW.status AND EXISTS(SELECT 1 FROM public.kfh_delivery_queue q WHERE q.order_id=NEW.id) THEN
  RAISE EXCEPTION 'Queued delivery requires confirmed courier cancellation before restaurant rejection';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER kfh_guard_queued_rejection BEFORE UPDATE OF status ON public.kfh_orders FOR EACH ROW EXECUTE FUNCTION public.kfh_guard_queued_rejection();
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='kfh_worker') THEN
  GRANT SELECT,INSERT,UPDATE ON public.kfh_delivery_queue,public.kfh_delivery_state,public.kfh_delivery_dispatches TO kfh_worker;
  GRANT SELECT,INSERT ON public.kfh_delivery_events TO kfh_worker;
 END IF;
END $$;

CREATE OR REPLACE FUNCTION kfh_validate_order_status_transition()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN RETURN NEW; END IF;
  IF NOT (
    (OLD.status = 'pending' AND NEW.status IN ('accepted','rejected','delayed'))
    OR (OLD.status = 'delayed' AND NEW.status IN ('accepted','rejected'))
    OR (OLD.status = 'accepted' AND NEW.status IN ('preparing','rejected','delayed'))
    OR (OLD.status = 'preparing' AND NEW.status IN ('ready_for_collection','out_for_delivery','delayed'))
    OR (OLD.status = 'ready_for_collection' AND NEW.status = 'completed')
    OR (OLD.status = 'ready_for_collection' AND NEW.status = 'out_for_delivery' AND NEW.fulfillment_type='delivery' AND current_setting('app.delivery_service',true)='on')
    OR (OLD.status = 'out_for_delivery' AND NEW.status = 'completed')
  ) THEN
    RAISE EXCEPTION 'Invalid order status transition from % to %', OLD.status, NEW.status;
  END IF;
  RETURN NEW;
END;
$$;

CREATE POLICY kfh_owner_delivery_notifications ON public.kfh_notifications FOR INSERT WITH CHECK(kind='order_status' AND title='Delivery update' AND EXISTS(SELECT 1 FROM public.kfh_orders o JOIN public.kfh_shops s ON s.id=o.shop_id WHERE o.id=order_id AND o.fulfillment_type='delivery' AND s.owner_subject=NULLIF(current_setting('app.current_subject',true),'') AND recipient_subject IN(o.customer_subject,s.owner_subject)));
