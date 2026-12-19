# Shopping List

Liste de courses familiale, accessible par NFC via GitHub Pages.

## Mise en ligne
Dans Settings → Pages, choisir Deploy from a branch, main, / (root). URL : https://nicolas151.github.io/shopping-list/

## Backend
Workflow n8n : Shopping List · API familiale, endpoint POST https://n8n.capozzi.fr/webhook/shopping-list-v1.
Le domaine Pages autorisé est https://nicolas151.github.io. Le front envoie un formulaire URL-encodé contenant le champ payload (JSON).
Actions : login, list, add, update, toggle, remove, clear, logout.
Le code familial n'est jamais stocké dans ce dépôt. Le backend compare son empreinte SHA-256, crée des jetons aléatoires de 90 jours et en conserve les empreintes. Le front mémorise uniquement le jeton si demandé. Ne jamais intégrer le code familial dans les sources, l'URL ou l'autocollant. Utiliser uniquement HTTPS, et mettre en place une limitation de débit sur le reverse proxy du VPS pour protéger l'endpoint public.

## Données
Les tables n8n shopping_list_items et shopping_list_sessions se trouvent dans le projet personnel.
Le workflow ne conserve pas les payloads d'exécutions et ne fait aucun polling.
Le front recharge à l'ouverture, au retour au premier plan et après une modification. La liste est commune; elle ne synchronise pas par WebSocket. En cas d'écritures simultanées sur le même produit, rafraîchir la liste.
Les produits cochés sont archivés lors de la fin des courses; les 200 dernières entrées archivées sont affichées et utilisées pour les suggestions. Les favoris manuels et le mode hors connexion pourront être ajoutés ultérieurement.
