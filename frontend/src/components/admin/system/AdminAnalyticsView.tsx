import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ArrowDownRight, ArrowUpRight, RefreshCw } from 'lucide-react';
import { Button } from '../../ui/Button';
import {
  getAdminAnalyticsApi,
  type AdminAnalytics,
  type AnalyticsKpis,
  type AnalyticsRange,
} from '../../../services/adminSystemApi';

const RANGES: { id: AnalyticsRange; label: string }[] = [
  { id: 'today', label: 'Today' },
  { id: '7d', label: '7 days' },
  { id: '30d', label: '30 days' },
  { id: '90d', label: '90 days' },
  { id: 'year', label: 'This year' },
  { id: 'all', label: 'All time' },
];

const inr = (n: number) => `₹${Math.round(n || 0).toLocaleString('en-IN')}`;
const num = (n: number) => (n || 0).toLocaleString('en-IN');

const STATUS_LABEL: Record<string, string> = {
  PENDING: 'Pending',
  CONFIRMED: 'Confirmed',
  PROCESSING: 'Processing',
  PACKED: 'Packed',
  SHIPPED: 'Shipped',
  OUT_FOR_DELIVERY: 'Out for delivery',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
  RETURN_REQUESTED: 'Return requested',
  RETURNED: 'Returned',
  REFUNDED: 'Refunded',
};

/** Change against the previous period of the same length. */
const Delta: React.FC<{ now: number; before?: number | null; money?: boolean }> = ({ now, before }) => {
  if (before == null) return null;
  if (before === 0) {
    return now === 0 ? <span className="text-xs text-[#8a8a8a]">No change</span> : <span className="text-xs text-[#5e5e5e]">New this period</span>;
  }
  const pct = Math.round(((now - before) / before) * 100);
  const up = pct >= 0;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span className="inline-flex items-center gap-0.5 text-xs text-[#5e5e5e]">
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      <span className="tabular-nums">{up ? '+' : ''}{pct}%</span>
      <span className="sr-only">{up ? 'up' : 'down'} on the previous period</span>
      <span aria-hidden="true" className="text-[#8a8a8a]">&nbsp;vs previous</span>
    </span>
  );
};

const Kpi: React.FC<{ label: string; value: string; now: number; before?: number | null; hint?: string }> = ({ label, value, now, before, hint }) => (
  <div className="rounded-2xl border border-[#e5e5e5] bg-white p-5">
    <span className="block text-xs font-medium text-[#5e5e5e]">{label}</span>
    <span className="mt-2 block text-2xl font-semibold tabular-nums tracking-tight text-black">{value}</span>
    <div className="mt-1 min-h-4">{hint ? <span className="text-xs text-[#8a8a8a]">{hint}</span> : <Delta now={now} before={before} />}</div>
  </div>
);

