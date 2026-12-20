'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import LogoEgs from '@/components/logo-egs';
import { useLangue } from '@/lib/i18n/provider';
import SelecteurLangue from '@/components/selecteur-langue';
import EspaceSelecteur from '@/components/espace-selecteur';
import TransfertBell from '@/components/transfert-bell';
import Avatar from '@/components/avatar';
import MenuUtilisateur from '@/components/menu-utilisateur';
import { useEspace } from '@/lib/use-espace';
import { menuVisible } from '@/lib/menus-espaces';

// La visibilité de chaque menu selon l'espace (primaire, secondaire, supérieur...)
// est définie dans lib/menus-espaces.ts. Un menu absent de cette liste est commun à tous.
type NavItem = { label: string; href: string; icon: string };
type NavGroup = { titre: string; items: NavItem[] };

// Visible uniquement pour le compte administration : création des comptes de l'école
const GROUPE_COMPTES: NavGroup = {
  titre: "COMPTES DE L'ÉCOLE",
  items: [
    { label: 'Nouveau membre du personnel', href: '/chef/personnel/nouveau', icon: '➕' },
    { label: 'Nouvel élève', href: '/chef/eleves/nouveau', icon: '🎓' },
    { label: "Journal d'audit", href: '/directeur/journal', icon: '🧾' },
  ],
};

