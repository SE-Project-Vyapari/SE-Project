import type { AppState } from '../services/store';
import { getGstRate } from './gst';

export interface InvoicePdfLineItem {
  serial: number;
  description: string;
  hsnCode: string;
  quantity: number;
  unitPriceTaxExclusive: number;
  taxableValue: number;
  gstRate: number;
  cgstAmount: number;
  sgstAmount: number;
  total: number;
}

export interface InvoiceDocumentData {
  invoiceId: string;
  invoiceNumber: string;
  createdAt: string;
  dueDate?: string;
  status: string;
  businessName: string;
  gstin: string;
  outletName: string;
  outletAddress: string;
  customerName: string;
  customerPhone?: string;
  customerEmail?: string;
  customerAddress?: string;
  paymentMethodLabel: string;
  items: InvoicePdfLineItem[];
  subtotalExclusive: number;
  gstGroups: Record<number, { cgst: number; sgst: number; taxable: number }>;
  grandTotal: number;
  amountPaid: number;
  balanceDue: number;
}

function getHsnForCategory(category: string): string {
  const c = category.toLowerCase();
  if (c.includes('grocery') || c.includes('food') || c.includes('staple') || c.includes('dairy')) {
    return '1905';
  }
  if (c.includes('electronics') || c.includes('device')) return '8471';
  if (c.includes('apparel') || c.includes('clothing')) return '6109';
  if (c.includes('stationery')) return '4820';
  return '990000';
}

function formatMethodLabel(method?: string): string {
  if (!method) return '—';
  if (method === 'upi') return 'UPI';
  if (method === 'bank_transfer') return 'Bank Transfer';
  return method.charAt(0).toUpperCase() + method.slice(1);
}

export function buildInvoiceDocumentData(
  invoiceId: string,
  state: Pick<
    AppState,
    'invoices' | 'orders' | 'orderItems' | 'products' | 'customers' | 'outlets' | 'businesses' | 'payments'
  >
): InvoiceDocumentData | null {
  const invoice = state.invoices.find(i => i.id === invoiceId);
  if (!invoice) return null;

  const order = state.orders.find(o => o.id === invoice.orderId);
  const customer = invoice.customerId
    ? state.customers.find(c => c.id === invoice.customerId)
    : undefined;
  const outlet = order ? state.outlets.find(o => o.id === order.outletId) : state.outlets[0];
  const business = state.businesses[0];
  const orderItems = order ? state.orderItems.filter(oi => oi.orderId === order.id) : [];
  const invoicePayments = state.payments.filter(
    p => p.invoiceId === invoice.id && p.status === 'success'
  );

  const items: InvoicePdfLineItem[] = orderItems.map((item, idx) => {
    const product = state.products.find(p => p.id === item.productId);
    const category = product?.category || '';
    const gstRate = getGstRate(category);
    const inclusiveSubtotal = item.subtotal;
    const taxableValue = inclusiveSubtotal / (1 + gstRate / 100);
    const gstAmount = inclusiveSubtotal - taxableValue;
    return {
      serial: idx + 1,
      description: product?.name || 'Item',
      hsnCode: getHsnForCategory(category),
      quantity: item.quantity,
      unitPriceTaxExclusive: item.quantity > 0 ? taxableValue / item.quantity : 0,
      taxableValue,
      gstRate,
      cgstAmount: gstAmount / 2,
      sgstAmount: gstAmount / 2,
      total: inclusiveSubtotal,
    };
  });

  const gstGroups: Record<number, { cgst: number; sgst: number; taxable: number }> = {};
  items.forEach(item => {
    if (!gstGroups[item.gstRate]) {
      gstGroups[item.gstRate] = { cgst: 0, sgst: 0, taxable: 0 };
    }
    gstGroups[item.gstRate].cgst += item.cgstAmount;
    gstGroups[item.gstRate].sgst += item.sgstAmount;
    gstGroups[item.gstRate].taxable += item.taxableValue;
  });

  const subtotalExclusive = items.reduce((s, i) => s + i.taxableValue, 0);
  const amountPaid = invoice.amountPaid || 0;
  const balanceDue = Math.max(0, invoice.amount - amountPaid);
  const methods = Array.from(new Set(invoicePayments.map(p => formatMethodLabel(p.method))));
  const paymentMethodLabel =
    methods.length > 0 ? methods.join(', ') : balanceDue > 0 ? 'Credit (Unpaid)' : 'Paid';

  return {
    invoiceId: invoice.id,
    invoiceNumber: invoice.invoiceNumber,
    createdAt: invoice.createdAt,
    dueDate: invoice.dueDate,
    status: invoice.status,
    businessName: business?.name || 'Vyapari Superstore',
    gstin: business?.taxId || '29AAAAA1111A1Z5',
    outletName: outlet?.name || 'Main Outlet',
    outletAddress: outlet?.address || business?.address || '',
    customerName: customer?.name || 'Walk-in Customer',
    customerPhone: customer?.phone,
    customerEmail: customer?.email,
    customerAddress: customer?.address,
    paymentMethodLabel,
    items,
    subtotalExclusive,
    gstGroups,
    grandTotal: invoice.amount,
    amountPaid,
    balanceDue,
  };
}

