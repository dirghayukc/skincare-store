alter table products
  add column if not exists subtitle text,
  add column if not exists vendor text,
  add column if not exists product_type text,
  add column if not exists seo_title text,
  add column if not exists seo_description text,
  add column if not exists search_tags text[] not null default '{}';

alter table product_variants
  add column if not exists barcode text,
  add column if not exists weight numeric(10,3),
  add column if not exists weight_unit text not null default 'g';
