'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import AuthGate, { useUser } from '@/components/AuthGate';
import DataGrid from '@/components/DataGrid';
import Modal from '@/components/Modal';
import { sb } from '@/lib/supabase';
import { todayISO, exportExcel, exportStamp } from '@/lib/sheet';
import MaintenanceSection from '@/components/MaintenanceSection';
import EditToggle from '@/components/EditToggle';

const TRAILER_TYPES = ['Flatbed 40 Feet', 'Flatbed 45 Feet'];
const NSS = ['Not checked yet', 'Yes', 'No'];
const NSS_TAG = { Yes: 'ok', No: 'due', 'Not checked yet': 'warn' };
const monthLabel = (m) => new Date(`${m}T00:00:00`).toLocaleString('en-GB', { month: 'long', year: 'numeric' });
const fmtD = (d) => (d ? d.split('-').reverse().join('.') : '');

function daysLeft(d) {
  if (!d) return null;
  const a = new Date(`${d}T00:00:00`);
  const b = new Date(`${todayISO()}T00:00:00`);
  return Math.round((a - b) / 86400000);
}

function Expiry({ date }) {
  if (!date) return <span className="muted">–</span>;
  const left = daysLeft(date);
  const cls = left < 0 ? 'exp-bad' : left <= 30 ? 'exp-soon' : 'exp-ok';
  const note = left < 0 ? `expired ${-left}d ago` : left === 0 ? 'expires today' : left <= 30 ? `${left}d left` : '';
  return <span className={`exp ${cls}`}>{fmtD(date)}{note && <small>{note}</small>}</span>;
}

