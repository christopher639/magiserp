INSERT INTO public.system_settings (setting_key, setting_value, description)
SELECT 'signup_enabled', '{"enabled":true}', 'Allow new users to create accounts from the authentication page'
WHERE NOT EXISTS (
  SELECT 1 FROM public.system_settings WHERE setting_key = 'signup_enabled'
);
