import type { AxiosInstance, AxiosResponse } from 'axios';

/**
 * Types for services/api.js.
 *
 * This file had drifted badly from the module it describes: it declared
 * getClass6MathRoster, which was renamed to getClassRoster long ago, and was
 * missing roughly twenty functions that do exist. Every screen importing one of
 * those got "has no exported member", which is why `tsc` reported dozens of
 * errors across the app and nobody could tell a real type error from the noise.
 *
 * Keep it in step with api.js when adding an endpoint.
 */

export type UserRole = 'STUDENT' | 'PARENT' | 'TEACHER' | 'DRIVER' | 'ADMIN' | 'PRINCIPAL';

export interface LoginResponse {
  token: string;
  role: UserRole;
  firstName?: string;
  lastName?: string;
  email?: string;
  schoolName?: string;
  academicYearName?: string;
  accountType?: 'SCHOOL' | 'FAMILY';
  theme?: string | null;
}

export interface CurriculumTopic {
  id?: string;
  topicName: string;
  subjectType: string;
  standard: number;
  topicOrder: number;
  xpReward: number;
}

export interface UserProfile {
  firstName: string;
  lastName: string;
  email: string;
  role: UserRole;
  // The server has always returned these three; the type just never said so.
  fullName?: string;
  schoolName?: string | null;
  academicYearName?: string | null;
  // Added with profile photographs.
  userId?: string;
  hasPhoto?: boolean;
  photoUpdatedAt?: string | null;
}

export interface RosterStudent {
  id: string;
  name: string;
  rollNumber: string;
  className?: string;
}

export interface AttendanceRecord {
  studentId: string;
  status: 'PRESENT' | 'ABSENT';
}

export interface SubjectPerformance {
  subjectCode: string;
  averagePercentage: number;
  trend: number[];
}

export interface Subject {
  id: string;
  code: string;
  displayName: string;
  colorHex?: string | null;
  active: boolean;
  sortOrder: number;
}

/** What a teacher may recognise a child for. */
export interface Badge {
  code: string;
  label: string;
  emoji: string;
  points: number;
  suggestion: string;
}

/** One thing a child was recognised for. */
export interface Award {
  id: string;
  studentId: string;
  badgeCode: string;
  label: string;
  emoji: string;
  points: number;
  reason: string;
  awardedByName: string | null;
  createdAt: string;
}

/** Someone other than a guardian who may collect a child. */
export interface WaiverRequestResult {
  status: string;
  message: string;
}

export interface PickupContact {
  id: string;
  name: string;
  relationship?: string | null;
  phone?: string | null;
}

/** A child, as a teacher sees them on a phone. */
export interface StudentProfile {
  studentId: string;
  firstName: string;
  lastName: string;
  rollNumber?: string | null;
  gradeName?: string | null;
  sectionName?: string | null;
  ageYears?: number | null;
  dateOfBirth?: string | null;
  medicalNotes?: string | null;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
  pickupContacts: PickupContact[];
  primaryGuardian?: string | null;
  guardianPhone?: string | null;
  attendancePercentage: number;
  presentCount: number;
  absentCount: number;
  schoolXp: number;
  awards: Award[];
}

export type ApiObject = Record<string, any>;

export function getApiHost(): string;

export function login(email: string, password: string): Promise<AxiosResponse<LoginResponse>>;
export function logout(): Promise<void>;

export function getStudentDashboard(): Promise<ApiObject>;
export function getParentDashboard(studentId?: string): Promise<ApiObject>;
export type AccessLevel = 'NONE' | 'VIEW' | 'FULL';
export function getMyAccess(): Promise<{ features: Record<string, AccessLevel> }>;
export function getUserProfile(): Promise<UserProfile>;
export function profilePhotoUrl(userId?: string | null, updatedAt?: string | null): string | null;
/** The photo as a data URI, fetched with the caller's token. Null when there is none. */
export function fetchProfilePhoto(
  userId?: string | null, updatedAt?: string | null,
): Promise<string | null>;
export function uploadProfilePhoto(input: { uri: string; mimeType?: string }): Promise<ApiObject>;
export function deleteProfilePhoto(): Promise<ApiObject>;

