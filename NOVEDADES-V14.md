# V14 · Conciliación de facturas
- Diferencias netas y brutas contra el importe fiscal leído. Si falta subtotal, se identifica como estimado al 21%.
- Importación histórica: selección de hoja, encabezado, SKU, columna unitaria y tratamiento IVA/descuento. Se usan valores numéricos originales de Excel cuando existen. SKU conflictivos conservan su precio original.
- Vista previa de subtotal original y de referencia, diferencias por línea y confirmación si baja el subtotal.
- No se modifican pedidos operativos ni catálogo. Si ya se ejecutó el SQL de V13, no hace falta otra migración. Las referencias anteriores deben revisarse y volver a cargarse si son incorrectas.
