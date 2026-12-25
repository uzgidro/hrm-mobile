import React from 'react';
import { View, ScrollView, StyleSheet, TouchableOpacity, Linking } from 'react-native';
import { Text } from '@/ui/scaled';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import { useAuthStore } from '@/store/authStore';
import { canCrudEmployees, isDeputy, isMasterAdmin, isHR } from '@/utils/roles';
import { AccountActions } from '../components/AccountActions';
import { glass } from '@/theme/tokens';
import { useTheme, useThemedStyles } from '@/theme/ThemeProvider';
import type { ThemeColors } from '@/theme/palettes';
import { ff } from '@/theme/typography';
import { WorkExperience, Education } from '@/types';
import { Icon, type IconName } from '@/components/Icon';
import { Screen } from '@/components/Screen';
import { ScreenHeader, HeaderAction } from '@/components/ScreenHeader';
import { LoadingView, ErrorState, EmptyState } from '@/components/StateViews';
import { EmployeeAvatar } from '@/components/EmployeeAvatar';
import { formatUzPhone, telUrl } from '@/utils/phone';
import { employeeDetailQuery, nationalityOptionsQuery } from '../api/queries';
import { nationalityLabel, timeRange } from '../utils/format';
import { useSensitiveScreen } from '@/lib/screenPrivacy';
import { DocumentsCard } from '../components/DocumentsCard';
import { ManualAttendanceButton } from '../components/ManualAttendanceButton';

