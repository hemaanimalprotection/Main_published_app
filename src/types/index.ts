// Syria Governorates & Geographic Reference Data
export interface SyrianGovernorate {
  id: string;
  nameAr: string;
  nameFr: string;
  lat: number;
  lng: number;
  zoom: number;
  majorCities: { nameAr: string; nameFr: string }[];
}

export const SYRIAN_GOVERNORATES: SyrianGovernorate[] = [
  {
    id: 'damascus',
    nameAr: 'دمشق',
    nameFr: 'Damas',
    lat: 33.5138,
    lng: 36.2765,
    zoom: 12,
    majorCities: [
      { nameAr: 'دمشق القديمة', nameFr: 'Vieille Ville de Damas' },
      { nameAr: 'الميدان', nameFr: 'Al-Midan' },
      { nameAr: 'المزة', nameFr: 'Al-Mezzeh' },
      { nameAr: 'الصالحية', nameFr: 'Al-Salihiyah' },
      { nameAr: 'المهاجرين', nameFr: 'Al-Muhajireen' },
      { nameAr: 'القابون', nameFr: 'Al-Qaboun' },
      { nameAr: 'برزة', nameFr: 'Barzeh' },
      { nameAr: 'كفرسوسة', nameFr: 'Kfar Souseh' },
      { nameAr: 'ركن الدين', nameFr: 'Rukn al-Din' }
    ]
  },
  {
    id: 'rif_dimashq',
    nameAr: 'ريف دمشق',
    nameFr: 'Rif Dimachq',
    lat: 33.5850,
    lng: 36.4500,
    zoom: 11,
    majorCities: [
      { nameAr: 'جرمانا', nameFr: 'Jaramana' },
      { nameAr: 'صحنايا', nameFr: 'Sahnaya' },
      { nameAr: 'الدويلعة', nameFr: 'Dweila' },
      { nameAr: 'قدسيا', nameFr: 'Qudsaya' },
      { nameAr: 'دوما', nameFr: 'Douma' },
      { nameAr: 'الزبداني', nameFr: 'Zabadani' },
      { nameAr: 'الكسوة', nameFr: 'Al-Kiswah' },
      { nameAr: 'قطنا', nameFr: 'Qatana' },
      { nameAr: 'يبرود', nameFr: 'Yabroud' },
      { nameAr: 'النبك', nameFr: 'Al-Nabk' }
    ]
  },
  {
    id: 'aleppo',
    nameAr: 'حلب',
    nameFr: 'Alep',
    lat: 36.2021,
    lng: 37.1343,
    zoom: 12,
    majorCities: [
      { nameAr: 'حلب المدينة', nameFr: 'Alep Centre' },
      { nameAr: 'الشهباء', nameFr: 'Al-Shahbaa' },
      { nameAr: 'الفرقان', nameFr: 'Al-Furqan' },
      { nameAr: 'السريان', nameFr: 'Al-Siryan' },
      { nameAr: 'الجميلية', nameFr: 'Al-Jumailiyah' },
      { nameAr: 'عفرين', nameFr: 'Afrin' },
      { nameAr: 'منبج', nameFr: 'Manbij' },
      { nameAr: 'اعزاز', nameFr: 'Azaz' }
    ]
  },
  {
    id: 'homs',
    nameAr: 'حمص',
    nameFr: 'Homs',
    lat: 34.7324,
    lng: 36.7137,
    zoom: 12,
    majorCities: [
      { nameAr: 'حمص المدينة', nameFr: 'Homs Centre' },
      { nameAr: 'الإنشاءات', nameFr: 'Al-Inshaat' },
      { nameAr: 'الحمراء', nameFr: 'Al-Hamra' },
      { nameAr: 'الوعر', nameFr: 'Al-Waer' },
      { nameAr: 'عكرمة', nameFr: 'Akrama' },
      { nameAr: 'تدمر', nameFr: 'Palmyre' },
      { nameAr: 'القصير', nameFr: 'Al-Qusayr' },
      { nameAr: 'الرستن', nameFr: 'Al-Rastan' },
      { nameAr: 'تلكلخ', nameFr: 'Talkalakh' }
    ]
  },
  {
    id: 'latakia',
    nameAr: 'اللاذقية',
    nameFr: 'Lattaquié',
    lat: 35.5317,
    lng: 35.7909,
    zoom: 12,
    majorCities: [
      { nameAr: 'اللاذقية المدينة', nameFr: 'Lattaquié Centre' },
      { nameAr: 'مشروع الزراعة', nameFr: 'Mashrou Al-Ziraa' },
      { nameAr: 'الصليبة', nameFr: 'Al-Saliba' },
      { nameAr: 'الشاطئ الأزرق', nameFr: 'Côte Bleue' },
      { nameAr: 'جبلة', nameFr: 'Jableh' },
      { nameAr: 'القرداحة', nameFr: 'Qardaha' },
      { nameAr: 'كسب', nameFr: 'Kessab' },
      { nameAr: 'الحفة', nameFr: 'Al-Haffah' }
    ]
  },
  {
    id: 'tartus',
    nameAr: 'طرطوس',
    nameFr: 'Tartous',
    lat: 34.8890,
    lng: 35.8866,
    zoom: 12,
    majorCities: [
      { nameAr: 'طرطوس المدينة', nameFr: 'Tartous Centre' },
      { nameAr: 'بانياس', nameFr: 'Baniyas' },
      { nameAr: 'صافيتا', nameFr: 'Safita' },
      { nameAr: 'دريكيش', nameFr: 'Dreikish' },
      { nameAr: 'الشيخ بدر', nameFr: 'Al-Sheikh Badr' }
    ]
  },
  {
    id: 'hama',
    nameAr: 'حماة',
    nameFr: 'Hama',
    lat: 35.1318,
    lng: 36.7578,
    zoom: 12,
    majorCities: [
      { nameAr: 'حماة المدينة', nameFr: 'Hama Centre' },
      { nameAr: 'السلمية', nameFr: 'Salamiyah' },
      { nameAr: 'مصياف', nameFr: 'Masyaf' },
      { nameAr: 'محردة', nameFr: 'Mhardeh' },
      { nameAr: 'السقيلبية', nameFr: 'Suqaylabiyah' }
    ]
  },
  {
    id: 'idlib',
    nameAr: 'إدلب',
    nameFr: 'Idlib',
    lat: 35.9306,
    lng: 36.6339,
    zoom: 11,
    majorCities: [
      { nameAr: 'إدلب المدينة', nameFr: 'Idlib Centre' },
      { nameAr: 'معرة النعمان', nameFr: 'Maarat al-Numan' },
      { nameAr: 'أريحا', nameFr: 'Ariha' },
      { nameAr: 'جسر الشغور', nameFr: 'Jisr al-Shughur' },
      { nameAr: 'سرمدا', nameFr: 'Sarmada' }
    ]
  },
  {
    id: 'daraa',
    nameAr: 'درعا',
    nameFr: 'Daraa',
    lat: 32.6255,
    lng: 36.1051,
    zoom: 11,
    majorCities: [
      { nameAr: 'درعا المدينة', nameFr: 'Daraa Centre' },
      { nameAr: 'إزرع', nameFr: 'Izra' },
      { nameAr: 'الصنمين', nameFr: 'Al-Sanamayn' },
      { nameAr: 'نوى', nameFr: 'Nawa' },
      { nameAr: 'بصرى الشام', nameFr: 'Bosra al-Sham' }
    ]
  },
  {
    id: 'as_suwayda',
    nameAr: 'السويداء',
    nameFr: 'Soueïda',
    lat: 32.7090,
    lng: 36.5695,
    zoom: 11,
    majorCities: [
      { nameAr: 'السويداء المدينة', nameFr: 'Soueïda Centre' },
      { nameAr: 'شهبا', nameFr: 'Shahba' },
      { nameAr: 'صلخد', nameFr: 'Salkhad' },
      { nameAr: 'القريا', nameFr: 'Al-Qurayya' }
    ]
  },
  {
    id: 'quneitra',
    nameAr: 'القنيطرة',
    nameFr: 'Qouneitra',
    lat: 33.1259,
    lng: 35.8242,
    zoom: 11,
    majorCities: [
      { nameAr: 'مدينة البعث', nameFr: 'Madinat al-Baath' },
      { nameAr: 'خان أرنبة', nameFr: 'Khan Arnabah' }
    ]
  },
  {
    id: 'deir_ez_zor',
    nameAr: 'دير الزور',
    nameFr: 'Deir ez-Zor',
    lat: 35.3359,
    lng: 40.1408,
    zoom: 11,
    majorCities: [
      { nameAr: 'دير الزور المدينة', nameFr: 'Deir ez-Zor Centre' },
      { nameAr: 'الميادين', nameFr: 'Al-Mayadin' },
      { nameAr: 'البوكمال', nameFr: 'Al-Bukamal' }
    ]
  },
  {
    id: 'raqqa',
    nameAr: 'الرقة',
    nameFr: 'Raqqa',
    lat: 35.9594,
    lng: 39.0089,
    zoom: 11,
    majorCities: [
      { nameAr: 'الرقة المدينة', nameFr: 'Raqqa Centre' },
      { nameAr: 'الطبقة', nameFr: 'Al-Thawrah (Al-Tabqa)' },
      { nameAr: 'تل أبيض', nameFr: 'Tal Abyad' }
    ]
  },
  {
    id: 'al_hasakah',
    nameAr: 'الحسكة',
    nameFr: 'Hassaké',
    lat: 36.5050,
    lng: 40.7450,
    zoom: 11,
    majorCities: [
      { nameAr: 'الحسكة المدينة', nameFr: 'Hassaké Centre' },
      { nameAr: 'القامشلي', nameFr: 'Qamishli' },
      { nameAr: 'المالكية', nameFr: 'Al-Malikiyah' },
      { nameAr: 'عامودا', nameFr: 'Amuda' },
      { nameAr: 'رأس العين', nameFr: 'Ras al-Ayn' }
    ]
  }
];