const NAV_GROUPS: NavGroup[] = [
  {
    titre: 'TABLEAU DE BORD',
    items: [
      { label: 'Accueil', href: '/directeur/dashboard', icon: '🏠' },
      { label: 'Mon profil', href: '/directeur/profil', icon: '👤' },
    ],
  },
  {
    titre: 'ENSEIGNEMENT SUPÉRIEUR',
    items: [
      { label: 'Étudiants', href: '/direction/universite/etudiants', icon: '🎓' },
      { label: 'Filières, UE et crédits', href: '/direction/universite', icon: '📚' },
      { label: 'Notes et relevés de notes', href: '/direction/universite/releves', icon: '📝' },
      { label: 'Emploi du temps par filière', href: '/direction/universite/emploi-du-temps', icon: '📅' },
      { label: 'Résultats et listes', href: '/direction/universite/resultats', icon: '🏆' },
      { label: 'Règles de validation', href: '/direction/universite/parametres', icon: '⚙️' },
{ label: 'Diplômes', href: '/direction/universite/diplomes', icon: '📜' },
      { label: 'Importer des étudiants', href: '/direction/universite/etudiants/import', icon: '📥' },
    ],
  },
  {
    titre: 'GESTION',
    items: [
      { label: 'Classes', href: '/chef/classes', icon: '🏫' },
      { label: 'Élèves', href: '/chef/eleves', icon: '🎓' },
      { label: 'Enseignants', href: '/chef/enseignants', icon: '🧑‍🏫' },
      { label: 'Répartir en classes', href: '/chef/eleves/repartition', icon: '🔀' },
{ label: 'Répartition automatique', href: '/chef/eleves/repartition-auto', icon: '⚖️' },
      { label: 'Parents', href: '/chef/parents', icon: '👨‍👩‍👧' },
      { label: 'Personnel', href: '/chef/personnel', icon: '🧑‍💼' },
      { label: 'Emploi du temps', href: '/direction/emploi-du-temps', icon: '📅' },
      { label: 'Grille horaire', href: '/direction/emploi-du-temps/grille', icon: '⏰' },
      { label: 'Planning (volumes, vacataires)', href: '/direction/planning', icon: '🗓️' },
      { label: 'Établissement', href: '/direction/etablissement', icon: '🏛️' },
      { label: 'Périodes (trimestres / semestres)', href: '/direction/periodes', icon: '🗓️' },
      { label: "Espaces de l'école", href: '/direction/structure', icon: '🧭' },
      { label: 'Devoirs de niveau', href: '/direction/devoirs', icon: '📝' },
      { label: 'Examens', href: '/chef/examens', icon: '📝' },
      { label: 'Bulletins', href: '/chef/bulletins', icon: '📄' },
      { label: 'Bilan annuel par matière', href: '/impressions/bilan-annuel', icon: '🖨️' },
      { label: 'Importer des notes', href: '/importation', icon: '📥' },
      { label: 'Transferts', href: '/transferts', icon: '🔁' },
      { label: 'Modèle de bulletin', href: '/direction/modele-bulletin', icon: '🎨' },
      { label: 'Clôture et conseil de classe', href: '/direction/cloture', icon: '🔒' },
            { label: 'PV et conseil de classe', href: '/directeur-etudes/conseil', icon: '📋' },
      { label: 'Gestion RH', href: '/direction/rh', icon: '🗂️' },
      { label: "Rapport d'activité", href: '/direction/rapport-activite', icon: '📈' },
    ],
  },
  {
    titre: 'SUIVI PÉDAGOGIQUE',
    items: [
      { label: 'Validation des notes', href: '/directeur/notes-validation', icon: '✔️' },
      { label: 'Résultats', href: '/directeur/resultats', icon: '🏆' },
      { label: 'Absences', href: '/directeur/absences', icon: '🚫' },
    ],
  },
  {
    titre: 'ADMINISTRATION OFFICIELLE',
    items: [
      { label: 'Code établissement', href: '/directeur-etudes/etablissement', icon: '🏷️' },
    ],
  },
  {
    titre: 'REMONTÉE · MATERNELLE',
    items: [
      { label: 'Données des élèves', href: '/direction/remontee/maternelle/eleves', icon: '🧸' },
      { label: 'Effectifs', href: '/direction/remontee/maternelle/effectifs', icon: '🔢' },
      { label: 'Export des données', href: '/direction/remontee/maternelle/export', icon: '📤' },
    ],
  },
  {
    titre: 'REMONTÉE · PRIMAIRE',
    items: [
      { label: 'Fichier National des Élèves', href: '/direction/remontee/primaire/fichier-national', icon: '🗃️' },
      { label: 'Matricules AGCP', href: '/direction/remontee/primaire/matricules', icon: '🆔' },
      { label: 'Données élèves', href: '/direction/remontee/primaire/eleves', icon: '📚' },
      { label: 'Moyennes trimestrielles', href: '/direction/remontee/primaire/moyennes-trimestrielles', icon: '📈' },
      { label: 'Moyennes annuelles', href: '/direction/remontee/primaire/moyennes-annuelles', icon: '📊' },
      { label: 'Transferts', href: '/direction/remontee/primaire/transferts', icon: '🔁' },
      { label: 'Recherche matricule', href: '/direction/remontee/primaire/recherche', icon: '🔍' },
      { label: 'Export AGCP', href: '/direction/remontee/primaire/export', icon: '📤' },
    ],
  },
  {
    titre: 'REMONTÉE · CEPE',
    items: [
      { label: 'Liste des candidats', href: '/direction/remontee/cepe/candidats', icon: '📋' },
      { label: 'Vérification des matricules', href: '/direction/remontee/cepe/verification', icon: '✅' },
      { label: 'Données candidats', href: '/direction/remontee/cepe/donnees', icon: '🗂️' },
      { label: 'Export DECO', href: '/direction/remontee/cepe/export', icon: '📤' },
    ],
  },
  {
    titre: 'REMONTÉE · SECONDAIRE',
    items: [
      { label: 'DESPS', href: '/directeur-etudes/desps', icon: '📈' },
{ label: 'Transmission DESPS', href: '/direction/transmission-desps', icon: '🛡️' },
{ label: 'Notes transmises', href: '/direction/notes-transmises', icon: '📨' },
      { label: 'Moyennes (suivi CIO)', href: '/direction/cio', icon: '🚦' },
      { label: 'Tableau CIO (recueil)', href: '/direction/recueil-moyennes', icon: '🖨️' },
    ],
  },
  {
    titre: 'SECONDAIRE · AGFNE',
    items: [
      { label: 'Élèves sans matricule', href: '/directeur-etudes/agfne/sans-matricule', icon: '❓' },
      { label: 'Comparer (GAP)', href: '/directeur-etudes/agfne/comparer', icon: '🔍' },
      { label: 'Suivi immatriculation', href: '/directeur-etudes/agfne/immatriculation', icon: '🆔' },
      { label: 'Transferts', href: '/directeur-etudes/agfne/transferts', icon: '🔁' },
    ],
  },
  {
    titre: 'FINANCES',
    items: [
      { label: 'Comptabilité', href: '/chef/comptabilite', icon: '💰' },
      { label: 'Caisse et alertes', href: '/directeur/caisse', icon: '🔔' },
      { label: 'Vacations (pointages à valider)', href: '/direction/vacations', icon: '⏱️' },
      { label: 'Contrats des vacataires', href: '/direction/vacations/contrats', icon: '🤝' },
    ],
  },
  {
    titre: 'COMMUNICATION SMS',
    items: [
      { label: 'Message libre', href: '/directeur/sms/message', icon: '💬' },
      { label: 'Relances impayés', href: '/directeur/sms/relances', icon: '📨' },
      { label: 'Messagerie', href: '/direction/messagerie', icon: '💬' },
    ],
  },
  {
    titre: 'POINTAGE',
    items: [
      { label: 'Badger', href: '/pointage', icon: '👆' },
      { label: 'Configuration', href: '/direction/pointage/configuration', icon: '⚙️' },
      { label: 'Suivi du jour', href: '/direction/pointage/suivi', icon: '📋' },
      { label: 'Justifications', href: '/direction/pointage/justifications', icon: '✅' },
      { label: 'Rapports', href: '/direction/pointage/rapports', icon: '📊' },
    ],
  },
  {
    titre: 'DOCUMENTS',
    items: [
      { label: 'Documents élèves', href: '/direction/documents', icon: '📁' },
      { label: 'Documents enseignants', href: '/direction/documents-enseignants', icon: '📁' },
    ],
  },
];

