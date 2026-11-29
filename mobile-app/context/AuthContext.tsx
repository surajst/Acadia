import AsyncStorage from '@react-native-async-storage/async-storage';
import { setSessionExpiredHandler } from '../services/api';
import {
  createContext,
  PropsWithChildren,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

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
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;

    const restoreSession = async () => {
      try {
        const [storedToken, storedRole, storedFirstName, storedLastName, storedSchoolName, storedAcademicYearName, storedAccountType] = await Promise.all([
          AsyncStorage.getItem('userToken'),
          AsyncStorage.getItem('userRole'),
          AsyncStorage.getItem('firstName'),
          AsyncStorage.getItem('lastName'),
          AsyncStorage.getItem('schoolName'),
          AsyncStorage.getItem('academicYearName'),
          AsyncStorage.getItem('accountType'),
        ]);

        if (isMounted) {
          setUserToken(storedToken);
          setUserRole(storedRole);
          setFirstName(storedFirstName);
          setLastName(storedLastName);
          setSchoolName(storedSchoolName);
          setAcademicYearName(storedAcademicYearName);
          setAccountType(storedAccountType || null);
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

  const startSession = useCallback((p: SessionPayload) =>
    login(p.token, p.role, p.firstName ?? '', p.lastName ?? '', p.schoolName ?? null, p.academicYearName ?? null, p.accountType ?? 'SCHOOL'),
  [login]);

  const logout = async () => {
    setUserToken(null);
    setUserRole(null);
    setFirstName(null);
    setLastName(null);
    setSchoolName(null);
    setAcademicYearName(null);
    setAccountType(null);
    await AsyncStorage.clear();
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