function VehiclesPage() {
  const { isAdmin, isOwner, name: userName } = useUser();
  const [rates, setRates] = useState([]);
  const [rateForm, setRateForm] = useState(null); // { month, diesel_std, diesel_nss, isNew }
  const [vehicles, setVehicles] = useState(null);
  const [drivers, setDrivers] = useState([]);
  const [editUnits, setEditUnits] = useState(false);
  const [editTrailers, setEditTrailers] = useState(false);
  const [toast, setToast] = useState(null);
  const [del, setDel] = useState(null);
  const [error, setError] = useState('');
  const timer = useRef(null);

  const flash = useCallback((text, kind = 'ok') => {
    setToast({ text, kind });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), 2200);
  }, []);

  const load = useCallback(async () => {
    const s = sb();
    const [v, d, fr] = await Promise.all([
      s.from('transport_vehicles').select('*').order('sort').order('created_at'),
      s.from('transport_drivers').select('id, name').is('archived_at', null).order('sort'),
      s.from('fuel_rates').select('*').order('month', { ascending: false })
    ]);
    setRates(fr.data || []);
    if (v.error) { setError(v.error.message); setVehicles([]); return; }
    setVehicles(v.data || []);
    setDrivers(d.data || []);
  }, []);
  useEffect(() => { load(); }, [load]);

  const driverName = (id) => drivers.find((d) => d.id === id)?.name || '';
  const driverId = (name) => drivers.find((d) => d.name === name)?.id || null;

  async function save(row, key, value) {
    let patch;
    if (key === 'driver') patch = { driver_id: value ? driverId(value) : null };
    else patch = { [key]: value === '' ? null : value };
    setVehicles((list) => list.map((x) => (x.id === row.id ? { ...x, ...patch } : x)));
    const { error: err } = await sb().from('transport_vehicles').update(patch).eq('id', row.id);
    if (err) { flash(err.message, 'err'); load(); return; }
    flash('Saved');
  }

  async function addRow(part) {
    const sort = (vehicles || []).reduce((m, x) => Math.max(m, x.sort || 0), 0) + 1;
    const row = { part, sort, ownership: 'Own', name: part === 'Unit' ? 'New unit' : 'New trailer', trailer_type: part === 'Trailer' ? TRAILER_TYPES[0] : null };
    const { data, error: err } = await sb().from('transport_vehicles').insert(row).select().single();
    if (err) { flash(err.message, 'err'); return; }
    setVehicles((list) => [...list, data]);
    flash(`New ${part.toLowerCase()} added. Fill in the details.`);
  }

  async function saveRate() {
    const f = rateForm;
    const std = Number(f.diesel_std), nss = Number(f.diesel_nss);
    if (!f.month || !(std > 0) || !(nss > 0)) { flash('Fill month and both rates', 'err'); return; }
    const row = { month: `${f.month.slice(0, 7)}-01`, diesel_std: std, diesel_nss: nss, updated_by: userName || '', updated_at: new Date().toISOString() };
    const { error: err } = await sb().from('fuel_rates').upsert(row);
    if (err) { flash(err.message, 'err'); return; }
    setRateForm(null);
    flash('Diesel rates saved');
    load();
  }

  async function confirmDelete() {
    const { error: err } = await sb().from('transport_vehicles').delete().eq('id', del.id);
    if (err) { flash(err.message, 'err'); return; }
    setVehicles((list) => list.filter((x) => x.id !== del.id));
    setDel(null);
    flash('Deleted');
  }

  if (error) return <div className="error">Could not load vehicles: {error}</div>;
  if (!vehicles) return <div className="loading">Loading vehicles...</div>;

  const dateCol = (key, label, expiry) => ({
    key, label, type: 'date', width: expiry ? 140 : 130,
    render: (r) => (expiry ? <Expiry date={r[key]} /> : (r[key] ? fmtD(r[key]) : <span className="muted">–</span>))
  });

  const cols = (part) => [
    { key: 'name', label: 'Name', type: 'text', width: 150, render: (r) => <b>{r.name}</b> },
    { key: 'plate_no', label: 'Number plate', type: 'text', width: 120 },
    part === 'Unit'
      ? { key: 'model', label: 'Model', type: 'text', width: 150, placeholder: 'e.g. Mercedes Actros 2020' }
      : { key: 'trailer_type', label: 'Trailer type', type: 'select', options: TRAILER_TYPES, width: 140 },
    ...(part === 'Trailer' ? [{ key: 'model', label: 'Model', type: 'text', width: 130 }] : []),
    { key: 'ownership', label: 'Own / Rent', type: 'select', options: ['Own', 'Rent'], width: 100, render: (r) => <span className={`tag ${r.ownership === 'Rent' ? 'info' : 'ok'}`}>{r.ownership || 'Own'}</span> },
    { key: 'driver', label: 'Driver', type: 'select', options: ['', ...drivers.map((d) => d.name)], width: 130, raw: (r) => driverName(r.driver_id), render: (r) => driverName(r.driver_id) || <span className="muted">–</span> },
    dateCol('voc_expiry', 'VOC expiry', true),
    dateCol('mulkiya_expiry', 'Mulkiya expiry', true),
    ...(part === 'Unit' ? [
      { key: 'nss_card', label: 'NSS diesel card', type: 'select', options: NSS, width: 140, render: (r) => <span className={`tag ${NSS_TAG[r.nss_card || 'Not checked yet']}`}>{r.nss_card || 'Not checked yet'}</span> },
      { key: 'nss_card_no', label: 'NSS card no.', type: 'text', width: 130 }
    ] : []),
    { key: 'notes', label: 'Notes', type: 'text', width: 180 }
  ];

  const units = vehicles.filter((v) => v.part === 'Unit');
  const trailers = vehicles.filter((v) => v.part === 'Trailer');
  const rateNow = rates.find((x) => x.month <= todayISO()) || rates[0] || null;
  const nssYes = units.filter((u) => u.nss_card === 'Yes').length;
  const nssUnknown = units.filter((u) => !u.nss_card || u.nss_card === 'Not checked yet').length;
  const alerts = vehicles.flatMap((v) => [['VOC', v.voc_expiry], ['Mulkiya', v.mulkiya_expiry]]
    .filter(([, d]) => d && daysLeft(d) <= 30)
    .map(([what, d]) => ({ v, what, d, left: daysLeft(d) })))
    .sort((a, b) => a.left - b.left);

  async function doExcel() {
    const row = (v) => [v.part, v.name || '', v.plate_no || '', v.model || '', v.trailer_type || '', v.ownership || '', driverName(v.driver_id),
      fmtD(v.voc_expiry), fmtD(v.mulkiya_expiry), v.part === 'Unit' ? (v.nss_card || 'Not checked yet') : '', v.nss_card_no || '', v.notes || ''];
    await exportExcel(`Vehicles ${exportStamp()}.xlsx`, [{
      name: 'Vehicles', title: 'Vehicles (Units and Trailers)', subtitle: 'Al Noor Logistics and Trading LLC · Transport Division',
      head: ['Part', 'Name', 'Number plate', 'Model', 'Trailer type', 'Own / Rent', 'Driver', 'VOC expiry', 'Mulkiya expiry', 'NSS diesel card', 'NSS card no.', 'Notes'],
      rows: [...units, ...trailers].map(row), numCols: [], widths: [9, 18, 14, 18, 16, 10, 16, 14, 14, 16, 14, 24]
    }]);
    flash('Excel file downloaded');
  }

  return (
    <>
      <div className="page-tools">
        <Link href="/transport" className="crumb">← Transport</Link>
        <div className="tools">
          <a href="#maintenance" className="btn">🔧 Maintenance</a>
          <Link href="/transport/drivers" className="btn">👤 Drivers</Link>
          <button type="button" className="btn ghost" onClick={doExcel}>📗 Excel</button>
        </div>
      </div>
      <div>
        <h1>Vehicles</h1>
        <p className="sub">Each truck has two parts: the Unit (head) and the Trailer. Each part has its own VOC and Mulkiya.</p>
      </div>

      <div className="kpi-row">
        <div className="kpi"><span>Units</span><strong>{units.length}</strong><small>{units.filter((u) => u.ownership === 'Rent').length} on rent</small></div>
        <div className="kpi"><span>Trailers</span><strong>{trailers.length}</strong><small>{TRAILER_TYPES.map((t) => `${trailers.filter((x) => x.trailer_type === t).length} × ${t.replace('Flatbed ', '')}`).join(' · ')}</small></div>
        <div className={`kpi ${alerts.some((a) => a.left < 0) ? 'kpi-bad' : ''}`}><span>Expired</span><strong>{alerts.filter((a) => a.left < 0).length}</strong><small>VOC or Mulkiya</small></div>
        <div className={`kpi ${nssUnknown ? 'kpi-bad' : ''}`}><span>NSS diesel card</span><strong>{nssYes} / {units.length}</strong><small>{nssUnknown ? `${nssUnknown} not checked yet` : 'All units checked'}</small></div>
        <div className="kpi"><span>Expiring in 30 days</span><strong>{alerts.filter((a) => a.left >= 0).length}</strong><small>Renew soon</small></div>
      </div>

      {alerts.length > 0 && (
        <div className="exp-alerts" role="status">
          {alerts.map((a) => (
            <span key={`${a.v.id}-${a.what}`} className={a.left < 0 ? 'bad' : 'soon'}>
              <b>{a.v.plate_no || a.v.name}</b> ({a.v.part}) {a.what} {a.left < 0 ? `expired ${fmtD(a.d)}` : `expires ${fmtD(a.d)}`}
            </span>
          ))}
        </div>
      )}

      <section className="panel" id="diesel-rates">
        <div className="section-head">
          <h2>⛽ Diesel rates</h2>
          {isOwner && <button type="button" className="btn ghost" onClick={() => setRateForm({ month: todayISO().slice(0, 7), diesel_std: rateNow?.diesel_std ?? '', diesel_nss: rateNow?.diesel_nss ?? '', isNew: true })}>＋ Add / change month</button>}
        </div>
        {rateNow ? (
          <div className="kpi-row" style={{ marginTop: 0 }}>
            <div className="kpi"><span>Without NSS card</span><strong>{Number(rateNow.diesel_std).toFixed(3)}</strong><small>OMR per litre · {monthLabel(rateNow.month)}</small></div>
            <div className="kpi"><span>With NSS card</span><strong>{Number(rateNow.diesel_nss).toFixed(3)}</strong><small>OMR per litre · {monthLabel(rateNow.month)}</small></div>
            <div className="kpi"><span>Saving with card</span><strong>{(rateNow.diesel_std - rateNow.diesel_nss).toFixed(3)}</strong><small>OMR per litre</small></div>
          </div>
        ) : <p className="muted">No diesel rates yet.</p>}
        {rates.length > 1 && (
          <details><summary>Earlier months ({rates.length - 1})</summary>
            <table className="mini-table"><thead><tr><th>Month</th><th>Without card</th><th>With card</th></tr></thead>
              <tbody>{rates.filter((x) => x !== rateNow).map((x) => <tr key={x.month}><td>{monthLabel(x.month)}</td><td>{Number(x.diesel_std).toFixed(3)}</td><td>{Number(x.diesel_nss).toFixed(3)}</td></tr>)}</tbody>
            </table>
          </details>
        )}
        <p className="muted" style={{ margin: 0 }}>Rates change every month. Each unit below has its NSS diesel card status: Yes = 0.258 rate, No or Not checked yet = standard rate.</p>
      </section>

      <section className="panel">
        <div className="section-head">
          <h2>🚛 Units (heads)</h2>
          <EditToggle show={isAdmin} on={editUnits} onClick={() => setEditUnits((v) => !v)} />
        </div>
        <DataGrid columns={cols('Unit')} rows={units} canEdit={isAdmin && editUnits} onSave={save} onAdd={() => addRow('Unit')} addLabel="+ Add unit" onDelete={(r) => setDel(r)} emptyText="No units yet." flash={flash} />
      </section>
      <section className="panel">
        <div className="section-head">
          <h2>🛻 Trailers (flatbed 40 / 45 feet)</h2>
          <EditToggle show={isAdmin} on={editTrailers} onClick={() => setEditTrailers((v) => !v)} />
        </div>
        <DataGrid columns={cols('Trailer')} rows={trailers} canEdit={isAdmin && editTrailers} onSave={save} onAdd={() => addRow('Trailer')} addLabel="+ Add trailer" onDelete={(r) => setDel(r)} emptyText="No trailers yet." flash={flash} />
      </section>

      <MaintenanceSection vehicles={[...units, ...trailers]} isAdmin={isAdmin} flash={flash} />

      {rateForm && (
        <Modal title="Diesel rates for a month" onClose={() => setRateForm(null)}>
          <div className="field"><label htmlFor="fr-m">Month</label><input id="fr-m" type="month" value={rateForm.month} onChange={(e) => setRateForm({ ...rateForm, month: e.target.value })} /></div>
          <div className="field"><label htmlFor="fr-s">Without NSS card (OMR per litre)</label><input id="fr-s" type="number" step="0.001" inputMode="decimal" value={rateForm.diesel_std} onChange={(e) => setRateForm({ ...rateForm, diesel_std: e.target.value })} /></div>
          <div className="field"><label htmlFor="fr-n">With NSS card (OMR per litre)</label><input id="fr-n" type="number" step="0.001" inputMode="decimal" value={rateForm.diesel_nss} onChange={(e) => setRateForm({ ...rateForm, diesel_nss: e.target.value })} /></div>
          <p className="muted" style={{ margin: 0 }}>If the month already has rates, they are replaced.</p>
          <div className="modal-actions">
            <button className="btn ghost" onClick={() => setRateForm(null)}>Cancel</button>
            <button className="btn" onClick={saveRate}>Save</button>
          </div>
        </Modal>
      )}
      {del && (
        <Modal title="Delete vehicle?" onClose={() => setDel(null)}>
          <p style={{ margin: 0 }}>Delete <b>{del.plate_no || del.name}</b> ({del.part})?</p>
          <div className="modal-actions">
            <button className="btn ghost" onClick={() => setDel(null)}>Cancel</button>
            <button className="btn danger" onClick={confirmDelete}>Delete</button>
          </div>
        </Modal>
      )}
      {toast && <div className={`toast ${toast.kind}`} role="status">{toast.text}</div>}
    </>
  );
}

export default function Page() {
  return <AuthGate wide><VehiclesPage /></AuthGate>;
}
