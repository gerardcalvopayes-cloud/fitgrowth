import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

test("una captación ficticia llega al CRM con origen y conserva su gimnasio", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/p/urban-training/clase-gratuita?utm_source=instagram&utm_medium=paid_social&utm_id=camp_0");
  await expect(page.getByRole("heading", { name: "Clase de prueba gratuita" })).toBeVisible();
  await page.getByLabel("Nombre ficticio").fill("Captación QA");
  await page.getByLabel("Correo ficticio").fill("captacion-qa@example.invalid");
  await page.getByLabel("Servicio de interés").selectOption({ label: "Funcional" });
  await page.getByRole("button", { name: "Solicitar prueba" }).click();
  await expect(page.getByText("Hemos recibido tu solicitud")).toBeVisible();

  await page.goto("/crm?vista=contacts");
  const search = page.getByRole("textbox", { name: "Buscar contactos" });
  const contact = page.getByRole("button", { name: "Captación QA", exact: true });
  await search.fill("Captación QA");
  await expect(contact).toBeVisible();
  await contact.click();
  await page.getByRole("button", { name: "Actividad", exact: true }).click();
  await expect(page.getByText(/Formulario completado/)).toBeVisible();
  await page.keyboard.press("Escape");

  const gym = page.getByRole("combobox", { name: "Seleccionar gimnasio", exact: true });
  await gym.selectOption("gym_balance");
  await expect(contact).toHaveCount(0);
  await page.reload();
  await expect(gym).toHaveValue("gym_balance");
  await gym.selectOption("gym_urban");
  await search.fill("Captación QA");
  await expect(contact).toBeVisible();
});

test("un informe mensual finalizado se descarga como PDF", async ({ page }) => {
  await page.goto("/informes?seccion=Informes+mensuales");
  await page.getByRole("button", { name: "Nuevo informe" }).click();
  await page.getByLabel("Título del informe").fill("Informe mensual QA");
  await page.getByRole("button", { name: "Vista previa", exact: true }).click();
  await page.getByRole("button", { name: "Finalizar informe" }).click();
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Descargar PDF", exact: true }).click();
  const file = await pending;
  expect(file.suggestedFilename()).toMatch(/\.pdf$/i);
  const data = await readFile(await file.path());
  expect(data.subarray(0, 8).toString()).toBe("%PDF-1.4");
  expect(data.toString("latin1")).toContain("595 842");
  await page.reload();
  await expect(page.getByText("Informe mensual QA", { exact: true }).first()).toBeVisible();
});

test("la gestión económica admite un cobro parcial con decimales", async ({ page }) => {
  await page.goto("/gestion-economica?seccion=Ingresos");
  await page.getByRole("button", { name: /Nuevo ingreso|Registrar ingreso/ }).click();
  await page.getByLabel("Concepto del ingreso").fill("Ingreso económico QA");
  await page.getByLabel("Importe del ingreso (€)").fill("200,50");
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  const row = page.getByRole("row", { name: /Ingreso económico QA/ });
  await expect(row).toContainText("200,50");

  await page.goto("/gestion-economica?seccion=Cobros");
  await row.getByRole("button", { name: "Registrar movimiento" }).click();
  await page.getByLabel("Importe del movimiento (€)").fill("50,25");
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(row).toContainText("50,25");
  await expect(row).toContainText("150,25");
});

