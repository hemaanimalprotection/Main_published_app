import React, { createContext, useContext, useState, useEffect } from 'react';
import { UserProfile, ResponderProfile, VolunteerProfile, UserRole, AccountType } from '../types';
import { dataService } from '../services/dataService';
import { supabase, isSupabaseConfigured } from '../services/supabase';
import { isEmailAddress, normalizePhoneNumber } from '../utils/countryData';

export type AuthExperience = 'public' | 'citizen' | 'responder' | 'volunteer';

export interface SignUpParams {
  role: 'citizen' | 'association' | 'veterinarian' | 'volunteer';
  contactMethod: 'email' | 'phone';
  email?: string;
  phone?: string;
  password: string;
  fullName: string;
  governorate: string;
  city: string;
  neighborhood?: string;
  
  // Association / Vet specific
  orgName?: string;
  contactPerson?: string;
  clinicName?: string;
  clinicAddress?: string;
  specialty?: string;
  registrationNumber?: string;
  servicesOffered?: string[];
  documentFile?: {
    name: string;
    type: string;
    dataUrl: string;
    sizeKb?: number;
  };
  
  // Volunteer specific (unified onboarding incl. optional vet capabilities)
  selectedRoles?: any[];
  lat?: number;
  lng?: number;
  coverageRadiusKm?: number;
  hasVehicle?: boolean;
  vehicleType?: string;
  accommodationSpace?: string;
  hasGarden?: boolean;
  accommodationCapacity?: number;
  accommodationDuration?: string;
  shelterCapacityNote?: string;
  otherHelpDetails?: string;
  isVeterinarian?: boolean;
  vetCapabilities?: string[];
  vetLicenseNumber?: string;
  availableDays?: string[];
  availableHours?: string;
  weeklyHoursApprox?: number;
  weekdayAvailable?: boolean;
  weekendAvailable?: boolean;
  emergencyAvailable?: boolean;
  nighttimeContactAllowed?: boolean;
  isAvailable?: boolean;
  availability?: 'available' | 'emergency_on_call' | 'weekends_only' | 'busy';
  experienceNote?: string;
}

interface AuthContextType {
  user: UserProfile | null;
  responderProfile: ResponderProfile | null;
  volunteerProfile: VolunteerProfile | null;
  accountType: AccountType | null;
  experience: AuthExperience;
  isAuthenticated: boolean;
  isAdmin: boolean;
  isCitizen: boolean;
  isAssociation: boolean;
  isVeterinarian: boolean;
  isVolunteer: boolean;
  isResponder: boolean;
  isVerifiedResponder: boolean;
  isPendingResponder: boolean;
  isApprovedAssociation: boolean;
  isPendingAssociation: boolean;
  isApprovedVeterinarian: boolean;
  canAccessOperationsRoom: boolean;
  needsRoleSetup: boolean;
  activateVolunteerProfile: (onboarding: any) => Promise<{ success: boolean; message?: string }>;

  // Universal Single Sign-In
  signIn: (identifier: string, password: string) => Promise<{
    success: boolean;
    role?: UserRole;
    accountType?: AccountType;
    isPending?: boolean;
    needsRoleSetup?: boolean;
    message?: string;
  }>;

  // Role-selected Registration
  signUp: (params: SignUpParams) => Promise<{
    success: boolean;
    role?: UserRole;
    accountType?: AccountType;
    requiresEmailConfirmation?: boolean;
    requiresPhoneOtp?: boolean;
    message?: string;
  }>;

  // Password Recovery
  sendPasswordResetEmail: (email: string) => Promise<{ success: boolean; message?: string }>;
  sendPasswordResetPhoneOtp: (phone: string) => Promise<{ success: boolean; message?: string }>;
  verifyPasswordResetOtp: (phone: string, token: string) => Promise<{ success: boolean; message?: string }>;
  completePasswordReset: (newPassword: string) => Promise<{ success: boolean; message?: string }>;

  // Account Role Setup (when account exists with no valid role)
  completeAccountRoleSetup: (
    role: 'citizen' | 'association' | 'veterinarian' | 'volunteer',
    extraDetails: any
  ) => Promise<{ success: boolean; message?: string }>;

  logout: () => void;
  updateUserProfile: (updates: Partial<UserProfile>) => void;

