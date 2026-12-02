-- Clean It | Pedidos + Facturación v13
-- Ejecutar UNA VEZ en Supabase > SQL Editor antes de publicar esta versión.
-- No borra ni recalcula pedidos existentes.
-- Mantiene total_amount como SUBTOTAL SIN IVA para toda la lógica operativa 5% / 7%.

begin;

alter table public.orders
  add column if not exists accounting_period date,
  add column if not exists invoice_price_reference jsonb;

comment on column public.orders.accounting_period is
  'Mes contable imputado manualmente. Se guarda como primer día del mes y es independiente de created_at.';

comment on column public.orders.invoice_price_reference is
  'Referencia opcional de precios históricos usada exclusivamente para comparar facturas. No modifica order_items ni materials.';

create index if not exists orders_accounting_period_idx
  on public.orders (accounting_period);

create or replace function public.admin_set_orders_accounting_period(
  p_order_ids uuid[],
  p_period date default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_ids uuid[];
  v_period date;
  v_updated integer := 0;
begin
  if auth.uid() is null or not exists (
    select 1 from public.profiles where id = auth.uid() and role = 'admin'
  ) then
    raise exception 'Solo administradores pueden imputar el mes de los pedidos.' using errcode = '42501';
  end if;

  select coalesce(array_agg(distinct x), '{}'::uuid[])
    into v_ids
  from unnest(coalesce(p_order_ids, '{}'::uuid[])) x;

  if cardinality(v_ids) = 0 then
    raise exception 'No se recibieron pedidos para actualizar.';
  end if;

  if exists (
    select 1 from unnest(v_ids) id
    where not exists (select 1 from public.orders o where o.id = id)
  ) then
    raise exception 'Uno o más pedidos ya no existen.' using errcode = 'P0002';
  end if;

  v_period := case
    when p_period is null then null
    else date_trunc('month', p_period)::date
  end;

  update public.orders
  set accounting_period = v_period,
      updated_at = now()
  where id = any(v_ids);

  get diagnostics v_updated = row_count;

  return jsonb_build_object(
    'updated_count', v_updated,
    'accounting_period', v_period
  );
end;
$$;

create or replace function public.admin_set_order_invoice_price_reference(
  p_order_id uuid,
  p_reference jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_reference jsonb;
begin
  if auth.uid() is null or not exists (
    select 1 from public.profiles where id = auth.uid() and role = 'admin'
  ) then
    raise exception 'Solo administradores pueden modificar la referencia de precios para facturación.' using errcode = '42501';
  end if;

  if not exists (select 1 from public.orders where id = p_order_id) then
    raise exception 'El pedido indicado no existe.' using errcode = 'P0002';
  end if;

  if p_reference is not null and jsonb_typeof(p_reference) <> 'object' then
    raise exception 'La referencia de precios debe ser un objeto JSON.';
  end if;

  if p_reference is not null
     and (not (p_reference ? 'items') or jsonb_typeof(p_reference->'items') <> 'object') then
    raise exception 'La referencia de precios no contiene un mapa de artículos válido.';
  end if;

  v_reference := case
    when p_reference is null then null
    else p_reference || jsonb_build_object(
      'saved_at', now(),
      'saved_by', auth.uid()
    )
  end;

  update public.orders
  set invoice_price_reference = v_reference,
      updated_at = now()
  where id = p_order_id;

  return jsonb_build_object(
    'order_id', p_order_id,
    'reference_active', v_reference is not null,
    'reference', v_reference
  );
end;
$$;

revoke all on function public.admin_set_orders_accounting_period(uuid[], date) from public;
revoke all on function public.admin_set_order_invoice_price_reference(uuid, jsonb) from public;
grant execute on function public.admin_set_orders_accounting_period(uuid[], date) to authenticated;
grant execute on function public.admin_set_order_invoice_price_reference(uuid, jsonb) to authenticated;

commit;

-- Verificación opcional
select
  column_name,
  data_type
from information_schema.columns
where table_schema = 'public'
  and table_name = 'orders'
  and column_name in ('accounting_period', 'invoice_price_reference')
order by column_name;
