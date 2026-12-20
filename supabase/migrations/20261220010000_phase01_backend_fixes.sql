-- ====================================================================
-- HIMA (حِمى) — PHASE 01 BACKEND IMPROVEMENTS, BUG FIXES & VOLUNTEER FIX
-- File: supabase/migrations/20261220010000_phase01_backend_fixes.sql
--
-- SAFE & INCREMENTAL:
--   - Does NOT drop or recreate any table.
--   - Does NOT delete or overwrite existing user/report records.
--   - Idempotent: safe to re-run in Supabase SQL Editor.
--   - Preserves all working functionality and tightens RLS safely.
-- ====================================================================

-- 1. ADD MISSING OPTIONAL COLUMNS (NON-DESTRUCTIVE)
ALTER TABLE IF EXISTS public.profiles
  ADD COLUMN IF NOT EXISTS volunteer_enabled BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE IF EXISTS public.reports
  ADD COLUMN IF NOT EXISTS exact_address TEXT,
  ADD COLUMN IF NOT EXISTS landmark TEXT,
  ADD COLUMN IF NOT EXISTS access_notes TEXT;

ALTER TABLE IF EXISTS public.report_updates
  ADD COLUMN IF NOT EXISTS author_responder_id UUID REFERENCES public.responder_profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS author_name VARCHAR(200),
  ADD COLUMN IF NOT EXISTS update_type VARCHAR(50) NOT NULL DEFAULT 'comment';

