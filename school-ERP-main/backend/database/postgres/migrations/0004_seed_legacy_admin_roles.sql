INSERT INTO auth.users (id, email, encrypted_password, is_active, created_at, updated_at)
VALUES
  ('2f369ad9-b23f-4a24-ad1f-243af9df92b9', 'legacy+2f369ad9-b23f-4a24-ad1f-243af9df92b9@invalid.local', 'LEGACY_ROLE_IMPORT_NO_PASSWORD', false, '2026-01-29 05:41:48.623181', '2026-01-29 05:41:48.623181'),
  ('f0041007-808c-4126-b6a8-80546c963667', 'legacy+f0041007-808c-4126-b6a8-80546c963667@invalid.local', 'LEGACY_ROLE_IMPORT_NO_PASSWORD', false, '2026-01-29 05:45:53.306437', '2026-01-29 05:45:53.306437'),
  ('1ec6b2eb-8887-413b-8714-40fbc6de4a5c', 'legacy+1ec6b2eb-8887-413b-8714-40fbc6de4a5c@invalid.local', 'LEGACY_ROLE_IMPORT_NO_PASSWORD', false, '2026-09-18 14:02:51.197458', '2026-09-18 14:02:51.197458'),
  ('50243e41-06fd-43cf-a53d-8c6b7bea2927', 'legacy+50243e41-06fd-43cf-a53d-8c6b7bea2927@invalid.local', 'LEGACY_ROLE_IMPORT_NO_PASSWORD', false, '2026-01-29 18:46:59.074122', '2026-01-29 18:46:59.074122')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.user_roles (id, user_id, role, created_at)
VALUES
  ('e95f2197-2cae-4b9c-b7c2-9ed17f6806a5', '2f369ad9-b23f-4a24-ad1f-243af9df92b9', 'admin', '2026-01-29 05:41:48.623181+00'),
  ('3175f525-49dc-457d-89bf-10b6104fae33', 'f0041007-808c-4126-b6a8-80546c963667', 'admin', '2026-01-29 05:45:53.306437+00'),
  ('134128ca-ae0d-4d4c-838c-2ddd513d0c07', '1ec6b2eb-8887-413b-8714-40fbc6de4a5c', 'admin', '2026-09-18 14:02:51.197458+00'),
  ('11308ee4-a836-4f2f-9d0e-31e93c8dc9d7', '50243e41-06fd-43cf-a53d-8c6b7bea2927', 'admin', '2026-01-29 18:46:59.074122+00')
ON CONFLICT (id) DO NOTHING;
