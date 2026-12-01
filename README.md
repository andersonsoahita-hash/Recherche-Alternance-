# Alternance · by Stephen

Suivi des offres d'alternance, CV adaptés et préparation. Les données vivent dans un Google Sheet privé ; ce dépôt ne contient que le code.

## 1. Installer le serveur (dans le Google Sheet)

1. Ouvre le Sheet avec le compte Google qui **reçoit les mails de l'école**.
2. **Extensions > Apps Script**. Efface le contenu de `Code.gs`, colle [apps-script/Code.gs](apps-script/Code.gs), enregistre.
3. Choisis la fonction `installer`, clique **Exécuter**, puis autorise.
   Google demande un accès large à Gmail. Le script lit seulement les mails d'offres de l'école et ceux des 45 derniers jours qui parlent de candidature ou d'entretien.
4. Dans le **journal d'exécution**, copie la clé affichée.
5. **Déployer > Nouveau déploiement > Application web** :
   - Exécuter en tant que : **Moi**
   - Qui a accès : **Tout le monde** (sans la clé, le serveur refuse tout)
6. Copie l'adresse qui finit par `/exec` (voir la partie 2).

## 2. Ouvrir la page

Sur GitHub : **Settings > Pages > Deploy from a branch > main / (root)**. Ouvre la page et colle la clé (une fois par appareil).
L'adresse du serveur est la constante `SERVEUR` dans `bridge.js` : remplace-la si ton déploiement change d'adresse.

Ta photo : onglet **Mes CV > Coordonnées > Ma photo**.

## 3. Adaptation automatique des CV (facultatif, payant)

La page hébergée ici ne passe pas par ton abonnement Claude. Pour qu'elle adapte les CV, ajoute dans **Paramètres du projet > Propriétés du script** :
`CLE_ANTHROPIC` = une clé API Claude (créée sur la console Claude, facturée à l'usage). Fixe une limite de dépense. Le script s'arrête à 40 appels par jour.
Sans cette clé, tout le reste fonctionne.

## Réponses des recruteurs

À l'ouverture et avec **Actualiser**, la page signale les refus probables, les demandes de CV et les propositions d'entretien. Rien ne change sans ton clic ; ouvre le mail avant de conclure.

## Sécurité

- Ne mets **jamais** la clé ni la clé API dans ce dépôt (il est public). L'adresse `/exec` y figure : sans la clé, le serveur refuse tout. En cas d'abus, archive le déploiement.
- Le Sheet reste privé : ne le partage pas.
- Quelqu'un qui aurait la clé pourrait lire ces mails de candidature : garde-la pour toi.
- Clé fuitée ? Exécute `nouvelleCle` dans Apps Script, puis reconnecte tes appareils.
- La connexion est gardée dans le navigateur. Les autres pages publiées sur ton même domaine GitHub Pages pourraient la lire : n'y mets pas de code que tu ne connais pas.
- Après une modification de `Code.gs` : **Déployer > Gérer les déploiements > Modifier > Nouvelle version**.
