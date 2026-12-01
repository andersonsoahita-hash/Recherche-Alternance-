# Alternance · by Stephen

Suivi des offres d'alternance, CV adaptés et préparation. Les données vivent dans un Google Sheet privé ; ce dépôt ne contient que le code.

## 1. Installer le serveur (dans le Google Sheet)

1. Ouvre le Sheet avec le compte Google qui **reçoit les mails de l'école**.
2. **Extensions > Apps Script**. Efface le contenu de `Code.gs`, colle [apps-script/Code.gs](apps-script/Code.gs), enregistre.
3. Choisis la fonction `installer`, clique **Exécuter**, puis autorise.
   Google demande un accès large à Gmail : le script ne fait que lire les mails d'offres de l'école.
4. Dans le **journal d'exécution**, copie la clé affichée.
5. **Déployer > Nouveau déploiement > Application web** :
   - Exécuter en tant que : **Moi**
   - Qui a accès : **Tout le monde** (sans la clé, le serveur refuse tout)
6. Copie l'adresse qui finit par `/exec`.

## 2. Ouvrir la page

Sur GitHub : **Settings > Pages > Deploy from a branch > main / (root)**. Ouvre la page, colle l'adresse et la clé.

Ta photo : onglet **Mes CV > Coordonnées > Ma photo**.

## 3. Adaptation automatique des CV (facultatif, payant)

La page hébergée ici ne passe pas par ton abonnement Claude. Pour qu'elle adapte les CV, ajoute dans **Paramètres du projet > Propriétés du script** :
`CLE_ANTHROPIC` = une clé API Claude (créée sur la console Claude, facturée à l'usage). Fixe une limite de dépense. Le script s'arrête à 40 appels par jour.
Sans cette clé, tout le reste fonctionne.

## Sécurité

- Ne mets **jamais** la clé, la clé API ou l'adresse `/exec` dans ce dépôt (il est public).
- Le Sheet reste privé : ne le partage pas.
- Clé fuitée ? Exécute `nouvelleCle` dans Apps Script, puis reconnecte tes appareils.
- La connexion est gardée dans le navigateur. Les autres pages publiées sur ton même domaine GitHub Pages pourraient la lire : n'y mets pas de code que tu ne connais pas.
- Après une modification de `Code.gs` : **Déployer > Gérer les déploiements > Modifier > Nouvelle version**.
