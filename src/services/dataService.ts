import { 
  AnimalReport, 
  ProblemCategory,
  AdoptionListing, 
  AdoptionApplication, 
  AppNotification, 
  UserProfile, 
  ResponderProfile, 
  ResponderDocument,
  ReportStatus, 
  ReportTimelineEvent, 
  ReportUpdate, 
  ReportUpdateType,
  ReportPrivateNote, 
  ReportCollaborator, 
  CollaborationRole, 
  ReportPrivateDetails, 
  PublicAssociationProfile,
  VolunteerProfile, 
  VolunteerDispatchRequest, 
  VolunteerRole,
  VetCapability,
  VerificationStatus,
  AnimalOutcome,
  SurrenderRequest,
  SurrenderStatus
} from '../types';
import { supabase, isSupabaseConfigured } from './supabase';
import { haversineDistanceKm, isReportArchived } from '../utils/operationsRoom';

// Explicitly identified demonstration IDs filtered out for clean production state
const DEMO_REPORT_IDS = new Set([
  'rep_dam_01', 'rep_alp_01', 'rep_hms_01', 'rep_ltk_01', 'rep_dam_02', 'rep_dam_03'
]);
const DEMO_ADOPTION_IDS = new Set([
  'adopt_01', 'adopt_02', 'adopt_03', 'adopt_04', 'adopt_05', 'adopt_06'
]);
const DEMO_RESPONDER_IDS = new Set([
  'resp_assoc_01', 'resp_vet_01', 'resp_assoc_02'
]);
const DEMO_VOLUNTEER_IDS = new Set([
  'vol_01', 'vol_02', 'vol_03', 'vol_04'
]);
const DEMO_DISPATCH_IDS = new Set([
  'disp_01', 'disp_02', 'disp_03'
]);
const DEMO_NOTIFICATION_IDS = new Set([
  'notif_01', 'notif_02', 'notif_03'
]);

class DataService {
  private reports: AnimalReport[] = [];
  private adoptions: AdoptionListing[] = [];
  private applications: AdoptionApplication[] = [];
  private notifications: AppNotification[] = [];
  private responders: ResponderProfile[] = [];
  private volunteers: VolunteerProfile[] = [];
  private dispatches: VolunteerDispatchRequest[] = [];
  private surrenderRequests: SurrenderRequest[] = [];
  private privateDetails: Map<string, ReportPrivateDetails> = new Map();
  private subscribers: (() => void)[] = [];

  constructor() {
    this.initLocalStore();
    // Proactively sync from Supabase on initialization
    this.refreshAllFromSupabase();
  }

  private initLocalStore() {
    // 1. Reports
    const savedReports = localStorage.getItem('hema_reports') || localStorage.getItem('mawa_reports');
    if (savedReports) {
      try {
        const parsed: AnimalReport[] = JSON.parse(savedReports);
        this.reports = parsed.filter(r => !DEMO_REPORT_IDS.has(r.id) && !r.referenceNumber?.startsWith('MAWA-2026-'));
      } catch (e) {
        this.reports = [];
      }
    } else {
      this.reports = [];
    }

    // 2. Adoptions
    const savedAdoptions = localStorage.getItem('hema_adoptions') || localStorage.getItem('mawa_adoptions');
    if (savedAdoptions) {
      try {
        const parsed: AdoptionListing[] = JSON.parse(savedAdoptions);
        this.adoptions = parsed.filter(a => !DEMO_ADOPTION_IDS.has(a.id));
      } catch (e) {
        this.adoptions = [];
      }
    } else {
      this.adoptions = [];
    }

    // 3. Applications
    const savedApplications = localStorage.getItem('hema_applications') || localStorage.getItem('mawa_applications');
    if (savedApplications) {
      try {
        this.applications = JSON.parse(savedApplications);
      } catch (e) {
        this.applications = [];
      }
    } else {
      this.applications = [];
    }

    // 4. Notifications
    const savedNotifications = localStorage.getItem('hema_notifications') || localStorage.getItem('mawa_notifications');
    if (savedNotifications) {
      try {
        const parsed: AppNotification[] = JSON.parse(savedNotifications);
        this.notifications = parsed.filter(n => !DEMO_NOTIFICATION_IDS.has(n.id));
      } catch (e) {
        this.notifications = [];
      }
    } else {
      this.notifications = [];
    }

    // 5. Responders
    const savedResponders = localStorage.getItem('hema_responders') || localStorage.getItem('mawa_responders');
    if (savedResponders) {
      try {
        const parsed: ResponderProfile[] = JSON.parse(savedResponders);
        this.responders = parsed.filter(r => !DEMO_RESPONDER_IDS.has(r.id));
      } catch (e) {
        this.responders = [];
      }
    } else {
      this.responders = [];
    }

    // 6. Volunteers
    const savedVolunteers = localStorage.getItem('hema_volunteers') || localStorage.getItem('mawa_volunteers');
    if (savedVolunteers) {
      try {
        const parsed: VolunteerProfile[] = JSON.parse(savedVolunteers);
        this.volunteers = parsed.filter(v => !DEMO_VOLUNTEER_IDS.has(v.id));
      } catch (e) {
        this.volunteers = [];
      }
    } else {
      this.volunteers = [];
    }

    // 7. Dispatches
    const savedDispatches = localStorage.getItem('hema_dispatches') || localStorage.getItem('mawa_dispatches');
    if (savedDispatches) {
      try {
        const parsed: VolunteerDispatchRequest[] = JSON.parse(savedDispatches);
        this.dispatches = parsed.filter(d => !DEMO_DISPATCH_IDS.has(d.id));
      } catch (e) {
        this.dispatches = [];
      }
    } else {
      this.dispatches = [];
    }

    // 8. Surrender Requests
    const savedSurrenders = localStorage.getItem('hema_surrender_requests');
    if (savedSurrenders) {
      try {
        this.surrenderRequests = JSON.parse(savedSurrenders);
      } catch (e) {
        this.surrenderRequests = [];
      }
    } else {
      this.surrenderRequests = [];
    }
  }

  private saveState() {
    try {
      localStorage.setItem('hema_reports', JSON.stringify(this.reports));
      localStorage.setItem('hema_adoptions', JSON.stringify(this.adoptions));
      localStorage.setItem('hema_applications', JSON.stringify(this.applications));
      localStorage.setItem('hema_notifications', JSON.stringify(this.notifications));
      localStorage.setItem('hema_responders', JSON.stringify(this.responders));
      localStorage.setItem('hema_volunteers', JSON.stringify(this.volunteers));
      localStorage.setItem('hema_dispatches', JSON.stringify(this.dispatches));
      localStorage.setItem('hema_surrender_requests', JSON.stringify(this.surrenderRequests));
    } catch (e) {
      // Ignore quota errors in private browsing
    }
    this.notifySubscribers();
  }

  public subscribe(callback: () => void) {
    this.subscribers.push(callback);
    return () => {
      this.subscribers = this.subscribers.filter(cb => cb !== callback);
    };
  }

  private notifySubscribers() {
    this.subscribers.forEach(cb => {
      try {
        cb();
      } catch (err) {
        console.error('Subscriber callback error:', err);
      }
    });
  }

  /**
   * Refreshes all primary data sets asynchronously from Supabase.
   */
  public async refreshAllFromSupabase(): Promise<void> {
    if (!isSupabaseConfigured || !supabase) return;
    try {
      await Promise.allSettled([
        this.getAdoptions(),
        this.getReports(),
        this.getResponders(),
        this.getVolunteers(),
        this.getSurrenderRequests()
      ]);
    } catch (err) {
      console.warn('Initial Supabase sync completed with partial data:', err);
    }
  }

  // ====================================================================
  // ADOPTION & SURRENDER SYSTEM (Fixes Cross-Browser & Guest Persistence)
  // ====================================================================

  public async getAdoptions(): Promise<AdoptionListing[]> {
    if (isSupabaseConfigured && supabase) {
      try {
        const { data, error } = await supabase
          .from('adoption_listings')
          .select('*')
          .order('created_at', { ascending: false });

        if (!error && data) {
          const mapped: AdoptionListing[] = data.map((row: any) => ({
            id: row.id,
            publisherId: row.publisher_id,
            publisherName: row.publisher_name || 'ناشر الإعلان',
            publisherRole: row.publisher_role || 'citizen',
            name: row.name,
            animalType: row.animal_type,
            breed: row.breed,
            sex: row.sex || 'unknown',
            ageGroup: row.age_group || 'young',
            estimatedAge: row.estimated_age,
            size: row.size || 'medium',
            healthCondition: row.health_condition,
            isVaccinated: Boolean(row.is_vaccinated),
            isNeutered: Boolean(row.is_neutered),
            specialNeeds: row.special_needs,
            isUrgent: Boolean(row.is_urgent),
            personality: Array.isArray(row.personality) ? row.personality : [],
            description: row.description,
            goodWithChildren: Boolean(row.good_with_children),
            goodWithCats: Boolean(row.good_with_cats),
            goodWithDogs: Boolean(row.good_with_dogs),
            governorate: row.governorate,
            city: row.city,
            photos: Array.isArray(row.photos) ? row.photos : (row.photo_url ? [row.photo_url] : []),
            videoUrl: row.video_url,
            status: row.status,
            applicationsCount: row.applications_count || 0,
            listingType: row.listing_type || 'adoption',
            surrenderReason: row.surrender_reason,
            contactPhone: row.contact_phone,
            publishedAt: row.published_at || row.created_at,
            createdAt: row.created_at,
            updatedAt: row.updated_at
          }));

          this.adoptions = mapped;
          this.saveState();
          return mapped;
        }
      } catch (err) {
        console.warn('Supabase getAdoptions failed, using cached state:', err);
      }
    }

    return [...this.adoptions];
  }

  public async getAdoptionById(id: string): Promise<AdoptionListing | null> {
    if (isSupabaseConfigured && supabase) {
      try {
        const { data, error } = await supabase
          .from('adoption_listings')
          .select('*')
          .eq('id', id)
          .single();

        if (!error && data) {
          return {
            id: data.id,
            publisherId: data.publisher_id,
            publisherName: data.publisher_name || 'ناشر الإعلان',
            publisherRole: data.publisher_role || 'citizen',
            name: data.name,
            animalType: data.animal_type,
            breed: data.breed,
            sex: data.sex || 'unknown',
            ageGroup: data.age_group || 'young',
            estimatedAge: data.estimated_age,
            size: data.size || 'medium',
            healthCondition: data.health_condition,
            isVaccinated: Boolean(data.is_vaccinated),
            isNeutered: Boolean(data.is_neutered),
            specialNeeds: data.special_needs,
            isUrgent: Boolean(data.is_urgent),
            personality: Array.isArray(data.personality) ? data.personality : [],
            description: data.description,
            goodWithChildren: Boolean(data.good_with_children),
            goodWithCats: Boolean(data.good_with_cats),
            goodWithDogs: Boolean(data.good_with_dogs),
            governorate: data.governorate,
            city: data.city,
            photos: Array.isArray(data.photos) ? data.photos : [],
            videoUrl: data.video_url,
            status: data.status,
            applicationsCount: data.applications_count || 0,
            listingType: data.listing_type || 'adoption',
            surrenderReason: data.surrender_reason,
            contactPhone: data.contact_phone,
            publishedAt: data.published_at || data.created_at,
            createdAt: data.created_at,
            updatedAt: data.updated_at
          };
        }
      } catch (err) {
        // Fall back to memory
      }
    }

    return this.adoptions.find(a => a.id === id) || null;
  }

