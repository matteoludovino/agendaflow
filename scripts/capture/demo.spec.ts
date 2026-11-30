import { execSync } from "node:child_process"
import { mkdirSync, rmSync } from "node:fs"
import path from "node:path"
import bcrypt from "bcryptjs"
import { PrismaClient } from "@prisma/client"
import { expect, test, type Page } from "@playwright/test"
import { BASE_URL, E2E_DATABASE_URL } from "../../playwright.config"

const FRAMES = path.resolve("test-results/gif-frames")
const GIF = path.resolve("docs/demo.gif")
const PASSWORD = "senha-forte-123"

let frame = 0
async function shoot(page: Page) {
  await page.mouse.move(0, 0)
  await page.waitForTimeout(500)
  await page.screenshot({ path: path.join(FRAMES, `${String(frame++).padStart(2, "0")}.png`) })
}

/** A weekday a few days ahead in São Paulo, "yyyy-MM-dd". */
function weekdayAhead(days: number): string {
  const day = new Date(Date.now() + days * 86_400_000)
  const local = () => new Date(day.toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }))
  while ([0, 6].includes(local().getDay())) day.setTime(day.getTime() + 86_400_000)
  return day.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" })
}

test("record the README demo", async ({ page, browser }) => {
  test.setTimeout(120_000)
  rmSync(FRAMES, { recursive: true, force: true })
  mkdirSync(FRAMES, { recursive: true })

  // A professional with a lunch break, three services and some history.
  const prisma = new PrismaClient({ datasourceUrl: E2E_DATABASE_URL })
  const email = `camila-${Date.now()}@demo.test`
  const slug = `camila-rocha-${Date.now().toString(36)}`
  const weekdays = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY"] as const
  const pro = await prisma.user.create({
    data: {
      email,
      slug,
      name: "Camila Rocha",
      bio: "Nail designer em Pinheiros. Atendimento com hora marcada.",
      passwordHash: await bcrypt.hash(PASSWORD, 10),
      onboardingDone: true,
      availability: {
        create: weekdays.flatMap((dayOfWeek) => [
          { dayOfWeek, startTime: "09:00", endTime: "12:00" },
          { dayOfWeek, startTime: "13:30", endTime: "18:00" },
        ]),
      },
      services: {
        create: [
          { name: "Manicure", duration: 45, priceCents: 4500, color: "#ec4899", order: 0 },
          {
            name: "Esmaltação em gel",
            duration: 90,
            priceCents: 12000,
            color: "#8b5cf6",
            order: 1,
          },
          { name: "Spa dos pés", duration: 60, priceCents: 7000, color: "#14b8a6", order: 2 },
        ],
      },
    },
    include: { services: true },
  })
  const gel = pro.services.find((s) => s.name === "Esmaltação em gel")!
  const clients = ["Beatriz Alves", "Rafael Mendes", "Juliana Costa"]
  for (const [i, name] of clients.entries()) {
    const startAt = new Date(`${weekdayAhead(i + 1)}T${12 + 2 * i}:00:00Z`)
    await prisma.appointment.create({
      data: {
        professionalId: pro.id,
        serviceId: pro.services[i].id,
        clientName: name,
        clientEmail: `cliente${i}@demo.test`,
        startAt,
        endAt: new Date(startAt.getTime() + pro.services[i].duration * 60_000),
        timezone: "America/Sao_Paulo",
        priceCents: pro.services[i].priceCents,
        status: i === 0 ? "CONFIRMED" : "PENDING",
      },
    })
  }
  await prisma.$disconnect()

  // 1–4: a client books from Camila's page.
  const client = await (
    await browser.newContext({
      baseURL: BASE_URL,
      locale: "pt-BR",
      viewport: { width: 1280, height: 800 },
      colorScheme: "light",
    })
  ).newPage()
  await client.goto(`/${slug}`)
  await expect(client.getByRole("heading", { name: "Camila Rocha" })).toBeVisible()
  await shoot(client)

  const day = weekdayAhead(4)
  await client.goto(`/${slug}/${gel.id}`)
  if (
    new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }).slice(0, 7) !==
    day.slice(0, 7)
  ) {
    await client.getByRole("button", { name: "Próximo mês" }).click()
  }
  await client.getByRole("button", { name: String(Number(day.slice(8))), exact: true }).click()
  await client.getByRole("button", { name: "13:30", exact: true }).click()
  await client.getByRole("button", { name: /Continuar com/ }).scrollIntoViewIfNeeded()
  await shoot(client)

  await client.getByRole("button", { name: /Continuar com/ }).click()
  await client.getByLabel("Nome completo").fill("Marina Silva")
  await client.getByLabel("E-mail").fill("marina@demo.test")
  await client.getByLabel("Telefone / WhatsApp").fill("(11) 98888-1234")
  await shoot(client)

  await client.getByRole("button", { name: "Confirmar agendamento" }).click()
  await expect(client.getByText("Agendamento confirmado!")).toBeVisible()
  await shoot(client)

  // 5: the link in the email: cancel or move without an account.
  await client.getByRole("link", { name: "Cancelar ou remarcar" }).click()
  await expect(client.getByRole("heading", { name: "Seu agendamento" })).toBeVisible()
  await shoot(client)

  // 6–7: Camila's side.
  await page.goto("/login")
  await page.getByLabel("E-mail").fill(email)
  await page.getByLabel("Senha", { exact: true }).fill(PASSWORD)
  await page.getByRole("button", { name: "Entrar", exact: true }).click()
  await expect(page).toHaveURL(/\/dashboard$/)
  await expect(page.getByText("Marina Silva").first()).toBeVisible()
  await shoot(page)

  await page.goto("/dashboard/availability")
  await expect(page.getByLabel("Segunda-feira: início do intervalo 2")).toHaveValue("13:30")
  await shoot(page)

  // Frames to a GIF: 2.5 s each, 960 px wide, one shared palette.
  execSync(
    `ffmpeg -y -loglevel error -framerate 0.4 -i "${FRAMES}/%02d.png" ` +
      `-vf "fps=0.4,scale=960:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128[p];[b][p]paletteuse=dither=bayer:bayer_scale=4" ` +
      `-loop 0 "${GIF}"`
  )
})
