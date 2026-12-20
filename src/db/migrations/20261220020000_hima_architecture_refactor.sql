-- ============================================================================
-- HIMA (حِمى) — Architecture, 3-Role Unification, Surrender Workflow,
-- Geographical Alerts (1 km), 3-Color Lifecycle & 30-Day Auto-Archiving
-- ============================================================================
-- SAFE INCREMENTAL MIGRATION:
-- - Does NOT drop tables or delete existing production records.
-- - Reuses existing profiles, responder_profiles, volunteer_profiles,
--   reports, report_updates, report_status_history, notifications, admin_users.
-- - Run manually in Supabase SQL Editor.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. EXTEND volunteer_profiles (unified Volunteer + Vet capabilities + schedule)
-- ----------------------------------------------------------------------------
ALTER TABLE public.volunteer_profiles
  ADD COLUMN IF NOT EXISTS lat DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS lng DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS coverage_radius_km NUMERIC(5,2) NOT NULL DEFAULT 1.0,
  ADD COLUMN IF NOT EXISTS is_veterinarian BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS vet_capabilities TEXT[] NOT NULL DEFAULT '{}'::TEXT[],
  ADD COLUMN IF NOT EXISTS vet_verification_status TEXT NOT NULL DEFAULT 'none'
    CHECK (vet_verification_status IN ('none', 'pending', 'verified', 'rejected')),
  ADD COLUMN IF NOT EXISTS vet_license_number TEXT,
  ADD COLUMN IF NOT EXISTS accommodation_space TEXT,
  ADD COLUMN IF NOT EXISTS has_garden BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS accommodation_capacity INTEGER,
  ADD COLUMN IF NOT EXISTS accommodation_duration TEXT,
  ADD COLUMN IF NOT EXISTS available_days TEXT[] NOT NULL DEFAULT '{}'::TEXT[],
  ADD COLUMN IF NOT EXISTS available_hours TEXT,
  ADD COLUMN IF NOT EXISTS weekly_hours_approx INTEGER,
  ADD COLUMN IF NOT EXISTS weekday_available BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS weekend_available BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS emergency_available BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS nighttime_contact_allowed BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS is_available BOOLEAN NOT NULL DEFAULT TRUE;

CREATE INDEX IF NOT EXISTS idx_volunteer_profiles_geo
  ON public.volunteer_profiles (lat, lng)
  WHERE lat IS NOT NULL AND lng IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_volunteer_profiles_vet_status
  ON public.volunteer_profiles (is_veterinarian, vet_verification_status);

-- Ensure one volunteer profile per user_id (citizen->volunteer preserves identity)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'volunteer_profiles_user_id_unique'
  ) THEN
    ALTER TABLE public.volunteer_profiles
      ADD CONSTRAINT volunteer_profiles_user_id_unique UNIQUE (user_id);
  END IF;
EXCEPTION WHEN others THEN
  NULL;
END $$;

-- ----------------------------------------------------------------------------
-- 2. EXTEND reports (30-day green archiving + per-animal outcomes)
-- ----------------------------------------------------------------------------
ALTER TABLE public.reports
  ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS animal_outcomes JSONB NOT NULL DEFAULT '[]'::JSONB;

CREATE INDEX IF NOT EXISTS idx_reports_active_lifecycle
  ON public.reports (status, resolved_at, archived_at);

-- Backfill resolved_at for already-resolved cases without overwriting existing timestamps
UPDATE public.reports
SET resolved_at = COALESCE(resolved_at, updated_at, created_at)
WHERE status IN ('resolved', 'closed') AND resolved_at IS NULL;

-- ----------------------------------------------------------------------------
-- 3. EXTEND report_updates (author role & volunteer link)
-- ----------------------------------------------------------------------------
ALTER TABLE public.report_updates
  ADD COLUMN IF NOT EXISTS author_role TEXT,
  ADD COLUMN IF NOT EXISTS author_volunteer_id UUID,
  ADD COLUMN IF NOT EXISTS author_responder_id UUID,
  ADD COLUMN IF NOT EXISTS author_name TEXT,
  ADD COLUMN IF NOT EXISTS update_type TEXT DEFAULT 'comment';