  public async createAdoptionListing(
    listing: Omit<AdoptionListing, 'id' | 'createdAt' | 'updatedAt' | 'applicationsCount'>
  ): Promise<AdoptionListing> {
    const now = new Date().toISOString();

    if (isSupabaseConfigured && supabase) {
      try {
        const dbPayload: any = {
          publisher_id: listing.publisherId,
          name: listing.name,
          animal_type: listing.animalType,
          breed: listing.breed || null,
          sex: listing.sex || 'unknown',
          age_group: listing.ageGroup || 'young',
          estimated_age: listing.estimatedAge,
          size: listing.size || 'medium',
          health_condition: listing.healthCondition,
          is_vaccinated: listing.isVaccinated ?? false,
          is_neutered: listing.isNeutered ?? false,
          special_needs: listing.specialNeeds || null,
          is_urgent: listing.isUrgent ?? false,
          personality: listing.personality || [],
          description: listing.description,
          good_with_children: listing.goodWithChildren ?? true,
          good_with_cats: listing.goodWithCats ?? true,
          good_with_dogs: listing.goodWithDogs ?? true,
          governorate: listing.governorate,
          city: listing.city,
          photos: listing.photos || [],
          video_url: listing.videoUrl || null,
          status: listing.status || 'published',
          applications_count: 0,
          listing_type: listing.listingType || 'adoption',
          surrender_reason: listing.surrenderReason || null,
          contact_phone: listing.contactPhone || null,
          published_at: listing.publishedAt || now
        };

        const { data, error } = await supabase
          .from('adoption_listings')
          .insert(dbPayload)
          .select()
          .single();

        if (!error && data) {
          const createdListing: AdoptionListing = {
            ...listing,
            id: data.id,
            applicationsCount: 0,
            createdAt: data.created_at || now,
            updatedAt: data.updated_at || now
          };

          this.adoptions.unshift(createdListing);
          this.saveState();
          return createdListing;
        } else if (error) {
          console.error('Supabase createAdoptionListing error:', error);
        }
      } catch (err) {
        console.error('Failed to create adoption in Supabase:', err);
      }
    }

    // Local fallback
    const newId = `ad_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const newListing: AdoptionListing = {
      ...listing,
      id: newId,
      applicationsCount: 0,
      createdAt: now,
      updatedAt: now
    };

    this.adoptions.unshift(newListing);
    this.saveState();
    return newListing;
  }

  public async deleteAdoptionListing(id: string): Promise<boolean> {
    if (isSupabaseConfigured && supabase) {
      try {
        const { error } = await supabase.from('adoption_listings').delete().eq('id', id);
        if (error) console.error('Error deleting adoption listing:', error);
      } catch (e) {}
    }
    this.adoptions = this.adoptions.filter(a => a.id !== id);
    this.saveState();
    return true;
  }

  public async applyForAdoption(
    application: Omit<AdoptionApplication, 'id' | 'submittedAt' | 'updatedAt' | 'status'>
  ): Promise<AdoptionApplication> {
    const now = new Date().toISOString();

    if (isSupabaseConfigured && supabase) {
      try {
        const { data, error } = await supabase
          .from('adoption_applications')
          .insert({
            listing_id: application.listingId,
            applicant_id: application.applicantId,
            housing_type: application.housingType,
            has_other_pets: application.hasOtherPets,
            previous_pet_experience: application.previousPetExperience,
            motivation: application.motivation,
            status: 'pending'
          })
          .select()
          .single();

        if (!error && data) {
          const newApp: AdoptionApplication = {
            ...application,
            id: data.id,
            status: 'pending',
            submittedAt: data.submitted_at || now,
            updatedAt: data.updated_at || now
          };

          this.applications.unshift(newApp);

          // Increment listing applications count
          const listing = this.adoptions.find(a => a.id === application.listingId);
          if (listing) {
            listing.applicationsCount = (listing.applicationsCount || 0) + 1;
            await supabase
              .from('adoption_listings')
              .update({ applications_count: listing.applicationsCount })
              .eq('id', listing.id);

            // Notify publisher
            await this.addNotification({
              userId: listing.publisherId,
              type: 'adoption_application_received',
              titleAr: '🐾 طلب تبني جديد على إعلانك',
              titleFr: '🐾 Nouvelle demande d’adoption pour votre annonce',
              bodyAr: `تلقيت طلب تبني من ${application.applicantName} للحيوان "${listing.name}".`,
              bodyFr: `Nouvelle demande d’adoption de ${application.applicantName} pour "${listing.name}".`,
              relatedAdoptionId: listing.id
            });
          }

          this.saveState();
          return newApp;
        }
      } catch (err) {
        console.error('Supabase applyForAdoption error:', err);
      }
    }

    const newId = `app_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const newApp: AdoptionApplication = {
      ...application,
      id: newId,
      status: 'pending',
      submittedAt: now,
      updatedAt: now
    };

    this.applications.unshift(newApp);
    const listing = this.adoptions.find(a => a.id === application.listingId);
    if (listing) {
      listing.applicationsCount = (listing.applicationsCount || 0) + 1;
      this.addNotification({
        userId: listing.publisherId,
        type: 'adoption_application_received',
        titleAr: '🐾 طلب تبني جديد على إعلانك',
        titleFr: '🐾 Nouvelle demande d’adoption pour votre annonce',
        bodyAr: `تلقيت طلب تبني من ${application.applicantName} للحيوان "${listing.name}".`,
        bodyFr: `Nouvelle demande d’adoption de ${application.applicantName} pour "${listing.name}".`,
        relatedAdoptionId: listing.id
      });
    }

    this.saveState();
    return newApp;
  }

  public async getApplicationsForUser(userId: string): Promise<AdoptionApplication[]> {
    if (isSupabaseConfigured && supabase) {
      try {
        const { data, error } = await supabase
          .from('adoption_applications')
          .select('*, listing:adoption_listings(name, photos, publisher_id)')
          .or(`applicant_id.eq.${userId}`);

        if (!error && data) {
          const mapped: AdoptionApplication[] = data.map((row: any) => ({
            id: row.id,
            listingId: row.listing_id,
            listingName: row.listing?.name || 'حيوان معروض للتبني',
            listingPhoto: row.listing?.photos?.[0] || '',
            applicantId: row.applicant_id,
            applicantName: row.applicant_name || 'مقدم الطلب',
            applicantPhone: row.applicant_phone || '',
            applicantCity: row.applicant_city || '',
            housingType: row.housing_type,
            hasOtherPets: row.has_other_pets,
            previousPetExperience: row.previous_pet_experience,
            motivation: row.motivation,
            status: row.status,
            publisherFeedback: row.publisher_feedback,
            publisherNotes: row.publisher_notes,
            submittedAt: row.submitted_at,
            updatedAt: row.updated_at
          }));
          return mapped;
        }
      } catch (err) {}
    }

    const mySubmissions = this.applications.filter(a => a.applicantId === userId);
    const myListingsIds = new Set(this.adoptions.filter(l => l.publisherId === userId).map(l => l.id));
    const receivedForMyListings = this.applications.filter(a => myListingsIds.has(a.listingId));
    return Array.from(new Set([...mySubmissions, ...receivedForMyListings]));
  }

  // ====================================================================
  // EMERGENCY REPORTING & OPERATIONS ROOM SYSTEM
  // ====================================================================

  private isAuthorizedForReport(
    report: Pick<AnimalReport, 'reporterId'>,
    user?: UserProfile | null,
    responderProfile?: ResponderProfile | null
  ): boolean {
    const isOwner = Boolean(user?.id && user.id === report.reporterId);
    const isApprovedAssoc = Boolean(
      responderProfile &&
      responderProfile.responderType === 'association' &&
      responderProfile.verificationStatus === 'verified'
    );
    const isActiveVol = Boolean(user?.role === 'volunteer' || this.volunteers.some(v => v.userId === user?.id));
    const isAdmin = Boolean(user?.isAdmin);
    return isOwner || isApprovedAssoc || isActiveVol || isAdmin;
  }

  private extractOneToOne<T = any>(val: any): T | null {
    if (!val) return null;
    if (Array.isArray(val)) return val.length > 0 ? val[0] : null;
    return typeof val === 'object' ? val : null;
  }

