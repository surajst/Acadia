import { useFonts } from 'expo-font';
import { Nunito_700Bold, Nunito_800ExtraBold, Nunito_900Black } from '@expo-google-fonts/nunito';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, Redirect, usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useColorScheme } from '@/components/useColorScheme';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { canOpen, ROLE_HOME } from '../constants/routeAccess';
import { wheelRole } from '../constants/wheel';
import { SCREEN_TITLES } from '../constants/screenTitles';
import DocumentTitle from '../components/DocumentTitle';
// Aliased: expo-router also exports a `ThemeProvider` (light/dark nav chrome,
// used below for the Stack) -- unrelated to the app's own brand-colour theme.
import { ThemeProvider as AppThemeProvider } from '@/context/ThemeContext';
import { ProfilePhotoProvider } from '@/context/ProfilePhotoContext';
import NoticeHost from '@/components/ui/NoticeHost';
import CelebrationHost from '@/components/fun/Celebration';
import T from '../constants/theme';
import LoginScreen from './index';
import { isStandalone, startPwa } from '@/utils/pwa';
import LaunchScreen from '@/components/LaunchScreen';
import StudentTabBar, { useHasStudentTabs } from '@/components/student/StudentTabBar';

export {
  // Catch any errors thrown by the Layout component.
  ErrorBoundary,
} from 'expo-router';

export const unstable_settings = {
  // Ensure that reloading on `/modal` keeps a back button present.
  initialRouteName: '(tabs)',
};

// Prevent the splash screen from auto-hiding before asset loading is complete.
SplashScreen.preventAutoHideAsync();

// Web only (a no-op natively). At module load rather than in an effect: the
// browser's install prompt fires once, early, and only to listeners already there.
startPwa();

export default function RootLayout() {
  const [loaded, error] = useFonts({
    SpaceMono: require('../assets/fonts/SpaceMono-Regular.ttf'),
    // The rounded face of the family kid screens (components/kid/kidTheme.ts).
    Nunito_700Bold,
    Nunito_800ExtraBold,
    Nunito_900Black,
  });

  // Expo Router uses Error Boundaries to catch errors in the navigation tree.
  useEffect(() => {
    if (error) throw error;
  }, [error]);

  useEffect(() => {
    if (loaded) {
      SplashScreen.hideAsync();
    }
  }, [loaded]);

  // SafeAreaProvider is what makes useSafeAreaInsets() return real numbers.
  // Without it every inset is zero, and nothing says so: the tab bar sat under
  // the Android navigation bar, bottom sheets had their last row cut off by it,
  // and ClassRosterModal's own edges={['bottom']} quietly did nothing. It has
  // to wrap everything, because react-navigation's tab bar reads the insets too.
  return (
    <SafeAreaProvider>
      <AppThemeProvider>
        <AuthProvider>
          {/* Inside AuthProvider: it reads the profile, which needs a token. */}
          <ProfilePhotoProvider>
            <RootLayoutGate fontsLoaded={loaded} />
            {/*
              Outside every screen and above them, so a message is not lost when
              the screen that raised it unmounts -- which is exactly what happens
              when a failed save navigates away.
            */}
            <NoticeHost />
            {/* Confetti and the level-up card, above everything (family screens). */}
            <CelebrationHost />
          </ProfilePhotoProvider>
        </AuthProvider>
      </AppThemeProvider>
    </SafeAreaProvider>
  );
}

type RootLayoutGateProps = {
  fontsLoaded: boolean;
};

/**
 * How long the launch screen stays up at least, when ACADIA is opened as an
 * app (native, or the installed web app). Loading usually takes less than this,
 * and without a floor "ACADIA by Concept" would flash past unread. A browser tab
 * gets no floor: someone following a link should not wait for a logo.
 */
const LAUNCH_MIN_MS = 900;

function useLaunchFloor() {
  // false on the first render everywhere, the static HTML included, so the
  // client's first render matches what the server drew.
  const [done, setDone] = useState(false);
  useEffect(() => {
    const isApp = Platform.OS !== 'web' || isStandalone();
    const t = setTimeout(() => setDone(true), isApp ? LAUNCH_MIN_MS : 0);
    return () => clearTimeout(t);
  }, []);
  return done;
}

