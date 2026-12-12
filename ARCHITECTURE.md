# Arquitectura de FitGrowth

## Lectura y escritura

El layout de App Router resuelve el modo en el servidor. AppProvider hidrata el espacio, valida el gimnasio elegido y ofrece los datos a las pantallas. AppShell administra la navegación y el tema. El filtro por gimnasio acota la vista y las operaciones de dominio. La autorización individual sigue pendiente.

En modo local, lib/storage.ts compara la versión serializada con la última lectura antes de escribir en localStorage. La validación comprueba la estructura y migra esquemas antiguos. Una copia incompatible se conserva y bloquea escrituras ordinarias. Una restauración explícita guarda un punto de recuperación cuando existe un estado previo. Las imágenes locales viven aparte en IndexedDB. La comparación entre pestañas reduce conflictos, aunque localStorage carece de transacciones entre pestañas.

En modo compartido, una clave de equipo da acceso al panel. Las actualizaciones del documento JSONB usan una revisión y una cola de cliente. Un conflicto obliga a recargar el estado. Las páginas públicas reciben la versión publicada y un catálogo reducido. El servidor revalida el envío y registra la captación en PostgreSQL. Las reservas del portal público siguen en el navegador. El portal de resultados sirve ejemplos por identificador.

## Recorrido de los datos

1. Un gimnasio define servicios, horario, tarifa y etapas. Los registros asociados utilizan gymId. El alta inicializa calendario, canales y asistente de prueba.
2. Una publicación conserva su versión. La atribución enlaza visita, campaña y envío. El CRM crea o vincula el contacto y conserva consentimiento y actividad.
3. Los cambios pasan por las reglas de automatización y la conciliación de seguimientos. El calendario revisa aforo y asocia la reserva con la sesión y el contacto.
4. El alta confirmada conserva su fecha histórica. Una regla contractual aplicable genera una comisión pendiente de revisión. Los pagos se registran como movimientos separados.
5. El dashboard y los informes usan periodos y ámbito. Se distingue la conversión de la cohorte de las altas ocurridas en un periodo. Un informe finalizado conserva una instantánea para exportar.

## Límites

El documento compartido se lee completo en el panel. El tamaño y la contención aumentan con el historial. Antes de escalar hay que separar entidades, autorizar operaciones en servidor y trasladar allí la ejecución programada. Véase [Preparación para producción](PRODUCTION_READINESS.md).