  private mapReportRow(row: any, existing?: AnimalReport): AnimalReport {
    const hasMedia = Array.isArray(row.media) && row.media.length > 0;
    const mediaList = hasMedia ? row.media.map((m: any) => ({
      id: m.id,
      url: m.media_url,
      type: m.media_type || 'image',
      caption: m.caption,
      createdAt: m.created_at
    })) : [];

    // Handle PostgREST 1-to-1 join as either object or array
    const det = this.extractOneToOne<any>(row.details);
    const reporterProf = this.extractOneToOne<any>(row.reporter);
    const leadResp = this.extractOneToOne<any>(row.lead_responder);

    const reporterPhoneFromDetails = det?.reporter_phone && String(det.reporter_phone).trim() ? String(det.reporter_phone).trim() : undefined;
    const reporterPhoneFromProfile = reporterProf?.phone && String(reporterProf.phone).trim() ? String(reporterProf.phone).trim() : undefined;
    const resolvedReporterPhone = reporterPhoneFromDetails || reporterPhoneFromProfile;

    // Strictly keep residential address separate from animal location (never substitute animal location!)
    const resolvedReporterAddress = det?.reporter_address && String(det.reporter_address).trim()
      ? String(det.reporter_address).trim()
      : undefined;

    const resolvedReporterName = reporterProf?.full_name && String(reporterProf.full_name).trim()
      ? String(reporterProf.full_name).trim()
      : undefined;

    if (det) {
      this.privateDetails.set(row.id, {
        reportId: row.id,
        reporterPhone: resolvedReporterPhone || '',
        reporterAddress: resolvedReporterAddress || '',
        exactLat: Number(det.exact_lat ?? row.approx_lat),
        exactLng: Number(det.exact_lng ?? row.approx_lng),
        privateNotes: det.private_notes || ''
      });
    }

    const latVal = Number(det?.exact_lat ?? row.approx_lat);
    const lngVal = Number(det?.exact_lng ?? row.approx_lng);

    return {
      id: row.id,
      referenceNumber: row.reference_number,
      reporterId: row.reporter_id,
      reporterName: resolvedReporterName,
      reporterContactName: resolvedReporterName,
      reporterContactPhone: resolvedReporterPhone,
      reporterAddress: resolvedReporterAddress,
      exactAddress: row.exact_address || undefined,
      landmark: row.landmark || undefined,
      accessNotes: row.access_notes || undefined,
      animalType: row.animal_type,
      animalCount: row.animal_count || 1,
      problemCategory: row.problem_category,
      severity: row.severity,
      description: row.description,
      governorate: row.governorate,
      city: row.city,
      neighborhood: row.neighborhood,
      lat: latVal,
      lng: lngVal,
      approxLat: Number(row.approx_lat),
      approxLng: Number(row.approx_lng),
      observedAt: row.observed_at || row.created_at,
      isAnimalStillThere: Boolean(row.is_animal_still_there),
      canReporterStayNearby: Boolean(row.can_reporter_stay_nearby),
      stayWithAnimal: Boolean(row.can_reporter_stay_nearby),
      preferredContactMethod: row.preferred_contact_method || 'phone',
      status: row.status,
      isAssigned: Boolean(row.is_assigned),
      leadResponderId: row.lead_responder_id || leadResp?.id || undefined,
      leadResponderName: leadResp?.name || existing?.leadResponderName || undefined,
      leadResponderType: leadResp?.responder_type || existing?.leadResponderType || undefined,
      leadResponderLogoUrl: leadResp?.logo_url || existing?.leadResponderLogoUrl || undefined,
      leadAcceptedAt: row.lead_accepted_at,
      assignedVolunteerId: row.assigned_volunteer_id,
      resolvedAt: row.resolved_at || undefined,
      archivedAt: row.archived_at || undefined,
      animalOutcomes: Array.isArray(row.animal_outcomes) ? row.animal_outcomes : undefined,
      media: mediaList,
      timeline: existing?.timeline,
      publicUpdates: existing?.publicUpdates,
      collaborators: existing?.collaborators,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }

  public async getReports(
    user?: UserProfile | null, 
    responderProfile?: ResponderProfile | null
  ): Promise<AnimalReport[]> {
    if (isSupabaseConfigured && supabase) {
      try {
        let data: any[] | null = null;
        let error: any = null;

        // Primary query with full relational joins for real reporter & lead responder info
        const primaryRes = await supabase
          .from('reports')
          .select(`
            *,
            media:report_media(*),
            details:report_private_details(*),
            reporter:profiles!reports_reporter_id_fkey(id, full_name, phone, governorate, city, neighborhood),
            lead_responder:responder_profiles!reports_lead_responder_id_fkey(id, name, responder_type, logo_url, verification_status)
          `)
          .order('created_at', { ascending: false });

        data = primaryRes.data;
        error = primaryRes.error;

        // Graceful fallback if FK constraint names differ in an existing DB
        if (error) {
          console.warn('Primary reports join failed, retrying base query:', error.message);
          const fallbackRes = await supabase
            .from('reports')
            .select(`
              *,
              media:report_media(*),
              details:report_private_details(*)
            `)
            .order('created_at', { ascending: false });
          data = fallbackRes.data;
          error = fallbackRes.error;
        }

        if (!error && data) {
          const existingMap = new Map(this.reports.map(r => [r.id, r]));
          const mapped: AnimalReport[] = data.map((row: any) => this.mapReportRow(row, existingMap.get(row.id)));

          // Enrich missing reporter names/phones or lead responder names in bulk if fallback query ran
          const missingReporterIds = Array.from(new Set(
            mapped.filter(r => !r.reporterContactName && r.reporterId).map(r => r.reporterId)
          ));
          if (missingReporterIds.length > 0) {
            const { data: profRows } = await supabase
              .from('profiles')
              .select('id, full_name, phone')
              .in('id', missingReporterIds);
            if (profRows && profRows.length > 0) {
              const pMap = new Map(profRows.map((p: any) => [p.id, p]));
              mapped.forEach(r => {
                const p = pMap.get(r.reporterId);
                if (p) {
                  if (!r.reporterName && p.full_name) r.reporterName = p.full_name;
                  if (!r.reporterContactName && p.full_name) r.reporterContactName = p.full_name;
                  if (!r.reporterContactPhone && p.phone && String(p.phone).trim()) {
                    r.reporterContactPhone = String(p.phone).trim();
                  }
                }
              });
            }
          }

          const missingLeadIds = Array.from(new Set(
            mapped.filter(r => r.leadResponderId && !r.leadResponderName).map(r => r.leadResponderId as string)
          ));
          if (missingLeadIds.length > 0) {
            const { data: respRows } = await supabase
              .from('responder_profiles')
              .select('id, name, responder_type, logo_url')
              .in('id', missingLeadIds);
            if (respRows && respRows.length > 0) {
              const rMap = new Map(respRows.map((rp: any) => [rp.id, rp]));
              mapped.forEach(r => {
                if (r.leadResponderId) {
                  const rp = rMap.get(r.leadResponderId);
                  if (rp) {
                    r.leadResponderName = rp.name;
                    r.leadResponderType = rp.responder_type;
                    r.leadResponderLogoUrl = rp.logo_url || undefined;
                  }
                }
              });
            }
          }

          this.reports = mapped;
          this.saveState();
          return mapped.map(r => this.filterReportPrivacy(r, user, responderProfile));
        }
      } catch (err) {
        console.warn('Supabase fetch reports failed, falling back to local state:', err);
      }
    }

    return this.reports.map(r => this.filterReportPrivacy(r, user, responderProfile));
  }

  public async getReportById(
    id: string, 
    user?: UserProfile | null, 
    responderProfile?: ResponderProfile | null
  ): Promise<AnimalReport | null> {
    const report = this.reports.find(r => r.id === id);
    if (!report) return null;
    return this.filterReportPrivacy(report, user, responderProfile);
  }

  public async getReportPrivateDetails(
    reportId: string, 
    user?: UserProfile | null, 
    responderProfile?: ResponderProfile | null
  ): Promise<ReportPrivateDetails | null> {
    const report = this.reports.find(r => r.id === reportId);
    if (!report) return null;

    if (this.isAuthorizedForReport(report, user, responderProfile)) {
      if (isSupabaseConfigured && supabase) {
        try {
          const { data, error } = await supabase
            .from('report_private_details')
            .select('*')
            .eq('report_id', reportId)
            .maybeSingle();

          if (!error && data) {
            const det: ReportPrivateDetails = {
              reportId: data.report_id,
              reporterPhone: data.reporter_phone ? String(data.reporter_phone).trim() : '',
              reporterAddress: data.reporter_address ? String(data.reporter_address).trim() : '',
              exactLat: Number(data.exact_lat ?? report.lat),
              exactLng: Number(data.exact_lng ?? report.lng),
              privateNotes: data.private_notes || ''
            };
            this.privateDetails.set(reportId, det);
            return det;
          }
        } catch (e) {
          console.warn('Failed to fetch report_private_details:', e);
        }
      }

      const cached = this.privateDetails.get(reportId);
      if (cached) return cached;

      return {
        reportId,
        reporterPhone: report.reporterContactPhone || '',
        reporterAddress: report.reporterAddress || '',
        exactLat: report.lat,
        exactLng: report.lng,
        privateNotes: ''
      };
    }

    return null;
  }

  private filterReportPrivacy(
    report: AnimalReport, 
    user?: UserProfile | null, 
    responderProfile?: ResponderProfile | null
  ): AnimalReport {
    if (this.isAuthorizedForReport(report, user, responderProfile)) {
      return { ...report };
    }

    // Mask private reporter PII for unapproved/guest users
    return {
      ...report,
      lat: report.approxLat,
      lng: report.approxLng,
      reporterName: undefined,
      reporterContactName: undefined,
      reporterContactPhone: undefined,
      reporterAddress: undefined,
      privateNotes: undefined
    };
  }

  /**
   * Fetches fresh persistent report details, reporter info, status history,
   * coordination updates, and collaborators directly from Supabase.
   * Never hides query errors behind an empty array.
   */
  public async fetchReportCoordinationData(
    reportId: string,
    user?: UserProfile | null,
    responderProfile?: ResponderProfile | null
  ): Promise<{
    report: AnimalReport | null;
    history: ReportTimelineEvent[];
    updates: ReportUpdate[];
    collaborators: ReportCollaborator[];
    historyError: string | null;
    updatesError: string | null;
    error: string | null;
  }> {
    const existing = this.reports.find(r => r.id === reportId) || null;
    if (!isSupabaseConfigured || !supabase) {
      return {
        report: existing ? this.filterReportPrivacy(existing, user, responderProfile) : null,
        history: existing?.timeline || [],
        updates: existing?.publicUpdates || [],
        collaborators: existing?.collaborators || [],
        historyError: null,
        updatesError: null,
        error: null
      };
    }

    let report: AnimalReport | null = existing;
    let error: string | null = null;
    let history: ReportTimelineEvent[] = [];
    let updates: ReportUpdate[] = [];
    let collaborators: ReportCollaborator[] = [];
    let historyError: string | null = null;
    let updatesError: string | null = null;

    // 1. Fetch fresh report row + media + private details + reporter + lead responder
    try {
      let repRes = await supabase
        .from('reports')
        .select(`
          *,
          media:report_media(*),
          details:report_private_details(*),
          reporter:profiles!reports_reporter_id_fkey(id, full_name, phone, governorate, city, neighborhood),
          lead_responder:responder_profiles!reports_lead_responder_id_fkey(id, name, responder_type, logo_url, verification_status)
        `)
        .eq('id', reportId)
        .maybeSingle();

      if (repRes.error) {
        repRes = await supabase
          .from('reports')
          .select(`*, media:report_media(*), details:report_private_details(*)`)
          .eq('id', reportId)
          .maybeSingle();
      }

      if (repRes.error) {
        error = repRes.error.message || 'تعذر تحميل بيانات البلاغ.';
      } else if (repRes.data) {
        report = this.mapReportRow(repRes.data, existing || undefined);

        // Fetch reporter profile separately if join didn't return it and viewer is authorized
        if (this.isAuthorizedForReport(report, user, responderProfile) && (!report.reporterContactName || !report.reporterContactPhone)) {
          const { data: prof } = await supabase
            .from('profiles')
            .select('id, full_name, phone')
            .eq('id', report.reporterId)
            .maybeSingle();
          if (prof) {
            if (!report.reporterName && prof.full_name) report.reporterName = prof.full_name;
            if (!report.reporterContactName && prof.full_name) report.reporterContactName = prof.full_name;
            if (!report.reporterContactPhone && prof.phone && String(prof.phone).trim()) {
              report.reporterContactPhone = String(prof.phone).trim();
            }
          }
        }

        // Fetch private details separately if still missing and authorized
        if (this.isAuthorizedForReport(report, user, responderProfile) && (!report.reporterContactPhone || !report.reporterAddress)) {
          const { data: det } = await supabase
            .from('report_private_details')
            .select('*')
            .eq('report_id', reportId)
            .maybeSingle();
          if (det) {
            if (!report.reporterContactPhone && det.reporter_phone && String(det.reporter_phone).trim()) {
              report.reporterContactPhone = String(det.reporter_phone).trim();
            }
            if (!report.reporterAddress && det.reporter_address && String(det.reporter_address).trim()) {
              report.reporterAddress = String(det.reporter_address).trim();
            }
            if (det.exact_lat != null) report.lat = Number(det.exact_lat);
            if (det.exact_lng != null) report.lng = Number(det.exact_lng);
          }
        }

        // Fetch lead responder name/logo if missing
        if (report.leadResponderId && !report.leadResponderName) {
          const pubLead = await this.getPublicAssociationProfile(report.leadResponderId);
          if (pubLead) {
            report.leadResponderName = pubLead.name;
            report.leadResponderType = pubLead.responderType;
            report.leadResponderLogoUrl = pubLead.logoUrl;
          }
        }
      }
    } catch (e: any) {
      error = e?.message || 'تعذر تحميل بيانات البلاغ.';
    }

    // 2. Fetch report_status_history chronologically
    try {
      const histRes = await supabase
        .from('report_status_history')
        .select('*')
        .eq('report_id', reportId)
        .order('created_at', { ascending: true });

      if (histRes.error) {
        historyError = histRes.error.message || 'تعذر تحميل سجل التطورات.';
      } else if (histRes.data) {
        const actorIds = Array.from(new Set(histRes.data.map((h: any) => h.actor_id).filter(Boolean)));
        const actorProfileMap = new Map<string, any>();
        const actorResponderMap = new Map<string, any>();

        if (actorIds.length > 0) {
          const [profRes, respRes] = await Promise.all([
            supabase.from('profiles').select('id, full_name, role').in('id', actorIds),
            supabase.from('responder_profiles').select('id, user_id, name, responder_type, logo_url').in('user_id', actorIds)
          ]);
          (profRes.data || []).forEach((p: any) => actorProfileMap.set(p.id, p));
          (respRes.data || []).forEach((rp: any) => actorResponderMap.set(rp.user_id, rp));
        }

        const seenIds = new Set<string>();
        history = histRes.data
          .filter((h: any) => {
            if (seenIds.has(h.id)) return false;
            seenIds.add(h.id);
            return true;
          })
          .map((h: any) => {
            const resp = actorResponderMap.get(h.actor_id);
            const prof = actorProfileMap.get(h.actor_id);
            return {
              id: h.id,
              reportId: h.report_id,
              previousStatus: h.previous_status || undefined,
              newStatus: h.new_status,
              actorId: h.actor_id,
              actorName: resp?.name || prof?.full_name || 'غير متوفر',
              actorRole: resp ? 'responder' : (prof?.role || 'system'),
              actorType: resp?.responder_type || undefined,
              actorResponderId: resp?.id || undefined,
              actorLogoUrl: resp?.logo_url || undefined,
              explanation: h.explanation || '',
              createdAt: h.created_at
            };
          });
      }
    } catch (e: any) {
      historyError = e?.message || 'تعذر تحميل سجل التطورات.';
    }

    // 3. Fetch report_updates chronologically
    try {
      const updRes = await supabase
        .from('report_updates')
        .select('*')
        .eq('report_id', reportId)
        .order('created_at', { ascending: true });

      if (updRes.error) {
        updatesError = updRes.error.message || 'تعذر تحميل نشرة المتابعة والتنسيق.';
      } else if (updRes.data) {
        const authorIds = Array.from(new Set(updRes.data.map((u: any) => u.author_id).filter(Boolean)));
        const authorResponderIds = Array.from(new Set(updRes.data.map((u: any) => u.author_responder_id).filter(Boolean)));

        const profMap = new Map<string, any>();
        const respByUserMap = new Map<string, any>();
        const respByIdMap = new Map<string, any>();

        const queries: PromiseLike<any>[] = [];
        if (authorIds.length > 0) {
          queries.push(
            supabase.from('profiles').select('id, full_name, role').in('id', authorIds).then(({ data }) => {
              (data || []).forEach((p: any) => profMap.set(p.id, p));
            })
          );
          queries.push(
            supabase.from('responder_profiles').select('id, user_id, name, responder_type, logo_url').in('user_id', authorIds).then(({ data }) => {
              (data || []).forEach((rp: any) => {
                respByUserMap.set(rp.user_id, rp);
                respByIdMap.set(rp.id, rp);
              });
            })
          );
        }
        if (authorResponderIds.length > 0) {
          queries.push(
            supabase.from('responder_profiles').select('id, user_id, name, responder_type, logo_url').in('id', authorResponderIds).then(({ data }) => {
              (data || []).forEach((rp: any) => {
                respByIdMap.set(rp.id, rp);
                respByUserMap.set(rp.user_id, rp);
              });
            })
          );
        }
        await Promise.all(queries);

        const seenUpd = new Set<string>();
        updates = updRes.data
          .filter((u: any) => {
            if (seenUpd.has(u.id)) return false;
            seenUpd.add(u.id);
            return true;
          })
          .map((u: any) => {
            const resp = (u.author_responder_id && respByIdMap.get(u.author_responder_id)) || respByUserMap.get(u.author_id);
            const prof = profMap.get(u.author_id);
            const vol = this.volunteers.find(v => v.userId === u.author_id || (u.author_volunteer_id && v.id === u.author_volunteer_id));
            const resolvedRole = u.author_role || (resp ? 'responder' : (vol || prof?.role === 'volunteer' ? 'volunteer' : (prof?.role || 'citizen')));
            return {
              id: u.id,
              reportId: u.report_id,
              authorId: u.author_id,
              authorResponderId: resp?.id || u.author_responder_id || undefined,
              authorVolunteerId: vol?.id || u.author_volunteer_id || undefined,
              authorName: resp?.name || u.author_name || vol?.fullName || prof?.full_name || 'غير متوفر',
              authorRole: resolvedRole,
              authorType: resp?.responder_type || (resolvedRole === 'volunteer' ? 'volunteer' : (prof?.role === 'citizen' ? 'citizen' : 'system')),
              authorLogoUrl: resp?.logo_url || undefined,
              updateType: (u.update_type || 'comment') as ReportUpdateType,
              title: u.title || 'تحديث ومتابعة ميدانية',
              content: u.content || '',
              mediaUrls: Array.isArray(u.media_urls) ? u.media_urls : [],
              isPublic: u.is_public ?? true,
              createdAt: u.created_at
            };
          });
      }
    } catch (e: any) {
      updatesError = e?.message || 'تعذر تحميل نشرة المتابعة والتنسيق.';
    }

    // 4. Fetch report_collaborators
    try {
      const colRes = await supabase
        .from('report_collaborators')
        .select('*')
        .eq('report_id', reportId)
        .order('invited_at', { ascending: true });

      if (!colRes.error && colRes.data) {
        const respIds = Array.from(new Set(colRes.data.map((c: any) => c.responder_id).filter(Boolean)));
        const rMap = new Map<string, any>();
        if (respIds.length > 0) {
          const { data: rRows } = await supabase
            .from('responder_profiles')
            .select('id, name, responder_type')
            .in('id', respIds);
          (rRows || []).forEach((rp: any) => rMap.set(rp.id, rp));
        }

        collaborators = colRes.data.map((c: any) => {
          const rp = rMap.get(c.responder_id);
          return {
            id: c.id,
            reportId: c.report_id,
            responderId: c.responder_id,
            responderName: rp?.name || 'جهة معتمدة',
            responderType: rp?.responder_type || 'association',
            requestedRole: c.requested_role,
            status: c.status,
            invitedAt: c.invited_at,
            respondedAt: c.responded_at,
            notes: c.notes || undefined
          };
        });
      }
    } catch (e) {
      console.warn('Failed to fetch report_collaborators:', e);
    }

    // Update in-memory cache so other views stay in sync
    if (report) {
      report = {
        ...report,
        timeline: historyError ? (existing?.timeline || []) : history,
        publicUpdates: updatesError ? (existing?.publicUpdates || []) : updates,
        collaborators
      };
      const idx = this.reports.findIndex(r => r.id === reportId);
      if (idx !== -1) {
        this.reports[idx] = report;
      } else {
        this.reports.unshift(report);
      }
      this.saveState();
    }

    return {
      report: report ? this.filterReportPrivacy(report, user, responderProfile) : null,
      history,
      updates,
      collaborators,
      historyError,
      updatesError,
      error
    };
  }

  /**
   * Public association profile lookup — returns ONLY non-sensitive public fields.
   * Never exposes private emails, registration numbers, internal documents, or auth data.
   */
  public async getPublicAssociationProfile(responderId: string): Promise<PublicAssociationProfile | null> {
    if (!responderId) return null;

    if (isSupabaseConfigured && supabase) {
      // Primary: safe SECURITY DEFINER RPC returning public-only columns
      try {
        const { data, error } = await supabase.rpc('get_public_association_profile', {
          p_responder_id: responderId
        });
        if (!error && Array.isArray(data) && data.length > 0) {
          const row = data[0];
          return {
            id: row.id,
            responderType: row.responder_type,
            verificationStatus: row.verification_status,
            name: row.name,
            title: row.title || undefined,
            specialty: row.specialty || undefined,
            description: row.description || '',
            phone: row.phone ? String(row.phone).trim() : undefined,
            governoratesServed: Array.isArray(row.governorates_served) ? row.governorates_served : [],
            citiesServed: Array.isArray(row.cities_served) ? row.cities_served : [],
            servicesOffered: Array.isArray(row.services_offered) ? row.services_offered : [],
            clinicName: row.clinic_name || undefined,
            clinicAddress: row.clinic_address || undefined,
            logoUrl: row.logo_url || undefined,
            availability: row.availability || 'available',
            createdAt: row.created_at
          };
        }
      } catch (rpcErr) {
        console.warn('get_public_association_profile RPC unavailable, using safe column select:', rpcErr);
      }

      // Fallback: explicitly restrict SELECT to non-sensitive public columns only
      try {
        const { data: row, error } = await supabase
          .from('responder_profiles')
          .select('id, responder_type, verification_status, name, title, specialty, description, phone, governorates_served, cities_served, services_offered, clinic_name, clinic_address, logo_url, availability, created_at')
          .eq('id', responderId)
          .maybeSingle();

        if (!error && row) {
          return {
            id: row.id,
            responderType: row.responder_type,
            verificationStatus: row.verification_status,
            name: row.name,
            title: row.title || undefined,
            specialty: row.specialty || undefined,
            description: row.description || '',
            phone: row.phone ? String(row.phone).trim() : undefined,
            governoratesServed: Array.isArray(row.governorates_served) ? row.governorates_served : [],
            citiesServed: Array.isArray(row.cities_served) ? row.cities_served : [],
            servicesOffered: Array.isArray(row.services_offered) ? row.services_offered : [],
            clinicName: row.clinic_name || undefined,
            clinicAddress: row.clinic_address || undefined,
            logoUrl: row.logo_url || undefined,
            availability: row.availability || 'available',
            createdAt: row.created_at
          };
        }
      } catch (err) {
        console.warn('Failed to fetch public association profile:', err);
      }
    }

    const local = this.responders.find(r => r.id === responderId);
    if (!local) return null;
    return {
      id: local.id,
      responderType: local.responderType,
      verificationStatus: local.verificationStatus,
      name: local.name,
      title: local.title,
      specialty: local.specialty,
      description: local.description,
      phone: local.phone ? String(local.phone).trim() : undefined,
      governoratesServed: local.governoratesServed || [],
      citiesServed: local.citiesServed || [],
      servicesOffered: local.servicesOffered || [],
      clinicName: local.clinicName,
      clinicAddress: local.clinicAddress,
      logoUrl: local.logoUrl,
      availability: local.availability,
      createdAt: local.createdAt
    };
  }

  public async getPublicAssociationProfiles(): Promise<PublicAssociationProfile[]> {
    if (isSupabaseConfigured && supabase) {
      try {
        const { data, error } = await supabase.rpc('get_public_association_profiles');
        if (!error && Array.isArray(data)) {
          return data.map((row: any) => ({
            id: row.id,
            responderType: row.responder_type,
            verificationStatus: row.verification_status,
            name: row.name,
            title: row.title || undefined,
            specialty: row.specialty || undefined,
            description: row.description || '',
            phone: row.phone ? String(row.phone).trim() : undefined,
            governoratesServed: Array.isArray(row.governorates_served) ? row.governorates_served : [],
            citiesServed: Array.isArray(row.cities_served) ? row.cities_served : [],
            servicesOffered: Array.isArray(row.services_offered) ? row.services_offered : [],
            clinicName: row.clinic_name || undefined,
            clinicAddress: row.clinic_address || undefined,
            logoUrl: row.logo_url || undefined,
            availability: row.availability || 'available',
            createdAt: row.created_at
          }));
        }
      } catch (e) {
        console.warn('get_public_association_profiles RPC unavailable, using safe column select');
      }

      try {
        const { data, error } = await supabase
          .from('responder_profiles')
          .select('id, responder_type, verification_status, name, title, specialty, description, phone, governorates_served, cities_served, services_offered, clinic_name, clinic_address, logo_url, availability, created_at')
          .eq('verification_status', 'verified')
          .eq('responder_type', 'association')
          .order('name', { ascending: true });

        if (!error && Array.isArray(data)) {
          return data.map((row: any) => ({
            id: row.id,
            responderType: row.responder_type,
            verificationStatus: row.verification_status,
            name: row.name,
            title: row.title || undefined,
            specialty: row.specialty || undefined,
            description: row.description || '',
            phone: row.phone ? String(row.phone).trim() : undefined,
            governoratesServed: Array.isArray(row.governorates_served) ? row.governorates_served : [],
            citiesServed: Array.isArray(row.cities_served) ? row.cities_served : [],
            servicesOffered: Array.isArray(row.services_offered) ? row.services_offered : [],
            clinicName: row.clinic_name || undefined,
            clinicAddress: row.clinic_address || undefined,
            logoUrl: row.logo_url || undefined,
            availability: row.availability || 'available',
            createdAt: row.created_at
          }));
        }
      } catch (err) {
        console.warn('Failed to fetch public association profiles list:', err);
      }
    }

    return this.responders
      .filter(r => r.responderType === 'association' && r.verificationStatus === 'verified')
      .map(local => ({
        id: local.id,
        responderType: local.responderType,
        verificationStatus: local.verificationStatus,
        name: local.name,
        title: local.title,
        specialty: local.specialty,
        description: local.description,
        phone: local.phone ? String(local.phone).trim() : undefined,
        governoratesServed: local.governoratesServed || [],
        citiesServed: local.citiesServed || [],
        servicesOffered: local.servicesOffered || [],
        clinicName: local.clinicName,
        clinicAddress: local.clinicAddress,
        logoUrl: local.logoUrl,
        availability: local.availability,
        createdAt: local.createdAt
      }));
  }

  /**
   * Subscribes to Supabase Realtime updates for a specific report's coordination bulletin & status history.
   */
  public subscribeToReportUpdates(
    reportId: string,
    onChange: () => void
  ): () => void {
    if (!isSupabaseConfigured || !supabase || !reportId) {
      return () => {};
    }

    const channel = supabase
      .channel(`report-coordination-${reportId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'report_updates', filter: `report_id=eq.${reportId}` },
        () => onChange()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'report_status_history', filter: `report_id=eq.${reportId}` },
        () => onChange()
      )
      .subscribe();

    return () => {
      try {
        supabase.removeChannel(channel);
      } catch {}
    };
  }

  public async createReport(
    reportData: any,
    exactDetails?: { phone?: string; address?: string }
  ): Promise<AnimalReport> {
    const uniqueRef = `HEMA-${new Date().getFullYear()}-${(reportData.governorate || 'DAM').substring(0, 3).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`;
    const now = new Date().toISOString();

    // Normalize problem category to valid Supabase enum value
    const normalizeCategoryForDb = (cat?: string): string => {
      if (!cat) return 'injured';
      if (cat === 'injury' || cat === 'injured') return 'injured';
      if (cat === 'violence' || cat === 'abuse_violence') return 'abuse_violence';
      if (cat === 'sickness' || cat === 'sick') return 'sick';
      if (cat === 'abandonment' || cat === 'abandoned') return 'abandoned';
      if (cat === 'entrapment' || cat === 'trapped') return 'trapped';
      if (cat === 'homelessness' || cat === 'homeless') return 'homeless';
      const validEnums = [
        'abuse_violence', 'injured', 'sick', 'abandoned',
        'homeless', 'trapped', 'road_accident', 'poisoning',
        'food_water', 'mother_babies', 'shelter_needed', 'other_emergency'
      ];
      return validEnums.includes(cat) ? cat : 'injured';
    };

    // Normalize severity to valid Supabase enum value ('low' | 'medium' | 'high' | 'critical')
    const normalizeSeverityForDb = (sev?: string): 'low' | 'medium' | 'high' | 'critical' => {
      if (!sev) return 'medium';
      if (sev === 'critical') return 'critical';
      if (sev === 'urgent' || sev === 'high') return 'high';
      if (sev === 'moderate' || sev === 'medium') return 'medium';
      if (sev === 'low') return 'low';
      return 'medium';
    };

    const targetCategory = normalizeCategoryForDb(reportData.situationType || reportData.problemCategory);
    const targetSeverity = normalizeSeverityForDb(reportData.severity);

    if (isSupabaseConfigured && supabase) {
      try {
        const reportPayload: any = {
          reference_number: uniqueRef,
          reporter_id: reportData.reporterId,
          animal_type: reportData.animalType || 'dog',
          animal_count: reportData.animalCount || 1,
          problem_category: targetCategory,
          severity: targetSeverity,
          description: reportData.description,
          governorate: reportData.governorate || 'damascus',
          city: reportData.city || 'دمشق',
          neighborhood: reportData.neighborhood || '',
          exact_address: reportData.exactAddress || null,
          landmark: reportData.landmark || null,
          access_notes: reportData.accessNotes || null,
          approx_lat: reportData.lat,
          approx_lng: reportData.lng,
          is_animal_still_there: reportData.isAnimalStillThere ?? true,
          can_reporter_stay_nearby: reportData.stayWithAnimal ?? false,
          preferred_contact_method: 'phone',
          status: 'submitted',
          is_assigned: false
        };

        let insertRes = await supabase
          .from('reports')
          .insert(reportPayload)
          .select()
          .single();

        // Fallback if Phase 01 columns (exact_address, landmark, access_notes) are not migrated yet
        if (insertRes.error && /column .* does not exist/i.test(insertRes.error.message || '')) {
          const { exact_address, landmark, access_notes, ...legacyPayload } = reportPayload;
          insertRes = await supabase
            .from('reports')
            .insert(legacyPayload)
            .select()
            .single();
        }

        const { data: createdRow, error } = insertRes;

        if (!error && createdRow) {
          const reportId = createdRow.id;
          const cleanPhone = (exactDetails?.phone || reportData.reporterContactPhone || '').trim();
          const cleanAddress = (exactDetails?.address || reportData.reporterAddress || '').trim();

          // Insert private contact & exact coordinates (keep residential address strictly distinct from animal location)
          const { error: privErr } = await supabase.from('report_private_details').insert({
            report_id: reportId,
            reporter_phone: cleanPhone,
            reporter_address: cleanAddress || null,
            exact_lat: reportData.lat,
            exact_lng: reportData.lng,
            private_notes: 'بلاغ مقدم عبر منصة حِمى الوطنية.'
          });
          if (privErr) {
            console.error('Supabase report_private_details insert error:', privErr);
          }

          // Insert media items if any
          if (Array.isArray(reportData.media) && reportData.media.length > 0) {
            const mediaInserts = reportData.media.map((m: any) => ({
              report_id: reportId,
              media_url: m.url,
              media_type: m.mediaType || 'image',
              caption: m.caption || 'صورة توثيقية'
            }));
            const { error: medErr } = await supabase.from('report_media').insert(mediaInserts);
            if (medErr) {
              console.error('Supabase report_media insert error:', medErr);
            }
          }

          // Initial timeline event
          const { error: histErr } = await supabase.from('report_status_history').insert({
            report_id: reportId,
            new_status: 'submitted',
            actor_id: reportData.reporterId,
            explanation: 'تم تقديم البلاغ وتثبيت الموقع على الخريطة.'
          });
          if (histErr) {
            console.error('Supabase report_status_history insert error:', histErr);
          }

          const newReport: AnimalReport = {
            id: reportId,
            referenceNumber: uniqueRef,
            reporterId: reportData.reporterId,
            reporterName: reportData.reporterContactName || reportData.reporterName || undefined,
            reporterContactName: reportData.reporterContactName || reportData.reporterName || undefined,
            reporterContactPhone: cleanPhone || undefined,
            reporterAddress: cleanAddress || undefined,
            exactAddress: reportData.exactAddress || undefined,
            landmark: reportData.landmark || undefined,
            accessNotes: reportData.accessNotes || undefined,
            animalType: reportData.animalType,
            animalCount: reportData.animalCount || 1,
            problemCategory: targetCategory as ProblemCategory,
            severity: targetSeverity,
            description: reportData.description,
            governorate: reportData.governorate,
            city: reportData.city,
            neighborhood: reportData.neighborhood,
            lat: reportData.lat,
            lng: reportData.lng,
            approxLat: reportData.lat,
            approxLng: reportData.lng,
            observedAt: now,
            isAnimalStillThere: reportData.isAnimalStillThere ?? true,
            canReporterStayNearby: reportData.stayWithAnimal ?? false,
            stayWithAnimal: reportData.stayWithAnimal ?? false,
            preferredContactMethod: 'phone',
            status: 'submitted',
            isAssigned: false,
            media: reportData.media || [],
            createdAt: now,
            updatedAt: now
          };

          this.reports.unshift(newReport);
          this.privateDetails.set(reportId, {
            reportId,
            reporterPhone: cleanPhone,
            reporterAddress: cleanAddress,
            exactLat: reportData.lat,
            exactLng: reportData.lng,
            privateNotes: ''
          });

          // Targeted Local Notifications for Associations in this City/Governorate
          await this.notifyLocalResponders(newReport, exactDetails);

          this.saveState();
          return newReport;
        } else if (error) {
          console.error('Supabase createReport error:', error);
          throw new Error(error.message || 'تعذر حفظ البلاغ في قاعدة البيانات.');
        }
      } catch (err: any) {
        console.error('Failed to create report in Supabase:', err);
        throw err;
      }
    }

    // Offline fallback only when Supabase is not configured
    const newId = `rep_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const cleanPhone = (exactDetails?.phone || reportData.reporterContactPhone || '').trim();
    const cleanAddress = (exactDetails?.address || reportData.reporterAddress || '').trim();
    const newReport: AnimalReport = {
      ...reportData,
      id: newId,
      referenceNumber: uniqueRef,
      reporterContactPhone: cleanPhone || undefined,
      reporterAddress: cleanAddress || undefined,
      problemCategory: targetCategory as ProblemCategory,
      severity: targetSeverity,
      status: 'waiting_responder',
      isAssigned: false,
      createdAt: now,
      updatedAt: now
    };

    this.reports.unshift(newReport);
    this.privateDetails.set(newId, {
      reportId: newId,
      reporterPhone: cleanPhone,
      reporterAddress: cleanAddress,
      exactLat: reportData.lat,
      exactLng: reportData.lng,
      privateNotes: ''
    });

    this.notifyLocalResponders(newReport, exactDetails);
    this.saveState();
    return newReport;
  }

  /**
   * Automatic geographical notifications for new emergency reports:
   *  - Available volunteers within their coverage radius (default 1 km) of the animal's real coordinates,
   *    respecting nighttime quiet hours (22:00 - 07:00 Syria time) unless nighttime contact is allowed.
   *  - Approved associations registered in the same city / governorate.
   */
  private isSyriaNighttime(): boolean {
    try {
      const hourStr = new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Damascus',
        hour: '2-digit',
        hour12: false
      }).format(new Date());
      const hour = Number(hourStr);
      return hour >= 22 || hour < 7;
    } catch {
      const utcHour = new Date().getUTCHours();
      const damascusHour = (utcHour + 3) % 24;
      return damascusHour >= 22 || damascusHour < 7;
    }
  }

  private maybeShowBrowserNotification(title: string, body: string): void {
    try {
      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
        new Notification(title, { body });
      }
    } catch {}
  }

