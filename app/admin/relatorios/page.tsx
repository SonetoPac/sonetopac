'use client';

import { FileSpreadsheet } from 'lucide-react';
import { Button, Card } from '@/components/ui';

export default function RelatoriosPage() {
  return (
    <div className="space-y-4 max-w-xl">
      <h1 className="text-2xl font-bold">Relatórios e Exportações</h1>
      <Card className="space-y-3">
        <p className="text-sm text-[var(--fg-muted)]">
          Exporte encomendas com proteção contra injeção de fórmulas e limite de segurança de 5.000 linhas.
        </p>
        <div className="flex flex-wrap gap-3">
          <a href="/api/admin/reports?format=csv">
            <Button variant="outline">
              <FileSpreadsheet className="h-4 w-4" />
              Exportar CSV
            </Button>
          </a>
          <a href="/api/admin/reports?format=xlsx">
            <Button>
              <FileSpreadsheet className="h-4 w-4" />
              Exportar XLSX
            </Button>
          </a>
        </div>
      </Card>
    </div>
  );
}
