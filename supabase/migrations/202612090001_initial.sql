-- Nunchakus v1. Execute once in the SQL Editor of your own Supabase project.
-- Tables are separated by business entity; the original document is retained in
-- data, and indexed/validated business columns are generated from that document.
begin;
create table public.nk_workspaces (
 owner_id uuid primary key references auth.users(id) on delete cascade,
 revision bigint not null default 0,
 meta jsonb not null default '{}',
 updated_at timestamptz not null default now()
);
create table public.nk_materials (
 owner_id uuid not null references auth.users(id) on delete cascade,
 id text not null, data jsonb not null,
 name text generated always as (data->>'name') stored not null,
 unit text generated always as (data->>'unit') stored not null,
 pack_price numeric generated always as ((data->>'pack_price')::numeric) stored not null check(pack_price>=0),
 pack_qty numeric generated always as ((data->>'pack_qty')::numeric) stored not null check(pack_qty>0),
 opening_qty numeric generated always as ((data->>'opening_qty')::numeric) stored not null check(opening_qty>=0),
 loss_pct numeric generated always as ((data->>'loss_pct')::numeric) stored not null check(loss_pct between 0 and 100),
 primary key(owner_id,id), check(id=data->>'id')
);
create table public.nk_products (
 owner_id uuid not null references auth.users(id) on delete cascade,
 id text not null, data jsonb not null,
 name text generated always as (data->>'name') stored not null,
 price numeric generated always as ((data->>'price')::numeric) stored not null check(price>=0),
 service_cost numeric generated always as ((data->>'service_cost')::numeric) stored not null check(service_cost>=0),
 opening_qty numeric generated always as ((data->>'opening_qty')::numeric) stored not null check(opening_qty>=0 and opening_qty=trunc(opening_qty)),
 primary key(owner_id,id), check(id=data->>'id')
);
create table public.nk_recipes (
 owner_id uuid not null references auth.users(id) on delete cascade,
 id text not null, data jsonb not null,
 product_id text generated always as (data->>'product_id') stored not null,
 material_id text generated always as (data->>'material_id') stored not null,
 qty numeric generated always as ((data->>'qty')::numeric) stored not null check(qty>0),
 primary key(owner_id,id), unique(owner_id,product_id,material_id),
 foreign key(owner_id,product_id) references public.nk_products(owner_id,id) deferrable initially deferred,
 foreign key(owner_id,material_id) references public.nk_materials(owner_id,id) deferrable initially deferred,
 check(id=data->>'id')
);
create table public.nk_sales (
 owner_id uuid not null references auth.users(id) on delete cascade,
 id text not null, data jsonb not null,
 date date generated always as (make_date((substring(data->>'date',1,4))::int,(substring(data->>'date',6,2))::int,(substring(data->>'date',9,2))::int)) stored not null,
 product_id text generated always as (data->>'product_id') stored not null,
 qty numeric generated always as ((data->>'qty')::numeric) stored not null check(qty>0 and qty=trunc(qty)),
 revenue numeric generated always as ((data->>'revenue')::numeric) stored not null check(revenue>=0),
 kind text generated always as (data->>'kind') stored not null check(kind in ('sale','sample','gift','review')),
 primary key(owner_id,id),
 foreign key(owner_id,product_id) references public.nk_products(owner_id,id) deferrable initially deferred,
 check(id=data->>'id'), check(coalesce((data->>'fees')::numeric,0)>=0),check(coalesce((data->>'shipping')::numeric,0)>=0)
);
create index nk_sales_date_idx on public.nk_sales(owner_id,date);
create table public.nk_expenses (
 owner_id uuid not null references auth.users(id) on delete cascade,
 id text not null, data jsonb not null,
 amount numeric generated always as ((data->>'amount')::numeric) stored not null check(amount>0),
 primary key(owner_id,id), check(id=data->>'id')
);
create table public.nk_leads (
 owner_id uuid not null references auth.users(id) on delete cascade,
 id text not null, data jsonb not null,
 name text generated always as (data->>'name') stored not null,
 city text generated always as (data->>'city') stored,
 stage text generated always as (data->>'stage') stored not null check(stage in ('novo','contato','negociacao','cliente','descartado')),
 primary key(owner_id,id), check(id=data->>'id')
);
create index nk_leads_stage_idx on public.nk_leads(owner_id,stage);
create table public.nk_movements (
 owner_id uuid not null references auth.users(id) on delete cascade,
 id text not null, data jsonb not null,
 item_type text generated always as (data->>'item_type') stored not null check(item_type in ('material','product')),
 item_id text generated always as (data->>'item_id') stored not null,
 qty numeric generated always as ((data->>'qty')::numeric) stored not null check(qty<>0),
 reference text generated always as (data->>'reference') stored not null,
 primary key(owner_id,id), check(id=data->>'id'),check(item_type<>'product' or qty=trunc(qty))
);
create index nk_movements_item_idx on public.nk_movements(owner_id,item_type,item_id);
create table public.nk_orders (
 owner_id uuid not null references auth.users(id) on delete cascade,
 id text not null, data jsonb not null,
 status text generated always as (data->>'status') stored not null check(status in ('planned','completed')),
 primary key(owner_id,id),check(id=data->>'id'),check(jsonb_typeof(data->'lines')='array')
);
-- No client writes directly to tables: one transactional, revision-checked RPC
-- saves all related changes. RLS also protects direct reads per owner.
do $$ declare t text; begin
 foreach t in array array['nk_workspaces','nk_materials','nk_products','nk_recipes','nk_sales','nk_expenses','nk_leads','nk_movements','nk_orders'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public, anon, authenticated',t);
  execute format('grant select on public.%I to authenticated',t);
  execute format('create policy own_rows on public.%I for select to authenticated using (owner_id = (select auth.uid()))',t);
 end loop;
end $$;
create function public.nk_load() returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); r bigint; m jsonb; s jsonb; t text; k text; a jsonb;
begin
 if u is null then raise exception 'AUTH_REQUIRED'; end if;
 select revision,meta into r,m from public.nk_workspaces where owner_id=u;
 if not found then return jsonb_build_object('revision',0,'state',null);end if;
 s:=jsonb_build_object('schemaVersion',1,'meta',m);
 foreach k in array array['materials','products','recipes','sales','expenses','leads','movements','orders'] loop
  t:='nk_'||k;
  execute format('select coalesce(jsonb_agg(data order by id),''[]''::jsonb) from public.%I where owner_id=$1',t) into a using u;
  s:=s||jsonb_build_object(k,a);
 end loop;
 return jsonb_build_object('revision',r,'state',s);
