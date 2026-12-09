export const PACKAGE_ARRIVED_TEMPLATE = {
  name: 'sonetopac_encomenda_recebida',
  language: 'pt_BR',
  category: 'UTILITY',
  parameter_format: 'NAMED',
  components: [
    {
      type: 'HEADER',
      format: 'IMAGE',
    },
    {
      type: 'BODY',
      text: 'Sua encomenda chegou!{{nome}}',
      example: {
        body_text_named_params: [{ param_name: 'nome', example: 'Maria' }],
      },
    },
  ],
} as const;

export function renderPackageArrivedPreview(recipientName: string): string {
  return `Sua encomenda chegou!${recipientName}`;
}