export function getCurriculumTopics(subjectEnum: string, standard?: number): Promise<CurriculumTopic[]>;
export function getParentAttendance(studentId?: string): Promise<ApiObject>;
export function getSubjectPerformance(studentId?: string): Promise<SubjectPerformance[]>;
export function getSubjects(): Promise<Subject[]>;
export function downloadReportCard(term: string, studentId?: string): Promise<string>;

export function getClassRoster(sectionId?: string): Promise<RosterStudent[]>;
export function submitClassAttendance(attendanceRecord: AttendanceRecord[]): Promise<ApiObject>;

export function getStudentProgress(): Promise<ApiObject>;
export function getStudentAttendance(): Promise<ApiObject>;
export function getStudentTasks(): Promise<any[]>;
export function getMySubjects(): Promise<import('../components/school/Subjects').SubjectSummary[]>;
export function getChildSubjects(studentId: string): Promise<import('../components/school/Subjects').SubjectSummary[]>;
export function getStudentSyllabus(): Promise<ApiObject>;
export interface TenupTopic {
  topicId: string; chapter: string; chapterName?: string; topicName?: string;
  lastScore: number | null; lastMax: number | null;
  /** When the latest chapter check was finished (ISO, server time). */
  lastAt?: string | null;
}
export function getTenupTopics(): Promise<TenupTopic[]>;
export function getTenupLaunch(topicId: string): Promise<{ url: string }>;
export function getTaskQuestions(taskId: string): Promise<Record<string, string>>;
export function submitTask(input: {
  taskId: string;
  notes?: string;
  answers?: string[];
}): Promise<ApiObject>;
export function claimQuest(questId: string): Promise<ApiObject>;
export function getStudentTimetable(): Promise<ApiObject[]>;
export function getStudentAnnouncements(): Promise<ApiObject[]>;
export function getStudentPerformance(): Promise<ApiObject[]>;
export function redeemSchoolReward(rewardId: string): Promise<ApiObject>;
export function redeemParentReward(rewardId: string): Promise<ApiObject>;

export function getNotifications(): Promise<any[]>;
export function getUnreadNotificationCount(): Promise<number>;
export function markNotificationRead(id: string): Promise<ApiObject>;
export function markAllNotificationsRead(): Promise<ApiObject>;

export function getTeacherClasses(): Promise<ApiObject[]>;
export function getAssessmentsForClass(classSectionId: string): Promise<ApiObject[]>;
export function createAssessment(payload: ApiObject): Promise<ApiObject>;
export function getAssessmentDetail(assessmentId: string): Promise<ApiObject>;
export function submitAssessmentScores(assessmentId: string, scores: ApiObject[]): Promise<ApiObject>;

export function createTeacherTask(payload: ApiObject): Promise<ApiObject>;
export function searchMyStudents(query?: string): Promise<ApiObject[]>;

export interface TeacherQueue {
  pendingSubmissions: ApiObject[];
  pendingProgress: ApiObject[];
}
export function getTeacherQueue(): Promise<TeacherQueue>;
export function decideMilestone(submissionId: string, action: 'approve' | 'reject', reason?: string, feedback?: string): Promise<ApiObject>;
export function decideProgress(studentProgressId: string, action: 'approve' | 'reject', reason?: string): Promise<ApiObject>;

export function getTimetableToday(): Promise<ApiObject[]>;
export function getTimetableWeek(): Promise<Record<string, ApiObject[]>>;

export function getConversations(): Promise<ApiObject[]>;
export function startConversation(payload: ApiObject): Promise<ApiObject>;
export function getConversationThread(conversationId: string): Promise<ApiObject[]>;
export function sendConversationReply(conversationId: string, body: string): Promise<ApiObject>;
export function getTeacherMessageRoster(): Promise<ApiObject[]>;
export function getParentMessageTeachers(studentId?: string): Promise<ApiObject[]>;