// User & Auth Types
export type UserRole = 'citizen' | 'responder' | 'volunteer';
export type ResponderType = 'association' | 'veterinarian';
export type AccountType = 'citizen' | 'association' | 'veterinarian' | 'volunteer';
export type VerificationStatus = 'pending' | 'verified' | 'rejected';

// Volunteer Role Capabilities (Multiple Selection Support)
export type VolunteerRole =
  | 'transport'
  | 'first_aid'
  | 'temporary_shelter'
  | 'emergency_assistance'
  | 'food_water'
  | 'stray_monitoring'
  | 'equipment_supplies'
  | 'veterinary_assistance'
  | 'other';

export type VetCapability =
  | 'examinations'
  | 'emergency_treatment'
  | 'surgery'
  | 'vaccination'
  | 'sterilization'
  | 'hospitalization';

export const VET_CAPABILITY_LABELS_AR: Record<VetCapability, string> = {
  examinations: 'فحوصات سريرية',
  emergency_treatment: 'علاج طارئ وإسعاف',
  surgery: 'عمليات جراحية',
  vaccination: 'لقاحات وتحصين',
  sterilization: 'تعقيم',
  hospitalization: 'استشفاء ومبيت طبي',
};

export interface VolunteerRoleConfig {
  id: VolunteerRole;
  labelAr: string;
  labelFr: string;
  shortLabelAr: string;
  descriptionAr: string;
  badgeBg: string;
  badgeText: string;
}