const RevenueChart: React.FC<{ data: AdminAnalytics }> = ({ data }) => {
  const [hover, setHover] = useState<number | null>(null);
  const points = data.series;
  const max = Math.max(1, ...points.map((p) => p.revenue));
  const labelEvery = Math.max(1, Math.ceil(points.length / 8));
  const ticks = [max, max / 2, 0];

  return (
    <div className="rounded-2xl border border-[#e5e5e5] bg-white p-5">
      <div className="flex items-baseline justify-between">
        <h2 className="text-sm font-semibold text-black">Revenue</h2>
        <span className="text-xs text-[#8a8a8a]">
          by {data.bucket}, cancelled orders excluded
        </span>
      </div>

      {points.every((p) => p.revenue === 0) ? (
        <p className="py-16 text-center text-sm text-[#5e5e5e]">No orders in this period.</p>
      ) : (
        <div className="relative mt-5">
          <div className="flex h-56 gap-3">
            <div className="flex w-16 shrink-0 flex-col justify-between text-right text-[11px] tabular-nums text-[#8a8a8a]" aria-hidden="true">
              {ticks.map((t, i) => (
                <span key={i} className="-translate-y-1/2 first:translate-y-0 last:translate-y-0">{inr(t)}</span>
              ))}
            </div>
            <div className="relative flex-1">
              <div className="pointer-events-none absolute inset-0 flex flex-col justify-between" aria-hidden="true">
                <span className="border-t border-[#f0f0f0]" />
                <span className="border-t border-[#f0f0f0]" />
                <span className="border-t border-[#d9d9d9]" />
              </div>
              <div className="absolute inset-0 flex items-end gap-[2px]" role="img" aria-label={`Revenue by ${data.bucket}. A table with the same figures follows.`}>
                {points.map((p, i) => (
                  <div
                    key={p.start}
                    className="group relative flex h-full flex-1 items-end"
                    onMouseEnter={() => setHover(i)}
                    onMouseLeave={() => setHover(null)}
                  >
                    <div
                      className={`w-full rounded-t-[4px] ${hover === i ? 'bg-black' : 'bg-[#3a3a3a]'}`}
                      style={{ height: `${p.revenue > 0 ? Math.max(2, (p.revenue / max) * 100) : 0}%` }}
                    />
                    {hover === i && (
                      <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 -translate-x-1/2 whitespace-nowrap rounded-lg bg-black px-3 py-2 text-xs text-white shadow-lg">
                        <span className="block font-medium">{p.label}</span>
                        <span className="block tabular-nums">{inr(p.revenue)}</span>
                        <span className="block tabular-nums text-white/70">{num(p.orders)} {p.orders === 1 ? 'order' : 'orders'}</span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div className="ml-[76px] mt-2 flex gap-[2px] text-[11px] text-[#8a8a8a]" aria-hidden="true">
            {points.map((p, i) => (
              <span key={p.start} className="flex-1 truncate text-center">
                {i % labelEvery === 0 ? p.label : ''}
              </span>
            ))}
          </div>
          <table className="sr-only">
            <caption>Revenue and orders by {data.bucket}</caption>
            <thead>
              <tr><th>Period</th><th>Revenue</th><th>Orders</th></tr>
            </thead>
            <tbody>
              {points.map((p) => (
                <tr key={p.start}><td>{p.label}</td><td>{inr(p.revenue)}</td><td>{p.orders}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

const Panel: React.FC<{ title: string; children: React.ReactNode; empty?: boolean; emptyText?: string }> = ({ title, children, empty, emptyText }) => (
  <section className="rounded-2xl border border-[#e5e5e5] bg-white p-5">
    <h2 className="text-sm font-semibold text-black">{title}</h2>
    {empty ? <p className="py-8 text-center text-sm text-[#5e5e5e]">{emptyText || 'Nothing in this period.'}</p> : <div className="mt-4">{children}</div>}
  </section>
);

/** A labelled bar row: magnitude as a thin bar, value as text. */
const BarRow: React.FC<{ label: React.ReactNode; value: string; share: number; sub?: string }> = ({ label, value, share, sub }) => (
  <li className="space-y-1.5">
    <div className="flex items-baseline justify-between gap-3 text-sm">
      <span className="min-w-0 truncate text-black">{label}</span>
      <span className="shrink-0 tabular-nums text-black">
        {value}
        {sub && <span className="ml-2 text-xs text-[#8a8a8a]">{sub}</span>}
      </span>
    </div>
    <div className="h-1.5 rounded-full bg-[#f4f4f4]">
      <div className="h-1.5 rounded-full bg-[#3a3a3a]" style={{ width: `${Math.max(2, share * 100)}%` }} />
    </div>
  </li>
);

export const AdminAnalyticsView: React.FC = () => {
  const [range, setRange] = useState<AnalyticsRange>('30d');
  const query = useQuery({
    queryKey: ['admin-analytics', range],
    queryFn: ({ signal }) => getAdminAnalyticsApi(range, signal),
    staleTime: 60 * 1000,
  });
  const data = query.data;
  const k: AnalyticsKpis | undefined = data?.kpis;
  const p = data?.previous ?? null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-[#e5e5e5] pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <span className="block text-xs font-bold uppercase tracking-widest text-[#8a8a8a]">System</span>
          <h1 className="mt-1 text-2xl font-extrabold uppercase tracking-tight text-black sm:text-3xl">Analytics</h1>
          <p className="mt-1 max-w-2xl text-xs font-medium text-[#5e5e5e]">
            Calculated from orders and accounts in the database. Store visits are not tracked, so conversion rate is not shown.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div role="tablist" aria-label="Time range" className="flex flex-wrap gap-1">
            {RANGES.map((r) => (
              <button
                key={r.id}
                type="button"
                role="tab"
                aria-selected={range === r.id}
                onClick={() => setRange(r.id)}
                className={`h-9 rounded-full px-3.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-offset-1 ${
                  range === r.id ? 'bg-black text-white' : 'bg-[#f4f4f4] text-[#5e5e5e] hover:text-black'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
          <Button variant="secondary" size="sm" onClick={() => query.refetch()} disabled={query.isFetching} aria-label="Refresh analytics">
            <RefreshCw className={`h-3.5 w-3.5 ${query.isFetching ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </div>

      {query.isError ? (
        <div className="rounded-2xl border border-[#e5e5e5] bg-white p-10 text-center">
          <AlertTriangle className="mx-auto mb-3 h-6 w-6" aria-hidden="true" />
          <p className="text-sm text-[#5e5e5e]">Could not load analytics. Check that the backend is running, then try again.</p>
          <Button variant="secondary" size="sm" className="mt-4" onClick={() => query.refetch()}>Try again</Button>
        </div>
      ) : !data || !k ? (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4" aria-busy="true" aria-label="Loading analytics">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl bg-[#f4f4f4]" />
          ))}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Kpi label="Revenue" value={inr(k.revenue)} now={k.revenue} before={p?.revenue} />
            <Kpi label="Orders" value={num(k.orders)} now={k.orders} before={p?.orders} />
            <Kpi label="Average order value" value={inr(k.averageOrderValue)} now={k.averageOrderValue} before={p?.averageOrderValue} />
            <Kpi label="Units sold" value={num(k.unitsSold)} now={k.unitsSold} before={p?.unitsSold} />
            <Kpi label="New customer accounts" value={num(k.newCustomers)} now={k.newCustomers} before={p?.newCustomers} />
            <Kpi
              label="Returning customers"
              value={num(k.returningCustomers)}
              now={k.returningCustomers}
              hint={`of ${num(k.payingCustomers)} who ordered`}
            />
            <Kpi label="Discounts given" value={inr(k.discountsGiven)} now={k.discountsGiven} before={p?.discountsGiven} />
            <Kpi
              label="Cancelled orders"
              value={num(k.cancelledOrders)}
              now={k.cancelledOrders}
              hint={k.assistantOrders > 0 ? `${num(k.assistantOrders)} orders placed through the assistant` : undefined}
            />
          </div>

          <RevenueChart data={data} />

          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title="Top products by revenue" empty={data.topProducts.length === 0}>
              <ul className="space-y-4">
                {data.topProducts.map((tp) => (
                  <BarRow
                    key={tp.productId}
                    label={tp.name}
                    value={inr(tp.revenue)}
                    sub={`${num(tp.units)} sold`}
                    share={tp.revenue / Math.max(1, data.topProducts[0].revenue)}
                  />
                ))}
              </ul>
            </Panel>
            <Panel title="Top categories by revenue" empty={data.topCategories.length === 0}>
              <ul className="space-y-4">
                {data.topCategories.map((c) => (
                  <BarRow
                    key={c.name}
                    label={c.name}
                    value={inr(c.revenue)}
                    sub={`${num(c.units)} sold`}
                    share={c.revenue / Math.max(1, data.topCategories[0].revenue)}
                  />
                ))}
              </ul>
            </Panel>
            <Panel title="Orders by status" empty={data.ordersByStatus.length === 0}>
              <ul className="space-y-4">
                {data.ordersByStatus.map((s) => (
                  <BarRow
                    key={s.key}
                    label={STATUS_LABEL[s.key] || s.key}
                    value={num(s.count)}
                    share={s.count / Math.max(1, data.ordersByStatus[0].count)}
                  />
                ))}
              </ul>
            </Panel>
            <Panel title="Coupons and returns">
              <dl className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <dt className="text-xs text-[#5e5e5e]">Return requests</dt>
                  <dd className="mt-1 text-lg font-semibold tabular-nums">{num(data.returns.requested)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-[#5e5e5e]">Awaiting your approval</dt>
                  <dd className="mt-1 text-lg font-semibold tabular-nums">{num(data.returns.awaitingApproval)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-[#5e5e5e]">Refunded orders</dt>
                  <dd className="mt-1 text-lg font-semibold tabular-nums">{num(data.returns.refunded)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-[#5e5e5e]">Amount refunded</dt>
                  <dd className="mt-1 text-lg font-semibold tabular-nums">{inr(data.returns.refundedAmount)}</dd>
                </div>
              </dl>
              <div className="mt-5 border-t border-[#f0f0f0] pt-4">
                {data.couponUsage.length === 0 ? (
                  <p className="text-sm text-[#5e5e5e]">No coupons used in this period.</p>
                ) : (
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-xs text-[#5e5e5e]">
                        <th className="pb-2 font-medium">Coupon</th>
                        <th className="pb-2 text-right font-medium">Orders</th>
                        <th className="pb-2 text-right font-medium">Discount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.couponUsage.map((c) => (
                        <tr key={c.code} className="border-t border-[#f4f4f4]">
                          <td className="py-2 font-mono text-xs">{c.code}</td>
                          <td className="py-2 text-right tabular-nums">{num(c.orders)}</td>
                          <td className="py-2 text-right tabular-nums">{inr(c.discount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </Panel>
          </div>
        </>
      )}
    </div>
  );
};
