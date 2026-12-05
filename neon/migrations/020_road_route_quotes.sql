-- Preserve the legacy constraint/data while introducing a canonical route method.
ALTER TABLE public.kfh_delivery_quotes RENAME COLUMN distance_method TO legacy_distance_method;
ALTER TABLE public.kfh_delivery_quotes ALTER COLUMN legacy_distance_method SET DEFAULT 'gps_straight_line_estimate';
COMMENT ON COLUMN public.kfh_delivery_quotes.legacy_distance_method IS 'Deprecated compatibility field; canonical evidence is distance_method.';
ALTER TABLE public.kfh_delivery_quotes ADD COLUMN distance_method text NOT NULL DEFAULT 'gps_straight_line_estimate' CHECK(distance_method IN ('gps_straight_line_estimate','road_route_osrm'));
ALTER TABLE public.kfh_delivery_quotes ADD COLUMN route_provider text;
CREATE TABLE public.kfh_road_route_cache (
 customer_subject text NOT NULL,
 route_key text NOT NULL CHECK(route_key ~ '^[a-f0-9]{64}$'),
 distance_m integer NOT NULL CHECK(distance_m>0),
 observed_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(customer_subject,route_key)
);
ALTER TABLE public.kfh_road_route_cache ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kfh_road_route_cache FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.kfh_road_route_cache FROM PUBLIC;
CREATE POLICY kfh_route_cache_customer ON public.kfh_road_route_cache FOR ALL USING(customer_subject=NULLIF(current_setting('app.current_subject',true),'')) WITH CHECK(customer_subject=NULLIF(current_setting('app.current_subject',true),''));
CREATE TABLE public.kfh_route_provider_state (provider text PRIMARY KEY CHECK(provider='osrm-public-staging'),last_request_at timestamptz NOT NULL);
INSERT INTO public.kfh_route_provider_state(provider,last_request_at) VALUES('osrm-public-staging','2000-01-01T00:00:00Z');
ALTER TABLE public.kfh_route_provider_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kfh_route_provider_state FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.kfh_route_provider_state FROM PUBLIC;
CREATE POLICY kfh_route_rate_customer ON public.kfh_route_provider_state FOR ALL USING(NULLIF(current_setting('app.current_subject',true),'') IS NOT NULL) WITH CHECK(provider='osrm-public-staging');
DO $$ BEGIN IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='kfh_worker') THEN
 GRANT SELECT,INSERT,UPDATE ON public.kfh_road_route_cache TO kfh_worker;
 GRANT SELECT,UPDATE ON public.kfh_route_provider_state TO kfh_worker;
END IF; END $$;
