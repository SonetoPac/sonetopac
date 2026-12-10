export const PACKAGE_ARRIVED_EXAMPLE = { nome: 'Maria Silva', codigo: 'SP-2026-0001' } as const;

export const LEGACY_PICKUP_REMINDER_TEMPLATE = 'sonetopac_encomenda_recebida';

export const PACKAGE_ARRIVED_TEMPLATE = {
  name: 'pacote',
  language: 'pt_BR',
  category: 'UTILITY',
  parameter_format: 'NAMED',
  components: [
    {
      type: 'BODY',
      text: 'Olá, {{nome}}. Informamos que uma nova encomenda em seu nome foi recebida e registrada pela portaria do condomínio sob o protocolo {{codigo}}. A retirada já está disponível na portaria durante o horário de atendimento. Caso não reconheça esta entrega, entre em contato com a administração.',
      example: {
        body_text_named_params: [
          { param_name: 'nome', example: PACKAGE_ARRIVED_EXAMPLE.nome },
          { param_name: 'codigo', example: PACKAGE_ARRIVED_EXAMPLE.codigo },
        ],
      },
    },
  ],
} as const;

export function renderPackageArrivedPreview(
  recipientName: string = PACKAGE_ARRIVED_EXAMPLE.nome,
  packageCode: string = PACKAGE_ARRIVED_EXAMPLE.codigo
): string {
  return PACKAGE_ARRIVED_TEMPLATE.components[0].text.replace(
    /{{(nome|codigo)}}/g,
    (_, name) => (name === 'nome' ? recipientName : packageCode)
  );
}
