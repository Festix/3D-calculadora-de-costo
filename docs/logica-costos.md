# Especificación de costos — 2026-11-30

## Decisión aprobada
La ganancia porcentual se aplica exclusivamente a material, desperdicio, electricidad y amortización de impresión. Los gastos de proyecto (preparación/slicing, diseño, embalaje general y otros) y accesorios por pieza (incluida colocación y packaging individual) se trasladan sin ganancia ni previsión por fallas. La previsión por fallas se limita a impresión.

## Modelo
Q = cantidad solicitada; B = piezas de la cama de referencia (1 en pieza única). I = costo de impresión de referencia × Q/B. El costo de referencia incluye peso neto y desperdicio, electricidad y amortización. Se prorratea incluso la última cama incompleta; camas físicas = ceil(Q/B). P = suma de gastos monetarios por proyecto, una sola vez. A = Q × suma de precio unitario de accesorio × cantidad por pieza. F = I × porcentaje de fallas / 100.

## Pendiente de confirmación
Base de ganancia: propuesta G = (I + F) × porcentaje de ganancia / 100, conservando la capitalización de la previsión por fallas que existía anteriormente. Alternativa G = I × porcentaje de ganancia / 100. Precio final = I + F + G + P + A. Precio unitario = precio final / Q. Ganancia unitaria = G/Q. No aplicar recargos a P ni A en ninguna alternativa.

## Criterios de aceptación
- Agregar un accesorio de $120, cantidad 1 por pieza, aumenta el precio unitario exactamente $120 antes del redondeo de presentación, cualquiera sea la ganancia o fallas.
- Agregar $1000 de proyecto aumenta el total $1000 y el unitario $1000/Q.
- Cambiar accesorios o proyecto no cambia F ni G.
- Con I=$1000, fallas=10%, ganancia=100%, P=$300, A=$120, la propuesta arroja F=$100, G=$1100, total=$2620; la alternativa arroja G=$1000, total=$2520.
- Conservar precisión interna; propuesta de mostrar dos decimales y evitar redondeo prematuro, pendiente de implementación.

Estado: especificación documentada; motor aún no modificado para esta decisión. Pruebas de regresión pendientes tras confirmar base de ganancia.
