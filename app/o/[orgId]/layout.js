'use client';
import { use, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { api } from '../../ui/api.js';
import { useApi, Loading, ErrorNote } from '../../ui/components.js';
import { OrgContext } from '../../ui/OrgContext.js';
import { ROLE_LABEL, ACTION } from '../../ui/format.js';
import { ThemeApply } from '../../ui/Appearance.js';

const NAV = [
  { href: '', label: ACTION.home, ico: '⌂' },
  { href: '/vouchers/new?type=sales', label: ACTION.sale, short: 'Sell', ico: '＋', match: '/vouchers/new' },
  { href: '/vouchers', label: ACTION.vouchers, ico: '≡' },
  { href: '/items', label: ACTION.stock, ico: '▦' },
  { href: '/ledgers', label: ACTION.parties, short: 'People', ico: '☰' },
  { href: '/reports', label: ACTION.reports, ico: '◔' },
  { href: '/notifications', label: 'Notifications', ico: '🔔', badge: true },
  { sep: true },
  { href: '/team', label: 'Team', ico: '☺', perm: 'members.read' },
  { href: '/settings', label: ACTION.settings, ico: '⚙' },
  { href: '/help', label: ACTION.help, ico: '?', external: true },
];
const TABS = ['', '/vouchers/new?type=sales', '/vouchers', '/items', '/reports'];

export default function OrgLayout({ children, params }) {
  const { orgId } = use(params);
  const path = usePathname();
  const org = useApi(() => api(`/orgs/${orgId}`), [orgId]);
  const flags = useApi(() => api(`/orgs/${orgId}/flags`), [orgId]);
  // Unread notification count, refreshed every minute and after "mark all read".
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    let alive = true;
    const load = () => api(`/orgs/${orgId}/notifications`, { query: { unread: 1, limit: 1 } }).then((r) => alive && setUnread(r.unread)).catch(() => {});
    load();
    const t = setInterval(load, 60_000);
    window.addEventListener('notifications-changed', load);
    return () => { alive = false; clearInterval(t); window.removeEventListener('notifications-changed', load); };
  }, [orgId, path]);
  if (org.loading && !org.data) return <Loading />;
  if (org.error) return <div className="auth-box"><ErrorNote error={org.error} /><Link href="/orgs">Back to your businesses</Link></div>;
  const base = `/o/${orgId}`;
  const o = org.data;
  const can = (a) => o.permissions.includes(a);
  const on = (f) => flags.data?.[f] !== false; // features stay visible until the server says they are off
  const isActive = (n) => {
    const target = base + (n.match ?? n.href.split('?')[0]);
    return n.href === '' ? path === base : path === target || (path.startsWith(`${target}/`) && !(n.href === '/vouchers' && path.startsWith(`${base}/vouchers/new`)));
  };
  return (
    <OrgContext.Provider value={{ org: o, base, can, on, reloadOrg: org.reload }}>
      <ThemeApply />
      <div className="shell">
        <aside className="side">
          <Link className="brand" href="/orgs"><span className="brand-mark">₹</span>My Shop App</Link>
          <Link className="org-switch" href="/orgs">{o.name}<small>{ROLE_LABEL[o.role]} · switch</small></Link>
          <nav className="nav" aria-label="Main">
            {NAV.filter((n) => !n.perm || can(n.perm)).map((n, i) => n.sep ? <div key={i} className="nav-sep" /> : (
              <Link key={n.href} href={n.external ? n.href : base + n.href} className={!n.external && isActive(n) ? 'active' : ''}>{n.ico} {n.label}
                {n.badge && unread > 0 && <span className="badge" style={{ marginLeft: 'auto' }}>{unread}</span>}</Link>
            ))}
          </nav>
        </aside>
        <main className="main">
          <div className="mobile-top no-print">
            <Link className="brand" href="/orgs"><span className="brand-mark">₹</span><span style={{ maxWidth: '55vw', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{o.name}</span></Link>
            <div className="row"><Link className="btn btn-sm" href={`${base}/notifications`} aria-label={`Notifications, ${unread} unread`}>🔔{unread > 0 ? ` ${unread}` : ''}</Link>
              <Link className="btn btn-sm" href={`${base}/ledgers`}>People</Link><Link className="btn btn-sm" href={`${base}/settings`}>⚙</Link></div>
          </div>
          {children}
        </main>
        <nav className="tabbar" aria-label="Main">
          {TABS.map((h) => NAV.find((n) => n.href === h)).map((n) => (
            <Link key={n.href} href={base + n.href} className={isActive(n) ? 'active' : ''}><span className="ico">{n.ico}</span>{n.short ?? n.label}</Link>
          ))}
        </nav>
      </div>
    </OrgContext.Provider>
  );
}
