-- Isolated Kasii QA. A trusted remote acknowledgement is recorded before rejection.
CREATE TABLE public.kfh_delivery_cancellations (
 order_id uuid PRIMARY KEY REFERENCES public.kfh_orders(id),
 job_id uuid,
 confirmed_by text NOT NULL,
 confirmed_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.kfh_delivery_cancellations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kfh_delivery_cancellations FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.kfh_delivery_cancellations FROM PUBLIC;
CREATE POLICY kfh_cancellation_owner_read ON public.kfh_delivery_cancellations FOR SELECT USING(EXISTS(SELECT 1 FROM public.kfh_orders o JOIN public.kfh_shops s ON s.id=o.shop_id WHERE o.id=order_id AND s.owner_subject=NULLIF(current_setting('app.current_subject',true),'')));
CREATE POLICY kfh_cancellation_owner_insert ON public.kfh_delivery_cancellations FOR INSERT WITH CHECK(confirmed_by=NULLIF(current_setting('app.current_subject',true),'') AND EXISTS(SELECT 1 FROM public.kfh_orders o JOIN public.kfh_shops s ON s.id=o.shop_id WHERE o.id=order_id AND s.owner_subject=confirmed_by AND o.fulfillment_type='delivery' AND o.checkout_quote_id IS NOT NULL AND o.status IN ('pending','accepted','preparing','delayed','ready_for_collection')));
CREATE FUNCTION public.kfh_stop_cancelled_dispatch() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 UPDATE public.kfh_delivery_queue SET state='blocked',last_error_code='courier_cancellation_confirmed',lease_token=NULL,lease_until=NULL WHERE order_id=NEW.order_id;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.kfh_stop_cancelled_dispatch() FROM PUBLIC;
CREATE TRIGGER kfh_stop_cancelled_dispatch AFTER INSERT ON public.kfh_delivery_cancellations FOR EACH ROW EXECUTE FUNCTION public.kfh_stop_cancelled_dispatch();
CREATE TRIGGER kfh_audit_cancellation AFTER INSERT ON public.kfh_delivery_cancellations FOR EACH ROW EXECUTE FUNCTION public.kfh_audit_change();
CREATE OR REPLACE FUNCTION public.kfh_guard_queued_rejection() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.status='rejected' AND OLD.status IS DISTINCT FROM NEW.status AND EXISTS(SELECT 1 FROM public.kfh_delivery_queue q WHERE q.order_id=NEW.id)
 AND NOT EXISTS(SELECT 1 FROM public.kfh_delivery_cancellations c WHERE c.order_id=NEW.id) THEN
  RAISE EXCEPTION 'Queued delivery requires confirmed courier cancellation before restaurant rejection';
 END IF;
 RETURN NEW;
END $$;
DO $$ BEGIN IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='kfh_worker') THEN GRANT SELECT,INSERT ON public.kfh_delivery_cancellations TO kfh_worker; END IF; END $$;

CREATE OR REPLACE FUNCTION kfh_validate_order_status_transition()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN RETURN NEW; END IF;
  IF NEW.fulfillment_type='delivery' AND NEW.status='rejected' AND OLD.status IN ('pending','accepted','preparing','delayed','ready_for_collection') AND EXISTS(SELECT 1 FROM public.kfh_delivery_cancellations c WHERE c.order_id=NEW.id) THEN RETURN NEW; END IF;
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