// ---------------------------------------------------------------------------
// Pure TypeScript PDF 1.4 generator (Helvetica + Helvetica-Bold)
// ---------------------------------------------------------------------------

function formatPdfMoney(n: number): string {
  return `Rs. ${n.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function sanitizePdfText(text: string): string {
  return text
    .replace(/₹/g, 'Rs. ')
    .replace(/—|–/g, '-')
    .replace(/•/g, '|')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function truncateText(text: string, maxLen: number): string {
  return text.length > maxLen ? `${text.slice(0, maxLen - 3)}...` : text;
}

class PdfPageBuilder {
  commands: string[] = [];

  text(x: number, y: number, str: string, size = 10, bold = false, rgb: [number, number, number] = [0.15, 0.14, 0.13]) {
    const font = bold ? '/F2' : '/F1';
    this.commands.push(
      `BT ${font} ${size} Tf ${rgb[0].toFixed(3)} ${rgb[1].toFixed(3)} ${rgb[2].toFixed(3)} rg 1 0 0 1 ${x.toFixed(1)} ${y.toFixed(1)} Tm (${sanitizePdfText(str)}) Tj ET`
    );
  }

  rightText(rightX: number, y: number, str: string, size = 10, bold = false, rgb: [number, number, number] = [0.15, 0.14, 0.13]) {
    // Approximate Helvetica width (~0.52 * size per char for numbers/text)
    const approxWidth = str.length * size * (bold ? 0.53 : 0.49);
    this.text(Math.max(40, rightX - approxWidth), y, str, size, bold, rgb);
  }

  line(x1: number, y1: number, x2: number, y2: number, width = 0.7, rgb: [number, number, number] = [0.85, 0.82, 0.77]) {
    this.commands.push(
      `q ${width} w ${rgb[0].toFixed(3)} ${rgb[1].toFixed(3)} ${rgb[2].toFixed(3)} RG ${x1.toFixed(1)} ${y1.toFixed(1)} m ${x2.toFixed(1)} ${y2.toFixed(1)} l S Q`
    );
  }

  fillRect(x: number, y: number, w: number, h: number, rgb: [number, number, number]) {
    this.commands.push(
      `q ${rgb[0].toFixed(3)} ${rgb[1].toFixed(3)} ${rgb[2].toFixed(3)} rg ${x.toFixed(1)} ${y.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)} re f Q`
    );
  }
}

export function buildInvoicePdfBytes(doc: InvoiceDocumentData): Uint8Array {
  const pages: PdfPageBuilder[] = [];
  let page = new PdfPageBuilder();
  pages.push(page);

  const pageWidth = 595.28; // A4
  const margin = 42;
  const rightEdge = pageWidth - margin;
  let y = 795;

  // Header band
  page.fillRect(margin, y - 58, rightEdge - margin, 68, [0.97, 0.95, 0.92]);
  page.text(margin + 12, y - 14, doc.businessName, 16, true, [0.16, 0.14, 0.13]);
  page.text(margin + 12, y - 30, `Outlet: ${doc.outletName}`, 9.5, true);
  if (doc.outletAddress) {
    page.text(margin + 12, y - 43, truncateText(doc.outletAddress, 55), 8.5, false, [0.37, 0.35, 0.33]);
  }
  page.text(margin + 12, y - 55, `GSTIN: ${doc.gstin}`, 8.5, true, [0.37, 0.35, 0.33]);

  page.rightText(rightEdge - 12, y - 16, 'TAX INVOICE', 15, true, [0.71, 0.30, 0.17]);
  page.rightText(rightEdge - 12, y - 31, `Invoice #: ${doc.invoiceNumber}`, 9, true);
  const dateStr = new Date(doc.createdAt).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  page.rightText(rightEdge - 12, y - 43, `Date: ${dateStr}`, 8.5);
  const statusLabel = doc.status.replace('_', ' ').toUpperCase();
  const statusColor: [number, number, number] =
    doc.status === 'paid' ? [0.27, 0.41, 0.27] : [0.69, 0.23, 0.18];
  page.rightText(rightEdge - 12, y - 55, `Status: ${statusLabel}`, 9, true, statusColor);

  y -= 86;

  // Bill To & Payment Summary
  page.text(margin, y, 'BILL TO', 8.5, true, [0.45, 0.42, 0.39]);
  page.text(330, y, 'PAYMENT SUMMARY', 8.5, true, [0.45, 0.42, 0.39]);
  y -= 15;
  page.text(margin, y, doc.customerName, 11, true);
  page.text(330, y, `Method: ${doc.paymentMethodLabel}`, 9.5, false);
  y -= 13;
  if (doc.customerPhone) {
    page.text(margin, y, `Phone: ${doc.customerPhone}`, 9);
  }
  page.text(330, y, `Amount Paid: ${formatPdfMoney(doc.amountPaid)}`, 9.5, true, [0.27, 0.41, 0.27]);
  y -= 13;
  if (doc.customerEmail) {
    page.text(margin, y, `Email: ${truncateText(doc.customerEmail, 38)}`, 9);
  }
  page.text(
    330,
    y,
    `Balance Due: ${formatPdfMoney(doc.balanceDue)}`,
    9.5,
    true,
    doc.balanceDue > 0 ? [0.69, 0.23, 0.18] : [0.27, 0.41, 0.27]
  );

  y -= 24;

  const drawTableHeader = (targetPage: PdfPageBuilder, topY: number) => {
    targetPage.fillRect(margin, topY - 18, rightEdge - margin, 20, [0.95, 0.93, 0.89]);
    targetPage.text(margin + 6, topY - 12, '#', 8.5, true);
    targetPage.text(margin + 24, topY - 12, 'Item Description', 8.5, true);
    targetPage.text(margin + 220, topY - 12, 'HSN', 8.5, true);
    targetPage.text(margin + 270, topY - 12, 'Qty', 8.5, true);
    targetPage.rightText(margin + 365, topY - 12, 'Rate (Excl.)', 8.5, true);
    targetPage.rightText(margin + 422, topY - 12, 'GST', 8.5, true);
    targetPage.rightText(rightEdge - 6, topY - 12, 'Total (Incl.)', 8.5, true);
    return topY - 26;
  };

  y = drawTableHeader(page, y);

  for (const item of doc.items) {
    if (y < 140) {
      page = new PdfPageBuilder();
      pages.push(page);
      y = drawTableHeader(page, 780);
    }
    page.text(margin + 6, y, String(item.serial), 9);
    page.text(margin + 24, y, truncateText(item.description, 34), 9, true);
    page.text(margin + 220, y, item.hsnCode, 8.5, false, [0.4, 0.38, 0.36]);
    page.text(margin + 272, y, String(item.quantity), 9);
    page.rightText(margin + 365, y, formatPdfMoney(item.unitPriceTaxExclusive), 8.5);
    page.rightText(margin + 422, y, `${item.gstRate}%`, 8.5);
    page.rightText(rightEdge - 6, y, formatPdfMoney(item.total), 9, true);
    page.line(margin, y - 6, rightEdge, y - 6, 0.4, [0.91, 0.89, 0.85]);
    y -= 20;
  }

  if (y < 170) {
    page = new PdfPageBuilder();
    pages.push(page);
    y = 760;
  }

  y -= 10;
  const sumLeft = 320;
  page.text(sumLeft, y, 'Subtotal (Tax Exclusive)', 9.5);
  page.rightText(rightEdge - 6, y, formatPdfMoney(doc.subtotalExclusive), 9.5);
  y -= 15;

  Object.keys(doc.gstGroups).forEach(rateStr => {
    const rate = parseFloat(rateStr);
    const grp = doc.gstGroups[rate];
    page.text(sumLeft, y, `CGST (${rate / 2}%)`, 8.5, false, [0.42, 0.4, 0.38]);
    page.rightText(rightEdge - 6, y, formatPdfMoney(grp.cgst), 8.5, false, [0.42, 0.4, 0.38]);
    y -= 13;
    page.text(sumLeft, y, `SGST (${rate / 2}%)`, 8.5, false, [0.42, 0.4, 0.38]);
    page.rightText(rightEdge - 6, y, formatPdfMoney(grp.sgst), 8.5, false, [0.42, 0.4, 0.38]);
    y -= 14;
  });

  page.line(sumLeft, y + 6, rightEdge, y + 6, 1, [0.75, 0.72, 0.67]);
  y -= 8;
  page.text(sumLeft, y, 'Grand Total', 11.5, true);
  page.rightText(rightEdge - 6, y, formatPdfMoney(doc.grandTotal), 11.5, true, [0.71, 0.30, 0.17]);
  y -= 16;
  page.text(sumLeft, y, 'Total Paid', 9.5, true, [0.27, 0.41, 0.27]);
  page.rightText(rightEdge - 6, y, formatPdfMoney(doc.amountPaid), 9.5, true, [0.27, 0.41, 0.27]);
  y -= 14;
  page.text(sumLeft, y, 'Balance Due', 9.5, true);
  page.rightText(
    rightEdge - 6,
    y,
    formatPdfMoney(doc.balanceDue),
    9.5,
    true,
    doc.balanceDue > 0 ? [0.69, 0.23, 0.18] : [0.27, 0.41, 0.27]
  );

  // Footer
  page.line(margin, 72, rightEdge, 72, 0.5);
  page.text(margin, 56, 'Thank you for shopping with ' + doc.businessName + '.', 8.5, true, [0.37, 0.35, 0.33]);
  page.text(margin, 43, 'Computer-generated tax invoice; no physical signature required.', 8, false, [0.5, 0.48, 0.45]);

  // Serialize PDF objects
  // 1: Catalog, 2: Pages, 3: F1 Helvetica, 4: F2 Helvetica-Bold, 5..: Page + Content pairs
  const objects: string[] = [];
  const pageObjNums: number[] = [];

  // Placeholder slots 1..4
  objects.push('');
  objects.push('');
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');

  pages.forEach(p => {
    const streamStr = p.commands.join('\n');
    const contentObjNum = objects.length + 1;
    const encoder = new TextEncoder();
    const streamLen = encoder.encode(streamStr).length;
    objects.push(`<< /Length ${streamLen} >>\nstream\n${streamStr}\nendstream`);

    const pageObjNum = objects.length + 1;
    pageObjNums.push(pageObjNum);
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObjNum} 0 R >>`
    );
  });

  objects[0] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[1] = `<< /Type /Pages /Kids [${pageObjNums.map(n => `${n} 0 R`).join(' ')}] /Count ${pageObjNums.length} >>`;

  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  let byteOffset = 0;

  const pushStr = (s: string) => {
    const bytes = encoder.encode(s);
    chunks.push(bytes);
    byteOffset += bytes.length;
  };

  pushStr('%PDF-1.4\n');

  const offsets: number[] = [0];
  objects.forEach((body, idx) => {
    offsets.push(byteOffset);
    pushStr(`${idx + 1} 0 obj\n${body}\nendobj\n`);
  });

  const xrefStart = byteOffset;
  pushStr(`xref\n0 ${objects.length + 1}\n`);
  pushStr('0000000000 65535 f \n');
  for (let i = 1; i <= objects.length; i++) {
    pushStr(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`);

  const totalLen = chunks.reduce((s, c) => s + c.length, 0);
  const out = new Uint8Array(totalLen);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }
  return out;
}

export function downloadInvoicePdf(doc: InvoiceDocumentData): void {
  const bytes = buildInvoicePdfBytes(doc);
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${doc.invoiceNumber}.pdf`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

