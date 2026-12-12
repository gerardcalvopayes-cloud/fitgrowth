# FitGrowth · Demostraciones comerciales

## Preparar la reunión

1. Ejecuta `npm ci` si faltan las dependencias, después `npm run dev` y abre [Demostraciones](http://localhost:3000/demo). También puedes entrar desde Dashboard, el menú lateral, el acceso del equipo o la vista de ejemplo del gimnasio.
2. Elige **Socio empresarial** para presentar la agencia o **Gimnasio** para enseñar la experiencia del centro. El enlace [para gimnasios](http://localhost:3000/demo?publico=gimnasio) abre directamente ese público.
3. Selecciona un escenario. **Guiada** muestra las notas y el recorrido de los nodos ya ejecutados. **Interactiva** permite revelarlos uno a uno. Ambas admiten decisiones. **Exploración libre** entra en una copia temporal de los módulos. Usa **Volver a la demostración** para descartar los cambios exploratorios y recuperar el paso.
4. Si necesitas personalizar, despliega **Personalizar la presentación**. Usa datos ficticios. El logotipo es un monograma. Los horarios filtran sesiones disponibles y el aforo solo puede reducirse dentro de los límites existentes. Elige **Empezar con esta configuración**.
5. Con los valores por defecto, pulsa **Iniciar demostración**. Activa pantalla completa si el navegador lo permite. Prueba antes el control de tema. **Pausar** oculta el contenido hasta reanudar.

## Guion para un socio empresarial · cinco minutos

| Tiempo | Acción y explicación sugerida |
| --- | --- |
| 0:00–0:35 | Selecciona **De Instagram a nuevo socio**. «Una agencia puede coordinar varias sedes, cada una con su oferta y su forma de trabajar. Hoy vamos a seguir una sola oportunidad hasta la decisión del gimnasio». |
| 0:35–1:10 | Pulsa **Ver anuncio como cliente** y alterna la vista móvil. Usa **Completar con datos ficticios**, revisa el consentimiento de ejemplo y pulsa **Solicitar prueba**. «María Demo llega desde Instagram. La página conserva el servicio y la campaña que originaron la consulta». |
| 1:10–1:45 | Abre la ficha, ciérrala y vuelve a la demostración. Pulsa **Ver automatización**. «El equipo encuentra la consulta en el CRM. El flujo comprueba la autorización y prepara la bienvenida. Podemos adaptar esta lógica para cada centro». |
| 1:45–2:25 | Pulsa **Abrir conversación** y después **Me gustaría probar una clase.** Enseña la respuesta y la vista del equipo. «Los mensajes son simulados. Las reglas trabajan con información del centro y permiten intervenir cuando la consulta lo requiere». |
| 2:25–3:10 | Pulsa **Consultar disponibilidad**. Elige una clase con más de 24 horas de antelación, preferiblemente una de las últimas. Pulsa **Confirmar reserva**, **Ver recordatorios**, **Próximo recordatorio** e **Ir a la clase**. «La plaza se descuenta del aforo. El reloj virtual nos permite revisar el aviso en segundos». |
| 3:10–3:45 | Marca **Ha asistido** y **Me ha encantado y quiero apuntarme**. Pulsa **Confirmar alta comercial**. «La visita y la intención de compra son etapas distintas. Solo contamos un socio cuando el gimnasio valida la inscripción». |
| 3:45–4:20 | Enseña los indicadores antes y después y descarga el PDF. «Una alta al precio inicial del plan Essential 8 implica 89 € mensuales potenciales. Para calcular el beneficio necesitamos conocer costes y permanencia». |
| 4:20–5:00 | Abre **Visión de negocio**. Cambia entre cuota mensual, pago por resultado e híbrido. «Podemos ensayar precios y costes para valorar un piloto. El siguiente paso sería acordar sus objetivos, comprobar permisos y privacidad y conectar los proveedores oficiales». |

## Guion para el propietario · cinco minutos

- **0:00–1:00** · Elige **Gimnasio** y enseña el anuncio y la página. «¿Qué servicio quisieras llenar primero? Vamos a ver cómo se solicita una prueba». Completa el formulario con María Demo y `maria.demo@example.invalid`.
- **1:00–2:00** · Muestra el contacto, el origen y la autorización. «El equipo puede saber quién preguntó y qué le interesaba». Consulta el precio y pide una clase. Si aparece una derivación, responde como comercial.
- **2:00–3:00** · Elige la sesión, confirma y abre el calendario. «Aquí ves el entrenador y las plazas disponibles. Esta persona tiene una reserva». Vuelve y avanza el reloj.
- **3:00–4:00** · Registra asistencia, interés y alta en tres acciones separadas. «Si alguien falta, podemos ofrecer otra fecha. La confirmación comercial depende del centro».
- **4:00–5:00** · Abre **Portal del propietario**, **Simulador económico** y **Descargar resumen PDF**. «Estos son los resultados de la sesión. Cambiemos el presupuesto y la permanencia para entender cómo se mueve la contribución estimada». Evita prometer ventas o ahorro de tiempo.

## Otros escenarios

- **Llenar plazas libres** · Balance Studio. Selecciona la franja de menor ocupación, revisa la propuesta ficticia y recorre el formulario y la reserva. Se trabaja con una persona por ejecución. Los resultados comparan el aforo anterior y posterior.
- **Recuperar contactos** · Power Club. Elige una ficha autorizada de más de dos semanas. Los contactos sin autorización de WhatsApp aparecen deshabilitados. La plantilla de recuperación abre una conversación vinculada a la ficha existente. Prueba la baja para detener el recorrido.
- **Cuando no hay respuesta** · Completa el formulario con autorización y avanza en bloques de 24 horas hasta que la secuencia del centro finalice. Revisa las tareas y los mensajes simulados.
- **Intervención humana** · Envía la consulta sobre la autocaravana. Comprueba la pausa del asistente, el aviso y el responsable. Edita la respuesta manual y continúa hacia las plazas.

## Aislamiento, revisión y reinicio

Cada ejecución parte de ejemplos del proyecto y conserva instantáneas en IndexedDB bajo `fitgrowth-presentaciones`. El historial se filtra por público y se limita al navegador y dispositivo actuales. En equipos compartidos utiliza un perfil temporal. Si el almacenamiento está bloqueado o lleno, una advertencia indica que se continúa en memoria. Una sesión recuperada conserva el tiempo de la simulación original.

**Anterior** permite revisar una instantánea. **Siguiente** recupera la decisión ya tomada. Elegir otra opción pide confirmación antes de sustituir el futuro de esa sesión. **Salir** vuelve al centro. **Reiniciar demostración** solicita confirmación y restaura la instantánea inicial del recorrido seleccionado. Para obtener fechas nuevas inicia otra sesión.

En modo local, la presentación para socio ofrece conservar solo el contacto como oportunidad nueva, previa confirmación, sin autorización comercial ni reservas. El espacio compartido excluye esta importación. Las sesiones de exploración se descartan al volver. El cambio de público es una vista de presentación, sin permisos reales de propietario.

## Verificación y límites

Las pruebas de dominio en `tests/demo-session.test.mjs` cubren el recorrido principal, la autorización, la baja, la recuperación, la derivación, el cambio de fecha, el aforo y los recordatorios. Las pruebas de navegador en `e2e/demo.spec.ts` cubren el recorrido principal, descarga de PDF, revisión, recuperación, reinicio, vista móvil oscura y baja. Se ejecutan con `npm test` y, tras `npm run build`, `npm run test:e2e`.

El formulario es una adaptación de la plantilla del centro. La vista del flujo reproduce el registro de ejecución. El recordatorio de 24 horas puede quedar fuera de plazo en sesiones próximas. Los horarios se muestran en hora de Madrid. La presentación utiliza imágenes locales y datos de ejemplo. WhatsApp, anuncios, reloj, facturación y pagos son simulados. El PDF resume el recorrido y omite la economía de la agencia. Los costes por alta y tiempos de trabajo quedan sin estimar cuando faltan datos. Véase [Preparación para producción](PRODUCTION_READINESS.md).
