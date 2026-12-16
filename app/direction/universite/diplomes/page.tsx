"use client";

import { useState } from "react";

// [clé, libellé, type, valeur par défaut]
const CHAMPS: string[][] = [
  ["ministere", "Ministère de tutelle", "text", "Ministère de l’Enseignement Supérieur et de la Recherche Scientifique"],
  ["republique", "République", "text", "République de Côte d’Ivoire"],
  ["devise", "Devise", "text", "Union – Discipline – Travail"],
  ["universite", "Nom de l’université"],
  ["sigle", "Sigle (sous le logo)"],
  ["service", "Service", "text", "Scolarité centrale"],
  ["composante", "UFR / département (nom complet)"],
  ["contact", "Adresse, téléphone, email de la scolarité"],
  ["numeroActe", "N° du certificat"],
  ["diplome", "Diplôme (Licence, Master…)"],
  ["president", "Autorité qui atteste", "text", "Le Président de l’Université"],
  ["civilite", "Civilité (Monsieur / Madame)"],
  ["nom", "Nom et prénoms"],
  ["dateNaissance", "Date de naissance", "date"],
  ["lieuNaissance", "Lieu de naissance"],
  ["matricule", "Matricule"],
  ["option", "Option"],
  ["session", "Session (mois et année)"],
  ["mention", "Mention"],
  ["ville", "Ville de délivrance"],
  ["dateDelivrance", "Date de délivrance", "date"],
  ["signataire", "Fonction du signataire", "text", "Le Président"],
  ["nomSignataire", "Nom du signataire"],
];

// Code-barres Code 39 (n = fin, w = large)
const C39: Record<string, string> = Object.fromEntries(
  ("0nnnwwnwnn 1wnnwnnnnw 2nnwwnnnnw 3wnwwnnnnn 4nnnwwnnnw 5wnnwwnnnn 6nnwwwnnnn 7nnnwnnwnw 8wnnwnnwnn 9nnwwnnwnn " +
    "Awnnnnwnnw Bnnwnnwnnw Cwnwnnwnnn Dnnnnwwnnw Ewnnnwwnnn Fnnwnwwnnn Gnnnnnwwnw Hwnnnnwwnn Innwnnwwnn Jnnnnwwwnn " +
    "Kwnnnnnnww Lnnwnnnnww Mwnwnnnnwn Nnnnnwnnww Ownnnwnnwn Pnnwnwnnwn Qnnnnnnwww Rwnnnnnwwn Snnwnnnwwn Tnnnnwnwwn " +
    "Uwwnnnnnnw Vnwwnnnnnw Wwwwnnnnnn Xnwnnwnnnw Ywwnnwnnnn Znwwnwnnnn -nwnnnnwnw *nwnnwnwnn")
    .split(" ")
    .map((s) => [s[0], s.slice(1)])
);

function CodeBarres({ texte }: { texte: string }) {
  const code = texte.toUpperCase().replace(/[^0-9A-Z-]/g, "");
  if (!code) return null;
  let x = 0;
  const barres: { x: number; l: number }[] = [];
  for (const c of `*${code}*`) {
    [...C39[c]].forEach((e, i) => {
      const l = e === "w" ? 3 : 1;
      if (i % 2 === 0) barres.push({ x, l });
      x += l;
    });
    x += 1;
  }
  return (
    <div style={{ textAlign: "center", width: 210 }}>
      <svg viewBox={`0 0 ${x} 40`} width="210" height="55" preserveAspectRatio="none">
        {barres.map((b) => <rect key={b.x} x={b.x} width={b.l} height="40" fill="#000" />)}
      </svg>
      <div style={{ fontSize: 11 }}>{code}</div>
    </div>
  );
}

