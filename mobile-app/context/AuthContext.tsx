import AsyncStorage from '@react-native-async-storage/async-storage';
import { applySessionTheme, currentPaletteId, registerThemeSaver } from './ThemeContext';
import { saveUserTheme, setSessionExpiredHandler } from '../services/api';
import { clearCache } from '../utils/cache';
import {
  createContext,
  PropsWithChildren,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

/** The colours a family child starts with before choosing their own. */
const KIDS_START_THEME = 'currentPurple';

type AuthContextValue = {
  userToken: string | null;
  userRole: string | null;
  firstName: string | null;
  lastName: string | null;
  schoolName: string | null;
  academicYearName: string | null;
  /** 'SCHOOL' or 'FAMILY'. Null on sessions saved before families existed, which are all schools. */
  accountType: string | null;
  isLoading: boolean;
  login: (token: string, role: string, firstName: string, lastName: string, schoolName?: string | null, academicYearName?: string | null, accountType?: string | null) => Promise<void>;
  /** Starts a session from the body the server sends on sign-in, sign-up or a profile switch. */
  startSession: (payload: SessionPayload) => Promise<void>;
  logout: () => Promise<void>;
};

export type SessionPayload = {
  token: string;
  role: string;
  firstName?: string | null;
  lastName?: string | null;
  schoolName?: string | null;
  academicYearName?: string | null;
  accountType?: string | null;
  /** The person's saved colour theme (a palette id), or null for the default. */
  theme?: string | null;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: PropsWithChildren) {
  const [userToken, setUserToken] = useState<string | null>(null);
  const [userRole, setUserRole] = useState<string | null>(null);
  const [firstName, setFirstName] = useState<string | null>(null);
  const [lastName, setLastName] = useState<string | null>(null);
  const [schoolName, setSchoolName] = useState<string | null>(null);
  const [academicYearName, setAcademicYearName] = useState<string | null>(null);
  const [accountType, setAccountType] = useState<string | null>(null);
  /** The colour theme saved on the signed-in person's account (null: none saved yet). */
  const [userTheme, setUserTheme] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;

    const restoreSession = async () => {
      try {
        const [storedToken, storedRole, storedFirstName, storedLastName, storedSchoolName, storedAcademicYearName, storedAccountType, storedUserTheme] = await Promise.all([
          AsyncStorage.getItem('userToken'),
          AsyncStorage.getItem('userRole'),
          AsyncStorage.getItem('firstName'),
          AsyncStorage.getItem('lastName'),
          AsyncStorage.getItem('schoolName'),
          AsyncStorage.getItem('academicYearName'),
          AsyncStorage.getItem('accountType'),
          AsyncStorage.getItem('userTheme'),
        ]);

        if (isMounted) {
          setUserToken(storedToken);
          setUserRole(storedRole);
          setFirstName(storedFirstName);
          setLastName(storedLastName);
          setSchoolName(storedSchoolName);
          setAcademicYearName(storedAcademicYearName);
          setAccountType(storedAccountType || null);
          setUserTheme(storedUserTheme || null);
        }
      } catch (error) {
        console.error('Unable to restore the authentication session:', error);
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    void restoreSession();

    return () => {
      isMounted = false;
    };
  }, []);

  // Stable (only state setters and storage inside), so startSession can depend on it.
  const login = useCallback(async (token: string, role: string, firstName: string, lastName: string, schoolName?: string | null, academicYearName?: string | null, accountType?: string | null) => {
    clearCache();
    await AsyncStorage.multiSet([
      ['accountType', accountType ?? 'SCHOOL'],
      ['userToken', token],
      ['userRole', role],
      ['firstName', firstName],
      ['lastName', lastName],
      ['schoolName', schoolName ?? ''],
      ['academicYearName', academicYearName ?? ''],
    ]);
    setUserToken(token);
    setUserRole(role);
    setFirstName(firstName);
    setLastName(lastName);
    setSchoolName(schoolName ?? null);
    setAcademicYearName(academicYearName ?? null);
    setAccountType(accountType ?? 'SCHOOL');
  }, []);

  // While someone is signed in, a theme they pick is saved to their account.
  // An account with no theme yet (everyone before themes followed people)
  // adopts the one this phone already shows, so nobody's colours change.
  useEffect(() => {
    if (!userToken) {
      registerThemeSaver(null);
      return;
    }
    const save = (id: string) => {
      setUserTheme(id);
      AsyncStorage.setItem('userTheme', id).catch(() => {});
      saveUserTheme(id).catch(() => {});
    };
    registerThemeSaver(save);
    if (!userTheme) save(currentPaletteId());
    return () => registerThemeSaver(null);
  }, [userToken, userTheme]);

  const startSession = useCallback(async (p: SessionPayload) => {
    // A new person on this phone: nothing the last one loaded may show.
    clearCache();
    // Each person's colours, the moment their session starts -- including when
    // a parent and a child hand one phone back and forth.
    // A family child who hasn't picked colours yet starts on the purple kids' look.
    const startTheme = p.theme ?? (p.accountType === 'FAMILY' && p.role === 'STUDENT' ? KIDS_START_THEME : null);
    applySessionTheme(startTheme);
    setUserTheme(p.theme ?? null);
    try { await AsyncStorage.setItem('userTheme', p.theme ?? ''); } catch { /* shown anyway */ }
    await login(p.token, p.role, p.firstName ?? '', p.lastName ?? '', p.schoolName ?? null, p.academicYearName ?? null, p.accountType ?? 'SCHOOL');
  }, [login]);

  const logout = async () => {
    clearCache();
    setUserToken(null);
    setUserRole(null);
    setFirstName(null);
    setLastName(null);
    setSchoolName(null);
    setAcademicYearName(null);
    setAccountType(null);
    setUserTheme(null);
    // Clear the session, but keep what belongs to the phone rather than the
    // person: the theme it last showed, the sounds switch, and which levels and
    // badges this phone has already celebrated.
    try {
      const keys = await AsyncStorage.getAllKeys();
      const keep = (k: string) => k === 'acadia-theme-palette-id' || k === 'acadia-sounds-on'
        || k.startsWith('acadia-level:') || k.startsWith('acadia-badges:');
      await AsyncStorage.multiRemove(keys.filter((k) => !keep(k)));
    } catch {
      await AsyncStorage.clear();
    }
  };


  // The API client cannot call a hook, so it holds a handler instead and this
  // registers logout into it. A 401 from any request then clears the session the
  // same way the Log out button does -- and because the route gate in
  // app/_layout.tsx renders sign-in whenever userToken is null, that is all it
  // takes to get the person there.
  //
  // Declared after logout, not before: referencing it earlier is a
  // use-before-declaration that eslint rejects outright.
  useEffect(() => {
    setSessionExpiredHandler(async () => {
      await logout();
    });
    return () => setSessionExpiredHandler(null);
  }, []);

  const value = useMemo(
    () => ({
      userToken,
      userRole,
      firstName,
      lastName,
      schoolName,
      academicYearName,
      accountType,
      isLoading,
      login,
      startSession,
      logout,
    }),
    [userToken, userRole, firstName, lastName, schoolName, academicYearName, accountType, isLoading, login, startSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider.');
  }

  return context;
}