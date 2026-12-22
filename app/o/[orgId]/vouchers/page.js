'use client';
import { useState } from 'react';
import Link from 'next/link';
import { api } from '../../../ui/api.js';
import { useApi, Loading, ErrorNote, PageHead, Empty } from '../../../ui/components.js';
import { useOrg } from '../../../ui/OrgContext.js';
import { money, shortDate, VOUCHER_TYPES, VOUCHER_FILTERS, monthStart, today } from '../../../ui/format.js';
import { downloadCsv } from '../../../ui/download.js';
import { ListRow } from '../../../ui/kit.js';

const ICON = { sales: 'cart', purchase: 'bag-handle', receipt: 'arrow-down-circle', payment: 'arrow-up-circle' };

export default function Vouchers() {
  const { org, base } = useOrg();
  const [type, setType] = useState('');
  const [from, setFrom] = useState(monthStart());
  const [to, setTo] = useState(today());
  const list = useApi(() => api(`/orgs/${org.id}/vouchers`, { query: { type, from, to, limit: 300 } }), [org.id, type, from, to]);
  return (
    <>
      <PageHead title="Vouchers" sub="Every sale, purchase, receipt and payment" actions={<>
        <button className="btn" disabled={!list.data?.vouchers.length} onClick={() => downloadCsv(`${org.name}-vouchers-${from}-to-${to}.csv`,
          [['Date', 'Voucher', 'Type', 'Party', 'Taxable', 'GST', 'Total', 'Status', 'Reference', 'Narration'],
           ...list.data.vouchers.map((v) => [v.date, v.label, VOUCHER_TYPES[v.type], v.partyName, v.taxableTotal, v.taxTotal, v.total, v.status, v.reference, v.narration])])}>Download CSV</button>
        <Link className="btn btn-primary" href={`${base}/vouchers/new?type=${type || 'sales'}`}>+ New</Link></>} />
      <div className="chips">
        {VOUCHER_FILTERS.map(([k, label]) => <button key={k} className={`chip ${type === k ? 'active' : ''}`} aria-pressed={type === k} onClick={() => setType(k)}>{label}</button>)}
      </div>
      <div className="dates">
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From" />
        <span className="muted">to</span>
        <input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To" />
      </div>
      <div className="card">
        <ErrorNote error={list.error} />
        {list.loading && !list.data ? <Loading /> : list.data?.vouchers.length === 0 ? <Empty>No vouchers in this period.</Empty> : (
          <>
          <div className="only-narrow">{list.data?.vouchers.map((v) => (
            <ListRow key={v.id} href={`${base}/vouchers/${v.id}`} icon={ICON[v.type] ?? 'document-text'} tone={v.status === 'cancelled' ? 'muted' : undefined} dim={v.status === 'cancelled'}
              title={`${v.label}${v.status === 'cancelled' ? ' · cancelled' : ''}`} subtitle={`${shortDate(v.date)} · ${VOUCHER_TYPES[v.type]}${v.partyName ? ` · ${v.partyName}` : ''}`} right={money(v.total)} />
          ))}</div>
          <div className="table-wrap only-wide"><table>
            <thead><tr><th>Date</th><th>No.</th><th>Type</th><th>Party</th><th className="num">Amount</th></tr></thead>
            <tbody>{list.data?.vouchers.map((v) => (
              <tr key={v.id} className={v.status === 'cancelled' ? 'strike' : ''}>
                <td style={{ whiteSpace: 'nowrap' }}>{shortDate(v.date)}</td>
                <td style={{ whiteSpace: 'nowrap' }}><Link href={`${base}/vouchers/${v.id}`}>{v.label}</Link></td>
                <td>{VOUCHER_TYPES[v.type]}{v.status === 'cancelled' && <> <span className="badge badge-danger">Cancelled</span></>}</td>
                <td>{v.partyName ?? '—'}</td>
                <td className="num">{money(v.total)}</td>
              </tr>
            ))}</tbody>
          </table></div>
          </>
        )}
      </div>
    </>
  );
}
