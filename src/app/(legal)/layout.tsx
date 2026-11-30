import Link from "next/link"
import { APP_CONFIG } from "@/lib/constants/config"
import { contactEmail, LEGAL_UPDATED_AT } from "@/lib/legal"

export default function LegalLayout({ children }: { children: React.ReactNode }) {
  const email = contactEmail()
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between px-4">
          <Link href="/" className="text-sm font-semibold">
            {APP_CONFIG.name}
          </Link>
          <nav className="flex gap-4 text-sm text-muted-foreground">
            <Link href="/privacidade" className="hover:text-foreground">
              Privacidade
            </Link>
            <Link href="/termos" className="hover:text-foreground">
              Termos
            </Link>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-10 text-sm leading-relaxed text-muted-foreground [&_h1]:mb-2 [&_h1]:text-2xl [&_h1]:font-semibold [&_h1]:text-foreground [&_h2]:mb-2 [&_h2]:mt-8 [&_h2]:text-base [&_h2]:font-semibold [&_h2]:text-foreground [&_li]:ml-5 [&_li]:list-disc [&_p]:mb-3 [&_strong]:text-foreground [&_ul]:mb-3 [&_ul]:space-y-1">
        {children}
        <p className="mt-10 border-t border-border pt-4 text-xs">
          Atualizado em {LEGAL_UPDATED_AT}.
          {email && (
            <>
              {" "}
              Dúvidas e pedidos:{" "}
              <a href={`mailto:${email}`} className="underline">
                {email}
              </a>
              .
            </>
          )}
        </p>
      </main>
    </div>
  )
}
