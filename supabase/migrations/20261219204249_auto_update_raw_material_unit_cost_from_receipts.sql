-- Atualiza o custo médio da matéria-prima somente quando a compra é recebida.
-- O custo unitário é armazenado na razão package_price / package_quantity,
-- que já alimenta a ficha técnica do ITP.
CREATE OR REPLACE FUNCTION public.process_purchase_receipt()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
DECLARE
    v_item record;
    v_total_received numeric;
    v_stock_after_receipt numeric;
    v_stock_before_receipt numeric;
    v_package_quantity numeric;
    v_previous_unit_cost numeric;
    v_updated_unit_cost numeric;
BEGIN
    SELECT pi.item_type, pi.raw_material_id, pi.variant_id, pi.unit_cost,
           pi.user_id, p.purchase_number
    INTO v_item
    FROM public.purchase_items pi
    JOIN public.purchases p ON p.id = pi.purchase_id
    WHERE pi.id = NEW.purchase_item_id
      AND pi.purchase_id = NEW.purchase_id
      AND pi.user_id = NEW.user_id
    FOR UPDATE OF pi;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Item da compra não encontrado';
    END IF;

    IF v_item.item_type = 'raw_material' THEN
        INSERT INTO public.raw_material_movements (
            user_id, raw_material_id, movement_type,
            quantity, unit_cost, description, reference_id
        )
        VALUES (
            NEW.user_id, v_item.raw_material_id, 'entry',
            NEW.quantity_received, v_item.unit_cost,
            'Recebimento da compra ' || v_item.purchase_number,
            NEW.id
        );

        -- O gatilho da movimentação já atualizou stock_quantity.
        -- Recalcula o custo médio ponderado com o saldo anterior e a entrada atual.
        SELECT rm.stock_quantity, rm.package_quantity,
               CASE WHEN rm.package_quantity > 0 AND rm.package_price IS NOT NULL
                    THEN rm.package_price / rm.package_quantity
                    ELSE NULL END
        INTO v_stock_after_receipt, v_package_quantity, v_previous_unit_cost
        FROM public.raw_materials rm
        WHERE rm.id = v_item.raw_material_id
          AND rm.user_id = NEW.user_id
        FOR UPDATE;

        v_stock_before_receipt := GREATEST(
            COALESCE(v_stock_after_receipt, 0) - NEW.quantity_received, 0
        );

        IF v_stock_before_receipt > 0 AND v_previous_unit_cost IS NOT NULL THEN
            v_updated_unit_cost :=
                (v_stock_before_receipt * v_previous_unit_cost
                 + NEW.quantity_received * v_item.unit_cost)
                / NULLIF(v_stock_after_receipt, 0);
        ELSE
            v_updated_unit_cost := v_item.unit_cost;
        END IF;

        v_package_quantity := COALESCE(NULLIF(v_package_quantity, 0), 1);

        UPDATE public.raw_materials
        SET package_quantity = v_package_quantity,
            package_price = v_updated_unit_cost * v_package_quantity
        WHERE id = v_item.raw_material_id
          AND user_id = NEW.user_id;

    ELSIF v_item.item_type = 'product' THEN
        INSERT INTO public.stock_movements (
            user_id, variant_id, movement_type,
            quantity, description, reference_id
        )
        VALUES (
            NEW.user_id, v_item.variant_id, 'entry',
            NEW.quantity_received,
            'Recebimento da compra ' || v_item.purchase_number,
            NEW.id
        );
    END IF;

    SELECT COALESCE(SUM(quantity_received), 0)
    INTO v_total_received
    FROM public.purchase_receipts
    WHERE purchase_item_id = NEW.purchase_item_id;

    UPDATE public.purchase_items
    SET received_quantity = v_total_received
    WHERE id = NEW.purchase_item_id
      AND user_id = NEW.user_id;

    UPDATE public.purchases
    SET status = CASE
        WHEN EXISTS (
            SELECT 1 FROM public.purchase_items
            WHERE purchase_id = NEW.purchase_id
              AND received_quantity < quantity
        ) THEN 'partially_received'
        ELSE 'completed'
    END
    WHERE id = NEW.purchase_id
      AND user_id = NEW.user_id
      AND status <> 'cancelled';

    RETURN NEW;
END;
$function$;