export function getMyBusRoute(): Promise<ApiObject>;
export function pingDriverLocation(latitude: number, longitude: number): Promise<ApiObject>;
export function getParentBusLocation(studentId?: string): Promise<ApiObject>;
export type DailyReportMeal = { meal: string; eaten: string; code: string };
export type DailyReport = {
  date: string; mood: string | null; meals: DailyReportMeal[]; nap: string | null;
  toiletVisits: number | null; requests: string[]; note: string | null; activities: string | null;
};
export type DailyReportView = { available: boolean; childName: string | null; report: DailyReport | null; days: string[] };
export function getParentDailyReport(studentId?: string, date?: string): Promise<DailyReportView>;
export type PickupToday = {
  available: boolean; childName: string | null; status: 'NOT_ARRIVED' | 'IN_SCHOOL' | 'COLLECTED' | null;
  arrivedAt: string | null; collectedAt: string | null; collectedBy: string | null; offList: boolean;
};
export function getParentPickupToday(studentId?: string): Promise<PickupToday>;
export type ObservationRow = {
  id: string; date: string; areaKey: string; area: string; note: string;
  thumbUrl: string | null; photoUrl: string | null; shared: boolean; canDelete: boolean;
};
export type ProgressReportRow = { id: string; title: string; period: string; published: boolean };
export type ParentJourney = { available: boolean; childName: string | null; observations: ObservationRow[]; reports: ProgressReportRow[] };
export type ProgressAreaLine = {
  key: string; label: string; progress: string | null; progressLabel: string | null; comment: string | null; evidence: ObservationRow[];
};
export type ProgressReport = {
  id: string; studentId: string; childName: string; title: string; period: string; published: boolean;
  overallComment: string | null; areas: ProgressAreaLine[];
};
export function getParentJourney(studentId?: string): Promise<ParentJourney>;
export function getParentProgressReport(id: string): Promise<ProgressReport>;

export function getSupportedLanguages(): Promise<ApiObject[]>;
export function setPreferredLanguage(language: string): Promise<ApiObject>;
export function getParentAnnouncements(): Promise<ApiObject[]>;
export function getAnnouncementLocalized(id: string, lang: string): Promise<{ title: string; content: string }>;
export function getAnnouncementSpeech(id: string, lang: string): Promise<{ audioBase64: string; contentType: string }>;
export function getMessageLocalized(conversationId: string, messageId: string, lang: string): Promise<ApiObject>;
export function getMessageSpeech(conversationId: string, messageId: string, lang: string): Promise<{ audioBase64: string; contentType: string }>;
export function sendVoiceReply(conversationId: string, audioUri: string, lang: string): Promise<ApiObject>;

export function getStudentProfile(studentId: string): Promise<StudentProfile>;
export function getBadges(): Promise<Badge[]>;
export function awardBadge(studentId: string, badgeCode: string, reason?: string): Promise<Award>;

export function requestFeeWaiver(invoiceId: string, amount: number, reason: string): Promise<WaiverRequestResult>;

export function getPendingApprovals(): Promise<ApiObject[]>;
export function decideApproval(requestId: string, action: 'approve' | 'reject'): Promise<ApiObject>;
export function getPendingWaivers(): Promise<ApiObject[]>;
export function decideWaiver(invoiceId: string, action: 'approve' | 'reject'): Promise<ApiObject>;
export function getPendingStaff(): Promise<ApiObject[]>;
export function decideStaff(userId: string, action: 'approve' | 'reject'): Promise<ApiObject>;

/**
 * Session expiry. The backend answers 401 with a reason when a token is expired,
 * invalid or absent, and keeps 403 for "signed in but not allowed" -- so only the
 * 401 path clears the login. Before this the app had no response interceptor at
 * all and read a dead session as "no data", which is how a parent was shown
 * "No fees raised yet" over money they owed.
 */
export type SessionEndedReason = 'expired' | 'invalid' | 'missing' | undefined;

/** Registered by AuthContext, which owns the state the route gate reads. */
export function setSessionExpiredHandler(
  handler: ((reason: SessionEndedReason) => void | Promise<void>) | null,
): void;

/** Clears the stored login and notifies the registered handler. Idempotent. */
export function handleSessionExpired(reason?: SessionEndedReason): Promise<void>;

