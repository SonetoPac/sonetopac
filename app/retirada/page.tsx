import { Suspense } from 'react';
import type { Metadata } from 'next';
import { formatDateBR } from '@/lib/utils/labels';
import { findPublicPickupPackage } from '@/modules/packages/pickup-link';

export const metadata: Metadata = {
  title: 'Retirada de encomenda | SonetoPac',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default function PickupLinkPage({ searchParams }: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  return (
    <main className="mx-auto w-full max-w-2xl space-y-4 px-4 py-8">
      <h1 className="text-2xl font-bold">Retirada de encomenda</h1>
      <Suspense fallback={<p>Carregando encomenda…</p>}>
        <PickupDetails searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function PickupDetails({ searchParams }: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const { token } = await searchParams;
  const pkg = typeof token === 'string' ? await findPublicPickupPackage(token) : null;
  if (!pkg) return <p>Este link está indisponível. Em caso de dúvida, consulte a portaria.</p>;

  const details = [
    ['Protocolo', pkg.protocol],
    ['Destinatário', pkg.recipientName],
    ['Apartamento', [pkg.apartmentSnapshot?.block, pkg.apartmentSnapshot?.number].filter(Boolean).join(' - ')],
    ['Recebida em', formatDateBR(pkg.receivedAt)],
    ['Recebida na portaria por', pkg.receivedByNameSnapshot],
    ['Transportadora', pkg.carrier],
    ['Código de rastreio', pkg.trackingCode],
    ['Tipo de pacote', pkg.packageType],
    ['Condição do pacote', pkg.packageCondition],
    ['Local de armazenamento', pkg.storageLocationCodeSnapshot],
    ['Observações', pkg.notes],
  ];

  return (
    <>
      <p>A encomenda está disponível para retirada na portaria.</p>
      <dl className="grid gap-3 rounded-xl border border-[var(--border)] p-4 sm:grid-cols-2">
        {details.map(([label, value]) => value && (
          <div key={label} className="min-w-0">
            <dt className="text-sm text-[var(--fg-muted)]">{label}</dt>
            <dd className="break-words font-medium">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="grid gap-3 sm:grid-cols-2">
        {pkg.photoIds.map((id, index) => (
          // eslint-disable-next-line @next/next/no-img-element -- The original photo is served by the revocable link.
          <img key={String(id)} src={`/api/public/retirada/${id}?token=${token}`}
            alt={`Foto ${index + 1} da encomenda`} className="w-full rounded-xl" />
        ))}
      </div>
    </>
  );
}
