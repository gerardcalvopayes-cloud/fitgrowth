# FitGrowth

SaaS de demostración para la gestión comercial multigimnasio. Funciona sin servicios externos y persiste los cambios no sensibles en `localStorage`.

## Desarrollo

```bash
npm install
npm run dev
```

Abre [http://localhost:3000](http://localhost:3000).

## Verificación

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

## Calendario y reservas de demostración

En **Calendario** puedes gestionar sesiones y series, servicios, entrenadores y salas. Desde la ficha del contacto o una conversación puedes abrir **Reservar clase**. Los portales de ejemplo están en `/reservar/urban-training`, `/reservar/balance-studio` y `/reservar/power-club`.

El motor valida horarios del gimnasio, disponibilidades, bloqueos, solapamientos, aforo y plazas de prueba al seleccionar y confirmar. Una reserva pendiente conserva la plaza durante el plazo configurado. Una oferta de lista de espera la retiene durante un máximo de dos horas y requiere aceptación. Consulta y registro de envíos usan datos ficticios.

Las modificaciones se conservan en este navegador. Los recordatorios avanzan mediante un reloj virtual. El proveedor de calendario es simulado y el contrato de reservas deja la validación transaccional para un futuro repositorio compartido. Usa exclusivamente datos ficticios en el portal.

## Conversaciones de demostración

En **Conversaciones → Simulador de captación**, elige un escenario e inicia una sesión con un contacto ficticio. Para demostrar la secuencia comercial, selecciona **No responde al primer mensaje**, conserva el consentimiento ficticio y avanza el reloj desde la **Vista de agencia**.

El simulador se mantiene aislado hasta guardar explícitamente una copia en el CRM. El proveedor local aplica las reglas, registra el historial y conserva el estado de la demo en el navegador. Las pruebas utilizan Node.js 22.22.

Los adaptadores futuros deben verificar los webhooks en servidor, resolver cada cuenta y número al gimnasio correcto, deduplicar eventos en almacenamiento compartido y gestionar reintentos, ventanas de conversación y plantillas aprobadas. Esta fase utiliza exclusivamente el proveedor simulado.

## Automatizaciones de demostración

En **Automatizaciones → Biblioteca** aplica una plantilla a un gimnasio y revisa sus referencias en el editor. **Simular** abre el laboratorio para recorrer ambas ramas de una condición, avanzar el reloj o inyectar eventos sin alterar el CRM compartido. **Publicar y activar** crea una versión inmutable. El borrador se guarda en el navegador.

Los eventos de los módulos existentes se recogen al actualizar el estado de la aplicación. Las esperas se guardan y avanzan desde el laboratorio o el historial de ejecuciones. Los eventos que requieren futuros módulos o un programador se pueden inyectar en el laboratorio. El motor local procesa una ronda por cambio de usuario para acotar la propagación entre flujos. Los contratos de persistencia y programación están en `lib/automations/model.ts` para una futura ejecución en servidor.