  private async notifyLocalResponders(report: AnimalReport, _exactDetails?: any): Promise<void> {
    // Prefer DB-level SECURITY DEFINER RPC when migration is applied
    if (isSupabaseConfigured && supabase) {
      try {
        const { error } = await supabase.rpc('notify_report_geographical_targets', {
          p_report_id: report.id
        });
        if (!error) {
          this.maybeShowBrowserNotification(
            `بلاغ طارئ جديد: ${report.city}`,
            `المرجع ${report.referenceNumber} - ${report.description.substring(0, 80)}`
          );
          return;
        }
      } catch {
        // Fallback to client-side targeting if RPC is not deployed yet
      }
    }

    const reporterName = report.reporterContactName || report.reporterName || 'غير متوفر';
    const animalSpot = `${report.city}${report.neighborhood ? ` - ${report.neighborhood}` : ''}`;
    const isNight = this.isSyriaNighttime();
    const notifiedUserIds = new Set<string>();

    // 1. Approved associations in the same city or governorate
    const matchingAssocs = this.responders.filter(r => {
      if (r.responderType !== 'association' || r.verificationStatus !== 'verified') return false;
      const govMatch = r.governoratesServed?.includes(report.governorate);
      const cityNorm = (report.city || '').trim().toLowerCase();
      const cityMatch = !cityNorm || (r.citiesServed || []).some(c => c.trim().toLowerCase() === cityNorm);
      return govMatch && (cityMatch || (r.citiesServed || []).length === 0);
    });

    for (const assoc of matchingAssocs) {
      if (notifiedUserIds.has(assoc.userId)) continue;
      notifiedUserIds.add(assoc.userId);
      await this.addNotification({
        userId: assoc.userId,
        type: 'urgent_report_nearby',
        titleAr: `بلاغ طارئ جديد: ${report.city} (${report.referenceNumber})`,
        titleFr: `Signalement d’urgence: ${report.city} (${report.referenceNumber})`,
        bodyAr: `المبلّغ: ${reporterName} | موقع الحيوان: ${animalSpot} | ${report.description.substring(0, 80)}`,
        bodyFr: `Déclarant: ${reporterName} | Emplacement: ${animalSpot}`,
        relatedReportId: report.id
      });
    }

    // 2. Active available volunteers within 1 km (or configured coverage radius) of animal coordinates
    if (typeof report.lat === 'number' && typeof report.lng === 'number') {
      const nearbyVolunteers = this.volunteers.filter(v => {
        if (v.isAvailable === false || v.availability === 'busy') return false;
        if (isNight && !v.nighttimeContactAllowed) return false;
        if (typeof v.lat !== 'number' || typeof v.lng !== 'number') return false;
        const radius = v.coverageRadiusKm && v.coverageRadiusKm > 0 ? v.coverageRadiusKm : 1;
        const dist = haversineDistanceKm(report.lat, report.lng, v.lat, v.lng);
        return dist <= radius;
      });

      for (const vol of nearbyVolunteers) {
        if (notifiedUserIds.has(vol.userId)) continue;
        notifiedUserIds.add(vol.userId);
        await this.addNotification({
          userId: vol.userId,
          type: 'urgent_report_nearby',
          titleAr: `بلاغ قريب ضمن نطاقك (${report.referenceNumber})`,
          titleFr: `Signalement à proximité (${report.referenceNumber})`,
          bodyAr: `تم الإبلاغ عن حالة في ${animalSpot}. انقر للاطلاع على التفاصيل والتنسيق الميداني.`,
          bodyFr: `Nouveau cas à ${animalSpot}.`,
          relatedReportId: report.id
        });
      }
    }

    this.maybeShowBrowserNotification(
      `بلاغ طارئ جديد: ${report.city}`,
      `المرجع ${report.referenceNumber} - ${animalSpot}`
    );
  }

