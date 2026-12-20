import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  AnimalReport,
  ReportTimelineEvent,
  ReportUpdate,
  ReportUpdateType,
  REPORT_UPDATE_TYPE_LABELS,
  AnimalOutcome,
  VolunteerProfile
} from '../types';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { dataService } from '../services/dataService';
import { formatPhoneForContact } from '../utils/countryData';
import { getReportLifecycleBadge } from '../utils/operationsRoom';
import { PublicAssociationProfileModal } from '../components/modals/PublicAssociationProfileModal';
import { PublicVolunteerProfileModal } from '../components/modals/PublicVolunteerProfileModal';
import {
  ArrowRight,
  ArrowLeft,
  Clock,
  Phone,
  Send,
  MessageSquare,
  AlertTriangle,
  Stethoscope,
  Building,
  CheckCircle2,
  RotateCcw,
  Hand
} from 'lucide-react';

interface ReportDetailsPageProps {
  report: AnimalReport;
  onBack: () => void;
  onNavigateToWorkspace?: () => void;
}

type CombinedHistoryEntry =
  | {
      kind: 'status';
      id: string;
      createdAt: string;
      actorName: string;
      actorResponderId?: string;
      actorVolunteerId?: string;
      status: string;
      content: string;
      isMedical: boolean;
    }
  | {
      kind: 'update';
      id: string;
      createdAt: string;
      actorName: string;
      actorResponderId?: string;
      actorVolunteerId?: string;
      updateType: ReportUpdateType;
      title: string;
      content: string;
      isMedical: boolean;
    };

const COORDINATION_UPDATE_TYPES: ReportUpdateType[] = [
  'comment',
  'question',
  'field_update',
  'action_taken',
  'request_assistance',
  'vet_support_request',
  'shelter_transfer',
  'animal_condition',
  'medical_intervention'
];

