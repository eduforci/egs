'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';

type Etab = {
  nom: string | null;
  adresse: string | null;
  telephone: string | null;
  email: string | null;
  code_etablissement: string | null;
  dren: string | null;
  statut_juridique: string | null;
};

type Props = {
  examenId: string;
  /** Titre encadré sous l'en-tête (ex. "LISTE DES CANDIDATS"). Facultatif. */
  titre?: string;
};

type Donnees = { etab: Etab | null; annee: string };
// Une seule lecture par examen, même si l'en-tête s'affiche sur plusieurs feuilles (une par salle)
const cache = new Map<string, Promise<Donnees>>();

async function lireDonnees(examenId: string): Promise<Donnees> {
  const supabase = createClient();
  const { data: ex } = await supabase
    .from('examens')
    .select('etablissement_id, annee_scolaire')
    .eq('id', examenId)
    .single();
  if (!ex) return { etab: null, annee: '' };
  const { data: e } = await supabase
    .from('etablissements')
    .select('nom, adresse, telephone, email, code_etablissement, dren, statut_juridique')
    .eq('id', ex.etablissement_id)
    .single();
  return { etab: (e as Etab) ?? null, annee: ex.annee_scolaire ?? '' };
}

/**
 * En-tête officiel commun à tous les documents d'examen et aux résultats :
 * Ministère + DRENAET à gauche, République de Côte d'Ivoire + devise + année à droite,
 * informations de l'établissement au centre.
 * Il charge lui-même l'examen et l'établissement : il suffit de lui donner l'examenId.
 */
export default function EnteteOfficielle({ examenId, titre }: Props) {
  const [etab, setEtab] = useState<Etab | null>(null);
  const [annee, setAnnee] = useState<string>('');

  useEffect(() => {
    let annule = false;
    let p = cache.get(examenId);
    if (!p) {
      p = lireDonnees(examenId);
      cache.set(examenId, p);
      // Le cache expire vite pour refléter une modification des infos de l'école
      setTimeout(() => cache.delete(examenId), 30000);
    }
    p.then((d) => {
      if (annule) return;
      setEtab(d.etab);
      setAnnee(d.annee);
    }).catch(() => {
      cache.delete(examenId); /* l'en-tête ne doit jamais bloquer la page */
    });
    return () => {
      annule = true;
    };
  }, [examenId]);

  return (
    <div className="border rounded p-4 mb-4 text-xs bg-white print:border-none print:p-0 print:mb-3">
      <div className="flex justify-between gap-3 mb-2">
        <div>
          <p className="font-semibold">MINISTÈRE DE L&apos;ÉDUCATION NATIONALE,</p>
          <p className="font-semibold">DE L&apos;ALPHABÉTISATION ET DE</p>
          <p className="font-semibold">L&apos;ENSEIGNEMENT TECHNIQUE</p>
          {etab?.dren && <p className="mt-1">{etab.dren}</p>}
        </div>
        <div className="text-right">
          <p className="font-semibold">RÉPUBLIQUE DE CÔTE D&apos;IVOIRE</p>
          <p className="italic">Union - Discipline - Travail</p>
          {annee && <p className="mt-2">Année Scolaire : {annee}</p>}
          <p>
            Code : {etab?.code_etablissement ?? '—'} · Statut : {etab?.statut_juridique ?? '—'}
          </p>
        </div>
      </div>

      <div className="text-center my-2">
        <p className="font-bold uppercase">{etab?.nom ?? ''}</p>
        {etab?.adresse && <p>{etab.adresse}</p>}
        {etab?.telephone && <p>Tél : {etab.telephone}</p>}
        {etab?.email && <p>Email : {etab.email}</p>}
      </div>

      {titre && (
        <div className="flex justify-center mt-2">
          <div
            className="border-2 border-black text-center py-1.5 px-6 font-bold inline-block"
            style={{ color: '#0B3D2E' }}
          >
            {titre}
          </div>
        </div>
      )}
    </div>
  );
}