const dateFr = (d?: string) =>
  d ? new Date(d + "T00:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : "";

export default function DiplomesPage() {
  const [v, setV] = useState<Record<string, string>>(
    Object.fromEntries(CHAMPS.map((c) => [c[0], c[3] || ""]))
  );
  const [logo, setLogo] = useState("");
  const val = (k: string) => v[k]?.trim() || "……………";
  const complet = CHAMPS.every(([k]) => v[k]?.trim());

  const chargerLogo = (f?: File) => {
    if (!f) return;
    const r = new FileReader();
    r.onload = () => setLogo(r.result as string);
    r.readAsDataURL(f);
  };

  const ligne = (label: string, valeur: string) => (
    <div style={{ display: "flex", gap: 12, margin: "7px 0" }}>
      <span style={{ width: 170 }}>{label}</span>
      <strong>{valeur}</strong>
    </div>
  );

  return (
    <main style={{ padding: 16 }}>
      <style>{`
        #certificat { width:718px; min-height:1010px; box-sizing:border-box; position:relative; overflow:hidden; display:flex; flex-direction:column; background:#fff; color:#000; padding:36px 40px; font-family:Arial, sans-serif; font-size:14px; -webkit-print-color-adjust:exact; print-color-adjust:exact }
        @media print {
          @page { size:A4; margin:10mm }
          .saisie { display:none !important }
          body * { visibility:hidden }
          #certificat, #certificat * { visibility:visible }
          #certificat { position:absolute; top:0; left:0 }
        }
      `}</style>

      <div className="saisie">
        <h1>Établir un certificat d’admission</h1>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 10, margin: "12px 0" }}>
          {CHAMPS.map(([k, label, type]) => (
            <label key={k}>
              {label}
              <input
                type={type || "text"}
                value={v[k]}
                onChange={(e) => setV({ ...v, [k]: e.target.value })}
                style={{ display: "block", width: "100%", padding: 8, border: "1px solid #999", borderRadius: 6 }}
              />
            </label>
          ))}
          <label>
            Logo de votre université
            <input type="file" accept="image/*" onChange={(e) => chargerLogo(e.target.files?.[0])} style={{ display: "block" }} />
          </label>
        </div>
        <button
          onClick={() => window.print()}
          disabled={!complet}
          style={{ padding: "10px 18px", marginBottom: 16, border: "1px solid", borderRadius: 6, opacity: complet ? 1 : 0.5 }}
        >
          Imprimer / Enregistrer en PDF
        </button>
      </div>

      <div style={{ overflowX: "auto" }}>
        <section id="certificat">
          <div style={{ position: "absolute", top: 34, left: -60, width: 170, transform: "rotate(-45deg)" }}>
            <div style={{ height: 12, background: "#f77f00" }} />
            <div style={{ height: 12 }} />
            <div style={{ height: 12, background: "#009e60" }} />
          </div>
          {logo && <img src={logo} alt="" style={{ position: "absolute", top: 330, left: 169, width: 380, opacity: 0.07 }} />}

          <header style={{ display: "flex", justifyContent: "space-between", textAlign: "center", fontWeight: "bold", fontSize: 12 }}>
            <div style={{ width: "48%" }}>
              <div>{val("ministere").toUpperCase()}</div>
              {logo && <img src={logo} alt="Logo" style={{ height: 70, margin: "6px auto", display: "block" }} />}
              <div>{val("sigle")}</div>
              <div style={{ fontSize: 13 }}>{val("universite").toUpperCase()}</div>
              <div>{val("service").toUpperCase()}</div>
            </div>
            <div style={{ width: "44%" }}>
              <div>{val("republique").toUpperCase()}</div>
              <div style={{ fontStyle: "italic", fontSize: 10, margin: "6px 0 40px" }}>{val("devise")}</div>
              <div style={{ fontSize: 13 }}>{val("composante").toUpperCase()}</div>
            </div>
          </header>

          <div style={{ textAlign: "center", fontSize: 11, marginTop: 14 }}>
            <strong><u>AVIS TRÈS IMPORTANT</u> :</strong> l’authenticité du présent document peut être vérifiée auprès de la Scolarité.
            <div>{val("contact")}</div>
          </div>
          <div style={{ fontSize: 10, marginLeft: 90 }}>ATT. N° {val("numeroActe")}</div>

          <div style={{ textAlign: "center", fontFamily: "serif", fontWeight: "bold", fontSize: 20 }}>
            <div style={{ background: "#c9c9c9", border: "1px solid #555", padding: 6, margin: "6px 130px" }}>
              CERTIFICAT D’ADMISSION
            </div>
            {val("diplome").toUpperCase()}
          </div>

          <div style={{ marginTop: 45 }}>
            <div style={{ fontSize: 15 }}>{val("president")} soussigné atteste que :</div>
            {ligne(val("civilite"), val("nom").toUpperCase())}
            {ligne("Date de naissance", `${dateFr(v.dateNaissance) || "……………"}   à   ${val("lieuNaissance").toUpperCase()}`)}
            {ligne("Inscrit(e) sous le numéro", val("matricule"))}
            <p style={{ marginTop: 26 }}>a satisfait aux épreuves de l’examen et obtenu</p>
            <strong>{val("diplome").toUpperCase()}</strong>
            <div style={{ marginTop: 36 }}>
              {ligne("Option", val("option").toUpperCase())}
              {ligne("à la session de", val("session").toUpperCase())}
              {ligne("avec la mention", val("mention").toUpperCase())}
            </div>
          </div>

          <p style={{ textAlign: "center", marginTop: 45 }}>
            En foi de quoi, le présent certificat est délivré pour servir et valoir ce que de droit.
          </p>

          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", minHeight: 170 }}>
            <CodeBarres texte={v.matricule} />
            <div style={{ textAlign: "center", minWidth: 260 }}>
              <div>{val("ville")}, le {dateFr(v.dateDelivrance) || "……………"}</div>
              <div style={{ marginTop: 8 }}>{val("signataire")}</div>
              <div style={{ marginTop: 100, fontWeight: "bold" }}>{val("nomSignataire")}</div>
            </div>
          </div>

          <footer style={{ marginTop: "auto", borderTop: "1px solid #000", paddingTop: 5, fontSize: 10 }}>
            <strong>NOTEZ BIEN :</strong> il n’est délivré qu’un CERTIFICAT. En cas de besoin, l’intéressé(e) devra lui-même établir des copies qu’il fera certifier conforme à l’original par le Maire ou le Commissaire de police de sa résidence.
            <br />
            <strong>Attention !</strong> Votre diplôme ne vous sera délivré qu’en échange du présent certificat. Toute rature ou surcharge annule le présent certificat.
          </footer>
        </section>
      </div>
    </main>
  );
}