end $$;
create function public.nk_save(p_state jsonb,p_revision bigint) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); r bigint; k text;
begin
 if u is null then raise exception 'AUTH_REQUIRED'; end if;
 if p_revision is null or p_state is null or (p_state->>'schemaVersion')::int is distinct from 1 then raise exception 'INVALID_SCHEMA'; end if;
 foreach k in array array['materials','products','recipes','sales','expenses','leads','movements','orders'] loop
  if jsonb_typeof(p_state->k) is distinct from 'array' then raise exception 'INVALID_ARRAY: %',k;end if;
 end loop;
 if jsonb_typeof(p_state->'meta') is distinct from 'object' then raise exception 'INVALID_META';end if;
 insert into public.nk_workspaces(owner_id) values(u) on conflict do nothing;
 select revision into r from public.nk_workspaces where owner_id=u for update;
 if r<>p_revision then raise exception 'REVISION_CONFLICT'; end if;
 -- All changes commit or roll back together. Cross-entity FKs are deferred.
 foreach k in array array['recipes','sales','movements','orders','materials','products','expenses','leads'] loop
  execute format('delete from public.%I where owner_id=$1','nk_'||k) using u;
 end loop;
 foreach k in array array['materials','products','recipes','sales','expenses','leads','movements','orders'] loop
  execute format('insert into public.%I(owner_id,id,data) select $1,value->>''id'',value from jsonb_array_elements($2)','nk_'||k) using u,p_state->k;
 end loop;
 if exists(select 1 from public.nk_movements m where m.owner_id=u and
   ((m.item_type='material' and not exists(select 1 from public.nk_materials x where x.owner_id=u and x.id=m.item_id)) or
    (m.item_type='product' and not exists(select 1 from public.nk_products x where x.owner_id=u and x.id=m.item_id)))) then raise exception 'INVALID_MOVEMENT_ITEM';end if;
 if exists(select 1 from public.nk_materials x where x.owner_id=u and x.opening_qty+coalesce((select sum(qty) from public.nk_movements m where m.owner_id=u and m.item_type='material' and m.item_id=x.id),0)<0)
 or exists(select 1 from public.nk_products x where x.owner_id=u and x.opening_qty+coalesce((select sum(qty) from public.nk_movements m where m.owner_id=u and m.item_type='product' and m.item_id=x.id),0)<0) then raise exception 'NEGATIVE_STOCK';end if;
 update public.nk_workspaces set revision=r+1,meta=p_state->'meta',updated_at=now() where owner_id=u;
 return jsonb_build_object('revision',r+1);
end $$;
revoke all on function public.nk_load() from public,anon;
revoke all on function public.nk_save(jsonb,bigint) from public,anon;
grant execute on function public.nk_load() to authenticated;
grant execute on function public.nk_save(jsonb,bigint) to authenticated;
commit;
