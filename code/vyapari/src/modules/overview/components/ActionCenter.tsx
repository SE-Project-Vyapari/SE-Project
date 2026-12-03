import { useStore } from '../../../services/store';
import { useAuth } from '../../../app-shell/auth/AuthContext';
import { Card } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, AlertTriangle, CreditCard, Users, TrendingUp } from 'lucide-react';
import {
  getLowStockRecords,
  getOverdueInvoices,
  getHighChurnScores,
  getPendingPayrollRuns,
} from '../../../services/selectors';

export const ActionCenter = () => {
  const store = useStore();
  const { currentUser } = useAuth();
  const navigate = useNavigate();
  const activeOutletId = currentUser?.outletId;

  const scopedInventory = activeOutletId
    ? store.inventoryRecords.filter(r => r.outletId === activeOutletId)
    : store.inventoryRecords;
  const scopedOrders = activeOutletId
    ? store.orders.filter(o => o.outletId === activeOutletId)
    : store.orders;
  const scopedOrderIds = new Set(scopedOrders.map(o => o.id));
  const scopedInvoices = activeOutletId
    ? store.invoices.filter(i => scopedOrderIds.has(i.orderId))
    : store.invoices;

  const actions = [];

  // Low Stock (includes critical and out of stock, consistent with BusinessHealth & Inventory)
  const lowStockCount = getLowStockRecords(scopedInventory).length;
  if (lowStockCount > 0) {
    actions.push({
      id: 'low-stock',
      icon: AlertTriangle,
      color: 'var(--color-warning)',
      message: `${lowStockCount} items are low on stock or out of stock.`,
      cta: 'Reorder',
      route: '/inventory?filter=low'
    });
  }

  // Overdue Invoices
  const overdueCount = getOverdueInvoices(scopedInvoices).length;
  if (overdueCount > 0) {
    actions.push({
      id: 'overdue-invoices',
      icon: CreditCard,
      color: 'var(--color-danger)',
      message: `${overdueCount} overdue invoices require follow-up.`,
      cta: 'View Invoices',
      route: '/invoices?filter=overdue'
    });
  }

  // High Churn Risk (Wired to live Churn Intelligence scoring)
  const highChurnCount = getHighChurnScores(store.churnScores || []).length;
  if (highChurnCount > 0) {
    actions.push({
      id: 'high-churn',
      icon: Users,
      color: 'var(--color-danger)',
      message: `${highChurnCount} customer-product relationships show high churn risk.`,
      cta: 'Review',
      route: '/insights?filter=high'
    });
  }

  // Pending Payroll (Draft & Calculated runs needing review/approval)
  const pendingPayroll = getPendingPayrollRuns(store.payrollRuns || []).length;
  if (pendingPayroll > 0) {
    actions.push({
      id: 'pending-payroll',
      icon: AlertCircle,
      color: 'var(--color-warning)',
      message: `${pendingPayroll} payroll ${pendingPayroll === 1 ? 'run is' : 'runs are'} pending calculation or approval.`,
      cta: 'Review Payroll',
      route: '/payroll'
    });
  }

  // Demand Forecast Stock-out Risk (Prompt 16 live wiring)
  const stockoutRiskCount = store.products.filter(p => {
    const stock = scopedInventory
      .filter(r => r.productId === p.id)
      .reduce((sum, r) => sum + r.quantity, 0);
    // Recent 14-day velocity
    const orderItems = store.orderItems.filter(
      oi => oi.productId === p.id && (!activeOutletId || scopedOrderIds.has(oi.orderId))
    );
    const recentUnits = orderItems.reduce((sum, oi) => sum + oi.quantity, 0);
    const forecast14d = Math.round((recentUnits / 30) * 14);
    return forecast14d > 0 && stock < forecast14d;
  }).length;

  if (stockoutRiskCount > 0) {
    actions.push({
      id: 'forecast-stockout',
      icon: TrendingUp,
      color: 'var(--color-primary)',
      message: `${stockoutRiskCount} ${stockoutRiskCount === 1 ? 'product is' : 'products are'} projected to stock out within 14 days.`,
      cta: 'View Forecast',
      route: '/forecasting'
    });
  }

  return (
    <Card style={{ padding: 'var(--spacing-24)', display: 'flex', flexDirection: 'column' }}>
      <h3 className="vy-card-title" style={{ marginBottom: 16 }}>Action Center</h3>
      <div style={{ flex: 1, overflowY: 'auto' }}>
        {actions.length === 0 ? (
          <div style={{ padding: 40, textAlign: 'center', color: 'var(--color-muted-text)' }}>
            <span style={{ fontSize: 40, display: 'block', marginBottom: 16 }}>🎉</span>
            Nothing needs attention right now. Great job!
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {actions.map(action => (
              <div key={action.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, padding: 12, backgroundColor: 'var(--color-surface-sunken)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, flex: '1 1 180px', minWidth: 0 }}>
                  <action.icon color={action.color} size={20} />
                  <span style={{ fontSize: 14 }}>{action.message}</span>
                </div>
                <Button onClick={() => navigate(action.route)} style={{ padding: '4px 12px', fontSize: 12, backgroundColor: 'transparent', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}>
                  {action.cta}
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>
    </Card>
  );
};
