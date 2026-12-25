import React from 'react';

const paths: Record<string, string> = {
  dashboard: 'M4 13h6V4H4v9Zm0 7h6v-5H4v5Zm10 0h6V11h-6v9Zm0-16v5h6V4h-6Z',
  library: 'M4 4h4v16H4V4Zm6 0h4v16h-4V4Zm6 1.5 3.2-.8 2.6 14.6-3.2.8-2.6-14.6Z',
  search: 'M10.5 4a6.5 6.5 0 1 0 4.03 11.6l4.44 4.43 1.41-1.41-4.43-4.44A6.5 6.5 0 0 0 10.5 4Zm0 2a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9Z',
  assistant: 'M12 2 9.5 8.2 3 10.8l4.9 4.2L6.4 22 12 18.5 17.6 22l-1.5-7L21 10.8l-6.5-2.6L12 2Z',
  graph: 'M12 2a3 3 0 0 1 1.6 5.5l2.7 4.4a3 3 0 1 1-2.1 5.1l-4.4 2.2a3 3 0 1 1-2.6-1.3l.9-4.6A3 3 0 0 1 9.8 8.7l.5-1.2A3 3 0 0 1 12 2Z',
  notes: 'M5 3h11l3 3v15H5V3Zm2 2v14h10V7h-2V5H7Zm2 5h6v2H9v-2Zm0 4h6v2H9v-2Z',
  projects: 'M3 6a2 2 0 0 1 2-2h4l2 2h6a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6Z',
  collections: 'M4 4h7v7H4V4Zm9 0h7v7h-7V4ZM4 13h7v7H4v-7Zm9 0h7v7h-7v-7Z',
  sync: 'M12 4V1L7 5l5 4V6a6 6 0 0 1 5.2 9l1.7 1A8 8 0 0 0 12 4Zm0 16a6 6 0 0 1-5.2-9l-1.7-1A8 8 0 0 0 12 20v3l5-4-5-4v3Z',
  settings: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm8.4 4c0 .6-.1 1.2-.2 1.8l2 1.5-2 3.4-2.3-.9c-.9.7-1.9 1.2-3 1.5L14.5 22h-5l-.4-2.7c-1.1-.3-2.1-.8-3-1.5l-2.3.9-2-3.4 2-1.5c-.1-.6-.2-1.2-.2-1.8s.1-1.2.2-1.8l-2-1.5 2-3.4 2.3.9c.9-.7 1.9-1.2 3-1.5L9.5 2h5l.4 2.7c1.1.3 2.1.8 3 1.5l2.3-.9 2 3.4-2 1.5c.1.6.2 1.2.2 1.8Z',
  plus: 'M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6V5Z',
  upload: 'M12 3 6 9h4v8h4V9h4l-6-6ZM4 19h16v2H4v-2Z',
  close: 'M6.4 5 5 6.4 10.6 12 5 17.6 6.4 19 12 13.4 17.6 19 19 17.6 13.4 12 19 6.4 17.6 5 12 10.6 6.4 5Z',
  sun: 'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10Zm0-6h0v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M20 4l-2 2M6 18l-2 2',
  moon: 'M12.7 2A9 9 0 1 0 22 13.3 7 7 0 0 1 12.7 2Z',
  menu: 'M3 6h18v2H3V6Zm0 5h18v2H3v-2Zm0 5h18v2H3v-2Z',
  lock: 'M6 10V7a6 6 0 1 1 12 0v3h1v12H5V10h1Zm2 0h8V7a4 4 0 1 0-8 0v3Z',
  file: 'M6 2h8l4 4v16H6V2Z',
  trash: 'M9 3h6l1 2h4v2H4V5h4l1-2ZM6 9h12l-1 12H7L6 9Z',
  check: 'M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4L9 16.2Z',
};

export function Icon({ name, size = 17, style }: { name: keyof typeof paths | string; size?: number; style?: React.CSSProperties }) {
  const d = paths[name] || paths.file;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style={style}>
      <path d={d} />
    </svg>
  );
}

export function Modal({ title, children, onClose, wide, footer }: {
  title: string; children: React.ReactNode; onClose: () => void; wide?: boolean; footer?: React.ReactNode;
}) {
  React.useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);
  return (
    <div className="overlay" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={'modal' + (wide ? ' wide' : '')} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <strong style={{ fontSize: 14 }}>{title}</strong>
          <button className="icon-btn" onClick={onClose} aria-label="close"><Icon name="close" size={14} /></button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function Empty({ icon, title, sub, action }: { icon?: string; title: string; sub?: string; action?: React.ReactNode }) {
  return (
    <div className="empty">
      {icon && <div className="big"><Icon name={icon} size={34} /></div>}
      <div style={{ color: 'var(--text)', fontSize: 14, fontWeight: 600, marginBottom: 6 }}>{title}</div>
      {sub && <div style={{ maxWidth: 420, margin: '0 auto', lineHeight: 1.7 }}>{sub}</div>}
      {action && <div style={{ marginTop: 16 }}>{action}</div>}
    </div>
  );
}

export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <button
      className={'switch' + (on ? ' on' : '')}
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
    />
  );
}