-- ----------------------------------------------------------------------------
-- 4. CREATE surrender_requests (independent private workflow to city associations)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.surrender_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  requester_name TEXT NOT NULL,
  requester_phone TEXT NOT NULL,
  animal_type TEXT NOT NULL,
  animal_name TEXT,
  age_text TEXT,
  health_notes TEXT,
  reason TEXT NOT NULL,
  governorate TEXT NOT NULL,
  city TEXT NOT NULL,
  neighborhood TEXT,
  photos JSONB NOT NULL DEFAULT '[]'::JSONB,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'in_review', 'accepted', 'declined', 'completed')),
  handling_association_id UUID REFERENCES public.responder_profiles(id) ON DELETE SET NULL,
  association_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_surrender_requests_user
  ON public.surrender_requests (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_surrender_requests_geo
  ON public.surrender_requests (governorate, city, status);

ALTER TABLE public.surrender_requests ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- 5. HELPER AUTHORIZATION FUNCTIONS (Database-level RBAC)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_admin(uid UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = uid AND COALESCE(p.is_admin, FALSE) = TRUE
    )
    OR EXISTS (
      SELECT 1 FROM public.admin_users a
      WHERE a.user_id = uid
    ),
    FALSE
  );
$$;

CREATE OR REPLACE FUNCTION public.is_approved_association(uid UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    EXISTS (
      SELECT 1 FROM public.responder_profiles rp
      WHERE rp.user_id = uid
        AND rp.responder_type = 'association'
        AND rp.verification_status = 'verified'
    ),
    FALSE
  );
$$;

CREATE OR REPLACE FUNCTION public.is_active_volunteer(uid UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    EXISTS (
      SELECT 1 FROM public.volunteer_profiles vp
      WHERE vp.user_id = uid
    )
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = uid AND (p.role = 'volunteer' OR COALESCE(p.volunteer_enabled, FALSE) = TRUE)
    ),
    FALSE
  );
$$;

