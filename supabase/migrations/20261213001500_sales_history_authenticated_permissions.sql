-- Grant the minimum table privileges required by the authenticated sales-history workflows.
-- Row ownership remains enforced by the existing RLS policies on both tables.

grant select, insert on table public.sales_activity_log to authenticated;
grant update on table public.sale_payments to authenticated;
