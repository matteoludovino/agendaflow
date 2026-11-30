import type { Metadata } from "next"
import Link from "next/link"
import { contactEmail } from "@/lib/legal"

export const metadata: Metadata = { title: "Política de privacidade" }

export default function PrivacyPage() {
  const email = contactEmail()
  return (
    <article>
      <h1>Política de privacidade</h1>
      <p>
        Esta política explica quais dados o AgendaFlow trata, por quê, com quem os compartilha e
        como você exerce seus direitos, nos termos da Lei Geral de Proteção de Dados (Lei nº
        13.709/2018, LGPD).
      </p>

      <h2>1. Quem é quem</h2>
      <ul>
        <li>
          <strong>Profissionais</strong> são as pessoas que criam conta para receber agendamentos.
          Para os dados da conta deles, o AgendaFlow é o <strong>controlador</strong>.
        </li>
        <li>
          <strong>Clientes</strong> são as pessoas que agendam na página de um profissional. Os
          dados que elas informam são do profissional, que é o <strong>controlador</strong>; o
          AgendaFlow os trata em nome dele, como <strong>operador</strong>.
        </li>
      </ul>

      <h2>2. Dados que tratamos</h2>
      <p>
        <strong>De profissionais:</strong> nome, e-mail, senha (guardada só como hash bcrypt, nunca
        em texto), telefone, bio e foto (quando a conta é do Google), fuso horário, serviços,
        horários, datas bloqueadas, notificações e o plano. Na assinatura, guardamos os
        identificadores de cliente e de assinatura do Stripe; os dados do cartão ficam só com o
        Stripe.
      </p>
      <p>
        <strong>De clientes:</strong> nome, e-mail, telefone e observações informados no
        agendamento, além do serviço, da data e da situação do agendamento.
      </p>
      <p>
        <strong>De quem acessa:</strong> o endereço IP de quem tenta agendar, guardado só como
        contador por até 24 horas para impedir abuso (envio em massa de agendamentos e e-mails).
      </p>

      <h2>3. Para que usamos e com que base legal</h2>
      <ul>
        <li>
          Prestar o serviço: criar a conta, mostrar a agenda, registrar agendamentos e enviar
          confirmações, lembretes e avisos de cancelamento ou remarcação (execução de contrato, art.
          7º, V).
        </li>
        <li>Cobrar a assinatura dos planos pagos (execução de contrato, art. 7º, V).</li>
        <li>
          Proteger o serviço e as pessoas contra abuso, com limite de tentativas por IP e por e-mail
          (legítimo interesse, art. 7º, IX).
        </li>
        <li>Cumprir obrigações legais e regulatórias (art. 7º, II).</li>
      </ul>
      <p>Não vendemos dados, não fazemos publicidade e não usamos ferramentas de rastreamento.</p>

      <h2>4. Com quem compartilhamos</h2>
      <p>Só com os fornecedores que fazem o serviço funcionar, cada um para a sua parte:</p>
      <ul>
        <li>Vercel (hospedagem da aplicação);</li>
        <li>Neon (banco de dados PostgreSQL);</li>
        <li>Stripe (pagamento das assinaturas);</li>
        <li>Resend (envio de e-mails);</li>
        <li>Google (login com conta Google, para quem escolher essa opção).</li>
      </ul>
      <p>
        Esses fornecedores podem tratar dados fora do Brasil, com as salvaguardas de seus contratos
        (art. 33 da LGPD). Os dados de um cliente são visíveis apenas para o profissional com quem
        ele agendou.
      </p>

      <h2>5. Por quanto tempo</h2>
      <ul>
        <li>Dados da conta e agendamentos: enquanto a conta existir.</li>
        <li>Contadores de tentativas por IP e e-mail: até 24 horas.</li>
        <li>
          Registros de pagamento: o Stripe os mantém pelo prazo que a lei exige dele, mesmo depois
          que a conta é excluída.
        </li>
      </ul>

      <h2>6. Seus direitos</h2>
      <p>
        Você pode pedir confirmação de tratamento, acesso, correção, anonimização, portabilidade,
        eliminação e informações sobre compartilhamento, e revogar consentimentos (art. 18 da LGPD).
      </p>
      <ul>
        <li>
          <strong>Profissionais</strong> corrigem seus dados em Configurações e podem{" "}
          <strong>excluir a conta</strong> a qualquer momento, também em Configurações: a assinatura
          é cancelada no Stripe e a conta, os serviços, os horários e os agendamentos são apagados.
        </li>
        <li>
          <strong>Clientes</strong> podem cancelar o próprio agendamento pelo link do e-mail de
          confirmação e, para os demais pedidos, falar com o profissional, que controla esses dados
          {email ? (
            <>
              , ou conosco em <a href={`mailto:${email}`}>{email}</a>
            </>
          ) : null}
          .
        </li>
      </ul>

      <h2>7. Cookies</h2>
      <p>
        Usamos apenas um cookie essencial, que mantém o profissional conectado. A preferência de
        tema e o estado da barra lateral ficam no armazenamento do próprio navegador.
      </p>

      <h2>8. Segurança</h2>
      <p>
        O tráfego é cifrado (HTTPS), senhas são guardadas como hash, os links de gestão enviados a
        clientes são assinados e não podem ser adivinhados, e cada profissional só acessa a própria
        agenda.
      </p>

      <h2>9. Mudanças</h2>
      <p>
        Se esta política mudar, a data abaixo muda junto. Mudanças relevantes serão avisadas aos
        profissionais por e-mail ou no painel. Veja também os{" "}
        <Link href="/termos">termos de uso</Link>.
      </p>
    </article>
  )
}
