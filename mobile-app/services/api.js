import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
// expo-file-system 56 moved the whole classic API behind /legacy: the package
// root now exports only File, Directory and Paths. `FileSystem.documentDirectory`
// was therefore undefined and `FileSystem.downloadAsync` was not a function, so
// downloadReportCard threw for every parent who tried it. Importing from
// /legacy restores it; porting to the File/Paths API is a separate change.
import * as FileSystem from 'expo-file-system/legacy';

import { downscaleImage } from '../utils/downscale';

export function getApiHost() {
  const envHost = process.env.EXPO_PUBLIC_API_HOST;
  if (envHost) return envHost;
  if (typeof window !== 'undefined') return 'http://localhost:8080';
  return Platform.OS === 'android' ? 'http://10.0.2.2:8080' : 'http://localhost:8080';
}

const BASE_HOST = getApiHost();
const API_URL = `${BASE_HOST}/api/mobile`;

const api = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use(
  async (config) => {
    const token = await AsyncStorage.getItem('userToken');
    if (token) {
      config.headers['Authorization'] = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// ─── Session expiry ─────────────────────────────────────────────────────────
//
// A parent's token lasts 24 hours. When Rakesh's expired overnight, nothing in
// the app noticed: there was no response interceptor at all, so every screen
// read its failed request as "no data" and the Fees screen said "No fees raised
// yet. The school has not billed anything for Your child" over 450 rupees
// outstanding. The app was not inventing anything -- it simply had no way to
// tell a dead session from an empty one.
//
// The backend now answers 401 with reason=expired|invalid|missing for that, and
// keeps 403 for "signed in but not allowed". Only the 401 clears the session; a
// parent who taps through to a teacher's screen must not be signed out for it.

let onSessionExpired = null;

/**
 * Registered once by AuthContext, which owns the React state and the stored
 * login. This module cannot call a hook, so the direction is inverted: the
 * context hands its logout down here.
 */
export function setSessionExpiredHandler(handler) {
  onSessionExpired = handler;
}

/**
 * Clears the stored login and lets the app react. The route gate in
 * app/_layout.tsx renders the sign-in screen whenever userToken is null, so
 * clearing it is what sends the person there -- no navigation call needed.
 *
 * Safe to call more than once: several requests usually fail together when a
 * token expires, and the first one to arrive does the work.
 */
export async function handleSessionExpired(reason) {
  if (__DEV__) {
    console.log('[auth] session ended (' + (reason || 'unknown') + '), signing out');
  }
  try {
    await AsyncStorage.removeItem('userToken');
  } catch {
    // Storage can fail; the handler below still clears the in-memory state,
    // which is what actually gates the UI.
  }
  if (onSessionExpired) {
    await onSessionExpired(reason);
  }
}

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error?.response?.status === 401) {
      await handleSessionExpired(error.response?.data?.reason);
    }
    return Promise.reject(error);
  }
);

/**
 * For the handful of screens that call fetch() directly rather than through this
 * axios instance -- they bypass the interceptor above, so they have to say so.
 *
 * @returns true when the response was a 401 and the session has been cleared,
 *          so the caller can stop rather than parse an error body as data
 */
export async function endedSession(response) {
  if (response && response.status === 401) {
    let reason;
    try {
      reason = (await response.clone().json())?.reason;
    } catch {
      // A 401 with no JSON body is still a 401.
    }
    await handleSessionExpired(reason);
    return true;
  }
  return false;
}

export const login = async (email, password) => {
  const response = await api.post('/auth/login', { email, password });
  return response;
};

export const getStudentDashboard = async () => {
  const response = await api.get('/student/dashboard');
  return response.data;
};

// What the signed-in staff member may use, from the school's Roles &
// permissions: { features: { MESSAGES: 'NONE' | 'VIEW' | 'FULL', ... } }.
export const getMyAccess = async () => {
  const response = await api.get('/user/access');
  return response.data;
};

export const getParentDashboard = async (studentId) => {
  const response = await api.get('/parent/dashboard', { params: studentId ? { studentId } : {} });
  return response.data;
};

export const logout = async () => {
  await AsyncStorage.removeItem('userToken');
  await AsyncStorage.removeItem('userRole');
};