export const ReportDetailsPage: React.FC<ReportDetailsPageProps> = ({
  report: initialReport,
  onBack,
  onNavigateToWorkspace
}) => {
  const { t, isRtl } = useLanguage();
  const {
    user,
    responderProfile,
    volunteerProfile,
    isVolunteer,
    isApprovedAssociation,
    canAccessOperationsRoom,
    isAdmin
  } = useAuth();
  const ArrowIcon = isRtl ? ArrowRight : ArrowLeft;

  const isAuthorizedResponder = canAccessOperationsRoom;
  const canPostCoordinationUpdate = Boolean(
    user && (isApprovedAssociation || isVolunteer || isAdmin || user.id === initialReport.reporterId)
  );

  const [report, setReport] = useState<AnimalReport>(initialReport);
  const [historyItems, setHistoryItems] = useState<ReportTimelineEvent[]>(initialReport.timeline || []);
  const [updatesList, setUpdatesList] = useState<ReportUpdate[]>(initialReport.publicUpdates || []);
  const [isLoadingHistory, setIsLoadingHistory] = useState<boolean>(true);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [updatesError, setUpdatesError] = useState<string | null>(null);

  const [commentText, setCommentText] = useState('');
  const [selectedUpdateType, setSelectedUpdateType] = useState<ReportUpdateType>('comment');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isAccepting, setIsAccepting] = useState(false);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [resolutionNote, setResolutionNote] = useState('');
  const [animalOutcomes, setAnimalOutcomes] = useState<AnimalOutcome[]>(initialReport.animalOutcomes || []);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Public Association / Volunteer Profile modal state
  const [activeProfileResponder, setActiveProfileResponder] = useState<{ id: string; name?: string } | null>(null);
  const [activeProfileVolunteer, setActiveProfileVolunteer] = useState<VolunteerProfile | null>(null);

  useEffect(() => {
    setReport(initialReport);
  }, [initialReport.id]);

  const loadCoordinationData = useCallback(async (showLoading = false) => {
    if (showLoading) setIsLoadingHistory(true);
    try {
      const result = await dataService.fetchReportCoordinationData(
        initialReport.id,
        user,
        responderProfile
      );
      if (result.report) {
        setReport(result.report);
        if (result.report.animalOutcomes) {
          setAnimalOutcomes(result.report.animalOutcomes);
        }
      }
      setHistoryError(result.historyError);
      setUpdatesError(result.updatesError);
      if (!result.historyError) {
        setHistoryItems(result.history);
      }
      if (!result.updatesError) {
        setUpdatesList(result.updates);
      }
    } catch {
      setHistoryError('تعذر تحميل سجل التطورات من قاعدة البيانات.');
      setUpdatesError('تعذر تحميل نشرة المتابعة والتنسيق من قاعدة البيانات.');
    } finally {
      setIsLoadingHistory(false);
    }
  }, [initialReport.id, user, responderProfile]);

  // Always fetch latest persistent DB records on open & subscribe to Realtime
  useEffect(() => {
    void loadCoordinationData(true);
    const unsubscribe = dataService.subscribeToReportUpdates(initialReport.id, () => {
      void loadCoordinationData(false);
    });
    return () => {
      unsubscribe();
    };
  }, [initialReport.id, loadCoordinationData]);

  const handlePostUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const trimmed = commentText.trim();
    if (!trimmed) {
      setFeedback({ type: 'error', message: 'يرجى كتابة محتوى التحديث قبل الإرسال.' });
      return;
    }

    if (!user) {
      setFeedback({ type: 'error', message: 'يرجى تسجيل الدخول لإرسال التحديث.' });
      return;
    }

    setIsSubmitting(true);
    setFeedback(null);

    const authorDisplayName = isApprovedAssociation && responderProfile?.name
      ? responderProfile.name
      : (volunteerProfile?.fullName || user.fullName || 'مستخدم مسجل');
    const typeLabel = REPORT_UPDATE_TYPE_LABELS[selectedUpdateType]?.ar || 'ملاحظة ومتابعة جديدة';

    const result = await dataService.addReportUpdate({
      reportId: report.id,
      authorId: user.id,
      authorName: authorDisplayName,
      authorResponderId: isApprovedAssociation ? responderProfile?.id : undefined,
      authorVolunteerId: volunteerProfile?.id,
      authorRole: isApprovedAssociation ? 'responder' : (isVolunteer ? 'volunteer' : 'citizen'),
      authorType: isApprovedAssociation ? 'association' : (isVolunteer ? 'volunteer' : 'citizen'),
      updateType: selectedUpdateType,
      title: typeLabel,
      content: trimmed,
      isPublic: true,
      photos: []
    });

    setIsSubmitting(false);

    if (result.success && result.update) {
      // Confirm DB insertion succeeded before updating UI and clearing text
      setUpdatesList((prev) => {
        if (prev.some((u) => u.id === result.update!.id)) return prev;
        return [...prev, result.update!];
      });
      setCommentText('');
      setFeedback({ type: 'success', message: 'تم إرسال التحديث بنجاح' });
      // Refresh authoritative database history immediately
      void loadCoordinationData(false);
    } else {
      // Preserve user text on error
      setFeedback({ type: 'error', message: 'تعذر إرسال التحديث، يرجى المحاولة مرة أخرى' });
    }
  };

  const handleAcceptCase = async () => {
    if (!isApprovedAssociation || !responderProfile || isAccepting) return;
    setIsAccepting(true);
    setFeedback(null);
    const res = await dataService.acceptReportResponsibility(report.id, responderProfile);
    setIsAccepting(false);
    if (res.success) {
      setFeedback({ type: 'success', message: 'تم استلام الحالة بنجاح وأصبحت قيد متابعة جمعيتكم.' });
      await loadCoordinationData(false);
    } else {
      setFeedback({ type: 'error', message: res.message || 'تعذر استلام الحالة.' });
    }
  };

  const handleResolveCase = async () => {
    if (!isApprovedAssociation || !responderProfile || isUpdatingStatus) return;
    setIsUpdatingStatus(true);
    setFeedback(null);
    const explanation = resolutionNote.trim() || 'تم التكفل بالحالة وتلبية جميع احتياجات الحيوان.';
    const updated = await dataService.updateReportStatus(
      report.id,
      'resolved',
      responderProfile.id,
      explanation,
      true
    );
    if (animalOutcomes.length > 0) {
      await dataService.updateAnimalOutcomes(report.id, animalOutcomes);
    }
    setIsUpdatingStatus(false);
    if (updated) {
      setReport(updated);
      setResolutionNote('');
      setFeedback({ type: 'success', message: 'تم تحديث الحالة إلى: تم التكفل بالحالة.' });
      await loadCoordinationData(false);
    } else {
      setFeedback({ type: 'error', message: 'تعذر تحديث حالة البلاغ.' });
    }
  };

  const handleReopenCase = async () => {
    if (!isApprovedAssociation || !responderProfile || isUpdatingStatus) return;
    setIsUpdatingStatus(true);
    setFeedback(null);
    const updated = await dataService.updateReportStatus(
      report.id,
      'responsibility_accepted',
      responderProfile.id,
      'تمت إعادة فتح الحالة لاستكمال المتابعة.',
      true
    );
    setIsUpdatingStatus(false);
    if (updated) {
      setReport(updated);
      setFeedback({ type: 'success', message: 'تمت إعادة فتح الحالة للمتابعة.' });
      await loadCoordinationData(false);
    } else {
      setFeedback({ type: 'error', message: 'تعذر إعادة فتح الحالة.' });
    }
  };

  const getStatusDisplay = (status: string) => {
    const isResolved = status === 'resolved' || status === 'closed';
    if (isResolved) {
      return { text: 'تم التكفل بالحالة', color: 'bg-emerald-50 text-emerald-800 border-emerald-200' };
    }
    if (status === 'submitted' || status === 'waiting_responder') {
      return { text: 'غير مستلمة', color: 'bg-red-50 text-red-700 border-red-200' };
    }
    return { text: 'تم الاستلام، قيد المتابعة', color: 'bg-blue-50 text-blue-800 border-blue-200' };
  };

  // Combine status history + coordination updates chronologically without duplication
  const combinedTimeline = useMemo<CombinedHistoryEntry[]>(() => {
    const entries: CombinedHistoryEntry[] = [];
    const seenKeys = new Set<string>();

    for (const item of historyItems) {
      const key = `st_${item.id}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      entries.push({
        kind: 'status',
        id: item.id,
        createdAt: item.createdAt,
        actorName: item.actorName || 'غير متوفر',
        actorResponderId: item.actorResponderId,
        status: item.newStatus,
        content: item.explanation || '',
        isMedical: item.newStatus === 'receiving_veterinary_care'
      });
    }

    for (const up of updatesList) {
      const key = `up_${up.id}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      // Avoid duplicating identical auto-generated status_change bulletin lines
      const matchesStatusEvent =
        up.updateType === 'status_change' &&
        historyItems.some(
          (h) =>
            h.explanation &&
            h.explanation.trim() === up.content.trim() &&
            Math.abs(new Date(h.createdAt).getTime() - new Date(up.createdAt).getTime()) < 15000
        );
      if (matchesStatusEvent) continue;

      entries.push({
        kind: 'update',
        id: up.id,
        createdAt: up.createdAt,
        actorName: up.authorName || 'غير متوفر',
        actorResponderId: up.authorResponderId,
        actorVolunteerId: up.authorVolunteerId,
        updateType: up.updateType || 'comment',
        title: up.title || REPORT_UPDATE_TYPE_LABELS[up.updateType || 'comment'].ar,
        content: up.content || '',
        isMedical: up.updateType === 'medical_intervention' || up.updateType === 'vet_support_request'
      });
    }

    return entries.sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );
  }, [historyItems, updatesList]);

  const lifecycleBadge = getReportLifecycleBadge(report);
  const statusInfo = {
    text: lifecycleBadge.labelAr,
    color: `${lifecycleBadge.bgClass} ${lifecycleBadge.textClass} ${lifecycleBadge.borderClass}`
  };
  const reporterDisplayName = report.reporterContactName?.trim() || report.reporterName?.trim() || 'غير متوفر';
  const reporterPhoneInfo = formatPhoneForContact(report.reporterContactPhone);
  const reporterResidentialAddress = report.reporterAddress?.trim() || 'غير متوفر';
  const animalLocationDisplay = report.exactAddress?.trim() || [report.neighborhood, report.city].filter(Boolean).join('، ') || 'غير متوفر';
  const isReporterStillThere = Boolean(report.stayWithAnimal || report.canReporterStayNearby);
  const canQueryFailed = Boolean(historyError && updatesError);

  const renderAuthorButton = (name: string, responderId?: string, volunteerId?: string, className = '') => {
    if (responderId) {
      return (
        <button
          type="button"
          onClick={() => setActiveProfileResponder({ id: responderId, name })}
          className={`hover:underline text-[#5B4D3F] hover:text-[#D4A373] transition cursor-pointer font-bold ${className}`}
          title="عرض الملف العام للجمعية"
        >
          {name}
        </button>
      );
    }
    if (volunteerId) {
      return (
        <button
          type="button"
          onClick={() => {
            const vol = dataService.getVolunteerById(volunteerId);
            if (vol) setActiveProfileVolunteer(vol);
          }}
          className={`hover:underline text-emerald-800 hover:text-emerald-600 transition cursor-pointer font-bold ${className}`}
          title="عرض ملف المتطوع"
        >
          {name}
        </button>
      );
    }
    return <span className={`font-bold text-[#5B4D3F] ${className}`}>{name}</span>;
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Top Bar */}
      <div className="flex items-center justify-between">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#5B4D3F] hover:text-[#2D2D2D] bg-[#F5F2ED] hover:bg-[#E5E1D8] px-3.5 py-2 rounded-xl transition border border-[#E5E1D8]"
        >
          <ArrowIcon className="w-4 h-4" />
          <span>العودة</span>
        </button>

        {isAuthorizedResponder && (
          <button
            onClick={onNavigateToWorkspace}
            className="text-xs font-bold text-[#5B4D3F] bg-[#F5F2ED] border border-[#E5E1D8] px-3.5 py-2 rounded-xl hover:bg-[#E5E1D8] transition"
          >
            فتح في غرفة العمليات الميدانية 📍
          </button>
        )}
      </div>

      {/* Main Report Header Card */}
      <div className="bg-white rounded-2xl border border-[#E5E1D8] shadow-xs p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-[#F5F2ED]">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono font-bold text-sm text-[#5B4D3F] bg-[#F5F2ED] border border-[#E5E1D8] px-3 py-1 rounded-xl" dir="ltr">
                {report.referenceNumber}
              </span>
              <span className={`px-3 py-1 rounded-full text-xs font-bold border ${statusInfo.color}`}>
                {statusInfo.text}
              </span>
              <span className="text-xs font-bold text-red-700 bg-red-50 border border-red-200 px-2.5 py-0.5 rounded-full">
                درجة الخطورة: {report.severity === 'urgent' ? 'عاجل / تدخل سريع' : report.severity === 'moderate' ? 'متوسط' : (t as any)[`sev_${report.severity}`] || report.severity}
              </span>
              <span className="text-xs font-bold text-stone-700 bg-stone-100 border border-stone-200 px-2.5 py-0.5 rounded-full">
                {report.problemCategory === 'abuse_violence' || report.problemCategory === 'violence' ? '⚠️ عنف أو تعذيب' :
                 report.problemCategory === 'injured' || report.problemCategory === 'injury' ? '🩹 إصابة أو نزيف' :
                 report.problemCategory === 'sick' || report.problemCategory === 'sickness' ? '🩺 مرض شديد' :
                 report.problemCategory === 'road_accident' ? '🚗 حادث سير' :
                 (t as any)[`cat_${report.problemCategory}`] || report.problemCategory}
              </span>
            </div>
            <p className="text-xs text-[#A0988E] mt-1.5">
              تاريخ وتوقيت البلاغ: {new Date(report.createdAt).toLocaleString('ar-SY')}
            </p>
          </div>
        </div>

        {/* Media & Details Grid */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
          <div className="md:col-span-5">
            {report.media && report.media.length > 0 ? (
              <div className="space-y-2">
                <div className="aspect-4/3 rounded-2xl overflow-hidden bg-[#F5F2ED] border border-[#E5E1D8]">
                  <img
                    src={report.media[0]?.url}
                    alt="صورة الحالة"
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                </div>
                {report.media.length > 1 && (
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {report.media.map((m, idx) => (
                      <div key={m.id || idx} className="w-16 h-16 rounded-xl overflow-hidden border border-[#E5E1D8] shrink-0 bg-[#F5F2ED]">
                        <img src={m.url} alt="" className="w-full h-full object-cover" />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="aspect-4/3 rounded-2xl bg-[#F9F7F2] border border-[#E5E1D8] flex flex-col items-center justify-center p-6 text-center text-[#7A7167]">
                <div className="w-12 h-12 rounded-2xl bg-[#F5F2ED] text-[#A0988E] flex items-center justify-center text-xl mb-2">
                  🐾
                </div>
                <p className="text-xs font-bold text-[#5B4D3F]">لم يتم إرفاق صور بالبلاغ</p>
                <p className="text-[11px] text-[#A0988E] mt-1">
                  تم توثيق الحالة عبر الوصف النصي والإحداثيات الجغرافية
                </p>
              </div>
            )}
          </div>

          <div className="md:col-span-7 space-y-4">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#5B4D3F] mb-1">وصف الحالة:</h3>
              <p className="text-xs sm:text-sm text-[#2D2D2D] leading-relaxed bg-[#FDFCF9] p-4 rounded-xl border border-[#E5E1D8]">
                {report.description}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-[#FDFCF9] border border-[#E5E1D8]">
                <span className="text-[#A0988E] block text-[10px]">نوع وعدد الحيوانات</span>
                <strong className="text-[#5B4D3F]">{report.animalType} (عدد {report.animalCount})</strong>
              </div>
              <div className="p-3 rounded-xl bg-[#FDFCF9] border border-[#E5E1D8]">
                <span className="text-[#A0988E] block text-[10px]">الموقع التقريبي</span>
                <strong className="text-[#5B4D3F]">{[report.neighborhood, report.city].filter(Boolean).join('، ') || 'غير متوفر'}</strong>
              </div>
            </div>

            {/* RESCUE COORDINATION & REPORTER DETAILS (REAL DATA ONLY) */}
            <div className="p-4 rounded-xl bg-emerald-50/80 border border-emerald-200 space-y-3">
              <div className="flex items-center justify-between border-b border-emerald-200/70 pb-2">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center">
                    <Phone className="w-3.5 h-3.5" />
                  </div>
                  <h4 className="text-xs font-bold text-emerald-950">بيانات المبلّغ والتنسيق الميداني</h4>
                </div>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                  isReporterStillThere
                    ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                    : 'bg-amber-50 text-amber-800 border-amber-200'
                }`}>
                  {isReporterStillThere ? '✓ المبلّغ متواجد بالموقع' : 'مغادر للموقع'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {/* Reporter Personal Info */}
                <div className="space-y-1.5 bg-white/90 p-2.5 rounded-lg border border-emerald-100">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-stone-500 text-[11px]">اسم المبلّغ:</span>
                    <strong className="text-stone-900 font-bold">{reporterDisplayName}</strong>
                  </div>
                  <div className="flex items-center justify-between gap-1 pt-1 border-t border-stone-100">
                    <span className="text-stone-500 text-[11px]">الهاتف:</span>
                    <div className="flex items-center gap-1 flex-wrap justify-end">
                      {reporterPhoneInfo ? (
                        <>
                          <span className="font-mono text-stone-900 text-xs font-bold" dir="ltr">
                            {reporterPhoneInfo.display}
                          </span>
                          <a
                            href={reporterPhoneInfo.telHref}
                            className="p-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white transition inline-flex items-center"
                            title="اتصال هاتفي"
                          >
                            <Phone className="w-3 h-3" />
                          </a>
                          <a
                            href={reporterPhoneInfo.whatsappHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-1.5 py-0.5 rounded-md bg-green-600 hover:bg-green-700 text-white font-bold text-[10px] transition"
                            title="واتساب"
                          >
                            واتساب
                          </a>
                        </>
                      ) : (
                        <>
                          <span className="text-stone-400 font-bold text-[11px]">غير متوفر</span>
                          <button
                            type="button"
                            disabled
                            className="p-1 rounded-md bg-stone-200 text-stone-400 inline-flex items-center cursor-not-allowed"
                            title="رقم الهاتف غير متوفر"
                          >
                            <Phone className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled
                            className="px-1.5 py-0.5 rounded-md bg-stone-200 text-stone-400 font-bold text-[10px] cursor-not-allowed"
                            title="واتساب غير متوفر"
                          >
                            واتساب
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="pt-1 border-t border-stone-100">
                    <span className="text-stone-500 text-[10px] block">عنوان سكن المبلّغ:</span>
                    <span className={`text-[11px] font-medium block ${reporterResidentialAddress === 'غير متوفر' ? 'text-stone-400' : 'text-stone-800'}`}>
                      {reporterResidentialAddress}
                    </span>
                  </div>
                </div>

                {/* Animal Reported Location */}
                <div className="space-y-1.5 bg-white/90 p-2.5 rounded-lg border border-emerald-100">
                  <div>
                    <span className="text-stone-500 text-[10px] block">موقع تواجد الحيوان:</span>
                    <strong className="text-emerald-950 text-[11px] block">
                      {animalLocationDisplay}
                    </strong>
                  </div>
                  {report.landmark && (
                    <div className="pt-1 border-t border-stone-100 flex items-center justify-between gap-2">
                      <span className="text-stone-500 text-[10px]">أقرب معلم:</span>
                      <span className="text-stone-800 text-[11px]">{report.landmark}</span>
                    </div>
                  )}
                  {report.accessNotes && (
                    <div className="pt-1 border-t border-stone-100">
                      <span className="text-stone-500 text-[10px] block">ملاحظات الاقتراب:</span>
                      <span className="text-stone-700 text-[10px] block">{report.accessNotes}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Responsible Association & Atomic Action Controls (Approved Associations ONLY) */}
            <div className="p-4 rounded-xl border border-[#E5E1D8] bg-[#F9F7F2] space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-xs font-bold text-[#7A7167]">الجمعية المسؤولة عن الحالة:</span>
                {report.isAssigned ? (
                  <span className={`text-xs font-bold px-2.5 py-0.5 rounded-md border ${statusInfo.color}`}>
                    {statusInfo.text}
                  </span>
                ) : (
                  <span className="text-xs font-bold text-red-700 bg-red-50 px-2.5 py-0.5 rounded-md border border-red-200">
                    غير مستلمة
                  </span>
                )}
              </div>
              <div className="text-sm font-bold text-[#5B4D3F]">
                {report.leadResponderName
                  ? renderAuthorButton(report.leadResponderName, report.leadResponderId, undefined, 'text-sm')
                  : 'لم يتم استلام الحالة من قبل جمعية معتمدة بعد'}
              </div>

              {/* Approved Association Case Lifecycle Controls */}
              {isApprovedAssociation && !report.isAssigned && (
                <button
                  type="button"
                  disabled={isAccepting}
                  onClick={handleAcceptCase}
                  className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition disabled:opacity-50"
                >
                  <Hand className="w-4 h-4" />
                  <span>{isAccepting ? 'جاري الاستلام...' : 'استلام الحالة'}</span>
                </button>
              )}

              {isApprovedAssociation && report.isAssigned && (report.status !== 'resolved' && report.status !== 'closed') && (
                <div className="space-y-2 pt-2 border-t border-[#E5E1D8]">
                  {report.animalCount > 1 && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-bold text-[#5B4D3F]">متابعة فردية للحيوانات (اختياري):</p>
                      {Array.from({ length: report.animalCount }).map((_, idx) => {
                        const existing = animalOutcomes.find((o) => o.index === idx) || { index: idx, label: `حيوان ${idx + 1}`, note: '' };
                        return (
                          <div key={idx} className="flex gap-2">
                            <span className="text-[11px] text-[#7A7167] w-16 shrink-0 pt-1.5">حيوان {idx + 1}:</span>
                            <input
                              type="text"
                              value={existing.note}
                              onChange={(e) => {
                                const val = e.target.value;
                                setAnimalOutcomes((prev) => {
                                  const next = prev.filter((o) => o.index !== idx);
                                  next.push({ index: idx, label: `حيوان ${idx + 1}`, note: val });
                                  return next.sort((a, b) => a.index - b.index);
                                });
                              }}
                              placeholder="تم العلاج، استضافة مؤقتة، تبني..."
                              className="flex-1 px-2.5 py-1.5 rounded-lg border border-[#E5E1D8] bg-white text-[11px]"
                            />
                          </div>
                        );
                      })}
                    </div>
                  )}
                  <input
                    type="text"
                    value={resolutionNote}
                    onChange={(e) => setResolutionNote(e.target.value)}
                    placeholder="ملاحظة إغلاق الحالة (اختياري)..."
                    className="w-full px-3 py-2 rounded-lg border border-[#E5E1D8] bg-white text-xs"
                  />
                  <button
                    type="button"
                    disabled={isUpdatingStatus}
                    onClick={handleResolveCase}
                    className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{isUpdatingStatus ? 'جاري التحديث...' : 'تم التكفل بالحالة'}</span>
                  </button>
                </div>
              )}

              {isApprovedAssociation && (report.status === 'resolved' || report.status === 'closed') && (
                <button
                  type="button"
                  disabled={isUpdatingStatus}
                  onClick={handleReopenCase}
                  className="w-full py-2 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-800 text-xs font-bold flex items-center justify-center gap-1.5 transition disabled:opacity-50"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>إعادة فتح الحالة للمتابعة</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* STATUS TIMELINE & MEDICAL INTERVENTIONS */}
        <div className="pt-6 border-t border-[#F5F2ED] space-y-4">
          <h3 className="text-sm font-bold text-[#5B4D3F] flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#D4A373]" />
            <span>سجل التطورات والتدخلات الطبية الميدانية</span>
          </h3>

          <div className="space-y-3">
            {isLoadingHistory ? (
              <div className="p-4 rounded-xl bg-[#FDFCF9] border border-[#E5E1D8] text-xs text-[#7A7167]">
                جاري تحميل سجل التطورات...
              </div>
            ) : canQueryFailed ? (
              <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>تعذر تحميل سجل التطورات من قاعدة البيانات حالياً. يرجى المحاولة لاحقاً.</span>
              </div>
            ) : combinedTimeline.length > 0 ? (
              combinedTimeline.map((item) => {
                const dateObj = new Date(item.createdAt);
                const dateText = dateObj.toLocaleDateString('ar-SY');
                const timeText = dateObj.toLocaleTimeString('ar-SY', { hour: '2-digit', minute: '2-digit' });
                const isStatus = item.kind === 'status';
                const badgeLabel = isStatus
                  ? getStatusDisplay(item.status).text
                  : REPORT_UPDATE_TYPE_LABELS[item.updateType]?.ar || item.title;

                return (
                  <div
                    key={`${item.kind}_${item.id}`}
                    className={`p-4 rounded-xl border flex items-start gap-3 ${
                      item.isMedical
                        ? 'bg-teal-50/50 border-teal-200'
                        : 'bg-[#FDFCF9] border-[#E5E1D8]'
                    }`}
                  >
                    <div className={`w-8 h-8 rounded-full border flex items-center justify-center font-bold text-xs shrink-0 mt-0.5 ${
                      item.isMedical
                        ? 'bg-teal-100 text-teal-800 border-teal-300'
                        : 'bg-[#F5F2ED] text-[#5B4D3F] border-[#E5E1D8]'
                    }`}>
                      {item.isMedical ? <Stethoscope className="w-4 h-4" /> : isStatus ? '✓' : <Building className="w-3.5 h-3.5" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-1.5 flex-wrap text-xs">
                          {renderAuthorButton(item.actorName, item.actorResponderId, item.actorVolunteerId)}
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                            item.isMedical
                              ? 'bg-teal-100 text-teal-900 border-teal-300'
                              : isStatus
                                ? 'bg-[#F5F2ED] text-[#5B4D3F] border-[#E5E1D8]'
                                : 'bg-amber-50 text-amber-900 border-amber-200'
                          }`}>
                            {badgeLabel}
                          </span>
                        </div>
                        <span className="text-[10px] text-[#A0988E] font-mono">
                          {dateText} — {timeText}
                        </span>
                      </div>
                      {item.content && (
                        <p className="text-xs text-[#7A7167] mt-1.5 leading-relaxed whitespace-pre-line">
                          {item.content}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })
            ) : (
              <p className="text-xs text-[#A0988E]">لا توجد تحديثات إضافية بعد.</p>
            )}
          </div>
        </div>

        {/* PUBLIC UPDATES & INTER-ASSOCIATION COORDINATION BULLETIN */}
        <div className="pt-6 border-t border-[#F5F2ED] space-y-4">
          <h3 className="text-sm font-bold text-[#5B4D3F] flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-[#D4A373]" />
            <span>نشرة المتابعة والتنسيق المباشر</span>
          </h3>

          {updatesError && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>تعذر تحميل نشرة المتابعة والتنسيق من قاعدة البيانات.</span>
            </div>
          )}

          {!isLoadingHistory && !updatesError && updatesList.length === 0 && (
            <p className="text-xs text-[#A0988E]">لا توجد تعليقات أو تحديثات تنسيق مسجلة بعد.</p>
          )}

          {updatesList.map((up) => {
            const upDate = new Date(up.createdAt);
            const isResponderAuthor = Boolean(up.authorResponderId || up.authorRole === 'responder');
            const typeInfo = REPORT_UPDATE_TYPE_LABELS[up.updateType || 'comment'];

            return (
              <div key={up.id} className="p-4 rounded-xl bg-[#F9F7F2] border border-[#E5E1D8] space-y-1.5">
                <div className="flex items-center justify-between text-xs gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {renderAuthorButton(up.authorName || 'غير متوفر', up.authorResponderId, up.authorVolunteerId)}
                    <span className="text-[#7A7167] text-[11px]">
                      ({up.authorResponderId ? 'جمعية' : up.authorVolunteerId || up.authorRole === 'volunteer' ? 'متطوع' : 'المبلّغ'})
                    </span>
                    {typeInfo && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-white border border-[#E5E1D8] text-[#5B4D3F]">
                        {typeInfo.ar}
                      </span>
                    )}
                  </div>
                  <span className="text-[#A0988E] text-[10px] font-mono">
                    {upDate.toLocaleDateString('ar-SY')} — {upDate.toLocaleTimeString('ar-SY', { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
                <p className="text-xs text-[#4A433B] leading-relaxed whitespace-pre-line">{up.content}</p>
              </div>
            );
          })}

          {/* Add update comment box (volunteers, approved associations, admins, and report owner) */}
          {canPostCoordinationUpdate && (
            <form onSubmit={handlePostUpdate} className="space-y-2.5 pt-2">
              {isAuthorizedResponder && (
                <div className="flex items-center gap-2 flex-wrap">
                  <label htmlFor="update-type-select" className="text-[11px] font-bold text-[#5B4D3F]">
                    نوع التحديث:
                  </label>
                  <select
                    id="update-type-select"
                    value={selectedUpdateType}
                    onChange={(e) => setSelectedUpdateType(e.target.value as ReportUpdateType)}
                    className="px-3 py-1.5 rounded-xl border border-[#E5E1D8] bg-[#FDFCF9] text-xs text-[#2D2D2D] focus:ring-2 focus:ring-[#D4A373]"
                  >
                    {COORDINATION_UPDATE_TYPES.map((typeKey) => (
                      <option key={typeKey} value={typeKey}>
                        {REPORT_UPDATE_TYPE_LABELS[typeKey].ar}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <textarea
                required
                rows={2}
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="أضف ملاحظة أو استفساراً جديداً حول تطور الحالة..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E1D8] bg-[#FDFCF9] text-xs text-[#2D2D2D] focus:ring-2 focus:ring-[#D4A373]"
              />

              {feedback && (
                <div
                  className={`p-3 rounded-xl text-xs font-bold border ${
                    feedback.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-red-50 border-red-200 text-red-700'
                  }`}
                >
                  {feedback.message}
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 rounded-xl bg-[#D4A373] hover:bg-[#C28E5A] text-white font-bold text-xs shadow-xs transition flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{isSubmitting ? t.saving : 'إرسال التحديث'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      {/* Clickable Public Association Profile Modal */}
      <PublicAssociationProfileModal
        responderId={activeProfileResponder?.id || null}
        fallbackName={activeProfileResponder?.name}
        onClose={() => setActiveProfileResponder(null)}
      />

      {/* Clickable Public Volunteer Profile Modal */}
      <PublicVolunteerProfileModal
        volunteer={activeProfileVolunteer}
        onClose={() => setActiveProfileVolunteer(null)}
      />
    </div>
  );
};
