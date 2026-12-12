# Auditoría de FitGrowth · fase 9

## Alcance y punto de partida

Se revisaron las fases 1 a 8 sobre el commit 508fafd. Al inicio Git indicaba un cambio en .gitignore sin diferencias de contenido. Se conservaron los datos existentes. Las 58 pruebas iniciales pasaron. Las primeras comprobaciones de tipos coincidieron con cambios en curso, por lo que su resultado no permite atribuir fallos a la versión anterior.

P0 indica pérdida de datos o bloqueo total. P1 afecta a un recorrido principal o a la integridad. P2 afecta a la experiencia o al mantenimiento. P3 agrupa ajustes menores. No se reprodujo ningún P0 en la demostración local. El acceso multiempresa sigue bloqueado para uso comercial.

## Hallazgos y resolución

| Prioridad | Área y problema | Cambio y evidencia |
| --- | --- | --- |
| P1 | Configuración podía ocultar datos dañados o sobrescribir una edición de otra pestaña | Lectura con estado explícito, conservación de bytes, comparación previa, vista previa y recuperación. Pruebas de corrupción, cuota, esquema futuro y conflicto. |
| P1 | Un centro nuevo podía quedar sin etapas o configuración de mensajería | Alta con etapas, canales, asistente, servicios, cuota y horario inicial. Chrome comprobó etapas, horario y cuota en la copia. |
| P1 | CRM podía mezclar historiales entre centros o repetir una conversión | Se limita el cambio de ámbito, se protege el historial y se conserva la fecha de alta. Las pruebas verifican una única comisión pendiente cuando corresponde. |
| P1 | Captación y reservas podían anunciar éxito prematuramente | Se espera al guardado, se evita repetir una reserva en curso y se revalida la sesión. Pruebas móviles hasta CRM. |
| P1 | Un cambio del aviso de privacidad permitía salir del modo ficticio | La publicación y el receptor compartido mantienen la restricción de demostración. La reserva valida correo y teléfono de ejemplo. Los campos de texto libre siguen requiriendo uso responsable. |
| P1 | Entradas HTTP, copias y CSV podían contener tamaños o valores incompatibles | Lectura limitada por bytes, revisión y estructura del espacio, comprobaciones del contenedor WebP y neutralización de fórmulas exportadas. La comprobación de cabecera no sustituye una decodificación completa. |
| P2 | Navegación móvil y secciones difíciles de retomar | Menú con diálogo, navegación agrupada, tema y enlaces directos en CRM, campañas, informes y economía. Se comprobaron siete anchos. |
| P2 | Dashboard denso y gráfico sin alternativa textual | Cuatro indicadores principales, pendientes, reservas, actividad, recomendaciones, tabla y detalle desplegable. El texto secundario claro pasa de #64748b a #5c6e86. Contraste calculado sobre #eef2f8 de 4,24 a 4,64 frente al mínimo de referencia 4,5. |
| P2 | Fallos de ruta o renderizado difíciles de recuperar | Páginas de error y ruta inexistente en español. Se comprobó un identificador de portal desconocido. |

## Rendimiento

Se midieron los archivos directos de .next/static/chunks sin compresión. La referencia tenía 47 archivos y 2 952 944 bytes. La compilación final generó 52 archivos y 3 076 131 bytes, un aumento de 123 187 bytes (4,17 %). El gráfico de evolución se carga bajo demanda y la comparativa reutiliza el cálculo activo. Se eliminaron dos dependencias sin uso. El total incluye fragmentos diferidos. Falta medir transferencia por ruta, tiempos de interacción y carga con grandes volúmenes antes de afirmar una mejora de velocidad.

## Riesgos pendientes

- **P1 para producción** — clave de equipo, documento compartido único y portal ficticio. Faltan permisos por usuario, pruebas con una base aislada y verificación de concurrencia real. La selección de gimnasio es un filtro.
- **P2** — los editores complejos y tablas requieren revisión táctil completa, teclado, lector de pantalla y navegadores adicionales. La comprobación de ancho global puede omitir recortes internos.
- **P2** — la copia local excluye archivos binarios y depende de la cuota del navegador. La validación estructural no cubre todas las relaciones posibles. Algunas acciones secundarias todavía usan actualizaciones sin esperar el resultado.
- **P3** — revisar textos y variantes de componentes secundarios con usuarios durante la fase 10.

## Archivos y verificación

Los cambios se concentran en app/api/shared, app/dashboard, app/crm, app/gimnasios, app/campanas, app/configuracion, app/globals.css, app/error.tsx y app/not-found.tsx. En components se revisaron layout, providers, gyms, crm, calendar, landing, messaging, finance, reports y shared. En lib se actualizaron analytics, commercial, crm, automations/events, finance/calculations, landing/import-local, marketing/csv, reports/documents, shared y storage. Se añadieron csv, demo-backup y workspace-validation. La configuración y pruebas se encuentran en next.config.ts, package.json, package-lock.json, playwright.config.ts, e2e y tests. DESIGN.md recoge el ajuste de contraste.

Consulta [pruebas ejecutadas](TESTING.md), [recorrido de demostración](DEMO.md) y [requisitos comerciales](PRODUCTION_READINESS.md).
