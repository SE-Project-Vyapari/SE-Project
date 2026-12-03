import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Modal } from '../../../components/ui/Modal';
import { useStore } from '../../../services/store';
import { sendMessage } from '../../../services/mockMessaging';
import { buildInvoiceDocumentData, downloadInvoicePdf } from '../../../utils/invoicePdf';
import { formatINR } from '../../../utils/format';
import { CheckCircle2, FileText, Printer, Download, MessageSquare, Check } from 'lucide-react';

interface SuccessScreenProps {
  data: {
    elapsedMs: number;
    total: number;
    amountPaid?: number;
    customerId?: string;
    paymentMethod: string;
    paymentReference?: string;
    cashTendered?: number;
    changeDue?: number;
    invoiceId?: string;
    invoiceNumber?: string;
    outletName?: string;
  };
  onReset: () => void;
}

function formatPaymentMethod(method: string): string {
  if (method === 'upi') return 'UPI';
  if (method === 'bank_transfer') return 'Bank Transfer';
  return method.charAt(0).toUpperCase() + method.slice(1);
}

export const SuccessScreen: React.FC<SuccessScreenProps> = ({ data, onReset }) => {
  const navigate = useNavigate();
  const store = useStore();
  const customer = data.customerId ? store.customers.find(c => c.id === data.customerId) : null;
  const matchedInvoice =
    (data.invoiceId ? store.invoices.find(i => i.id === data.invoiceId) : undefined) ||
    (data.invoiceNumber ? store.invoices.find(i => i.invoiceNumber === data.invoiceNumber) : undefined) ||
    store.invoices[store.invoices.length - 1];

  const invoiceId = matchedInvoice?.id || data.invoiceId;
  const invoiceNumber = data.invoiceNumber || matchedInvoice?.invoiceNumber || 'N/A';
  const amountPaid = data.amountPaid ?? matchedInvoice?.amountPaid ?? (data.paymentMethod === 'credit' ? 0 : data.total);
  const isCredit = data.paymentMethod === 'credit' || amountPaid < data.total;

  const invoiceDoc = useMemo(
    () => (invoiceId ? buildInvoiceDocumentData(invoiceId, store) : null),
    [invoiceId, store]
  );

  const [showWalkInInput, setShowWalkInInput] = useState(false);
  const [walkInContact, setWalkInContact] = useState('');
  const [actionStatus, setActionStatus] = useState<string | null>(null);
  const [showInvoicePreview, setShowInvoicePreview] = useState(false);

  const handleViewInvoice = () => {
    if (invoiceDoc) {
      setShowInvoicePreview(true);
    } else if (invoiceId) {
      navigate(`/invoices/${invoiceId}`);
    } else {
      navigate('/invoices');
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPdf = () => {
    if (!invoiceDoc) {
      setActionStatus('Unable to generate PDF: invoice details not found.');
      return;
    }
    downloadInvoicePdf(invoiceDoc);
    setActionStatus(`Downloaded ${invoiceDoc.invoiceNumber}.pdf`);
  };

  const handleSendToCustomer = async () => {
    if (customer) {
      const msg = `Receipt for ${invoiceNumber}: Total ${formatINR(data.total, { showDecimals: true })}, Paid ${formatINR(amountPaid, { showDecimals: true })} (${formatPaymentMethod(data.paymentMethod)}). Thank you for shopping with ${invoiceDoc?.businessName || 'Vyapari'}!`;
      await sendMessage(customer, 'whatsapp', 'POS Sale Receipt', {}, msg);
      setActionStatus(`Receipt sent to ${customer.name} (${customer.phone || customer.email || 'saved contact'}).`);
      return;
    }

    if (!showWalkInInput) {
      setShowWalkInInput(true);
      return;
    }

    const contact = walkInContact.trim();
    if (!contact) {
      setActionStatus('Enter a phone number or email to send the receipt.');
      return;
    }
    const msg = `Receipt for ${invoiceNumber}: Total ${formatINR(data.total, { showDecimals: true })}, Paid ${formatINR(amountPaid, { showDecimals: true })} (${formatPaymentMethod(data.paymentMethod)}). Thank you for shopping with ${invoiceDoc?.businessName || 'Vyapari'}!`;
    await sendMessage(contact, 'whatsapp', 'POS Sale Receipt', {}, msg);
    setShowWalkInInput(false);
    setWalkInContact('');
    setActionStatus(`Receipt sent to ${contact}.`);
  };

  return (
    <>
      {/* Interactive Screen Card */}
      <div
        role="status"
        aria-live="polite"
        className="vy-no-print"
        style={{
          display: 'flex',
          minHeight: '100%',
          padding: 'var(--page-padding)',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: 'var(--color-background)',
        }}
      >
        <div
          style={{
            width: '100%',
            maxWidth: 500,
            backgroundColor: 'var(--color-surface)',
            padding: 'var(--spacing-32)',
            borderRadius: 'var(--radius-lg)',
            border: '1px solid var(--color-border)',
            boxShadow: 'var(--shadow-lg)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
          }}
        >
          <CheckCircle2 size={64} color="var(--color-success)" style={{ marginBottom: 16 }} />

          <h2 style={{ margin: '0 0 8px 0', fontSize: 24 }}>
            {isCredit ? 'Credit Sale Recorded' : 'Sale & Payment Completed'}
          </h2>
          <p style={{ margin: '0 0 12px 0', color: 'var(--color-muted-text)' }}>
            Processed in {(data.elapsedMs / 1000).toFixed(2)}s
          </p>

          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 12,
              fontWeight: 700,
              padding: '4px 12px',
              borderRadius: 999,
              marginBottom: 20,
              backgroundColor: isCredit ? 'var(--color-warning-soft)' : 'var(--color-success-soft)',
              color: isCredit ? 'var(--color-warning)' : 'var(--color-success)',
            }}
          >
            <Check size={13} />
            {isCredit
              ? `UNPAID CREDIT • ${formatINR(data.total, { showDecimals: true })} Receivable`
              : `PAID ${formatINR(amountPaid, { showDecimals: true })} via ${formatPaymentMethod(data.paymentMethod)}`}
          </span>

          <div
            style={{
              width: '100%',
              padding: 16,
              backgroundColor: 'var(--color-background)',
              borderRadius: 'var(--radius-sm)',
              marginBottom: 20,
              textAlign: 'left',
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
              fontSize: 14,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--color-muted-text)' }}>Invoice Number</span>
              <span style={{ fontWeight: 600 }}>{invoiceNumber}</span>
            </div>
            {data.outletName && (
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--color-muted-text)' }}>Outlet</span>
                <span style={{ fontWeight: 500 }}>{data.outletName}</span>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--color-muted-text)' }}>Total Amount</span>
              <span style={{ fontWeight: 700, fontSize: 16 }} className="tabular-nums">
                {formatINR(data.total, { showDecimals: true })}
              </span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--color-muted-text)' }}>Amount Paid</span>
              <span
                style={{
                  fontWeight: 700,
                  color: isCredit ? 'var(--color-warning)' : 'var(--color-success)',
                }}
                className="tabular-nums"
              >
                {formatINR(amountPaid, { showDecimals: true })}
              </span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--color-muted-text)' }}>Payment Method</span>
              <span style={{ fontWeight: 500 }}>{formatPaymentMethod(data.paymentMethod)}</span>
            </div>
            {data.paymentReference && (
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--color-muted-text)' }}>Reference / UTR</span>
                <span style={{ fontWeight: 500 }}>{data.paymentReference}</span>
              </div>
            )}
            {data.paymentMethod === 'cash' && data.cashTendered !== undefined && (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--color-muted-text)' }}>Cash Tendered</span>
                  <span className="tabular-nums">{formatINR(data.cashTendered, { showDecimals: true })}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--color-muted-text)' }}>Change Returned</span>
                  <span className="tabular-nums" style={{ fontWeight: 600 }}>
                    {formatINR(data.changeDue || 0, { showDecimals: true })}
                  </span>
                </div>
              </>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--color-muted-text)' }}>Customer</span>
              <span>{customer ? customer.name : 'Walk-in'}</span>
            </div>
          </div>

          {showWalkInInput && !customer && (
            <div style={{ display: 'flex', gap: 8, width: '100%', marginBottom: 14 }}>
              <Input
                placeholder="Customer WhatsApp / Phone"
                value={walkInContact}
                onChange={(e: any) => setWalkInContact(e.target.value)}
                style={{ flex: 1 }}
              />
              <Button type="button" variant="primary" onClick={handleSendToCustomer}>
                Send
              </Button>
            </div>
          )}

          {actionStatus && (
            <div
              style={{
                width: '100%',
                marginBottom: 14,
                padding: '8px 12px',
                borderRadius: 'var(--radius-sm)',
                backgroundColor: 'var(--color-success-soft)',
                color: 'var(--color-success)',
                fontSize: 12,
                fontWeight: 600,
              }}
            >
              {actionStatus}
            </div>
          )}

          <div style={{ display: 'flex', gap: 12, width: '100%', flexWrap: 'wrap', justifyContent: 'center', marginBottom: 20 }}>
            <Button
              type="button"
              onClick={handleViewInvoice}
              style={{ flex: '1 1 45%', backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
            >
              <FileText size={16} style={{ marginRight: 8 }} /> View Invoice
            </Button>
            <Button
              type="button"
              onClick={handlePrint}
              style={{ flex: '1 1 45%', backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
            >
              <Printer size={16} style={{ marginRight: 8 }} /> Print
            </Button>
            <Button
              type="button"
              onClick={handleDownloadPdf}
              style={{ flex: '1 1 45%', backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
            >
              <Download size={16} style={{ marginRight: 8 }} /> Download PDF
            </Button>
            <Button
              type="button"
              onClick={handleSendToCustomer}
              style={{ flex: '1 1 45%', backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
            >
              <MessageSquare size={16} style={{ marginRight: 8 }} /> Send to Customer
            </Button>
          </div>

          <Button type="button" onClick={onReset} variant="primary" style={{ width: '100%', minHeight: 46 }}>
            New Sale
          </Button>
        </div>
      </div>

      {/* In-place Invoice Preview Modal (keeps user on Sale Completed screen) */}
      {invoiceDoc && (
        <div className="vy-no-print">
          <Modal
            isOpen={showInvoicePreview}
            onClose={() => setShowInvoicePreview(false)}
            title={`Tax Invoice — ${invoiceDoc.invoiceNumber}`}
          >
            <div style={{ maxHeight: '70vh', overflowY: 'auto', backgroundColor: '#fff', border: '1px solid var(--color-border)', borderRadius: 8, padding: 20, fontFamily: 'sans-serif', color: '#111' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '2px solid #222', paddingBottom: 12, marginBottom: 16 }}>
                <div>
                  <h2 style={{ margin: '0 0 4px 0', fontSize: 18 }}>{invoiceDoc.businessName}</h2>
                  <div style={{ fontSize: 12 }}>Outlet: {invoiceDoc.outletName}</div>
                  {invoiceDoc.outletAddress && <div style={{ fontSize: 12 }}>{invoiceDoc.outletAddress}</div>}
                  <div style={{ fontSize: 12, marginTop: 4 }}>GSTIN: {invoiceDoc.gstin}</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <h1 style={{ margin: '0 0 4px 0', fontSize: 18 }}>TAX INVOICE</h1>
                  <div style={{ fontSize: 12 }}><strong>Invoice #:</strong> {invoiceDoc.invoiceNumber}</div>
                  <div style={{ fontSize: 12 }}>
                    <strong>Date:</strong> {new Date(invoiceDoc.createdAt).toLocaleString('en-IN')}
                  </div>
                  <div style={{ fontSize: 12, fontWeight: 700, marginTop: 4 }}>
                    Status: {invoiceDoc.status.toUpperCase()}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16, fontSize: 12, flexWrap: 'wrap', gap: 8 }}>
                <div>
                  <strong>Bill To:</strong> {invoiceDoc.customerName}
                  {invoiceDoc.customerPhone ? ` (${invoiceDoc.customerPhone})` : ''}
                </div>
                <div>
                  <strong>Payment:</strong> {invoiceDoc.paymentMethodLabel}
                  {data.paymentReference ? ` • Ref: ${data.paymentReference}` : ''}
                </div>
              </div>

              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12, marginBottom: 16 }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid #333', textAlign: 'left' }}>
                    <th style={{ padding: '6px 4px' }}>#</th>
                    <th style={{ padding: '6px 4px' }}>Product</th>
                    <th style={{ padding: '6px 4px' }}>HSN</th>
                    <th style={{ padding: '6px 4px', textAlign: 'right' }}>Qty</th>
                    <th style={{ padding: '6px 4px', textAlign: 'right' }}>GST</th>
                    <th style={{ padding: '6px 4px', textAlign: 'right' }}>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {invoiceDoc.items.map(item => (
                    <tr key={item.serial} style={{ borderBottom: '1px solid #ddd' }}>
                      <td style={{ padding: '6px 4px' }}>{item.serial}</td>
                      <td style={{ padding: '6px 4px' }}>{item.description}</td>
                      <td style={{ padding: '6px 4px' }}>{item.hsnCode}</td>
                      <td style={{ padding: '6px 4px', textAlign: 'right' }}>{item.quantity}</td>
                      <td style={{ padding: '6px 4px', textAlign: 'right' }}>{item.gstRate}%</td>
                      <td style={{ padding: '6px 4px', textAlign: 'right' }}>{formatINR(item.total, { showDecimals: true })}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <div style={{ width: 250, fontSize: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                    <span>Subtotal (Excl. GST)</span>
                    <span>{formatINR(invoiceDoc.subtotalExclusive, { showDecimals: true })}</span>
                  </div>
                  {Object.entries(invoiceDoc.gstGroups).map(([rate, g]) => (
                    <div key={rate} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                      <span>GST ({rate}%)</span>
                      <span>{formatINR(g.cgst + g.sgst, { showDecimals: true })}</span>
                    </div>
                  ))}
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, fontSize: 14, borderTop: '1px solid #333', paddingTop: 6, marginTop: 6 }}>
                    <span>Grand Total</span>
                    <span>{formatINR(invoiceDoc.grandTotal, { showDecimals: true })}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4 }}>
                    <span>Amount Paid</span>
                    <span>{formatINR(invoiceDoc.amountPaid, { showDecimals: true })}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
                    <span>Balance Due</span>
                    <span>{formatINR(invoiceDoc.balanceDue, { showDecimals: true })}</span>
                  </div>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 16 }}>
              <Button
                type="button"
                onClick={handlePrint}
                style={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
              >
                <Printer size={15} style={{ marginRight: 6 }} /> Print
              </Button>
              <Button
                type="button"
                onClick={handleDownloadPdf}
                variant="primary"
              >
                <Download size={15} style={{ marginRight: 6 }} /> Download PDF
              </Button>
            </div>
          </Modal>
        </div>
      )}

      {/* Printable Tax Invoice Sheet (hidden on screen, rendered when printing) */}
      {invoiceDoc && (
        <div className="vy-print-only" style={{ padding: 24, fontFamily: 'sans-serif', color: '#111' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '2px solid #222', paddingBottom: 12, marginBottom: 16 }}>
            <div>
              <h2 style={{ margin: '0 0 4px 0', fontSize: 20 }}>{invoiceDoc.businessName}</h2>
              <div style={{ fontSize: 13 }}>Outlet: {invoiceDoc.outletName}</div>
              {invoiceDoc.outletAddress && <div style={{ fontSize: 12 }}>{invoiceDoc.outletAddress}</div>}
              <div style={{ fontSize: 12, marginTop: 4 }}>GSTIN: {invoiceDoc.gstin}</div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <h1 style={{ margin: '0 0 4px 0', fontSize: 20 }}>TAX INVOICE</h1>
              <div style={{ fontSize: 13 }}><strong>Invoice #:</strong> {invoiceDoc.invoiceNumber}</div>
              <div style={{ fontSize: 12 }}>
                <strong>Date:</strong> {new Date(invoiceDoc.createdAt).toLocaleString('en-IN')}
              </div>
              <div style={{ fontSize: 12, fontWeight: 700, marginTop: 4 }}>
                Status: {invoiceDoc.status.toUpperCase()}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16, fontSize: 13 }}>
            <div>
              <strong>Bill To:</strong> {invoiceDoc.customerName}
              {invoiceDoc.customerPhone ? ` (${invoiceDoc.customerPhone})` : ''}
            </div>
            <div>
              <strong>Payment:</strong> {invoiceDoc.paymentMethodLabel}
              {data.paymentReference ? ` • Ref: ${data.paymentReference}` : ''}
            </div>
          </div>

          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12, marginBottom: 16 }}>
            <thead>
              <tr style={{ borderBottom: '1px solid #333', textAlign: 'left' }}>
                <th style={{ padding: '6px 4px' }}>#</th>
                <th style={{ padding: '6px 4px' }}>Product</th>
                <th style={{ padding: '6px 4px' }}>HSN</th>
                <th style={{ padding: '6px 4px', textAlign: 'right' }}>Qty</th>
                <th style={{ padding: '6px 4px', textAlign: 'right' }}>GST</th>
                <th style={{ padding: '6px 4px', textAlign: 'right' }}>Total</th>
              </tr>
            </thead>
            <tbody>
              {invoiceDoc.items.map(item => (
                <tr key={item.serial} style={{ borderBottom: '1px solid #ddd' }}>
                  <td style={{ padding: '6px 4px' }}>{item.serial}</td>
                  <td style={{ padding: '6px 4px' }}>{item.description}</td>
                  <td style={{ padding: '6px 4px' }}>{item.hsnCode}</td>
                  <td style={{ padding: '6px 4px', textAlign: 'right' }}>{item.quantity}</td>
                  <td style={{ padding: '6px 4px', textAlign: 'right' }}>{item.gstRate}%</td>
                  <td style={{ padding: '6px 4px', textAlign: 'right' }}>{formatINR(item.total, { showDecimals: true })}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <div style={{ width: 260, fontSize: 13 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                <span>Subtotal (Excl. GST)</span>
                <span>{formatINR(invoiceDoc.subtotalExclusive, { showDecimals: true })}</span>
              </div>
              {Object.entries(invoiceDoc.gstGroups).map(([rate, g]) => (
                <div key={rate} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4, fontSize: 12 }}>
                  <span>GST ({rate}%)</span>
                  <span>{formatINR(g.cgst + g.sgst, { showDecimals: true })}</span>
                </div>
              ))}
              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, fontSize: 15, borderTop: '1px solid #333', paddingTop: 6, marginTop: 6 }}>
                <span>Grand Total</span>
                <span>{formatINR(invoiceDoc.grandTotal, { showDecimals: true })}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4 }}>
                <span>Amount Paid</span>
                <span>{formatINR(invoiceDoc.amountPaid, { showDecimals: true })}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
                <span>Balance Due</span>
                <span>{formatINR(invoiceDoc.balanceDue, { showDecimals: true })}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
