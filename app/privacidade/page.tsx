import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Política de Privacidade | SonetoPac',
  description: 'Como o SonetoPac usa os dados no registro de encomendas e nos avisos por WhatsApp.',
};

export default function PrivacyPage() {
  return (
    <main className="mx-auto w-full max-w-3xl px-6 py-10 sm:py-14">
      <h1 className="text-3xl font-bold tracking-tight">Política de Privacidade do SonetoPac</h1>
      <p className="mt-4 leading-relaxed">
        O SonetoPac apoia a portaria do Condomínio Soneto no registro, na guarda e na entrega
        de encomendas. A administração do condomínio é o ponto de contato dos titulares para
        assuntos de privacidade relacionados a essas atividades.
      </p>

      <div className="mt-8 space-y-8 leading-relaxed">
        <section aria-labelledby="dados">
          <h2 id="dados" className="text-xl font-semibold">Dados usados no serviço</h2>
          <p className="mt-2">
            A portaria registra o nome do destinatário, a unidade, o protocolo, a data de
            recebimento e os dados da encomenda, incluindo a foto da embalagem. Na retirada,
            o sistema pode registrar a identificação e a assinatura de quem retirou a
            encomenda. As contas da equipe usam dados de identificação e registros de acesso
            e de operações para segurança e auditoria.
          </p>
        </section>

        <section aria-labelledby="whatsapp">
          <h2 id="whatsapp" className="text-xl font-semibold">Avisos por WhatsApp</h2>
          <p className="mt-2">
            O aviso pelo WhatsApp depende da autorização registrada pelo morador. Para
            enviar o aviso, o SonetoPac transmite à plataforma WhatsApp Business da Meta
            o número de telefone, o nome e o protocolo. O sistema pode receber da Meta
            informações sobre o envio, a entrega, a leitura ou a falha da mensagem.
            Você pode retirar a autorização a qualquer momento com a administração
            do condomínio e continuar a retirar suas encomendas na portaria.
          </p>
        </section>

        <section aria-labelledby="armazenamento">
          <h2 id="armazenamento" className="text-xl font-semibold">Acesso, armazenamento e retenção</h2>
          <p className="mt-2">
            O acesso aos registros, às fotos e às assinaturas depende de autenticação e
            das permissões da equipe. O aplicativo é hospedado na Vercel e utiliza
            serviços de banco de dados e armazenamento para manter os registros.
            A administração do condomínio informa os prazos de guarda aplicáveis e atende
            a solicitações de eliminação, observadas as hipóteses de conservação previstas
            em lei.
          </p>
        </section>

        <section aria-labelledby="direitos">
          <h2 id="direitos" className="text-xl font-semibold">Seus direitos e como entrar em contato</h2>
          <p className="mt-2">
            Para consultar seus dados, pedir correção, solicitar informações sobre o uso
            ou o compartilhamento, pedir anonimização, bloqueio ou eliminação, obter
            portabilidade quando aplicável ou revogar a autorização de WhatsApp, procure a
            administração do Condomínio Soneto pelos canais do condomínio ou presencialmente
            na portaria. Você também pode exercer os demais direitos previstos no art. 18
            da LGPD e apresentar uma petição à Autoridade Nacional de Proteção de Dados.
          </p>
        </section>
      </div>
    </main>
  );
}
