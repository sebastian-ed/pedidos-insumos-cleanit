# V10 — Reconciliación monetaria de proyecciones

- Las vistas de gasto por servicio y total consolidado usan el monto `orders.total_amount` de **cada pedido abierto**, aun con selección personalizada de series.
- Los filtros explícitos por insumo/clasificación siguen mostrando únicamente ese subconjunto; no equivalen al importe completo del pedido.
- Al comparar meses, el detalle de pedidos abiertos ahora muestra el total sumado directamente de las cabeceras de pedidos.
- Se actualizó la versión del service worker.

**Verificación pendiente:** contrastar la base de Supabase productiva con la pantalla; el screenshot no permite verificar si existen otros pedidos/filtros aplicados.
