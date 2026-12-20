'use client';

import { useEffect, useState } from 'react';
import { libellePeriode, listePeriodes } from '@/lib/periodes';

type Ligne = { id: string; enseignant: string; classe: string; matiere: string; statut: string; fait_le: string | null };
type Devoir = {
  id: string; niveau: string; matiere_nom: string; trimestre: number; titre: string;
  date_devoir: string | null; consigne: string | null; suivi: Ligne[];
};

const jour = (d: string | null) => (d ? d.split('-').reverse().join('/') : 'Date à fixer');

export default function DevoirsDirectionPage() {
  const [devoirs, setDevoirs] = useState<Devoir[]>([]);
  const [niveaux, setNiveaux] = useState<string[]>([]);
  const [matieres, setMatieres] = useState<{ id: string; nom: string }[]>([]);
  const [nb, setNb] = useState(3);
  const [chargement, setChargement] = useState(true);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [ouvert, setOuvert] = useState<string | null>(null);
  const [filtreTri, setFiltreTri] = useState(0);

  const [niveau, setNiveau] = useState('');
  const [matiereId, setMatiereId] = useState('');
  const [trimestre, setTrimestre] = useState(1);
  const [titre, setTitre] = useState('');
  const [dateDevoir, setDateDevoir] = useState('');
  const [consigne, setConsigne] = useState('');

  async function charger() {
    try {
      const r = await fetch('/api/devoirs', { cache: 'no-store' });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Erreur');
      setDevoirs(j.devoirs); setNiveaux(j.niveaux); setMatieres(j.matieres); setNb(j.nb);
    } catch (e: any) {
      setMsg({ type: 'err', text: e.message });
    }
    setChargement(false);
  }
  useEffect(() => { charger(); }, []);

  async function programmer() {
    setMsg(null); setEnvoi(true);
    try {
      const r = await fetch('/api/devoirs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ niveau, matiere_id: matiereId || null, trimestre, titre, date_devoir: dateDevoir, consigne }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Erreur');
      setMsg({ type: 'ok', text: `Devoir envoyé à ${j.enseignants} enseignant(s) (${j.envoyes} classe/matière).` });
      setTitre(''); setConsigne(''); setDateDevoir('');
      await charger();
    } catch (e: any) {
      setMsg({ type: 'err', text: e.message });
    }
    setEnvoi(false);
  }

  async function basculer(l: Ligne) {
    const statut = l.statut === 'fait' ? 'en_cours' : 'fait';
    const r = await fetch('/api/devoirs/suivi', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: l.id, statut }),
    });
    if (r.ok) charger();
  }

  async function supprimer(d: Devoir) {
    if (!confirm(`Supprimer le devoir « ${d.titre} » ? Il disparaîtra aussi de l'espace des enseignants.`)) return;
    const r = await fetch('/api/devoirs', {
      method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: d.id }),
    });
    if (r.ok) charger();
  }

  const affiches = devoirs.filter((d) => !filtreTri || d.trimestre === filtreTri);
  const badge = (fait: boolean) => (
    <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${fait ? 'bg-green-100 text-green-700' : 'bg-orange-100 text-orange-700'}`}>
      {fait ? 'Fait' : 'En cours'}
    </span>
  );

  return (
    <div className="p-4 md:p-6 max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Devoirs de niveau</h1>
        <p className="text-sm text-gray-600">
          Programmez un devoir pour un niveau : il est envoyé dans l'espace de chaque enseignant concerné.
          Vous voyez ensuite s'il est « En cours » ou « Fait ».
        </p>
      </div>

      <div className="bg-white border rounded-xl p-4 space-y-3">
        <h2 className="font-semibold">Programmer un devoir</h2>
        <div className="grid sm:grid-cols-3 gap-3">
          <label className="text-sm">Niveau
            <select className="w-full border rounded px-2 py-2 mt-1" value={niveau} onChange={(e) => setNiveau(e.target.value)}>
              <option value="">— Choisir —</option>
              {niveaux.map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
          <label className="text-sm">Matière
            <select className="w-full border rounded px-2 py-2 mt-1" value={matiereId} onChange={(e) => setMatiereId(e.target.value)}>
              <option value="">Toutes les matières</option>
              {matieres.map((m) => <option key={m.id} value={m.id}>{m.nom}</option>)}
            </select>
          </label>
          <label className="text-sm">Période
            <select className="w-full border rounded px-2 py-2 mt-1" value={trimestre} onChange={(e) => setTrimestre(Number(e.target.value))}>
              {listePeriodes(nb).map((n) => <option key={n} value={n}>{libellePeriode(nb, n)}</option>)}
            </select>
          </label>
          <label className="text-sm sm:col-span-2">Titre du devoir
            <input className="w-full border rounded px-2 py-2 mt-1" placeholder="Ex : Devoir de niveau n°1" value={titre} onChange={(e) => setTitre(e.target.value)} />
          </label>
          <label className="text-sm">Date prévue
            <input type="date" className="w-full border rounded px-2 py-2 mt-1" value={dateDevoir} onChange={(e) => setDateDevoir(e.target.value)} />
          </label>
        </div>
        <label className="text-sm block">Consignes pour les enseignants (facultatif)
          <textarea className="w-full border rounded px-2 py-2 mt-1" rows={2} value={consigne} onChange={(e) => setConsigne(e.target.value)} />
        </label>
        <button
          onClick={programmer}
          disabled={envoi || !niveau || !titre.trim()}
          className="px-4 py-2 rounded-lg bg-blue-700 text-white font-medium disabled:opacity-50"
        >
          {envoi ? 'Envoi…' : 'Programmer et envoyer aux enseignants'}
        </button>
        {msg && (
          <p className={`text-sm ${msg.type === 'ok' ? 'text-green-700' : 'text-red-600'}`}>{msg.text}</p>
        )}
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h2 className="font-semibold">Devoirs programmés</h2>
          <select className="border rounded px-2 py-1.5 text-sm" value={filtreTri} onChange={(e) => setFiltreTri(Number(e.target.value))}>
            <option value={0}>Toutes les périodes</option>
            {listePeriodes(nb).map((n) => <option key={n} value={n}>{libellePeriode(nb, n)}</option>)}
          </select>
        </div>
        {chargement && <p className="text-sm text-gray-500">Chargement…</p>}
        {!chargement && affiches.length === 0 && <p className="text-sm text-gray-500">Aucun devoir programmé.</p>}
        {affiches.map((d) => {
          const faits = d.suivi.filter((s) => s.statut === 'fait').length;
          const tout = d.suivi.length > 0 && faits === d.suivi.length;
          return (
            <div key={d.id} className="bg-white border rounded-xl">
              <button className="w-full text-left p-4 flex items-start justify-between gap-3" onClick={() => setOuvert(ouvert === d.id ? null : d.id)}>
                <div>
                  <p className="font-semibold">{d.titre}</p>
                  <p className="text-sm text-gray-600">
                    {d.niveau} · {d.matiere_nom} · {libellePeriode(nb, d.trimestre)} · {jour(d.date_devoir)}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  {badge(tout)}
                  <p className="text-xs text-gray-500 mt-1">{faits}/{d.suivi.length} fait(s)</p>
                </div>
              </button>
              {ouvert === d.id && (
                <div className="border-t p-4 space-y-2">
                  {d.consigne && <p className="text-sm bg-gray-50 rounded p-2">{d.consigne}</p>}
                  {d.suivi.map((l) => (
                    <div key={l.id} className="flex items-center justify-between gap-2 text-sm border-b last:border-0 py-1.5">
                      <span>{l.enseignant} — {l.classe}{d.matiere_nom === 'Toutes les matières' ? ` (${l.matiere})` : ''}</span>
                      <span className="flex items-center gap-2">
                        {badge(l.statut === 'fait')}
                        <button onClick={() => basculer(l)} className="text-xs underline text-blue-700">
                          {l.statut === 'fait' ? 'Remettre en cours' : 'Marquer fait'}
                        </button>
                      </span>
                    </div>
                  ))}
                  <button onClick={() => supprimer(d)} className="text-xs text-red-600 underline pt-2">Supprimer ce devoir</button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
