\set ON_ERROR_STOP on
BEGIN;

DO $$
BEGIN
  IF current_database() <> 'copp_review_kan161' THEN
    RAISE EXCEPTION 'Se requiere la base desechable de KAN-161';
  END IF;
END $$;

INSERT INTO auth."Users" ("Id", "FirstName", "LastName", "IsActive", "CreatedAt",
  "EmailConfirmed", "PhoneNumberConfirmed", "TwoFactorEnabled", "LockoutEnabled", "AccessFailedCount")
VALUES
  ('16100000-0000-4000-8000-000000000001', 'Paciente', 'QA', true, now(), true, false, false, false, 0),
  ('16100000-0000-4000-8000-000000000002', 'Paciente', 'QA', true, now(), true, false, false, false, 0)
ON CONFLICT ("Id") DO NOTHING;

INSERT INTO app.patient_profiles (id, user_id, first_name, last_name, document_number, status, timezone)
VALUES
  ('16100000-0000-4000-8000-000000000101', '16100000-0000-4000-8000-000000000001',
    'Paciente', 'QA', '161101', 'Activo', 'America/Bogota'),
  ('16100000-0000-4000-8000-000000000102', '16100000-0000-4000-8000-000000000002',
    'Paciente', 'QA', '161102', 'Activo', 'America/Bogota')
ON CONFLICT (id) DO NOTHING;

COMMIT;