export default function EmployeeDetailScreen() {
  // JShShIR / pasport / manzil — skrinshot va ilovalar almashtirgichida yopiq.
  useSensitiveScreen();
  const { t } = useTranslation();
  const { user } = useAuthStore();
  const params = useLocalSearchParams<{ id?: string }>();
  const employeeId = params.id ? Number(params.id) : user?.employee?.id;
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();

  const isOwnProfile = employeeId === user?.employee?.id;
  // Own profile → see everything. Other employees → only the roles the BACKEND
  // also lets through: master-admin / admin / kadr (HR) / ministr / deputy
  // (EmployeeService._can_view_employee_pii). Until 2026-07-30 this gate lived
  // ONLY here — `GET /employees/{id}` returned passport/JShShIR/address to any
  // same-branch colleague, so the client was the only thing hiding it. The
  // server now masks those fields; keeping the two lists in sync means deputy
  // sees the section that is actually populated instead of a block of dashes.
  const canViewSensitive =
    isOwnProfile || isMasterAdmin(user) || isHR(user) || isDeputy(user) || user?.type === 'admin';

  const { data: employee = null, isLoading, refetch } = useQuery(employeeDetailQuery(employeeId ?? 0));
  // Millat kodi ("uzb") → nom: v2 kabi ma'lumotnomadan (faqat maydon ko'rinadigan bo'lsa so'raladi).
  const nationalities = useQuery(nationalityOptionsQuery(canViewSensitive && !!employee?.nationality));

  // Xodim kartasi yo'q hisob (master-admin, admin, kiosk) o'z «Ma'lumotnoma»sini ochsa — id yo'q.
  // Ilgari bu holat cheksiz skelet edi (so'rov o'chiq, `loading` doim true); v2 MyProfilePage
  // bunday hisobga «xodim profili yo'q» deydi.
  if (!employeeId) {
    return (
      <Screen edges={['top', 'bottom']}>
        <ScreenHeader title={t('employees.detailTitle')} />
        <EmptyState gutter title={t('employees.noEmployeeCard')} message={t('employees.noEmployeeCardHint')} />
      </Screen>
    );
  }

  if (isLoading) {
    return (
      <Screen edges={['top', 'bottom']}>
        <LoadingView />
      </Screen>
    );
  }

  if (!employee) {
    return (
      <Screen edges={['top', 'bottom']}>
        <ScreenHeader title={t('employees.detailTitle')} />
        <ErrorState title={t('employees.detailNotFound')} onRetry={() => refetch()} />
      </Screen>
    );
  }

  const workDays = (employee.working_days || [])
    .map((d) => t(`employees.dayShort.${d}`, { defaultValue: '' }))
    .filter(Boolean)
    .join(', ');

  return (
    <Screen edges={['top', 'bottom']}>
      <ScreenHeader
        title={t('employees.detailTitle')}
        right={isOwnProfile ? <HeaderAction icon="edit" onPress={() => router.push('/profile-edit')} /> : undefined}
      />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.avatarCard}>
          <View style={styles.avatarWrap}>
            <EmployeeAvatar emp={employee} size={84} />
          </View>
          <Text style={styles.fullName}>{employee.legal_name}</Text>
          {employee.job_position?.name && <Text style={styles.position}>{employee.job_position.name}</Text>}
          {employee.department?.name && <Text style={styles.department}>{employee.department.name}</Text>}
        </View>

        <TouchableOpacity
          style={styles.attendanceBtn}
          onPress={() =>
            router.push({ pathname: '/employee-calendar', params: { id: employeeId, name: employee.legal_name } })
          }
          activeOpacity={0.85}
        >
          <Icon name="calendar" size={18} color={colors.onPrimary} />
          <Text style={styles.attendanceBtnText}>{t('employees.attendance')}</Text>
        </TouchableOpacity>

        <View style={styles.manual}>
          <ManualAttendanceButton employee={employee} />
        </View>
        {canCrudEmployees(user) && (
          <AccountActions
            employeeId={employeeId}
            name={employee.legal_name ?? `#${employeeId}`}
            email={employee.email}
            isSelf={isOwnProfile}
          />
        )}

        {canViewSensitive && (
          <Section styles={styles} title={t('employees.section.personal')} icon="user">
            <InfoRow styles={styles} label={t('employees.field.birthDate')} value={employee.birth_date ? dayjs(employee.birth_date).format('DD.MM.YYYY') : null} />
            <InfoRow styles={styles} label={t('employees.field.gender')} value={employee.gender != null ? t(`employees.gender.${employee.gender}`, { defaultValue: '' }) || null : null} />
            <InfoRow styles={styles} label={t('employees.field.nationality')} value={nationalityLabel(employee.nationality, nationalities.data)} />
            <InfoRow styles={styles} label={t('employees.field.marital')} value={employee.maritial_status ? (t(`employees.marital.${employee.maritial_status}`, { defaultValue: '' }) || employee.maritial_status) : null} />
            <InfoRow styles={styles} label={t('employees.field.address')} value={employee.address} />
          </Section>
        )}

        <Section styles={styles} title={t('employees.section.contact')} icon="phone">
          <InfoRow styles={styles} label={t('employees.field.phone')} value={formatUzPhone(employee.phone_number)} callable />
          <InfoRow styles={styles} label={t('employees.field.internalPhone')} value={employee.internal_phone_number} />
          <InfoRow styles={styles} label={t('employees.field.email')} value={employee.email} />
          {/* `undefined` = the server does not know the field yet. */}
          {(employee.login_name || (canViewSensitive && employee.login_name === null)) && (
            <>
              <InfoRow styles={styles} label={t('loginName.label')} value={employee.login_name || t('loginName.notSet')} />
            </>
          )}
        </Section>

        {canViewSensitive && (
          <Section styles={styles} title={t('employees.section.work')} icon="briefcase">
            <InfoRow styles={styles} label={t('employees.field.department')} value={employee.department?.name} />
            <InfoRow styles={styles} label={t('employees.field.position')} value={employee.job_position?.name} />
            <InfoRow
              styles={styles}
              label={t('employees.field.razryad')}
              value={
                employee.effective_razryad != null
                  ? `${employee.effective_razryad} (${t(employee.razryad != null ? 'employees.razryadOwn' : 'employees.razryadFromTitle')})`
                  : null
              }
            />
            <InfoRow styles={styles} label={t('employees.field.hireDate')} value={employee.job_acceptance_date ? dayjs(employee.job_acceptance_date).format('DD.MM.YYYY') : null} />
            <InfoRow styles={styles} label={t('employees.field.workHours')} value={timeRange(employee.working_hours_start, employee.working_hours_end)} />
            <InfoRow styles={styles} label={t('employees.field.lunch')} value={timeRange(employee.lunch_start_time, employee.lunch_end_time)} />
            <InfoRow styles={styles} label={t('employees.field.workDays')} value={workDays || null} />
            <InfoRow styles={styles} label={t('employees.field.supervisor')} value={employee.supervisor?.legal_name} />
          </Section>
        )}

        {canViewSensitive && (employee.personal_identification_number || employee.taxpayer_identification_number || employee.pasport_series) && (
          <Section styles={styles} title={t('employees.section.documents')} icon="idcard">
            <InfoRow styles={styles} label={t('employees.field.pinfl')} value={employee.personal_identification_number} />
            <InfoRow styles={styles} label={t('employees.field.inn')} value={employee.taxpayer_identification_number} />
            <InfoRow styles={styles} label={t('employees.field.passport')} value={employee.pasport_series && employee.pasport_number ? `${employee.pasport_series} ${employee.pasport_number}` : null} />
            <InfoRow styles={styles} label={t('employees.field.passportIssuedBy')} value={employee.pasport_issue_by} />
            <InfoRow styles={styles} label={t('employees.field.jshshir')} value={employee.pasport_individual_number} />
            <InfoRow styles={styles} label={t('employees.field.pensionAccount')} value={employee.individual_accumulative_pension_account_number} />
          </Section>
        )}

        {canViewSensitive && (employee.work_experiences?.length ?? 0) > 0 && (
          <Section styles={styles} title={t('employees.section.experience')} icon="building">
            {employee.work_experiences!.map((exp: WorkExperience) => (
              <View key={exp.id} style={styles.historyItem}>
                <Text style={styles.historyTitle}>{exp.company_name}</Text>
                <Text style={styles.historySubtitle}>{exp.position}</Text>
                <Text style={styles.historyDate}>
                  {dayjs(exp.start_date).format('DD.MM.YYYY')} – {exp.is_current ? t('employees.presentToDate') : dayjs(exp.end_date).format('DD.MM.YYYY')}
                </Text>
              </View>
            ))}
          </Section>
        )}

        {canViewSensitive && (employee.educations?.length ?? 0) > 0 && (
          <Section styles={styles} title={t('employees.section.education')} icon="graduation">
            {employee.educations!.map((edu: Education) => (
              <View key={edu.id} style={styles.historyItem}>
                <Text style={styles.historyTitle}>{edu.institution_name}</Text>
                <Text style={styles.historySubtitle}>{edu.faculty_name} — {edu.degree_name}</Text>
                <Text style={styles.historyDate}>
                  {dayjs(edu.start_date).format('DD.MM.YYYY')} – {edu.is_current ? t('employees.presentToDate') : dayjs(edu.end_date).format('DD.MM.YYYY')}
                </Text>
              </View>
            ))}
          </Section>
        )}

        <DocumentsCard employee={employee} />

        <View style={{ height: 32 }} />
      </ScrollView>
    </Screen>
  );
}

