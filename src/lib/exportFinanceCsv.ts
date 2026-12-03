import { Gift, Guest, Transaction } from '../types';

export interface FinanceCsvRow {
  guestName: string;
  rsvpStatus: 'Confirmado' | 'Pendente' | 'Não vai' | 'Não cadastrado';
  giftTitle: string;
  netAmount: string;
  grossAmount: string;
  paymentMethod: string;
  origin: 'Site' | 'Direto' | '';
  paymentStatus: string;
  date: string;
  manualNotes: string;
}

export interface FinanceExportOptions {
  excludeTests?: boolean;
  gifts?: Gift[];
}

const PAYMENT_OR_ORIGIN_LABELS = new Set([
  'pix',
  'pix direto',
  'mercado pago',
  'mercadopago',
  'cartao',
  'cartao de credito',
  'cartao de debito',
  'credito',
  'debito',
  'boleto',
  'site',
  'direto',
  'aguardando',
  'pix / cartao (aguardando)',
  'dinheiro',
  'transferencia',
  'ted',
  'doc',
  'checkout',
  'outro'
]);

const TEST_TEXT_REGEX = /\b(teste|testes|testando|testinho|testador|test|sandbox|homolog|homologacao|fake|mock|dummy)\b/i;

function normalizeText(value?: string): string {
  return (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function escapeCsvCell(value: string | number | undefined | null): string {
  if (value === undefined || value === null) return '';
  let str = String(value);
  // Prevent CSV formula injection while preserving plain text/numbers
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (str.includes(';') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function formatAmountBr(value: number | undefined): string {
  if (value === undefined || !Number.isFinite(value)) return '';
  return value.toFixed(2).replace('.', ',');
}

function formatDateBr(dateStr?: string): string {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short'
  }).format(d);
}

export function normalizeRsvpStatus(
  status?: string,
  fallback: 'Pendente' | 'Não cadastrado' = 'Pendente'
): 'Confirmado' | 'Pendente' | 'Não vai' | 'Não cadastrado' {
  const norm = normalizeText(status);
  if (!norm) return fallback;
  if (norm === 'confirmado' || norm === 'confirmada' || norm === 'confirmed' || norm === 'sim') {
    return 'Confirmado';
  }
  if (
    norm === 'nao vai' ||
    norm === 'nao_vai' ||
    norm === 'ausente' ||
    norm === 'recusado' ||
    norm === 'declined' ||
    norm === 'nao'
  ) {
    return 'Não vai';
  }
  if (norm === 'nao cadastrado' || norm === 'nao cadastrado na lista') {
    return 'Não cadastrado';
  }
  if (norm === 'pendente' || norm === 'pending' || norm === 'aguardando') {
    return 'Pendente';
  }
  return fallback;
}

export function normalizePaymentStatus(status?: string): string {
  const norm = normalizeText(status);
  if (!norm) return '';
  if (
    norm === 'approved' ||
    norm === 'aprovado' ||
    norm === 'aprovada' ||
    norm === 'concluido' ||
    norm === 'concluida' ||
    norm === 'pago' ||
    norm === 'paid'
  ) {
    return 'Aprovado';
  }
  if (norm === 'pending' || norm === 'pendente' || norm === 'aguardando' || norm === 'checkout_started') {
    return 'Pendente';
  }
  if (norm === 'in_process' || norm === 'em analise' || norm === 'em_analise') {
    return 'Em análise';
  }
  if (norm === 'cancelled' || norm === 'cancelado' || norm === 'cancelada') {
    return 'Cancelado';
  }
  if (norm === 'rejected' || norm === 'recusado' || norm === 'recusada') {
    return 'Recusado';
  }
  if (norm === 'refunded' || norm === 'estornado' || norm === 'estornada') {
    return 'Estornado';
  }
  if (norm === 'expired' || norm === 'expirado' || norm === 'expirada') {
    return 'Expirado';
  }
  return String(status || '').trim();
}

export function resolvePaymentOrigin(tx: Transaction): 'Site' | 'Direto' {
  const normMethod = normalizeText(tx.method);
  const extRef = (tx.external_reference || '').trim().toLowerCase();
  const id = (tx.id || '').trim().toLowerCase();

  if (
    normMethod.includes('pix direto') ||
    normMethod === 'direto' ||
    normMethod.includes('pagamento direto') ||
    normMethod.includes('dinheiro') ||
    extRef.includes(':manual_') ||
    id.startsWith('tx_manual_')
  ) {
    return 'Direto';
  }
  return 'Site';
}

export function resolvePaymentMethod(tx: Transaction): string {
  const norm = normalizeText(tx.method);
  if (!norm) return '';
  if (norm.includes('pix')) return 'PIX';
  if (norm.includes('credito') || norm.includes('credit')) return 'Cartão de Crédito';
  if (norm.includes('debito') || norm.includes('debit')) return 'Cartão de Débito';
  if (norm.includes('cartao') || norm.includes('card')) return 'Cartão';
  if (norm.includes('boleto') || norm.includes('ticket')) return 'Boleto';
  if (norm.includes('dinheiro') || norm.includes('cash') || norm.includes('especie')) return 'Dinheiro';
  if (norm.includes('aguardando')) return 'Aguardando';
  return 'Outro';
}

function extractGiftId(tx: Transaction): string | undefined {
  if (tx.gift_id && tx.gift_id.trim() !== '') {
    return tx.gift_id.trim();
  }
  const extRef = (tx.external_reference || '').trim();
  if (extRef.includes(':')) {
    const parts = extRef.split(':');
    if (parts.length >= 2 && parts[1] && parts[1] !== 'gift') {
      return parts[1].trim();
    }
  }
  return undefined;
}

function isPaymentOrOriginText(value: string): boolean {
  const norm = normalizeText(value);
  if (!norm) return true;
  if (PAYMENT_OR_ORIGIN_LABELS.has(norm)) return true;
  if (/^(pix(\s+direto)?|mercado\s*pago|mercadopago|boleto|site|direto)\s*([|:/-]|$)/i.test(norm)) {
    return true;
  }
  if (/^(cartao(\s+de\s+(credito|debito))?)\s*[|:/-]/i.test(norm)) {
    return true;
  }
  return false;
}

export function resolveGiftTitle(tx: Transaction, giftsById: Map<string, Gift>): string {
  const giftId = extractGiftId(tx);
  const catalogTitle = giftId ? giftsById.get(giftId)?.title?.trim() : undefined;
  const cleanedRaw = String(tx.giftTitle || '')
    .replace(/\s*\(inclui taxa de processamento\)$/i, '')
    .trim();

  if (catalogTitle && !isPaymentOrOriginText(catalogTitle)) {
    return catalogTitle;
  }

  if (cleanedRaw && !isPaymentOrOriginText(cleanedRaw)) {
    return cleanedRaw;
  }

  return 'Presente (não identificado)';
}

export function isTestTransaction(tx: Transaction): boolean {
  const amount = Number(tx.netAmount ?? tx.amount ?? 0);
  if (amount > 0 && amount <= 0.1) {
    return true;
  }

  const donorNorm = normalizeText(tx.donorName);
  const giftNorm = normalizeText(tx.giftTitle);
  const extNorm = normalizeText(tx.external_reference);

  return (
    TEST_TEXT_REGEX.test(donorNorm) ||
    TEST_TEXT_REGEX.test(giftNorm) ||
    extNorm.includes('sandbox') ||
    extNorm.includes(':test')
  );
}

export function isTestGuest(guest: Guest): boolean {
  return TEST_TEXT_REGEX.test(normalizeText(guest.name));
}

function deduplicateApprovedTransactions(transactions: Transaction[]): Transaction[] {
  const approved = transactions.filter(
    t => normalizePaymentStatus(t.status) === 'Aprovado'
  );

  const seenKeys = new Set<string>();
  const unique: Transaction[] = [];

  for (const tx of approved) {
    const key = tx.id
      ? `id:${tx.id}`
      : tx.payment_id
        ? `pid:${tx.payment_id}`
        : tx.external_reference
          ? `ref:${tx.external_reference}`
          : `fallback:${normalizeText(tx.donorName)}|${normalizeText(tx.giftTitle)}|${Number(tx.amount || 0).toFixed(2)}|${tx.date || ''}`;

    if (!seenKeys.has(key)) {
      seenKeys.add(key);
      unique.push(tx);
    }
  }

  return unique;
}

export function buildFinanceReportRows(
  guests: Guest[],
  transactions: Transaction[],
  options: FinanceExportOptions = {}
): FinanceCsvRow[] {
  const { excludeTests = false, gifts = [] } = options;

  const giftsById = new Map<string, Gift>();
  gifts.forEach(g => {
    if (g.id) giftsById.set(g.id, g);
  });

  let approvedTxs = deduplicateApprovedTransactions(transactions);
  if (excludeTests) {
    approvedTxs = approvedTxs.filter(tx => !isTestTransaction(tx));
  }

  const filteredGuests = excludeTests ? guests.filter(g => !isTestGuest(g)) : guests;
  const sortedGuests = [...filteredGuests].sort((a, b) =>
    (a.name || '').localeCompare(b.name || '', 'pt-BR', { sensitivity: 'base' })
  );

  const normalizedGuestCounts = new Map<string, number>();
  sortedGuests.forEach(g => {
    const key = normalizeText(g.name);
    normalizedGuestCounts.set(key, (normalizedGuestCounts.get(key) || 0) + 1);
  });

  const usedTxIndices = new Set<number>();
  const rows: FinanceCsvRow[] = [];

  // Pass 1: exact normalized name matches first so partial prefix matches never steal another guest's transactions
  const guestMatchedTxs = new Map<string, Array<{ tx: Transaction; idx: number }>>();
  sortedGuests.forEach(guest => {
    const guestKey = guest.id || guest.name;
    const guestNorm = normalizeText(guest.name);
    if (!guestNorm) return;

    approvedTxs.forEach((tx, idx) => {
      if (usedTxIndices.has(idx)) return;
      const donorNorm = normalizeText(tx.donorName);
      if (!donorNorm) return;

      if (donorNorm === guestNorm) {
        usedTxIndices.add(idx);
        const list = guestMatchedTxs.get(guestKey) || [];
        list.push({ tx, idx });
        guestMatchedTxs.set(guestKey, list);
      }
    });
  });

  // Pass 2: unambiguous prefix matches for remaining unmatched transactions
  sortedGuests.forEach(guest => {
    const guestKey = guest.id || guest.name;
    const guestNorm = normalizeText(guest.name);
    if (!guestNorm || guestNorm.length < 4 || normalizedGuestCounts.get(guestNorm) !== 1) return;

    approvedTxs.forEach((tx, idx) => {
      if (usedTxIndices.has(idx)) return;
      const donorNorm = normalizeText(tx.donorName);
      if (!donorNorm) return;

      if (donorNorm.startsWith(`${guestNorm} `) || guestNorm.startsWith(`${donorNorm} `)) {
        usedTxIndices.add(idx);
        const list = guestMatchedTxs.get(guestKey) || [];
        list.push({ tx, idx });
        guestMatchedTxs.set(guestKey, list);
      }
    });
  });

  // Emit rows for every registered guest (preserving multiple transactions and blank-cell guests)
  for (const guest of sortedGuests) {
    const guestKey = guest.id || guest.name;
    const rsvpStatus = normalizeRsvpStatus(guest.status, 'Pendente');
    const matchingTxs = guestMatchedTxs.get(guestKey) || [];

    if (matchingTxs.length > 0) {
      matchingTxs
        .sort((a, b) => new Date(a.tx.date || 0).getTime() - new Date(b.tx.date || 0).getTime())
        .forEach(({ tx }) => {
          rows.push({
            guestName: guest.name,
            rsvpStatus,
            giftTitle: resolveGiftTitle(tx, giftsById),
            netAmount: formatAmountBr(tx.netAmount ?? tx.amount),
            grossAmount: formatAmountBr(tx.grossAmount ?? tx.amount),
            paymentMethod: resolvePaymentMethod(tx),
            origin: resolvePaymentOrigin(tx),
            paymentStatus: normalizePaymentStatus(tx.status) || 'Aprovado',
            date: formatDateBr(tx.date),
            manualNotes: ''
          });
        });
    } else {
      rows.push({
        guestName: guest.name,
        rsvpStatus,
        giftTitle: '',
        netAmount: '',
        grossAmount: '',
        paymentMethod: '',
        origin: '',
        paymentStatus: '',
        date: '',
        manualNotes: ''
      });
    }
  }

  // Emit unmatched platform transactions so no approved gift is ever dropped
  approvedTxs.forEach((tx, idx) => {
    if (usedTxIndices.has(idx)) return;
    rows.push({
      guestName: (tx.donorName || '').trim() || 'Convidado',
      rsvpStatus: 'Não cadastrado',
      giftTitle: resolveGiftTitle(tx, giftsById),
      netAmount: formatAmountBr(tx.netAmount ?? tx.amount),
      grossAmount: formatAmountBr(tx.grossAmount ?? tx.amount),
      paymentMethod: resolvePaymentMethod(tx),
      origin: resolvePaymentOrigin(tx),
      paymentStatus: normalizePaymentStatus(tx.status) || 'Aprovado',
      date: formatDateBr(tx.date),
      manualNotes: ''
    });
  });

  return rows;
}

export function buildFinanceReportCsv(
  guests: Guest[],
  transactions: Transaction[],
  options: FinanceExportOptions = {}
): string {
  const headers = [
    'Convidado',
    'Status RSVP',
    'Presente Recebido (Site)',
    'Valor Líquido (R$)',
    'Valor Pago (R$)',
    'Método de Pagamento',
    'Origem',
    'Status do Pagamento',
    'Data',
    'Presente Direto / Anotações (Preenchimento Manual)'
  ];

  const rows = buildFinanceReportRows(guests, transactions, options);

  const lines = [
    headers.map(escapeCsvCell).join(';'),
    ...rows.map(row =>
      [
        row.guestName,
        row.rsvpStatus,
        row.giftTitle,
        row.netAmount,
        row.grossAmount,
        row.paymentMethod,
        row.origin,
        row.paymentStatus,
        row.date,
        row.manualNotes
      ]
        .map(escapeCsvCell)
        .join(';')
    )
  ];

  // UTF-8 BOM ensures Excel (pt-BR) renders accents properly
  return '\uFEFF' + lines.join('\r\n');
}
