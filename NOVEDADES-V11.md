# V11 — Informe de consumo y Pareto trazable

- Aclara que el informe de gastos se basa solo en pedidos **Entregados**, excluyendo pendientes y proyecciones.
- Para el servicio de mayor gasto, reporta el **mes de mayor consumo confirmado** y su monto, separado del acumulado del rango.
- Incorpora una tabla de consumo confirmado por mes del servicio líder al PDF, siempre que la suma mensual concilie con el ranking. En caso contrario, indica que la fecha no pudo verificarse en lugar de inventarla.
- El mes contable se determina por el registro de entrega (o fecha alternativa definida en las funciones SQL cuando no hay historial), no necesariamente por la creación del pedido.
- Agrega **% acumulado del gasto** al ranking de servicios e insumos, tanto en la interfaz como en PDF y Excel.
- El Pareto del PDF siempre ordena de mayor a menor gasto; el de la tabla interactiva sigue el orden de clasificación escogido.
- No requiere cambios SQL ni modifica los pedidos almacenados.
- Verificar resultados contra Supabase productivo después de publicar.
