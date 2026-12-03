import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { EventDetails, ExpenseItem, Guest, Transaction } from '../types';
import { buildFinanceReportRows } from './exportFinanceCsv';
import { parseEventDate } from './dateUtils';

export interface FinancePdfPayload {
  eventDetails: EventDetails;
  guests: Guest[];
  transactions: Transaction[];
  expenses?: ExpenseItem[];
}

function formatBrl(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `R$ ${safe.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
}

function formatShortDate(dateStr?: string): string {
  const parsed = parseEventDate(dateStr);
  if (!parsed) return '-';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(parsed);
}

function sanitizePdfText(value?: string | number | null): string {
  if (value === undefined || value === null) return '';
  return String(value)
    // Strip surrogate pairs / non-Latin1 emojis that Helvetica standard font cannot render
    .replace(/[\u{1F000}-\u{1FFFF}]/gu, '')
    .replace(/[\u2600-\u27BF]/gu, '')
    .trim();
}

export function generateFinanceAnalysisPdf({
  eventDetails,
  guests,
  transactions,
  expenses = []
}: FinancePdfPayload): jsPDF {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;

  const BRAND_RGB: [number, number, number] = [239, 0, 126];
  const DARK_RGB: [number, number, number] = [30, 41, 59];
  const MUTED_RGB: [number, number, number] = [100, 116, 139];
  const BORDER_RGB: [number, number, number] = [226, 232, 240];
  const EMERALD_RGB: [number, number, number] = [5, 150, 105];
  const INDIGO_RGB: [number, number, number] = [79, 70, 229];
  const AMBER_RGB: [number, number, number] = [217, 119, 6];

  const approvedTxs = transactions.filter(
    t => t.status === 'approved' || t.status === 'Concluído'
  );

  // Analytics calculations
  const totalNet = approvedTxs.reduce((sum, t) => sum + Number(t.netAmount ?? t.amount ?? 0), 0);
  const totalGross = approvedTxs.reduce((sum, t) => sum + Number(t.grossAmount ?? t.amount ?? 0), 0);
  const totalFees = approvedTxs.reduce((sum, t) => {
    const explicitFee = Number(t.feeAmount || 0);
    if (explicitFee > 0) return sum + explicitFee;
    const gross = Number(t.grossAmount ?? t.amount ?? 0);
    const net = Number(t.netAmount ?? t.amount ?? 0);
    return sum + Math.max(0, gross - net);
  }, 0);

  const isDirectPix = (m?: string) => (m || '').toLowerCase().includes('pix direto');
  const isPix = (m?: string) => (m || '').toLowerCase().includes('pix');
  const isCard = (m?: string) => {
    const low = (m || '').toLowerCase();
    return low.includes('cart') || low.includes('crédito') || low.includes('credito') || low.includes('débito') || low.includes('debito');
  };

  const directPixTxs = approvedTxs.filter(t => isDirectPix(t.method));
  const mpPixTxs = approvedTxs.filter(t => isPix(t.method) && !isDirectPix(t.method));
  const cardTxs = approvedTxs.filter(t => isCard(t.method));

  const directPixTotal = directPixTxs.reduce((s, t) => s + Number(t.netAmount ?? t.amount ?? 0), 0);
  const mpPixTotal = mpPixTxs.reduce((s, t) => s + Number(t.netAmount ?? t.amount ?? 0), 0);
  const totalPixAll = directPixTotal + mpPixTotal;
  const totalCard = cardTxs.reduce((s, t) => s + Number(t.netAmount ?? t.amount ?? 0), 0);

  const txCount = approvedTxs.length;
  const avgTicket = txCount > 0 ? totalNet / txCount : 0;

  // Report rows (merges guests + approved transactions)
  const combinedRows = buildFinanceReportRows(guests, transactions);
  const uniqueGuestsWhoGave = new Set(
    combinedRows
      .filter(r => r.giftTitle !== '' && r.rsvpStatus !== 'Não cadastrado')
      .map(r => r.guestName)
  ).size;
  const totalGuestsCount = guests.length;
  const confirmedGuestsCount = guests.filter(g => g.status === 'Confirmado').length;
  const guestGiftConversion = totalGuestsCount > 0 ? (uniqueGuestsWhoGave / totalGuestsCount) * 100 : 0;

  const totalExpenses = expenses.reduce((s, e) => s + Number(e.amount || 0), 0);

  // Top gifts aggregation
  const giftStatsMap = new Map<string, { title: string; count: number; total: number }>();
  approvedTxs.forEach(t => {
    const title = sanitizePdfText(t.giftTitle || 'Presente') || 'Presente';
    const current = giftStatsMap.get(title) || { title, count: 0, total: 0 };
    current.count += 1;
    current.total += Number(t.netAmount ?? t.amount ?? 0);
    giftStatsMap.set(title, current);
  });
  const topGifts = Array.from(giftStatsMap.values())
    .sort((a, b) => b.total - a.total)
    .slice(0, 6);

  // ========================
  // 1. HEADER BANNER
  // ========================
  doc.setFillColor(...BRAND_RGB);
  doc.rect(0, 0, pageWidth, 34, 'F');
  doc.setFillColor(184, 0, 91);
  doc.rect(0, 31, pageWidth, 3, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('RELATÓRIO ANALÍTICO DE ARRECADAÇÃO E PRESENTES', marginX, 10);

  doc.setFontSize(17);
  const eventTitle = sanitizePdfText(eventDetails.title) || 'Meu Evento';
  doc.text(eventTitle.slice(0, 55), marginX, 19);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  const eventDateLabel = eventDetails.date ? formatShortDate(eventDetails.date) : 'Data a definir';
  const locCity = [eventDetails.location?.name, eventDetails.location?.city].filter(Boolean).join(' • ');
  const metaLine = [
    `Evento: ${eventDateLabel}`,
    locCity ? sanitizePdfText(locCity) : null,
    `Emitido em: ${new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date())}`
  ]
    .filter(Boolean)
    .join('   |   ');
  doc.text(metaLine.slice(0, 110), marginX, 27);

  // ========================
  // 2. KPI SUMMARY CARDS
  // ========================
  let y = 41;
  const cardGap = 4;
  const cardW = (contentWidth - cardGap * 2) / 3;
  const cardH = 21;

  const drawKpiCard = (
    colIndex: number,
    rowY: number,
    label: string,
    value: string,
    sub: string,
    accent: [number, number, number]
  ) => {
    const x = marginX + colIndex * (cardW + cardGap);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(...BORDER_RGB);
    doc.roundedRect(x, rowY, cardW, cardH, 2.5, 2.5, 'FD');

    // Left accent bar
    doc.setFillColor(...accent);
    doc.roundedRect(x, rowY, 2.2, cardH, 1.2, 1.2, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(...MUTED_RGB);
    doc.text(label.toUpperCase(), x + 5, rowY + 6);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(...DARK_RGB);
    doc.text(value, x + 5, rowY + 13.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(...MUTED_RGB);
    doc.text(sub, x + 5, rowY + 18.2);
  };

  drawKpiCard(
    0,
    y,
    'Total Arrecadado (Líquido)',
    formatBrl(totalNet),
    `${txCount} ${txCount === 1 ? 'presente confirmado' : 'presentes confirmados'}`,
    BRAND_RGB
  );
  drawKpiCard(
    1,
    y,
    'Via PIX (MP + Direto)',
    formatBrl(totalPixAll),
    `${totalNet > 0 ? ((totalPixAll / totalNet) * 100).toFixed(1) : '0,0'}% da arrecadação`,
    EMERALD_RGB
  );
  drawKpiCard(
    2,
    y,
    'Via Cartão',
    formatBrl(totalCard),
    `${totalNet > 0 ? ((totalCard / totalNet) * 100).toFixed(1) : '0,0'}% da arrecadação`,
    INDIGO_RGB
  );

  y += cardH + 4;

  drawKpiCard(
    0,
    y,
    'Ticket Médio / Presente',
    formatBrl(avgTicket),
    totalFees > 0 ? `Bruto: ${formatBrl(totalGross)} (Taxas: ${formatBrl(totalFees)})` : `Valor bruto total: ${formatBrl(totalGross)}`,
    AMBER_RGB
  );
  drawKpiCard(
    1,
    y,
    'Adesão dos Convidados',
    `${uniqueGuestsWhoGave} de ${totalGuestsCount}`,
    totalGuestsCount > 0 ? `${guestGiftConversion.toFixed(0)}% presentearam pelo site` : 'Nenhum convidado cadastrado',
    BRAND_RGB
  );
  drawKpiCard(
    2,
    y,
    'Confirmações RSVP',
    `${confirmedGuestsCount} confirmados`,
    `${Math.max(0, totalGuestsCount - confirmedGuestsCount)} pendentes ou ausentes`,
    DARK_RGB
  );

  y += cardH + 7;

  // ========================
  // 3. ANALYTICAL VISUAL CHARTS
  // ========================
  const halfW = (contentWidth - 4) / 2;
  const chartBoxH = 44;

  // Left Box: Payment method breakdown bar
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...BORDER_RGB);
  doc.roundedRect(marginX, y, halfW, chartBoxH, 2.5, 2.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...DARK_RGB);
  doc.text('Distribuição por Forma de Pagamento', marginX + 4, y + 6.5);

  const barX = marginX + 4;
  const barY = y + 10.5;
  const barW = halfW - 8;
  const barH = 5.5;

  if (totalNet > 0) {
    doc.setFillColor(241, 245, 249);
    doc.roundedRect(barX, barY, barW, barH, 1.5, 1.5, 'F');

    let curX = barX;
    const segments = [
      { value: mpPixTotal, color: BRAND_RGB },
      { value: directPixTotal, color: EMERALD_RGB },
      { value: totalCard, color: INDIGO_RGB }
    ];
    segments.forEach(seg => {
      if (seg.value > 0) {
        const segW = Math.max(1.5, (seg.value / totalNet) * barW);
        doc.setFillColor(...seg.color);
        doc.rect(curX, barY, Math.min(segW, barX + barW - curX), barH, 'F');
        curX += segW;
      }
    });
  } else {
    doc.setFillColor(241, 245, 249);
    doc.roundedRect(barX, barY, barW, barH, 1.5, 1.5, 'F');
  }

  const legendItems = [
    { label: `PIX Mercado Pago (${mpPixTxs.length})`, value: mpPixTotal, color: BRAND_RGB },
    { label: `Pix Direto 0% taxa (${directPixTxs.length})`, value: directPixTotal, color: EMERALD_RGB },
    { label: `Cartão Crédito/Débito (${cardTxs.length})`, value: totalCard, color: INDIGO_RGB }
  ];

  legendItems.forEach((item, i) => {
    const rowY = y + 21 + i * 7;
    doc.setFillColor(...item.color);
    doc.circle(barX + 1.8, rowY - 1, 1.6, 'F');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.6);
    doc.setTextColor(...DARK_RGB);
    doc.text(item.label, barX + 5.5, rowY);

    const pct = totalNet > 0 ? `${((item.value / totalNet) * 100).toFixed(0)}%` : '0%';
    doc.setFont('helvetica', 'bold');
    doc.text(`${formatBrl(item.value)} (${pct})`, barX + barW, rowY, { align: 'right' });
  });

  // Right Box: Guest Engagement & Budget Comparison
  const rightX = marginX + halfW + 4;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...BORDER_RGB);
  doc.roundedRect(rightX, y, halfW, chartBoxH, 2.5, 2.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...DARK_RGB);
  doc.text('Análise de Convidados e Metas', rightX + 4, y + 6.5);

  const rBarX = rightX + 4;
  const rBarW = halfW - 8;

  const drawProgressMetric = (
    metricY: number,
    title: string,
    ratioText: string,
    percent: number,
    color: [number, number, number]
  ) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...DARK_RGB);
    doc.text(title, rBarX, metricY);
    doc.setFont('helvetica', 'bold');
    doc.text(ratioText, rBarX + rBarW, metricY, { align: 'right' });

    doc.setFillColor(241, 245, 249);
    doc.roundedRect(rBarX, metricY + 1.8, rBarW, 3.2, 1.2, 1.2, 'F');
    if (percent > 0) {
      const fillW = Math.max(2, (Math.min(100, percent) / 100) * rBarW);
      doc.setFillColor(...color);
      doc.roundedRect(rBarX, metricY + 1.8, fillW, 3.2, 1.2, 1.2, 'F');
    }
  };

  drawProgressMetric(
    y + 13,
    'Convidados com presente no site',
    `${uniqueGuestsWhoGave}/${totalGuestsCount} (${guestGiftConversion.toFixed(0)}%)`,
    guestGiftConversion,
    BRAND_RGB
  );

  const pendingGuestsCount = Math.max(0, totalGuestsCount - uniqueGuestsWhoGave);
  const pendingPct = totalGuestsCount > 0 ? (pendingGuestsCount / totalGuestsCount) * 100 : 0;
  drawProgressMetric(
    y + 24,
    'Sem registro no site (p/ controle direto)',
    `${pendingGuestsCount}/${totalGuestsCount} (${pendingPct.toFixed(0)}%)`,
    pendingPct,
    AMBER_RGB
  );

  const rsvpPct = totalGuestsCount > 0 ? (confirmedGuestsCount / totalGuestsCount) * 100 : 0;
  drawProgressMetric(
    y + 35,
    'Presença confirmada (RSVP)',
    `${confirmedGuestsCount}/${totalGuestsCount} (${rsvpPct.toFixed(0)}%)`,
    rsvpPct,
    EMERALD_RGB
  );

  y += chartBoxH + 6;

  // ========================
  // 4. TOP GIFTS BAR CHART + EXPENSES SUMMARY
  // ========================
  if (topGifts.length > 0) {
    const maxGiftTotal = Math.max(...topGifts.map(g => g.total), 1);
    const topBoxH = 12 + topGifts.length * 6.8;

    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...BORDER_RGB);
    doc.roundedRect(marginX, y, contentWidth, topBoxH, 2.5, 2.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...DARK_RGB);
    doc.text('Ranking dos Presentes Mais Recebidos (Receita Líquida)', marginX + 4, y + 6.5);

    topGifts.forEach((gift, idx) => {
      const gy = y + 12.5 + idx * 6.8;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.6);
      doc.setTextColor(...DARK_RGB);
      const truncatedTitle = gift.title.length > 34 ? `${gift.title.slice(0, 32)}...` : gift.title;
      doc.text(`${idx + 1}. ${truncatedTitle}`, marginX + 4, gy);

      const trackX = marginX + 68;
      const trackW = contentWidth - 108;
      doc.setFillColor(248, 250, 252);
      doc.roundedRect(trackX, gy - 3.2, trackW, 3.8, 1.2, 1.2, 'F');

      const fillW = Math.max(2.5, (gift.total / maxGiftTotal) * trackW);
      doc.setFillColor(...BRAND_RGB);
      doc.roundedRect(trackX, gy - 3.2, fillW, 3.8, 1.2, 1.2, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(...DARK_RGB);
      doc.text(`${gift.count}x  •  ${formatBrl(gift.total)}`, pageWidth - marginX - 4, gy, { align: 'right' });
    });

    y += topBoxH + 6;
  }

  if (expenses.length > 0) {
    const balance = totalNet - totalExpenses;
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(...BORDER_RGB);
    doc.roundedRect(marginX, y, contentWidth, 12, 2, 2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...DARK_RGB);
    doc.text('Balanço com Gastos do Evento:', marginX + 4, y + 7.5);
    doc.setFont('helvetica', 'normal');
    doc.text(
      `Arrecadado: ${formatBrl(totalNet)}   |   Gastos (${expenses.length}): ${formatBrl(totalExpenses)}   |   Saldo: ${formatBrl(balance)}`,
      pageWidth - marginX - 4,
      y + 7.5,
      { align: 'right' }
    );
    y += 17;
  }

  // ========================
  // 5. PLATFORM TRANSACTIONS TABLE
  // ========================
  if (y > pageHeight - 45) {
    doc.addPage();
    y = 16;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...DARK_RGB);
  doc.text('1. Detalhamento das Transações Recebidas na Plataforma', marginX, y);
  y += 2;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(...MUTED_RGB);
  doc.text('Pagamentos confirmados via PIX, Pix Direto e Cartão contabilizados no painel.', marginX, y + 3.5);
  y += 6;

  if (approvedTxs.length > 0) {
    const txRows = approvedTxs.map((tx, idx) => {
      const net = Number(tx.netAmount ?? tx.amount ?? 0);
      const gross = Number(tx.grossAmount ?? tx.amount ?? 0);
      const fee = Number(tx.feeAmount ?? Math.max(0, gross - net));
      return [
        String(idx + 1),
        sanitizePdfText(tx.giftTitle || 'Presente'),
        sanitizePdfText(tx.donorName || 'Convidado'),
        sanitizePdfText(tx.method || '-'),
        formatBrl(gross),
        fee > 0 ? formatBrl(fee) : '-',
        formatBrl(net),
        formatShortDate(tx.date)
      ];
    });

    autoTable(doc, {
      startY: y,
      margin: { left: marginX, right: marginX },
      head: [['#', 'Presente', 'Presenteador', 'Método', 'Pago (R$)', 'Taxa', 'Líquido (R$)', 'Data']],
      body: txRows,
      foot: [['', 'TOTAL CONFIRMADO', `${approvedTxs.length} transações`, '', formatBrl(totalGross), totalFees > 0 ? formatBrl(totalFees) : '-', formatBrl(totalNet), '']],
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 7.5,
        cellPadding: 2.3,
        textColor: DARK_RGB,
        lineColor: BORDER_RGB,
        lineWidth: 0.2
      },
      headStyles: {
        fillColor: BRAND_RGB,
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 7.5
      },
      footStyles: {
        fillColor: [253, 242, 248],
        textColor: [184, 0, 91],
        fontStyle: 'bold'
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252]
      },
      columnStyles: {
        0: { cellWidth: 7, halign: 'center' },
        1: { cellWidth: 38 },
        2: { cellWidth: 33 },
        3: { cellWidth: 22 },
        4: { cellWidth: 20, halign: 'right' },
        5: { cellWidth: 15, halign: 'right' },
        6: { cellWidth: 21, halign: 'right', fontStyle: 'bold' },
        7: { cellWidth: 26 }
      }
    });

    y = ((doc as any).lastAutoTable?.finalY || y) + 10;
  } else {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(...BORDER_RGB);
    doc.roundedRect(marginX, y, contentWidth, 12, 2, 2, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...MUTED_RGB);
    doc.text('Nenhuma transação confirmada na plataforma até o momento.', marginX + 4, y + 7.5);
    y += 18;
  }

  // ========================
  // 6. COMPLETE GUEST CHECKLIST & MANUAL DIRECT-GIFT TABLE
  // ========================
  if (y > pageHeight - 50) {
    doc.addPage();
    y = 16;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...DARK_RGB);
  doc.text('2. Lista Geral de Convidados & Controle de Presentes Diretos', marginX, y);
  y += 2;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(...MUTED_RGB);
  doc.text('Convidados sem presente pelo site possuem campos em branco para preenchimento manual de presentes recebidos fora da plataforma.', marginX, y + 3.5);
  y += 6;

  const guestChecklistBody = combinedRows.map((r, idx) => {
    const hasPlatformGift = r.giftTitle !== '';
    const methodOriginLabel = hasPlatformGift
      ? [r.paymentMethod, r.origin].filter(Boolean).join(' | ')
      : '';
    return [
      String(idx + 1),
      sanitizePdfText(r.guestName),
      sanitizePdfText(r.rsvpStatus === 'Não cadastrado' ? 'Extra (Site)' : r.rsvpStatus),
      hasPlatformGift ? sanitizePdfText(r.giftTitle) : '',
      hasPlatformGift ? `R$ ${r.netAmount}` : '',
      sanitizePdfText(methodOriginLabel),
      '' // Blank notes column for manual direct-gift annotation
    ];
  });

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    head: [['#', 'Convidado', 'RSVP', 'Presente (Site ou Preencher)', 'Valor (R$)', 'Forma / Origem', 'Anotações (Direto)']],
    body: guestChecklistBody.length > 0 ? guestChecklistBody : [['-', 'Nenhum convidado ou transação registrada.', '', '', '', '', '']],
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7.5,
      cellPadding: { top: 2.8, right: 2.2, bottom: 2.8, left: 2.2 },
      minCellHeight: 8.5,
      valign: 'middle',
      textColor: DARK_RGB,
      lineColor: [203, 213, 225],
      lineWidth: 0.25
    },
    headStyles: {
      fillColor: DARK_RGB,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.5
    },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center' },
      1: { cellWidth: 40, fontStyle: 'bold' },
      2: { cellWidth: 21 },
      3: { cellWidth: 42 },
      4: { cellWidth: 21, halign: 'right' },
      5: { cellWidth: 22 },
      6: { cellWidth: 28 }
    },
    didParseCell: (hookData) => {
      if (hookData.section === 'body') {
        const rowData = hookData.row.raw as string[];
        const hasGift = Boolean(rowData && rowData[3]);
        if (hasGift) {
          hookData.cell.styles.fillColor = [253, 242, 248]; // Subtle pink highlight for guests who gave online
        } else {
          hookData.cell.styles.fillColor = [255, 255, 255]; // Clean white writable cells for manual fill
        }
      }
    }
  });

  // ========================
  // 7. FOOTER ON ALL PAGES
  // ========================
  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);
    doc.setDrawColor(...BORDER_RGB);
    doc.line(marginX, pageHeight - 11, pageWidth - marginX, pageHeight - 11);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(...MUTED_RGB);
    doc.text(`${eventTitle.slice(0, 45)} — Relatório de Arrecadação e Convidados`, marginX, pageHeight - 6.5);
    doc.text(`Página ${p} de ${pageCount}`, pageWidth - marginX, pageHeight - 6.5, { align: 'right' });
  }

  return doc;
}

export async function downloadFinancePdf(
  doc: jsPDF,
  filename: string
): Promise<'downloaded' | 'shared' | 'opened' | 'cancelled'> {
  const rawBlob = doc.output('blob');
  const pdfBlob =
    rawBlob.type === 'application/pdf'
      ? rawBlob
      : new Blob([rawBlob], { type: 'application/pdf' });

  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  const platform = typeof navigator !== 'undefined' ? navigator.platform || '' : '';
  const maxTouchPoints = typeof navigator !== 'undefined' ? navigator.maxTouchPoints || 0 : 0;
  const isIOS = /iPad|iPhone|iPod/i.test(ua) || (platform === 'MacIntel' && maxTouchPoints > 1);
  const isNonSafariIOS = isIOS && /(CriOS|FxiOS|EdgiOS|OPiOS|Instagram|FBAN|FBAV|WhatsApp)/i.test(ua);

  // On iOS (Safari, Chrome CriOS, PWA standalone, WebViews), jsPDF.save() fails because it triggers
  // a detached <a download> inside setTimeout(..., 0), losing user-gesture activation.
  // Use the native iOS Share Sheet (File) first when supported, synchronously from the tap event.
  if (isIOS && typeof navigator !== 'undefined' && typeof navigator.share === 'function' && typeof File !== 'undefined') {
    try {
      const pdfFile = new File([pdfBlob], filename, { type: 'application/pdf' });
      const canShareFiles = typeof navigator.canShare === 'function' && navigator.canShare({ files: [pdfFile] });
      if (canShareFiles) {
        await navigator.share({
          files: [pdfFile],
          title: filename
        });
        return 'shared';
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        return 'cancelled';
      }
      // Fall through to synchronous anchor fallback if Web Share is blocked in this WebView/context
    }
  }

  const url = URL.createObjectURL(pdfBlob);
  const link = document.createElement('a');
  link.href = url;
  link.rel = 'noopener noreferrer';
  link.style.display = 'none';

  if (isNonSafariIOS) {
    // WKWebView third-party iOS browsers ignore <a download> on blob URLs; opening in a new tab shows the native iOS PDF viewer
    link.target = '_blank';
  } else {
    link.download = filename;
  }

  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  // Keep blob URL alive long enough for iOS Safari's "Deseja baixar?" prompt confirmation
  setTimeout(() => URL.revokeObjectURL(url), 60_000);

  return isNonSafariIOS ? 'opened' : 'downloaded';
}
