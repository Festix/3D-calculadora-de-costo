# Especificación de costos — decisión aprobada

## Modelo
Q = cantidad solicitada; B = piezas por cama (1 en pieza única). I = costo de impresión de referencia × Q/B, incluyendo material neto, desperdicio, electricidad y amortización. Camas físicas = ceil(Q/B). P = gastos monetarios de proyecto, una sola vez. A = Q × suma de precio de accesorio × cantidad por pieza.

## Fallas y ganancia
FI = I × porcentaje de fallas de impresión / 100.
FA = A × porcentaje de fallas de accesorios / 100.
G = (I + FI) × porcentaje de ganancia / 100.
Precio final = I + FI + G + P + A + FA.
Precio unitario = precio final / Q.
Los porcentajes de fallas son independientes y configurables en Ajustes Globales. No aplicar ganancia a accesorios, sus fallas ni gastos de proyecto. Los gastos de proyecto no tienen previsión por fallas. Los porcentajes son recargos de previsión, no probabilidades de rendimiento.

## Pruebas de aceptación
- Accesorio $120 con fallas 5%: incremento unitario $126, independiente de ganancia y fallas de impresión.
- Proyecto adicional $1000: incremento total $1000, unitario $1000/Q.
- I=$1000, FI=10%, G=100%, P=$300, A=$120, FA=5%: total $2626; ganancia $1100.
- Cambiar accesorios o proyecto no modifica FI ni G.
- Conservar precisión interna, evitar redondeo prematuro.

Estado: criterios aprobados; implementación y pruebas de regresión pendientes.
