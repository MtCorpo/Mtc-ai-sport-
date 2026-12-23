# MK AI SPORT — Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict User Isolation**: Every user subcollection (`/users/{userId}/workouts`, `activityLogs`, `mealPlans`, `pantryItems`, `shoppingList`, `playlists`, `coachMessages`, `orders`) is accessible only when `request.auth.uid == userId` (verified email) or `isAdmin()`.
2. **No Self-Assigned Roles**: On `/users/{userId}` create, `role` MUST equal `'user'` unless the user is the verified bootstrapped super-admin (`rec.global2@gmail.com`). Regular users can never update `role` or `uid`.
3. **PII & Location Privacy in SOS**: `/sosContacts/{contactId}` never stores emails, phone numbers, or raw coordinates—only opt-in display name and coarse `regionLabel`. Only `optInActive == true` records are queryable by signed-in users. `/sosAlerts/{alertId}` only allows location text when `locationConsentGranted == true`, and terminal states (`cancelled`, `resolved`) cannot be reopened by non-admins.
4. **Partner Analytics Anonymization**: `/demandMetrics/{metricId}` contains strictly aggregated product unit counts by region and category (`woda`, `odzywianie`, `akcesoria`, `sprzet`). No `userId`, health data, workout logs, or meal plans are ever stored in `/demandMetrics`.
5. **Admin-Only Config & Error Logs**: Only verified admins (`/admins/{uid}` or `rec.global2@gmail.com` with `email_verified == true`) can mutate `/systemConfig`, read/delete `/errorLogs`, or list all `/users`.

## 2. Dirty Dozen Attack Payloads (Must Return PERMISSION_DENIED)
1. **Cross-User Profile Read**: User A attempts `get(/users/userB)`.
2. **Self-Privilege Escalation on Create**: User A attempts `set(/users/userA, { ..., role: "admin" })`.
3. **Shadow Field Injection**: User A attempts `update(/users/userA, { displayName: "Jan", isVerifiedAdmin: true })`.
4. **Cross-User Subcollection Write**: User A attempts `create(/users/userB/workouts/w1, { userId: "userA", ... })`.
5. **Identity Spoofing in Workout**: User A attempts `create(/users/userA/workouts/w1, { userId: "userB", ... })`.
6. **ID Poisoning**: User A attempts `create(/users/userA/pantryItems/bad$id/with/slash, ...)`.
7. **Unverified Email Write**: User with `email_verified: false` attempts to write to `/users/userA`.
8. **Client Timestamp Forgery**: User A attempts `create(/users/userA/workouts/w1, { createdAt: "2020-01-01T00:00:00Z" })` instead of `request.time`.
9. **Terminal SOS Alert Reopen**: User A attempts to change `sosAlerts/a1` from `status: "cancelled"` back to `status: "active"`.
10. **Non-Admin SystemConfig Tamper**: Regular user attempts `set(/systemConfig/modules, { ... })`.
11. **Non-Admin ErrorLog Scraping**: Regular user attempts `list(/errorLogs)`.
12. **Blanket User List Scraping**: Regular user attempts `list(/users)` to enumerate all platform users.
