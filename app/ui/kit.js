'use client';
// Small pieces shared by the pages so they match the phone app: icons (the same Ionicons font), action tiles and list rows.
import Link from 'next/link';
import { GLYPHS } from './ionicons-map.js';

/** One icon from the same icon set the phone uses. Decorative: the words next to it are what is read aloud. */
export function Icon({ name, size = 22, style }) {
  const g = GLYPHS[name];
  if (g == null) return null;
  return <span className="ion" aria-hidden="true" style={{ fontSize: size, ...style }}>{String.fromCodePoint(g)}</span>;
}

/** A big, obviously clickable tile: an icon above a short word. strength: 'primary' (filled), 'strong' (tinted, brand outline) or 'light'. */
export function Tile({ href, icon, title, strength = 'light', big }) {
  return (
    <Link href={href} className={`tile tile-${strength}${big ? ' big' : ''}`}>
      <Icon name={icon} size={big ? 30 : 24} />
      <span>{title}</span>
    </Link>
  );
}

/** A small round-cornered square holding an icon; leads a list row. tone: brand | warn | danger | muted. */
export function IconBadge({ name, tone = 'brand' }) {
  return <span className={`icon-badge tone-${tone}`}><Icon name={name} size={22} /></span>;
}

/** A list row like the phone's: icon badge, title, small subtitle, value on the right. A link when `href` is given. */
export function ListRow({ icon, tone, title, subtitle, right, href, dim }) {
  const body = (
    <>
      {icon ? <IconBadge name={icon} tone={tone} /> : null}
      <span className="lrow-text"><span className={`t${dim ? ' strike' : ''}`}>{title}</span>{subtitle ? <span className="s">{subtitle}</span> : null}</span>
      {right != null ? <span className="r">{right}</span> : null}
    </>
  );
  return href ? <Link href={href} className="lrow">{body}</Link> : <div className="lrow">{body}</div>;
}
