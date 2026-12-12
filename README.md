# FitGrowth

SaaS de demostración para la gestión comercial multigimnasio. Funciona sin servicios externos y persiste los cambios no sensibles en `localStorage`.

## Fase 9

Next.js 16 con App Router, React 19, TypeScript, Tailwind, Radix, React Flow, Recharts y Zod. Entorno probado con Node 22.22.2, npm 10.9.7 y Chrome. Los ejemplos incluyen tres gimnasios con contactos, campañas, sesiones y páginas ficticias.

Las rutas y API viven en `app`, las vistas en `components` y los modelos y operaciones en `lib`. El proveedor de aplicación coordina los cambios de gimnasio, contacto, reserva, campaña e informe. Para revisar el flujo consulta [Arquitectura](ARCHITECTURE.md), [Auditoría](AUDIT.md), [Pruebas](TESTING.md), [Demostración](DEMO.md), [Cambios](CHANGELOG.md) y [Producción](PRODUCTION_READINESS.md).

## Desarrollo

```bash
npm ci
npm run dev
```

Abre [http://localhost:3000](http://localhost:3000).

## Verificación

```bash
npm run typecheck
npm run lint
npm test
npm run build
npm run test:e2e
```

## Calendario y reservas de demostración

En **Calendario** puedes gestionar sesiones y series, servicios, entrenadores y salas. Desde la ficha del contacto o una conversación puedes abrir **Reservar clase**. Los portales de ejemplo están en `/reservar/urban-training`, `/reservar/balance-studio` y `/reservar/power-club`.

El motor valida horarios del gimnasio, disponibilidades, bloqueos, solapamientos, aforo y plazas de prueba al seleccionar y confirmar. Una reserva pendiente conserva la plaza durante el plazo configurado. Una oferta de lista de espera la retiene durante un máximo de dos horas y requiere aceptación. Consulta y registro de envíos usan datos ficticios.

Las modificaciones se conservan en este navegador. Los recordatorios avanzan mediante un reloj virtual. El proveedor de calendario es simulado y el contrato de reservas deja la validación transaccional para un futuro repositorio compartido. Usa exclusivamente datos ficticios en el portal.

## Landing pages y CRM compartidos

1. Conecta PostgreSQL al proyecto de Vercel. Usa la cadena de conexión con TLS como variable de servidor `DATABASE_URL` o usa `POSTGRES_URL` si la añade la integración de Neon.
2. Configura `FITGROWTH_ACCESS_KEY` con un código aleatorio de al menos 32 caracteres y compártelo con el equipo mediante un gestor de contraseñas. El acceso es de equipo para una sola agencia. Cambiar el código invalida las sesiones existentes.
3. Vuelve a desplegar. Con la conexión y el código de acceso configurados se activa el espacio compartido. Puedes forzar el modo de demostración con `FITGROWTH_SHARED=0`. La primera conexión crea las tablas `fitgrowth_workspace`, `fitgrowth_request_limits` y `fitgrowth_landing_media` y necesita permisos para crearlas.
4. En **Landing pages**, crea o importa una publicación desde **Importar páginas de este navegador**. La importación conserva las versiones y los enlaces de páginas cuyo gimnasio existe en el espacio. Comprueba el enlace público en otra ventana. Los contactos históricos locales permanecen en la demo.
5. Usa exclusivamente datos ficticios. El formulario público conserva esta restricción aunque se edite la política.

El CRM compartido carga los cambios de otros navegadores al recuperar el foco y cada 12 segundos mientras la pestaña está visible. Las modificaciones usan una revisión para evitar sobrescribir cambios concurrentes. Los envíos validan la publicación vigente y guardan el contacto, el consentimiento y la actividad en una transacción. Las respuestas públicas no incluyen datos del CRM. El bloque público de reservas indica cómo solicitar un horario. Las reservas del CRM y la mensajería simulada conservan su flujo por separado.

El espacio compartido empieza con los gimnasios y páginas de ejemplo. Para probarlo en local, configura las mismas variables en un archivo `.env.local` con una base de pruebas. Con el modo compartido desactivado se conserva la experiencia original de demostración.

## Landing pages y formularios de demostración

1. Abre **Landing pages**, crea un borrador y selecciona un gimnasio. Puedes elegir una plantilla, previsualizar tamaños y publicar una versión local.
2. Prueba los ejemplos incluidos en `/p/urban-training/clase-gratuita`, `/p/balance-studio/pilates-reformer` y `/p/power-club/reto-21-dias`.
3. Usa un correo como `ana@example.invalid` y un teléfono como `+34 000 000 123`. Si quieres comprobar la bienvenida de WhatsApp de ejemplo, marca su autorización explícita.
4. Comprueba el contacto, el historial y la procedencia en **CRM**. Elige un horario en el bloque de reservas y acepta sus condiciones para comprobar la atribución de la reserva.
5. En **Landing pages → Probar captación**, simula una visita y un alta ficticia. Guarda el recorrido solo si quieres incorporarlo a los datos generales del mismo navegador.

Visitas y formularios iniciados se cuentan una vez por página, versión y sesión local. Los envíos completados conservan su propio historial. Los contactos son identificadores CRM únicos por filtro. La conversión de visita a contacto divide contactos únicos entre visitas. La conversión a reserva divide los contactos con una reserva vigente entre los contactos captados. La conversión a socio requiere un alta posterior a un envío. Los costes dividen el gasto disponible de las campañas asociadas entre los resultados y pueden quedar sin datos. El histórico ficticio se presenta por separado.

El CRM cuenta contactos activos por etapa en todo el historial. El Dashboard cuenta reservas por fecha de sesión dentro del periodo y distingue las próximas. La conversión del Dashboard usa la cohorte captada en el periodo. Las reservas históricas sin vínculo verificable se conservan sin asignar a una sesión.

En modo local, las publicaciones y métricas se guardan en localStorage y las imágenes en IndexedDB. En modo compartido, el servidor guarda las páginas, los envíos y los recursos en PostgreSQL.

Fotografías ilustrativas bajo [licencia Pexels](https://www.pexels.com/license/). [Funcional](https://www.pexels.com/photo/young-ethnic-fit-woman-in-group-training-with-dumbbells-3768696/), [Pilates](https://www.pexels.com/photo/woman-practicing-pilates-on-reformer-in-studio-31509827/) y [Fuerza](https://www.pexels.com/photo/people-working-out-in-the-gym-9958670/).

## Conversaciones de demostración

En **Conversaciones → Simulador de captación**, elige un escenario e inicia una sesión con un contacto ficticio. Para demostrar la secuencia comercial, selecciona **No responde al primer mensaje**, conserva el consentimiento ficticio y avanza el reloj desde la **Vista de agencia**.

El simulador se mantiene aislado hasta guardar explícitamente una copia en el CRM. El proveedor local aplica las reglas, registra el historial y conserva el estado de la demo en el navegador. Las pruebas utilizan Node.js 22.22.

Los adaptadores futuros deben verificar los webhooks en servidor, resolver cada cuenta y número al gimnasio correcto, deduplicar eventos en almacenamiento compartido y gestionar reintentos, ventanas de conversación y plantillas aprobadas. Esta fase utiliza exclusivamente el proveedor simulado.

## Automatizaciones de demostración

En **Automatizaciones → Biblioteca** aplica una plantilla a un gimnasio y revisa sus referencias en el editor. **Simular** abre el laboratorio para recorrer ambas ramas de una condición, avanzar el reloj o inyectar eventos sin alterar el CRM compartido. **Publicar y activar** crea una versión inmutable. El borrador se guarda en el navegador.

Los eventos de los módulos existentes se recogen al actualizar el estado de la aplicación. Las esperas se guardan y avanzan desde el laboratorio o el historial de ejecuciones. Los eventos que requieren futuros módulos o un programador se pueden inyectar en el laboratorio. El motor local procesa una ronda por cambio de usuario para acotar la propagación entre flujos. Los contratos de persistencia y programación están en `lib/automations/model.ts` para una futura ejecución en servidor.
## Centro de marketing

Abre **Campañas** y alterna entre toda la agencia y un gimnasio. **Presupuestos** y **Estadísticas** comparten el registro publicitario simulado. En un mismo día y por indicador, el dato de campaña tiene prioridad. Si falta, se usa el dato del conjunto o el de sus anuncios. El alcance se muestra cuando existe una sola medición comparable. El embudo presenta fechas y fuentes por etapa. Los costes publicitarios usan solo resultados atribuidos a campañas con inversión registrada en el periodo.

1. En **Nueva campaña**, elige un gimnasio, un objetivo, un servicio, un público y una de sus promociones. Define presupuesto, fechas, responsable, landing y formulario. Puedes guardar y reabrir el borrador. Para partir de una sesión con plazas libres, usa **Calendario → Oportunidades → Crear campaña desde esta oportunidad**.
2. Desde la ficha crea un conjunto y un anuncio. Copia el enlace UTM de una landing publicada. FitGrowth comprueba que campaña, conjunto, anuncio y landing pertenezcan al mismo gimnasio antes de atribuir un envío.
3. En una instalación de demostración, abre **Simular captación**, registra el formulario con un correo terminado en `.invalid`, selecciona una clase de prueba, simula la asistencia y confirma el alta. Usa **Guardar como datos ficticios** para reflejar el recorrido en el CRM de demostración. Si el espacio PostgreSQL está activo, el simulador de campaña conserva el recorrido aislado.
4. Abre **Estadísticas**, selecciona la campaña y amplía el periodo hasta la fecha de la clase y el alta simuladas. El modelo lineal reparte el crédito entre las interacciones conocidas. La vista global cuenta cada alta una vez. En **CRM → Actividad** puedes volver a la campaña de origen.
5. Registra inversión manual o usa **Importar CSV** en **Presupuestos** o **Estadísticas**. Descarga la plantilla, elige el archivo o pega el CSV, asigna las columnas y revisa la vista previa. Una fila queda identificada por gimnasio, campaña, conjunto, anuncio y fecha. Reimportar la misma fila no la duplica. **Exportar** descarga los datos filtrados.

Las publicaciones, los anuncios, las aprobaciones y la sincronización de proveedores son simulados. Las imágenes de los anuncios se exportan como PNG desde recursos autorizados de la biblioteca. Las campañas anteriores mantienen sus identificadores y las entidades nuevas llevan el identificador de su gimnasio.

La interfaz `AdvertisingProvider` deja la recepción de eventos deshabilitada en la demo. Una integración futura deberá verificar la firma del proveedor en el servidor, resolver la cuenta a un gimnasio y deduplicar el identificador del evento antes de escribir en el CRM.

## Informes, economía y recuperación

En Informes mensuales se puede previsualizar, finalizar y descargar el PDF. Gestión económica permite registrar importes y cobros parciales. Los documentos y movimientos son ficticios. La vista del propietario en /resultados/gym_urban usa ejemplos predeterminados.

En Configuración de la demo local, exporta la copia JSON antes de sustituir datos. La importación valida el esquema y ofrece una vista previa. El límite es de 5 000 000 bytes. Las imágenes de IndexedDB permanecen en el navegador original. La recuperación local depende de la cuota disponible.

## Despliegue autorizado

Usa npm run build y npm start para probar el servidor. En Vercel selecciona el repositorio y la raíz que contiene package.json, usa el ajuste de Next.js y separa las variables de cada entorno. Comprueba el commit, la compilación, la sesión privada y una captación ficticia en una base de pruebas antes de promover la versión. Consulta los límites y requisitos en [Preparación para producción](PRODUCTION_READINESS.md).
