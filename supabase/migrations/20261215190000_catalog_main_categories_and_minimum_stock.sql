-- Organização dos temas por categoria principal e estoque mínimo por macro categoria.
alter table public.categories
  add column if not exists main_category text;

update public.categories
set main_category = case name
  when 'AC/DC' then 'Bandas'
  when 'DIO' then 'Bandas'
  when 'Guns N’ Roses' then 'Bandas'
  when 'Motörhead' then 'Bandas'
  when 'Slayer' then 'Bandas'
  when 'Stray Kids' then 'Bandas'
  when 'DC' then 'HQs'
  when 'Marvel' then 'HQs'
  when 'Arcane' then 'Séries'
  when 'Avatar: A Lenda de Aang' then 'Séries'
  when 'Invencível' then 'Séries'
  when 'Ordem Paranormal' then 'Séries'
  when 'The Walking Dead' then 'Séries'
  when 'TMNT' then 'Séries'
  when 'Hazbin Hotel' then 'Séries'
  when 'Helluva Boss' then 'Séries'
  when 'Stranger Things' then 'Séries'
  when 'Transformers' then 'Filmes'
  when 'Star Wars' then 'Filmes'
  when 'KPop Demon Hunters' then 'Filmes'
  when 'Harry Potter' then 'Filmes'
  when 'It: A Coisa' then 'Filmes'
  when 'Sexta-feira 13' then 'Filmes'
  when 'Cyberpunk' then 'Games'
  when 'Pokémon' then 'Games'
  when 'Assassin''s Creed' then 'Games'
  when 'Call of Duty' then 'Games'
  when 'Dark Souls' then 'Games'
  when 'Days Gone' then 'Games'
  when 'Dead by Daylight' then 'Games'
  when 'Five Nights at Freddy''s' then 'Games'
  when 'Fortnite' then 'Games'
  when 'Genshin Impact' then 'Games'
  when 'Hollow Knight' then 'Games'
  when 'Minecraft' then 'Games'
  when 'Mortal Kombat' then 'Games'
  when 'Nintendo' then 'Games'
  when 'PlayStation' then 'Games'
  when 'PlayStation 2' then 'Games'
  when 'Pragmata' then 'Games'
  when 'Rockstar' then 'Games'
  when 'Sega' then 'Games'
  when 'Souls' then 'Games'
  when 'Street Fighter' then 'Games'
  when 'Valorant' then 'Games'
  when 'Warhammer 40,000' then 'Games'
  when 'Xbox' then 'Games'
  when 'Hot Wheels' then 'Coleções'
  when 'Ayrton Senna' then 'Esportes'
  when 'Cartoon Network' then 'Desenhos'
  when 'The Amazing Digital Circus' then 'Desenhos'
  when 'Speed Racer' then 'Desenhos'
  when 'Attack on Titan' then 'Animes'
  when 'Baki' then 'Animes'
  when 'Bakugan' then 'Animes'
  when 'Bleach' then 'Animes'
  when 'Blue Lock' then 'Animes'
  when 'Cavaleiros do Zodíaco' then 'Animes'
  when 'Chainsaw Man' then 'Animes'
  when 'Cowboy Bebop' then 'Animes'
  when 'Dandadan' then 'Animes'
  when 'Death Note' then 'Animes'
  when 'Demon Slayer' then 'Animes'
  when 'Diário de uma Apotecária' then 'Animes'
  when 'Dr. Stone' then 'Animes'
  when 'Dragon Ball' then 'Animes'
  when 'Dungeon Meshi' then 'Animes'
  when 'Evangelion' then 'Animes'
  when 'Frieren' then 'Animes'
  when 'Fullmetal Alchemist' then 'Animes'
  when 'Gachiakuta' then 'Animes'
  when 'Gundam' then 'Animes'
  when 'Hunter x Hunter' then 'Animes'
  when 'JoJo''s Bizarre Adventure' then 'Animes'
  when 'Jujutsu Kaisen' then 'Animes'
  when 'My Hero Academia' then 'Animes'
  when 'Naruto' then 'Animes'
  when 'One Piece' then 'Animes'
  when 'Overlord' then 'Animes'
  when 'Sakura Card Captors' then 'Animes'
  when 'Solo Leveling' then 'Animes'
  when 'Spy x Family' then 'Animes'
  when 'Tensei Shitara Slime Datta Ken' then 'Animes'
  when 'Tokyo Ghoul' then 'Animes'
  when 'Tokyo Revengers' then 'Animes'
  when 'Yu-Gi-Oh!' then 'Animes'
  else 'Outros'
end
where main_category is null;

alter table public.categories
  alter column main_category set default 'Outros';
alter table public.categories
  alter column main_category set not null;
alter table public.categories
  drop constraint if exists categories_main_category_check;
alter table public.categories
  add constraint categories_main_category_check
  check (main_category in ('Animes','Games','Bandas','HQs','Filmes','Séries','Desenhos','Esportes','Coleções','Outros'));

update public.product_variants v
set minimum_stock = case when c.main_category = 'Animes' then 2 else 1 end
from public.products p
join public.categories c on c.id = p.category_id
where v.product_id = p.id;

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
        'main_category', c.main_category,
        'image_url', (
          select pi.image_url
          from public.product_images pi
          join public.product_variants iv on iv.id = pi.variant_id
          where iv.product_id = p.id
            and iv.publication_status = 'published'
          order by case when iv.stock_quantity > 0 then 0 else 1 end,
            pi.display_order asc, pi.created_at asc
          limit 1
        ),
        'variants', coalesce((
          select jsonb_agg(
            jsonb_build_object(
              'id', v.id, 'size', v.size, 'finish', v.finish, 'style', v.style,
              'price', v.retail_price, 'stock', greatest(v.stock_quantity, 0),
              'available', v.stock_quantity > 0,
              'image_url', (
                select pi.image_url from public.product_images pi
                where pi.variant_id = v.id
                order by pi.display_order asc, pi.created_at asc limit 1
              ),
              'images', coalesce((
                select jsonb_agg(jsonb_build_object('id', pi.id, 'url', pi.image_url)
                  order by pi.display_order asc, pi.created_at asc)
                from public.product_images pi where pi.variant_id = v.id
              ), '[]'::jsonb)
            ) order by v.created_at asc
          )
          from public.product_variants v
          where v.product_id = p.id
            and v.publication_status = 'published'
            and v.retail_price > 0
        ), '[]'::jsonb),
        'from_price', (
          select min(v.retail_price) from public.product_variants v
          where v.product_id = p.id
            and v.publication_status = 'published'
            and v.retail_price > 0
        )
      ) as product_json
    from public.products p
    left join public.categories c on c.id = p.category_id
    where p.user_id = (
      select cs.user_id from public.company_settings cs
      order by cs.created_at asc limit 1
    )
    and exists (
      select 1 from public.product_variants v
      where v.product_id = p.id
        and v.publication_status = 'published'
        and v.retail_price > 0
    )
  ) catalog;
$$;

revoke all on function public.get_public_store_catalog() from public;
grant execute on function public.get_public_store_catalog() to anon, authenticated;