/**
 * For screens that call fetch() directly and so bypass the axios interceptor.
 *
 * @returns true when the response was 401 and the session has been cleared, so
 *          the caller should stop rather than parse an error body as data
 */
export function endedSession(response: Response): Promise<boolean>;

/** One learning video as any of the three audiences sees it. */
export interface LearningVideo {
  id: string;
  youtubeId: string;
  /**
   * nocookie, rel=0, enablejsapi=1. The page appends its own `origin`, which
   * YouTube insists on before it will post the message that says a video ended.
   */
  embedUrl: string;
  title: string;
  /** Built from the id, so there is no stored address to go stale. */
  thumbnailUrl: string;
  note: string | null;
  subjectCode: string;
  sectionId: string;
  sectionName: string | null;
  postedBy: string | null;
  postedAt: string;
  watched: boolean;
  watchedCount: number;
}

export function getStudentVideos(subject?: string): Promise<LearningVideo[]>;
export function getParentVideos(studentId?: string, subject?: string): Promise<LearningVideo[]>;
/** Idempotent on the server, so calling it twice is not worth guarding against. */
export function markVideoWatched(videoId: string): Promise<{ status: string; first: boolean }>;
export function getTeacherVideos(): Promise<LearningVideo[]>;
export function postTeacherVideo(payload: {
  url: string; sectionId: string; subjectCode: string; note?: string | null;
}): Promise<LearningVideo>;
export function removeTeacherVideo(videoId: string): Promise<{ status: string }>;

declare const api: AxiosInstance;

export default api;

export interface GalleryAlbum {
  id: string;
  title: string;
  audienceType: 'SCHOOL' | 'GRADE' | 'SECTION';
  audienceLabel: string;
  createdAt: string;
  photoCount: number;
  coverUrl: string | null;
  canAddPhotos: boolean;
}

export interface GalleryPhoto {
  id: string;
  width: number | null;
  height: number | null;
  addedAt: string;
  withheldForConsent: boolean;
  thumbUrl: string | null;
  displayUrl: string | null;
  taggedNames: string[];
}

export function getGalleryStatus(): Promise<{ available: boolean; message: string | null }>;
export function getGalleryAlbums(): Promise<GalleryAlbum[]>;
export function getGalleryPhotos(albumId: string): Promise<GalleryPhoto[]>;
export function removeGalleryPhoto(photoId: string): Promise<{ status: string }>;
export function uploadGalleryPhoto(albumId: string, picked: { uri: string; mimeType?: string }): Promise<GalleryPhoto>;

// ─── Family accounts ────────────────────────────────────────────────────────

export interface SessionResponse {
  token: string;
  role: UserRole;
  firstName?: string;
  lastName?: string;
  email?: string;
  schoolName?: string | null;
  academicYearName?: string | null;
  accountType?: 'SCHOOL' | 'FAMILY';
  theme?: string | null;
}

export interface FamilyChild {
  id: string;
  firstName: string;
  lastName?: string;
  gradeName?: string | null;
  username?: string | null;
  xp: number;
}

export function familySignup(body: { fullName: string; email: string; password: string; pin: string; consent: boolean }): Promise<SessionResponse>;
export function getFamilyChildren(): Promise<FamilyChild[]>;
export function addFamilyChild(body: { firstName: string; lastName?: string; gradeName?: string; username: string; pin: string }): Promise<FamilyChild>;
export function updateFamilyChild(id: string, changes: { firstName?: string; lastName?: string; gradeName?: string; pin?: string }): Promise<FamilyChild>;
export function removeFamilyChild(id: string): Promise<unknown>;
export function openChildProfile(id: string): Promise<SessionResponse>;
export function openParentProfile(pin: string): Promise<SessionResponse>;
export function changeParentPin(currentPassword: string, pin: string): Promise<unknown>;
export function assignParentQuest(body: { studentId: string; title: string; xpReward: number }): Promise<unknown>;
export function approveParentQuest(questId: string): Promise<unknown>;
export function addParentReward(body: { studentId: string; title: string; xpCost: number }): Promise<unknown>;
export function decideParentReward(rewardId: string, action: 'approve' | 'hold' | 'deliver'): Promise<unknown>;

