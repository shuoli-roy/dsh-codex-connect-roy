# DSH-Codex Connect — 0.3.0

Auteur : shuoli-roy · Dépôt : https://github.com/shuoli-roy/dsh-codex-connect · Licence : Apache-2.0

DSH-Codex Connect est un plugin local maintenu indépendamment qui fournit la connexion aux modèles OpenAI Codex via ChatGPT OAuth, avec un mode OpenAI API facultatif. C’est une branche modifiée, et non un composant officiel de DSH ou d’OpenAI. Le nom visible est **DSH-Codex Connect** ; le nom du paquet est `dsh-codex-connect`.

## Installation

1. Ouvrez **Plugins → Add plugin** dans la barre latérale gauche.
2. Recommandé : ajoutez l’adresse Git épinglée à un commit complet de 40 caractères :
   `git+https://github.com/shuoli-roy/dsh-codex-connect.git#<commit complet de 40 caractères>`
   Les pages de versions du dépôt fournissent l’adresse avec le SHA complet réel.
3. Vous pouvez aussi télécharger le `.tgz` depuis **Releases** et l’installer par la même entrée. Les copies Git se mettent à jour en un clic depuis la page du plugin ; les copies `.tgz` et Release doivent être mises à jour manuellement.

Avant de supprimer l’ancien paquet `dsh-codex-connect-roy` (0.2.1-roy.21), terminez les requêtes et tâches actives et sauvegardez votre profil DSH. N’activez pas l’ancien et le nouveau paquet en même temps : tous deux enregistrent le fournisseur `openai-codex`. Les données de connexion et les clés API existantes sont conservées dans leurs enregistrements d’identifiants ; pour des raisons de compatibilité, la clé persistante d’identifiants peut encore utiliser le préfixe `dsh-codex-connect-roy/...`. La configuration existante n’est donc pas perdue automatiquement, mais elle ne doit pas être considérée comme une migration en un clic garantie : les surcharges de profil qui citent l’ancien nom de module peuvent nécessiter une adaptation. Cette version ne réécrit ni ne supprime les anciennes données de connexion.

## Réglages et connexion

Ouvrez **Plugins → DSH-Codex Connect** dans la barre latérale. La page du plugin contient le panneau de mise à jour et l’éditeur de connexion. L’ancienne entrée Settings → réglages des plugins n’est plus utilisée, et Settings → Models ne contient plus d’éditeur Connect en double.

- **Account & quota :** basculez entre **abonnement ChatGPT** et **OpenAI API**, consultez le compte et le quota, et enregistrez la clé API. Les réglages réseau et de capacités s’appliquent à ChatGPT, pas à la connexion API.
- **Models :** utilisez **Fetch models**, cochez les modèles souhaités et enregistrez explicitement. Le simple fait de récupérer n’active pas tous les modèles découverts et ne change pas le modèle par défaut. Les deux modes n’affichent que les niveaux d’effort pris en charge par le modèle sélectionné, jusqu’à Max, y compris Off lorsque le modèle l’annonce ; Ultra et Persistent ne sont jamais proposés. Si une conversation ancienne affiche encore un niveau non pris en charge, sélectionnez de nouveau un effort dans cette même conversation ; cliquer sur le modèle déjà sélectionné ne suffit pas à effacer l’ancienne valeur.
- Le mode est conservé et vaut ChatGPT par défaut jusqu’à ce que vous basculiez explicitement. Le basculement ne vous déconnecte pas, ne révoque pas les clés et ne modifie pas les appels en cours ; terminez d’abord le travail actif. Les choix API portent un suffixe API et utilisent en interne le préfixe `api.`, afin qu’un choix d’abonnement n’autorise pas silencieusement un appel API payant. L’historique portable est envoyé au service sélectionné lors de la requête suivante ; l’accès au projet, les paramètres pris en charge, les limites de contexte et la facturation s’appliquent toujours.
- **Clé API :** saisissez-la uniquement dans le champ masqué de Account. Elle est stockée séparément dans le service local d’identifiants de DSH, et non dans la configuration Connect ni dans une référence d’environnement partagée, et ne doit jamais être collée dans le chat. Enregistrer une clé ne change pas le modèle par défaut. Le mode API n’affiche aucune barre d’utilisation, de solde ou de quota restant ; l’utilisation de l’API est facturée séparément de ChatGPT. Supprimer la clé demande une confirmation et ne la révoque pas chez OpenAI.

## Mises à jour

La page du plugin lit les tags GitHub de ce dépôt et affiche la version actuelle et la dernière version publiée. **Vérifier à nouveau** relance la vérification. Lorsqu’une version plus récente existe et que DSH indique que cette copie provient du dépôt Git attendu, **Mettre à jour vers vX** apparaît. Le gestionnaire de plugins natif de DSH désactive brièvement le plugin, supprime l’ancienne copie, installe la spécification Git épinglée au commit et restaure la version précédente si l’installation échoue. Dans certains cas, DSH doit être redémarré ; suivez l’invite de redémarrage et attendez la fin du travail actif.

Les résultats de vérification sont mis en cache pendant environ une heure. Les erreurs réseau ou de limite de l’API GitHub affichent un message et laissent les téléchargements Releases disponibles ; une vérification échouée ne prouve pas que la version installée est à jour. Pour les copies `.tgz` et Release, téléchargez la nouvelle archive depuis **Releases** et remplacez le bundle via le gestionnaire de plugins DSH. Ne modifiez pas le profil à la main, ne supprimez pas les modules installés et ne vous déconnectez pas pour mettre à jour.

## Sécurité et données

- N’utilisez qu’une installation DSH, un compte et une machine locale de confiance. Le fichier local d’identifiants par défaut de DSH n’est pas un coffre chiffré ; protégez-le contre les autres programmes et agents disposant des mêmes droits que votre utilisateur système. Ne collez jamais de clés dans le chat ou les journaux.
- La gestion des clés exige le navigateur propriétaire connecté, un écouteur strictement loopback et les API d’admission et d’enregistrement actuelles de DSH. Les réponses normales de statut et de liste de modèles n’incluent jamais de clé. **Show full key** est une action explicite en lecture seule du mode API ; masquez-la manuellement ou attendez 30 secondes, et évitez le partage d’écran tant qu’elle est visible.
- Un échec d’actualisation du catalogue conserve le dernier catalogue réussi comme données en cache et n’est pas présenté comme récent. Les autorisations de compte, le déploiement et les quotas sont contrôlés en amont ; un nom de modèle cité dans une version ou un test ne prouve pas que le compte peut l’utiliser.
- Désactiver le bundle retire le fournisseur `openai-codex` sans supprimer les identifiants, les images générées ni l’historique des sessions. Les fonctions existantes de compte, quota, Fast Mode, proxy, recherche, image et gestion native du contexte restent disponibles selon leurs réglages explicites actuels.

## Attribution

En amont : dsh-codex-connect de Frank Song et Yan-Zero/dsh-codex de Yan-Zero ; les mentions des contributeurs sont conservées. Le code de connexion et de rafraîchissement OAuth provient d’earendil-works/pi (@earendil-works/pi-ai 0.84.4, MIT). La classification de l’état de mise à jour et la comparaison de versions sont adaptées de DS Harness Remote 0.7.0 (MIT, Copyright (c) liguobao). Licence Apache-2.0 ; LICENSE et NOTICE sont conservés. Auteur : shuoli-roy.