  // Legacy compatibility adapters
  loginAsCitizen: (phone: string, name: string, governorate?: string, city?: string) => Promise<void>;
  loginAsResponder: (responderId: string) => Promise<void>;
  registerAndLoginResponder: (data: Omit<ResponderProfile, 'id' | 'createdAt' | 'verificationStatus'>) => Promise<ResponderProfile>;
  loginAsVolunteer: (volunteerId: string) => Promise<void>;
  requestPhoneOtp: (phone: string) => Promise<{ success: boolean; code?: string; message?: string }>;
  verifyPhoneOtp: (phone: string, code: string) => Promise<{ success: boolean; message?: string }>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Preserve existing account from local storage
  const [user, setUser] = useState<UserProfile | null>(() => {
    const saved = localStorage.getItem('hema_auth_user') || localStorage.getItem('mawa_auth_user');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed?.id === 'usr_citizen_01') {
          localStorage.removeItem('mawa_auth_user');
          localStorage.removeItem('hema_auth_user');
          return null;
        }
        return parsed;
      } catch (e) {
        return null;
      }
    }
    return null;
  });

  const [responderProfile, setResponderProfile] = useState<ResponderProfile | null>(() => {
    const saved = localStorage.getItem('hema_auth_responder') || localStorage.getItem('mawa_auth_responder');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed?.id === 'resp_assoc_01' || parsed?.id === 'resp_vet_01' || parsed?.id === 'resp_assoc_02') {
          localStorage.removeItem('mawa_auth_responder');
          localStorage.removeItem('hema_auth_responder');
          return null;
        }
        return parsed;
      } catch (e) {
        return null;
      }
    }
    return null;
  });

  const [volunteerProfile, setVolunteerProfile] = useState<VolunteerProfile | null>(() => {
    const saved = localStorage.getItem('hema_auth_volunteer') || localStorage.getItem('mawa_auth_volunteer');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed?.id === 'vol_01' || parsed?.id === 'vol_02' || parsed?.id === 'vol_03' || parsed?.id === 'vol_04') {
          localStorage.removeItem('mawa_auth_volunteer');
          localStorage.removeItem('hema_auth_volunteer');
          return null;
        }
        return parsed;
      } catch (e) {
        return null;
      }
    }
    return null;
  });

  // Track if current authenticated user has no valid role
  const [needsRoleSetup, setNeedsRoleSetup] = useState<boolean>(() => {
    if (user && (!user.role || !['citizen', 'responder', 'volunteer'].includes(user.role))) {
      return true;
    }
    return false;
  });

  const isAuthenticated = Boolean(user);
  const isAdmin = Boolean(user?.isAdmin);
  const isResponder = user?.role === 'responder';
  const isAssociation = Boolean(responderProfile?.responderType === 'association');
  const isPendingAssociation = Boolean(
    isAssociation && responderProfile?.verificationStatus === 'pending'
  );
  const isApprovedAssociation = Boolean(
    isAssociation && responderProfile?.verificationStatus === 'verified'
  );
  const isVolunteer = Boolean(
    !isAssociation &&
      (user?.role === 'volunteer' ||
        user?.volunteerEnabled ||
        Boolean(volunteerProfile) ||
        responderProfile?.responderType === 'veterinarian')
  );
  const isVeterinarian = Boolean(
    volunteerProfile?.isVeterinarian || responderProfile?.responderType === 'veterinarian'
  );
  const isApprovedVeterinarian = Boolean(
    volunteerProfile?.vetVerificationStatus === 'verified' ||
      (responderProfile?.responderType === 'veterinarian' &&
        responderProfile?.verificationStatus === 'verified')
  );
  // Strict 3-role Operations Room gate: approved associations, active volunteers (incl. vet volunteers), and admins ONLY
  const isVerifiedResponder = Boolean(isApprovedAssociation || isAdmin);
  const isPendingResponder = Boolean(isPendingAssociation && !isAdmin);
  const canAccessOperationsRoom = Boolean(isAdmin || isApprovedAssociation || isVolunteer);

  // Strictly 3 user-facing account experiences: citizen | volunteer | association
  const accountType: AccountType | null = !user
    ? null
    : isAssociation
      ? 'association'
      : isVolunteer
        ? 'volunteer'
        : 'citizen';

  const isCitizen = accountType === 'citizen';

  const experience: AuthExperience = !user
    ? 'public'
    : isAssociation
      ? 'responder'
      : isVolunteer
        ? 'volunteer'
        : 'citizen';

  const saveAuth = (
    newUser: UserProfile | null, 
    newResponder: ResponderProfile | null = null,
    newVolunteer: VolunteerProfile | null = null
  ) => {
    setUser(newUser);
    setResponderProfile(newResponder);
    setVolunteerProfile(newVolunteer);

    if (newUser) {
      const roleValid = newUser.role && ['citizen', 'responder', 'volunteer'].includes(newUser.role);
      setNeedsRoleSetup(!roleValid);
      localStorage.setItem('hema_auth_user', JSON.stringify(newUser));
      localStorage.setItem('mawa_auth_user', JSON.stringify(newUser));
    } else {
      setNeedsRoleSetup(false);
      localStorage.removeItem('hema_auth_user');
      localStorage.removeItem('mawa_auth_user');
    }

    if (newResponder) {
      localStorage.setItem('hema_auth_responder', JSON.stringify(newResponder));
      localStorage.setItem('mawa_auth_responder', JSON.stringify(newResponder));
    } else {
      localStorage.removeItem('hema_auth_responder');
      localStorage.removeItem('mawa_auth_responder');
    }

    if (newVolunteer) {
      localStorage.setItem('hema_auth_volunteer', JSON.stringify(newVolunteer));
      localStorage.setItem('mawa_auth_volunteer', JSON.stringify(newVolunteer));
    } else {
      localStorage.removeItem('hema_auth_volunteer');
      localStorage.removeItem('mawa_auth_volunteer');
    }
  };

  const logout = () => {
    if (isSupabaseConfigured && supabase) {
      supabase.auth.signOut().catch(() => {});
    }
    saveAuth(null, null, null);
  };

  // Helper to fetch user details and role from database
  const loadProfileForUser = async (userId: string, authUserMeta?: any): Promise<{
    userProfile: UserProfile | null;
    responder: ResponderProfile | null;
    volunteer: VolunteerProfile | null;
    needsRole: boolean;
  }> => {
    if (isSupabaseConfigured && supabase) {
      try {
        const { data: profileRow } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', userId)
          .single();

        let profileRowData = profileRow;

        // If profile row doesn't exist, create it from auth metadata
        if (!profileRowData) {
          const isAssocInit = Boolean(
            authUserMeta?.intended_usage === 'association' ||
            authUserMeta?.account_type === 'association' ||
            authUserMeta?.responder_type === 'association' ||
            authUserMeta?.org_name
          );
          const isVetInit = Boolean(
            authUserMeta?.intended_usage === 'veterinarian' ||
            authUserMeta?.account_type === 'veterinarian' ||
            authUserMeta?.clinic_name
          );
          const isVolInit = Boolean(
            authUserMeta?.intended_usage === 'volunteer' ||
            authUserMeta?.account_type === 'volunteer' ||
            authUserMeta?.role === 'volunteer' ||
            (Array.isArray(authUserMeta?.selected_roles) && authUserMeta.selected_roles.length > 0)
          );
          const initialRole: UserRole = isAssocInit || isVetInit || authUserMeta?.role === 'responder'
            ? 'responder'
            : isVolInit
              ? 'volunteer'
              : 'citizen';

          const { data: createdProf } = await supabase.from('profiles').upsert({
            id: userId,
            role: initialRole,
            volunteer_enabled: isVolInit,
            full_name: authUserMeta?.full_name || authUserMeta?.org_name || 'مستخدم مسجل',
            email: authUserMeta?.email,
            phone: authUserMeta?.phone || '',
            governorate: authUserMeta?.governorate || 'damascus',
            city: authUserMeta?.city || 'دمشق',
            neighborhood: authUserMeta?.neighborhood || '',
            language_preference: 'ar'
          }).select().single();

          if (createdProf) {
            profileRowData = createdProf;
          }
        }

        if (profileRowData) {
          let role = profileRowData.role as UserRole;
          let responder: ResponderProfile | null = null;
          let volunteer: VolunteerProfile | null = null;

          // Trust authoritative database profiles.role & responder_profiles.verification_status
          const { data: respRow } = await supabase
            .from('responder_profiles')
            .select('*, responder_documents(*)')
            .eq('user_id', userId)
            .maybeSingle();

          const isAssocMeta = Boolean(
            authUserMeta?.intended_usage === 'association' ||
            authUserMeta?.account_type === 'association' ||
            authUserMeta?.responder_type === 'association'
          );

          if (respRow) {
            role = 'responder';
            responder = {
              id: respRow.id,
              userId: respRow.user_id,
              responderType: respRow.responder_type,
              // NEVER auto-approve associations — strictly trust DB verification_status
              verificationStatus: respRow.verification_status || 'pending',
              name: respRow.name || profileRowData.full_name || 'جمعية حماية الحيوان',
              title: respRow.title || (respRow.responder_type === 'association' ? 'جمعية حماية الحيوان' : 'متطوع بيطري'),
              specialty: respRow.specialty,
              description: respRow.description || '',
              responsibleContactPerson: respRow.responsible_contact_person || '',
              email: respRow.email || profileRowData.email,
              phone: respRow.phone || profileRowData.phone,
              governoratesServed: (respRow.governorates_served && respRow.governorates_served.length > 0)
                ? respRow.governorates_served
                : [profileRowData.governorate || 'damascus'],
              citiesServed: (respRow.cities_served && respRow.cities_served.length > 0)
                ? respRow.cities_served
                : [profileRowData.city || 'دمشق'],
              servicesOffered: respRow.services_offered || ['rescue'],
              clinicName: respRow.clinic_name,
              clinicAddress: respRow.clinic_address,
              registrationNumber: respRow.registration_number,
              supportingDocumentUrls: respRow.supporting_document_urls || [],
              rejectionReason: respRow.rejection_reason,
              reviewedAt: respRow.reviewed_at,
              reviewedBy: respRow.reviewed_by,
              documents: Array.isArray(respRow.responder_documents) ? respRow.responder_documents.map((d: any) => ({
                id: d.id,
                responderId: d.responder_id,
                documentType: d.document_type,
                fileUrl: d.file_url,
                fileName: d.file_name,
                fileSizeKb: d.file_size_kb,
                uploadedAt: d.uploaded_at
              })) : [],
              availability: respRow.availability || 'available',
              createdAt: respRow.created_at
            };
          } else if (role === 'responder' || isAssocMeta) {
            role = 'responder';
            const targetRespType = 'association';
            const targetStatus = 'pending'; // Always pending until admin approval
            const targetName = authUserMeta?.org_name?.trim() ||
              profileRowData.full_name?.trim() ||
              'جمعية حماية الحيوان';
            const targetContact = authUserMeta?.contact_person?.trim() || profileRowData.full_name?.trim() || '';
              const targetGov = profileRowData.governorate || authUserMeta?.governorate || 'damascus';
              const targetCity = profileRowData.city || authUserMeta?.city || 'دمشق';
              const targetRegNum = authUserMeta?.registration_number?.trim() || '';
              const targetServices = authUserMeta?.services_offered || ['rescue', 'veterinary_care', 'shelter'];

              try {
                const { data: newRespRow } = await supabase
                  .from('responder_profiles')
                  .insert({
                    user_id: userId,
                    responder_type: targetRespType,
                    verification_status: targetStatus,
                    name: targetName,
                    title: 'جمعية حماية الحيوان',
                    description: '',
                    responsible_contact_person: targetContact,
                    email: profileRowData.email || authUserMeta?.email || 'contact@hema.sy',
                    phone: profileRowData.phone || authUserMeta?.phone || '',
                    governorates_served: [targetGov],
                    cities_served: [targetCity],
                    services_offered: targetServices,
                    clinic_name: authUserMeta?.clinic_name,
                    clinic_address: authUserMeta?.clinic_address,
                    registration_number: targetRegNum,
                    availability: 'available'
                  })
                  .select('*, responder_documents(*)')
                  .maybeSingle();

                if (newRespRow) {
                  responder = {
                    id: newRespRow.id,
                    userId: newRespRow.user_id,
                    responderType: newRespRow.responder_type,
                    verificationStatus: targetStatus,
                    name: newRespRow.name,
                    title: newRespRow.title,
                    specialty: newRespRow.specialty,
                    description: newRespRow.description || '',
                    responsibleContactPerson: newRespRow.responsible_contact_person,
                    email: newRespRow.email,
                    phone: newRespRow.phone,
                    governoratesServed: newRespRow.governorates_served || [targetGov],
                    citiesServed: newRespRow.cities_served || [targetCity],
                    servicesOffered: newRespRow.services_offered || targetServices,
                    registrationNumber: newRespRow.registration_number,
                    documents: [],
                    availability: 'available',
                    createdAt: newRespRow.created_at
                  };
                }
              } catch (insErr) {
                console.warn('Auto-provisioning responder profile failed or already exists:', insErr);
              }

              // Keep role as responder while verification remains pending in DB
              if (profileRowData.role !== 'responder') {
                await supabase.from('profiles').update({ role: 'responder' }).eq('id', userId);
                profileRowData.role = 'responder';
              }
            }

          // Always check for volunteer profile regardless of role (Citizen + Volunteer capabilities)
          const isVolunteerMeta = Boolean(
            authUserMeta?.intended_usage === 'volunteer' ||
            authUserMeta?.account_type === 'volunteer' ||
            authUserMeta?.role === 'volunteer' ||
            (Array.isArray(authUserMeta?.selected_roles) && authUserMeta.selected_roles.length > 0)
          );

          const { data: volRow } = await supabase
            .from('volunteer_profiles')
            .select('*')
            .eq('user_id', userId)
            .maybeSingle();

          if (volRow) {
            volunteer = {
              id: volRow.id,
              userId: volRow.user_id,
              fullName: volRow.full_name,
              phone: volRow.phone,
              email: volRow.email,
              governorate: volRow.governorate,
              city: volRow.city,
              neighborhood: volRow.neighborhood,
              lat: volRow.lat ? Number(volRow.lat) : undefined,
              lng: volRow.lng ? Number(volRow.lng) : undefined,
              coverageRadiusKm: volRow.coverage_radius_km ? Number(volRow.coverage_radius_km) : 1,
              roles: volRow.roles || [],
              hasVehicle: Boolean(volRow.has_vehicle),
              vehicleType: volRow.vehicle_type,
              accommodationSpace: volRow.accommodation_space,
              hasGarden: Boolean(volRow.has_garden),
              accommodationCapacity: volRow.accommodation_capacity ? Number(volRow.accommodation_capacity) : undefined,
              accommodationDuration: volRow.accommodation_duration,
              shelterCapacityNote: volRow.shelter_capacity_note,
              otherHelpDetails: volRow.other_help_details,
              isVeterinarian: Boolean(volRow.is_veterinarian),
              vetCapabilities: Array.isArray(volRow.vet_capabilities) ? volRow.vet_capabilities : [],
              vetVerificationStatus: volRow.vet_verification_status || 'none',
              vetLicenseNumber: volRow.vet_license_number,
              availableDays: Array.isArray(volRow.available_days) ? volRow.available_days : [],
              availableHours: volRow.available_hours,
              weeklyHoursApprox: volRow.weekly_hours_approx ? Number(volRow.weekly_hours_approx) : undefined,
              weekdayAvailable: volRow.weekday_available ?? true,
              weekendAvailable: volRow.weekend_available ?? true,
              emergencyAvailable: Boolean(volRow.emergency_available),
              nighttimeContactAllowed: Boolean(volRow.nighttime_contact_allowed),
              isAvailable: volRow.is_available ?? (volRow.availability !== 'busy'),
              availability: volRow.availability || 'available',
              verificationStatus: volRow.verification_status || 'active',
              totalAssistsCount: volRow.total_assists_count || 0,
              rating: volRow.rating || 5.0,
              createdAt: volRow.created_at
            };
          } else if ((isVolunteerMeta || role === 'volunteer' || profileRowData.volunteer_enabled) && !responder) {
            // Self-heal: Volunteer signed in after email confirmation before volunteer_profiles row was created
            const targetRoles = Array.isArray(authUserMeta?.selected_roles) && authUserMeta.selected_roles.length > 0
              ? authUserMeta.selected_roles
              : ['transport'];
            try {
              const { data: newVolRow } = await supabase
                .from('volunteer_profiles')
                .insert({
                  user_id: userId,
                  full_name: profileRowData.full_name || authUserMeta?.full_name || 'متطوع ميداني',
                  phone: profileRowData.phone || authUserMeta?.phone || '',
                  email: profileRowData.email || authUserMeta?.email || undefined,
                  governorate: profileRowData.governorate || authUserMeta?.governorate || 'damascus',
                  city: profileRowData.city || authUserMeta?.city || 'دمشق',
                  neighborhood: profileRowData.neighborhood || authUserMeta?.neighborhood || '',
                  roles: targetRoles,
                  has_vehicle: Boolean(authUserMeta?.has_vehicle),
                  vehicle_type: authUserMeta?.vehicle_type || null,
                  shelter_capacity_note: authUserMeta?.shelter_capacity_note || null,
                  other_help_details: authUserMeta?.other_help_details || null,
                  experience_note: authUserMeta?.experience_note || null,
                  availability: authUserMeta?.availability || 'available',
                  verification_status: 'active',
                  total_assists_count: 0,
                  rating: 5.0
                })
                .select('*')
                .maybeSingle();

              if (newVolRow) {
                volunteer = {
                  id: newVolRow.id,
                  userId: newVolRow.user_id,
                  fullName: newVolRow.full_name,
                  phone: newVolRow.phone,
                  email: newVolRow.email,
                  governorate: newVolRow.governorate,
                  city: newVolRow.city,
                  neighborhood: newVolRow.neighborhood,
                  roles: newVolRow.roles || targetRoles,
                  hasVehicle: newVolRow.has_vehicle,
                  vehicleType: newVolRow.vehicle_type,
                  shelterCapacityNote: newVolRow.shelter_capacity_note,
                  otherHelpDetails: newVolRow.other_help_details,
                  availability: newVolRow.availability || 'available',
                  verificationStatus: newVolRow.verification_status || 'active',
                  totalAssistsCount: newVolRow.total_assists_count || 0,
                  rating: newVolRow.rating || 5.0,
                  createdAt: newVolRow.created_at
                };
              }
            } catch (volInsErr) {
              console.warn('Auto-provisioning volunteer profile failed or already exists:', volInsErr);
            }
          }

          // Ensure profiles row permanently keeps volunteer role & flag when confirmed
          if (!responder && (isVolunteerMeta || volunteer) && role !== 'volunteer') {
            role = 'volunteer';
            await supabase
              .from('profiles')
              .update({ role: 'volunteer', volunteer_enabled: true })
              .eq('id', userId);
            profileRowData.role = 'volunteer';
            profileRowData.volunteer_enabled = true;
          }

          // Determine admin privileges strictly from database state
          let isUserAdmin = Boolean(profileRowData.is_admin);

          if (!isUserAdmin) {
            const { data: adminRow } = await supabase
              .from('admin_users')
              .select('user_id')
              .eq('user_id', userId)
              .maybeSingle();
            if (adminRow) {
              isUserAdmin = true;
            }
          }

          const effectiveRole = responder ? 'responder' : role;
          const hasValidRole = Boolean(effectiveRole && ['citizen', 'responder', 'volunteer'].includes(effectiveRole));

          const userProfile: UserProfile = {
            id: profileRowData.id,
            role: hasValidRole ? effectiveRole : ('' as any),
            isAdmin: isUserAdmin,
            volunteerEnabled: Boolean(profileRowData.volunteer_enabled || volunteer),
            phone: profileRowData.phone || '',
            phoneVerified: profileRowData.phone_verified ?? false,
            fullName: responder?.name || profileRowData.full_name || 'مستخدم مسجل',
            email: profileRowData.email,
            governorate: profileRowData.governorate || 'damascus',
            city: profileRowData.city || 'دمشق',
            neighborhood: profileRowData.neighborhood || '',
            languagePreference: profileRowData.language_preference || 'ar',
            volunteerProfileId: volunteer?.id,
            createdAt: profileRowData.created_at || new Date().toISOString(),
            updatedAt: profileRowData.updated_at || new Date().toISOString()
          };

          return { userProfile, responder, volunteer, needsRole: !hasValidRole };
        }
      } catch (err) {
        console.error('Error fetching Supabase profile:', err);
      }
    }

    // Fallback if local/cached or meta available
    if (authUserMeta) {
      const isVolFallback = Boolean(
        authUserMeta.intended_usage === 'volunteer' ||
        authUserMeta.account_type === 'volunteer' ||
        authUserMeta.role === 'volunteer' ||
        (Array.isArray(authUserMeta.selected_roles) && authUserMeta.selected_roles.length > 0)
      );
      const metaRole = (isVolFallback ? 'volunteer' : authUserMeta.role) as UserRole;
      const hasValidRole = Boolean(metaRole && ['citizen', 'responder', 'volunteer'].includes(metaRole));
      const u: UserProfile = {
        id: userId,
        role: hasValidRole ? metaRole : ('' as any),
        volunteerEnabled: isVolFallback,
        phone: authUserMeta.phone || '',
        phoneVerified: true,
        fullName: authUserMeta.full_name || 'مستخدم مسجل',
        email: authUserMeta.email,
        governorate: authUserMeta.governorate || 'damascus',
        city: authUserMeta.city || 'دمشق',
        neighborhood: authUserMeta.neighborhood || '',
        languagePreference: 'ar',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      const fallbackVolunteer: VolunteerProfile | null = isVolFallback ? {
        id: `vol_${userId}`,
        userId,
        fullName: u.fullName,
        phone: u.phone,
        email: u.email,
        governorate: u.governorate,
        city: u.city,
        neighborhood: u.neighborhood,
        roles: Array.isArray(authUserMeta.selected_roles) && authUserMeta.selected_roles.length > 0
          ? authUserMeta.selected_roles
          : ['transport'],
        hasVehicle: Boolean(authUserMeta.has_vehicle),
        vehicleType: authUserMeta.vehicle_type,
        shelterCapacityNote: authUserMeta.shelter_capacity_note,
        otherHelpDetails: authUserMeta.other_help_details,
        availability: authUserMeta.availability || 'available',
        verificationStatus: 'active',
        totalAssistsCount: 0,
        rating: 5.0,
        createdAt: new Date().toISOString()
      } : null;
      return { userProfile: u, responder: null, volunteer: fallbackVolunteer, needsRole: !hasValidRole };
    }

    return { userProfile: null, responder: null, volunteer: null, needsRole: true };
  };

  // Listen to Supabase Auth State Changes
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;

    const { data: authListener } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (event === 'SIGNED_IN' && session?.user) {
        const { userProfile, responder, volunteer, needsRole } = await loadProfileForUser(
          session.user.id,
          session.user.user_metadata
        );

        if (userProfile) {
          saveAuth(userProfile, responder, volunteer);
          setNeedsRoleSetup(needsRole);
        } else {
          // Account exists without a profile row yet -> needs role setup
          const fallbackUser: UserProfile = {
            id: session.user.id,
            role: '' as any,
            phone: session.user.phone || '',
            phoneVerified: Boolean(session.user.phone_confirmed_at),
            fullName: session.user.user_metadata?.full_name || session.user.email?.split('@')[0] || 'مستخدم',
            email: session.user.email,
            governorate: 'damascus',
            city: 'دمشق',
            languagePreference: 'ar',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          };
          saveAuth(fallbackUser, null, null);
          setNeedsRoleSetup(true);
        }
      } else if (event === 'SIGNED_OUT') {
        saveAuth(null, null, null);
      }
    });

    return () => {
      authListener?.subscription.unsubscribe();
    };
  }, []);

  // Universal Single Sign-In for all user types
  const signIn = async (
    identifier: string, 
    password: string
  ): Promise<{ 
    success: boolean; 
    role?: UserRole; 
    accountType?: AccountType;
    isPending?: boolean;
    needsRoleSetup?: boolean; 
    message?: string; 
  }> => {
    const cleanId = identifier.trim();
    if (!cleanId || !password) {
      return { success: false, message: 'يرجى إدخال اسم المستخدم وكلمة المرور.' };
    }

    if (!isSupabaseConfigured || !supabase) {
      // Supabase is not configured in this environment
      return {
        success: false,
        message: 'يتطلب تسجيل الدخول ربط مشروع Supabase الحقيقي وضبط VITE_SUPABASE_URL و VITE_SUPABASE_ANON_KEY في ملف البيئة.'
      };
    }

    try {
      let authResponse;
      if (isEmailAddress(cleanId)) {
        authResponse = await supabase.auth.signInWithPassword({
          email: cleanId.toLowerCase(),
          password
        });
      } else {
        // Phone login - normalize to E.164
        const normalizedPhone = normalizePhoneNumber(cleanId);
        authResponse = await supabase.auth.signInWithPassword({
          phone: normalizedPhone,
          password
        });
      }

      if (authResponse.error) {
        return {
          success: false,
          message: authResponse.error.message || 'بيانات الدخول غير صحيحة.'
        };
      }

      const authUser = authResponse.data.user;
      if (!authUser) {
        return { success: false, message: 'فشل استرجاع بيانات الحساب من مزود المصادقة.' };
      }

      // Retrieve saved role from the database
      const { userProfile, responder, volunteer, needsRole } = await loadProfileForUser(
        authUser.id,
        authUser.user_metadata
      );

      if (!userProfile || needsRole) {
        const setupUser: UserProfile = {
          id: authUser.id,
          role: '' as any,
          phone: authUser.phone || '',
          phoneVerified: Boolean(authUser.phone_confirmed_at),
          fullName: authUser.user_metadata?.full_name || authUser.email?.split('@')[0] || 'مستخدم',
          email: authUser.email,
          governorate: 'damascus',
          city: 'دمشق',
          languagePreference: 'ar',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };
        saveAuth(setupUser, null, null);
        setNeedsRoleSetup(true);
        return { success: true, needsRoleSetup: true };
      }

      saveAuth(userProfile, responder, volunteer);
      const computedAccountType: AccountType = userProfile.role === 'volunteer'
        ? 'volunteer'
        : userProfile.role === 'responder'
          ? (responder?.responderType === 'veterinarian' ? 'veterinarian' : 'association')
          : 'citizen';
      const isPending = userProfile.role === 'responder' && responder?.verificationStatus === 'pending' && responder?.responderType !== 'association';

      return { 
        success: true, 
        role: userProfile.role, 
        accountType: computedAccountType,
        isPending,
        needsRoleSetup: false 
      };
    } catch (err: any) {
      return {
        success: false,
        message: err?.message || 'حدث خطأ أثناء تسجيل الدخول. يرجى إعادة المحاولة.'
      };
    }
  };

  // Registration with Selected Role
  const signUp = async (params: SignUpParams): Promise<{
    success: boolean;
    role?: UserRole;
    accountType?: AccountType;
    requiresEmailConfirmation?: boolean;
    requiresPhoneOtp?: boolean;
    message?: string;
  }> => {
    if (!isSupabaseConfigured || !supabase) {
      return {
        success: false,
        message: 'يتطلب إنشاء الحساب الحقيقي ربط مشروع Supabase وضبط VITE_SUPABASE_URL و VITE_SUPABASE_ANON_KEY.'
      };
    }

    try {
      const isAssoc = params.role === 'association';
      const isLegacyVet = params.role === 'veterinarian';
      const isVol = params.role === 'volunteer' || isLegacyVet;
      const mappedRole: UserRole = isAssoc ? 'responder' : isVol ? 'volunteer' : 'citizen';

      const respType = 'association';
      const respName = params.orgName?.trim() || params.fullName.trim();
      // Administrative approval ALWAYS required for associations
      const initialVerificationStatus = 'pending';

      const metadata: Record<string, any> = {
        role: mappedRole,
        account_type: isAssoc ? 'association' : isVol ? 'volunteer' : 'citizen',
        intended_usage: isAssoc ? 'association' : isVol ? 'volunteer' : 'citizen',
        full_name: params.fullName.trim(),
        phone: params.phone ? normalizePhoneNumber(params.phone) : '',
        governorate: params.governorate,
        city: params.city,
        neighborhood: params.neighborhood?.trim() || '',
        responder_type: respType,
        org_name: params.orgName?.trim() || respName,
        contact_person: params.contactPerson?.trim() || params.fullName.trim(),
        registration_number: params.registrationNumber?.trim() || '',
        services_offered: params.servicesOffered || ['rescue'],
        verification_status: initialVerificationStatus,
        // Unified Volunteer + optional Vet capabilities metadata
        selected_roles: isVol ? (params.selectedRoles || ['first_aid']) : undefined,
        lat: isVol ? params.lat : undefined,
        lng: isVol ? params.lng : undefined,
        coverage_radius_km: isVol ? (params.coverageRadiusKm || 1) : undefined,
        has_vehicle: isVol ? Boolean(params.hasVehicle) : undefined,
        vehicle_type: isVol ? (params.vehicleType?.trim() || '') : undefined,
        accommodation_space: isVol ? (params.accommodationSpace?.trim() || '') : undefined,
        has_garden: isVol ? Boolean(params.hasGarden) : undefined,
        accommodation_capacity: isVol ? params.accommodationCapacity : undefined,
        accommodation_duration: isVol ? (params.accommodationDuration?.trim() || '') : undefined,
        shelter_capacity_note: isVol ? (params.shelterCapacityNote?.trim() || '') : undefined,
        other_help_details: isVol ? (params.otherHelpDetails?.trim() || '') : undefined,
        is_veterinarian: isVol ? Boolean(params.isVeterinarian || isLegacyVet) : undefined,
        vet_capabilities: isVol ? (params.vetCapabilities || []) : undefined,
        vet_license_number: isVol ? (params.vetLicenseNumber?.trim() || '') : undefined,
        available_days: isVol ? (params.availableDays || []) : undefined,
        available_hours: isVol ? (params.availableHours?.trim() || '') : undefined,
        weekly_hours_approx: isVol ? params.weeklyHoursApprox : undefined,
        weekday_available: isVol ? (params.weekdayAvailable ?? true) : undefined,
        weekend_available: isVol ? (params.weekendAvailable ?? true) : undefined,
        emergency_available: isVol ? Boolean(params.emergencyAvailable) : undefined,
        nighttime_contact_allowed: isVol ? Boolean(params.nighttimeContactAllowed) : undefined,
        is_available: isVol ? (params.isAvailable ?? true) : undefined,
        availability: isVol ? (params.availability || 'available') : undefined,
        experience_note: isVol ? (params.experienceNote?.trim() || '') : undefined,
      };

      let authResult;
      if (params.contactMethod === 'email') {
        if (!params.email || !isEmailAddress(params.email)) {
          return { success: false, message: 'يرجى إدخال بريد إلكتروني صحيح.' };
        }
        metadata.email = params.email.trim().toLowerCase();
        authResult = await supabase.auth.signUp({
          email: params.email.trim().toLowerCase(),
          password: params.password,
          options: { data: metadata }
        });
      } else {
        if (!params.phone) {
          return { success: false, message: 'يرجى إدخال رقم هاتف صحيح.' };
        }
        const normalizedPhone = normalizePhoneNumber(params.phone);
        metadata.phone = normalizedPhone;
        authResult = await supabase.auth.signUp({
          phone: normalizedPhone,
          password: params.password,
          options: { data: metadata }
        });
      }

      if (authResult.error) {
        return {
          success: false,
          message: authResult.error.message || 'فشل إنشاء الحساب عبر مزود المصادقة.'
        };
      }

      const authUser = authResult.data.user;
      if (!authUser) {
        return { success: false, message: 'لم يتم استرجاع معلومات الحساب.' };
      }

      // Check if confirmation is required
      const isConfirmed = Boolean(authUser.confirmed_at || authUser.phone_confirmed_at);
      const requiresEmail = params.contactMethod === 'email' && !isConfirmed;
      const requiresPhone = params.contactMethod === 'phone' && !isConfirmed;

      // Create or update database profiles
      const profileId = authUser.id;
      const userProf: UserProfile = {
        id: profileId,
        role: mappedRole,
        phone: params.phone ? normalizePhoneNumber(params.phone) : '',
        phoneVerified: !requiresPhone,
        fullName: params.fullName.trim(),
        email: params.email?.trim().toLowerCase(),
        governorate: params.governorate,
        city: params.city,
        neighborhood: params.neighborhood?.trim() || '',
        languagePreference: 'ar',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      let respProf: ResponderProfile | null = null;
      let volProf: VolunteerProfile | null = null;

      // Save profiles in Supabase tables (if session exists; otherwise database trigger and post-confirmation login handle provisioning)
      try {
        await supabase.from('profiles').upsert({
          id: profileId,
          role: mappedRole,
          volunteer_enabled: mappedRole === 'volunteer',
          phone: userProf.phone,
          phone_verified: userProf.phoneVerified,
          full_name: userProf.fullName,
          email: userProf.email,
          governorate: userProf.governorate,
          city: userProf.city,
          neighborhood: userProf.neighborhood,
          language_preference: 'ar'
        });

        if (mappedRole === 'responder') {
          const respType = 'association';
          const respName = params.orgName?.trim() || params.fullName.trim();
          const initialStatus = 'pending'; // Administrative approval ALWAYS required

          const { data: newResp } = await supabase.from('responder_profiles').insert({
            user_id: profileId,
            responder_type: respType,
            verification_status: initialStatus,
            name: respName,
            title: params.specialty?.trim() || 'جمعية حماية الحيوان',
            description: 'جمعية معتمدة عبر المنصة الوطنية لحماية الحيوان',
            responsible_contact_person: params.contactPerson?.trim() || params.fullName.trim(),
            email: params.email?.trim() || 'contact@hema.sy',
            phone: params.phone ? normalizePhoneNumber(params.phone) : '',
            governorates_served: [params.governorate],
            cities_served: [params.city],
            services_offered: params.servicesOffered || ['rescue', 'veterinary_care', 'shelter'],
            clinic_name: params.clinicName?.trim(),
            clinic_address: params.clinicAddress?.trim(),
            registration_number: params.registrationNumber?.trim(),
            availability: 'available'
          }).select().single();

          if (newResp) {
            respProf = {
              id: newResp.id,
              userId: profileId,
              responderType: respType,
              verificationStatus: initialStatus,
              name: respName,
              description: '',
              email: newResp.email,
              phone: newResp.phone,
              governoratesServed: newResp.governorates_served || [params.governorate],
              citiesServed: newResp.cities_served || [params.city],
              servicesOffered: newResp.services_offered || [],
              availability: 'available',
              createdAt: newResp.created_at
            };
          }
        } else if (mappedRole === 'volunteer') {
          const isVetFlag = Boolean(params.isVeterinarian || isLegacyVet);
          const volInsert: Record<string, any> = {
            user_id: profileId,
            full_name: params.fullName.trim(),
            phone: params.phone ? normalizePhoneNumber(params.phone) : '',
            email: params.email?.trim() || undefined,
            governorate: params.governorate,
            city: params.city,
            neighborhood: params.neighborhood?.trim(),
            lat: params.lat ?? null,
            lng: params.lng ?? null,
            coverage_radius_km: params.coverageRadiusKm ?? 1,
            roles: params.selectedRoles || ['first_aid'],
            has_vehicle: params.hasVehicle ?? false,
            vehicle_type: params.vehicleType?.trim() || null,
            accommodation_space: params.accommodationSpace?.trim() || null,
            has_garden: Boolean(params.hasGarden),
            accommodation_capacity: params.accommodationCapacity ?? null,
            accommodation_duration: params.accommodationDuration?.trim() || null,
            shelter_capacity_note: params.shelterCapacityNote?.trim() || null,
            other_help_details: params.otherHelpDetails?.trim() || null,
            is_veterinarian: isVetFlag,
            vet_capabilities: params.vetCapabilities || [],
            vet_verification_status: isVetFlag ? 'pending' : 'none',
            vet_license_number: params.vetLicenseNumber?.trim() || null,
            available_days: params.availableDays || [],
            available_hours: params.availableHours?.trim() || null,
            weekly_hours_approx: params.weeklyHoursApprox ?? null,
            weekday_available: params.weekdayAvailable ?? true,
            weekend_available: params.weekendAvailable ?? true,
            emergency_available: Boolean(params.emergencyAvailable),
            nighttime_contact_allowed: Boolean(params.nighttimeContactAllowed),
            is_available: params.isAvailable ?? true,
            availability: params.availability || 'available',
            experience_note: params.experienceNote?.trim() || null,
            verification_status: 'active',
            total_assists_count: 0,
            rating: 5.0
          };
          const { data: newVol, error: volErr } = await supabase.from('volunteer_profiles').insert(volInsert).select().single();
          if (volErr && /column .* does not exist/i.test(volErr.message || '')) {
            // Backward-compatible fallback if migration not yet executed in Supabase
            await supabase.from('volunteer_profiles').insert({
              user_id: profileId,
              full_name: params.fullName.trim(),
              phone: volInsert.phone,
              email: volInsert.email,
              governorate: volInsert.governorate,
              city: volInsert.city,
              neighborhood: volInsert.neighborhood,
              roles: volInsert.roles,
              has_vehicle: volInsert.has_vehicle,
              vehicle_type: volInsert.vehicle_type,
              shelter_capacity_note: volInsert.shelter_capacity_note,
              other_help_details: volInsert.other_help_details,
              availability: volInsert.availability,
              experience_note: volInsert.experience_note,
              verification_status: 'active',
              total_assists_count: 0,
              rating: 5.0
            });
          }

          if (newVol) {
            volProf = {
              id: newVol.id,
              userId: profileId,
              fullName: newVol.full_name,
              phone: newVol.phone,
              email: newVol.email,
              governorate: newVol.governorate,
              city: newVol.city,
              neighborhood: newVol.neighborhood,
              lat: newVol.lat ? Number(newVol.lat) : params.lat,
              lng: newVol.lng ? Number(newVol.lng) : params.lng,
              coverageRadiusKm: newVol.coverage_radius_km ? Number(newVol.coverage_radius_km) : 1,
              roles: newVol.roles || [],
              isVeterinarian: Boolean(newVol.is_veterinarian),
              vetCapabilities: newVol.vet_capabilities || [],
              vetVerificationStatus: newVol.vet_verification_status || 'none',
              isAvailable: newVol.is_available ?? true,
              availability: newVol.availability,
              verificationStatus: 'active',
              totalAssistsCount: 0,
              createdAt: newVol.created_at
            };
            userProf.volunteerProfileId = newVol.id;
          }
        }
      } catch (err) {
        console.warn('Direct client profile insert waiting for email confirmation or DB trigger:', err);
      }

      if (!requiresEmail && !requiresPhone) {
        saveAuth(userProf, respProf, volProf);
      }

      const computedAccountType: AccountType = mappedRole === 'volunteer'
        ? 'volunteer'
        : mappedRole === 'responder'
          ? (params.role === 'veterinarian' ? 'veterinarian' : 'association')
          : 'citizen';

      return {
        success: true,
        role: mappedRole,
        accountType: computedAccountType,
        requiresEmailConfirmation: requiresEmail,
        requiresPhoneOtp: requiresPhone
      };
    } catch (err: any) {
      return {
        success: false,
        message: err?.message || 'فشل تسجيل الحساب. يرجى التحقق من المدخلات.'
      };
    }
  };

  // Password Recovery via Email
  const sendPasswordResetEmail = async (email: string): Promise<{ success: boolean; message?: string }> => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !isEmailAddress(cleanEmail)) {
      return { success: false, message: 'يرجى إدخال عنوان بريد إلكتروني صحيح.' };
    }

    if (!isSupabaseConfigured || !supabase) {
      return {
        success: false,
        message: 'تتطلب استعادة كلمة المرور ربط Supabase وضبط مزود البريد (SMTP/Auth).'
      };
    }

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: `${window.location.origin}`
      });

      if (error) {
        return { success: false, message: error.message };
      }

      // Neutral recovery confirmation (does not reveal if account exists)
      return { success: true };
    } catch (err: any) {
      return { success: false, message: err?.message || 'فشل إرسال رابط الاستعادة.' };
    }
  };

  // Password Recovery via Phone SMS
  const sendPasswordResetPhoneOtp = async (phone: string): Promise<{ success: boolean; message?: string }> => {
    const cleanPhone = normalizePhoneNumber(phone);
    if (!cleanPhone || cleanPhone.length < 8) {
      return { success: false, message: 'يرجى إدخال رقم هاتف صحيح.' };
    }

    if (!isSupabaseConfigured || !supabase) {
      return {
        success: false,
        message: 'تتطلب استعادة كلمة المرور عبر SMS ربط Supabase ومزود خدمة الرسائل (Twilio/MessageBird/Vonage).'
      };
    }

    try {
      const { error } = await supabase.auth.signInWithOtp({
        phone: cleanPhone
      });

      if (error) {
        return { success: false, message: error.message };
      }

      return { success: true };
    } catch (err: any) {
      return { success: false, message: err?.message || 'فشل إرسال رمز التحقق عبر SMS.' };
    }
  };

  // Verify Recovery OTP Code
  const verifyPasswordResetOtp = async (phone: string, token: string): Promise<{ success: boolean; message?: string }> => {
    const cleanPhone = normalizePhoneNumber(phone);
    const cleanToken = token.trim();

    if (!cleanToken) {
      return { success: false, message: 'يرجى إدخال رمز التحقق.' };
    }

    if (!isSupabaseConfigured || !supabase) {
      return {
        success: false,
        message: 'مزود المصادقة Supabase غير مهيأ.'
      };
    }

    try {
      const { error } = await supabase.auth.verifyOtp({
        phone: cleanPhone,
        token: cleanToken,
        type: 'sms'
      });

      if (error) {
        return { success: false, message: error.message || 'رمز التحقق غير صحيح أو انتهت صلاحيته.' };
      }

      return { success: true };
    } catch (err: any) {
      return { success: false, message: err?.message || 'فشل التحقق من الرمز.' };
    }
  };

  // Complete Password Reset with New Password
  const completePasswordReset = async (newPassword: string): Promise<{ success: boolean; message?: string }> => {
    if (!newPassword || newPassword.length < 6) {
      return { success: false, message: 'يجب ألا تقل كلمة المرور عن 6 خانات.' };
    }

    if (!isSupabaseConfigured || !supabase) {
      return { success: false, message: 'مزود المصادقة Supabase غير مهيأ.' };
    }

    try {
      const { error } = await supabase.auth.updateUser({
        password: newPassword
      });

      if (error) {
        return { success: false, message: error.message || 'فشل حفظ كلمة المرور الجديدة.' };
      }

      return { success: true };
    } catch (err: any) {
      return { success: false, message: err?.message || 'حدث خطأ أثناء تحديث كلمة المرور.' };
    }
  };

  // Account Role Setup when account exists with no valid role
  const completeAccountRoleSetup = async (
    role: 'citizen' | 'association' | 'veterinarian' | 'volunteer',
    extraDetails: any
  ): Promise<{ success: boolean; message?: string }> => {
    if (!user) {
      return { success: false, message: 'لا يوجد حساب مسجل حالياً لإكمال إعداده.' };
    }

    const mappedRole: UserRole = 
      role === 'association' || role === 'veterinarian' 
        ? 'responder' 
        : role === 'volunteer' 
          ? 'volunteer' 
          : 'citizen';

    const updatedUser: UserProfile = {
      ...user,
      role: mappedRole,
      governorate: extraDetails.governorate || user.governorate,
      city: extraDetails.city || user.city,
      neighborhood: extraDetails.neighborhood || user.neighborhood,
      fullName: extraDetails.fullName || user.fullName,
      updatedAt: new Date().toISOString()
    };

    let resp: ResponderProfile | null = null;
    let vol: VolunteerProfile | null = null;

    if (mappedRole === 'responder') {
      resp = {
        id: `resp_${Date.now()}`,
        userId: user.id,
        responderType: role === 'veterinarian' ? 'veterinarian' : 'association',
        verificationStatus: 'pending',
        name: extraDetails.orgName || extraDetails.clinicName || user.fullName,
        description: '',
        email: user.email || 'contact@hema.sy',
        phone: user.phone,
        governoratesServed: [extraDetails.governorate || user.governorate],
        citiesServed: [extraDetails.city || user.city],
        servicesOffered: extraDetails.servicesOffered || ['rescue'],
        availability: 'available',
        createdAt: new Date().toISOString()
      };
    } else if (mappedRole === 'volunteer') {
      vol = {
        id: `vol_${Date.now()}`,
        userId: user.id,
        fullName: user.fullName,
        phone: user.phone,
        email: user.email,
        governorate: extraDetails.governorate || user.governorate,
        city: extraDetails.city || user.city,
        roles: extraDetails.selectedRoles || ['transport'],
        availability: 'available',
        verificationStatus: 'active',
        totalAssistsCount: 0,
        createdAt: new Date().toISOString()
      };
      updatedUser.volunteerProfileId = vol.id;
    }

    if (isSupabaseConfigured && supabase) {
      await supabase.from('profiles').upsert({
        id: user.id,
        role: mappedRole,
        full_name: updatedUser.fullName,
        governorate: updatedUser.governorate,
        city: updatedUser.city,
        neighborhood: updatedUser.neighborhood
      });

      if (resp) {
        await supabase.from('responder_profiles').upsert({
          user_id: user.id,
          responder_type: resp.responderType,
          verification_status: 'pending',
          name: resp.name,
          description: '',
          email: resp.email,
          phone: resp.phone,
          governorates_served: resp.governoratesServed,
          cities_served: resp.citiesServed
        });
      } else if (vol) {
        await supabase.from('volunteer_profiles').upsert({
          user_id: user.id,
          full_name: vol.fullName,
          phone: vol.phone,
          email: vol.email,
          governorate: vol.governorate,
          city: vol.city,
          roles: vol.roles
        });
      }
    }

    saveAuth(updatedUser, resp, vol);
    setNeedsRoleSetup(false);
    return { success: true };
  };

  // Citizen -> Volunteer activation preserving exact user.id, profile & history
  const activateVolunteerProfile = async (
    onboarding: any
  ): Promise<{ success: boolean; message?: string }> => {
    if (!user) {
      return { success: false, message: 'يرجى تسجيل الدخول أولاً.' };
    }

    const now = new Date().toISOString();
    const isVetFlag = Boolean(onboarding.isVeterinarian);
    const localVol: VolunteerProfile = {
      id: volunteerProfile?.id || `vol_${user.id}`,
      userId: user.id,
      fullName: user.fullName,
      phone: user.phone,
      email: user.email,
      governorate: onboarding.governorate || user.governorate,
      city: onboarding.city || user.city,
      neighborhood: onboarding.neighborhood || user.neighborhood || '',
      lat: onboarding.lat,
      lng: onboarding.lng,
      coverageRadiusKm: onboarding.coverageRadiusKm || 1,
      roles: onboarding.selectedRoles || ['first_aid'],
      hasVehicle: Boolean(onboarding.hasVehicle),
      vehicleType: onboarding.vehicleType || undefined,
      accommodationSpace: onboarding.accommodationSpace || undefined,
      hasGarden: Boolean(onboarding.hasGarden),
      accommodationCapacity: onboarding.accommodationCapacity,
      accommodationDuration: onboarding.accommodationDuration || undefined,
      shelterCapacityNote: onboarding.shelterCapacityNote || undefined,
      otherHelpDetails: onboarding.otherHelpDetails || undefined,
      isVeterinarian: isVetFlag,
      vetCapabilities: onboarding.vetCapabilities || [],
      vetVerificationStatus: isVetFlag
        ? (volunteerProfile?.vetVerificationStatus === 'verified' ? 'verified' : 'pending')
        : 'none',
      vetLicenseNumber: onboarding.vetLicenseNumber || undefined,
      availableDays: onboarding.availableDays || [],
      availableHours: onboarding.availableHours || undefined,
      weeklyHoursApprox: onboarding.weeklyHoursApprox,
      weekdayAvailable: onboarding.weekdayAvailable ?? true,
      weekendAvailable: onboarding.weekendAvailable ?? true,
      emergencyAvailable: Boolean(onboarding.emergencyAvailable),
      nighttimeContactAllowed: Boolean(onboarding.nighttimeContactAllowed),
      isAvailable: onboarding.isAvailable ?? true,
      availability: onboarding.isAvailable === false ? 'busy' : (onboarding.availability || 'available'),
      verificationStatus: 'active',
      totalAssistsCount: volunteerProfile?.totalAssistsCount || 0,
      rating: volunteerProfile?.rating || 5.0,
      createdAt: volunteerProfile?.createdAt || now,
      updatedAt: now,
    };

    if (isSupabaseConfigured && supabase) {
      try {
        await supabase.from('profiles').update({
          role: responderProfile ? 'responder' : 'volunteer',
          volunteer_enabled: true,
          governorate: localVol.governorate,
          city: localVol.city,
          neighborhood: localVol.neighborhood,
          updated_at: now,
        }).eq('id', user.id);

        const payload: Record<string, any> = {
          user_id: user.id,
          full_name: localVol.fullName,
          phone: localVol.phone,
          email: localVol.email,
          governorate: localVol.governorate,
          city: localVol.city,
          neighborhood: localVol.neighborhood,
          lat: localVol.lat ?? null,
          lng: localVol.lng ?? null,
          coverage_radius_km: localVol.coverageRadiusKm ?? 1,
          roles: localVol.roles,
          has_vehicle: localVol.hasVehicle,
          vehicle_type: localVol.vehicleType || null,
          accommodation_space: localVol.accommodationSpace || null,
          has_garden: Boolean(localVol.hasGarden),
          accommodation_capacity: localVol.accommodationCapacity ?? null,
          accommodation_duration: localVol.accommodationDuration || null,
          shelter_capacity_note: localVol.shelterCapacityNote || null,
          other_help_details: localVol.otherHelpDetails || null,
          is_veterinarian: isVetFlag,
          vet_capabilities: localVol.vetCapabilities || [],
          vet_verification_status: localVol.vetVerificationStatus,
          vet_license_number: localVol.vetLicenseNumber || null,
          available_days: localVol.availableDays || [],
          available_hours: localVol.availableHours || null,
          weekly_hours_approx: localVol.weeklyHoursApprox ?? null,
          weekday_available: localVol.weekdayAvailable,
          weekend_available: localVol.weekendAvailable,
          emergency_available: localVol.emergencyAvailable,
          nighttime_contact_allowed: localVol.nighttimeContactAllowed,
          is_available: localVol.isAvailable,
          availability: localVol.availability,
          verification_status: 'active',
        };

        const { data: upserted, error } = await supabase
          .from('volunteer_profiles')
          .upsert(payload, { onConflict: 'user_id' })
          .select('*')
          .maybeSingle();

        if (error && /column .* does not exist/i.test(error.message || '')) {
          await supabase.from('volunteer_profiles').upsert({
            user_id: user.id,
            full_name: localVol.fullName,
            phone: localVol.phone,
            email: localVol.email,
            governorate: localVol.governorate,
            city: localVol.city,
            neighborhood: localVol.neighborhood,
            roles: localVol.roles,
            has_vehicle: localVol.hasVehicle,
            vehicle_type: localVol.vehicleType || null,
            availability: localVol.availability,
            verification_status: 'active',
          }, { onConflict: 'user_id' });
        } else if (upserted?.id) {
          localVol.id = upserted.id;
        }
      } catch (err: any) {
        return { success: false, message: err?.message || 'تعذر حفظ بيانات المتطوع.' };
      }
    }

    const updatedUser: UserProfile = {
      ...user,
      role: responderProfile ? 'responder' : 'volunteer',
      volunteerEnabled: true,
      volunteerProfileId: localVol.id,
      governorate: localVol.governorate,
      city: localVol.city,
      neighborhood: localVol.neighborhood,
      updatedAt: now,
    };

    saveAuth(updatedUser, responderProfile, localVol);
    await dataService.getVolunteers();
    return { success: true };
  };

  const updateUserProfile = async (updates: Partial<UserProfile>) => {
    if (!user) return;
    const updated = { ...user, ...updates, updatedAt: new Date().toISOString() };
    saveAuth(updated, responderProfile, volunteerProfile);

    if (isSupabaseConfigured && supabase) {
      try {
        await supabase.from('profiles').update({
          full_name: updated.fullName,
          phone: updated.phone,
          governorate: updated.governorate,
          city: updated.city,
          neighborhood: updated.neighborhood,
          language_preference: updated.languagePreference,
          updated_at: new Date().toISOString()
        }).eq('id', user.id);
      } catch (e) {
        console.warn('Failed to sync profile update to Supabase:', e);
      }
    }
  };

  // Compatibility adapters for existing code
  const loginAsCitizen = async (phone: string, name: string, governorate = 'damascus', city = 'دمشق') => {
    const citizenUser: UserProfile = {
      id: `usr_${Date.now()}`,
      role: 'citizen',
      phone: normalizePhoneNumber(phone),
      phoneVerified: true,
      fullName: name.trim(),
      governorate,
      city,
      neighborhood: '',
      languagePreference: 'ar',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    saveAuth(citizenUser, null, null);
  };

  const loginAsResponder = async (responderId: string) => {
    const allResps = await dataService.getResponders();
    const found = allResps.find(r => r.id === responderId);
    if (!found) return;

    const responderUser: UserProfile = {
      id: found.userId,
      role: 'responder',
      phone: found.phone,
      phoneVerified: true,
      fullName: found.name,
      email: found.email,
      governorate: found.governoratesServed[0] || 'damascus',
      city: found.citiesServed[0] || 'دمشق',
      languagePreference: 'ar',
      createdAt: found.createdAt,
      updatedAt: found.createdAt
    };
    saveAuth(responderUser, found, null);
  };

  const registerAndLoginResponder = async (
    responderData: Omit<ResponderProfile, 'id' | 'createdAt' | 'verificationStatus'>
  ): Promise<ResponderProfile> => {
    const newResponder = await dataService.registerResponder(responderData);
    const responderUser: UserProfile = {
      id: newResponder.userId,
      role: 'responder',
      phone: newResponder.phone,
      phoneVerified: true,
      fullName: newResponder.name,
      email: newResponder.email,
      governorate: newResponder.governoratesServed[0] || 'damascus',
      city: newResponder.citiesServed[0] || 'دمشق',
      languagePreference: 'ar',
      createdAt: newResponder.createdAt,
      updatedAt: newResponder.createdAt
    };
    saveAuth(responderUser, newResponder, null);
    return newResponder;
  };

  const loginAsVolunteer = async (volunteerId: string) => {
    const found = dataService.getVolunteerById(volunteerId);
    if (!found) return;

    const volunteerUser: UserProfile = {
      id: found.userId,
      role: 'volunteer',
      phone: found.phone,
      phoneVerified: true,
      fullName: found.fullName,
      email: found.email,
      governorate: found.governorate,
      city: found.city,
      neighborhood: found.neighborhood,
      volunteerProfileId: found.id,
      languagePreference: 'ar',
      createdAt: found.createdAt,
      updatedAt: found.createdAt
    };
    saveAuth(volunteerUser, null, found);
  };

  const requestPhoneOtp = async (phone: string) => {
    return sendPasswordResetPhoneOtp(phone);
  };

  const verifyPhoneOtp = async (phone: string, code: string) => {
    return verifyPasswordResetOtp(phone, code);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        responderProfile,
        volunteerProfile,
        accountType,
        experience,
        isAuthenticated,
        isAdmin,
        isCitizen,
        isAssociation,
        isVeterinarian,
        isVolunteer,
        isResponder,
        isVerifiedResponder,
        isPendingResponder,
        isApprovedAssociation,
        isPendingAssociation,
        isApprovedVeterinarian,
        canAccessOperationsRoom,
        needsRoleSetup,
        signIn,
        signUp,
        sendPasswordResetEmail,
        sendPasswordResetPhoneOtp,
        verifyPasswordResetOtp,
        completePasswordReset,
        completeAccountRoleSetup,
        activateVolunteerProfile,
        logout,
        updateUserProfile,
        loginAsCitizen,
        loginAsResponder,
        registerAndLoginResponder,
        loginAsVolunteer,
        requestPhoneOtp,
        verifyPhoneOtp
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
