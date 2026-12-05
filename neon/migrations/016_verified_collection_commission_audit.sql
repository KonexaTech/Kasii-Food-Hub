-- Dedicated Kasii QA only. Preserve the historical R0.50 ledger and all existing rows.
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid='public.kfh_orders'::regclass AND tgname='kfh_commission_on_order' AND tgenabled<>'D') THEN
  RAISE EXCEPTION 'Historical commission trigger must already be paused before enabling the R3 ledger';
 END IF;
END $$;
CREATE TABLE public.kfh_collection_verifications (
 order_id uuid PRIMARY KEY REFERENCES public.kfh_orders(id),
 pin_digest text NOT NULL CHECK(pin_digest ~ '^[a-f0-9]{64}$'),
 encrypted_pin text NOT NULL,
 iv text NOT NULL,
 expires_at timestamptz NOT NULL,
 attempts integer NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 5),
 used_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.kfh_collection_verifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kfh_collection_verifications FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.kfh_collection_verifications FROM PUBLIC;
CREATE POLICY kfh_collection_participant_read ON public.kfh_collection_verifications FOR SELECT USING(EXISTS(
 SELECT 1 FROM public.kfh_orders o JOIN public.kfh_shops s ON s.id=o.shop_id WHERE o.id=order_id
 AND (o.customer_subject=NULLIF(current_setting('app.current_subject',true),'') OR s.owner_subject=NULLIF(current_setting('app.current_subject',true),''))
));
CREATE POLICY kfh_collection_customer_insert ON public.kfh_collection_verifications FOR INSERT WITH CHECK(EXISTS(
 SELECT 1 FROM public.kfh_orders o WHERE o.id=order_id AND o.customer_subject=NULLIF(current_setting('app.current_subject',true),'') AND o.fulfillment_type='pickup' AND o.status='ready_for_collection'
));
CREATE POLICY kfh_collection_participant_update ON public.kfh_collection_verifications FOR UPDATE USING(EXISTS(
 SELECT 1 FROM public.kfh_orders o JOIN public.kfh_shops s ON s.id=o.shop_id WHERE o.id=order_id
 AND (o.customer_subject=NULLIF(current_setting('app.current_subject',true),'') OR s.owner_subject=NULLIF(current_setting('app.current_subject',true),''))
));
CREATE TABLE public.kfh_commissions_v2 (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 order_id uuid NOT NULL UNIQUE REFERENCES public.kfh_orders(id),
 shop_id uuid NOT NULL REFERENCES public.kfh_shops(id),
 amount_cents integer NOT NULL DEFAULT 300 CHECK(amount_cents=300),
 created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.kfh_commissions_v2 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.kfh_commissions_v2 FROM PUBLIC;
CREATE POLICY kfh_r3_ledger_read ON public.kfh_commissions_v2 FOR SELECT USING(
 EXISTS(SELECT 1 FROM public.kfh_admins a WHERE a.subject=NULLIF(current_setting('app.current_subject',true),'')) OR
 EXISTS(SELECT 1 FROM public.kfh_shops s WHERE s.id=shop_id AND s.owner_subject=NULLIF(current_setting('app.current_subject',true),''))
);
CREATE FUNCTION public.kfh_post_verified_r3_commission() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 IF NEW.status='completed' AND NEW.test_order=false AND NEW.completion_verified=true AND NEW.commission_eligible=true THEN
  INSERT INTO public.kfh_commissions_v2(order_id,shop_id,amount_cents) VALUES(NEW.id,NEW.shop_id,300) ON CONFLICT(order_id) DO NOTHING;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.kfh_post_verified_r3_commission() FROM PUBLIC;
CREATE TRIGGER kfh_verified_r3_commission AFTER INSERT OR UPDATE OF status,completion_verified,commission_eligible ON public.kfh_orders FOR EACH ROW EXECUTE FUNCTION public.kfh_post_verified_r3_commission();
CREATE FUNCTION public.kfh_preserve_verified_financial_facts() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.status='completed' AND ROW(NEW.completion_verified,NEW.commission_eligible,NEW.subtotal_cents,NEW.delivery_cents,NEW.total_cents,NEW.fulfillment_type,NEW.customer_subject)
 IS DISTINCT FROM ROW(OLD.completion_verified,OLD.commission_eligible,OLD.subtotal_cents,OLD.delivery_cents,OLD.total_cents,OLD.fulfillment_type,OLD.customer_subject) THEN
  RAISE EXCEPTION 'Completed financial facts are immutable';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER kfh_preserve_verified_facts BEFORE UPDATE ON public.kfh_orders FOR EACH ROW EXECUTE FUNCTION public.kfh_preserve_verified_financial_facts();
CREATE OR REPLACE VIEW public.kfh_beta_commission_report WITH(security_invoker=true) AS
 SELECT c.shop_id,count(*)::integer AS completed_eligible_orders,sum(c.amount_cents)::bigint AS commission_cents
 FROM public.kfh_commissions_v2 c JOIN public.kfh_orders o ON o.id=c.order_id
 WHERE o.status='completed' AND o.test_order=false AND o.completion_verified=true AND o.commission_eligible=true GROUP BY c.shop_id;
CREATE TABLE public.kfh_audit_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 entity_type text NOT NULL,
 entity_id text NOT NULL,
 action text NOT NULL,
 actor_subject text NOT NULL,
 details jsonb NOT NULL CHECK(jsonb_typeof(details)='object'),
 created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.kfh_audit_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.kfh_audit_events FROM PUBLIC;
CREATE POLICY kfh_audit_admin_read ON public.kfh_audit_events FOR SELECT USING(EXISTS(SELECT 1 FROM public.kfh_admins a WHERE a.subject=NULLIF(current_setting('app.current_subject',true),'')));
CREATE INDEX kfh_audit_recent ON public.kfh_audit_events(created_at DESC);
CREATE FUNCTION public.kfh_audit_change() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE current_data jsonb; prior_data jsonb; changed jsonb; actor text;
BEGIN
 current_data:=to_jsonb(NEW);prior_data:=CASE WHEN TG_OP='INSERT' THEN '{}'::jsonb ELSE to_jsonb(OLD) END;
 SELECT COALESCE(jsonb_agg(key ORDER BY key),'[]'::jsonb) INTO changed FROM jsonb_object_keys(current_data) key WHERE (current_data->key) IS DISTINCT FROM (prior_data->key);
 actor:=COALESCE(NULLIF(current_setting('app.current_subject',true),''),'database:'||session_user);
 INSERT INTO public.kfh_audit_events(entity_type,entity_id,action,actor_subject,details)
 VALUES(TG_TABLE_NAME,COALESCE(current_data->>'id',current_data->>'order_id',current_data->>'subject'),TG_OP,actor,jsonb_build_object('changed_fields',changed));
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.kfh_audit_change() FROM PUBLIC;
CREATE TRIGGER kfh_audit_order AFTER INSERT OR UPDATE ON public.kfh_orders FOR EACH ROW EXECUTE FUNCTION public.kfh_audit_change();
CREATE TRIGGER kfh_audit_shop AFTER INSERT OR UPDATE ON public.kfh_shops FOR EACH ROW EXECUTE FUNCTION public.kfh_audit_change();
CREATE TRIGGER kfh_audit_menu AFTER INSERT OR UPDATE ON public.kfh_menu_items FOR EACH ROW EXECUTE FUNCTION public.kfh_audit_change();
CREATE TRIGGER kfh_audit_application AFTER INSERT OR UPDATE ON public.kfh_shop_applications FOR EACH ROW EXECUTE FUNCTION public.kfh_audit_change();
CREATE TRIGGER kfh_audit_admin AFTER INSERT OR UPDATE ON public.kfh_admins FOR EACH ROW EXECUTE FUNCTION public.kfh_audit_change();
CREATE TRIGGER kfh_audit_collection AFTER INSERT OR UPDATE ON public.kfh_collection_verifications FOR EACH ROW EXECUTE FUNCTION public.kfh_audit_change();
CREATE TRIGGER kfh_audit_commission AFTER INSERT ON public.kfh_commissions_v2 FOR EACH ROW EXECUTE FUNCTION public.kfh_audit_change();
CREATE FUNCTION public.kfh_preserve_append_only() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Ledger and audit records are append-only'; END $$;
CREATE TRIGGER kfh_preserve_r3_ledger BEFORE UPDATE OR DELETE ON public.kfh_commissions_v2 FOR EACH ROW EXECUTE FUNCTION public.kfh_preserve_append_only();
CREATE TRIGGER kfh_preserve_audit BEFORE UPDATE OR DELETE ON public.kfh_audit_events FOR EACH ROW EXECUTE FUNCTION public.kfh_preserve_append_only();
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='kfh_worker') THEN
  GRANT SELECT,INSERT,UPDATE ON public.kfh_collection_verifications TO kfh_worker;
  GRANT SELECT ON public.kfh_commissions_v2,public.kfh_audit_events TO kfh_worker;
  REVOKE INSERT,UPDATE,DELETE ON public.kfh_commissions_v2,public.kfh_audit_events FROM kfh_worker;
 END IF;
END $$;