export const getCurriculumTopics = async (subjectEnum, standard = 6) => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.get(`${BASE_HOST}/api/curriculum`, {
    params: { syllabus: 'CBSE', standard, subject: subjectEnum },
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

export const getParentAttendance = async (studentId) => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.get(`${BASE_HOST}/api/mobile/parent/attendance`, {
    params: { studentId },
    headers: { Authorization: `Bearer ${token}` },
  });
  return Array.isArray(response.data) ? response.data : (response.data.value ?? []);
};

export const getSubjectPerformance = async (studentId) => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.get(`${BASE_HOST}/api/mobile/parent/subject-performance`, {
    params: { studentId },
    headers: { Authorization: `Bearer ${token}` },
  });
  return Array.isArray(response.data) ? response.data : (response.data.value ?? []);
};

export const getSubjects = async () => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.get(`${BASE_HOST}/api/subjects`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return Array.isArray(response.data) ? response.data : (response.data.value ?? []);
};

export const downloadReportCard = async (term, studentId) => {
  const token = await AsyncStorage.getItem('userToken');
  const params = new URLSearchParams({ term });
  if (studentId) params.set('studentId', studentId);
  const url = `${BASE_HOST}/api/mobile/parent/report-card?${params.toString()}`;
  const fileUri = `${FileSystem.documentDirectory}report_card_${term}.pdf`;
  const result = await FileSystem.downloadAsync(url, fileUri, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (result.status !== 200) {
    throw new Error(`Report card download failed with status ${result.status}`);
  }
  return result.uri;
};

export const getClassRoster = async (sectionId) => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.get(`${BASE_HOST}/api/teacher/attendance/roster/${sectionId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

export const submitClassAttendance = async (attendanceRecord) => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.post(
    `${BASE_HOST}/api/teacher/attendance/submit`,
    { attendance: attendanceRecord },
    { headers: { Authorization: `Bearer ${token}` } }
  );
  return response.data;
};

/**
 * The URL an <Image> loads a profile photo from.
 *
 * `updatedAt` is not decoration: the response is cached hard for 30 days, so
 * without it a replaced picture would sit behind the cached copy of the old one
 * until the cache expired.
 */
export const profilePhotoUrl = (userId, updatedAt) => {
  if (!userId) return null;
  const v = updatedAt ? `?v=${encodeURIComponent(updatedAt)}` : '';
  return `${BASE_HOST}/api/mobile/user/photo/${userId}${v}`;
};

/**
 * Fetch a profile photo and return it as a data URI an <Image> can render.
 *
 * <p>The endpoint requires a Bearer token, and an `<img src>` cannot send one --
 * react-native-web renders Image as exactly that, so handing it the URL produced
 * a 401 and a blank grey circle. The upload had worked; only the display was
 * broken, which is why a test asserting the bytes round-tripped through the API
 * passed while nobody could see their own photograph.
 *
 * <p>Fetched here with the token and handed on as bytes. The photo stays private:
 * this changes who asks, not who is allowed. Making the endpoint public would have
 * been the easy fix and the wrong one -- these are pictures of children.
 *
 * <p>`FileReader.readAsDataURL` rather than `URL.createObjectURL`, because
 * FileReader exists on React Native as well as on the web. One path, and no object
 * URL to remember to revoke. An avatar is tens of kilobytes after the downscale,
 * so carrying it as base64 costs little and avoids a second lifecycle to get wrong.
 */
export const fetchProfilePhoto = async (userId, updatedAt) => {
  const url = profilePhotoUrl(userId, updatedAt);
  if (!url) return null;
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.get(url, {
    headers: { Authorization: `Bearer ${token}` },
    responseType: 'blob',
  });
  return await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the photo that was fetched.'));
    reader.onload = () => resolve(reader.result);
    reader.readAsDataURL(response.data);
  });
};

/**
 * Send a picked image as the caller's profile photo.
 *
 * Two things here are web-only, and both of them broke it silently.
 *
 * `form.append('photo', { uri, name, type })` is the React Native idiom: RN's
 * FormData understands that shape and reads the file behind the uri. A browser's
 * FormData does not -- it stringifies the object, so the server received a text
 * field reading "[object Object]" and no file at all, which is why the OPTIONS
 * preflight succeeded and nothing was ever stored. On web the blob: uri the
 * picker hands back has to be fetched into a real Blob first.
 *
 * And Content-Type must NOT be set by hand on web. The boundary is generated by
 * the browser as it serialises the body; naming the type yourself sends
 * `multipart/form-data` with no boundary, and a multipart body cannot be parsed
 * without one. Native still sets it, where RN's own serialiser expects it.
 */
export const uploadProfilePhoto = async ({ uri, mimeType }) => {
  const token = await AsyncStorage.getItem('userToken');
  const type = mimeType || (uri.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg');
  const name = type === 'image/png' ? 'photo.png' : 'photo.jpg';
  const form = new FormData();
  const headers = { Authorization: `Bearer ${token}` };

  if (Platform.OS === 'web') {
    // Shrunk here because the web picker ignores the `quality` and `allowsEditing`
    // options the native one honours -- it returns the file untouched, and a real
    // photograph is several megabytes against a 1.5MB ceiling.
    const picked = await (await fetch(uri)).blob();
    const blob = await downscaleImage(picked, name);
    form.append('photo', blob, name);
    // No Content-Type: the browser sets it, with the boundary.
  } else {
    form.append('photo', { uri, name, type });
    headers['Content-Type'] = 'multipart/form-data';
  }

  const response = await axios.post(`${BASE_HOST}/api/mobile/user/photo`, form, { headers });
  return response.data;
};

export const deleteProfilePhoto = async () => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.delete(`${BASE_HOST}/api/mobile/user/photo`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

export const getUserProfile = async () => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.get(`${BASE_HOST}/api/mobile/user/profile`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

export const getStudentProgress = async () => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.get(`${BASE_HOST}/api/student/progress`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

export const getStudentAttendance = async () => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.get(`${BASE_HOST}/api/mobile/student/attendance`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

export const getStudentTasks = async () => {
  const response = await api.get('/student/tasks');
  return response.data;
};

// Work by subject: every subject the class studies, its teacher(s), marks,
// on-time completion, points, and each piece of work with feedback.
export const getMySubjects = async () => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.get(`${BASE_HOST}/api/student/subjects`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return Array.isArray(response.data) ? response.data : [];
};

export const getChildSubjects = async (studentId) => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.get(`${BASE_HOST}/api/parent/children/${studentId}/subjects`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return Array.isArray(response.data) ? response.data : [];
};

export const getStudentSyllabus = async () => {
  const response = await api.get('/student/syllabus');
  return response.data;
};

// TenUp practice (docs/integrations/acadia-tenup.md): the syllabus topics that have it, with the
// student's latest TenUp score. Empty when the school doesn't have TenUp switched on.
export const getTenupTopics = async () => {
  const response = await api.get('/student/tenup/topics');
  return Array.isArray(response.data) ? response.data : [];
};

// The TenUp address that opens a topic's chapter, with a signed note that works once, for two minutes.
export const getTenupLaunch = async (topicId) => {
  const response = await api.post('/student/tenup/launch', { topicId });
  return response.data;
};

// The reading questions a teacher attached to a task. Returns {} for task types
// that carry none, which is most of them.
export const getTaskQuestions = async (taskId) => {
  // Absolute, not through `api`. That instance's baseURL is /api/mobile, but
  // TaskApiController is mapped at /api -- so the relative form asked for
  // /api/mobile/student/tasks/{id}/questions and got a 404. The caller
  // swallows the error, so the only symptom was a reading task opening with
  // its questions silently missing.
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.get(`${BASE_HOST}/api/student/tasks/${taskId}/questions`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data || {};
};

// Handing a task in. Both endpoints existed on the server and neither was ever
// called: the app listed tasks as flat, untappable cards, so a child could read
// the title of their homework and had no way to submit it.
// Note the path: submission lives under /api/academic, not /api/mobile.
export const submitTask = async ({ taskId, notes, answers }) => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.post(
    `${BASE_HOST}/api/academic/submit-task`,
    { taskId, notes, answers },
    { headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } },
  );
  return response.data;
};

// Claiming a parent-set quest. The endpoint existed; nothing in the app called
// it, so a child could see "available to claim" and had no way to claim it.
export const claimQuest = async (questId) => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.post(`${BASE_HOST}/api/student/claim-quest/${questId}`, null, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

export const getStudentTimetable = async () => {
  const response = await api.get('/student/timetable');
  return Array.isArray(response.data) ? response.data : [];
};

export const getStudentAnnouncements = async () => {
  const response = await api.get('/student/announcements');
  return Array.isArray(response.data) ? response.data : [];
};

export const getStudentPerformance = async () => {
  const response = await api.get('/student/performance');
  return Array.isArray(response.data) ? response.data : [];
};

// Spending XP. Two kinds: the school's reward catalogue, and rewards a parent
// set aside for this child specifically.
export const redeemSchoolReward = async (rewardId) => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.post(`${BASE_HOST}/api/student/rewards/${rewardId}/redeem`, null, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

export const redeemParentReward = async (rewardId) => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.post(`${BASE_HOST}/api/student/parent-rewards/${rewardId}/redeem`, null, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

export const getNotifications = async () => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.get(`${BASE_HOST}/api/notifications`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

export const getUnreadNotificationCount = async () => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.get(`${BASE_HOST}/api/notifications/unread-count`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data.count;
};

export const markNotificationRead = async (id) => {
  const token = await AsyncStorage.getItem('userToken');
  await axios.post(`${BASE_HOST}/api/notifications/${id}/read`, {}, {
    headers: { Authorization: `Bearer ${token}` },
  });
};

export const markAllNotificationsRead = async () => {
  const token = await AsyncStorage.getItem('userToken');
  await axios.post(`${BASE_HOST}/api/notifications/read-all`, {}, {
    headers: { Authorization: `Bearer ${token}` },
  });
};

// ─── Gradebook (teacher) ────────────────────────────────────────────────────

export const getTeacherClasses = async () => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.get(`${BASE_HOST}/api/teacher/classes`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return Array.isArray(response.data) ? response.data : (response.data.value ?? []);
};

export const getAssessmentsForClass = async (classSectionId) => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.get(`${BASE_HOST}/api/teacher/assessments/class/${classSectionId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return Array.isArray(response.data) ? response.data : [];
};

export const createAssessment = async (payload) => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.post(`${BASE_HOST}/api/teacher/assessments/create`, payload, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

export const getAssessmentDetail = async (assessmentId) => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.get(`${BASE_HOST}/api/teacher/assessments/${assessmentId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

export const submitAssessmentScores = async (assessmentId, scores) => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.post(`${BASE_HOST}/api/teacher/assessments/${assessmentId}/scores`, { scores }, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

// ─── Task creation (teacher) ───────────────────────────────────────────────
// The web console has had this form since the beginning; the app could only
// list what had already been assigned.

/**
 * Learning videos.
 *
 * <p>The server returns the youtube id and a base player address; the page adds
 * its own origin, which YouTube insists on before it will post the message that
 * tells us a video finished.
 */
export const getStudentVideos = async (subject) => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.get(`${BASE_HOST}/api/mobile/student/videos`, {
    headers: { Authorization: `Bearer ${token}` },
    params: subject ? { subject } : {},
  });
  return Array.isArray(response.data) ? response.data : [];
};

export const getParentVideos = async (studentId, subject) => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.get(`${BASE_HOST}/api/mobile/parent/videos`, {
    headers: { Authorization: `Bearer ${token}` },
    params: { ...(studentId ? { studentId } : {}), ...(subject ? { subject } : {}) },
  });
  return Array.isArray(response.data) ? response.data : [];
};

/** Idempotent on the server, so calling it twice is not worth guarding here. */
export const markVideoWatched = async (videoId) => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.post(
    `${BASE_HOST}/api/mobile/student/videos/${videoId}/watched`, {},
    { headers: { Authorization: `Bearer ${token}` } });
  return response.data;
};

export const getTeacherVideos = async () => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.get(`${BASE_HOST}/api/teacher/videos`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return Array.isArray(response.data) ? response.data : [];
};

export const postTeacherVideo = async (payload) => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.post(`${BASE_HOST}/api/teacher/videos`, payload, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

export const removeTeacherVideo = async (videoId) => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.delete(`${BASE_HOST}/api/teacher/videos/${videoId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

export const createTeacherTask = async (payload) => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.post(`${BASE_HOST}/api/teacher/tasks/create`, payload, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

export const searchMyStudents = async (query) => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.get(`${BASE_HOST}/api/teacher/my-students`, {
    headers: { Authorization: `Bearer ${token}` },
    params: { q: query ?? '' },
  });
  return Array.isArray(response.data) ? response.data : [];
};

// ─── Verification queue (teacher) ──────────────────────────────────────────

export const getTeacherQueue = async () => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.get(`${BASE_HOST}/api/teacher/queue`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

// feedback: the teacher's optional comment when approving, shown to the student and parents.
export const decideMilestone = async (submissionId, action, reason, feedback) => {
  const token = await AsyncStorage.getItem('userToken');
  const params = action === 'approve'
    ? (feedback && feedback.trim() ? { submissionId, feedback: feedback.trim() } : { submissionId })
    : { submissionId, reason };
  const response = await axios.post(`${BASE_HOST}/api/teacher/milestone/${action}`, null, {
    headers: { Authorization: `Bearer ${token}` },
    params,
  });
  return response.data;
};

export const decideProgress = async (studentProgressId, action, reason) => {
  const token = await AsyncStorage.getItem('userToken');
  const params = action === 'approve' ? { studentProgressId } : { studentProgressId, reason };
  const response = await axios.post(`${BASE_HOST}/api/teacher/progress/${action}`, null, {
    headers: { Authorization: `Bearer ${token}` },
    params,
  });
  return response.data;
};

// ─── Timetable (teacher) ────────────────────────────────────────────────────

export const getTimetableToday = async () => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.get(`${BASE_HOST}/api/teacher/timetable/today`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return Array.isArray(response.data) ? response.data : [];
};

export const getTimetableWeek = async () => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.get(`${BASE_HOST}/api/teacher/timetable/week`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data ?? {};
};

// ─── Messaging (teacher + parent) ───────────────────────────────────────────

export const getConversations = async () => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.get(`${BASE_HOST}/api/messages/conversations`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return Array.isArray(response.data) ? response.data : [];
};

export const startConversation = async (payload) => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.post(`${BASE_HOST}/api/messages/conversations/start`, payload, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

export const getConversationThread = async (conversationId) => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.get(`${BASE_HOST}/api/messages/conversations/${conversationId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return Array.isArray(response.data) ? response.data : [];
};

export const sendConversationReply = async (conversationId, body) => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.post(`${BASE_HOST}/api/messages/conversations/${conversationId}/messages`, { body }, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

export const getTeacherMessageRoster = async () => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.get(`${BASE_HOST}/api/teacher/messages/roster`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return Array.isArray(response.data) ? response.data : [];
};

export const getParentMessageTeachers = async (studentId) => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.get(`${BASE_HOST}/api/parent/messages/teachers`, {
    params: { studentId },
    headers: { Authorization: `Bearer ${token}` },
  });
  return Array.isArray(response.data) ? response.data : [];
};

// ─── Bus tracking ───────────────────────────────────────────────────────────

export const getMyBusRoute = async () => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.get(`${BASE_HOST}/api/mobile/driver/route/my-route`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

export const pingDriverLocation = async (latitude, longitude) => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.post(`${BASE_HOST}/api/mobile/driver/location/ping`, { latitude, longitude }, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

export const getParentBusLocation = async (studentId) => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.get(`${BASE_HOST}/api/mobile/parent/bus-location`, {
    params: studentId ? { studentId } : {},
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

/**
 * A nursery child's day, as the teacher sent it. `available` is false when the
 * child is not in a nursery class, and the app then offers no daily report.
 */
export const getParentDailyReport = async (studentId, date) => {
  const token = await AsyncStorage.getItem('userToken');
  const params = {};
  if (studentId) params.studentId = studentId;
  if (date) params.date = date;
  const response = await axios.get(`${BASE_HOST}/api/mobile/parent/daily-report`, {
    params,
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

/** Whether a nursery child is in school today, and who collected them. */
export const getParentPickupToday = async (studentId) => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.get(`${BASE_HOST}/api/mobile/parent/pickup-today`, {
    params: studentId ? { studentId } : {},
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

/** A nursery child's learning journey: observations shared with the parents, and published term reports. */
export const getParentJourney = async (studentId) => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.get(`${BASE_HOST}/api/mobile/parent/journey`, {
    params: studentId ? { studentId } : {},
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

/** One published term report, area by area. */
export const getParentProgressReport = async (id) => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.get(`${BASE_HOST}/api/mobile/parent/progress-report/${id}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

// ─── Language: translate + text-to-speech / speech-to-text ─────────────────

export const getSupportedLanguages = async () => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.get(`${BASE_HOST}/api/mobile/languages`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return Array.isArray(response.data) ? response.data : [];
};

export const setPreferredLanguage = async (language) => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.put(`${BASE_HOST}/api/mobile/parent/language`, { language }, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

export const getParentAnnouncements = async () => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.get(`${BASE_HOST}/api/mobile/parent/announcements`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return Array.isArray(response.data) ? response.data : [];
};

export const getAnnouncementLocalized = async (id, lang) => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.get(`${BASE_HOST}/api/mobile/parent/announcements/${id}/localized`, {
    params: { lang },
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

export const getAnnouncementSpeech = async (id, lang) => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.get(`${BASE_HOST}/api/mobile/parent/announcements/${id}/speech`, {
    params: { lang },
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data; // { audioBase64, contentType }
};

export const getMessageLocalized = async (conversationId, messageId, lang) => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.get(
    `${BASE_HOST}/api/messages/conversations/${conversationId}/messages/${messageId}/localized`,
    { params: { lang }, headers: { Authorization: `Bearer ${token}` } }
  );
  return response.data;
};

export const getMessageSpeech = async (conversationId, messageId, lang) => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.get(
    `${BASE_HOST}/api/messages/conversations/${conversationId}/messages/${messageId}/speech`,
    { params: { lang }, headers: { Authorization: `Bearer ${token}` } }
  );
  return response.data; // { audioBase64, contentType }
};

export const sendVoiceReply = async (conversationId, audioUri, lang) => {
  const token = await AsyncStorage.getItem('userToken');
  const formData = new FormData();
  formData.append('audio', {
    uri: audioUri,
    name: 'voice.wav',
    type: 'audio/wav',
  });
  const response = await axios.post(
    `${BASE_HOST}/api/messages/conversations/${conversationId}/voice-reply?lang=${lang}`,
    formData,
    { headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'multipart/form-data' } }
  );
  return response.data;
};

/*
 * A child's profile for a teacher on a phone: age, allergies, emergency
 * contact and who is allowed to collect them. The information exists on the
 * web console, but the moment it is wanted is at the gate.
 */
export const getStudentProfile = async (studentId) => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.get(`${BASE_HOST}/api/mobile/teacher/student/${studentId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

/** What a teacher may recognise a child for. */
export const getBadges = async () => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.get(`${BASE_HOST}/api/mobile/teacher/badges`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

/** Recognises a child. Same service and audit trail as the web. */
export const awardBadge = async (studentId, badgeCode, reason) => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.post(
    `${BASE_HOST}/api/mobile/teacher/student/${studentId}/award`,
    { badgeCode, reason },
    { headers: { Authorization: `Bearer ${token}` } }
  );
  return response.data;
};

/* ── Principal approvals ──────────────────────────────────────────────────
 * These are the same endpoints the web console uses; they already accept the
 * app's bearer token, so the app needed a screen rather than an API.
 */
export const getPendingApprovals = async () => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.get(`${BASE_HOST}/api/principal/approvals/pending`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

export const decideApproval = async (requestId, action) => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.post(
    `${BASE_HOST}/api/principal/approvals/${requestId}/${action}`,
    {},
    { headers: { Authorization: `Bearer ${token}` } }
  );
  return response.data;
};

export const getPendingStaff = async () => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.get(`${BASE_HOST}/api/principal/staff/pending`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

export const decideStaff = async (userId, action) => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.post(
    `${BASE_HOST}/api/principal/staff/${userId}/${action}`,
    {},
    { headers: { Authorization: `Bearer ${token}` } }
  );
  return response.data;
};

/**
 * Asks the school to reduce one instalment. This is a request: a principal
 * decides, and nothing owed changes until they do.
 */
export const requestFeeWaiver = async (invoiceId, amount, reason) => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.post(
    `${BASE_HOST}/api/mobile/parent/fees/${invoiceId}/waiver-request`,
    { amount, reason },
    { headers: { Authorization: `Bearer ${token}` } }
  );
  return response.data;
};

/* Waivers live in their own queue, separate from approval requests. A
 * principal's screen has to read both or a parent's request goes unseen. */
export const getPendingWaivers = async () => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.get(`${BASE_HOST}/api/principal/fees/waivers/pending`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

export const decideWaiver = async (invoiceId, action) => {
  const token = await AsyncStorage.getItem('userToken');
  const response = await axios.post(
    `${BASE_HOST}/api/principal/fees/${invoiceId}/waiver/${action}`,
    {},
    { headers: { Authorization: `Bearer ${token}` } }
  );
  return response.data;
};

export default api;
// ─── Photos (gallery) ──────────────────────────────────────────────────────
// One API for every role; the server decides what each may see and do. The
// image links it returns expire after a few minutes, so a list is fetched
// again rather than cached.

const galleryHeaders = async () => ({ Authorization: `Bearer ${await AsyncStorage.getItem('userToken')}` });

export const getGalleryStatus = async () => {
  const response = await axios.get(`${BASE_HOST}/api/gallery/status`, { headers: await galleryHeaders() });
  return response.data;
};

export const getGalleryAlbums = async () => {
  const response = await axios.get(`${BASE_HOST}/api/gallery/albums`, { headers: await galleryHeaders() });
  return Array.isArray(response.data) ? response.data : [];
};

export const getGalleryPhotos = async (albumId) => {
  const response = await axios.get(`${BASE_HOST}/api/gallery/albums/${albumId}/photos`, {
    headers: await galleryHeaders(),
  });
  return Array.isArray(response.data) ? response.data : [];
};

export const removeGalleryPhoto = async (photoId) => {
  const response = await axios.delete(`${BASE_HOST}/api/gallery/photos/${photoId}`, {
    headers: await galleryHeaders(),
  });
  return response.data;
};

/**
 * Adds one picked photo to an album. The bytes go as the request body, not a
 * form: the server takes photos larger than the app's general upload limit
 * this way. Resolves to the new photo, or throws an Error carrying the
 * server's own words ("Please upload a JPEG or PNG photo", "larger than 12 MB").
 */
export const uploadGalleryPhoto = async (albumId, { uri, mimeType }) => {
  const picked = await (await fetch(uri)).blob();
  const type = mimeType || picked.type || 'image/jpeg';
  const response = await fetch(`${BASE_HOST}/api/gallery/albums/${albumId}/photos`, {
    method: 'POST',
    headers: { ...(await galleryHeaders()), 'Content-Type': type },
    body: picked,
  });
  let data = null;
  try { data = await response.json(); } catch { /* empty body */ }
  if (!response.ok) {
    throw new Error((data && data.error) || `Upload failed (${response.status}).`);
  }
  return data;
};

// ─── Family accounts (no school) ────────────────────────────────────────────
//
// A parent signs up without a school, adds their children, and the children use
// the app on the parent's phone or their own. The server side is /api/family.
// Each "session" call answers with the same body as signing in, for the
// AuthContext's startSession.

const FAMILY_URL = `${BASE_HOST}/api/family`;
const PARENT_URL = `${BASE_HOST}/api/parent`;

export const familySignup = async ({ fullName, email, password, pin, consent }) => {
  const response = await api.post(`${FAMILY_URL}/signup`, { fullName, email, password, pin, consent });
  return response.data;
};

export const getFamilyChildren = async () => {
  const response = await api.get(`${FAMILY_URL}/children`);
  return response.data;
};

export const addFamilyChild = async ({ firstName, lastName, gradeName, username, pin }) => {
  const response = await api.post(`${FAMILY_URL}/children`, { firstName, lastName, gradeName, username, pin });
  return response.data;
};

export const updateFamilyChild = async (id, changes) => {
  const response = await api.put(`${FAMILY_URL}/children/${id}`, changes);
  return response.data;
};

export const removeFamilyChild = async (id) => {
  const response = await api.delete(`${FAMILY_URL}/children/${id}`);
  return response.data;
};

/** The parent opens a child's profile on this phone. */
export const openChildProfile = async (id) => {
  const response = await api.post(`${FAMILY_URL}/children/${id}/session`);
  return response.data;
};

/** A child's profile hands the phone back; needs the parent's PIN. */
export const openParentProfile = async (pin) => {
  const response = await api.post(`${FAMILY_URL}/parent-session`, { pin });
  return response.data;
};

export const changeParentPin = async (currentPassword, pin) => {
  const response = await api.put(`${FAMILY_URL}/pin`, { currentPassword, pin });
  return response.data;
};

// Quests and rewards a parent sets. School parents have these too; the app
// offers them to family accounts, where they are the whole point.

export const assignParentQuest = async ({ studentId, title, xpReward }) => {
  const response = await api.post(`${PARENT_URL}/assign-quest`, { studentId, title, xpReward });
  return response.data;
};

/** Renames a quest or changes its XP, any time before it is approved. */
export const editParentQuest = async (questId, { title, xpReward }) =>
  (await api.post(`${PARENT_URL}/quests/${questId}/edit`, { title, xpReward })).data;

export const approveParentQuest = async (questId) => {
  const response = await api.post(`${PARENT_URL}/approve-quest/${questId}`);
  return response.data;
};

export const addParentReward = async ({ studentId, title, xpCost }) => {
  const response = await api.post(`${PARENT_URL}/rewards`, { studentId, title, xpCost });
  return response.data;
};

/** action: 'approve' | 'hold' | 'deliver' */
export const decideParentReward = async (rewardId, action) => {
  const response = await api.post(`${PARENT_URL}/rewards/${rewardId}/${action}`);
  return response.data;
};

// ─── Family store, streaks, badges, avatars, goals ──────────────────────────

export const getKidHome = async () => (await api.get(`${FAMILY_URL}/kid/home`)).data;
export const getKidProfile = async () => (await api.get(`${FAMILY_URL}/kid/profile`)).data;
export const setKidAvatar = async (key) => (await api.put(`${FAMILY_URL}/kid/avatar`, { key })).data;
export const setKidGoal = async (rewardId) => (await api.put(`${FAMILY_URL}/kid/goal`, { rewardId })).data;
export const getKidStore = async () => (await api.get(`${FAMILY_URL}/kid/store`)).data;
export const addKidWish = async ({ title, emoji }) => (await api.post(`${FAMILY_URL}/kid/wishes`, { title, emoji })).data;
export const buyStoreItem = async (id) => (await api.post(`${FAMILY_URL}/kid/store/${id}/buy`)).data;

export const getFamilyStore = async (studentId) =>
  (await api.get(`${FAMILY_URL}/store`, { params: { studentId } })).data;
export const addFamilyStoreItem = async ({ studentId, title, emoji, xpCost, repeatable }) =>
  (await api.post(`${FAMILY_URL}/store`, { studentId, title, emoji, xpCost, repeatable })).data;
export const priceWish = async (id, xpCost, repeatable) =>
  (await api.post(`${FAMILY_URL}/store/${id}/price`, { xpCost, repeatable })).data;
export const declineWish = async (id) => (await api.post(`${FAMILY_URL}/store/${id}/decline`)).data;
export const archiveStoreItem = async (id) => (await api.post(`${FAMILY_URL}/store/${id}/archive`)).data;
export const markStoreItemGiven = async (id) => (await api.post(`${FAMILY_URL}/store/${id}/given`)).data;
export const getChildProfile = async (id) => (await api.get(`${FAMILY_URL}/children/${id}/profile`)).data;

/** Saves the signed-in person's colour theme (a palette id) to their account. */
export const saveUserTheme = async (theme) => (await api.put(`${BASE_HOST}/api/mobile/user/theme`, { theme })).data;

// ─── Volunteer tasks (family) ───────────────────────────────────────────────

/**
 * A child sends something helpful they did, with an optional photo. Multipart,
 * built the same way as uploadProfilePhoto (see the note there on web vs native).
 */
export const submitVolunteerTask = async ({ title, note, emoji, photo }) => {
  const token = await AsyncStorage.getItem('userToken');
  const form = new FormData();
  const headers = { Authorization: `Bearer ${token}` };
  form.append('title', title);
  if (note) form.append('note', note);
  if (emoji) form.append('emoji', emoji);
  if (photo) {
    const type = photo.mimeType || (photo.uri.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg');
    const name = type === 'image/png' ? 'photo.png' : 'photo.jpg';
    if (Platform.OS === 'web') {
      const picked = await (await fetch(photo.uri)).blob();
      form.append('photo', await downscaleImage(picked, name), name);
    } else {
      form.append('photo', { uri: photo.uri, name, type });
      headers['Content-Type'] = 'multipart/form-data';
    }
  } else if (Platform.OS !== 'web') {
    headers['Content-Type'] = 'multipart/form-data';
  }
  const response = await axios.post(`${FAMILY_URL}/kid/volunteer`, form, { headers });
  return response.data;
};

export const getMyVolunteerTasks = async () => (await api.get(`${FAMILY_URL}/kid/volunteer`)).data;
export const getChildVolunteerTasks = async (studentId) =>
  (await api.get(`${FAMILY_URL}/volunteer`, { params: { studentId } })).data;
export const reviewVolunteerTask = async (id, { rewarded, xp, comment }) =>
  (await api.post(`${FAMILY_URL}/volunteer/${id}/review`, { rewarded, xp, comment })).data;

// ─── Parent insights (family) ───────────────────────────────────────────────

/** Everything waiting for the parent, across all their children. */
export const getFamilyInbox = async () => (await api.get(`${FAMILY_URL}/inbox`)).data;
/** What one child seems drawn to: sports, reading, art... */
export const getChildInterests = async (id) => (await api.get(`${FAMILY_URL}/children/${id}/interests`)).data;

// ─── Daily quests (family) ──────────────────────────────────────────────────

/** Sets a daily quest for one child (studentId) or every child (studentId null). */
export const createDailyQuest = async (body) => (await api.post(`${FAMILY_URL}/daily-quests`, body)).data;
export const getChildDailyQuests = async (studentId) => (await api.get(`${FAMILY_URL}/daily-quests`, { params: { studentId } })).data;
export const editDailyQuest = async (id, { title, xpPerDay, bonusXp }) =>
  (await api.post(`${FAMILY_URL}/daily-quests/${id}/edit`, { title, xpPerDay, bonusXp })).data;
export const stopDailyQuest = async (id) => (await api.post(`${FAMILY_URL}/daily-quests/${id}/stop`)).data;
export const reviewDailyDay = async (dayId, approved) => (await api.post(`${FAMILY_URL}/daily-quests/days/${dayId}/review`, { approved })).data;
/** The child says today is done. */
export const tickDailyQuest = async (id) => (await api.post(`${FAMILY_URL}/kid/daily-quests/${id}/done`)).data;
export const skipDailyQuest = async (id) => (await api.post(`${FAMILY_URL}/kid/daily-quests/${id}/skip`)).data;
