"use client";

import { useState } from "react";

const CHAMPS = [
  ["universite", "Université / établissement"],
  ["composante", "UFR / département"],
  ["ville", "Ville de délivrance"],
  ["numeroActe", "N° du certificat"],
  ["diplome", "Diplôme (Licence, Master…)"],
  ["option", "Filière / option"],
  ["civilite", "Civilité (Monsieur / Madame)"],
  ["nom", "Nom et prénoms"],
  ["dateNaissance", "Date de naissance", "date"],
  ["lieuNaissance", "Lieu de naissance"],
  ["matricule", "Matricule"],
  ["session", "Session (mois et année)"],
  ["mention", "Mention"],
  ["dateDelivrance", "Date de délivrance", "date"],
  ["signataire", "Fonction du signataire"],
  ["nomSignataire", "Nom du signataire"],
];

const dateFr = (d: string) =>
  d ? new Date(d + "T00:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : "";

export default function DiplomesPage() {
  const [v, setV] = useState<Record<string, string>>({});
  const val = (k: string) => v[k] || "……………";
  const complet = CHAMPS.every(([k]) => v[k]?.trim());

  return (
    <main style={{ padding: 16, maxWidth: 800, margin: "0 auto" }}>
      <style>{`
        #certificat { background:#fff; color:#000; border:3px double #000; padding:6%; font-family:serif; text-align:center; line-height:1.7 }
        @media print {
          @page { size: A4; margin: 10mm }
          body * { visibility: hidden }
          #certificat, #certificat * { visibility: visible }
          #certificat { position:absolute; top:0; left:0; width:100%; box-sizing:border-box }
        }
      `}</style>

      <h1>Établir un certificat d’admission</h1>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 10, marginBottom: 20 }}>
        {CHAMPS.map(([k, label, type]) => (
          <label key={k}>
            {label}
            <input
              type={type || "text"}
              value={v[k] || ""}
              onChange={(e) => setV({ ...v, [k]: e.target.value })}
              style={{ display: "block", width: "100%", padding: 8, border: "1px solid #999", borderRadius: 6 }}
            />
          </label>
        ))}
      </div>

      <button
        onClick={() => window.print()}
        disabled={!complet}
        style={{ padding: "10px 18px", marginBottom: 20, border: "1px solid", borderRadius: 6, opacity: complet ? 1 : 0.5 }}
      >
        Imprimer / Enregistrer en PDF
      </button>

      <section id="certificat">
        <strong>{val("universite").toUpperCase()}</strong>
        <div>{val("composante")}</div>
        <div style={{ fontSize: 12 }}>N° {val("numeroActe")}</div>

        <h2 style={{ border: "1px solid #000", padding: 8, margin: "24px 0" }}>
          CERTIFICAT D’ADMISSION<br />{val("diplome").toUpperCase()}
        </h2>

        <p>Le soussigné atteste que :</p>
        <p>{val("civilite")} <strong>{val("nom").toUpperCase()}</strong></p>
        <p>Date de naissance : {dateFr(v.dateNaissance) || "……………"}, à {val("lieuNaissance")}</p>
        <p>Matricule : <strong>{val("matricule")}</strong></p>
        <p>a satisfait aux épreuves de l’examen et obtenu</p>
        <p><strong>{val("diplome").toUpperCase()}</strong></p>
        <p>Option : <strong>{val("option")}</strong></p>
        <p>Session : <strong>{val("session")}</strong> — Mention : <strong>{val("mention")}</strong></p>
        <p>En foi de quoi, le présent certificat est délivré pour servir et valoir ce que de droit.</p>

        <div style={{ textAlign: "right", marginTop: 30, minHeight: 150 }}>
          <div>{val("ville")}, le {dateFr(v.dateDelivrance) || "……………"}</div>
          <div>{val("signataire")}</div>
          <div style={{ marginTop: 80 }}>{val("nomSignataire")}</div>
        </div>
      </section>
    </main>
  );
}