export default function DirecteurLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { t } = useLangue();
  const supabase = createClient();
  const [menuOuvert, setMenuOuvert] = useState(false);
  const [nom, setNom] = useState('');
  const [prenom, setPrenom] = useState('');
  const [etablissementNom, setEtablissementNom] = useState('');
  const [role, setRole] = useState('');
  const [fonction, setFonction] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);

  const { visibles, pret } = useEspace();
  const groupesAffiches0 =
    role === 'administration'
      ? [NAV_GROUPS[0], GROUPE_COMPTES, ...NAV_GROUPS.slice(1)]
      : NAV_GROUPS;
  // Filtrage des menus selon les espaces actifs de l'école (et l'espace choisi dans le sélecteur)
  const groupesAffiches = groupesAffiches0
    .map((g) => ({ ...g, items: g.items.filter((i) => menuVisible(i.href, visibles, pret)) }))
    .filter((g) => g.items.length > 0);

  useEffect(() => {
    const charger = async () => {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData?.user) return;

      const { data: profil } = await supabase
        .from('profiles')
        .select('nom, prenom, role, etablissement_id')
        .eq('id', userData.user.id)
        .single();

      setNom(profil?.nom || '');
      setPrenom(profil?.prenom || '');
      setRole(profil?.role || '');

      // Fonction lue à part : sans effet sur le reste si la colonne n'existe pas encore
      const { data: f } = await supabase
        .from('profiles')
        .select('fonction, avatar_url')
        .eq('id', userData.user.id)
        .single();
      setFonction((f as any)?.fonction || '');
      setAvatarUrl((f as any)?.avatar_url || null);

      if (profil?.etablissement_id) {
        const { data: etab } = await supabase
          .from('etablissements')
          .select('nom')
          .eq('id', profil.etablissement_id)
          .single();
        setEtablissementNom(etab?.nom || '');
      }
    };
    charger();
  }, [supabase]);

  useEffect(() => {
    setMenuOuvert(false);
  }, [pathname]);

  return (
    <div className="min-h-screen bg-neutral-50 flex">
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-neutral-900 text-white flex flex-col transform transition-transform duration-200 md:translate-x-0 md:static ${
          menuOuvert ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="p-5 border-b border-neutral-800 flex items-center gap-2">
          <LogoEgs size={36} className="shrink-0" />
          <div>
            <div className="font-semibold text-sm">EGS</div>
            <div className="text-xs text-neutral-400">Espace de Gestion Scolaire</div>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto overscroll-contain py-4 px-2 space-y-5">
          {groupesAffiches.map((groupe) => (
            <div key={groupe.titre}>
              <div className="px-3 mb-1 text-[10px] font-semibold text-neutral-500 tracking-wider">
                {t(groupe.titre)}
              </div>
              <div className="space-y-0.5">
                {groupe.items.map((item) => {
                  const actif = pathname === item.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm ${
                        actif
                          ? 'bg-white text-neutral-900 font-medium'
                          : 'text-neutral-300 hover:bg-neutral-800'
                      }`}
                    >
                      <span>{item.icon}</span>
                      {t(item.label)}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="p-3 border-t border-neutral-800 flex items-center gap-2">
          <Avatar url={avatarUrl} prenom={prenom} nom={nom} />
          <div className="text-xs">
            <div className="font-medium">{prenom} {nom}</div>
            <div className="text-neutral-400">
              {fonction ||
                (role === 'administration'
                ? t('Administration')
                : role === 'chef'
                ? t("Chef d'établissement")
                : t('Directeur des études'))}
            </div>
          </div>
        </div>
      </aside>

      {menuOuvert && (
        <div
          className="fixed inset-0 bg-black/40 z-30 md:hidden overscroll-none touch-none"
          onClick={() => setMenuOuvert(false)}
        />
      )}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b sticky top-0 z-20 px-4 py-3 flex items-center gap-3">
          <button
            onClick={() => setMenuOuvert(true)}
            className="md:hidden text-2xl leading-none"
            aria-label={t('Ouvrir le menu')}
          >
            ☰
          </button>
          <div className="flex-1 min-w-0">
            <div className="text-xs text-neutral-400 truncate">{etablissementNom}</div>
          </div>
          {menuVisible('/transferts', visibles, pret) && <TransfertBell />}
          <EspaceSelecteur />
          <SelecteurLangue />
          <MenuUtilisateur parametresHref="/directeur/profil" />
        </header>

        <main className="flex-1">{children}</main>
      </div>
    </div>
  );
}