  // Atomic Accept Responsibility (Approved Associations ONLY)
  public async acceptReportResponsibility(
    reportId: string,
    responder: ResponderProfile,
    initialNotes?: string
  ): Promise<{ success: boolean; message?: string }> {
    const reportIndex = this.reports.findIndex(r => r.id === reportId);
    if (reportIndex === -1) return { success: false, message: 'لم يتم العثور على البلاغ.' };

    const report = this.reports[reportIndex];
    if (report.isAssigned && report.leadResponderId) {
      return { success: false, message: 'تم استلام هذه الحالة بالفعل من قبل جمعية أخرى.' };
    }

    if (responder.responderType !== 'association' || responder.verificationStatus !== 'verified') {
      return { success: false, message: 'يقتصر استلام مسؤولية الحالات على الجمعيات المعتمدة من الإدارة فقط.' };
    }

    const now = new Date().toISOString();

    if (isSupabaseConfigured && supabase) {
      try {
        // Primary: atomic SECURITY DEFINER RPC preventing concurrent claims
        const rpcRes = await supabase.rpc('accept_report_responsibility', {
          p_report_id: reportId,
          p_responder_id: responder.id,
          p_notes: initialNotes || null
        });

        if (!rpcRes.error && rpcRes.data) {
          const payload = rpcRes.data as any;
          if (payload.success === false) {
            return { success: false, message: payload.message || 'تم استلام هذه الحالة بالفعل من قبل جمعية أخرى.' };
          }
        } else if (rpcRes.error && !/function .* does not exist/i.test(rpcRes.error.message || '')) {
          return { success: false, message: rpcRes.error.message || 'تعذر استلام الحالة.' };
        } else {
          // Race-safe fallback update if RPC migration hasn't been executed yet
          const { data: updatedRows, error: repErr } = await supabase
            .from('reports')
            .update({
              is_assigned: true,
              lead_responder_id: responder.id,
              lead_accepted_at: now,
              status: 'responsibility_accepted'
            })
            .eq('id', reportId)
            .eq('is_assigned', false)
            .select('id');

          if (repErr) {
            console.error('Supabase acceptReportResponsibility report update error:', repErr);
            return { success: false, message: repErr.message || 'تعذر قبول مسؤولية البلاغ.' };
          }

          if (!updatedRows || updatedRows.length === 0) {
            return { success: false, message: 'تم استلام هذه الحالة للتو من قبل جمعية أخرى.' };
          }

          await supabase.from('report_responsibilities').insert({
            report_id: reportId,
            responder_id: responder.id,
            is_active: true
          });

          await supabase.from('report_status_history').insert({
            report_id: reportId,
            previous_status: report.status,
            new_status: 'responsibility_accepted',
            actor_id: responder.userId,
            explanation: initialNotes || `تم استلام الحالة من قبل ${responder.name}.`
          });

          const updPayload: any = {
            report_id: reportId,
            author_id: responder.userId,
            author_responder_id: responder.id,
            author_name: responder.name,
            author_role: 'association',
            update_type: 'status_change',
            title: 'تم استلام الحالة وبدء المتابعة',
            content: initialNotes || `تم استلام الحالة من قبل ${responder.name}. يجري التنسيق الميداني حالياً.`,
            is_public: true
          };
          const updRes = await supabase.from('report_updates').insert(updPayload);
          if (updRes.error && /column .* does not exist/i.test(updRes.error.message || '')) {
            await supabase.from('report_updates').insert({
              report_id: reportId,
              author_id: responder.userId,
              title: updPayload.title,
              content: updPayload.content,
              is_public: true
            });
          }
        }
      } catch (err: any) {
        console.error('Supabase acceptReportResponsibility error:', err);
        return { success: false, message: err?.message || 'تعذر قبول مسؤولية البلاغ.' };
      }
    }

    const updatedReport: AnimalReport = {
      ...report,
      isAssigned: true,
      leadResponderId: responder.id,
      leadResponderName: responder.name,
      leadResponderType: responder.responderType,
      leadAcceptedAt: now,
      status: 'responsibility_accepted',
      updatedAt: now
    };

    this.reports[reportIndex] = updatedReport;

    // Notify citizen reporter
    await this.addNotification({
      userId: report.reporterId,
      type: 'responsibility_accepted',
      titleAr: 'تم قبول مسؤولية بلاغك الإسعافي',
      titleFr: 'Prise en charge de votre signalement',
      bodyAr: `قامت ${responder.name} بقبول بلاغك رقم ${report.referenceNumber} وبدء التنسيق الميداني.`,
      bodyFr: `${responder.name} a pris en charge votre signalement ${report.referenceNumber}.`,
      relatedReportId: report.id
    });

    this.saveState();
    return { success: true };
  }

