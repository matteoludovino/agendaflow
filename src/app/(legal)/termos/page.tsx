import type { Metadata } from "next"
import Link from "next/link"
import { BOOKING_CONFIG } from "@/lib/constants/config"

export const metadata: Metadata = { title: "Termos de uso" }

export default function TermsPage() {
  return (
    <article>
      <h1>Termos de uso</h1>
      <p>
        Estes termos valem para quem cria conta no AgendaFlow (profissionais) e para quem agenda
        pela página de um profissional (clientes). Ao usar o serviço, você concorda com eles e com a{" "}
        <Link href="/privacidade">política de privacidade</Link>.
      </p>

      <h2>1. O serviço</h2>
      <p>
        O AgendaFlow oferece uma página pública de agendamento, a gestão de horários e serviços e
        e-mails de confirmação e lembrete. O AgendaFlow não presta os serviços agendados: o
        atendimento, o preço e o pagamento dele são combinados entre profissional e cliente.
      </p>

      <h2>2. Conta do profissional</h2>
      <ul>
        <li>As informações da conta devem ser verdadeiras e mantidas atualizadas.</li>
        <li>O acesso é pessoal; você responde pelo uso da sua conta e pela guarda da sua senha.</li>
        <li>Você pode excluir a conta a qualquer momento, em Configurações.</li>
      </ul>

      <h2>3. Planos e cobrança</h2>
      <ul>
        <li>
          O plano Free é gratuito, com os limites descritos na página de planos. Pro e Business são
          assinaturas mensais cobradas pelo Stripe.
        </li>
        <li>
          Você pode cancelar a qualquer momento pelo portal de faturamento, sem multa. O plano pago
          continua até o fim do período já pago e então volta ao Free.
        </li>
        <li>
          Se um limite do plano for atingido (por exemplo, agendamentos no mês), novos agendamentos
          ficam indisponíveis até o mês seguinte ou até a mudança de plano.
        </li>
      </ul>

      <h2>4. Dados dos clientes</h2>
      <p>
        O profissional é o controlador dos dados que seus clientes informam e deve usá-los só para o
        atendimento, respeitando a LGPD. O AgendaFlow trata esses dados em nome dele, conforme a
        política de privacidade.
      </p>

      <h2>5. Agendamentos e cancelamentos</h2>
      <p>
        O cliente pode cancelar ou remarcar pelo link do e-mail de confirmação até{" "}
        {BOOKING_CONFIG.cancellationWindowHours} horas antes do horário. Depois disso, ou para
        qualquer outra política (sinal, multa, reembolso), vale o que o profissional combinar com o
        cliente.
      </p>

      <h2>6. Uso aceitável</h2>
      <p>É proibido usar o AgendaFlow para:</p>
      <ul>
        <li>enviar mensagens não solicitadas ou agendar em nome de terceiros sem autorização;</li>
        <li>
          contornar limites, testar vulnerabilidades sem autorização ou sobrecarregar o serviço;
        </li>
        <li>oferecer serviços ilegais ou publicar conteúdo que viole direitos de terceiros.</li>
      </ul>
      <p>Contas que violem estes termos podem ser suspensas ou excluídas.</p>

      <h2>7. Disponibilidade e responsabilidade</h2>
      <p>
        Trabalhamos para manter o serviço no ar e os dados íntegros, mas falhas de terceiros
        (hospedagem, e-mail, pagamento) podem acontecer. Na medida permitida por lei, o AgendaFlow
        não responde por perdas indiretas, como atendimentos não realizados por e-mail não entregue.
      </p>

      <h2>8. Mudanças e lei aplicável</h2>
      <p>
        Estes termos podem mudar; a data abaixo indica a versão em vigor. Aplica-se a legislação
        brasileira, incluindo o Código de Defesa do Consumidor quando cabível.
      </p>
    </article>
  )
}