// ─── Family store and progress ──────────────────────────────────────────────

export interface StoreItem {
  id: string; title: string; emoji: string; xpCost: number; status: string;
  repeatable: boolean; requestedByChild: boolean; affordable: boolean; needed: number; progress?: number;
}
export interface LevelInfo { level: number; lifetimeXp: number; progress: number; intoLevel: number; toNext: number; perLevel: number }
export interface StreakInfo { current: number; best: number; activeToday: boolean; lastSeven: boolean[]; newToday?: boolean }
export interface AchievementBadge { key: string; emoji: string; title: string; how: string; progress: number; target: number; unlocked: boolean }
export interface KidChild { id: string; firstName: string; lastName?: string; gradeName?: string | null; avatar: string; avatarKey: string }
export interface KidQuest { id: string; title: string; xp: number; status: string }
export interface KidHome {
  child: KidChild; level: LevelInfo; balance: number; streak: StreakInfo;
  openQuests: KidQuest[]; waitingQuests: KidQuest[]; doneQuests?: KidQuest[]; dailyQuests?: DailyQuest[]; store: StoreItem[]; claimed: StoreItem[];
  wishCount: number; goal: StoreItem | null;
  volunteer?: { waiting: number; answered: { id: string; title: string; emoji: string; rewarded: boolean; xp?: number | null; comment?: string | null }[] };
  badges: { unlocked: number; total: number; keys: string[]; recent: AchievementBadge[]; next: AchievementBadge | null };
}
export interface KidProfile {
  child: KidChild; level: LevelInfo; balance: number; streak: StreakInfo;
  stats: { questsDone: number; xpEarned: number; rewardsClaimed: number; wishesMade: number; activeDays: number };
  badges: AchievementBadge[];
  calendar: { date: string; day: number; active: boolean; xp: number; future: boolean; today: boolean }[];
  week: { date: string; label: string; xp: number }[];
  avatars: { key: string; emoji: string; label: string; unlockLevel: number; unlocked: boolean }[];
  goal: StoreItem | null;
}
export interface StorePage {
  child: KidChild; balance: number; goalId: string | null;
  items: StoreItem[]; wishes: StoreItem[]; claimed: StoreItem[]; given: StoreItem[]; declined: StoreItem[];
}

export function getKidHome(): Promise<KidHome>;
export function getKidProfile(): Promise<KidProfile>;
export function setKidAvatar(key: string): Promise<unknown>;
export function setKidGoal(rewardId: string | null): Promise<unknown>;
export function getKidStore(): Promise<StorePage>;
export function addKidWish(body: { title: string; emoji?: string }): Promise<StoreItem>;
export function buyStoreItem(id: string): Promise<{ item: StoreItem; balance: number }>;
export function getFamilyStore(studentId: string): Promise<StorePage>;
export function addFamilyStoreItem(body: { studentId?: string | null; title: string; emoji?: string; xpCost: number; repeatable?: boolean }): Promise<{ added: number }>;
export function priceWish(id: string, xpCost: number, repeatable?: boolean): Promise<unknown>;
export function declineWish(id: string): Promise<unknown>;
export function archiveStoreItem(id: string): Promise<unknown>;
export function markStoreItemGiven(id: string): Promise<unknown>;
export function getChildProfile(id: string): Promise<KidProfile>;
export function saveUserTheme(theme: string | null): Promise<unknown>;

export interface VolunteerTask {
  id: string; title: string; note?: string | null; emoji: string;
  status: 'SUBMITTED' | 'REWARDED' | 'NOT_REWARDED';
  xp?: number | null; comment?: string | null; createdAt: string; reviewedAt?: string | null;
  photoThumb?: string | null; photo?: string | null;
}
export function submitVolunteerTask(body: { title: string; note?: string; emoji?: string; photo?: { uri: string; mimeType?: string | null } | null }): Promise<VolunteerTask>;
export function getMyVolunteerTasks(): Promise<VolunteerTask[]>;
export function getChildVolunteerTasks(studentId: string): Promise<VolunteerTask[]>;
export function reviewVolunteerTask(id: string, body: { rewarded: boolean; xp?: number; comment?: string }): Promise<VolunteerTask>;

