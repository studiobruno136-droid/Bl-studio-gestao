create or replace function public.get_public_store_catalog()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(jsonb_agg(product_json order by product_name), '[]'::jsonb)
  from (
    select
      p.name as product_name,
      jsonb_build_object(
        'id', p.id,
        'name', p.name,
        'description', p.description,
        'category', c.name,
        'image_url', (
          select pi.image_url
          from public.product_images pi
          join public.product_variants iv on iv.id = pi.variant_id
          where iv.product_id = p.id
            and iv.publication_status = 'published'
          order by
            case when iv.stock_quantity > 0 then 0 else 1 end,
            pi.display_order asc,
            pi.created_at asc
          limit 1
        ),
        'variants', coalesce((
          select jsonb_agg(
            jsonb_build_object(
              'id', v.id,
              'size', v.size,
              'finish', v.finish,
              'style', v.style,
              'price', v.retail_price,
              'stock', greatest(v.stock_quantity, 0),
              'available', v.stock_quantity > 0,
              'image_url', (
                select pi.image_url
                from public.product_images pi
                where pi.variant_id = v.id
                order by pi.display_order asc, pi.created_at asc
                limit 1
              ),
              'images', coalesce((
                select jsonb_agg(
                  jsonb_build_object('id', pi.id, 'url', pi.image_url)
                  order by pi.display_order asc, pi.created_at asc
                )
                from public.product_images pi
                where pi.variant_id = v.id
              ), '[]'::jsonb)
            )
            order by v.created_at asc
          )
          from public.product_variants v
          where v.product_id = p.id
            and v.publication_status = 'published'
            and v.retail_price > 0
        ), '[]'::jsonb),
        'from_price', (
          select min(v.retail_price)
          from public.product_variants v
          where v.product_id = p.id
            and v.publication_status = 'published'
            and v.retail_price > 0
        )
      ) as product_json
    from public.products p
    left join public.categories c on c.id = p.category_id
    where p.user_id = (
        select cs.user_id
        from public.company_settings cs
        order by cs.created_at asc
        limit 1
      )
      and exists (
        select 1
        from public.product_variants v
        where v.product_id = p.id
          and v.publication_status = 'published'
          and v.retail_price > 0
      )
  ) catalog;
$$;

revoke all on function public.get_public_store_catalog() from public;
grant execute on function public.get_public_store_catalog() to anon, authenticated;