export const VOLUNTEER_ROLE_DEFINITIONS: Record<VolunteerRole, VolunteerRoleConfig> = {
  transport: {
    id: 'transport',
    labelAr: 'المساعدة في النقل والتوصيل (إسعاف / لوجستي)',
    labelFr: 'Aide au transport et à la logistique',
    shortLabelAr: 'نقل وإسعاف',
    descriptionAr: 'تأمين وسيلة نقل لنقل الحيوانات المصابة أو المنقذة بين موقع البلاغ والعيادات أو الملاجئ.',
    badgeBg: 'bg-blue-50 border-blue-200',
    badgeText: 'text-blue-800'
  },
  first_aid: {
    id: 'first_aid',
    labelAr: 'إسعاف أولي بيطري ميداني مدرب',
    labelFr: 'Premiers secours vétérinaires formés',
    shortLabelAr: 'إسعاف أولي',
    descriptionAr: 'تقديم الإسعافات الميدانية الفورية (تضميد، وقف النزيف، السيطرة على الصدمة) ريثما يتم النقل للطبيب.',
    badgeBg: 'bg-emerald-50 border-emerald-200',
    badgeText: 'text-emerald-800'
  },
  temporary_shelter: {
    id: 'temporary_shelter',
    labelAr: 'تأمين استضافة ورعاية مؤقتة (Foster)',
    labelFr: 'Accueil et hébergement temporaire',
    shortLabelAr: 'إيواء واستضافة مؤقتة',
    descriptionAr: 'استضافة حيوان في مرحلة النقاهة أو حتى توفير عائلة تتبناه في مكان آمن ونظيف.',
    badgeBg: 'bg-amber-50 border-amber-200',
    badgeText: 'text-amber-800'
  },
  other: {
    id: 'other',
    labelAr: 'تقديم مساعدات ونشاطات ميدانية أخرى',
    labelFr: 'Autre type d\'aide ou soutien terrain',
    shortLabelAr: 'مساعدات أخرى',
    descriptionAr: 'تأمين أطعمة، مستلزمات رعاية، توثيق وتصوير الحالات، أو تنسيق لوجستي محلي في الحي.',
    badgeBg: 'bg-purple-50 border-purple-200',
    badgeText: 'text-purple-800'
  },
  emergency_assistance: {
    id: 'emergency_assistance',
    labelAr: 'المساعدة في الحالات الطارئة',
    labelFr: 'Assistance d’urgence',
    shortLabelAr: 'مساعدة طارئة',
    descriptionAr: 'المؤازرة الميدانية الفورية في مواقع الحوادث أو الحالات الحرجة.',
    badgeBg: 'bg-red-50 border-red-200',
    badgeText: 'text-red-800'
  },
  food_water: {
    id: 'food_water',
    labelAr: 'توزيع الطعام والماء',
    labelFr: 'Distribution d’eau et nourriture',
    shortLabelAr: 'طعام وماء',
    descriptionAr: 'تأمين وجبات الطعام والماء للحيوانات المصابة أو المحتاجة.',
    badgeBg: 'bg-amber-50 border-amber-200',
    badgeText: 'text-amber-800'
  },
  stray_monitoring: {
    id: 'stray_monitoring',
    labelAr: 'مراقبة الحيوانات الشاردة ومجموعات الكلاب الضالة',
    labelFr: 'Suivi des animaux errants',
    shortLabelAr: 'مراقبة ميدانية',
    descriptionAr: 'رصد ومتابعة حالة الحيوانات الشاردة ومجموعات الكلاب في الحي.',
    badgeBg: 'bg-stone-50 border-stone-200',
    badgeText: 'text-stone-800'
  },
  equipment_supplies: {
    id: 'equipment_supplies',
    labelAr: 'توفير المعدات والمستلزمات',
    labelFr: 'Fourniture d’équipements',
    shortLabelAr: 'معدات ومستلزمات',
    descriptionAr: 'توفير أقفاص نقل، ضمادات، أدوية، أو مستلزمات إنقاذ.',
    badgeBg: 'bg-slate-50 border-slate-200',
    badgeText: 'text-slate-800'
  },
  veterinary_assistance: {
    id: 'veterinary_assistance',
    labelAr: 'المساعدة البيطرية',
    labelFr: 'Assistance vétérinaire',
    shortLabelAr: 'مساعدة بيطرية',
    descriptionAr: 'تقديم دعم بيطري أو مساعدة الأطباء والجمعيات في العلاج والمتابعة.',
    badgeBg: 'bg-teal-50 border-teal-200',
    badgeText: 'text-teal-800'
  }
};

