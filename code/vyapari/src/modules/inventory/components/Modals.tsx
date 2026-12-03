import React, { useState } from 'react';
import { Modal } from '../../../components/ui/Modal';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Select } from '../../../components/ui/Select';
import { useStore } from '../../../services/store';
import { mockApi } from '../../../services/mockApi';
import { getOutletStockQuantity } from '../../../services/selectors';
import { BarcodeScannerModal } from '../../scanner';
import { AlertCircle, Camera } from 'lucide-react';

export const AddProductModal = ({ isOpen, onClose, businessId, outletId }: { isOpen: boolean; onClose: () => void; businessId: string; outletId: string }) => {
  const [formData, setFormData] = useState({
    name: '', sku: '', barcode: '', category: '', price: 0, cost: 0, initialStock: 0, reorderLevel: 5
  });
  const [isBarcodeScannerOpen, setIsBarcodeScannerOpen] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await mockApi.addProduct({ ...formData, businessId, outletId });
      onClose();
    } catch (err: any) { alert(err.message); }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Add New Product">
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <Input placeholder="Product Name" required value={formData.name} onChange={(e: any) => setFormData({...formData, name: e.target.value})} />
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <Input placeholder="SKU" required value={formData.sku} onChange={(e: any) => setFormData({...formData, sku: e.target.value})} />
          <Input placeholder="Barcode (Optional)" value={formData.barcode} onChange={(e: any) => setFormData({...formData, barcode: e.target.value})} style={{ flex: 1 }} />
          <Button
            type="button"
            onClick={() => setIsBarcodeScannerOpen(true)}
            style={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)', color: 'var(--color-text)', padding: '8px 10px' }}
            title="Scan to fill barcode field"
          >
            <Camera size={16} />
          </Button>
        </div>
        <Input placeholder="Category" required value={formData.category} onChange={(e: any) => setFormData({...formData, category: e.target.value})} />
        <div style={{ display: 'flex', gap: 8 }}>
          <Input type="number" placeholder="Cost Price" required value={formData.cost || ''} onChange={(e: any) => setFormData({...formData, cost: Number(e.target.value)})} />
          <Input type="number" placeholder="Selling Price" required value={formData.price || ''} onChange={(e: any) => setFormData({...formData, price: Number(e.target.value)})} />
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <Input type="number" placeholder="Initial Stock" required value={formData.initialStock || ''} onChange={(e: any) => setFormData({...formData, initialStock: Number(e.target.value)})} />
          <Input type="number" placeholder="Reorder Level" required value={formData.reorderLevel || ''} onChange={(e: any) => setFormData({...formData, reorderLevel: Number(e.target.value)})} />
        </div>
        <Button type="submit" style={{ backgroundColor: 'var(--color-primary)', color: 'white' }}>Save Product</Button>
      </form>
      {isBarcodeScannerOpen && (
        <BarcodeScannerModal
          title="Scan Product Barcode"
          onClose={() => setIsBarcodeScannerOpen(false)}
          onScan={(barcode) => {
            setFormData(prev => ({ ...prev, barcode }));
            return { ok: true, message: `Filled barcode: ${barcode}` };
          }}
        />
      )}
    </Modal>
  );
};

