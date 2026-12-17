// «Mutaxassisga yozish»: the reception writes a guest to a doctor of a specialty for a period, and the doctor's day list.
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { SANATORIUM_PROCEDURES_ASSIGN, SANATORIUM_PROCEDURES_ASSIGN_CHECK, SANATORIUM_PROCEDURES_DOCTOR_DAY } from '@/api/urls';
import { isMissingEndpoint } from '../simple/utils';
import { todayIso } from '../utils/sanatorium';
import type { AssignBody, AssignCheck, AssignResult, DoctorDay } from '../types2';
import { sanKeys } from './queries';

const quiet = { skipErrorToast: true };
const kk = (...p: unknown[]) => [...sanKeys.all, 'assign', ...p] as const;
export const assignKeys = {
  check: (body: Omit<AssignBody, 'allow_busy'>) => kk('check', body),
  doctorDay: (day: string, doctorId?: number) => kk('doctor-day', day, doctorId ?? 0),
};

/** Nothing is saved: lists the days with their conflicts. */
export const checkAssign = (body: AssignBody) => apiClient.post<AssignCheck>(SANATORIUM_PROCEDURES_ASSIGN_CHECK, body).then((r) => r.data);
export const assignSpecialist = (body: AssignBody) => apiClient.post<AssignResult>(SANATORIUM_PROCEDURES_ASSIGN, body).then((r) => r.data);

export const assignCheckQuery = (body: AssignBody, enabled: boolean) =>
  queryOptions({ queryKey: assignKeys.check(body), queryFn: () => checkAssign(body), enabled, retry: false, gcTime: 0, meta: quiet });

/** null = an older server without the route: the block stays hidden. */
export const fetchDoctorDay = async (day: string, doctorId?: number): Promise<DoctorDay | null> => {
  try {
    return (await apiClient.get<DoctorDay>(SANATORIUM_PROCEDURES_DOCTOR_DAY, { params: { day, ...(doctorId ? { doctor_staff_id: doctorId } : {}) } })).data ?? null;
  } catch (e) {
    if (isMissingEndpoint(e)) return null;
    throw e;
  }
};
export const doctorDayQuery = (day: string, enabled = true, doctorId?: number) =>
  queryOptions({
    queryKey: assignKeys.doctorDay(day, doctorId), queryFn: () => fetchDoctorDay(day, doctorId), enabled, retry: false, meta: quiet,
    // Other doctors send guests during the day: today is read again as often as the visit queue, unless the server has no such route.
    refetchInterval: (q) => (day === todayIso() && q.state.data !== null ? 20_000 : false),
  });

export function useAssignSpecialist() {
  const qc = useQueryClient();
  return useMutation({ meta: quiet, networkMode: 'always', mutationFn: assignSpecialist, onSuccess: () => qc.invalidateQueries({ queryKey: sanKeys.all }) });
}
