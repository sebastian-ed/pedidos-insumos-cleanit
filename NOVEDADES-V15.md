# V15 · Exportación de facturas seleccionadas

En Facturas > Control documental, seleccionar una o varias facturas. El checkbox de cabecera selecciona todas las visibles según los filtros; la selección se conserva al cambiar filtros. Para exportar todas, limpiar filtros y seleccionar todas.

Elegir si se incluyen observaciones (activadas por defecto), y pulsar Exportar PDF o Exportar Excel. Ambos exportan los totales con IVA del pedido (referencia histórica activa si corresponde), factura y diferencia factura menos pedido. Los artículos de las observaciones muestran precios unitarios e importes de línea sin IVA, cantidades distintas y motivos de diferencia; los importes no disponibles no se tratan como cero. PDF horizontal con encabezado repetido y continuación de observaciones largas. Excel con valores numéricos y filtro.

No requiere SQL adicional respecto de V14. No altera pedidos, facturas ni conciliaciones guardadas. Actualiza caché PWA.
