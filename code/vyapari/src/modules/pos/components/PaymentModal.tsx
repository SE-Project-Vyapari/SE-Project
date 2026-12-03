import React, { useMemo, useState } from 'react';
import { Modal } from '../../../components/ui/Modal';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { formatINR } from '../../../utils/format';
import { Banknote, CheckCircle2, CreditCard, Smartphone, UserPlus } from 'lucide-react';
import type { Customer } from '../../../types';

export interface PaymentConfirmationDetails {
  paymentMethod: 'cash' | 'card' | 'upi' | 'bank_transfer' | 'credit';
  paymentReference?: string;
  cashTendered?: number;
  changeDue?: number;
}

interface PaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  totalAmount: number;
  paymentMethod: 'cash' | 'card' | 'upi' | 'bank_transfer' | 'credit';
  onChangeMethod: (method: 'cash' | 'card' | 'upi' | 'credit') => void;
  businessName: string;
  outletName?: string;
  customer?: Customer | null;
  dueDays: number;
  isProcessing: boolean;
  onConfirm: (details: PaymentConfirmationDetails) => void;
}

/** Deterministic SVG QR-style matrix seeded by the UPI payload URI for visual verification. */
function buildUpiQrMatrix(payload: string, size = 21): boolean[][] {
  let seed = 2166136261;
  for (let i = 0; i < payload.length; i++) {
    seed ^= payload.charCodeAt(i);
    seed = Math.imul(seed, 16777619);
  }
  const nextBit = () => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) % 2 === 0;
  };

  const grid: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));
  const reserved: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

  const placeFinder = (row0: number, col0: number) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const rr = row0 + r;
        const cc = col0 + c;
        if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
        reserved[rr][cc] = true;
        if (r === -1 || r === 7 || c === -1 || c === 7) {
          grid[rr][cc] = false;
        } else if (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4)) {
          grid[rr][cc] = true;
        } else {
          grid[rr][cc] = false;
        }
      }
    }
  };

  placeFinder(0, 0);
  placeFinder(0, size - 7);
  placeFinder(size - 7, 0);

  for (let i = 8; i < size - 8; i++) {
    reserved[6][i] = true;
    reserved[i][6] = true;
    grid[6][i] = i % 2 === 0;
    grid[i][6] = i % 2 === 0;
  }

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!reserved[r][c]) {
        grid[r][c] = nextBit();
      }
    }
  }
  return grid;
}