  public async updateReportStatus(
    reportId: string,
    newStatus: ReportStatus,
    updater: string | { userId: string; name: string; type: 'association' | 'veterinarian' },
    explanation: string,
    isPublicUpdate: boolean = true,
    mediaUrls: string[] = []
  ): Promise<AnimalReport | null> {
    const reportIndex = this.reports.findIndex(r => r.id === reportId);
    if (reportIndex === -1) return null;

    const report = this.reports[reportIndex];
    const now = new Date().toISOString();

    let actorId = 'usr_unknown';
    let actorName = 'مستجيب معتمد';
    let actorType: 'association' | 'veterinarian' = 'association';

    if (typeof updater === 'string') {
      const resp = this.responders.find(r => r.id === updater);
      if (resp) {
        actorId = resp.userId;
        actorName = resp.name;
        actorType = resp.responderType;
      }
    } else {
      actorId = updater.userId;
      actorName = updater.name;
      actorType = updater.type;
    }

    const isResolving = newStatus === 'resolved' || newStatus === 'closed';
    const isReopening = newStatus === 'responsibility_accepted' && (report.status === 'resolved' || report.status === 'closed');
    const nextResolvedAt = isResolving ? (report.resolvedAt || now) : (isReopening ? undefined : report.resolvedAt);

    if (isSupabaseConfigured && supabase) {
      try {
        const updatePayload: any = {
          status: newStatus,
          updated_at: now
        };
        if (isResolving) {
          updatePayload.resolved_at = nextResolvedAt;
        } else if (isReopening) {
          updatePayload.resolved_at = null;
          updatePayload.archived_at = null;
        }

        let repRes = await supabase.from('reports').update(updatePayload).eq('id', reportId);
        if (repRes.error && /column .* does not exist/i.test(repRes.error.message || '')) {
          repRes = await supabase.from('reports').update({
            status: newStatus,
            updated_at: now
          }).eq('id', reportId);
        }

        if (repRes.error) {
          console.error('Supabase updateReportStatus error:', repRes.error);
          return null;
        }

        const { error: histErr } = await supabase.from('report_status_history').insert({
          report_id: reportId,
          previous_status: report.status,
          new_status: newStatus,
          actor_id: actorId,
          explanation
        });
        if (histErr) {
          console.error('Supabase report_status_history insert error:', histErr);
        }

        if (isPublicUpdate) {
          const matchedResp = typeof updater === 'string'
            ? this.responders.find(r => r.id === updater)
            : this.responders.find(r => r.userId === updater.userId);
          const isMedical = newStatus === 'receiving_veterinary_care';
          const statusTitle = isResolving
            ? 'تم التكفل بالحالة بالكامل'
            : isReopening
              ? 'إعادة فتح الحالة للمتابعة'
              : isMedical
                ? 'تدخل طبي بيطري (الحالة قيد المتابعة)'
                : `تحديث الحالة`;
          const updPayload: any = {
            report_id: reportId,
            author_id: actorId,
            author_responder_id: matchedResp?.id || null,
            author_name: actorName,
            update_type: isMedical ? 'medical_intervention' : 'status_change',
            title: statusTitle,
            content: explanation,
            media_urls: mediaUrls,
            is_public: true
          };
          const updRes = await supabase.from('report_updates').insert(updPayload);
          if (updRes.error && /column .* does not exist/i.test(updRes.error.message || '')) {
            await supabase.from('report_updates').insert({
              report_id: reportId,
              author_id: actorId,
              title: updPayload.title,
              content: updPayload.content,
              media_urls: mediaUrls,
              is_public: true
            });
          } else if (updRes.error) {
            console.error('Supabase report_updates insert error:', updRes.error);
          }
        }
      } catch (err) {
        console.error('Supabase updateReportStatus error:', err);
        return null;
      }
    }

    const updatedTimeline: ReportTimelineEvent = {
      id: `tl_${Date.now()}`,
      reportId: report.id,
      previousStatus: report.status,
      newStatus,
      actorId,
      actorName,
      actorRole: 'responder',
      actorType,
      explanation,
      createdAt: now
    };

    const updated: AnimalReport = {
      ...report,
      status: newStatus,
      resolvedAt: nextResolvedAt,
      archivedAt: isReopening ? undefined : report.archivedAt,
      updatedAt: now,
      timeline: [...(report.timeline || []), updatedTimeline]
    };

    this.reports[reportIndex] = updated;

    // Notify citizen reporter of update
    await this.addNotification({
      userId: report.reporterId,
      type: 'report_status_updated',
      titleAr: `تحديث جديد حول بلاغك ${report.referenceNumber}`,
      titleFr: `Mise à jour du signalement ${report.referenceNumber}`,
      bodyAr: explanation,
      bodyFr: explanation,
      relatedReportId: report.id
    });

    this.saveState();
    return updated;
  }

  // ====================================================================
  // RESPONDER PROFILES & ADMIN VERIFICATION
  // ====================================================================

  public async getResponders(): Promise<ResponderProfile[]> {
    if (isSupabaseConfigured && supabase) {
      try {
        const { data, error } = await supabase
          .from('responder_profiles')
          .select('*, responder_documents(*)');

        if (!error && data) {
          const mapped: ResponderProfile[] = data.map((row: any) => ({
            id: row.id,
            userId: row.user_id,
            responderType: row.responder_type,
            verificationStatus: row.verification_status,
            name: row.name,
            title: row.title,
            specialty: row.specialty,
            description: row.description || '',
            responsibleContactPerson: row.responsible_contact_person,
            email: row.email,
            phone: row.phone,
            governoratesServed: row.governorates_served || [],
            citiesServed: row.cities_served || [],
            servicesOffered: row.services_offered || [],
            clinicName: row.clinic_name,
            clinicAddress: row.clinic_address,
            registrationNumber: row.registration_number,
            supportingDocumentUrls: row.supporting_document_urls || [],
            rejectionReason: row.rejection_reason,
            reviewedAt: row.reviewed_at,
            reviewedBy: row.reviewed_by,
            documents: Array.isArray(row.responder_documents) ? row.responder_documents.map((d: any) => ({
              id: d.id,
              responderId: d.responder_id,
              documentType: d.document_type,
              fileUrl: d.file_url,
              fileName: d.file_name,
              fileSizeKb: d.file_size_kb,
              uploadedAt: d.uploaded_at
            })) : [],
            availability: row.availability || 'available',
            createdAt: row.created_at,
            updatedAt: row.updated_at
          }));

          this.responders = mapped;
          this.saveState();
          return mapped;
        }
      } catch (err) {}
    }

    return [...this.responders];
  }

  /**
   * Section 17: Admin approval or rejection of professional accounts.
   */
  public async reviewResponder(
    responderId: string,
    status: 'verified' | 'rejected',
    rejectionReason?: string,
    reviewerId?: string
  ): Promise<boolean> {
    const now = new Date().toISOString();

    if (isSupabaseConfigured && supabase) {
      try {
        const { error } = await supabase
          .from('responder_profiles')
          .update({
            verification_status: status,
            rejection_reason: status === 'rejected' ? (rejectionReason || 'لم يتم استيفاء الوثائق المطلوبة') : null,
            reviewed_at: now,
            reviewed_by: reviewerId || null,
            updated_at: now
          })
          .eq('id', responderId);

        if (error) {
          console.error('Supabase reviewResponder error:', error);
          return false;
        }
      } catch (err) {
        console.error('Failed to review responder in Supabase:', err);
      }
    }

    // Update in-memory
    const index = this.responders.findIndex(r => r.id === responderId);
    if (index !== -1) {
      this.responders[index] = {
        ...this.responders[index],
        verificationStatus: status,
        rejectionReason: status === 'rejected' ? rejectionReason : undefined,
        reviewedAt: now,
        reviewedBy: reviewerId
      };

      // Notify the professional applicant
      const targetUser = this.responders[index].userId;
      if (status === 'verified') {
        await this.addNotification({
          userId: targetUser,
          type: 'responder_approved',
          titleAr: '🎉 تهانينا! تم اعتماد حسابكم المهني رسمياً',
          titleFr: '🎉 Compte professionnel validé avec succès',
          bodyAr: 'تمت مراجعة وثائقكم والتحقق منها بنجاح. أصبحت صلاحيات غرفة العمليات الوطنية وتنسيق المتطوعين مفعلة لحسابكم الآن.',
          bodyFr: 'Votre compte est officiellement vérifié. Accès à la salle des opérations accordé.'
        });
      } else {
        await this.addNotification({
          userId: targetUser,
          type: 'responder_rejected',
          titleAr: 'تنبيه حول طلب الاعتماد المهني',
          titleFr: 'Information sur votre demande de vérification',
          bodyAr: `تمت مراجعة طلبكم ولم تتم الموافقة عليه في الوقت الحالي. السبب: ${rejectionReason || 'يرجى استكمال الوثائق الثبوتية.'}`,
          bodyFr: `Votre demande n'a pas été validée: ${rejectionReason || 'Documents incomplets'}`
        });
      }
    }

    this.saveState();
    return true;
  }

  // ====================================================================
  // VOLUNTEER PROFILES & DISPATCH NETWORK
  // ====================================================================

  public async getVolunteers(): Promise<VolunteerProfile[]> {
    if (isSupabaseConfigured && supabase) {
      try {
        const { data, error } = await supabase
          .from('volunteer_profiles')
          .select('*')
          .order('created_at', { ascending: false });

        if (!error && data) {
          const mapped: VolunteerProfile[] = data.map((row: any) => ({
            id: row.id,
            userId: row.user_id,
            fullName: row.full_name,
            phone: row.phone,
            email: row.email,
            governorate: row.governorate,
            city: row.city,
            neighborhood: row.neighborhood,
            lat: row.lat != null ? Number(row.lat) : undefined,
            lng: row.lng != null ? Number(row.lng) : undefined,
            coverageRadiusKm: row.coverage_radius_km != null ? Number(row.coverage_radius_km) : 1,
            roles: Array.isArray(row.roles) ? row.roles : [],
            hasVehicle: Boolean(row.has_vehicle),
            vehicleType: row.vehicle_type,
            accommodationSpace: row.accommodation_space || undefined,
            hasGarden: Boolean(row.has_garden),
            accommodationCapacity: row.accommodation_capacity != null ? Number(row.accommodation_capacity) : undefined,
            accommodationDuration: row.accommodation_duration || undefined,
            shelterCapacityNote: row.shelter_capacity_note,
            otherHelpDetails: row.other_help_details,
            experienceNote: row.experience_note,
            isVeterinarian: Boolean(row.is_veterinarian),
            vetCapabilities: Array.isArray(row.vet_capabilities) ? row.vet_capabilities : [],
            vetVerificationStatus: row.vet_verification_status || (row.is_veterinarian ? 'pending' : 'none'),
            vetLicenseNumber: row.vet_license_number || undefined,
            availableDays: Array.isArray(row.available_days) ? row.available_days : [],
            availableHours: row.available_hours || undefined,
            weeklyHoursApprox: row.weekly_hours_approx != null ? Number(row.weekly_hours_approx) : undefined,
            weekdayAvailable: row.weekday_available ?? true,
            weekendAvailable: row.weekend_available ?? true,
            emergencyAvailable: row.emergency_available ?? false,
            nighttimeContactAllowed: row.nighttime_contact_allowed ?? false,
            isAvailable: row.is_available ?? (row.availability !== 'busy'),
            availability: row.availability || 'available',
            verificationStatus: row.verification_status || 'active',
            totalAssistsCount: row.total_assists_count || 0,
            rating: Number(row.rating || 5.0),
            createdAt: row.created_at,
            updatedAt: row.updated_at
          }));

          this.volunteers = mapped;
          this.saveState();
          return mapped;
        }
      } catch (err) {}
    }

    return [...this.volunteers];
  }

  public getAllVolunteers(): VolunteerProfile[] {
    return [...this.volunteers];
  }

  public async sendVolunteerDispatch(
    dispatchData: Omit<VolunteerDispatchRequest, 'id' | 'createdAt' | 'status'>
  ): Promise<VolunteerDispatchRequest> {
    const now = new Date().toISOString();

    if (isSupabaseConfigured && supabase) {
      try {
        const { data, error } = await supabase
          .from('volunteer_dispatches')
          .insert({
            report_id: dispatchData.reportId || null,
            report_reference: dispatchData.reportReference || null,
            sender_id: dispatchData.senderId,
            sender_name: dispatchData.senderName,
            sender_type: dispatchData.senderType,
            volunteer_id: dispatchData.volunteerId,
            volunteer_name: dispatchData.volunteerName,
            role_needed: dispatchData.roleNeeded,
            governorate: dispatchData.governorate,
            city: dispatchData.city,
            neighborhood: dispatchData.neighborhood || null,
            address: dispatchData.address || null,
            urgency_level: dispatchData.urgencyLevel || 'normal',
            message: dispatchData.message,
            status: 'sent'
          })
          .select()
          .single();

        if (!error && data) {
          const newDispatch: VolunteerDispatchRequest = {
            ...dispatchData,
            id: data.id,
            status: 'sent',
            createdAt: data.created_at || now
          };

          this.dispatches.unshift(newDispatch);

          // Find volunteer user to send notification
          const volunteer = this.volunteers.find(v => v.id === dispatchData.volunteerId);
          if (volunteer) {
            await this.addNotification({
              userId: volunteer.userId,
              type: 'volunteer_dispatch_request',
              titleAr: `🚨 نداء استجابة عاجل: مطلوب مساعدة ميدانية`,
              titleFr: `Demande d'intervention urgente`,
              bodyAr: `أرسل لك ${dispatchData.senderName} طلباً للتعاون في ${dispatchData.city}: "${dispatchData.message}"`,
              bodyFr: `Alerte d'intervention par ${dispatchData.senderName}`,
              relatedReportId: dispatchData.reportId
            });
          }

          this.saveState();
          return newDispatch;
        }
      } catch (err) {
        console.error('Supabase sendVolunteerDispatch error:', err);
      }
    }

    const newDispatch: VolunteerDispatchRequest = {
      ...dispatchData,
      id: `disp_${Date.now()}`,
      status: 'sent',
      createdAt: now
    };

    this.dispatches.unshift(newDispatch);
    this.saveState();
    return newDispatch;
  }

