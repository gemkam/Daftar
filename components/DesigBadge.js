'use client';

/* Small grey pill next to a person's name: Driver, General Manager, Accountant ...
   Drivers always show "Driver", subcontractors "Subcontractor", staff their designation. */
export function desigOf(row, table) {
  if (!row) return '';
  if (table === 'transport_drivers') return 'Driver';
  if (table === 'personnel_subcontractors') return 'Subcontractor';
  return String(row.designation || row.department || '').trim();
}

export default function DesigBadge({ text }) {
  const t = String(text || '').trim();
  if (!t) return null;
  return <span className="desig">{t}</span>;
}
