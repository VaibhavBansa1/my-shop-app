'use client';
import { api } from '../../ui/api.js';
import { useApi, Loading, ErrorNote } from '../../ui/components.js';
import { useOrg } from '../../ui/OrgContext.js';
import { money, qty, unitLabel, billsLabel, entries, ACTION, VOUCHER_FILTERS } from '../../ui/format.js';
import { ListRow, Tile } from '../../ui/kit.js';
import AiSummary from '../../ui/AiSummary.js';

const MONTH_ROWS = [['sales', 'cart', billsLabel], ['purchase', 'bag-handle', billsLabel], ['receipt', 'arrow-down-circle', entries], ['payment', 'arrow-up-circle', entries]];
const FILTER_NAME = Object.fromEntries(VOUCHER_FILTERS);   // sales -> Sales, purchase -> Purchases ...: the same words as the phone

export default function Dashboard() {
  const { org, base, can, on } = useOrg();
  const d = useApi(() => api(`/orgs/${org.id}/reports/dashboard`), [org.id]);
  const ai = useApi(() => api('/ai/status'), []);
  const m = d.data?.month ?? {};
  const v = (x) => (d.data ? money(x) : '–');   // the card keeps its size while loading, so the buttons below never jump
  const scan = can('voucher.create.purchase') && on('ocr');
  return (
    <>
      <h1 className="home-title">{org.name}</h1>
      <ErrorNote error={d.error} />
      {/* 1. Today's numbers first, like the phone. */}
      <div className="hero-card">
        <div className="lead">Sales today</div>
        <div className="big">{v(d.data?.today.sales)}</div>
        <hr />
        <div className="hero-cols">
          <div><span>This month</span><b>{v(m.sales?.total ?? 0)}</b></div>
          <div><span>Cash &amp; bank</span><b>{v(d.data?.cashAndBank)}</b></div>
          <div><span>Stock value</span><b>{v(d.data?.stockValue)}</b></div>
        </div>
      </div>
      {/* 2. The two jobs done most, big. 3. The rest, smaller but still clearly buttons. */}
      <div className="no-print">
        <div className="tiles tiles-2">
          {can('voucher.create.sales') && <Tile big strength="primary" icon="cart" title={ACTION.sale} href={`${base}/vouchers/new?type=sales`} />}
          {can('voucher.create.purchase') && <Tile big strength="strong" icon="bag-add" title={ACTION.purchase} href={`${base}/vouchers/new?type=purchase`} />}
        </div>
        <div className="tiles tiles-3">
          {can('voucher.create.receipt') && <Tile icon="arrow-down-circle" title={ACTION.receipt} href={`${base}/vouchers/new?type=receipt`} />}
          {can('voucher.create.payment') && <Tile icon="arrow-up-circle" title={ACTION.payment} href={`${base}/vouchers/new?type=payment`} />}
          {scan && <Tile icon="camera" title={ACTION.scan} href={`${base}/vouchers/new?type=purchase#scan`} />}
        </div>
        <div className="tiles tiles-2" style={{ marginBottom: 14 }}>
          <Tile icon="people" title={ACTION.parties} href={`${base}/ledgers`} />
          <Tile icon="bar-chart" title={ACTION.reports} href={`${base}/reports`} />
        </div>
      </div>
      {d.loading && !d.data ? <Loading /> : d.data && (
        <div className="grid grid-2">
          <div className="card">
            <h2>This month</h2>
            {MONTH_ROWS.map(([t, icon, label]) => (
              <ListRow key={t} icon={icon} title={FILTER_NAME[t]} subtitle={label(m[t]?.count ?? 0)} right={money(m[t]?.total ?? 0)} />
            ))}
          </div>
          <div className="card">
            <h2>Low stock</h2>
            {d.data.lowStock.length === 0 ? <p className="muted">Nothing is below its reorder level.</p>
              : d.data.lowStock.map((i) => <ListRow key={i.itemId} icon="warning" tone="warn" title={i.name} right={`${qty(i.qty)} ${unitLabel(i.qty, i.unit)}`} />)}
          </div>
        </div>
      )}
      {on('ai') && ai.data?.available && org.aiEnabled && <AiSummary orgId={org.id} />}
      {ai.data?.available && !org.aiEnabled && can('org.update') && (
        <p className="muted no-print" style={{ marginTop: 14, fontSize: 13 }}>AI shop summaries are available on this server. Turn them on in Settings.</p>
      )}
    </>
  );
}
