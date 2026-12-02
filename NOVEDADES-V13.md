# V13 · Facturación, IVA y período contable

## Pedidos
- El valor operativo del pedido sigue siendo el **subtotal sin IVA**.
- Cada pedido muestra además IVA 21% y total con IVA, sin alterar el control 5% / 7%.
- La selección múltiple muestra subtotal, IVA y total con IVA.
- Los pedidos seleccionados pueden imputarse manualmente a un mes contable independiente de la fecha de creación.
- Se agregó filtro por mes imputado y opción para identificar pedidos sin mes asignado.

## Facturación
- Se pueden seleccionar varias facturas con checkbox y eliminarlas en bloque.
- Las diferencias muestran un resumen visible con valor del pedido, valor de factura y ejemplos de precios unitarios discrepantes.
- Pedido y factura muestran subtotal y total con IVA de forma más directa.
- Desde el detalle de una factura se puede cargar una lista histórica de precios y aplicarla **únicamente como referencia de conciliación para ese pedido**.
- La lista histórica no cambia `materials.unit_price`, no reescribe `order_items` y no afecta pedidos actuales ni de otros meses.

## Base de datos
Antes de publicar, ejecutar una vez `actualizar-facturacion-periodos-iva.sql` en Supabase > SQL Editor.
