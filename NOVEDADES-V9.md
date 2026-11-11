# Clean It · V9 — Conciliación de proyecciones

## Corrección
- Analytics Studio calcula el escenario pendiente por **importe total del pedido** (`orders.total_amount`), igual que la ficha del pedido.
- Para desgloses por artículo, distribuye el total real del pedido proporcionalmente entre líneas, teniendo en cuenta descuentos y redondeos.
- Recupera **todos** los pedidos y sus ítems mediante paginación de Supabase; la V8 podía recibir solo 1.000 renglones de `order_items`.
- Incluso si faltan ítems en la respuesta, el monto completo de un pedido abierto se conserva en el gráfico por servicio y total consolidado.
- El comparador mensual usa el mismo importe reconciliado.
- Caché de la PWA actualizada.

## Verificación sugerida
1. Recargar con Ctrl+Shift+R tras publicar.
2. En Consumos > Analytics Studio, elegir noviembre de 2026, servicio Grundfos, métrica Gasto y activar proyección.
3. Si PED-000218 sigue abierto y es el único pedido abierto de Grundfos del mes, el **adicional proyectado** debe ser $200.794,02 (más el consumo confirmado, si existe).
4. Comprobar otros servicios y la tabla comparadora. Si el pedido cambia a Entregado, sale de la proyección abierta y entra en consumos confirmados según la fecha de entrega.

Esta versión solo cambia frontend; no ejecuta migraciones ni modifica datos de Supabase. La prueba final contra la base de producción está pendiente.
