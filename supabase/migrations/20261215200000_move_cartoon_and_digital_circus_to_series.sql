update public.categories
set main_category = 'Séries'
where name in ('Cartoon Network', 'The Amazing Digital Circus', 'Speed Racer');

update public.product_variants v
set minimum_stock = 1
from public.products p
join public.categories c on c.id = p.category_id
where v.product_id = p.id
  and c.name in ('Cartoon Network', 'The Amazing Digital Circus', 'Speed Racer');
