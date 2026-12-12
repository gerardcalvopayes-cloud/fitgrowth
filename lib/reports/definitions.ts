import type { MetricDefinition, MetricId } from "./model";

function metric(name: string, formula: string, source: string, period: string, unit: MetricDefinition["unit"], exclusions: string, filters = "Gimnasio y filtros compatibles") {
  return { name, formula, source, period, unit, exclusions, filters, unknown: "Sin denominador o fuente aplicable se muestra como no disponible." };
}
export const definitions: Record<MetricId, MetricDefinition> = {
  gyms: metric("Gimnasios activos", "Centros con estado activo", "Gimnasios", "Estado actual", "count", "Centros pausados o archivados", "Gimnasio"),
  contacts: metric("Contactos captados", "Contactos CRM únicos", "CRM", "Fecha de captación", "count", "Recorridos de prueba aislados"),
  handled: metric("Contactos atendidos", "Captados con actividad comercial o etapa de atención", "CRM", "Cohorte de captación", "count", "Contactos sin evidencia de atención"),
  qualified: metric("Contactos cualificados", "Captados con etapa comercial avanzada o contactados con puntuación de al menos 50", "CRM", "Cohorte de captación", "count", "Contactos sin señal de cualificación"),
  bookings: metric("Reservas realizadas", "Reservas válidas", "Calendario", "Fecha de solicitud registrada o inicio legado", "count", "Solicitudes pendientes, lista de espera y cancelaciones"),
  trials: metric("Pruebas realizadas", "Pruebas con asistencia registrada", "Calendario", "Fecha de sesión", "count", "Pruebas sin asistencia"),
  members: metric("Altas confirmadas", "Contactos únicos con alta registrada o cambio fechado a etapa ganada", "CRM", "Primera fecha de alta", "count", "Solicitudes de alta sin confirmar y altas repetidas"),
  conversion: metric("Conversión de la cohorte", "Contactos de la cohorte con alta hasta el corte / contactos captados", "CRM", "Captación en el periodo y altas hasta el cierre", "percent", "Altas de contactos de otros periodos"),
  spend: metric("Inversión publicitaria", "Suma de inversión simulada por campaña y día, sin duplicar niveles", "Marketing", "Fecha de inversión", "money", "Cuotas de agencia y costes no publicitarios", "Gimnasio, campaña y periodo"),
  cpl: metric("Coste por contacto", "Inversión publicitaria / contactos únicos atribuidos", "Marketing y CRM", "Inversión y captación en el periodo", "money", "Contactos de campañas sin inversión registrada", "Gimnasio, campaña y periodo"),
  cpr: metric("Coste por reserva", "Inversión publicitaria / reservas válidas atribuidas", "Marketing y Calendario", "Inversión y reservas en el periodo", "money", "Reservas sin atribución a campañas con inversión", "Gimnasio, campaña y periodo"),
  advertisingCac: metric("CAC publicitario", "Inversión publicitaria / altas atribuidas", "Marketing y CRM", "Inversión y altas en el periodo", "money", "Altas sin atribución a campañas con inversión", "Gimnasio, campaña y periodo"),
  totalCac: metric("CAC total", "Costes de captación / nuevos socios confirmados del ámbito", "Marketing, costes del gimnasio y CRM", "Costes y altas en el periodo", "money", "Costes operativos internos de FitGrowth"),
  estimatedRevenue: metric("Facturación mensual adicional estimada", "Cuotas registradas de altas activas y cuota estimada para altas sin observación", "CRM y parámetros del gimnasio", "Altas confirmadas en el periodo", "money", "Bajas confirmadas"),
  recordedRevenue: metric("Ingresos registrados del gimnasio", "Suma de importes registrados para el gimnasio", "Registro comercial del gimnasio", "Fecha del ingreso", "money", "Proyecciones y cobros internos de FitGrowth"),
  response: metric("Tiempo medio de primera respuesta", "Media de minutos entre el primer mensaje entrante y el primer saliente entregado", "Conversaciones", "Fecha del primer mensaje entrante", "minutes", "Conversaciones sin respuesta registrada"),
  attendance: metric("Tasa de asistencia", "Asistencias / (asistencias + ausencias registradas)", "Calendario", "Fecha de sesión", "percent", "Reservas sin resultado de asistencia"),
  occupancy: metric("Ocupación", "Plazas ocupadas / plazas totales de las sesiones", "Motor de disponibilidad", "Fecha de sesión", "percent", "Sesiones canceladas", "Gimnasio, servicio y periodo"),
};
