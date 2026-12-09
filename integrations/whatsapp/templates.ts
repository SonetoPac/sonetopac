export const PACKAGE_ARRIVED_TEMPLATE = {
  name: 'sonetopac_encomenda_recebida',
  language: 'pt_BR',
  category: 'UTILITY',
  components: [
    {
      type: 'BODY',
      text: 'Olá, {{1}}! Sua encomenda chegou na portaria (Unidade {{2}}). Código: {{3}}. Por favor, retire na portaria.',
      example: {
        body_text: [['Maria', '101', 'SP-2026-0001']],
      },
    },
  ],
} as const;

export function renderPackageArrivedPreview(
  recipientName: string,
  apartmentLabel = '101',
  packageCode = 'SP-2026-0001'
): string {
  return `Olá, ${recipientName}! Sua encomenda chegou na portaria (Unidade ${apartmentLabel}). Código: ${packageCode}. Por favor, retire na portaria.`;
}