CREATE OR REPLACE FUNCTION public.can_access_operations_room(uid UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_admin(uid)
      OR public.is_approved_association(uid)
      OR public.is_active_volunteer(uid);
$$;

-- Haversine distance in kilometers
CREATE OR REPLACE FUNCTION public.haversine_distance_km(
  lat1 DOUBLE PRECISION,
  lng1 DOUBLE PRECISION,
  lat2 DOUBLE PRECISION,
  lng2 DOUBLE PRECISION
)
RETURNS DOUBLE PRECISION
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT 6371.0 * 2.0 * ASIN(
    SQRT(
      POWER(SIN(RADIANS(lat2 - lat1) / 2.0), 2) +
      COS(RADIANS(lat1)) * COS(RADIANS(lat2)) *
      POWER(SIN(RADIANS(lng2 - lng1) / 2.0), 2)
    )
  );
$$;

-- ----------------------------------------------------------------------------
-- 6. PREVENT PRIVILEGE ESCALATION (NO auto-verification for associations/vets)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.prevent_profile_privilege_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN
    IF NEW.is_admin IS DISTINCT FROM OLD.is_admin THEN
      NEW.is_admin := OLD.is_admin;
    END IF;
    -- Citizens may activate volunteering flag (via onboarding), never become admin/responder arbitrarily
    IF OLD.role = 'citizen' AND NEW.role = 'responder' THEN
      NEW.role := OLD.role;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.prevent_volunteer_vet_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW.is_veterinarian = TRUE THEN
        NEW.vet_verification_status := 'pending';
      ELSE
        NEW.vet_verification_status := 'none';
      END IF;
    ELSIF TG_OP = 'UPDATE' THEN
      IF NEW.vet_verification_status = 'verified' AND OLD.vet_verification_status IS DISTINCT FROM 'verified' THEN
        NEW.vet_verification_status := 'pending';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_volunteer_vet_escalation ON public.volunteer_profiles;
CREATE TRIGGER trg_prevent_volunteer_vet_escalation
  BEFORE INSERT OR UPDATE ON public.volunteer_profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_volunteer_vet_escalation();

CREATE OR REPLACE FUNCTION public.prevent_responder_self_approval()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN
    IF TG_OP = 'INSERT' THEN
      NEW.verification_status := 'pending';
    ELSIF TG_OP = 'UPDATE' AND NEW.verification_status IS DISTINCT FROM OLD.verification_status THEN
      NEW.verification_status := OLD.verification_status;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_responder_self_approval ON public.responder_profiles;
CREATE TRIGGER trg_prevent_responder_self_approval
  BEFORE INSERT OR UPDATE ON public.responder_profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_responder_self_approval();

-- ----------------------------------------------------------------------------
-- 7. FIX handle_new_auth_user (3 roles; associations ALWAYS start pending)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_meta JSONB := COALESCE(NEW.raw_user_meta_data, '{}'::JSONB);
  v_intended TEXT := COALESCE(v_meta->>'account_type', v_meta->>'intended_usage', v_meta->>'role', 'citizen');
  v_is_assoc BOOLEAN := (v_intended = 'association' OR v_meta->>'responder_type' = 'association');
  v_is_legacy_vet BOOLEAN := (v_intended = 'veterinarian' OR v_meta->>'is_veterinarian' = 'true');
  v_is_vol BOOLEAN := (v_intended = 'volunteer' OR v_is_legacy_vet);
  v_role TEXT := CASE
    WHEN v_is_assoc THEN 'responder'
    WHEN v_is_vol THEN 'volunteer'
    ELSE 'citizen'
  END;
  v_full_name TEXT := COALESCE(NULLIF(TRIM(v_meta->>'full_name'), ''), NULLIF(TRIM(v_meta->>'org_name'), ''), SPLIT_PART(COALESCE(NEW.email, ''), '@', 1), 'مستخدم');
  v_gov TEXT := COALESCE(NULLIF(v_meta->>'governorate', ''), 'damascus');
  v_city TEXT := COALESCE(NULLIF(v_meta->>'city', ''), 'دمشق');
BEGIN
  INSERT INTO public.profiles (
    id, role, volunteer_enabled, full_name, email, phone, governorate, city, neighborhood, language_preference
  )
  VALUES (
    NEW.id,
    v_role,
    v_is_vol,
    v_full_name,
    NEW.email,
    COALESCE(v_meta->>'phone', NEW.phone, ''),
    v_gov,
    v_city,
    COALESCE(v_meta->>'neighborhood', ''),
    'ar'
  )
  ON CONFLICT (id) DO UPDATE SET
    email = COALESCE(public.profiles.email, EXCLUDED.email),
    phone = COALESCE(NULLIF(public.profiles.phone, ''), EXCLUDED.phone);

  IF v_is_assoc THEN
    INSERT INTO public.responder_profiles (
      user_id, responder_type, verification_status, name, title, description,
      responsible_contact_person, email, phone, governorates_served, cities_served,
      services_offered, registration_number, availability
    )
    VALUES (
      NEW.id,
      'association',
      'pending', -- Administrative approval ALWAYS required
      COALESCE(NULLIF(TRIM(v_meta->>'org_name'), ''), v_full_name),
      'جمعية حماية الحيوان',
      COALESCE(v_meta->>'description', ''),
      COALESCE(v_meta->>'contact_person', v_full_name),
      COALESCE(NEW.email, ''),
      COALESCE(v_meta->>'phone', ''),
      ARRAY[v_gov],
      ARRAY[v_city],
      COALESCE(ARRAY(SELECT jsonb_array_elements_text(v_meta->'services_offered')), ARRAY['rescue']::TEXT[]),
      NULLIF(TRIM(v_meta->>'registration_number'), ''),
      'available'
    )
    ON CONFLICT (user_id) DO NOTHING;
  ELSIF v_is_vol THEN
    INSERT INTO public.volunteer_profiles (
      user_id, full_name, phone, email, governorate, city, neighborhood,
      lat, lng, coverage_radius_km, roles, is_veterinarian, vet_verification_status,
      has_vehicle, vehicle_type, availability, is_available, verification_status
    )
    VALUES (
      NEW.id,
      v_full_name,
      COALESCE(v_meta->>'phone', ''),
      NEW.email,
      v_gov,
      v_city,
      COALESCE(v_meta->>'neighborhood', ''),
      NULLIF(v_meta->>'lat', '')::DOUBLE PRECISION,
      NULLIF(v_meta->>'lng', '')::DOUBLE PRECISION,
      COALESCE(NULLIF(v_meta->>'coverage_radius_km', '')::NUMERIC, 1.0),
      COALESCE(ARRAY(SELECT jsonb_array_elements_text(v_meta->'selected_roles')), ARRAY['first_aid']::TEXT[]),
      v_is_legacy_vet,
      CASE WHEN v_is_legacy_vet THEN 'pending' ELSE 'none' END,
      COALESCE((v_meta->>'has_vehicle')::BOOLEAN, FALSE),
      NULLIF(TRIM(v_meta->>'vehicle_type'), ''),
      COALESCE(v_meta->>'availability', 'available'),
      TRUE,
      'active'
    )
    ON CONFLICT (user_id) DO NOTHING;
  END IF;

  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 8. ATOMIC CASE ACCEPTANCE (Approved Associations ONLY — prevents race conditions)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.accept_report_responsibility(
  p_report_id UUID,
  p_notes TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_resp RECORD;
  v_report RECORD;
  v_updated_count INT;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('success', FALSE, 'message', 'Authentication required');
  END IF;

  SELECT * INTO v_resp
  FROM public.responder_profiles
  WHERE user_id = v_uid
    AND responder_type = 'association'
    AND verification_status = 'verified'
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', FALSE, 'message', 'Only approved associations may formally accept case responsibility');
  END IF;

  SELECT * INTO v_report FROM public.reports WHERE id = p_report_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', FALSE, 'message', 'Report not found');
  END IF;

  IF v_report.is_assigned = TRUE AND v_report.lead_responder_id IS NOT NULL THEN
    RETURN jsonb_build_object('success', FALSE, 'message', 'Case already accepted by another association');
  END IF;

  UPDATE public.reports
  SET is_assigned = TRUE,
      lead_responder_id = v_resp.id,
      lead_accepted_at = NOW(),
      status = 'responsibility_accepted',
      updated_at = NOW()
  WHERE id = p_report_id
    AND (is_assigned = FALSE OR lead_responder_id IS NULL);

  GET DIAGNOSTICS v_updated_count = ROW_COUNT;
  IF v_updated_count = 0 THEN
    RETURN jsonb_build_object('success', FALSE, 'message', 'Case already accepted by another association');
  END IF;

  INSERT INTO public.report_responsibilities (report_id, responder_id, is_active)
  VALUES (p_report_id, v_resp.id, TRUE);

  INSERT INTO public.report_status_history (report_id, previous_status, new_status, actor_id, explanation)
  VALUES (
    p_report_id,
    v_report.status,
    'responsibility_accepted',
    v_uid,
    COALESCE(NULLIF(TRIM(p_notes), ''), 'تم استلام الحالة من قبل ' || v_resp.name)
  );

  INSERT INTO public.report_updates (
    report_id, author_id, author_responder_id, author_role, author_name,
    update_type, title, content, is_public
  )
  VALUES (
    p_report_id,
    v_uid,
    v_resp.id,
    'association',
    v_resp.name,
    'status_change',
    'استلام الحالة',
    COALESCE(NULLIF(TRIM(p_notes), ''), 'قامت ' || v_resp.name || ' باستلام الحالة وبدء المتابعة.'),
    TRUE
  );

  INSERT INTO public.notifications (
    user_id, type, title_ar, title_fr, body_ar, body_fr, related_report_id, is_read
  )
  VALUES (
    v_report.reporter_id,
    'responsibility_accepted',
    'تم استلام بلاغك',
    'Votre signalement a été pris en charge',
    'قامت ' || v_resp.name || ' باستلام بلاغك رقم ' || v_report.reference_number || ' وبدأت المتابعة.',
    v_resp.name || ' a pris en charge votre signalement ' || v_report.reference_number,
    p_report_id,
    FALSE
  );

  RETURN jsonb_build_object('success', TRUE, 'lead_responder_id', v_resp.id);
END;
$$;

-- ----------------------------------------------------------------------------
-- 9. GEOGRAPHICAL NOTIFICATIONS RPC (1 km volunteers + same-city approved associations)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.notify_report_geographical_targets(p_report_id UUID)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_report RECORD;
  v_hour_syria INT := EXTRACT(HOUR FROM (NOW() AT TIME ZONE 'Asia/Damascus'))::INT;
  v_is_night BOOLEAN := (v_hour_syria >= 22 OR v_hour_syria < 7);
  v_sent INT := 0;
  v_vol RECORD;
  v_assoc RECORD;
BEGIN
  SELECT * INTO v_report FROM public.reports WHERE id = p_report_id;
  IF NOT FOUND THEN
    RETURN 0;
  END IF;

  -- Notify available volunteers within their radius (default 1 km)
  FOR v_vol IN
    SELECT vp.user_id, vp.coverage_radius_km
    FROM public.volunteer_profiles vp
    WHERE vp.user_id <> v_report.reporter_id
      AND COALESCE(vp.is_available, TRUE) = TRUE
      AND vp.availability <> 'busy'
      AND (NOT v_is_night OR COALESCE(vp.nighttime_contact_allowed, FALSE) = TRUE)
      AND vp.lat IS NOT NULL AND vp.lng IS NOT NULL
      AND v_report.lat IS NOT NULL AND v_report.lng IS NOT NULL
      AND public.haversine_distance_km(v_report.lat, v_report.lng, vp.lat, vp.lng)
          <= COALESCE(vp.coverage_radius_km, 1.0)
  LOOP
    INSERT INTO public.notifications (
      user_id, type, title_ar, title_fr, body_ar, body_fr, related_report_id, is_read
    )
    VALUES (
      v_vol.user_id,
      'urgent_report_nearby',
      'بلاغ قريب من موقعك (' || v_report.reference_number || ')',
      'Signalement à proximité (' || v_report.reference_number || ')',
      'تم الإبلاغ عن حالة في نطاق 1 كم من موقعك المعتاد: ' || COALESCE(v_report.neighborhood, v_report.city),
      'Un cas a été signalé à moins de 1 km de votre zone.',
      p_report_id,
      FALSE
    );
    v_sent := v_sent + 1;
  END LOOP;

  -- Notify all approved associations registered in the same city / governorate
  FOR v_assoc IN
    SELECT rp.user_id
    FROM public.responder_profiles rp
    WHERE rp.responder_type = 'association'
      AND rp.verification_status = 'verified'
      AND rp.user_id <> v_report.reporter_id
      AND (
        v_report.governorate = ANY(rp.governorates_served)
        OR v_report.city = ANY(rp.cities_served)
      )
  LOOP
    INSERT INTO public.notifications (
      user_id, type, title_ar, title_fr, body_ar, body_fr, related_report_id, is_read
    )
    VALUES (
      v_assoc.user_id,
      'urgent_report_nearby',
      'بلاغ جديد في مدينتك (' || v_report.reference_number || ')',
      'Nouveau signalement dans votre ville (' || v_report.reference_number || ')',
      'موقع الحيوان: ' || COALESCE(v_report.city, '') || ' - ' || COALESCE(v_report.neighborhood, ''),
      'Emplacement: ' || COALESCE(v_report.city, ''),
      p_report_id,
      FALSE
    );
    v_sent := v_sent + 1;
  END LOOP;

  RETURN v_sent;
END;
$$;

-- ----------------------------------------------------------------------------
-- 10. AUTOMATIC 30-DAY ARCHIVING FOR GREEN (RESOLVED) CASES ONLY
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_report_resolved_timestamp()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.status IN ('resolved', 'closed') AND OLD.status NOT IN ('resolved', 'closed') THEN
    NEW.resolved_at := COALESCE(NEW.resolved_at, NOW());
  ELSIF NEW.status NOT IN ('resolved', 'closed') THEN
    NEW.resolved_at := NULL;
    NEW.archived_at := NULL;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_set_report_resolved_timestamp ON public.reports;
CREATE TRIGGER trg_set_report_resolved_timestamp
  BEFORE UPDATE ON public.reports
  FOR EACH ROW EXECUTE FUNCTION public.set_report_resolved_timestamp();

CREATE OR REPLACE FUNCTION public.archive_expired_resolved_reports()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count INT;
BEGIN
  UPDATE public.reports
  SET archived_at = NOW()
  WHERE status IN ('resolved', 'closed')
    AND resolved_at IS NOT NULL
    AND resolved_at < (NOW() - INTERVAL '30 days')
    AND archived_at IS NULL;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

-- ----------------------------------------------------------------------------
-- 11. ROW LEVEL SECURITY POLICIES
-- ----------------------------------------------------------------------------
-- surrender_requests: private to owner, same-city approved associations, and admins
DROP POLICY IF EXISTS "Surrender owner or city association view" ON public.surrender_requests;
CREATE POLICY "Surrender owner or city association view"
  ON public.surrender_requests FOR SELECT
  USING (
    auth.uid() = user_id
    OR public.is_admin(auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.responder_profiles rp
      WHERE rp.user_id = auth.uid()
        AND rp.responder_type = 'association'
        AND rp.verification_status = 'verified'
        AND (
          surrender_requests.governorate = ANY(rp.governorates_served)
          OR surrender_requests.city = ANY(rp.cities_served)
        )
    )
  );

DROP POLICY IF EXISTS "Authenticated users insert own surrender request" ON public.surrender_requests;
CREATE POLICY "Authenticated users insert own surrender request"
  ON public.surrender_requests FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Approved city association or admin update surrender" ON public.surrender_requests;
CREATE POLICY "Approved city association or admin update surrender"
  ON public.surrender_requests FOR UPDATE
  USING (
    public.is_admin(auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.responder_profiles rp
      WHERE rp.user_id = auth.uid()
        AND rp.responder_type = 'association'
        AND rp.verification_status = 'verified'
        AND (
          surrender_requests.governorate = ANY(rp.governorates_served)
          OR surrender_requests.city = ANY(rp.cities_served)
        )
    )
  );

-- report_updates: volunteers & approved associations & report owner & admin
DROP POLICY IF EXISTS "Authorized users insert report updates" ON public.report_updates;
CREATE POLICY "Authorized users insert report updates"
  ON public.report_updates FOR INSERT
  WITH CHECK (
    auth.uid() = author_id
    AND (
      public.can_access_operations_room(auth.uid())
      OR public.is_report_owner(report_id, auth.uid())
    )
  );

DROP POLICY IF EXISTS "Report updates authorized view" ON public.report_updates;
CREATE POLICY "Report updates authorized view"
  ON public.report_updates FOR SELECT
  USING (
    public.can_access_operations_room(auth.uid())
    OR public.is_report_owner(report_id, auth.uid())
  );

COMMIT;

-- ============================================================================
-- VERIFICATION QUERIES (run separately after migration):
-- ============================================================================
-- SELECT column_name, data_type FROM information_schema.columns
--   WHERE table_name = 'volunteer_profiles' ORDER BY column_name;
-- SELECT column_name, data_type FROM information_schema.columns
--   WHERE table_name = 'reports' AND column_name IN ('resolved_at', 'archived_at', 'animal_outcomes');
-- SELECT to_regclass('public.surrender_requests');
-- SELECT public.archive_expired_resolved_reports();
--
-- ============================================================================
-- ROLLBACK INSTRUCTIONS (manual only — preserves data):
-- ============================================================================
-- DROP TRIGGER IF EXISTS trg_prevent_volunteer_vet_escalation ON public.volunteer_profiles;
-- DROP TRIGGER IF EXISTS trg_prevent_responder_self_approval ON public.responder_profiles;
-- DROP TRIGGER IF EXISTS trg_set_report_resolved_timestamp ON public.reports;
-- DROP FUNCTION IF EXISTS public.archive_expired_resolved_reports();
-- DROP FUNCTION IF EXISTS public.notify_report_geographical_targets(UUID);
-- DROP POLICY IF EXISTS "Surrender owner or city association view" ON public.surrender_requests;
-- DROP POLICY IF EXISTS "Authenticated users insert own surrender request" ON public.surrender_requests;
-- DROP POLICY IF EXISTS "Approved city association or admin update surrender" ON public.surrender_requests;