export interface VolunteerProfile {
  id: string;
  userId: string;
  fullName: string;
  phone: string;
  email?: string;
  governorate: string;
  city: string;
  neighborhood?: string;
  lat?: number;
  lng?: number;
  coverageRadiusKm?: number;
  
  // Multiple selected volunteer capabilities
  roles: VolunteerRole[];
  
  // Specific details based on roles
  hasVehicle?: boolean;
  vehicleType?: string; // e.g. "سيارة", "فان", "شاحنة"
  shelterCapacityNote?: string;
  accommodationSpace?: string;
  hasGarden?: boolean;
  accommodationCapacity?: number;
  accommodationDuration?: string;
  otherHelpDetails?: string;

  // Veterinary volunteer specialization (same volunteer dashboard)
  isVeterinarian?: boolean;
  vetCapabilities?: VetCapability[];
  vetVerificationStatus?: 'none' | 'pending' | 'verified' | 'rejected';
  vetLicenseNumber?: string;

  // Availability & Contact Preferences
  availableDays?: string[];
  availableHours?: string;
  weeklyHoursApprox?: number;
  weekdayAvailable?: boolean;
  weekendAvailable?: boolean;
  emergencyAvailable?: boolean;
  nighttimeContactAllowed?: boolean;
  isAvailable?: boolean;