function RootLayoutGate({ fontsLoaded }: RootLayoutGateProps) {
  const { userToken, isLoading } = useAuth();
  const floorDone = useLaunchFloor();

  if (!fontsLoaded || isLoading || !floorDone) {
    return <LaunchScreen />;
  }

  if (!userToken) {
    return <LoginScreen />;
  }

  // Keyed on the token so that switching profile on a family phone (parent to
  // child and back) starts the signed-in app afresh: the previous person's
  // dashboard data, screen stack and child selection must not carry over.
  return <ProtectedStack key={userToken} />;
}

/**
 * Sends a signed-in user back to their own home if they reach a screen that is
 * not theirs.
 *
 * <p>The API was already locked down -- a parent's token gets 403 on every teacher
 * endpoint -- but the app let a parent open /gradebook by address, which rendered
 * "Create assessments and enter scores" above "No classes assigned". Nothing
 * leaked, because no data arrived; what leaked was the impression that a parent
 * belongs there, and a screen of controls that cannot work.
 *
 * <p>A redirect rather than Expo Router route groups: groups would mean moving a
 * dozen files and rewriting every router.push target, and the outcome asked for is
 * that the person ends up at their own home. constants/routeAccess.ts holds the
 * map, so the rule is one list rather than a check scattered across screens.
 */
function RouteGuard({ children }: { children: React.ReactNode }) {
  const { userRole, accountType } = useAuth();
  const pathname = usePathname();

  if (!canOpen(wheelRole(userRole, accountType), pathname)) {
    return <Redirect href={ROLE_HOME as never} />;
  }
  return <>{children}</>;
}

function ProtectedStack() {
  const colorScheme = useColorScheme();
  const studentTabs = useHasStudentTabs();

  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      {/* Names the browser tab after whichever screen is open. Outside the
          guard, so a redirect still leaves the tab correctly named. */}
      <DocumentTitle />
      <RouteGuard>
      {/* The navigator and, for a school student, the tab bar under it: in a
          column rather than floating over it, so no screen's last row is
          hidden behind the bar. */}
      <View style={{ flex: 1 }}>
      {/* headerTintColor was #fff on a light header, so every stack screen's
          title and back arrow were white on near-white -- invisible. That is
          why the child profile and recognition screens appeared to have no
          heading at all. */}
      {/* headerBackTitle is set once here rather than per screen: without it the
          back control is named after the route it returns to, so a screen reader
          announced "(tabs), back" on the teacher Gradebook and "index, back" on
          student Challenges. Route names are not words for a person. */}
      <Stack screenOptions={{
        contentStyle: { backgroundColor: T.bg },
        headerStyle: { backgroundColor: T.bg },
        headerTintColor: T.text,
        headerBackTitle: 'Back',
        headerBackButtonDisplayMode: 'minimal',
      }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="modal" options={{ presentation: 'modal' }} />
        {/* Had no title anywhere -- not declared here, and no inline
            Stack.Screen in the file -- so its header read the raw route name. */}
        <Stack.Screen name="notifications" options={{ title: SCREEN_TITLES.notifications }} />
        <Stack.Screen name="teacher" options={{ title: SCREEN_TITLES.teacher }} />
        <Stack.Screen name="verification" options={{ title: SCREEN_TITLES.verification }} />
        <Stack.Screen name="tasks" options={{ title: SCREEN_TITLES.tasks }} />
        <Stack.Screen name="task-new" options={{ title: SCREEN_TITLES['task-new'] }} />
        <Stack.Screen name="gradebook" options={{ title: SCREEN_TITLES.gradebook }} />
        <Stack.Screen name="timetable" options={{ title: SCREEN_TITLES.timetable }} />
        <Stack.Screen name="student-timetable" options={{ title: SCREEN_TITLES['student-timetable'] }} />
        <Stack.Screen name="student-news" options={{ title: SCREEN_TITLES['student-news'] }} />
        <Stack.Screen name="student-results" options={{ title: SCREEN_TITLES['student-results'] }} />
        <Stack.Screen name="marketplace" options={{ title: SCREEN_TITLES.marketplace }} />
      </Stack>
      {studentTabs ? <StudentTabBar /> : null}
      </View>
      </RouteGuard>
    </ThemeProvider>
  );
}
