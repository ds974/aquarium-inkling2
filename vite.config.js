import { defineConfig } from 'vite';

// https://vite.dev/config/
//
// Publication sur GitHub Pages — dépôt GitHub homonyme « aquarium-inkling2 ».
//
// La « base » détermine le sous-chemin sous lequel le site est servi :
//   • En local (dev / preview / build) : base = « /  »  → comportement Vite par
//     défaut, totalement inchangé (aucun effet sur les tests ni l'aperçu local).
//   • Sur GitHub Pages : le workflow GitHub Actions ( .github/workflows/deploy.yml )
//     pose la variable d'environnement GITHUB_PAGES=1, d'où base = « /aquarium-inkling2/ »,
//     afin que les assets soient résolus sous https://<utilisateur>.github.io/aquarium-inkling2/.
//
// Cette configuration ne modifie aucune logique 3D / animation / caméra / interface :
// elle ne fait que renseigner le chemin de base du build statique.
export default defineConfig({
  base: process.env.GITHUB_PAGES ? '/aquarium-inkling2/' : '/',
});