  experienceNote?: string;
  availability: 'available' | 'weekends_only' | 'emergency_on_call' | 'busy';
  verificationStatus: 'active' | 'verified';
  totalAssistsCount: number;
  rating?: number;
  createdAt: string;
  updatedAt?: string;
}

export interface VolunteerDispatchRequest {
  id: string;
  reportId?: string;
  reportReference?: string;
  senderId: string;
  senderName: string;
  senderType: ResponderType;
  volunteerId: string;
  volunteerName: string;
  roleNeeded: VolunteerRole;
  governorate: string;
  city: string;
  neighborhood?: string;
  address?: string;
  urgencyLevel: 'normal' | 'urgent' | 'critical';
  message: string;
  status: 'sent' | 'accepted' | 'declined' | 'completed';
  createdAt: string;
}

export interface UserProfile {
  id: string;
  role: UserRole;
  isAdmin?: boolean;
  volunteerEnabled?: boolean;
  phone: string;
  phoneVerified: boolean;
  fullName: string;
  email?: string;
  governorate: string;
  city: string;
  neighborhood?: string;
  avatarUrl?: string;
  volunteerProfileId?: string;
  languagePreference: 'ar' | 'fr';
  createdAt: string;
  updatedAt: string;
}

export interface ResponderDocument {
  id: string;
  responderId: string;
  documentType: string;
  fileUrl: string;
  fileName: string;
  fileSizeKb?: number;
  uploadedAt: string;
}

export interface ResponderProfile {
  id: string;
  userId: string;
  responderType: ResponderType;
  verificationStatus: VerificationStatus;
  
  // Organization / Doctor Info
  name: string; // Association Name or Dr. Full Name
  title?: string; // e.g. "طبيبة وجراحة بيطرية"
  specialty?: string;
  description: string;
  responsibleContactPerson?: string; // For associations
  email: string;
  phone: string;
  governoratesServed: string[];
  citiesServed: string[];
  servicesOffered: string[]; // ['rescue', 'veterinary_care', 'shelter', 'foster', 'transport', 'spay_neuter']
  
