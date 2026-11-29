# AgendaFlow

Plataforma de agendamento online para profissionais autônomos.

## Stack

- **Framework**: Next.js 15 (App Router)
- **Linguagem**: TypeScript
- **Estilo**: TailwindCSS + shadcn/ui
- **Banco**: PostgreSQL via Neon.tech
- **ORM**: Prisma
- **Auth**: NextAuth.js v5
- **Pagamentos**: Stripe
- **E-mail**: Resend

## Setup

Requisitos: Node 22 e Docker.

```bash
npm ci                          # instala e gera o Prisma Client
docker compose up -d            # PostgreSQL 17 na porta 5442
cp .env.example .env            # ajuste DATABASE_URL para o banco local:
                                # postgresql://agendaflow:agendaflow@localhost:5442/agendaflow
npx prisma migrate deploy       # cria as tabelas
npm run dev                     # http://localhost:3000
```

Sem as chaves do Stripe, do Resend e do Google o app roda com cadastro por e-mail e senha; checkout,
e-mails e login com Google ficam indisponíveis. No `.env`, defina também `AUTH_SECRET`
(`openssl rand -base64 32`).

## Comandos úteis

```bash
npm run lint          # ESLint, sem avisos permitidos
npm run type-check    # TypeScript
npm run format        # Prettier
npm test              # testes de unidade e de integração (PostgreSQL local, banco agendaflow_test)
npm run build         # build de produção
npx prisma migrate dev --name <nome>   # nova migração após mudar o schema
```

O CI (GitHub Actions) roda tudo isso a cada push, confere que as migrações batem com o schema e,
na `main`, aplica as migrações em produção (segredo `PRODUCTION_DIRECT_DATABASE_URL`).

## Estrutura de pastas

```
src/
├── actions/          # Server Actions (mutations)
├── app/              # Pages e layouts (App Router)
│   ├── (auth)/       # Login, Register
│   ├── (dashboard)/  # Área logada
│   └── (booking)/    # Página pública de agendamento
├── components/
│   ├── layout/       # Sidebar, Header, Nav
│   ├── dashboard/    # StatsCard, etc.
│   ├── shared/       # EmptyState, PageHeader, etc.
│   └── ui/           # shadcn/ui (gerado)
├── hooks/            # React hooks customizados
├── lib/
│   ├── auth.ts       # NextAuth config completa
│   ├── auth.config.ts # Config edge-safe (middleware)
│   ├── prisma.ts     # Singleton Prisma Client
│   ├── utils.ts      # Helpers (cn, formatters)
│   ├── constants/    # Plans, config
│   └── validations/  # Schemas Zod
└── types/            # Tipos globais e extensões
```

## Planos

| Funcionalidade                      | Free | Pro (R$49) | Business (R$99) |
| ----------------------------------- | ---- | ---------- | --------------- |
| Serviços                            | 3    | Ilimitado  | Ilimitado       |
| Agendamentos/mês                    | 20   | 200        | Ilimitado       |
| Link personalizado                  | ❌   | ✅         | ✅              |
| Lembrete por e-mail na véspera      | ❌   | ✅         | ✅              |
| Página sem a marca AgendaFlow       | ❌   | ✅         | ✅              |
| Cliente cancela e remarca pelo link | ✅   | ✅         | ✅              |

Os lembretes saem de um cron diário da Vercel (`/api/cron/reminders`, 12:00 UTC), que exige a variável
`CRON_SECRET`.

## Deploy

Recomendado: [Vercel](https://vercel.com) + [Neon.tech](https://neon.tech)

1. Push para GitHub
2. Importe o repositório no Vercel
3. Configure as variáveis de ambiente
4. Vercel executa `prisma generate` automaticamente no build
