/**
 * Serveur de collecte Rams Cod Innovation — Cloudflare Worker + D1.
 * Routes :
 *   POST /api/fiches   enregistre une fiche et ses médias (jeton enquêteur)
 *   GET  /api/fiches   liste les fiches (jeton superviseur)
 *   GET  /api/stats    compteurs par programme et par localité (jeton superviseur)
 *   GET  /health       témoin de fonctionnement
 */

const ORIGINES_AUTORISEES = [
  "https://ramsesbardettech-jpg.github.io",
  "https://rams-cod.pages.dev",
  "https://ramscod.onrender.com",
  "https://www.ghidcongo.org",
  "https://ghidcongo.org",
  "null"
];

function entetes(origine) {
  const permis = ORIGINES_AUTORISEES.includes(origine) ? origine : ORIGINES_AUTORISEES[0];
  return {
    "access-control-allow-origin": permis,
    "access-control-allow-headers": "content-type, authorization",
    "access-control-allow-methods": "GET, POST, OPTIONS",
    "access-control-max-age": "86400",
    vary: "Origin"
  };
}

function reponse(donnees, statut, origine) {
  return new Response(JSON.stringify(donnees), {
    status: statut,
    headers: Object.assign({ "content-type": "application/json; charset=utf-8" }, entetes(origine))
  });
}

function jetonDe(requete) {
  const brut = requete.headers.get("authorization") || "";
  return brut.replace(/^Bearer\s+/i, "").trim();
}

function texte(valeur, max) {
  return String(valeur == null ? "" : valeur).slice(0, max || 500);
}

export default {
  async fetch(requete, env) {
    const origine = requete.headers.get("origin") || "";
    const url = new URL(requete.url);

    if (requete.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: entetes(origine) });
    }

    if (url.pathname === "/health") {
      return reponse({ ok: true, service: "collecte-rams-cod" }, 200, origine);
    }

    const jeton = jetonDe(requete);
    const estEnqueteur = jeton && jeton === env.TOKEN_ENQUETEUR;
    const estSuperviseur = jeton && jeton === env.TOKEN_SUPERVISEUR;

    if (url.pathname === "/api/fiches" && requete.method === "POST") {
      if (!estEnqueteur && !estSuperviseur) return reponse({ erreur: "jeton invalide" }, 401, origine);

      let corps;
      try {
        corps = await requete.json();
      } catch (e) {
        return reponse({ erreur: "corps JSON illisible" }, 400, origine);
      }
      const f = corps && corps.fiche;
      if (!f || !f.id) return reponse({ erreur: "fiche manquante" }, 400, origine);
      if (!f.consentement) return reponse({ erreur: "consentement absent" }, 422, origine);

      const medias = Array.isArray(corps.medias) ? corps.medias.slice(0, 6) : [];
      const total = medias.reduce((n, m) => n + (m && m.donnee ? m.donnee.length : 0), 0);
      if (total > 6_000_000) return reponse({ erreur: "pièces trop volumineuses" }, 413, origine);

      await env.DB.prepare(
        `INSERT OR REPLACE INTO fiches
         (id, date_fiche, programme, type_fiche, enqueteur, localite, nom, sexe, age, notes,
          consentement, latitude, longitude, cree, recu)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
      ).bind(
        texte(f.id, 60), texte(f.date, 20), texte(f.programme, 80), texte(f.type, 60),
        texte(f.enqueteur, 80), texte(f.localite, 60), texte(f.nom, 120), texte(f.sexe, 20),
        texte(f.age, 5), texte(f.notes, 4000), f.consentement ? 1 : 0,
        f.position ? Number(f.position.lat) : null,
        f.position ? Number(f.position.lon) : null,
        texte(f.cree, 40), new Date().toISOString()
      ).run();

      for (let i = 0; i < medias.length; i++) {
        const m = medias[i] || {};
        const brut = String(m.donnee || "");
        const contenu = brut.includes(",") ? brut.slice(brut.indexOf(",") + 1) : brut;
        if (!contenu) continue;
        await env.DB.prepare(
          "INSERT INTO medias (fiche_id, type_media, contenu) VALUES (?,?,?)"
        ).bind(texte(f.id, 60), texte(m.type, 20) || "photo", contenu).run();
      }

      return reponse({ ok: true, id: f.id, medias: medias.length }, 201, origine);
    }

    if (url.pathname === "/api/fiches" && requete.method === "GET") {
      if (!estSuperviseur) return reponse({ erreur: "jeton superviseur requis" }, 401, origine);
      const limite = Math.min(Number(url.searchParams.get("limite") || 200), 500);
      const { results } = await env.DB.prepare(
        `SELECT f.id, f.date_fiche, f.programme, f.type_fiche, f.enqueteur, f.localite, f.nom,
                f.sexe, f.age, f.consentement, f.latitude, f.longitude, f.recu,
                (SELECT COUNT(*) FROM medias m WHERE m.fiche_id = f.id) AS medias
         FROM fiches f ORDER BY f.recu DESC LIMIT ?`
      ).bind(limite).all();
      return reponse({ total: results.length, fiches: results }, 200, origine);
    }

    if (url.pathname === "/api/stats") {
      if (!estSuperviseur) return reponse({ erreur: "jeton superviseur requis" }, 401, origine);
      const parProgramme = await env.DB.prepare(
        "SELECT programme, COUNT(*) AS nombre FROM fiches GROUP BY programme ORDER BY nombre DESC"
      ).all();
      const parLocalite = await env.DB.prepare(
        "SELECT localite, COUNT(*) AS nombre FROM fiches GROUP BY localite ORDER BY nombre DESC"
      ).all();
      const total = await env.DB.prepare("SELECT COUNT(*) AS nombre FROM fiches").first();
      return reponse({
        total: total ? total.nombre : 0,
        parProgramme: parProgramme.results,
        parLocalite: parLocalite.results
      }, 200, origine);
    }

    return reponse({ erreur: "route inconnue" }, 404, origine);
  }
};
