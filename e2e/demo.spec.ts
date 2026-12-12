import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

function button(page: Page, name: string) {
  return page.getByRole("button", { name, exact: true });
}
async function capture(page: Page) {
  for (const name of [
    "Iniciar demostración",
    "Ver anuncio como cliente",
    "Completar con datos ficticios",
    "Solicitar prueba",
  ])
    await button(page, name).click();
  await expect(page.getByText("María Demo", { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/Instagram · paid_social/)).toBeVisible();
}
test("presentación completa, informe del propietario, revisión, recuperación y reinicio", async ({
  page,
}, info) => {
  test.setTimeout(100000);
  const errors: Error[] = [];
  page.on("pageerror", (error) => errors.push(error));
  await page.goto("/demo");
  await expect(button(page, "Iniciar demostración")).toBeEnabled();
  await page.screenshot({ path: info.outputPath("centro.png") });
  const snapshot = () =>
    page.evaluate(() =>
      Object.fromEntries(Object.entries(localStorage).filter(([key]) => key.startsWith("fitgrowth"))),
    );
  const initial = await snapshot();
  await capture(page);
  await button(page, "Abrir ficha del contacto").click();
  await expect(page.getByRole("dialog")).toContainText("María Demo");
  await page.keyboard.press("Escape");
  await button(page, "Volver a la demostración").click();
  for (const name of [
    "Ver automatización",
    "Abrir conversación",
    "Me gustaría probar una clase.",
    "Consultar disponibilidad",
  ])
    await button(page, name).click();
  await page
    .getByRole("button", { name: /de prueba libres/ })
    .last()
    .click();
  await button(page, "Confirmar reserva").click();
  await button(page, "Anterior").click();
  await button(page, "Siguiente").click();
  await button(page, "Ver recordatorios").click();
  await button(page, "Próximo recordatorio").click();
  await expect(page.getByText(/simulado · Hola/).first()).toBeVisible();
  for (const name of [
    "Ir a la clase",
    "Ha asistido",
    "Me ha encantado y quiero apuntarme",
    "Confirmar alta comercial",
  ])
    await button(page, name).click();
  await expect(page.getByRole("heading", { name: "Nuevo socio conseguido" })).toBeVisible();
  await button(page, "Portal del propietario").click();
  await expect(page.getByText("Visión de negocio")).toHaveCount(0);
  await button(page, "Simulador económico").click();
  await expect(page.getByText("Optimista", { exact: true })).toBeVisible();
  const download = page.waitForEvent("download");
  await button(page, "Descargar resumen PDF").click();
  const pdf = (await readFile(await (await download).path())).toString("latin1");
  expect(pdf).toMatch(/^%PDF/);
  expect(pdf).not.toMatch(/Modelo hipot|Crecimiento de agencia|Costes del mes|Comisi/);
  await page.reload();
  await button(page, "Revisar").click();
  await expect(page.getByRole("heading", { name: "Nuevo socio conseguido" })).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await button(page, "Reiniciar demostración").click();
  await expect(button(page, "Ver anuncio como cliente")).toBeVisible();
  expect(await snapshot()).toEqual(initial);
  expect(errors).toEqual([]);
});
test("vista móvil oscura para gimnasio y retirada del consentimiento", async ({ page }, info) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/demo?publico=gimnasio");
  await expect(button(page, "Iniciar demostración")).toBeEnabled();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await expect(page.getByText("Visión de negocio")).toHaveCount(0);
  await page.screenshot({ path: info.outputPath("movil.png") });
  await capture(page);
  for (const name of ["Ver automatización", "Abrir conversación", "No quiero recibir más mensajes."])
    await button(page, name).click();
  await expect(page.getByText(/Consentimiento retirado/)).toBeVisible();
  await button(page, "Ver resultados").click();
  await expect(page.getByText("Visión de negocio")).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
});
