# Spécification de Sécurité CORIAPAY (Firestore Rules)

## 1. Invariants de données
1. **Élévation de privilèges impossible** : Un utilisateur ne peut jamais s'attribuer le rôle `ADMIN` lors de la création ou de la mise à jour de son profil `/users/{userId}`.
2. **Protection des emails admin** : Toute vérification basée sur `request.auth.token.email` exige impérativement `request.auth.token.email_verified == true`.
3. **Isolation PII** : Les documents `/users`, `/transactions`, `/payments`, `/kycSubmissions`, `/supportTickets`, `/refunds` et `/notifications` ne sont lisibles que par leur propriétaire (`userId == request.auth.uid`) ou un `ADMIN`.
4. **Validation des paiements et KYC** : Un utilisateur ne peut créer une déclaration de paiement qu'au statut `EN_ATTENTE` et un dossier KYC qu'au statut `EN_ATTENTE` ; seul un `ADMIN` peut passer ces statuts à `CONFIRME` / `VERIFIE` / `REJETE`.
5. **Verrouillage des transactions terminées** : Une transaction au statut `TERMINEE` ou `REJETEE` ne peut plus être modifiée par l'utilisateur.
6. **Immuabilité de l'audit et du grand livre** : Les documents `/auditLogs`, `/treasuryEntries` et `/transactions/{txId}/history` sont en ajout seul (ni modification, ni suppression).
7. **Montants entiers FCFA** : Les champs monétaires (`amount`, `fee`, `totalToPay`) sont strictement validés en entiers positifs côté serveur et règles.
8. **Protection contre les requêtes larges** : Toutes les règles `allow list` filtrent explicitement sur `resource.data.userId == request.auth.uid` (ou `isAdmin()`).

## 2. Payloads malveillants bloqués ("Dirty Dozen")
1. Création `/users/alice` avec `"role": "ADMIN"` -> `PERMISSION_DENIED`.
2. Mise à jour `/users/alice` changeant `"kycStatus": "VERIFIE"` par l'utilisateur -> `PERMISSION_DENIED`.
3. Accès admin avec `email: "coriapayafrica@gmail.com"` et `email_verified: false` -> `PERMISSION_DENIED`.
4. Lecture `/users/bob` par `alice` -> `PERMISSION_DENIED`.
5. `list /transactions` sans clause `where('userId', '==', uid)` par un client -> `PERMISSION_DENIED`.
6. Création `/transactions/tx1` avec `"status": "TERMINEE"` -> `PERMISSION_DENIED`.
7. Création `/payments/p1` avec `"status": "CONFIRME"` -> `PERMISSION_DENIED`.
8. Modification `/transactions/tx1` après `status == 'TERMINEE'` par l'utilisateur -> `PERMISSION_DENIED`.
9. Modification/suppression d'un `/auditLogs/log1` même par un utilisateur -> `PERMISSION_DENIED`.
10. Injection d'un champ fantôme (`"isVerified": true`) lors d'une création `/users/alice` -> `PERMISSION_DENIED`.
11. Injection d'un ID de 1,5 Ko (`isValidId` échoue) -> `PERMISSION_DENIED`.
12. Création `/pricingRules/r1` par un utilisateur standard -> `PERMISSION_DENIED`.
