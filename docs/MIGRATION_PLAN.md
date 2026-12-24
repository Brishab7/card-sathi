# Migration Plan
Phase 2 (this delivery): `backend/` PHP/MySQL — migrations (users, organizations, organization_members, roles, permissions, role_permissions, password_reset_tokens, email_verifications, login_attempts, audit_logs), auth register/login/logout/reset, CSRF, rate limit, server-side tenant resolution. Frontend untouched.
Phase 3: cards/businesses tables, dynamic QR tokens (local generation), public profile, vCard, localStorage JSON import tool, old QR links keep decoding in frontend.
Phase 4+: catalogue/menu/enquiries server-side, CRM/bookings/orders, billing, directory, analytics (per master prompt).
Cutover rule: backend on PHP hosting + HTTPS; Pages frontend stays until Brishab approves pointing domain/app to backend. Back up DB before every migration; migrations are additive.
