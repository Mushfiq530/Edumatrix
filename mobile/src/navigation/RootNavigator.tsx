import React, { useEffect, useMemo, useState } from 'react';
import { Alert, View } from 'react-native';
import { DarkTheme, DefaultTheme, NavigationContainer, createNavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator, NativeStackNavigationOptions } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useAuth } from '../auth/AuthContext';
import { Key, useLang, useT } from '../i18n';
import { fonts, useColors } from '../theme';
import { Button, Logo, Skeleton, StateView } from '../components/ui';
import { launchedFromPush, listenForPushes } from '../push/push';
import { getPrefs } from '../prefs/prefs';
import TabBar from './TabBar';
import OnboardingScreen from '../screens/auth/OnboardingScreen';
import LoginScreen from '../screens/auth/LoginScreen';
import RegisterScreen from '../screens/auth/RegisterScreen';
import ForgotPasswordScreen from '../screens/auth/ForgotPasswordScreen';
import ServerScreen, { ServerForm } from '../screens/auth/ServerScreen';
import ProfileScreen from '../screens/ProfileScreen';
import NotificationsScreen from '../screens/NotificationsScreen';
import ReportScreen from '../screens/account/ReportScreen';
import CertificateScreen from '../screens/student/CertificateScreen';
import HomeScreen from '../screens/student/HomeScreen';
import MyCoursesScreen from '../screens/student/MyCoursesScreen';
import LibraryScreen from '../screens/student/LibraryScreen';
import CourseDetailScreen from '../screens/student/CourseDetailScreen';
import VideoPlayerScreen from '../screens/student/VideoPlayerScreen';
import ApplyTeacherScreen from '../screens/student/ApplyTeacherScreen';
import ChangePasswordScreen from '../screens/account/ChangePasswordScreen';
import DeleteAccountScreen from '../screens/account/DeleteAccountScreen';
import LiveClassesScreen from '../screens/live/LiveClassesScreen';
import ScheduleLiveClassScreen from '../screens/live/ScheduleLiveClassScreen';
import TeacherDashboardScreen from '../screens/teacher/TeacherDashboardScreen';
import TeacherCoursesScreen from '../screens/teacher/TeacherCoursesScreen';
import CreateCourseScreen from '../screens/teacher/CreateCourseScreen';
import UploadScreen from '../screens/teacher/UploadScreen';
import WalletScreen from '../screens/teacher/WalletScreen';
import AdminDashboardScreen from '../screens/admin/AdminDashboardScreen';
import AdminUsersScreen from '../screens/admin/AdminUsersScreen';
import AdminReportsScreen from '../screens/admin/AdminReportsScreen';

const navRef = createNavigationContainerRef();
const openInbox = () => { if (navRef.isReady()) navRef.navigate('Notifications' as never); };
const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

type TabDef = { name: string; component: React.ComponentType<any>; title: Key; icon: string };
const STUDENT: TabDef[] = [
  { name: 'Home', component: HomeScreen, title: 'home', icon: 'home' },
  { name: 'MyCourses', component: MyCoursesScreen, title: 'myCourses', icon: 'book-open' },
  { name: 'Live', component: LiveClassesScreen, title: 'live', icon: 'radio' },
  { name: 'Library', component: LibraryScreen, title: 'library', icon: 'bookmark' },
  { name: 'Profile', component: ProfileScreen, title: 'profile', icon: 'user' },
];
const TEACHER: TabDef[] = [
  { name: 'Dashboard', component: TeacherDashboardScreen, title: 'dashboard', icon: 'grid' },
  { name: 'TeacherCourses', component: TeacherCoursesScreen, title: 'courses', icon: 'layers' },
  { name: 'Live', component: LiveClassesScreen, title: 'live', icon: 'radio' },
  { name: 'Wallet', component: WalletScreen, title: 'wallet', icon: 'credit-card' },
  { name: 'Profile', component: ProfileScreen, title: 'profile', icon: 'user' },
];
const ADMIN: TabDef[] = [
  { name: 'Dashboard', component: AdminDashboardScreen, title: 'dashboard', icon: 'grid' },
  { name: 'Users', component: AdminUsersScreen, title: 'users', icon: 'users' },
  { name: 'Reports', component: AdminReportsScreen, title: 'reports', icon: 'flag' },
  { name: 'Profile', component: ProfileScreen, title: 'profile', icon: 'user' },
];

function Tabs({ defs }: { defs: TabDef[] }) {
  const t = useT();
  return (
    <Tab.Navigator tabBar={(p) => <TabBar {...p} />} screenOptions={{ headerShown: false }}>
      {defs.map((d) => (
        <Tab.Screen key={d.name} name={d.name} component={d.component}
          options={{ title: t(d.title), tabBarIconName: d.icon } as object} />
      ))}
    </Tab.Navigator>
  );
}
const StudentTabs = () => <Tabs defs={STUDENT} />;
const TeacherTabs = () => <Tabs defs={TEACHER} />;
const AdminTabs = () => <Tabs defs={ADMIN} />;