  public async sendBatchVolunteerDispatches(
    volunteerIds: string[],
    dispatchData: Omit<VolunteerDispatchRequest, 'id' | 'createdAt' | 'status' | 'volunteerId' | 'volunteerName'>
  ): Promise<VolunteerDispatchRequest[]> {
    const results: VolunteerDispatchRequest[] = [];
    for (const volId of volunteerIds) {
      const vol = this.volunteers.find(v => v.id === volId);
      if (!vol) continue;
      const res = await this.sendVolunteerDispatch({
        ...dispatchData,
        volunteerId: vol.id,
        volunteerName: vol.fullName,
        governorate: vol.governorate,
        city: dispatchData.city || vol.city,
        address: dispatchData.address || vol.neighborhood
      });
      results.push(res);
    }
    return results;
  }

  public getVolunteerDispatches(volunteerId: string): VolunteerDispatchRequest[] {
    return this.dispatches.filter(d => d.volunteerId === volunteerId);
  }

  public async updateDispatchStatus(
    dispatchId: string, 
    status: 'accepted' | 'declined' | 'completed'
  ): Promise<VolunteerDispatchRequest | null> {
    const index = this.dispatches.findIndex(d => d.id === dispatchId);
    if (index === -1) return null;

    if (isSupabaseConfigured && supabase) {
      try {
        await supabase
          .from('volunteer_dispatches')
          .update({ status })
          .eq('id', dispatchId);
      } catch (e) {}
    }

    this.dispatches[index] = {
      ...this.dispatches[index],
      status
    };

    if (status === 'completed' || status === 'accepted') {
      const volIndex = this.volunteers.findIndex(v => v.id === this.dispatches[index].volunteerId);
      if (volIndex !== -1 && status === 'completed') {
        this.volunteers[volIndex].totalAssistsCount += 1;
      }
    }

    this.saveState();
    return this.dispatches[index];
  }

  // ====================================================================
  // NOTIFICATIONS
  // ====================================================================

  public async getNotifications(userId: string): Promise<AppNotification[]> {
    if (isSupabaseConfigured && supabase) {
      try {
        const { data, error } = await supabase
          .from('notifications')
          .select('*')
          .eq('user_id', userId)
          .order('created_at', { ascending: false });

        if (!error && data) {
          const mapped: AppNotification[] = data.map((row: any) => ({
            id: row.id,
            userId: row.user_id,
            type: row.type,
            titleAr: row.title_ar,
            titleFr: row.title_fr,
            bodyAr: row.body_ar,
            bodyFr: row.body_fr,
            relatedReportId: row.related_report_id,
            relatedAdoptionId: row.related_adoption_id,
            isRead: Boolean(row.is_read),
            createdAt: row.created_at
          }));
          this.notifications = mapped;
          return mapped;
        }
      } catch (e) {}
    }

    return this.notifications.filter(n => n.userId === userId);
  }

