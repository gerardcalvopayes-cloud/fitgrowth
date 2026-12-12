# Verificación de la fase 9

En Windows se utilizó npm.cmd con Node 22.22.2. Instala con `npm ci`. Para reproducir las comprobaciones ejecuta en este orden:

```sh
npm run typecheck
npm run lint
npm test
npm run build
npm run test:e2e
```

Playwright inicia el servidor de producción local en 127.0.0.1:3127 con FITGROWTH_SHARED=0 y utiliza Chrome instalado. PLAYWRIGHT_CHANNEL permite indicar otro canal instalado. Cada caso usa su propio contexto. La última ejecución usó `npm run test:e2e -- --timeout=12000`. Las trazas de fallos se guardan en .impeccable/review/playwright.

## Resultados

| Control | Resultado |
| --- | --- |
| TypeScript, ESLint y compilación Next.js | Correctos. El build generó 18 de 18 páginas en la etapa de generación. |
| Node | 71 superadas, 0 fallidas, 0 omitidas. Se añadieron 5 casos de copias, 2 de HTTP y 6 de integridad comercial. |
| Playwright | 15 superadas, 0 fallidas en aproximadamente 90 segundos. |
| Dependencias | npm audit --omit=dev inicial sin vulnerabilidades conocidas. La instalación de Playwright informó de cero vulnerabilidades. |
| Git | git diff --check sin errores. |

Durante los cambios TypeScript detectó propiedades antiguas del asistente de reservas. Una prueba de mensajería llamaba al almacenamiento anterior. Se actualizaron los consumidores y se repitieron las comprobaciones.

## Cobertura de los doce recorridos

| Recorrido | Evidencia y límites |
| --- | --- |
| Alta de gimnasio | Chrome creó Estudio QA con dos servicios, cuota de 65 € y horario 08–20. Comprobó la selección en CRM, las etapas, la hora inicial y la tarifa exportadas. |
| Captación | Chrome a 375 px envió el formulario con UTM, abrió la actividad y comprobó el contacto tras recargar. Node verificó atribución, métricas y deduplicación. |
| Conversación | Node comprobó mensajes, tarifa por centro, derivación y control humano. Chrome comprobó la apertura del módulo. |
| Automatización | Node validó plantillas, versiones, disparadores, esperas, ramas y cancelación. La edición visual completa queda pendiente de prueba en navegador. |
| Reserva | Chrome a 375 px seleccionó servicio, fecha y plaza, confirmó la reserva y localizó el contacto. Node cubrió aforo, asistencia e historial. |
| Conversión | Node comprobó alta, cancelación de seguimientos, comisión y fechas de cohorte. |
| Economía | Chrome registró 200,50 €, cobró 50,25 € y comprobó 150,25 € pendientes. Node cubrió ingresos, gastos, facturas, comisiones y tesorería. Falta encadenar la creación de contrato, gasto y documento en la interfaz. |
| Informes | Chrome finalizó un informe mensual, verificó cabecera PDF y tamaño A4 y encontró el título al recargar. Se probó la vista de Urban y un identificador inválido. Falta revisar visualmente todas las páginas exportadas. |
| Aislamiento | Chrome alternó Balance y Urban. Node comprobó ámbitos y referencias. Falta probar usuarios con permisos independientes. |
| Persistencia | Chrome exportó y reimportó JSON, comprobó el tema oscuro al recargar y volvió al sistema. Node cubrió migración, corrupción, conflicto y cuota. |
| Consentimiento | Node verificó retirada, bloqueo de promociones y cancelación de seguimientos. |
| Móvil | Chrome recorrió dashboard e informes a 320, 375, 430, 768, 1024, 1440 y 1920 px. A 375 px abrió diez módulos, comprobó respuesta HTTP, contenido, ancho del documento y errores de página. |

La prueba del PDF comprueba el archivo descargado. La verificación de escritorio y móvil se realizó con Chrome, sin dispositivos físicos, Safari, Firefox, Lighthouse ni auditoría integral WCAG. Quedan fuera el despliegue externo, la base compartida y los proveedores comerciales.
