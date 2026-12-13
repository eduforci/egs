'use client';

import { useCallback, useEffect, useState } from 'react';

type Notification = { id: string; titre: string; contenu: string; created_at: string };

// Prévient l'enseignant quand la direction a modifié ses notes.
export default function NotificationsEnseignant() {
  const [liste, setListe] = useState<Notification[]>([]);

  const charger = useCallback(async () => {
    try {
      const r = await fetch('/api/notes/correction', { cache: 'no-store' });
      if (r.ok) setListe((await r.json()).notifications ?? []);
    } catch {
      /* hors ligne : on réessaiera plus tard */
    }
  }, []);

  useEffect(() => {
    charger();
    const minuteur = setInterval(charger, 60000);
    return () => clearInterval(minuteur);
  }, [charger]);

  const marquerLues = async () => {
    const r = await fetch('/api/notes/correction', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids: liste.map((n) => n.id) }),
    });
    if (r.ok) charger();
  };

  if (liste.length === 0) return null;

  return (
    <div className="max-w-5xl mx-auto px-4 pt-4 print:hidden">
      <div className="border border-amber-300 bg-amber-50 rounded-xl p-4 space-y-2">
        <p className="font-semibold text-amber-900">🔔 {liste.length} note(s) modifiée(s) par la direction</p>
        <ul className="space-y-2 text-sm text-amber-900 max-h-60 overflow-y-auto">
          {liste.map((n) => (
            <li key={n.id}>
              {n.contenu}
              <span className="block text-xs text-amber-700">{new Date(n.created_at).toLocaleString('fr-FR')}</span>
            </li>
          ))}
        </ul>
        <button onClick={marquerLues} className="text-sm underline text-amber-900">J'ai lu</button>
      </div>
    </div>
  );
}