  public async markNotificationRead(id: string): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      try {
        await supabase.from('notifications').update({ is_read: true }).eq('id', id);
      } catch (e) {}
    }

    const notif = this.notifications.find(n => n.id === id);
    if (notif) {
      notif.isRead = true;
      this.saveState();
    }
  }

  public async addNotification(notif: Omit<AppNotification, 'id' | 'createdAt' | 'isRead'>): Promise<void> {
    const now = new Date().toISOString();

    if (isSupabaseConfigured && supabase) {
      try {
        await supabase.from('notifications').insert({
          user_id: notif.userId,
          type: notif.type,
          title_ar: notif.titleAr,
          title_fr: notif.titleFr,
          body_ar: notif.bodyAr,
          body_fr: notif.bodyFr,
          related_report_id: notif.relatedReportId || null,
          related_adoption_id: notif.relatedAdoptionId || null,
          is_read: false
        });
      } catch (e) {}
    }

    const newNotif: AppNotification = {
      ...notif,
      id: `notif_${Date.now()}_${Math.random().toString(36).substring(2, 5)}`,
      isRead: false,
      createdAt: now
    };

    this.notifications.unshift(newNotif);
    this.saveState();
  }

  // Synchronous cached accessors
  public getAllReports(): AnimalReport[] {
    return [...this.reports];
  }

  public getAllAdoptions(): AdoptionListing[] {
    return [...this.adoptions];
  }

  public getAllApplications(): AdoptionApplication[] {
    return [...this.applications];
  }

  public getUserNotifications(userId: string): AppNotification[] {
    return this.notifications.filter(n => n.userId === userId);
  }

  public getAllDispatches(): any[] {
    return [...this.dispatches];
  }

  public getVolunteerById(volunteerId: string): VolunteerProfile | undefined {
    return this.volunteers.find(v => v.id === volunteerId);
  }

  public getVolunteerByUserId(userId: string): VolunteerProfile | undefined {
    return this.volunteers.find(v => v.userId === userId);
  }

  public async updateVolunteerProfile(volunteerId: string, updates: Partial<VolunteerProfile>): Promise<VolunteerProfile | null> {
    const idx = this.volunteers.findIndex(v => v.id === volunteerId);
    if (idx === -1) return null;
    this.volunteers[idx] = { ...this.volunteers[idx], ...updates, updatedAt: new Date().toISOString() };
    if (isSupabaseConfigured && supabase) {
      const fullPayload: any = {};
      if (updates.fullName !== undefined) fullPayload.full_name = updates.fullName;
      if (updates.phone !== undefined) fullPayload.phone = updates.phone;
      if (updates.governorate !== undefined) fullPayload.governorate = updates.governorate;
      if (updates.city !== undefined) fullPayload.city = updates.city;
      if (updates.neighborhood !== undefined) fullPayload.neighborhood = updates.neighborhood;
      if (updates.lat !== undefined) fullPayload.lat = updates.lat;
      if (updates.lng !== undefined) fullPayload.lng = updates.lng;
      if (updates.coverageRadiusKm !== undefined) fullPayload.coverage_radius_km = updates.coverageRadiusKm;
      if (updates.roles !== undefined) fullPayload.roles = updates.roles;
      if (updates.hasVehicle !== undefined) fullPayload.has_vehicle = updates.hasVehicle;
      if (updates.vehicleType !== undefined) fullPayload.vehicle_type = updates.vehicleType;
      if (updates.accommodationSpace !== undefined) fullPayload.accommodation_space = updates.accommodationSpace;
      if (updates.hasGarden !== undefined) fullPayload.has_garden = updates.hasGarden;
      if (updates.accommodationCapacity !== undefined) fullPayload.accommodation_capacity = updates.accommodationCapacity;
      if (updates.accommodationDuration !== undefined) fullPayload.accommodation_duration = updates.accommodationDuration;
      if (updates.shelterCapacityNote !== undefined) fullPayload.shelter_capacity_note = updates.shelterCapacityNote;
      if (updates.otherHelpDetails !== undefined) fullPayload.other_help_details = updates.otherHelpDetails;
      if (updates.experienceNote !== undefined) fullPayload.experience_note = updates.experienceNote;
      if (updates.isVeterinarian !== undefined) fullPayload.is_veterinarian = updates.isVeterinarian;
      if (updates.vetCapabilities !== undefined) fullPayload.vet_capabilities = updates.vetCapabilities;
      if (updates.vetLicenseNumber !== undefined) fullPayload.vet_license_number = updates.vetLicenseNumber;
      if (updates.availableDays !== undefined) fullPayload.available_days = updates.availableDays;
      if (updates.availableHours !== undefined) fullPayload.available_hours = updates.availableHours;
      if (updates.weeklyHoursApprox !== undefined) fullPayload.weekly_hours_approx = updates.weeklyHoursApprox;
      if (updates.weekdayAvailable !== undefined) fullPayload.weekday_available = updates.weekdayAvailable;
      if (updates.weekendAvailable !== undefined) fullPayload.weekend_available = updates.weekendAvailable;
      if (updates.emergencyAvailable !== undefined) fullPayload.emergency_available = updates.emergencyAvailable;
      if (updates.nighttimeContactAllowed !== undefined) fullPayload.nighttime_contact_allowed = updates.nighttimeContactAllowed;
      if (updates.isAvailable !== undefined) fullPayload.is_available = updates.isAvailable;
      if (updates.availability !== undefined) fullPayload.availability = updates.availability;

      try {
        const res = await supabase.from('volunteer_profiles').update(fullPayload).eq('id', volunteerId);
        if (res.error && /column .* does not exist/i.test(res.error.message || '')) {
          await supabase.from('volunteer_profiles').update({
            full_name: updates.fullName,
            phone: updates.phone,
            city: updates.city,
            neighborhood: updates.neighborhood,
            roles: updates.roles,
            has_vehicle: updates.hasVehicle,
            vehicle_type: updates.vehicleType,
            availability: updates.availability
          }).eq('id', volunteerId);
        }
      } catch (e) {}
    }
    this.saveState();
    return this.volunteers[idx];
  }

  public async updateAdoptionApplicationStatus(applicationId: string, status: any, notes?: string): Promise<boolean> {
    const idx = this.applications.findIndex(a => a.id === applicationId);
    if (idx !== -1) {
      this.applications[idx].status = status;
      this.saveState();
    }
    if (isSupabaseConfigured && supabase) {
      try {
        await supabase.from('adoption_applications').update({ status }).eq('id', applicationId);
      } catch (e) {}
    }
    return true;
  }

  public async acceptResponsibility(reportId: string, responderId: string, notes?: string): Promise<AnimalReport | null> {
    const responder = this.responders.find(r => r.id === responderId);
    if (!responder || responder.responderType !== 'association' || responder.verificationStatus !== 'verified') {
      return null;
    }

    const res = await this.acceptReportResponsibility(reportId, responder, notes);
    if (res.success) {
      return this.reports.find(r => r.id === reportId) || null;
    }
    return null;
  }

  public async inviteCollaborator(
    reportId: string,
    responderId: string,
    role: string = 'veterinary_care',
    note?: string,
    invitedByUserId?: string
  ): Promise<boolean> {
    if (!reportId || !responderId) return false;
    if (isSupabaseConfigured && supabase) {
      try {
        const authUserRes = invitedByUserId ? null : await supabase.auth.getUser();
        const actorId = invitedByUserId || authUserRes?.data?.user?.id;
        if (!actorId) return false;

        const { error } = await supabase.from('report_collaborators').insert({
          report_id: reportId,
          responder_id: responderId,
          requested_role: role,
          status: 'pending',
          invited_by: actorId,
          notes: note || null
        });
        if (error) {
          console.error('Supabase inviteCollaborator error:', error);
          return false;
        }
        this.saveState();
        return true;
      } catch (err) {
        console.error('inviteCollaborator failed:', err);
        return false;
      }
    }
    return false;
  }

  /**
   * Persists a follow-up / coordination update in Supabase `report_updates`.
   * NEVER shows success or mutates report ownership/status before DB confirmation.
   */
  public async addReportUpdate(
    updateData: {
      reportId: string;
      authorId: string;
      authorName: string;
      authorResponderId?: string;
      authorVolunteerId?: string;
      authorRole?: 'citizen' | 'responder' | 'volunteer' | 'system';
      authorType?: 'association' | 'veterinarian' | 'volunteer' | 'citizen' | 'system';
      updateType?: ReportUpdateType;
      title?: string;
      content: string;
      mediaUrls?: string[];
      photos?: string[];
      isPublic?: boolean;
    }
  ): Promise<{ success: boolean; update?: ReportUpdate; error?: string }> {
    const reportId = updateData?.reportId;
    const trimmedContent = (updateData?.content || '').trim();

    if (!reportId || !trimmedContent) {
      return { success: false, error: 'يرجى كتابة محتوى التحديث قبل الإرسال.' };
    }

    if (!updateData?.authorId) {
      return { success: false, error: 'يرجى تسجيل الدخول لإرسال التحديث.' };
    }

    const mediaList = updateData?.mediaUrls || updateData?.photos || [];
    const updateType: ReportUpdateType = updateData?.updateType || 'comment';
    const isPublic = updateData?.isPublic ?? true;
    const title = updateData?.title?.trim() || 'تحديث ومتابعة ميدانية';

    if (isSupabaseConfigured && supabase) {
      try {
        const fullPayload: any = {
          report_id: reportId,
          author_id: updateData.authorId,
          author_responder_id: updateData.authorResponderId || null,
          author_volunteer_id: updateData.authorVolunteerId || null,
          author_role: updateData.authorRole || (updateData.authorResponderId ? 'responder' : (updateData.authorVolunteerId ? 'volunteer' : 'citizen')),
          author_name: updateData.authorName || null,
          update_type: updateType,
          title,
          content: trimmedContent,
          media_urls: mediaList,
          is_public: isPublic
        };

        let res = await supabase
          .from('report_updates')
          .insert(fullPayload)
          .select('*')
          .single();

        // Fallback if Phase 01/02 optional columns are not yet applied in Supabase
        if (res.error && /column .* does not exist/i.test(res.error.message || '')) {
          res = await supabase
            .from('report_updates')
            .insert({
              report_id: reportId,
              author_id: updateData.authorId,
              title,
              content: trimmedContent,
              media_urls: mediaList,
              is_public: isPublic
            })
            .select('*')
            .single();
        }

        if (res.error || !res.data) {
          console.error('Supabase addReportUpdate error:', res.error);
          return {
            success: false,
            error: res.error?.message || 'تعذر إرسال التحديث، يرجى المحاولة مرة أخرى'
          };
        }

        const insertedRow = res.data;
        const confirmedUpdate: ReportUpdate = {
          id: insertedRow.id,
          reportId: insertedRow.report_id,
          authorId: insertedRow.author_id,
          authorResponderId: insertedRow.author_responder_id || updateData.authorResponderId || undefined,
          authorVolunteerId: insertedRow.author_volunteer_id || updateData.authorVolunteerId || undefined,
          authorName: updateData.authorName || insertedRow.author_name || 'غير متوفر',
          authorRole: updateData.authorRole || (updateData.authorResponderId ? 'responder' : (updateData.authorVolunteerId ? 'volunteer' : 'citizen')),
          authorType: updateData.authorType || (updateData.authorVolunteerId ? 'volunteer' : 'association'),
          updateType: (insertedRow.update_type || updateType) as ReportUpdateType,
          title: insertedRow.title || title,
          content: insertedRow.content || trimmedContent,
          mediaUrls: Array.isArray(insertedRow.media_urls) ? insertedRow.media_urls : mediaList,
          isPublic: insertedRow.is_public ?? isPublic,
          createdAt: insertedRow.created_at
        };

        // Update cache only AFTER DB confirms insertion (deduplicated by ID)
        const rep = this.reports.find(r => r.id === reportId);
        if (rep) {
          const existingList = rep.publicUpdates || [];
          if (!existingList.some(u => u.id === confirmedUpdate.id)) {
            rep.publicUpdates = [...existingList, confirmedUpdate];
          }
          this.saveState();
        }

        return { success: true, update: confirmedUpdate };
      } catch (err: any) {
        console.error('addReportUpdate exception:', err);
        return {
          success: false,
          error: err?.message || 'تعذر إرسال التحديث، يرجى المحاولة مرة أخرى'
        };
      }
    }

    return {
      success: false,
      error: 'تعذر الاتصال بقاعدة البيانات لإرسال التحديث.'
    };
  }

  // Optional per-animal outcome tracking for multi-animal emergency reports
  public async updateAnimalOutcomes(
    reportId: string,
    outcomes: AnimalOutcome[]
  ): Promise<boolean> {
    const idx = this.reports.findIndex(r => r.id === reportId);
    if (idx !== -1) {
      this.reports[idx] = { ...this.reports[idx], animalOutcomes: outcomes, updatedAt: new Date().toISOString() };
      this.saveState();
    }
    if (isSupabaseConfigured && supabase) {
      try {
        const { error } = await supabase
          .from('reports')
          .update({ animal_outcomes: outcomes, updated_at: new Date().toISOString() })
          .eq('id', reportId);
        return !error;
      } catch {
        return false;
      }
    }
    return true;
  }

  // ====================================================================
  // SURRENDER REQUESTS (Private submission to same-city approved associations)
  // ====================================================================

  public async getSurrenderRequests(userId?: string): Promise<SurrenderRequest[]> {
    if (isSupabaseConfigured && supabase) {
      try {
        let query = supabase
          .from('surrender_requests')
          .select('*')
          .order('created_at', { ascending: false });
        if (userId) {
          query = query.eq('user_id', userId);
        }
        const { data, error } = await query;
        if (!error && data) {
          const mapped: SurrenderRequest[] = data.map((row: any) => ({
            id: row.id,
            userId: row.user_id,
            requesterName: row.requester_name,
            requesterPhone: row.requester_phone,
            animalType: row.animal_type,
            animalName: row.animal_name || undefined,
            ageText: row.age_text || undefined,
            healthNotes: row.health_notes || undefined,
            reason: row.reason || '',
            governorate: row.governorate,
            city: row.city,
            neighborhood: row.neighborhood || undefined,
            photos: Array.isArray(row.photos) ? row.photos : [],
            status: (row.status || 'pending') as SurrenderStatus,
            handlingAssociationId: row.handling_association_id || undefined,
            handlingAssociationName:
              this.responders.find(r => r.id === row.handling_association_id)?.name || undefined,
            associationNotes: row.association_notes || undefined,
            createdAt: row.created_at,
            updatedAt: row.updated_at
          }));
          if (!userId) {
            this.surrenderRequests = mapped;
            this.saveState();
          }
          return mapped;
        }
      } catch (e) {}
    }
    return userId
      ? this.surrenderRequests.filter(s => s.userId === userId)
      : [...this.surrenderRequests];
  }

  public getAllSurrenderRequests(): SurrenderRequest[] {
    return [...this.surrenderRequests];
  }

  public async createSurrenderRequest(
    input: Omit<SurrenderRequest, 'id' | 'status' | 'createdAt' | 'updatedAt'>
  ): Promise<{ success: boolean; request?: SurrenderRequest; error?: string }> {
    const now = new Date().toISOString();
    let created: SurrenderRequest | null = null;

    if (isSupabaseConfigured && supabase) {
      try {
        const { data, error } = await supabase
          .from('surrender_requests')
          .insert({
            user_id: input.userId,
            requester_name: input.requesterName,
            requester_phone: input.requesterPhone,
            animal_type: input.animalType,
            animal_name: input.animalName || null,
            age_text: input.ageText || null,
            health_notes: input.healthNotes || null,
            reason: input.reason,
            governorate: input.governorate,
            city: input.city,
            neighborhood: input.neighborhood || null,
            photos: input.photos || [],
            status: 'pending'
          })
          .select()
          .single();

        if (error) {
          return { success: false, error: error.message || 'تعذر حفظ طلب التخلي.' };
        }
        if (data) {
          created = {
            ...input,
            id: data.id,
            status: 'pending',
            createdAt: data.created_at || now,
            updatedAt: data.updated_at || now
          };
        }
      } catch (err: any) {
        return { success: false, error: err?.message || 'تعذر حفظ طلب التخلي.' };
      }
    } else {
      created = {
        ...input,
        id: `sur_${Date.now()}`,
        status: 'pending',
        createdAt: now,
        updatedAt: now
      };
    }

    if (created) {
      this.surrenderRequests.unshift(created);
      // Notify approved associations in the same governorate/city privately
      const cityNorm = (created.city || '').trim().toLowerCase();
      const targetAssocs = this.responders.filter(r =>
        r.responderType === 'association' &&
        r.verificationStatus === 'verified' &&
        r.governoratesServed?.includes(created!.governorate) &&
        ((r.citiesServed || []).length === 0 || (r.citiesServed || []).some(c => c.trim().toLowerCase() === cityNorm))
      );
      for (const assoc of targetAssocs) {
        await this.addNotification({
          userId: assoc.userId,
          type: 'surrender_request_received',
          titleAr: `طلب تخلي عن حيوان في ${created.city}`,
          titleFr: `Demande d'abandon à ${created.city}`,
          bodyAr: `طلب من ${created.requesterName} (${created.animalName || created.animalType}) - السبب: ${created.reason.substring(0, 80)}`,
          bodyFr: `Demande de ${created.requesterName}`
        });
      }
      this.saveState();
      return { success: true, request: created };
    }
    return { success: false, error: 'تعذر حفظ طلب التخلي.' };
  }

  public async updateSurrenderRequestStatus(
    requestId: string,
    status: SurrenderStatus,
    association?: { id: string; name: string },
    associationNotes?: string
  ): Promise<boolean> {
    const now = new Date().toISOString();
    const idx = this.surrenderRequests.findIndex(s => s.id === requestId);
    if (isSupabaseConfigured && supabase) {
      try {
        const { error } = await supabase
          .from('surrender_requests')
          .update({
            status,
            handling_association_id: association?.id || null,
            association_notes: associationNotes || null,
            updated_at: now
          })
          .eq('id', requestId);
        if (error) return false;
      } catch {
        return false;
      }
    }
    if (idx !== -1) {
      const target = this.surrenderRequests[idx];
      this.surrenderRequests[idx] = {
        ...target,
        status,
        handlingAssociationId: association?.id || target.handlingAssociationId,
        handlingAssociationName: association?.name || target.handlingAssociationName,
        associationNotes: associationNotes ?? target.associationNotes,
        updatedAt: now
      };
      await this.addNotification({
        userId: target.userId,
        type: 'surrender_status_updated',
        titleAr: 'تحديث على طلب التخلي عن حيوانك',
        titleFr: 'Mise à jour de votre demande d’abandon',
        bodyAr: `${association?.name ? `${association.name}: ` : ''}${associationNotes || `تم تحديث حالة الطلب إلى ${status}.`}`,
        bodyFr: associationNotes || `Statut: ${status}`
      });
      this.saveState();
    }
    return true;
  }

  // ====================================================================
  // ADMIN DIRECTORY, VET VOLUNTEER VERIFICATION & 30-DAY ARCHIVING
  // ====================================================================

  public async reviewVetVolunteerStatus(
    volunteerId: string,
    status: 'verified' | 'rejected' | 'pending',
    notes?: string
  ): Promise<boolean> {
    const now = new Date().toISOString();
    if (isSupabaseConfigured && supabase) {
      try {
        const { error } = await supabase
          .from('volunteer_profiles')
          .update({
            vet_verification_status: status,
            updated_at: now
          })
          .eq('id', volunteerId);
        if (error) return false;
      } catch {
        return false;
      }
    }
    const idx = this.volunteers.findIndex(v => v.id === volunteerId);
    if (idx !== -1) {
      this.volunteers[idx] = {
        ...this.volunteers[idx],
        vetVerificationStatus: status,
        updatedAt: now
      };
      await this.addNotification({
        userId: this.volunteers[idx].userId,
        type: status === 'verified' ? 'responder_approved' : 'responder_rejected',
        titleAr: status === 'verified' ? 'تم توثيق مؤهلاتك البيطرية كمتطوع' : 'تحديث حول طلب توثيق الصفة البيطرية',
        titleFr: status === 'verified' ? 'Qualifications vétérinaires vérifiées' : 'Mise à jour de la vérification vétérinaire',
        bodyAr: notes || (status === 'verified' ? 'تظهر شارة الطبيب البيطري المتطوع الموثّق الآن على ملفك.' : 'يرجى استكمال رقم الترخيص أو الوثائق.'),
        bodyFr: notes || ''
      });
      this.saveState();
    }
    return true;
  }

  public async getAllUsersForAdmin(): Promise<UserProfile[]> {
    if (isSupabaseConfigured && supabase) {
      try {
        const { data, error } = await supabase
          .from('profiles')
          .select('*')
          .order('created_at', { ascending: false });
        if (!error && data) {
          return data.map((row: any) => ({
            id: row.id,
            role: row.role,
            fullName: row.full_name || '',
            phone: row.phone || '',
            phoneVerified: Boolean(row.phone_verified),
            email: row.email || undefined,
            governorate: row.governorate || '',
            city: row.city || '',
            neighborhood: row.neighborhood || undefined,
            isAdmin: Boolean(row.is_admin),
            volunteerEnabled: Boolean(row.volunteer_enabled),
            languagePreference: (row.language_preference === 'fr' ? 'fr' : 'ar') as 'ar' | 'fr',
            createdAt: row.created_at,
            updatedAt: row.updated_at || row.created_at
          }));
        }
      } catch {}
    }
    return [];
  }

  public getArchivedReports(): AnimalReport[] {
    return this.reports.filter(r => isReportArchived(r));
  }

  public async archiveExpiredReports(): Promise<number> {
    if (isSupabaseConfigured && supabase) {
      try {
        const { data, error } = await supabase.rpc('archive_expired_resolved_reports');
        if (!error && typeof data === 'number') {
          await this.getReports();
          return data;
        }
      } catch {}
    }
    return this.reports.filter(r => isReportArchived(r)).length;
  }

  public async registerResponder(responderData: any): Promise<ResponderProfile> {
    // Associations ALWAYS start as 'pending' until approved by an administrator
    const newResp: ResponderProfile = {
      id: `resp_${Date.now()}`,
      userId: responderData.userId || `user_${Date.now()}`,
      responderType: 'association',
      verificationStatus: 'pending',
      name: responderData.name || 'جمعية قيد المراجعة',
      description: responderData.description || '',
      email: responderData.email || '',
      phone: responderData.phone || '',
      governoratesServed: responderData.governoratesServed || ['damascus'],
      citiesServed: responderData.citiesServed || ['دمشق'],
      servicesOffered: responderData.servicesOffered || [],
      availability: 'available',
      createdAt: new Date().toISOString()
    };
    this.responders.push(newResp);
    this.saveState();
    return newResp;
  }

  public getPublicStats() {
    return {
      rescuesCount: this.reports.length,
      adoptionsCount: this.adoptions.length,
      volunteersCount: this.volunteers.length,
      governoratesCount: 14
    };
  }
}

export const dataService = new DataService();