export const AdjustStockModal = ({
  isOpen,
  onClose,
  productId,
  outletId,
  onAdjusted,
}: {
  isOpen: boolean;
  onClose: () => void;
  productId: string;
  outletId: string;
  onAdjusted?: (summary: string) => void;
}) => {
  const store = useStore();
  const product = store.products.find(p => p.id === productId);
  const outlet = store.outlets.find(o => o.id === outletId);
  const currentQty = getOutletStockQuantity(store.inventoryRecords, productId, outletId);

  const [change, setChange] = useState<number>(0);
  const [reason, setReason] = useState<'in' | 'out' | 'adjustment'>('adjustment');
  const [step, setStep] = useState<'edit' | 'confirm'>('edit');
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const projectedQty = currentQty + change;

  const handleRequestConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (change === 0) {
      setErrorMsg('Please enter a non-zero quantity change.');
      return;
    }
    if (projectedQty < 0) {
      setErrorMsg(`Cannot reduce stock below 0 (current stock is ${currentQty}).`);
      return;
    }
    setErrorMsg(null);
    setStep('confirm');
  };

  const handleConfirmYes = async () => {
    if (isSaving) return;
    setIsSaving(true);
    setErrorMsg(null);
    try {
      const result = await mockApi.adjustStock({ productId, outletId, change, reason });
      onAdjusted?.(
        `Updated ${product?.name || 'product'} at ${outlet?.name || 'outlet'} to ${result.inventory.quantity} in stock.`
      );
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to adjust stock.');
      setStep('edit');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Adjust Stock">
      {step === 'edit' ? (
        <form onSubmit={handleRequestConfirm} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div
            style={{
              padding: 12,
              borderRadius: 'var(--radius-sm)',
              backgroundColor: 'var(--color-surface-sunken)',
              border: '1px solid var(--color-border)',
              fontSize: 13,
              display: 'flex',
              flexDirection: 'column',
              gap: 4,
            }}
          >
            <div style={{ fontWeight: 600, color: 'var(--color-dark)' }}>{product?.name || productId}</div>
            <div style={{ color: 'var(--color-muted-text)' }}>
              Outlet: <strong>{outlet?.name || outletId}</strong> • Current Stock: <strong>{currentQty}</strong>
            </div>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Reason</label>
            <Select value={reason} onChange={(e: any) => setReason(e.target.value as any)}>
              <option value="adjustment">Correction (Misc)</option>
              <option value="in">Purchase / Received</option>
              <option value="out">Damage / Loss / Return</option>
            </Select>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
              Quantity Change (e.g. -5 or 10)
            </label>
            <Input
              type="number"
              placeholder="Quantity Change (e.g. -5 or 10)"
              required
              value={change || ''}
              onChange={(e: any) => {
                setChange(Number(e.target.value));
                setErrorMsg(null);
              }}
            />
          </div>

          {change !== 0 && (
            <div
              style={{
                fontSize: 13,
                padding: '8px 12px',
                borderRadius: 'var(--radius-sm)',
                backgroundColor: projectedQty < 0 ? 'var(--color-danger-soft)' : 'var(--color-surface-sunken)',
                color: projectedQty < 0 ? 'var(--color-danger)' : 'var(--color-text)',
                display: 'flex',
                justifyContent: 'space-between',
              }}
            >
              <span>New Stock After Adjustment</span>
              <strong>
                {currentQty} → {projectedQty}
              </strong>
            </div>
          )}

          {errorMsg && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--color-danger)' }}>
              <AlertCircle size={14} /> {errorMsg}
            </div>
          )}

          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Continue
            </Button>
          </div>
        </form>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div
            style={{
              padding: 14,
              borderRadius: 'var(--radius-sm)',
              backgroundColor: 'var(--color-warning-soft)',
              border: '1px solid var(--color-warning)',
              color: 'var(--color-dark)',
              fontSize: 14,
              lineHeight: 1.5,
            }}
          >
            Are you sure you want to update stock for <strong>{product?.name}</strong> at{' '}
            <strong>{outlet?.name}</strong> from <strong>{currentQty}</strong> to{' '}
            <strong>{projectedQty}</strong> ({change > 0 ? `+${change}` : change})?
          </div>

          {errorMsg && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--color-danger)' }}>
              <AlertCircle size={14} /> {errorMsg}
            </div>
          )}

          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
            <Button type="button" variant="secondary" onClick={() => setStep('edit')} disabled={isSaving}>
              No, Go Back
            </Button>
            <Button type="button" variant="primary" onClick={handleConfirmYes} disabled={isSaving}>
              {isSaving ? 'Updating...' : 'Yes, Update Stock'}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
};

export const TransferStockModal = ({ isOpen, onClose, productId, fromOutletId }: { isOpen: boolean; onClose: () => void; productId: string; fromOutletId: string }) => {
  const store = useStore();
  const outlets = store.outlets.filter(o => o.id !== fromOutletId);
  const [toOutletId, setToOutletId] = useState(outlets[0]?.id || '');
  const [quantity, setQuantity] = useState(0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (quantity <= 0) return alert('Quantity must be > 0');
    try {
      await mockApi.initiateTransfer({ productId, fromOutletId, toOutletId, quantity });
      onClose();
    } catch (err: any) { alert(err.message); }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Transfer Stock">
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <Select value={toOutletId} onChange={(e: any) => setToOutletId(e.target.value)}>
          {outlets.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
        </Select>
        <Input type="number" placeholder="Transfer Quantity" required value={quantity || ''} onChange={(e: any) => setQuantity(Number(e.target.value))} />
        <Button type="submit" style={{ backgroundColor: 'var(--color-primary)', color: 'white' }}>Initiate Transfer</Button>
      </form>
    </Modal>
  );
};
