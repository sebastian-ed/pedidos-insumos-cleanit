# V17 — Cumplimiento de límites en Pedidos

- Resumen dinámico por filtros existentes y opción de limitar a los checkbox visibles seleccionados.
- Cantidad y porcentaje del total por categoría, barra de distribución y detalle al seleccionar una tarjeta.
- Vista por pedido o por servicio y mes imputado. Para el acumulado se utiliza la referencia del pedido más reciente del grupo filtrado. Sin mes imputado no se acumula ni se evalúa por servicio.
- Excluye cancelados. Los registros sin referencia válida aparecen separados y cuentan en el denominador.
- Mantiene la regla existente: hasta el operativo inclusive, sobre el operativo y hasta el máximo inclusive, sobre el máximo. Referencias históricas tomadas de los importes de límite guardados en cada pedido. La app original fija el máximo en 7% al crear pedidos; este resumen lee el máximo guardado y no altera esa configuración.
- No requiere SQL ni cambia facturación, consumos o pedidos. Se actualiza la versión de caché.
- Validación: sintaxis JavaScript y casos de clasificación, límites distintos, agrupación por mes, cancelados y ausencia de datos. Pendiente prueba visual con datos reales de producción.
