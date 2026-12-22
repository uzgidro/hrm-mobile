import { Stack } from 'expo-router';

/** The wallpaper is drawn by the root layout, behind the whole group. */
export default function AuthLayout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: 'transparent' } }} />;
}
