ALTER TABLE auth.users ADD COLUMN IF NOT EXISTS role varchar(50);
ALTER TABLE auth.users ADD COLUMN IF NOT EXISTS phone_number varchar(50);

UPDATE auth.users AS auth_user
SET role = role_data.role
FROM (
  SELECT user_id, MAX(role) AS role
  FROM public.user_roles
  GROUP BY user_id
) AS role_data
WHERE role_data.user_id = auth_user.id AND auth_user.role IS NULL;

UPDATE auth.users AS auth_user
SET phone_number = profile.phone_number
FROM public.profiles AS profile
WHERE profile.id = auth_user.id AND auth_user.phone_number IS NULL;