  // Clinic / Legal
  clinicName?: string;
  clinicAddress?: string;
  registrationNumber?: string; // Syndicate / Ministry registration
  supportingDocumentUrls?: string[];
  logoUrl?: string;
  availability: 'available' | 'busy' | 'emergency_only' | 'unavailable';
  verifiedAt?: string;
  verifiedBy?: string;
  rejectionReason?: string;
  reviewedAt?: string;
  reviewedBy?: string;
  documents?: ResponderDocument[];
  createdAt: string;
  updatedAt?: string;
}

// Animal Types
export type AnimalType = 
  | 'cat' 
  | 'dog' 
  | 'bird' 
  | 'horse_donkey' 
  | 'farm_animal' 
  | 'wildlife' 
  | 'other';

// Problem Categories
export type ProblemCategory =
  | 'abuse_violence'
  | 'injured'
  | 'sick'
  | 'abandoned'
  | 'homeless'
  | 'trapped'
  | 'road_accident'
  | 'poisoning'
  | 'food_water'
  | 'mother_babies'
  | 'shelter_needed'
  | 'other_emergency';

export type SituationType = 
  | ProblemCategory 
  | 'injury' 
  | 'violence' 
  | 'sickness' 
  | 'abandonment' 
  | 'entrapment' 
  | 'homelessness';

// Severity Levels
export type SeverityLevel = 'low' | 'medium' | 'high' | 'critical' | 'urgent' | 'moderate';

// Report Statuses
export type ReportStatus =
  | 'submitted'
  | 'under_review'
  | 'waiting_responder'
  | 'responsibility_accepted'
  | 'responder_on_way'
  | 'animal_located'
  | 'receiving_veterinary_care'
  | 'sheltered_or_fostered'
  | 'adoption_process'
  | 'resolved'
  | 'closed'
  | 'duplicate'
  | 'invalid';

// Media Item
export interface MediaItem {
  id: string;
  url: string;
  type: 'image' | 'video';
  thumbnailUrl?: string;
  caption?: string;
  createdAt: string;
}

// Animal Emergency Report
export interface AnimalReport {
  id: string;
  referenceNumber: string; // e.g. "HEMA-2026-SY-012"
  reporterId: string;
  reporterName?: string;
  
  // Animal details
  animalType: AnimalType;
  animalCount: number;
  problemCategory: ProblemCategory;
  severity: SeverityLevel;
  description: string;
  
  // Location
  governorate: string;
  city: string;
  neighborhood: string;
  lat: number;
  lng: number;
  approxLat: number; // Privacy-reduced for unassigned public responders
  approxLng: number;
  
  // Context
  observedAt: string;
  isAnimalStillThere: boolean;
  canReporterStayNearby: boolean;
  preferredContactMethod: 'phone' | 'whatsapp' | 'in_app';

  // Reporter & Location Contact Details (Accessible by verified associations/responders)
  reporterContactName?: string;
  reporterContactPhone?: string;
  reporterAddress?: string; // Reporter's home / current residence address
  exactAddress?: string; // Animal exact spot / street / landmark
  landmark?: string;
  accessNotes?: string;
  stayWithAnimal?: boolean;
  
  // Status & Responsibility
  status: ReportStatus;
  isAssigned: boolean;
  leadResponderId?: string;
  leadResponderName?: string;
  leadResponderType?: ResponderType;
  leadResponderLogoUrl?: string;
  leadAcceptedAt?: string;
  assignedVolunteerId?: string;
  assignedVolunteerName?: string;
  assignedVolunteerRole?: VolunteerRole;
  
  // Media & Timeline
  media: MediaItem[];
  resolvedAt?: string;
  archivedAt?: string;
  animalOutcomes?: AnimalOutcome[];
  createdAt: string;
  updatedAt: string;
  
