update public.categories set main_category = 'Animes' where name = 'Sense Life';
update public.categories set main_category = 'Séries' where name = 'Hot Wheels';

update public.product_variants v
set minimum_stock = case when c.main_category = 'Animes' then 2 else 1 end
from public.products p
join public.categories c on c.id = p.category_id
where v.product_id = p.id
  and c.name in ('Sense Life', 'Hot Wheels');