// ─── Parent insights (family) ───────────────────────────────────────────────

export type InboxKind = 'QUEST' | 'DAILY' | 'HELPED' | 'HAND_OVER' | 'WISH';
export interface InboxItem {
  kind: InboxKind; id: string; childId: string; childName: string; childAvatar: string; at: string | null;
  title: string; xp?: number; emoji?: string; note?: string | null; photoThumb?: string | null;
  date?: string; dayNumber?: number; targetDays?: number | null;
}
export interface FamilyInbox { total: number; counts: Record<InboxKind, number>; items: InboxItem[] }
export interface InterestTag { key: string; label: string; emoji: string }
export interface ChildCard {
  id: string; firstName: string; lastName?: string; gradeName?: string | null; username?: string | null;
  avatar: string; level: LevelInfo; balance: number; streak: number;
  questsDone: number; waitingQuests: number; openQuests: number; wishes: number; toHandOver: number;
  activeToday: boolean; volunteerToReview?: number; xp: number; dailyToReview?: number;
  week: { label: string; xp: number; active: boolean; today: boolean }[];
  weekXp: number; goal: StoreItem | null; interests: InterestTag[];
}
export interface InterestArea extends InterestTag { points: number; share: number; done: number; chose: number; examples: string[] }
export interface QuestIdea { title: string; xp: number; area: string; emoji: string }
export interface ChildInterests {
  child: KidChild; signals: number; areas: InterestArea[]; ideas: QuestIdea[];
  untried: (InterestTag & { idea: { title: string; xp: number } })[];
}
export function getFamilyInbox(): Promise<FamilyInbox>;
export function getChildInterests(id: string): Promise<ChildInterests>;

// ─── Daily quests (family) ──────────────────────────────────────────────────

export type DailyDayState = 'DONE' | 'WAITING' | 'SKIPPED' | 'MISSED' | 'TODAY' | 'FUTURE' | 'BEFORE';
export interface DailyQuest {
  id: string; studentId: string; childName: string; title: string; emoji: string | null;
  xpPerDay: number; targetDays: number | null; bonusXp: number;
  restartOnMiss: boolean; allowedMissesPerWeek: number;
  status: 'ACTIVE' | 'COMPLETED' | 'STOPPED'; startedOn: string;
  done: number; run: number; restarts: number; missesThisWeek: number;
  progress: number | null; nextMilestone: number | null;
  today: 'NONE' | 'SUBMITTED' | 'APPROVED' | 'REJECTED' | 'SKIPPED'; canTick: boolean;
  /** Days skipped since the start; skips left this week (null: no limit); whether today can be skipped. */
  skipped: number; skipsLeftThisWeek: number | null; canSkip: boolean;
  calendar: { date: string; label: string; day: number; state: DailyDayState }[];
  waiting: { dayId: string; date: string }[];
}
export interface DailyQuestRequest {
  studentId: string | null; title: string; emoji?: string | null; xpPerDay: number; targetDays: number | null;
  bonusXp: number; restartOnMiss: boolean; allowedMissesPerWeek: number;
}
export function createDailyQuest(body: DailyQuestRequest): Promise<DailyQuest[]>;
export function getChildDailyQuests(studentId: string): Promise<DailyQuest[]>;
export function stopDailyQuest(id: string): Promise<DailyQuest>;
export function editDailyQuest(id: string, edit: { title?: string; xpPerDay?: number; bonusXp?: number }): Promise<DailyQuest>;
export function editParentQuest(questId: string, edit: { title?: string; xpReward?: number }): Promise<{ status: string; title: string; xpReward: number }>;
export function reviewDailyDay(dayId: string, approved: boolean): Promise<DailyQuest>;
export function tickDailyQuest(id: string): Promise<DailyQuest>;
export function skipDailyQuest(id: string): Promise<DailyQuest>;
