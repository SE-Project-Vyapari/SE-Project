import React, { useMemo } from 'react';
import { Button } from '../../../components/ui/Button';
import { Modal } from '../../../components/ui/Modal';
import { downloadEan13Png, encodeEan13Bits } from '../../../utils/ean13';
import { Download, Printer } from 'lucide-react';
import type { Product } from '../../../types';

interface BarcodeLabelCardProps {
  product: Product;
}

export const BarcodeLabelCard: React.FC<BarcodeLabelCardProps> = ({ product }) => {
  const code = product.barcode || '';
  const bits = useMemo(() => (code ? encodeEan13Bits(code) : null), [code]);

  if (!code) {
    return (
      <div style={{ fontSize: 13, color: 'var(--color-muted-text)' }}>
        No barcode assigned to this product.
      </div>
    );
  }

  if (!bits) {
    return (
      <div style={{ fontSize: 13, color: 'var(--color-muted-text)' }}>
        Barcode value: <code>{code}</code> (not a valid 13-digit EAN-13 code)
      </div>
    );
  }

  const moduleW = 2.5;
  const quiet = 10;
  const svgW = (bits.length + quiet * 2) * moduleW;
  const barH = 74;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
      <div
        style={{
          backgroundColor: '#FFFFFF',
          border: '1px solid var(--color-border)',
          borderRadius: 'var(--radius-md)',
          padding: '16px 20px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 6,
        }}
      >
        <div style={{ fontSize: 13, fontWeight: 700, color: '#111827' }}>
          {product.name} • ₹{product.price}
        </div>
        <svg
          width={svgW}
          height={barH + 22}
          viewBox={`0 0 ${svgW} ${barH + 22}`}
          role="img"
          aria-label={`EAN-13 barcode ${code} for ${product.name}`}
        >
          <rect width={svgW} height={barH + 22} fill="#FFFFFF" />
          {Array.from(bits).map((b, i) => {
            if (b !== '1') return null;
            const isGuard = i < 3 || (i >= 45 && i < 50) || i >= 92;
            return (
              <rect
                key={i}
                x={(quiet + i) * moduleW}
                y={2}
                width={moduleW}
                height={isGuard ? barH + 7 : barH}
                fill="#000000"
              />
            );
          })}
          <text
            x={(quiet - 4.5) * moduleW}
            y={barH + 17}
            fontSize="12"
            fontFamily="monospace"
            fontWeight="700"
            fill="#111827"
            textAnchor="middle"
          >
            {code[0]}
          </text>
          <text
            x={(quiet + 24) * moduleW}
            y={barH + 17}
            fontSize="12"
            fontFamily="monospace"
            fontWeight="700"
            fill="#111827"
            textAnchor="middle"
          >
            {code.slice(1, 7)}
          </text>
          <text
            x={(quiet + 71) * moduleW}
            y={barH + 17}
            fontSize="12"
            fontFamily="monospace"
            fontWeight="700"
            fill="#111827"
            textAnchor="middle"
          >
            {code.slice(7, 13)}
          </text>
        </svg>
        <div style={{ fontSize: 11, color: '#6b7280' }}>{product.sku}</div>
      </div>

      <div style={{ display: 'flex', gap: 10 }}>
        <Button
          type="button"
          variant="primary"
          size="sm"
          onClick={() => downloadEan13Png(code, product.name, product.price)}
        >
          <Download size={14} /> Download PNG
        </Button>
        <Button type="button" variant="secondary" size="sm" onClick={() => window.print()}>
          <Printer size={14} /> Print Label
        </Button>
      </div>
    </div>
  );
};

export const BarcodeLabelModal = ({
  isOpen,
  onClose,
  product,
}: {
  isOpen: boolean;
  onClose: () => void;
  product: Product | null;
}) => {
  if (!isOpen || !product) return null;
  return (
    <Modal isOpen={isOpen} onClose={onClose} title={`Barcode Label — ${product.name}`}>
      <BarcodeLabelCard product={product} />
    </Modal>
  );
};

