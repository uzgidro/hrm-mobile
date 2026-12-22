// The «Attendance» tab. Whoever watches the branch (HR, chairman, deputies, monitoring…) gets
// the passes as they happen and the day's roster; their own days are in Modules (`/tabel`).
// Everyone else keeps «My timesheet · Team». The route file composes: features do not import
// one another.
import { useTranslation } from 'react-i18next';
import MyTimesheetScreen from '@/features/timesheet/screens/MyTimesheetScreen';
import AttendanceDetailScreen from '@/features/attendance/screens/AttendanceDetailScreen';
import LiveFeedScreen from '@/features/dashboard/screens/LiveFeedScreen';
import AttendanceTabScreen from '@/features/shell/screens/AttendanceTabScreen';
import { useAuthStore } from '@/store/authStore';
import { useNavSettings } from '@/lib/navSettings';
import { watchesAttendance } from '@/utils/roles';
import { TabRoot } from '@/components/TabRoot';

export default function AttendanceTab() {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  useNavSettings();
  return (
    <TabRoot>
      {watchesAttendance(user) ? (
        <AttendanceTabScreen
          key="watch"
          segments={[
            { value: 'live', label: t('attendance.tabLive') },
            { value: 'team', label: t('attendance.tabStaff') },
          ]}
          renderSegment={(seg) => (seg === 'team' ? <AttendanceDetailScreen embedded /> : <LiveFeedScreen embedded />)}
        />
      ) : (
        <AttendanceTabScreen
          key="own"
          segments={[
            { value: 'mine', label: t('attendance.tabMine') },
            { value: 'team', label: t('attendance.tabTeam') },
          ]}
          renderSegment={(seg) => (seg === 'team' ? <AttendanceDetailScreen embedded /> : <MyTimesheetScreen embedded />)}
        />
      )}
    </TabRoot>
  );
}
