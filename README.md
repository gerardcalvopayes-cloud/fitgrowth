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

## Conversaciones de demostración

En **Conversaciones → Simulador de captación**, elige un escenario e inicia una sesión con un contacto ficticio. Para demostrar la secuencia comercial, selecciona **No responde al primer mensaje**, conserva el consentimiento ficticio y avanza el reloj desde la **Vista de agencia**.

El simulador se mantiene aislado hasta guardar explícitamente una copia en el CRM. El proveedor local aplica las reglas, registra el historial y conserva el estado de la demo en el navegador. Las pruebas utilizan Node.js 22.22.

Los adaptadores futuros deben verificar los webhooks en servidor, resolver cada cuenta y número al gimnasio correcto, deduplicar eventos en almacenamiento compartido y gestionar reintentos, ventanas de conversación y plantillas aprobadas. Esta fase utiliza exclusivamente el proveedor simulado.

## Automatizaciones de demostración

En **Automatizaciones → Biblioteca** aplica una plantilla a un gimnasio y revisa sus referencias en el editor. **Simular** abre el laboratorio para recorrer ambas ramas de una condición, avanzar el reloj o inyectar eventos sin alterar el CRM compartido. **Publicar y activar** crea una versión inmutable. El borrador se guarda en el navegador.

Los eventos de los módulos existentes se recogen al actualizar el estado de la aplicación. Las esperas se guardan y avanzan desde el laboratorio o el historial de ejecuciones. Los eventos que requieren futuros módulos o un programador se pueden inyectar en el laboratorio. El motor local procesa una ronda por cambio de usuario para acotar la propagación entre flujos. Los contratos de persistencia y programación están en `lib/automations/model.ts` para una futura ejecución en servidor.
