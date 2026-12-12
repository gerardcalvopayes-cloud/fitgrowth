# Preparación para producción

**Uso previsto de esta versión** — demostración con datos ficticios. El despliegue comercial requiere resolver y probar los siguientes puntos de la fase 11.

| Área | Condición de aceptación |
| --- | --- |
| Identidad y aislamiento | Sustituir la clave común por cuentas, revocación y roles de agencia, agente y propietario. Comprobar en servidor que un usuario de otro gimnasio carece de acceso incluso mediante URL directa. |
| Datos | Evaluar Supabase frente al PostgreSQL actual de Neon. Diseñar tablas por organización y gimnasio con claves externas, restricciones únicas y Row Level Security. Probar migración, conciliación y reversión en una copia. |
| Archivos | Separar biblioteca privada y publicaciones, validar contenido y tamaño, usar permisos y caducidad, incluir objetos en restauraciones. |
| Reservas y automatización | Transacciones de aforo compartido, concurrencia, zona horaria, tareas duraderas, cancelación por baja, reintentos y deduplicación. Verificar sincronización con calendarios externos. |
| Canales | Configurar API oficial de WhatsApp, plantillas, permisos de Meta Ads y webhooks firmados por cuenta. Registrar entrega, retirada de consentimiento y fallos sin exponer datos sensibles. |
| Economía | Probar proveedor de pagos en entorno de ensayo, conciliación, reembolsos y numeración. Validar facturación y obligaciones aplicables antes de emitir documentos reales. |
| Privacidad y operaciones | Revisar finalidad, base de tratamiento, retención, derechos y contratos. Probar copias cifradas y restauración. Definir tiempos de recuperación, alertas, trazas, responsables y respuesta a incidentes. |

## Alojamiento y publicación

Vercel reserva Hobby al uso personal o no comercial. Verificar el plan efectivo del proyecto, el uso permitido y las cuotas de funciones, almacenamiento y tráfico antes de ofrecer el servicio. El plan de la cuenta queda sin verificar en esta revisión. [Condiciones de Vercel](https://vercel.com/legal/terms)

Mantener entornos y credenciales separados. Probar dos sesiones concurrentes en una base desechable y comprobar que la revisión obsoleta se rechaza. Validar sesión caducada, publicación, envío, atribución, descarga de informes y restauración. Registrar el commit anterior y ensayar la reversión de aplicación y datos por separado.
