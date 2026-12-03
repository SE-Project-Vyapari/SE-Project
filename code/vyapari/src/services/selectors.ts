import type * as Types from '../types';
import { isInvoiceOverdue } from './mockApi';

export type StockStatusLabel =
  | 'Out of Stock'
  | 'Critical'
  | 'Low Stock'
  | 'Overstock'
  | 'Healthy';

export function getStockStatus(quantity: number, reorderLevel: number): StockStatusLabel {
  if (quantity <= 0) return 'Out of Stock';
  if (quantity <= reorderLevel * 0.25) return 'Critical';
  if (quantity <= reorderLevel) return 'Low Stock';
  if (reorderLevel > 0 && quantity >= reorderLevel * 3) return 'Overstock';
  return 'Healthy';
}

export function getOutletInventoryRecord(
  records: Types.InventoryRecord[],
  productId: string,
  outletId: string
): Types.InventoryRecord | undefined {
  return records.find(r => r.productId === productId && r.outletId === outletId);
}

export function getOutletStockQuantity(
  records: Types.InventoryRecord[],
  productId: string,
  outletId: string
): number {
  return getOutletInventoryRecord(records, productId, outletId)?.quantity ?? 0;
}

export function getProductInventorySummary(
  records: Types.InventoryRecord[],
  productId?: string,
  outletId?: string
): { quantity: number; reorderLevel: number; hasRecords: boolean } {
  if (!productId) {
    return { quantity: 0, reorderLevel: 0, hasRecords: false };
  }
  const matching = outletId
    ? records.filter(r => r.productId === productId && r.outletId === outletId)
    : records.filter(r => r.productId === productId);
  return {
    quantity: matching.reduce((sum, r) => sum + r.quantity, 0),
    reorderLevel: matching.reduce((sum, r) => sum + r.reorderLevel, 0),
    hasRecords: matching.length > 0,
  };
}

export function getLowStockRecords(records: Types.InventoryRecord[]): Types.InventoryRecord[] {
  return records.filter(r => r.quantity <= r.reorderLevel);
}

export function getOutstandingTotal(invoices: Types.Invoice[]): number {
  return invoices
    .filter(i => i.status !== 'paid' && i.status !== 'cancelled')
    .reduce((sum, i) => sum + Math.max(0, i.amount - (i.amountPaid || 0)), 0);
}

export function getOverdueInvoices(invoices: Types.Invoice[]): Types.Invoice[] {
  return invoices.filter(i => i.status === 'overdue' || isInvoiceOverdue(i));
}

export function getHighChurnScores(churnScores: Types.ChurnScore[]): Types.ChurnScore[] {
  return churnScores.filter(c => c.riskLevel === 'high');
}

export function getPendingPayrollRuns(payrollRuns: Types.PayrollRun[]): Types.PayrollRun[] {
  return payrollRuns.filter(p => p.status === 'draft' || p.status === 'calculated');
}