  // Dynamic fields
  timeline?: ReportTimelineEvent[];
  publicUpdates?: ReportUpdate[];
  privateNotes?: ReportPrivateNote[];
  collaborators?: ReportCollaborator[];
}

export interface AnimalOutcome {
  id: string;
  label: string;
  status: 'needs_care' | 'in_treatment' | 'fostered' | 'sheltered' | 'adopted' | 'released' | 'deceased';
  notes?: string;
  updatedAt: string;
}

export type SurrenderStatus = 'pending' | 'in_review' | 'accepted' | 'declined' | 'completed';

export interface SurrenderRequest {
  id: string;
  userId: string;
  requesterName: string;
  requesterPhone: string;
  animalType: AnimalType;
  animalName?: string;
  ageText?: string;
  healthNotes?: string;
  reason: string;
  governorate: string;
  city: string;
  neighborhood?: string;
  photos: string[];
  status: SurrenderStatus;
  handlingAssociationId?: string;
  handlingAssociationName?: string;
  associationNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ReportPrivateDetails {
  reportId: string;
  reporterPhone: string;
  reporterAddress: string;
  exactLat: number;
  exactLng: number;
  privateNotes: string;
}

export type ReportUpdateType =
  | 'comment'
  | 'question'
  | 'field_update'
  | 'action_taken'
  | 'request_assistance'
  | 'vet_support_request'
  | 'shelter_transfer'
  | 'animal_condition'
  | 'medical_intervention'
  | 'status_change';

export const REPORT_UPDATE_TYPE_LABELS: Record<ReportUpdateType, { ar: string; fr: string }> = {
  comment: { ar: 'تعليق وتنسيق', fr: 'Commentaire' },
  question: { ar: 'سؤال / استفسار', fr: 'Question' },
  field_update: { ar: 'تحديث ميداني', fr: 'Mise à jour terrain' },
  action_taken: { ar: 'إجراء تم تنفيذه', fr: 'Action effectuée' },
  request_assistance: { ar: 'طلب مساعدة من جمعية أخرى', fr: 'Demande d’aide' },
  vet_support_request: { ar: 'طلب دعم بيطري تخصصي', fr: 'Demande de soutien vétérinaire' },
  shelter_transfer: { ar: 'تنسيق نقل بين المآوي', fr: 'Transfert entre refuges' },
  animal_condition: { ar: 'تحديث حالة الحيوان', fr: 'État de l’animal' },
  medical_intervention: { ar: 'تدخل طبي بيطري', fr: 'Intervention médicale' },
  status_change: { ar: 'تغيير حالة البلاغ', fr: 'Changement de statut' },
};

export interface PublicAssociationProfile {
  id: string;
  responderType: ResponderType;
  verificationStatus: VerificationStatus;
  name: string;
  title?: string;
  specialty?: string;
  description: string;
  phone?: string;
  governoratesServed: string[];
  citiesServed: string[];
  servicesOffered: string[];
  clinicName?: string;
  clinicAddress?: string;
  logoUrl?: string;
  availability: 'available' | 'busy' | 'emergency_only' | 'unavailable';
  createdAt: string;
}

export interface ReportTimelineEvent {
  id: string;
  reportId: string;
  previousStatus?: ReportStatus;
  newStatus: ReportStatus;
  actorId: string;
  actorName: string;
  actorRole: UserRole | 'system';
  actorType?: ResponderType;
  actorResponderId?: string;
  actorLogoUrl?: string;
  explanation?: string;
  createdAt: string;
}

export interface ReportUpdate {
  id: string;
  reportId: string;
  authorId: string;
  authorName: string;
  authorResponderId?: string;
  authorVolunteerId?: string;
  authorRole?: UserRole | 'system';
  authorType?: ResponderType | 'volunteer' | 'citizen' | 'system';
  authorLogoUrl?: string;
  updateType?: ReportUpdateType;
  title: string;
  content: string;
  mediaUrls?: string[];
  isPublic: boolean;
  createdAt: string;
}

export interface ReportPrivateNote {
  id: string;
  reportId: string;
  authorId: string;
  authorName: string;
  content: string;
  createdAt: string;
}

export type CollaborationRole = 
  | 'rescue' 
  | 'veterinary_care' 
  | 'shelter' 
  | 'foster' 
  | 'transport' 
  | 'food_support' 
  | 'adoption';

export interface ReportCollaborator {
  id: string;
  reportId: string;
  responderId: string;
  responderName: string;
  responderType: ResponderType;
  requestedRole: CollaborationRole;
  status: 'pending' | 'accepted' | 'declined';
  invitedAt: string;
  respondedAt?: string;
  notes?: string;
}

// Adoption System Types
export type AdoptionStatus = 'draft' | 'published' | 'reserved' | 'adopted' | 'archived';
export type AnimalSex = 'male' | 'female' | 'unknown';
export type AnimalSize = 'small' | 'medium' | 'large';
export type AgeGroup = 'baby' | 'young' | 'adult' | 'senior';

export interface AdoptionListing {
  id: string;
  publisherId: string;
  publisherName: string;
  publisherRole: UserRole;
  publisherType?: ResponderType;
  
