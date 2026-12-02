'use client';

import { useState } from 'react';
import { FileSpreadsheet } from 'lucide-react';
import { Button, Card, Select, Input } from '@/components/ui';

export default function RelatoriosPage() {
  const [type, setType] = useState('packages');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const qs = `type=${encodeURIComponent(type)}${from ? `&from=${encodeURIComponent(from)}` : ''}${to ? `&to=${encodeURIComponent(to)}` : ''}`;

  return (
    <div className="space-y-4 max-w-xl">
      <h1 className="text-2xl font-bold">Relatórios e Exportações</h1>
      <Card className="space-y-3">
        <p className="text-sm text-[var(--fg-muted)]">
          Exporte registros com proteção contra injeção de fórmulas e limite de segurança de 5.000 linhas.
        </p>
        <Select value={type} onChange={(e) => setType(e.target.value)}>
          <option value="packages">Todas as encomendas</option>
          <option value="pending">Pendentes de retirada</option>
          <option value="incidents">Ocorrências</option>
          <option value="notifications">Notificações WhatsApp</option>
        </Select>
        <div className="grid grid-cols-2 gap-2">
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
        <div className="flex flex-wrap gap-3">
          <a href={`/api/admin/reports?format=csv&${qs}`}>
            <Button variant="outline">
              <FileSpreadsheet className="h-4 w-4" />
              Exportar CSV
            </Button>
          </a>
          <a href={`/api/admin/reports?format=xlsx&${qs}`}>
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
