-- Allocate equipment depreciation monthly across all units actually produced
-- by that equipment in the current month. This avoids assuming daily runtime
-- or lifetime print volume. When no units have been logged in the month,
-- the ITP flags depreciation as pending rather than inventing a per-unit cost.
-- Existing explicit per-unit depreciation and hourly-life fallback are preserved.
-- Maintenance remains separately included from itp_equipment_items.

CREATE OR REPLACE VIEW public.itp_variant_cost_calculation AS
 WITH material_totals AS (
         SELECT mi.user_id,
            mi.itp_profile_id,
            sum(
                CASE
                    WHEN ((rm.package_price IS NOT NULL) AND (rm.package_quantity > (0)::numeric)) THEN ((mi.quantity_required * rm.package_price) / rm.package_quantity)
                    ELSE (0)::numeric
                END) AS material_cost,
            count(*) FILTER (WHERE ((rm.package_price IS NULL) OR (rm.package_quantity IS NULL) OR (rm.package_quantity <= (0)::numeric))) AS missing_material_count
           FROM (itp_material_items mi
             JOIN raw_materials rm ON (((rm.id = mi.raw_material_id) AND (rm.user_id = mi.user_id))))
          GROUP BY mi.user_id, mi.itp_profile_id
        ), additional_totals AS (
         SELECT ci.user_id,
            ci.itp_profile_id,
            sum(
                CASE
                    WHEN (ci.cost_type = 'labor'::text) THEN (0)::numeric
                    WHEN (ci.is_configured AND (ci.calculation_method = 'per_unit'::text) AND (ci.quantity > (0)::numeric)) THEN (ci.quantity * ci.unit_cost)
                    WHEN (ci.is_configured AND (ci.calculation_method = 'per_hour'::text) AND (ci.hourly_rate IS NOT NULL)) THEN ((ci.duration_minutes / (60)::numeric) * ci.hourly_rate)
                    ELSE (0)::numeric
                END) AS additional_cost,
            count(*) FILTER (WHERE ((ci.cost_type <> 'labor'::text) AND ((NOT ci.is_configured) OR ((ci.calculation_method = 'per_unit'::text) AND (ci.quantity <= (0)::numeric)) OR ((ci.calculation_method = 'per_hour'::text) AND (ci.hourly_rate IS NULL))))) AS missing_additional_cost_count
           FROM itp_cost_items ci
          GROUP BY ci.user_id, ci.itp_profile_id
        ), equipment_monthly_production AS (
         SELECT l.user_id,
            l.equipment_id,
            sum(l.quantity_delta) AS units_produced
           FROM itp_equipment_usage_logs l
          WHERE ((l.created_at >= date_trunc('month'::text, now())) AND (l.created_at < (date_trunc('month'::text, now()) + '1 mon'::interval)))
          GROUP BY l.user_id, l.equipment_id
        ), equipment_monthly_production AS (
         SELECT l.user_id, l.equipment_id, sum(l.quantity_delta) AS units_produced
         FROM itp_equipment_usage_logs l
         WHERE l.created_at >= date_trunc('month', now())
           AND l.created_at < date_trunc('month', now()) + interval '1 month'
         GROUP BY l.user_id, l.equipment_id
        ), equipment_totals AS (
         SELECT ei.user_id, ei.itp_profile_id,
            sum(CASE
              WHEN ei.include_energy AND ei.usage_minutes > 0 AND e.power_watts IS NOT NULL AND s.electricity_rate_per_kwh IS NOT NULL
              THEN (e.power_watts / 1000::numeric) * (ei.usage_minutes / 60::numeric) * s.electricity_rate_per_kwh
              ELSE 0::numeric END) AS energy_cost,
            sum(CASE WHEN ei.include_maintenance THEN ei.maintenance_cost ELSE 0::numeric END) AS maintenance_cost,
            sum(CASE
              WHEN ei.include_depreciation AND ei.depreciation_cost > 0 THEN ei.depreciation_cost
              WHEN ei.include_depreciation AND e.acquisition_cost > 0 AND e.useful_life_years > 0 AND COALESCE(emp.units_produced,0) > 0
              THEN (e.acquisition_cost / (e.useful_life_years * 12)) / emp.units_produced
              WHEN ei.include_depreciation AND ei.usage_minutes > 0 AND e.acquisition_cost IS NOT NULL AND e.useful_life_hours > 0
              THEN (e.acquisition_cost / e.useful_life_hours) * (ei.usage_minutes / 60::numeric)
              ELSE 0::numeric END) AS depreciation_cost,
            count(*) FILTER (WHERE
              ei.usage_minutes > 0 AND (
                (ei.include_energy AND (e.power_watts IS NULL OR s.electricity_rate_per_kwh IS NULL))
                OR
                (ei.include_depreciation AND ei.depreciation_cost = 0 AND (
                  e.acquisition_cost IS NULL OR e.acquisition_cost <= 0
                  OR ((COALESCE(e.useful_life_years,0) <= 0 AND COALESCE(e.useful_life_hours,0) <= 0))
                  OR (e.useful_life_years > 0 AND COALESCE(emp.units_produced,0) <= 0)
                ))
              )
            ) AS missing_equipment_data_count
         FROM itp_equipment_items ei
         JOIN itp_equipment e ON e.id=ei.equipment_id AND e.user_id=ei.user_id
         LEFT JOIN itp_settings s ON s.user_id=ei.user_id
         LEFT JOIN equipment_monthly_production emp ON emp.user_id=ei.user_id AND emp.equipment_id=ei.equipment_id
         WHERE e.is_operational=true AND e.include_in_itp=true
         GROUP BY ei.user_id, ei.itp_profile_id
        ), base_costs AS (
         SELECT pv.id AS variant_id,
            pv.user_id,
            pv.product_id,
            pv.sku,
            pv.size,
            pv.finish,
            p.id AS itp_profile_id,
            p.name AS itp_name,
            p.product_type,
            p.production_time_minutes,
            p.production_batch_quantity,
            (p.production_time_minutes / p.production_batch_quantity) AS production_time_per_unit_minutes,
            COALESCE(s.hourly_labor_rate, (0)::numeric) AS hourly_labor_rate,
            (((p.production_time_minutes / p.production_batch_quantity) / (60)::numeric) * COALESCE(s.hourly_labor_rate, (0)::numeric)) AS labor_cost,
            COALESCE(mt.material_cost, (0)::numeric) AS material_cost,
            COALESCE(at_1.additional_cost, (0)::numeric) AS additional_cost,
            ((COALESCE(et.energy_cost, (0)::numeric) + COALESCE(et.maintenance_cost, (0)::numeric)) + COALESCE(et.depreciation_cost, (0)::numeric)) AS equipment_cost,
            (((((COALESCE(mt.material_cost, (0)::numeric) + (((p.production_time_minutes / p.production_batch_quantity) / (60)::numeric) * COALESCE(s.hourly_labor_rate, (0)::numeric))) + COALESCE(at_1.additional_cost, (0)::numeric)) + COALESCE(et.energy_cost, (0)::numeric)) + COALESCE(et.maintenance_cost, (0)::numeric)) + COALESCE(et.depreciation_cost, (0)::numeric)) AS total_unit_cost,
            COALESCE(mt.missing_material_count, (0)::bigint) AS missing_material_count,
            COALESCE(et.missing_equipment_data_count, (0)::bigint) AS missing_equipment_data_count,
            ((COALESCE(mt.missing_material_count, (0)::bigint) = 0) AND (COALESCE(et.missing_equipment_data_count, (0)::bigint) = 0) AND (COALESCE(at_1.missing_additional_cost_count, (0)::bigint) = 0) AND ((p.production_time_minutes = (0)::numeric) OR (s.hourly_labor_rate IS NOT NULL))) AS is_cost_complete,
            p.min_margin
           FROM (((((product_variants pv
             JOIN itp_profiles p ON (((p.id = pv.itp_profile_id) AND (p.user_id = pv.user_id))))
             LEFT JOIN itp_settings s ON ((s.user_id = pv.user_id)))
             LEFT JOIN material_totals mt ON (((mt.itp_profile_id = p.id) AND (mt.user_id = p.user_id))))
             LEFT JOIN additional_totals at_1 ON (((at_1.itp_profile_id = p.id) AND (at_1.user_id = p.user_id))))
             LEFT JOIN equipment_totals et ON (((et.itp_profile_id = p.id) AND (et.user_id = p.user_id))))
        ), calculated AS (
         SELECT base_costs.variant_id,
            base_costs.user_id,
            base_costs.product_id,
            base_costs.sku,
            base_costs.size,
            base_costs.finish,
            base_costs.itp_profile_id,
            base_costs.itp_name,
            base_costs.product_type,
            base_costs.production_time_minutes,
            base_costs.production_batch_quantity,
            base_costs.production_time_per_unit_minutes,
            base_costs.hourly_labor_rate,
            base_costs.labor_cost,
            base_costs.material_cost,
            base_costs.additional_cost,
            base_costs.equipment_cost,
            base_costs.total_unit_cost,
            base_costs.missing_material_count,
            base_costs.missing_equipment_data_count,
            base_costs.is_cost_complete,
            base_costs.min_margin,
            ((base_costs.min_margin IS NOT NULL) AND (base_costs.min_margin >= (0)::numeric) AND (base_costs.min_margin < (100)::numeric)) AS is_margin_configured,
                CASE
                    WHEN ((base_costs.min_margin >= (0)::numeric) AND (base_costs.min_margin < (100)::numeric)) THEN (base_costs.total_unit_cost / ((1)::numeric - (base_costs.min_margin / (100)::numeric)))
                    ELSE NULL::numeric
                END AS suggested_sale_price,
                CASE
                    WHEN ((base_costs.min_margin >= (0)::numeric) AND (base_costs.min_margin < (100)::numeric)) THEN ((base_costs.total_unit_cost / ((1)::numeric - (base_costs.min_margin / (100)::numeric))) - base_costs.total_unit_cost)
                    ELSE NULL::numeric
                END AS profit_per_unit,
                CASE
                    WHEN ((base_costs.min_margin >= (0)::numeric) AND (base_costs.min_margin < (100)::numeric) AND (base_costs.total_unit_cost > (0)::numeric)) THEN base_costs.min_margin
                    ELSE NULL::numeric
                END AS effective_margin_percent
           FROM base_costs
        )
 SELECT calculated.variant_id,
    calculated.user_id,
    calculated.product_id,
    calculated.sku,
    calculated.size,
    calculated.finish,
    calculated.itp_profile_id,
    calculated.itp_name,
    calculated.product_type,
    calculated.production_time_minutes,
    calculated.production_batch_quantity,
    calculated.production_time_per_unit_minutes,
    calculated.hourly_labor_rate,
    calculated.labor_cost,
    calculated.material_cost,
    calculated.additional_cost,
    calculated.equipment_cost,
    calculated.total_unit_cost,
    calculated.missing_material_count,
    calculated.missing_equipment_data_count,
    calculated.is_cost_complete,
    calculated.min_margin,
    calculated.is_margin_configured,
    calculated.suggested_sale_price,
    calculated.profit_per_unit,
    calculated.effective_margin_percent,
    COALESCE(at.missing_additional_cost_count, (0)::bigint) AS missing_additional_cost_count
   FROM (calculated
     LEFT JOIN additional_totals at ON (((at.itp_profile_id = calculated.itp_profile_id) AND (at.user_id = calculated.user_id))));;
