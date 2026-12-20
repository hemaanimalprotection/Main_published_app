-- Copy kept in supabase/migrations/ for standard Supabase CLI workflows.
-- See src/db/migrations/20261220020000_hima_architecture_refactor.sql for complete migration,
-- verification queries, and rollback instructions.
-- Identical content included below for direct execution.

BEGIN;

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

ALTER TABLE public.reports
  ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS animal_outcomes JSONB NOT NULL DEFAULT '[]'::JSONB;

UPDATE public.reports
SET resolved_at = COALESCE(resolved_at, updated_at, created_at)
WHERE status IN ('resolved', 'closed') AND resolved_at IS NULL;

ALTER TABLE public.report_updates
  ADD COLUMN IF NOT EXISTS author_role TEXT,
  ADD COLUMN IF NOT EXISTS author_volunteer_id UUID,
  ADD COLUMN IF NOT EXISTS author_responder_id UUID,
  ADD COLUMN IF NOT EXISTS author_name TEXT,
  ADD COLUMN IF NOT EXISTS update_type TEXT DEFAULT 'comment';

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

ALTER TABLE public.surrender_requests ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_admin(uid UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = uid AND COALESCE(p.is_admin, FALSE) = TRUE)
    OR EXISTS (SELECT 1 FROM public.admin_users a WHERE a.user_id = uid),
    FALSE
  );
$$;

CREATE OR REPLACE FUNCTION public.is_approved_association(uid UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(
    EXISTS (
      SELECT 1 FROM public.responder_profiles rp
      WHERE rp.user_id = uid AND rp.responder_type = 'association' AND rp.verification_status = 'verified'
    ),
    FALSE
  );
$$;

CREATE OR REPLACE FUNCTION public.is_active_volunteer(uid UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(
    EXISTS (SELECT 1 FROM public.volunteer_profiles vp WHERE vp.user_id = uid)
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = uid AND (p.role = 'volunteer' OR COALESCE(p.volunteer_enabled, FALSE) = TRUE)),
    FALSE
  );
$$;

CREATE OR REPLACE FUNCTION public.can_access_operations_room(uid UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.is_admin(uid) OR public.is_approved_association(uid) OR public.is_active_volunteer(uid);
$$;

CREATE OR REPLACE FUNCTION public.haversine_distance_km(
  lat1 DOUBLE PRECISION, lng1 DOUBLE PRECISION, lat2 DOUBLE PRECISION, lng2 DOUBLE PRECISION
)
RETURNS DOUBLE PRECISION LANGUAGE sql IMMUTABLE AS $$
  SELECT 6371.0 * 2.0 * ASIN(SQRT(
    POWER(SIN(RADIANS(lat2 - lat1) / 2.0), 2) +
    COS(RADIANS(lat1)) * COS(RADIANS(lat2)) * POWER(SIN(RADIANS(lng2 - lng1) / 2.0), 2)
  ));
$$;

CREATE OR REPLACE FUNCTION public.archive_expired_resolved_reports()
RETURNS INTEGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_count INT;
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

COMMIT;