test("la vista pública de un gimnasio expone su informe demostrativo", async ({ page }) => {
  const response = await page.goto("/resultados/gym_urban");
  expect(response?.status()).toBe(200);
  await expect(page.getByText("Urban Training", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Gestión económica" })).toHaveCount(0);
  await expect(page.getByText("Balance Studio", { exact: true })).toHaveCount(0);
  expect((await page.goto("/resultados/gimnasio-desconocido"))?.status()).toBe(404);
});

for (const width of [320, 375, 430, 768, 1024, 1440, 1920]) {
  test(`la navegación conserva el ancho de pantalla a ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const errors: Error[] = [];
    page.on("pageerror", error => errors.push(error));
    await page.goto("/dashboard");
    await expect(page.getByRole("heading", { name: "Pulso de la agencia" })).toBeVisible();
    const open = page.getByRole("button", { name: "Abrir navegación" });
    if (width < 1024) await open.click();
    await page.getByRole("link", { name: "Informes", exact: true }).click();
    await expect(page).toHaveURL(/\/informes/);
    await expect(page.getByRole("main")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    expect(errors).toEqual([]);
  });
}

test("crear un gimnasio inicializa sus módulos y permite recuperar la copia", async ({ page }) => {
  await page.goto("/gimnasios");
  await page.getByRole("button", { name: "Nuevo gimnasio" }).click();
  const dialog = page.getByRole("dialog");
  for (const [label, value] of Object.entries({
    "Nombre comercial": "Estudio QA", "Tipo de gimnasio": "Pilates", "Correo electrónico": "qa@example.invalid",
    "Teléfono": "+34 000 000 123", "Dirección": "Calle de prueba 12", "Página web": "estudio.example",
    "Servicios (separados por comas)": "Pilates, Movilidad", "Descripción": "Estudio de entrenamiento para demostraciones.",
    "Cuota mensual (€)": "65", "Apertura de lunes a viernes": "08:00", "Cierre de lunes a viernes": "20:00",
  })) await dialog.getByLabel(label).fill(value);
  await dialog.getByRole("button", { name: "Crear gimnasio" }).click();
  await expect(dialog).toHaveCount(0);
  const gym = page.getByRole("combobox", { name: "Seleccionar gimnasio", exact: true });
  await gym.selectOption({ label: "Estudio QA" });
  await page.goto("/crm");
  await expect(gym.locator("option:checked")).toHaveText("Estudio QA");
  await page.goto("/configuracion");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exportar JSON" }).click();
  const path = await (await download).path();
  const { data } = JSON.parse(await readFile(path, "utf8"));
  const created = data.gyms.find((item: { name: string }) => item.name === "Estudio QA");
  expect(created.rates[0].price).toBe(65);
  expect(data.pipelineStages.filter((item: { gymId: string }) => item.gymId === created.id).length).toBeGreaterThan(1);
  expect(data.calendar.settings.find((item: { gymId: string }) => item.gymId === created.id).hours[0].open).toBe("08:00");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Elegir copia JSON" }).click();
  await (await chooser).setFiles({ name: "copia.json", mimeType: "application/json", buffer: await readFile(path) });
  await page.getByRole("button", { name: "Importar copia" }).click();
  await page.getByRole("button", { name: "Importar y reemplazar" }).click();
  await expect(page.getByText("Copia de demostración importada")).toBeVisible();
});

test("el tema oscuro persiste al recargar y se puede volver al sistema", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page.getByText("Pulso de la agencia")).toBeVisible();
  const theme = page.getByRole("button", { name: "Cambiar tema" });
  await theme.click();
  await page.getByRole("menuitemradio", { name: "Oscuro" }).click();
  await page.reload();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await theme.click();
  await page.getByRole("menuitemradio", { name: "Sistema" }).click();
  await theme.click();
  await expect(page.getByRole("menuitemradio", { name: "Sistema" })).toHaveAttribute("aria-checked", "true");
});

test("el portal reserva una sesión y registra el contacto en el CRM local", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/reservar/urban-training");
  await page.getByRole("button", { name: /Funcional/ }).first().click();
  const next = page.getByRole("button", { name: "Continuar" });
  await next.click();
  await page.locator("form button[type=button]").first().click();
  await next.click();
  await page.locator("form button[aria-pressed]").first().click();
  await next.click();
  await page.getByLabel("Nombre ficticio").fill("Reserva QA");
  await page.getByLabel("Correo ficticio").fill("reserva@example.invalid");
  await page.getByLabel(/Acepto las condiciones/).check();
  await page.getByRole("button", { name: "Confirmar solicitud" }).click();
  await expect(page.getByText("Reserva confirmada")).toBeVisible();
  await page.goto("/crm?vista=contacts");
  await page.getByLabel("Buscar contactos").fill("Reserva QA");
  await expect(page.getByRole("button", { name: "Reserva QA", exact: true })).toBeVisible();
});

test("los módulos principales se abren en móvil", async ({ page }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 375, height: 812 });
  const errors: Error[] = [];
  page.on("pageerror", error => errors.push(error));
  for (const route of ["gimnasios", "crm", "conversaciones", "automatizaciones", "calendario", "landing-pages", "campanas", "informes", "gestion-economica", "configuracion"]) {
    const response = await page.goto("/" + route);
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("main")).toBeVisible();
    await expect.poll(async () => (await page.getByRole("main").innerText()).length).toBeGreaterThan(80);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), route).toBeLessThanOrEqual(375);
  }
  expect(errors).toEqual([]);
});