-- Ensure helpful indexes for chronological retrieval & joins
CREATE INDEX IF NOT EXISTS idx_report_updates_report_created
  ON public.report_updates (report_id, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_report_updates_author_responder
  ON public.report_updates (author_responder_id);

CREATE INDEX IF NOT EXISTS idx_report_status_history_report_created
  ON public.report_status_history (report_id, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_reports_reporter_id
  ON public.reports (reporter_id);

CREATE INDEX IF NOT EXISTS idx_report_collaborators_report_id
  ON public.report_collaborators (report_id);

-- 2. SAFE CHECK CONSTRAINT ON report_updates.update_type
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_report_updates_update_type'
      AND conrelid = 'public.report_updates'::regclass
  ) THEN
    ALTER TABLE public.report_updates
      ADD CONSTRAINT chk_report_updates_update_type
      CHECK (update_type IN (
        'comment',
        'question',
        'field_update',
        'action_taken',
        'request_assistance',
        'vet_support_request',
        'shelter_transfer',
        'animal_condition',
        'medical_intervention',
        'status_change'
      ));
  END IF;
END $$;

-- 3. ENSURE SAFE HELPER FUNCTIONS
CREATE OR REPLACE FUNCTION public.is_approved_responder(uid UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
STABLE
AS $$
  SELECT CASE WHEN uid IS NULL THEN FALSE ELSE (
    EXISTS (
      SELECT 1 FROM public.responder_profiles
      WHERE user_id = uid
        AND (
          verification_status = 'verified'::public.verification_status
          OR responder_type = 'association'::public.responder_type
        )
    ) OR public.is_admin(uid)
  ) END;
$$;

GRANT EXECUTE ON FUNCTION public.is_approved_responder(UUID) TO postgres, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.is_report_owner(p_report_id UUID, uid UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
STABLE
AS $$
  SELECT CASE WHEN uid IS NULL THEN FALSE ELSE EXISTS (
    SELECT 1 FROM public.reports
    WHERE id = p_report_id AND reporter_id = uid
  ) END;
$$;

GRANT EXECUTE ON FUNCTION public.is_report_owner(UUID, UUID) TO postgres, authenticated, service_role;

-- 4. FIX handle_new_auth_user() TO PROVISION VOLUNTEER PROFILES & PRESERVE ROLE
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_role public.user_role;
  v_raw_role TEXT;
  v_intended TEXT;
  v_account_type TEXT;
  v_is_admin BOOLEAN := FALSE;
  v_is_volunteer BOOLEAN := FALSE;
  v_roles_arr TEXT[] := ARRAY['transport']::TEXT[];
  v_has_vehicle BOOLEAN := FALSE;
  v_full_name TEXT;
  v_phone TEXT;
  v_email TEXT;
  v_gov TEXT;
  v_city TEXT;
  v_neighborhood TEXT;
BEGIN
  BEGIN
    v_raw_role := lower(COALESCE(new.raw_user_meta_data->>'role', ''));
    v_intended := lower(COALESCE(new.raw_user_meta_data->>'intended_usage', ''));
    v_account_type := lower(COALESCE(new.raw_user_meta_data->>'account_type', ''));

    IF v_raw_role = 'responder' OR v_intended IN ('association', 'veterinarian') OR v_account_type IN ('association', 'veterinarian') THEN
      v_role := 'responder'::public.user_role;
    ELSIF v_raw_role = 'volunteer' OR v_intended = 'volunteer' OR v_account_type = 'volunteer' THEN
      v_role := 'volunteer'::public.user_role;
      v_is_volunteer := TRUE;
    ELSE
      v_role := 'citizen'::public.user_role;
    END IF;

    IF lower(COALESCE(new.email, '')) = 'sameh.saad.cg@gmail.com' THEN
      v_is_admin := TRUE;
    END IF;

    v_full_name := COALESCE(
      NULLIF(new.raw_user_meta_data->>'full_name', ''),
      NULLIF(new.raw_user_meta_data->>'name', ''),
      NULLIF(split_part(COALESCE(new.email, ''), '@', 1), ''),
      'مستخدم جديد'
    );
    v_phone := COALESCE(new.phone, new.raw_user_meta_data->>'phone');
    v_email := COALESCE(new.email, new.raw_user_meta_data->>'email');
    v_gov := COALESCE(NULLIF(new.raw_user_meta_data->>'governorate', ''), 'damascus');
    v_city := COALESCE(NULLIF(new.raw_user_meta_data->>'city', ''), 'دمشق');
    v_neighborhood := COALESCE(new.raw_user_meta_data->>'neighborhood', '');

    INSERT INTO public.profiles (
      id,
      role,
      is_admin,
      volunteer_enabled,
      phone,
      phone_verified,
      email,
      email_verified,
      full_name,
      governorate,
      city,
      neighborhood,
      language_preference
    ) VALUES (
      new.id,
      v_role,
      v_is_admin,
      v_is_volunteer,
      v_phone,
      CASE WHEN new.phone_confirmed_at IS NOT NULL THEN TRUE ELSE FALSE END,
      v_email,
      CASE WHEN new.email_confirmed_at IS NOT NULL THEN TRUE ELSE FALSE END,
      v_full_name,
      v_gov,
      v_city,
      v_neighborhood,
      COALESCE(NULLIF(new.raw_user_meta_data->>'language_preference', ''), 'ar')
    )
    ON CONFLICT (id) DO UPDATE SET
      role = CASE
        WHEN public.profiles.role = 'citizen'::public.user_role AND v_role IN ('volunteer'::public.user_role, 'responder'::public.user_role)
        THEN v_role
        ELSE public.profiles.role
      END,
      volunteer_enabled = CASE WHEN v_is_volunteer THEN TRUE ELSE public.profiles.volunteer_enabled END,
      phone = COALESCE(NULLIF(EXCLUDED.phone, ''), public.profiles.phone),
      email = COALESCE(NULLIF(EXCLUDED.email, ''), public.profiles.email),
      full_name = CASE
        WHEN public.profiles.full_name = 'مستخدم جديد' AND EXCLUDED.full_name <> 'مستخدم جديد'
        THEN EXCLUDED.full_name
        ELSE public.profiles.full_name
      END,
      is_admin = CASE WHEN v_is_admin THEN TRUE ELSE public.profiles.is_admin END,
      phone_verified = CASE WHEN EXCLUDED.phone_verified THEN TRUE ELSE public.profiles.phone_verified END,
      email_verified = CASE WHEN EXCLUDED.email_verified THEN TRUE ELSE public.profiles.email_verified END,
      updated_at = NOW();

    IF v_is_admin THEN
      INSERT INTO public.admin_users (user_id, role_title)
      VALUES (new.id, 'مدير المنصة العام')
      ON CONFLICT (user_id) DO NOTHING;
    END IF;

    -- Provision responder_profiles for Associations and Veterinarians
    IF v_role = 'responder'::public.user_role THEN
      INSERT INTO public.responder_profiles (
        user_id,
        responder_type,
        verification_status,
        name,
        title,
        description,
        responsible_contact_person,
        email,
        phone,
        governorates_served,
        cities_served,
        services_offered,
        registration_number,
        clinic_name,
        clinic_address,
        specialty,
        availability
      ) VALUES (
        new.id,
        CASE WHEN new.raw_user_meta_data->>'responder_type' = 'veterinarian' OR v_intended = 'veterinarian' THEN 'veterinarian'::public.responder_type ELSE 'association'::public.responder_type END,
        CASE WHEN new.raw_user_meta_data->>'responder_type' = 'veterinarian' OR v_intended = 'veterinarian' THEN 'pending'::public.verification_status ELSE 'verified'::public.verification_status END,
        COALESCE(NULLIF(new.raw_user_meta_data->>'org_name', ''), NULLIF(new.raw_user_meta_data->>'clinic_name', ''), v_full_name, 'جمعية حماية الحيوان'),
        COALESCE(NULLIF(new.raw_user_meta_data->>'specialty', ''), CASE WHEN new.raw_user_meta_data->>'responder_type' = 'veterinarian' OR v_intended = 'veterinarian' THEN 'طبيب بيطري' ELSE 'جمعية حماية الحيوان' END),
        'جهة معتمدة عبر المنصة الوطنية لحماية الحيوان',
        COALESCE(NULLIF(new.raw_user_meta_data->>'contact_person', ''), v_full_name, ''),
        COALESCE(v_email, ''),
        COALESCE(v_phone, ''),
        ARRAY[v_gov],
        ARRAY[v_city],
        ARRAY['rescue', 'veterinary_care', 'shelter'],
        COALESCE(new.raw_user_meta_data->>'registration_number', ''),
        new.raw_user_meta_data->>'clinic_name',
        new.raw_user_meta_data->>'clinic_address',
        new.raw_user_meta_data->>'specialty',
        'available'
      )
      ON CONFLICT (user_id) DO UPDATE SET
        name = COALESCE(NULLIF(EXCLUDED.name, ''), public.responder_profiles.name),
        registration_number = COALESCE(NULLIF(EXCLUDED.registration_number, ''), public.responder_profiles.registration_number),
        updated_at = NOW();
    END IF;

    -- Provision volunteer_profiles for Volunteer signups
    IF v_is_volunteer THEN
      IF jsonb_typeof(new.raw_user_meta_data->'selected_roles') = 'array' THEN
        SELECT COALESCE(ARRAY_AGG(elem), ARRAY['transport']::TEXT[])
        INTO v_roles_arr
        FROM jsonb_array_elements_text(new.raw_user_meta_data->'selected_roles') AS elem
        WHERE elem IN ('transport', 'first_aid', 'temporary_shelter', 'other');
      END IF;

      IF v_roles_arr IS NULL OR array_length(v_roles_arr, 1) IS NULL THEN
        v_roles_arr := ARRAY['transport']::TEXT[];
      END IF;

      v_has_vehicle := COALESCE((new.raw_user_meta_data->>'has_vehicle')::BOOLEAN, FALSE);

      INSERT INTO public.volunteer_profiles (
        user_id,
        full_name,
        phone,
        email,
        governorate,
        city,
        neighborhood,
        roles,
        has_vehicle,
        vehicle_type,
        shelter_capacity_note,
        other_help_details,
        experience_note,
        availability,
        verification_status
      ) VALUES (
        new.id,
        v_full_name,
        COALESCE(v_phone, ''),
        v_email,
        v_gov,
        v_city,
        v_neighborhood,
        v_roles_arr,
        v_has_vehicle,
        NULLIF(new.raw_user_meta_data->>'vehicle_type', ''),
        NULLIF(new.raw_user_meta_data->>'shelter_capacity_note', ''),
        NULLIF(new.raw_user_meta_data->>'other_help_details', ''),
        NULLIF(new.raw_user_meta_data->>'experience_note', ''),
        COALESCE(NULLIF(new.raw_user_meta_data->>'availability', ''), 'available'),
        'active'
      )
      ON CONFLICT (user_id) DO UPDATE SET
        full_name = COALESCE(NULLIF(EXCLUDED.full_name, ''), public.volunteer_profiles.full_name),
        phone = COALESCE(NULLIF(EXCLUDED.phone, ''), public.volunteer_profiles.phone),
        email = COALESCE(NULLIF(EXCLUDED.email, ''), public.volunteer_profiles.email),
        updated_at = NOW();
    END IF;

  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'handle_new_auth_user encountered error: %', SQLERRM;
  END;

  RETURN NEW;
END;
$$;

-- Safe non-guessing backfill for existing volunteer signups whose profile defaulted to citizen
UPDATE public.profiles p
SET
  role = 'volunteer'::public.user_role,
  volunteer_enabled = TRUE,
  updated_at = NOW()
FROM auth.users u
WHERE u.id = p.id
  AND p.role = 'citizen'::public.user_role
  AND (
    lower(COALESCE(u.raw_user_meta_data->>'role', '')) = 'volunteer'
    OR lower(COALESCE(u.raw_user_meta_data->>'account_type', '')) = 'volunteer'
    OR lower(COALESCE(u.raw_user_meta_data->>'intended_usage', '')) = 'volunteer'
  );

INSERT INTO public.volunteer_profiles (
  user_id, full_name, phone, email, governorate, city, neighborhood, roles, availability, verification_status
)
SELECT
  p.id,
  p.full_name,
  COALESCE(p.phone, ''),
  p.email,
  COALESCE(NULLIF(p.governorate, ''), 'damascus'),
  COALESCE(NULLIF(p.city, ''), 'دمشق'),
  COALESCE(p.neighborhood, ''),
  COALESCE(
    (SELECT ARRAY_AGG(elem) FROM jsonb_array_elements_text(
      CASE WHEN jsonb_typeof(u.raw_user_meta_data->'selected_roles') = 'array'
           THEN u.raw_user_meta_data->'selected_roles'
           ELSE '["transport"]'::jsonb END
    ) elem WHERE elem IN ('transport', 'first_aid', 'temporary_shelter', 'other')),
    ARRAY['transport']::TEXT[]
  ),
  COALESCE(NULLIF(u.raw_user_meta_data->>'availability', ''), 'available'),
  'active'
FROM public.profiles p
JOIN auth.users u ON u.id = p.id
WHERE p.role = 'volunteer'::public.user_role
  AND NOT EXISTS (SELECT 1 FROM public.volunteer_profiles vp WHERE vp.user_id = p.id)
ON CONFLICT (user_id) DO NOTHING;

-- 5. PREVENT UNAUTHORIZED REPORTER_ID REASSIGNMENT OR PRIVILEGE ESCALATION
CREATE OR REPLACE FUNCTION public.prevent_profile_privilege_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.is_admin IS DISTINCT FROM OLD.is_admin THEN
    IF NOT public.is_admin(auth.uid()) AND current_user NOT IN ('postgres', 'service_role') THEN
      NEW.is_admin := OLD.is_admin;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.prevent_report_reporter_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.reporter_id IS DISTINCT FROM OLD.reporter_id THEN
    IF NOT public.is_admin(auth.uid()) AND current_user NOT IN ('postgres', 'service_role') THEN
      RAISE EXCEPTION 'reporter_id cannot be reassigned after report creation.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_report_reporter_change ON public.reports;
CREATE TRIGGER trg_prevent_report_reporter_change
  BEFORE UPDATE ON public.reports
  FOR EACH ROW EXECUTE FUNCTION public.prevent_report_reporter_change();

-- 6. SAFE PUBLIC ASSOCIATION PROFILES (NO PRIVATE DOCS, EMAILS, OR REG NUMBERS)
CREATE OR REPLACE FUNCTION public.get_public_association_profile(p_responder_id UUID)
RETURNS TABLE (
  id UUID,
  responder_type public.responder_type,
  verification_status public.verification_status,
  name VARCHAR(150),
  title VARCHAR(150),
  specialty VARCHAR(150),
  description TEXT,
  phone VARCHAR(30),
  governorates_served TEXT[],
  cities_served TEXT[],
  services_offered TEXT[],
  clinic_name VARCHAR(150),
  clinic_address TEXT,
  logo_url TEXT,
  availability VARCHAR(50),
  created_at TIMESTAMPTZ
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
STABLE
AS $$
  SELECT
    rp.id,
    rp.responder_type,
    rp.verification_status,
    rp.name,
    rp.title,
    rp.specialty,
    rp.description,
    NULLIF(TRIM(rp.phone), '')::VARCHAR(30) AS phone,
    rp.governorates_served,
    rp.cities_served,
    rp.services_offered,
    rp.clinic_name,
    rp.clinic_address,
    rp.logo_url,
    rp.availability,
    rp.created_at
  FROM public.responder_profiles rp
  WHERE rp.id = p_responder_id
    AND (
      rp.verification_status = 'verified'::public.verification_status
      OR rp.responder_type = 'association'::public.responder_type
      OR rp.user_id = auth.uid()
      OR public.is_admin(auth.uid())
    )
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.get_public_association_profiles()
RETURNS TABLE (
  id UUID,
  responder_type public.responder_type,
  verification_status public.verification_status,
  name VARCHAR(150),
  title VARCHAR(150),
  specialty VARCHAR(150),
  description TEXT,
  phone VARCHAR(30),
  governorates_served TEXT[],
  cities_served TEXT[],
  services_offered TEXT[],
  clinic_name VARCHAR(150),
  clinic_address TEXT,
  logo_url TEXT,
  availability VARCHAR(50),
  created_at TIMESTAMPTZ
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
STABLE
AS $$
  SELECT
    rp.id,
    rp.responder_type,
    rp.verification_status,
    rp.name,
    rp.title,
    rp.specialty,
    rp.description,
    NULLIF(TRIM(rp.phone), '')::VARCHAR(30) AS phone,
    rp.governorates_served,
    rp.cities_served,
    rp.services_offered,
    rp.clinic_name,
    rp.clinic_address,
    rp.logo_url,
    rp.availability,
    rp.created_at
  FROM public.responder_profiles rp
  WHERE rp.verification_status = 'verified'::public.verification_status
     OR rp.responder_type = 'association'::public.responder_type
  ORDER BY rp.name ASC;
$$;

GRANT EXECUTE ON FUNCTION public.get_public_association_profile(UUID) TO postgres, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_public_association_profiles() TO postgres, anon, authenticated, service_role;

-- 7. ENABLE RLS & TIGHTEN GRANULAR POLICIES (NO SERVICE ROLE NEEDED IN FRONTEND)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.responder_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.report_private_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.report_media ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.report_responsibilities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.report_collaborators ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.report_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.report_updates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.report_private_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.volunteer_dispatches ENABLE ROW LEVEL SECURITY;

-- PROFILES: Protect private emails & phone numbers from anonymous/unrelated users
DROP POLICY IF EXISTS "Public profiles are viewable by everyone" ON public.profiles;
DROP POLICY IF EXISTS "Profiles authorized view" ON public.profiles;
CREATE POLICY "Profiles authorized view" ON public.profiles FOR SELECT USING (
  id = auth.uid()
  OR public.is_approved_responder(auth.uid())
  OR public.is_admin(auth.uid())
);

DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;
CREATE POLICY "Users can insert own profile" ON public.profiles FOR INSERT WITH CHECK (
  auth.uid() = id
);

DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile" ON public.profiles FOR UPDATE USING (
  auth.uid() = id OR public.is_admin(auth.uid())
) WITH CHECK (
  auth.uid() = id OR public.is_admin(auth.uid())
);

-- REPORT MEDIA
DROP POLICY IF EXISTS "Report media viewable by authorized users" ON public.report_media;
CREATE POLICY "Report media viewable by authorized users" ON public.report_media FOR SELECT USING (
  public.is_report_owner(report_id, auth.uid())
  OR public.is_approved_responder(auth.uid())
  OR public.is_admin(auth.uid())
);

DROP POLICY IF EXISTS "Reporter or responder can insert media" ON public.report_media;
CREATE POLICY "Reporter or responder can insert media" ON public.report_media FOR INSERT WITH CHECK (
  public.is_report_owner(report_id, auth.uid())
  OR public.is_approved_responder(auth.uid())
  OR public.is_admin(auth.uid())
);

-- REPORT PRIVATE DETAILS (Strictly reporter, approved responders, admins)
DROP POLICY IF EXISTS "Private details access" ON public.report_private_details;
CREATE POLICY "Private details access" ON public.report_private_details FOR SELECT USING (
  public.is_report_owner(report_id, auth.uid())
  OR public.is_approved_responder(auth.uid())
  OR public.is_admin(auth.uid())
);

DROP POLICY IF EXISTS "Reporter can insert private details" ON public.report_private_details;
CREATE POLICY "Reporter can insert private details" ON public.report_private_details FOR INSERT WITH CHECK (
  public.is_report_owner(report_id, auth.uid())
);

DROP POLICY IF EXISTS "Reporter can update private details" ON public.report_private_details;
CREATE POLICY "Reporter can update private details" ON public.report_private_details FOR UPDATE USING (
  public.is_report_owner(report_id, auth.uid()) OR public.is_admin(auth.uid())
);

-- REPORT RESPONSIBILITIES
DROP POLICY IF EXISTS "Responsibilities viewable by authorized users" ON public.report_responsibilities;
CREATE POLICY "Responsibilities viewable by authorized users" ON public.report_responsibilities FOR SELECT USING (
  public.is_report_owner(report_id, auth.uid())
  OR public.is_approved_responder(auth.uid())
  OR public.is_admin(auth.uid())
);

DROP POLICY IF EXISTS "Approved responders can insert responsibility" ON public.report_responsibilities;
CREATE POLICY "Approved responders can insert responsibility" ON public.report_responsibilities FOR INSERT WITH CHECK (
  public.is_approved_responder(auth.uid())
  AND EXISTS (
    SELECT 1 FROM public.responder_profiles rp
    WHERE rp.id = responder_id AND rp.user_id = auth.uid()
  )
);

-- REPORT COLLABORATORS
DROP POLICY IF EXISTS "Collaborators viewable by authorized users" ON public.report_collaborators;
CREATE POLICY "Collaborators viewable by authorized users" ON public.report_collaborators FOR SELECT USING (
  public.is_report_owner(report_id, auth.uid())
  OR public.is_approved_responder(auth.uid())
  OR public.is_admin(auth.uid())
);

DROP POLICY IF EXISTS "Approved responders can invite collaborators" ON public.report_collaborators;
CREATE POLICY "Approved responders can invite collaborators" ON public.report_collaborators FOR INSERT WITH CHECK (
  auth.uid() = invited_by
  AND public.is_approved_responder(auth.uid())
);

DROP POLICY IF EXISTS "Invited responder can update collaboration status" ON public.report_collaborators;
CREATE POLICY "Invited responder can update collaboration status" ON public.report_collaborators FOR UPDATE USING (
  public.is_admin(auth.uid())
  OR public.is_lead_responder(report_id, auth.uid())
  OR EXISTS (
    SELECT 1 FROM public.responder_profiles rp
    WHERE rp.id = responder_id AND rp.user_id = auth.uid()
  )
);

-- REPORT STATUS HISTORY (Persistent timeline & medical interventions)
DROP POLICY IF EXISTS "Status history viewable by all" ON public.report_status_history;
DROP POLICY IF EXISTS "Status history authorized view" ON public.report_status_history;
CREATE POLICY "Status history authorized view" ON public.report_status_history FOR SELECT USING (
  public.is_report_owner(report_id, auth.uid())
  OR public.is_approved_responder(auth.uid())
  OR public.is_admin(auth.uid())
);

DROP POLICY IF EXISTS "Authenticated can insert history" ON public.report_status_history;
DROP POLICY IF EXISTS "Authorized users insert status history" ON public.report_status_history;
CREATE POLICY "Authorized users insert status history" ON public.report_status_history FOR INSERT WITH CHECK (
  auth.uid() = actor_id
  AND (
    public.is_report_owner(report_id, auth.uid())
    OR public.is_approved_responder(auth.uid())
    OR public.is_admin(auth.uid())
  )
);

-- REPORT UPDATES (Follow-up bulletin & inter-association coordination)
DROP POLICY IF EXISTS "Public updates visible to all" ON public.report_updates;
DROP POLICY IF EXISTS "Report updates authorized view" ON public.report_updates;
CREATE POLICY "Report updates authorized view" ON public.report_updates FOR SELECT USING (
  public.is_approved_responder(auth.uid())
  OR public.is_admin(auth.uid())
  OR (is_public = TRUE AND public.is_report_owner(report_id, auth.uid()))
);

DROP POLICY IF EXISTS "Responders can insert updates" ON public.report_updates;
DROP POLICY IF EXISTS "Authorized users insert report updates" ON public.report_updates;
CREATE POLICY "Authorized users insert report updates" ON public.report_updates FOR INSERT WITH CHECK (
  auth.uid() = author_id
  AND (
    author_responder_id IS NULL
    OR EXISTS (
      SELECT 1 FROM public.responder_profiles rp
      WHERE rp.id = author_responder_id AND rp.user_id = auth.uid()
    )
  )
  AND (
    public.is_approved_responder(auth.uid())
    OR public.is_admin(auth.uid())
    OR (is_public = TRUE AND public.is_report_owner(report_id, auth.uid()))
  )
);

-- REPORT PRIVATE NOTES (Lead responder, accepted collaborators, admins only)
DROP POLICY IF EXISTS "Private notes authorized view" ON public.report_private_notes;
CREATE POLICY "Private notes authorized view" ON public.report_private_notes FOR SELECT USING (
  public.is_lead_responder(report_id, auth.uid())
  OR public.is_admin(auth.uid())
  OR EXISTS (
    SELECT 1 FROM public.report_collaborators rc
    JOIN public.responder_profiles rp ON rp.id = rc.responder_id
    WHERE rc.report_id = report_private_notes.report_id
      AND rp.user_id = auth.uid()
      AND rc.status = 'accepted'::public.collaboration_status
  )
);

DROP POLICY IF EXISTS "Private notes authorized insert" ON public.report_private_notes;
CREATE POLICY "Private notes authorized insert" ON public.report_private_notes FOR INSERT WITH CHECK (
  auth.uid() = author_id
  AND (
    public.is_lead_responder(report_id, auth.uid())
    OR public.is_admin(auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.report_collaborators rc
      JOIN public.responder_profiles rp ON rp.id = rc.responder_id
      WHERE rc.report_id = report_private_notes.report_id
        AND rp.user_id = auth.uid()
        AND rc.status = 'accepted'::public.collaboration_status
    )
  )
);

-- VOLUNTEER DISPATCHES: Enforce sender_id = auth.uid()
DROP POLICY IF EXISTS "Responders create dispatches" ON public.volunteer_dispatches;
CREATE POLICY "Responders create dispatches" ON public.volunteer_dispatches FOR INSERT WITH CHECK (
  auth.uid() = sender_id AND public.is_approved_responder(auth.uid())
);

-- 8. UPDATE ATOMIC RPCs (CONSISTENT ASSOCIATION CHECK + NULL SAFETY)
CREATE OR REPLACE FUNCTION public.accept_report_responsibility(
  p_report_id UUID,
  p_initial_notes TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_responder public.responder_profiles%ROWTYPE;
  v_report public.reports%ROWTYPE;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT * INTO v_responder
  FROM public.responder_profiles
  WHERE user_id = v_user_id
    AND (
      verification_status = 'verified'::public.verification_status
      OR responder_type = 'association'::public.responder_type
    )
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Access Denied: Only approved associations and veterinarians can accept reports.';
  END IF;

  SELECT * INTO v_report
  FROM public.reports
  WHERE id = p_report_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Report not found.';
  END IF;

  IF v_report.is_assigned AND v_report.lead_responder_id IS NOT NULL THEN
    RAISE EXCEPTION 'This report is already assigned to another responder.';
  END IF;

  INSERT INTO public.report_responsibilities (report_id, responder_id, is_active, accepted_at)
  VALUES (p_report_id, v_responder.id, TRUE, NOW());

  UPDATE public.reports
  SET
    is_assigned = TRUE,
    lead_responder_id = v_responder.id,
    lead_accepted_at = NOW(),
    status = 'responsibility_accepted'::public.report_status,
    updated_at = NOW()
  WHERE id = p_report_id;

  INSERT INTO public.report_status_history (
    report_id, previous_status, new_status, actor_id, explanation
  ) VALUES (
    p_report_id,
    v_report.status,
    'responsibility_accepted'::public.report_status,
    v_user_id,
    COALESCE(NULLIF(TRIM(p_initial_notes), ''), 'تم قبول مسؤولية البلاغ وبدء التنسيق الميداني.')
  );

  INSERT INTO public.notifications (
    user_id, type, title_ar, title_fr, body_ar, body_fr, related_report_id
  ) VALUES (
    v_report.reporter_id,
    'responsibility_accepted',
    'تم قبول بلاغك وبدء التدخل',
    'Prise en charge de votre signalement',
    'قامت ' || v_responder.name || ' بقبول مسؤولية البلاغ رقم ' || v_report.reference_number || ' وبدء الاستجابة الميدانية.',
    v_responder.name || ' a pris en charge le signalement ' || v_report.reference_number || '.',
    p_report_id
  );

  INSERT INTO public.audit_logs (actor_id, action, resource_type, resource_id, metadata)
  VALUES (
    v_user_id,
    'ACCEPT_RESPONSIBILITY',
    'report',
    p_report_id,
    jsonb_build_object('responder_id', v_responder.id, 'responder_name', v_responder.name)
  );

  RETURN jsonb_build_object(
    'success', true,
    'report_id', p_report_id,
    'status', 'responsibility_accepted',
    'lead_responder_id', v_responder.id,
    'lead_responder_name', v_responder.name
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.update_report_status(
  p_report_id UUID,
  p_new_status public.report_status,
  p_explanation TEXT,
  p_is_public BOOLEAN DEFAULT TRUE,
  p_media_urls TEXT[] DEFAULT '{}'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_report public.reports%ROWTYPE;
  v_responder public.responder_profiles%ROWTYPE;
  v_has_responder BOOLEAN := FALSE;
  v_author_name TEXT;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT * INTO v_report FROM public.reports WHERE id = p_report_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Report not found.';
  END IF;

  SELECT * INTO v_responder FROM public.responder_profiles WHERE user_id = v_user_id LIMIT 1;
  v_has_responder := FOUND;

  IF NOT (
    (v_has_responder AND v_report.lead_responder_id = v_responder.id)
    OR public.is_approved_responder(v_user_id)
    OR public.is_admin(v_user_id)
  ) THEN
    RAISE EXCEPTION 'Unauthorized to update this case.';
  END IF;

  UPDATE public.reports
  SET status = p_new_status, updated_at = NOW()
  WHERE id = p_report_id;

  INSERT INTO public.report_status_history (
    report_id, previous_status, new_status, actor_id, explanation
  ) VALUES (
    p_report_id, v_report.status, p_new_status, v_user_id, p_explanation
  );

  IF v_has_responder THEN
    v_author_name := v_responder.name;
  ELSE
    SELECT full_name INTO v_author_name FROM public.profiles WHERE id = v_user_id;
  END IF;

  IF p_explanation IS NOT NULL AND length(TRIM(p_explanation)) > 0 THEN
    INSERT INTO public.report_updates (
      report_id, author_id, author_responder_id, author_name, update_type, title, content, media_urls, is_public
    ) VALUES (
      p_report_id,
      v_user_id,
      CASE WHEN v_has_responder THEN v_responder.id ELSE NULL END,
      COALESCE(v_author_name, 'مستخدم معتمد'),
      'status_change',
      'تحديث الحالة: ' || p_new_status::text,
      p_explanation,
      COALESCE(p_media_urls, '{}'::TEXT[]),
      p_is_public
    );
  END IF;

  INSERT INTO public.notifications (
    user_id, type, title_ar, title_fr, body_ar, body_fr, related_report_id
  ) VALUES (
    v_report.reporter_id,
    'report_status_updated',
    'تحديث على حالة بلاغك',
    'Mise à jour du statut de votre signalement',
    'تم تحديث حالة البلاغ ' || v_report.reference_number || ' إلى: ' || p_new_status::text,
    'Le statut de votre signalement ' || v_report.reference_number || ' est passé à: ' || p_new_status::text,
    p_report_id
  );

  RETURN jsonb_build_object('success', true, 'new_status', p_new_status);
END;
$$;

GRANT EXECUTE ON FUNCTION public.accept_report_responsibility(UUID, TEXT) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.update_report_status(UUID, public.report_status, TEXT, BOOLEAN, TEXT[]) TO authenticated, service_role;

-- 9. ENABLE REALTIME PUBLICATION FOR REPORT COORDINATION (IDEMPOTENT)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'report_updates'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.report_updates;
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'report_status_history'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.report_status_history;
    END IF;
  END IF;
END $$;

-- 10. LEAST-PRIVILEGE GRANTS (STOP EXCESSIVE ANON WRITES)
REVOKE INSERT, UPDATE, DELETE ON public.report_updates, public.report_status_history, public.report_private_details, public.report_private_notes, public.report_collaborators, public.report_responsibilities, public.volunteer_dispatches FROM anon;
GRANT SELECT, INSERT, UPDATE ON public.report_updates, public.report_status_history, public.report_private_details, public.report_private_notes, public.report_collaborators, public.report_responsibilities, public.volunteer_dispatches TO authenticated;