/** The rows that will really be drawn: a line belongs between two of them, not around an empty one. */
function shownRows(children: React.ReactNode): React.ReactElement[] {
  return React.Children.toArray(children).flatMap((child) => {
    if (!React.isValidElement<{ children?: React.ReactNode; value?: string | null }>(child)) return [];
    if (child.type === React.Fragment) return shownRows(child.props.children);
    return child.type === InfoRow && !child.props.value ? [] : [child];
  });
}

function Section({ styles, title, icon, children }: { styles: any; title: string; icon: IconName; children: React.ReactNode }) {
  const { colors } = useTheme();
  const rows = shownRows(children);
  if (rows.length === 0) return null;
  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Icon name={icon} size={18} color={colors.textSecondary} />
        <Text style={styles.sectionTitle}>{title}</Text>
      </View>
      <View style={styles.sectionBody}>
        {rows.map((row, i) => (
          <React.Fragment key={i}>
            {i > 0 && <Divider styles={styles} />}
            {row}
          </React.Fragment>
        ))}
      </View>
    </View>
  );
}

function InfoRow({ styles, label, value, callable }: { styles: any; label: string; value?: string | null; callable?: boolean }) {
  if (!value) return null;
  if (callable) {
    // Tap opens the dialer with tel:+998XXXXXXXXX (see utils/phone).
    const url = telUrl(value);
    if (url) {
      return (
        <TouchableOpacity
          style={styles.infoRow}
          activeOpacity={0.7}
          onPress={() => { Linking.openURL(url).catch(() => {}); }}
          accessibilityRole="link"
          testID="employee-phone-call"
        >
          <Text style={styles.infoLabel}>{label}</Text>
          <Text style={[styles.infoValue, styles.infoValueLink]}>{value}</Text>
        </TouchableOpacity>
      );
    }
  }
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
  );
}

function Divider({ styles }: { styles: any }) {
  return <View style={styles.divider} />;
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    content: { paddingHorizontal: 16, paddingTop: 16 },

    avatarCard: {
      alignItems: 'center', paddingVertical: 24, ...glass(c, { soft: true }),
      borderRadius: 30, marginBottom: 12,
    },
    avatarWrap: { marginBottom: 12 },
    fullName: { fontSize: 19, ...ff('900'), color: c.text, marginBottom: 4, textAlign: 'center' },
    position: { fontSize: 13, color: c.primaryLight, ...ff('700'), marginBottom: 2 },
    department: { fontSize: 12, color: c.textMuted, ...ff('700') },

    attendanceBtn: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
      gap: 10, backgroundColor: c.primary, borderRadius: 26, paddingVertical: 14, marginBottom: 12 },
    manual: { marginBottom: 12 },
    attendanceBtnIcon: { fontSize: 18, ...ff('700') },
    attendanceBtnText: { fontSize: 15, ...ff('800'), color: c.onPrimary },

    section: {
      ...glass(c, { soft: true }), borderRadius: 24,
      marginBottom: 12, overflow: 'hidden',
    },
    sectionHeader: {
      flexDirection: 'row', alignItems: 'center', gap: 10,
      paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.cardBorder,
    },
    sectionEmoji: { fontSize: 16, ...ff('700') },
    sectionTitle: { fontSize: 14, ...ff('800'), color: c.text },
    sectionBody: { paddingHorizontal: 16, paddingVertical: 4 },

    infoRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', paddingVertical: 11, gap: 12 },
    infoLabel: { fontSize: 13, color: c.textMuted, flex: 1, ...ff('700') },
    infoValueLink: { color: c.brandStrong },
    infoValue: { fontSize: 13, ...ff('700'), color: c.text, flex: 2, textAlign: 'right' },
    divider: { height: StyleSheet.hairlineWidth, backgroundColor: c.cardBorder },

    historyItem: { paddingVertical: 12 },
    historyTitle: { fontSize: 14, ...ff('800'), color: c.text, marginBottom: 3 },
    historySubtitle: { fontSize: 13, color: c.textSecondary, marginBottom: 4, ...ff('700') },
    historyDate: { fontSize: 12, color: c.textMuted, ...ff('700') },
  });
