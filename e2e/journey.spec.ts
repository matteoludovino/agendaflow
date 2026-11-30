import { expect, test, type Page } from "@playwright/test"
import { BASE_URL } from "../playwright.config"

const PASSWORD = "senha-forte-123"

/** A weekday at least three days ahead, on the professional's clock (São Paulo). */
function bookableDay(): string {
  const day = new Date(Date.now() + 3 * 86_400_000)
  while (
    [0, 6].includes(
      new Date(day.toLocaleString("en-US", { timeZone: "America/Sao_Paulo" })).getDay()
    )
  ) {
    day.setTime(day.getTime() + 86_400_000)
  }
  return day.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" })
}

async function signUpAndOnboard(page: Page, name: string, email: string) {
  await page.goto("/register")
  await expect(page.getByRole("link", { name: "política de privacidade" })).toBeVisible()
  await page.getByLabel("Nome completo").fill(name)
  await page.getByLabel("E-mail").fill(email)
  await page.getByLabel("Senha", { exact: true }).fill(PASSWORD)
  await page.getByRole("button", { name: "Criar conta grátis" }).click()

  await expect(page).toHaveURL(/\/login/)
  await page.getByLabel("E-mail").fill(email)
  await page.getByLabel("Senha", { exact: true }).fill(PASSWORD)
  await page.getByRole("button", { name: "Entrar", exact: true }).click()

  await expect(page).toHaveURL(/\/onboarding$/)
  await page.getByRole("button", { name: "Continuar" }).click()

  // Monday gets a lunch break: 09:00–12:00 and 13:00–18:00.
  await expect(page).toHaveURL(/\/onboarding\/schedule/)
  await page.getByLabel("Segunda-feira: término do intervalo 1").fill("12:00")
  await page
    .locator("li", { hasText: "Segunda-feira" })
    .getByRole("button", { name: "Adicionar intervalo" })
    .click()
  await page.getByLabel("Segunda-feira: início do intervalo 2").fill("13:00")
  await page.getByLabel("Segunda-feira: término do intervalo 2").fill("18:00")
  await page.getByRole("button", { name: "Continuar" }).click()

  await expect(page).toHaveURL(/\/onboarding\/plan/)
  await page.getByRole("button", { name: "Começar grátis" }).click()
  await expect(page).toHaveURL(/\/dashboard$/)
}

test("a professional sets up; a client books, moves and cancels; the professional hears of it", async ({
  page,
  browser,
}) => {
  await signUpAndOnboard(page, "Ana Souza", `ana-${Date.now()}@e2e.test`)

  await page.goto("/dashboard/services")
  await page.getByRole("button", { name: "Novo serviço" }).click()
  const dialog = page.getByRole("dialog", { name: "Novo serviço" })
  await dialog.getByRole("textbox", { name: /Nome/ }).fill("Consulta")
  await dialog.getByRole("spinbutton", { name: /Preço/ }).fill("120.50")
  await dialog.getByRole("button", { name: "Criar serviço" }).click()
  await expect(page.getByText("R$ 120,50")).toBeVisible()

  const slug = (await page.getByRole("link", { name: "Página pública" }).getAttribute("href"))!

  // The client, in a browser of their own.
  const client = await (await browser.newContext({ baseURL: BASE_URL, locale: "pt-BR" })).newPage()
  await client.goto(slug)
  await expect(client.getByRole("heading", { name: "Ana Souza" })).toBeVisible()
  const serviceHref = (await client.getByRole("link", { name: /Consulta/ }).getAttribute("href"))!
  const serviceId = serviceHref.split("/").pop()

  const day = bookableDay()
  await client.goto(`${slug}/confirm?serviceId=${serviceId}&date=${day}&time=10:00`)
  await expect(client.getByText("10:00 (horário de Brasília)")).toBeVisible()
  await client.getByLabel("Nome completo").fill("Bruno Lima")
  await client.getByLabel("E-mail").fill(`bruno-${Date.now()}@e2e.test`)
  await client.getByRole("button", { name: "Confirmar agendamento" }).click()
  await expect(client.getByText("Agendamento confirmado!")).toBeVisible()

  // The same link the confirmation email carries.
  const calendarHref = await client
    .getByRole("link", { name: "Adicionar ao calendário" })
    .getAttribute("href")
  const ics = await client.request.get(calendarHref!)
  expect(ics.headers()["content-type"]).toContain("text/calendar")
  expect(await ics.text()).toContain(`DTSTART:${day.replaceAll("-", "")}T130000Z`)

  await client.getByRole("link", { name: "Cancelar ou remarcar" }).click()
  await expect(client.getByRole("heading", { name: "Seu agendamento" })).toBeVisible()
  await expect(client.getByText("Aguardando confirmação do profissional")).toBeVisible()

  // Move it to another time the same day (still more than 24 hours away, so it can be cancelled).
  await client.getByRole("button", { name: "Remarcar" }).click()
  const dayOfMonth = Number(day.slice(8))
  const shownMonth = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" })
  if (shownMonth.slice(0, 7) !== day.slice(0, 7)) {
    await client.getByRole("button", { name: "Próximo mês" }).click()
  }
  await client.getByRole("button", { name: String(dayOfMonth), exact: true }).click()
  await expect(client.getByRole("button", { name: "10:00", exact: true })).toBeVisible()
  await client.getByRole("button", { name: "11:00", exact: true }).click()
  await client.getByRole("button", { name: "Remarcar para 11:00" }).click()
  await expect(client.getByText("Agendamento remarcado.")).toBeVisible()
  await expect(client.getByText(/às 11:00/)).toBeVisible()

  // Then cancel it.
  await client.getByRole("button", { name: "Cancelar", exact: true }).click()
  await client.getByRole("button", { name: "Cancelar agendamento" }).click()
  await expect(client.getByText("Este agendamento foi cancelado.")).toBeVisible()

  await page.goto("/dashboard/notifications")
  const notifications = page.getByRole("main")
  await expect(
    notifications.getByText(/Bruno Lima agendou Consulta para .* às 10:00/)
  ).toBeVisible()
  await expect(
    notifications.getByText(/Bruno Lima remarcou Consulta de .* às 10:00 para .* às 11:00/)
  ).toBeVisible()
  await expect(notifications.getByText(/Bruno Lima cancelou Consulta/)).toBeVisible()
})

test("a forged client link is not found", async ({ page }) => {
  const response = await page.goto(
    "/agendamento/cmfake0000000000000000000.forgedsignature000000000000000"
  )
  expect(response?.status()).toBe(404)
})

test("a professional deletes their account", async ({ page }) => {
  const email = `zeca-${Date.now()}@e2e.test`
  await signUpAndOnboard(page, "Zeca Dias", email)

  await page.goto("/dashboard/settings")
  await page.getByRole("button", { name: "Excluir conta" }).click()
  const remove = page.getByRole("button", { name: "Excluir minha conta" })
  await expect(remove).toBeDisabled()
  await page.getByLabel(/Digite .* para confirmar/).fill(email)
  await remove.click()
  await expect(page).toHaveURL(`${BASE_URL}/`)

  await page.goto("/login")
  await page.getByLabel("E-mail").fill(email)
  await page.getByLabel("Senha", { exact: true }).fill(PASSWORD)
  await page.getByRole("button", { name: "Entrar", exact: true }).click()
  await expect(page).toHaveURL(/\/login/)
})