function Splash() {
  const c = useColors();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, padding: 16, paddingTop: 60, gap: 14 }}>
      <Logo size={22} />
      <Skeleton height={160} r={28} style={{ marginTop: 12 }} />
      <Skeleton height={18} width="60%" /><Skeleton height={90} r={22} /><Skeleton height={90} r={22} />
    </View>
  );
}

function BootError({ retry }: { retry: () => void }) {
  const t = useT();
  const c = useColors();
  const [editing, setEditing] = useState(false);
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, padding: 16, paddingTop: 60 }}>
      <Logo size={22} />
      {editing ? (
        <View style={{ marginTop: 24 }}><ServerForm onSaved={() => { setEditing(false); retry(); }} /></View>
      ) : (
        <>
          <StateView error title={t('cannotReach')} action={t('retry')} onAction={retry} />
          <Button title={t('changeServer')} variant="ghost" icon="server" onPress={() => setEditing(true)} />
        </>
      )}
    </View>
  );
}

export default function RootNavigator() {
  const { user, booting, bootError, retryBoot } = useAuth();
  const t = useT();
  const c = useColors();
  const lang = useLang();
  const signedIn = !!user;

  // Foreground pushes show an alert; tapping a push (app in background) opens the inbox.
  useEffect(() => {
    if (!signedIn) return;
    return listenForPushes(openInbox, (title, body) =>
      Alert.alert(title, body, [{ text: 'Later', style: 'cancel' }, { text: 'View', onPress: openInbox }]));
  }, [signedIn]);

  const navTheme = useMemo(() => {
    const base = c.dark ? DarkTheme : DefaultTheme;
    return { ...base, colors: { ...base.colors, primary: c.brand3, background: c.bg, card: c.bg, text: c.text, border: c.line } };
  }, [c]);

  const stackOpts: NativeStackNavigationOptions = {
    headerStyle: { backgroundColor: c.bg },
    headerShadowVisible: false,
    headerTintColor: c.text,
    headerTitleStyle: { fontFamily: fonts[lang][700], fontSize: 17 },
    contentStyle: { backgroundColor: c.bg },
    animation: 'slide_from_right',
  };

  if (booting) return <Splash />;
  if (bootError) return <BootError retry={retryBoot} />;
  const Main = user?.role === 'admin' ? AdminTabs : user?.role === 'teacher' ? TeacherTabs : StudentTabs;
  const firstRun = !getPrefs().onboarded;
  return (
    <NavigationContainer theme={navTheme} ref={navRef} onReady={() => { if (signedIn) launchedFromPush().then((yes) => { if (yes) openInbox(); }); }}>
      <Stack.Navigator screenOptions={stackOpts}>
        {!user ? (
          <>
            {firstRun && <Stack.Screen name="Onboarding" component={OnboardingScreen} options={{ headerShown: false, animation: 'fade' }} />}
            <Stack.Screen name="Login" component={LoginScreen} options={{ headerShown: false, animation: 'fade' }} />
            <Stack.Screen name="Register" component={RegisterScreen} options={{ title: '' }} />
            <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} options={{ title: '' }} />
            <Stack.Screen name="Server" component={ServerScreen} options={{ title: t('serverAddress'), animation: 'slide_from_bottom' }} />
          </>
        ) : (
          <>
            <Stack.Screen name="Main" component={Main} options={{ headerShown: false, animation: 'fade' }} />
            <Stack.Screen name="CourseDetail" component={CourseDetailScreen} options={{ headerShown: false }} />
            <Stack.Screen name="VideoPlayer" component={VideoPlayerScreen} options={{ headerShown: false, animation: 'slide_from_bottom' }} />
            <Stack.Screen name="Certificate" component={CertificateScreen} options={{ title: t('certificate'), animation: 'slide_from_bottom' }} />
            <Stack.Screen name="Notifications" component={NotificationsScreen} options={{ title: t('notifications') }} />
            <Stack.Screen name="ApplyTeacher" component={ApplyTeacherScreen} options={{ title: t('applyTeach') }} />
            <Stack.Screen name="CreateCourse" component={CreateCourseScreen} options={{ title: t('newCourse'), animation: 'slide_from_bottom' }} />
            <Stack.Screen name="Upload" component={UploadScreen} options={{ title: t('addLesson'), animation: 'slide_from_bottom' }} />
            <Stack.Screen name="ScheduleLive" component={ScheduleLiveClassScreen} options={{ title: t('scheduleLive'), animation: 'slide_from_bottom' }} />
            <Stack.Screen name="ChangePassword" component={ChangePasswordScreen} options={{ title: t('changePassword') }} />
            <Stack.Screen name="DeleteAccount" component={DeleteAccountScreen} options={{ title: t('deleteAccount') }} />
            <Stack.Screen name="Report" component={ReportScreen} options={{ title: t('reportProblem') }} />
            <Stack.Screen name="Server" component={ServerScreen} options={{ title: t('serverAddress'), animation: 'slide_from_bottom' }} />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}