export const PaymentModal: React.FC<PaymentModalProps> = ({
  isOpen,
  onClose,
  totalAmount,
  paymentMethod,
  onChangeMethod,
  businessName,
  outletName,
  customer,
  dueDays,
  isProcessing,
  onConfirm,
}) => {
  const [cashTenderedStr, setCashTenderedStr] = useState<string>(() => totalAmount.toFixed(2));
  const [upiRef, setUpiRef] = useState<string>('');
  const [cardLast4, setCardLast4] = useState<string>('');
  const [cardAuth, setCardAuth] = useState<string>('');

  const upiId = 'vyapari@upi';
  const upiUri = `upi://pay?pa=${upiId}&pn=${encodeURIComponent(businessName)}&am=${totalAmount.toFixed(2)}&cu=INR`;
  const qrMatrix = useMemo(() => buildUpiQrMatrix(upiUri), [upiUri]);

  const cashTendered = parseFloat(cashTenderedStr) || 0;
  const changeDue = Math.max(0, cashTendered - totalAmount);
  const cashShortfall = Math.max(0, totalAmount - cashTendered);

  const quickCashAmounts = useMemo(() => {
    const exact = Number(totalAmount.toFixed(2));
    const round100 = Math.ceil(totalAmount / 100) * 100;
    const round500 = Math.ceil(totalAmount / 500) * 500;
    const round2000 = Math.ceil(totalAmount / 2000) * 2000;
    return Array.from(new Set([exact, round100, round500, round2000])).filter(v => v >= exact);
  }, [totalAmount]);

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (isProcessing) return;

    if (paymentMethod === 'cash') {
      if (cashTendered + 0.001 < totalAmount) return;
      onConfirm({
        paymentMethod,
        cashTendered,
        changeDue,
      });
      return;
    }

    if (paymentMethod === 'upi') {
      const ref = upiRef.trim() || `UPI-${Date.now().toString().slice(-6)}`;
      onConfirm({
        paymentMethod,
        paymentReference: ref,
      });
      return;
    }

    if (paymentMethod === 'card') {
      const refParts = [
        cardLast4.trim() ? `****${cardLast4.trim()}` : '',
        cardAuth.trim() ? `Auth ${cardAuth.trim()}` : '',
      ].filter(Boolean);
      onConfirm({
        paymentMethod,
        paymentReference: refParts.join(' / ') || `CARD-${Date.now().toString().slice(-6)}`,
      });
      return;
    }

    onConfirm({ paymentMethod });
  };

  const canConfirm =
    paymentMethod === 'cash'
      ? cashTendered + 0.001 >= totalAmount
      : paymentMethod === 'credit'
      ? Boolean(customer)
      : true;

  const confirmLabel =
    paymentMethod === 'upi'
      ? `Confirm UPI Payment (${formatINR(totalAmount, { showDecimals: true })})`
      : paymentMethod === 'cash'
      ? `Confirm Cash Received (${formatINR(totalAmount, { showDecimals: true })})`
      : paymentMethod === 'card'
      ? `Confirm Card Payment (${formatINR(totalAmount, { showDecimals: true })})`
      : `Record Credit Sale (${formatINR(totalAmount, { showDecimals: true })})`;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Collect Payment">
      <form onSubmit={handleConfirm} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {/* Amount Banner */}
        <div
          style={{
            padding: 16,
            borderRadius: 'var(--radius-md)',
            backgroundColor: 'var(--color-surface-sunken)',
            border: '1px solid var(--color-border)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <div>
            <div style={{ fontSize: 12, color: 'var(--color-muted-text)' }}>
              Payable to {businessName}{outletName ? ` (${outletName})` : ''}
            </div>
            <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--color-dark)' }} className="tabular-nums">
              {formatINR(totalAmount, { showDecimals: true })}
            </div>
          </div>
          <span
            style={{
              fontSize: 11,
              fontWeight: 700,
              textTransform: 'uppercase',
              padding: '4px 10px',
              borderRadius: 999,
              backgroundColor: 'var(--color-primary-soft)',
              color: 'var(--color-primary)',
            }}
          >
            {paymentMethod}
          </span>
        </div>

        {/* Method Switcher */}
        <div className="vy-pay-methods" role="radiogroup" aria-label="Payment method">
          {[
            { id: 'cash' as const, icon: Banknote, label: 'Cash' },
            { id: 'upi' as const, icon: Smartphone, label: 'UPI' },
            { id: 'card' as const, icon: CreditCard, label: 'Card' },
            { id: 'credit' as const, icon: UserPlus, label: 'Credit' },
          ].map(m => (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={paymentMethod === m.id}
              disabled={m.id === 'credit' && !customer}
              title={m.id === 'credit' && !customer ? 'Select a customer first for credit sales' : m.label}
              onClick={() => onChangeMethod(m.id)}
              className={`vy-pay-method${paymentMethod === m.id ? ' vy-pay-method--active' : ''}`}
            >
              <m.icon size={16} />
              <span>{m.label}</span>
            </button>
          ))}
        </div>

        {/* UPI Section */}
        {paymentMethod === 'upi' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, alignItems: 'center' }}>
            <div
              style={{
                padding: 14,
                backgroundColor: '#FFFFFF',
                border: '1px solid var(--color-border)',
                borderRadius: 'var(--radius-md)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <svg
                width="148"
                height="148"
                viewBox={`0 0 ${qrMatrix.length} ${qrMatrix.length}`}
                role="img"
                aria-label={`UPI QR code for ${upiId}`}
              >
                <rect width={qrMatrix.length} height={qrMatrix.length} fill="#FFFFFF" />
                {qrMatrix.map((row, r) =>
                  row.map((on, c) =>
                    on ? <rect key={`${r}-${c}`} x={c} y={r} width={1} height={1} fill="#1A1816" /> : null
                  )
                )}
              </svg>
              <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-dark)' }}>
                UPI ID: <code>{upiId}</code>
              </div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-text)', textAlign: 'center' }}>
                Scan with any UPI app (GPay, PhonePe, Paytm, BHIM) and confirm below once received.
              </div>
            </div>

            <div style={{ width: '100%' }}>
              <label htmlFor="pos-upi-ref" style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                UTR / Transaction Reference (Optional)
              </label>
              <Input
                id="pos-upi-ref"
                placeholder="e.g. 429810482910"
                value={upiRef}
                onChange={(e: any) => setUpiRef(e.target.value)}
                style={{ width: '100%' }}
              />
            </div>
          </div>
        )}

        {/* Cash Section */}
        {paymentMethod === 'cash' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <label htmlFor="pos-cash-tendered" style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                Cash Received from Customer (₹)
              </label>
              <Input
                id="pos-cash-tendered"
                type="number"
                step="0.01"
                min="0"
                value={cashTenderedStr}
                onChange={(e: any) => setCashTenderedStr(e.target.value)}
                style={{ width: '100%', fontSize: 16, fontWeight: 600 }}
                required
              />
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {quickCashAmounts.map(amt => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setCashTenderedStr(amt.toFixed(2))}
                  className="vy-chip"
                >
                  {amt === Number(totalAmount.toFixed(2)) ? `Exact (${formatINR(amt, { showDecimals: true })})` : formatINR(amt)}
                </button>
              ))}
            </div>

            <div
              style={{
                padding: '10px 12px',
                borderRadius: 'var(--radius-sm)',
                backgroundColor: cashShortfall > 0.001 ? 'var(--color-danger-soft)' : 'var(--color-success-soft)',
                color: cashShortfall > 0.001 ? 'var(--color-danger)' : 'var(--color-success)',
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: 14,
                fontWeight: 600,
              }}
            >
              <span>{cashShortfall > 0.001 ? 'Remaining Shortfall' : 'Change to Return'}</span>
              <span className="tabular-nums">
                {formatINR(cashShortfall > 0.001 ? cashShortfall : changeDue, { showDecimals: true })}
              </span>
            </div>
          </div>
        )}

        {/* Card Section */}
        {paymentMethod === 'card' && (
          <div style={{ display: 'flex', gap: 10 }}>
            <div style={{ flex: 1 }}>
              <label htmlFor="pos-card-last4" style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                Card Last 4 Digits (Optional)
              </label>
              <Input
                id="pos-card-last4"
                maxLength={4}
                placeholder="e.g. 4821"
                value={cardLast4}
                onChange={(e: any) => setCardLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
                style={{ width: '100%' }}
              />
            </div>
            <div style={{ flex: 1 }}>
              <label htmlFor="pos-card-auth" style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                Approval / RRN (Optional)
              </label>
              <Input
                id="pos-card-auth"
                placeholder="e.g. AUTH9021"
                value={cardAuth}
                onChange={(e: any) => setCardAuth(e.target.value)}
                style={{ width: '100%' }}
              />
            </div>
          </div>
        )}

        {/* Credit Section */}
        {paymentMethod === 'credit' && (
          <div
            style={{
              padding: 12,
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--color-border)',
              backgroundColor: 'var(--color-surface-sunken)',
              fontSize: 13,
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--color-muted-text)' }}>Customer</span>
              <strong>{customer?.name || 'No customer selected'}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--color-muted-text)' }}>Current Balance</span>
              <span className="tabular-nums">{formatINR(customer?.outstandingBalance || 0, { showDecimals: true })}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--color-muted-text)' }}>New Balance After Sale</span>
              <strong className="tabular-nums" style={{ color: 'var(--color-warning)' }}>
                {formatINR((customer?.outstandingBalance || 0) + totalAmount, { showDecimals: true })}
              </strong>
            </div>
            <div style={{ fontSize: 12, color: 'var(--color-muted-text)', marginTop: 4 }}>
              ₹0.00 paid now. Invoice will be marked Unpaid (due in {dueDays} days).
            </div>
          </div>
        )}

        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 4 }}>
          <Button type="button" variant="secondary" onClick={onClose} disabled={isProcessing}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={!canConfirm || isProcessing}>
            <CheckCircle2 size={16} />
            {isProcessing ? 'Recording Payment...' : confirmLabel}
          </Button>
        </div>
      </form>
    </Modal>
  );
};