  // Animal Info
  name: string;
  animalType: AnimalType;
  breed?: string;
  sex: AnimalSex;
  ageGroup: AgeGroup;
  estimatedAge: string; // e.g. "8 أشهر", "سنتان"
  size: AnimalSize;
  
  // Health & Personality
  healthCondition: string;
  isVaccinated: boolean;
  isNeutered: boolean;
  specialNeeds?: string;
  isUrgent: boolean;
  personality: string[]; // ['friendly', 'calm', 'playful', 'good_with_kids', etc.]
  description: string;
  
  // Compatibility
  goodWithChildren: boolean;
  goodWithCats: boolean;
  goodWithDogs: boolean;
  
  // Location & Media
  governorate: string;
  city: string;
  photos: string[];
  videoUrl?: string;
  
  // Status
  status: AdoptionStatus;
  listingType?: 'adoption' | 'surrender';
  surrenderReason?: string;
  contactPhone?: string;
  applicationsCount: number;
  publishedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdoptionApplication {
  id: string;
  listingId: string;
  listingName: string;
  listingPhoto: string;
  applicantId: string;
  applicantName: string;
  applicantPhone: string;
  applicantCity: string;
  housingType: 'apartment' | 'house_with_garden' | 'farm' | 'other';
  hasOtherPets: boolean;
  previousPetExperience: string;
  motivation: string;
  status: 'pending' | 'under_review' | 'approved' | 'rejected' | 'withdrawn';
  publisherFeedback?: string;
  publisherNotes?: string;
  submittedAt: string;
  updatedAt: string;
}

// Notification Types
export type NotificationType =
  | 'phone_verified'
  | 'responder_approved'
  | 'responder_rejected'
  | 'report_submitted'
  | 'urgent_report_nearby'
  | 'responsibility_accepted'
  | 'responder_on_way'
  | 'report_status_updated'
  | 'collaboration_invited'
  | 'collaboration_responded'
  | 'public_update_posted'
  | 'adoption_application_received'
  | 'adoption_status_changed'
  | 'volunteer_dispatch_request'
  | 'volunteer_welcome'
  | 'surrender_request_received'
  | 'surrender_status_updated'
  | 'case_resolved';

export interface AppNotification {
  id: string;
  userId: string;
  type: NotificationType;
  titleAr: string;
  titleFr: string;
  bodyAr: string;
  bodyFr: string;
  relatedReportId?: string;
  relatedAdoptionId?: string;
  isRead: boolean;
  createdAt: string;
}
