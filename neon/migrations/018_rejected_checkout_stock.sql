-- Isolated Kasii QA. Return only stock actually reserved by authoritative checkout.
-- Rejected is terminal under the status guard, so the transition can release once only.
CREATE FUNCTION public.kfh_release_rejected_checkout_stock() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.checkout_quote_id IS NOT NULL AND NEW.status='rejected' AND OLD.status IS DISTINCT FROM NEW.status THEN
  UPDATE public.kfh_menu_items m SET stock_quantity=m.stock_quantity+reserved.quantity
  FROM (SELECT menu_item_id,sum(quantity)::integer AS quantity FROM public.kfh_order_items WHERE order_id=NEW.id GROUP BY menu_item_id) reserved
  WHERE m.id=reserved.menu_item_id AND m.shop_id=NEW.shop_id AND m.stock_quantity IS NOT NULL;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER kfh_release_rejected_checkout_stock AFTER UPDATE OF status ON public.kfh_orders FOR EACH ROW EXECUTE FUNCTION public.kfh_release_rejected_checkout_stock();
