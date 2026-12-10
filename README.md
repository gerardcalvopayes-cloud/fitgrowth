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
