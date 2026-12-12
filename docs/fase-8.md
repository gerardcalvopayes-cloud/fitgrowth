# Informes y gestión económica de FitGrowth

## Rutas y ámbitos

| Ruta | Uso |
| --- | --- |
| `/informes` | Informes comerciales, rentabilidad del gimnasio, objetivos y generador de documentos |
| `/gestion-economica` | Contratos, planes, movimientos, rentabilidad y previsiones internas de la agencia |
| `/resultados/[gimnasio]` | Vista previa pública de rol con datos ficticios de Urban Training, Balance Studio o Power Club |

En modo local, el navegador conserva los cambios. En modo compartido, el servidor valida el código de equipo antes de leer o escribir el registro. Quien tenga una sesión de equipo puede abrir el módulo económico. El acceso individual por rol y gimnasio queda pendiente. La vista pública construye sus resultados a partir de un conjunto fijo de ejemplos para los tres gimnasios incluidos. Usa exclusivamente datos ficticios de esa fuente. El repositorio conserva finanzas e informes como secciones opcionales del esquema. Los ejemplos se inicializan solo cuando falta la sección.

## Definiciones y fechas

La sección **Fórmulas y fuentes** muestra la unidad, periodo, filtros, fuente y exclusiones de cada métrica comercial. Las fechas de captación, solicitud de reserva, sesión y alta se conservan separadas. Cada contacto cuenta una vez en la primera fecha de alta registrada o de paso a etapa ganada. Las cohortes agrupan contactos por mes de captación y evalúan la atención y las altas conocidas hasta el cierre elegido. La asistencia divide presencias entre presencias y ausencias con resultado. La ocupación pondera las plazas por la capacidad de cada sesión. La primera respuesta mide el tiempo hasta el primer mensaje saliente entregado tras la entrada inicial.

| Indicador | Cálculo |
| --- | --- |
| CPL, coste por reserva y CAC publicitario | Inversión registrada en Marketing dividida por contactos, reservas o altas atribuidas a campañas con inversión |
| CAC total | Costes de captación divididos por altas confirmadas en el ámbito |
| Facturación mensual adicional | Cuotas registradas de socios con alta y observación activa, más cuota supuesta de altas sin observación disponible. Las bajas confirmadas aportan cero |
| LTV de facturación | Cuota mensual media por permanencia estimada |
| LTV de contribución | Contribución mensual media por permanencia estimada. La contribución usa cuota menos coste variable o cuota por margen configurado |
| ROAS | Ingresos registrados con atribución publicitaria divididos por inversión publicitaria |
| ROI comercial | Contribución estimada de las altas menos costes de captación, dividida por costes de captación |
| Recuperación | CAC total dividido por contribución mensual, o por cuota mensual si solo se puede calcular una recuperación bruta |
| LTV/CAC | LTV de contribución dividido por CAC total |
| Punto de equilibrio comercial | Coste de captación dividido por LTV de contribución, redondeado al número entero superior de altas |
| MRR y ARR | Cuotas recurrentes de contratos vigentes menos descuentos. El ARR anualiza el MRR multiplicándolo por doce |
| Resultado de gestión | Ingresos devengados menos gastos registrados, antes de impuestos |
| Tesorería | Saldo inicial más cobros menos reembolsos y gastos pagados |
| Resultado estimado por cliente de la agencia | Ingresos registrados menos costes directos, horas estimadas y parte de gastos generales. El reparto conserva los céntimos |

Los importes nuevos se registran en céntimos. En Marketing se conservan las unidades históricas y se normalizan al presentarlas en Informes. Cuando un desglose carece de inversión verificable, se muestra un guion en los costes unitarios. Los informes distinguen facturación, contribución y dinero cobrado. Las previsiones, los ejemplos administrativos y los documentos económicos son de demostración.

## Operaciones

1. En **Informes → Informes mensuales**, selecciona una plantilla y pulsa **Nuevo informe**. Escoge gimnasio y mes, ordena o edita los bloques y abre **Vista previa**. Guarda el borrador o finaliza el informe para conservar los datos, el periodo y la fecha de elaboración. Desde la vista previa puedes descargar PDF y CSV. Para incorporar logotipos o bloques de imagen en el PDF, usa **Imprimir o guardar PDF con imágenes** y selecciona el destino PDF del navegador.
2. En **Gestión económica → Resumen financiero**, usa las fechas y el filtro de cliente. En **Rentabilidad por cliente**, registra dedicación y elige cómo asignar costes generales. La exportación CSV incluye ingresos, gastos e importes cobrados dentro del ámbito y las fechas seleccionados.
3. En **Ingresos**, registra el concepto devengado o previsto. En **Cobros**, registra cada movimiento simulado sobre el ingreso. Un documento emitido en demo no crea un cobro ni un segundo ingreso.
4. En **Comisiones**, configura un contrato y una regla. Prepara la comisión desde el evento elegible y revísala. La clave de contrato, tipo de evento y origen impide duplicados. La aprobación vuelve a comprobar el evento de origen.

Las facturas son documentos de demostración sin validez fiscal. El proveedor de pagos simulado funciona en memoria. Las conexiones bancarias, los cobros reales y la facturación externa quedan fuera de esta fase.
