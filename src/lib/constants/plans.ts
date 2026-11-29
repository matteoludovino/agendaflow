/** What each plan allows. Only what the app enforces belongs here, and in the features lists. */
export interface PlanLimits {
  services: number
  appointmentsPerMonth: number
  customSlug: boolean
  removeAgendaflowBranding: boolean
  /** Clients get an email reminder the day before. */
  reminderEmails: boolean
}

export interface PlanConfig {
  id: "FREE" | "PRO" | "BUSINESS"
  name: string
  price: number
  description: string
  featured?: boolean
  stripePriceId: string
  features: string[]
  limits: PlanLimits
}

export const PLANS: Record<string, PlanConfig> = {
  FREE: {
    id: "FREE",
    name: "Free",
    price: 0,
    description: "Para começar sem compromisso",
    stripePriceId: "",
    features: [
      "Até 3 serviços",
      "20 agendamentos/mês",
      "Página pública de agendamento",
      "E-mail de confirmação",
      "Link com o seu nome",
    ],
    limits: {
      services: 3,
      appointmentsPerMonth: 20,
      customSlug: false,
      removeAgendaflowBranding: false,
      reminderEmails: false,
    },
  },
  PRO: {
    id: "PRO",
    name: "Pro",
    price: 49,
    featured: true,
    description: "Para autônomos que levam a sério",
    stripePriceId: process.env.STRIPE_PRO_PRICE_ID ?? "",
    features: [
      "Serviços ilimitados",
      "200 agendamentos/mês",
      "Link personalizado",
      "Lembrete por e-mail na véspera",
      "Sua página sem a marca AgendaFlow",
    ],
    limits: {
      services: -1,
      appointmentsPerMonth: 200,
      customSlug: true,
      removeAgendaflowBranding: true,
      reminderEmails: true,
    },
  },
  BUSINESS: {
    id: "BUSINESS",
    name: "Business",
    price: 99,
    description: "Para agendas cheias, sem limite mensal",
    stripePriceId: process.env.STRIPE_BUSINESS_PRICE_ID ?? "",
    features: ["Tudo do Pro", "Agendamentos ilimitados"],
    limits: {
      services: -1,
      appointmentsPerMonth: -1,
      customSlug: true,
      removeAgendaflowBranding: true,
      reminderEmails: true,
    },
  },
}

export function canDo(plan: string, feature: keyof PlanLimits): boolean {
  const limits = PLANS[plan]?.limits
  if (!limits) return false
  const value = limits[feature]
  if (typeof value === "boolean") return value
  return value === -1 || value > 0
}

export function isWithinLimit(
  plan: string,
  feature: "services" | "appointmentsPerMonth",
  current: number
): boolean {
  const limit = PLANS[plan]?.limits[feature]
  if (limit === undefined) return false
  if (limit === -1) return true
  return current < limit
}

export function getPlanLabel(plan: string): string {
  return PLANS[plan]?.name ?? plan
}
