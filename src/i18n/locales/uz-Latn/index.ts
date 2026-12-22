// Barrel of all uz-Latn namespaces. Feature waves add a namespace file next to
// common.ts and register it here (and in the other three locale barrels).
import common from './common';
import status from './status';
import notifications from './notifications';
import errors from './errors';
import attendance from './attendance';
import leaves from './leaves';
import orders from './orders';
import letters from './letters';
import birthdays from './birthdays';
import news from './news';
import dashboard from './dashboard';
import visitors from './visitors';
import documents from './documents';
import kpi from './kpi';
import kpiCorp from './kpiCorp';
import timesheet from './timesheet';
import assistant from './assistant';
import projects from './projects';
import profile from './profile';
import employees from './employees';
import security from './security';
import auth from './auth';
import modules from './modules';
import components from './components';
import update from './update';
import ota from './ota';
import support from './support';
import terminals from './terminals';
import chairman from './chairman';
import directory from './directory';
import qrLogin from './qrLogin';
import password from './password';
import loginName from './loginName';
import tabs from './tabs';
import kpp from './kpp';
import monitoring from './monitoring';
import tabelSettings from './tabelSettings';
import weekendTabel from './weekendTabel';
import dictionaries from './dictionaries';
import customFields from './customFields';
import turnstiles from './turnstiles';
import branches from './branches';
import registrations from './registrations';
import users from './users';
import auditLog from './auditLog';
import lms from './lms';
import sysHealth from './sysHealth';
import vehicles from './vehicles';
import reports from './reports';
import medical from './medical';
import medicalExam from './medicalExam';
import medicalRequest from './medicalRequest';
import sanatorium0 from './sanatorium';
import sanatorium2 from './sanatorium2';
import san1 from './san1';
import sanSimple from './sanSimple';
import sanFlow from './sanFlow';
import sanBulk from './sanBulk';
import sanCare from './sanCare';
import sanDay from './sanDay';
import sanVisit from './sanVisit';
import sanTurn from './sanTurn';
import sanGuide from './sanGuide';
import sanGuests from './sanGuests';
import sanStaff from './sanStaff';
import sanStaffBot from './sanStaffBot';
import sanPlaces from './sanPlaces';
import sanCatalog from './sanCatalog';
import sanMgmt from './sanMgmt';
import zoom from './zoom';
import health from './health';
import inspections from './inspections';
import checkin from './checkin';
import learning from './learning';
import trainings from './trainings';
import workPlan from './workPlan';
import services from './services';
import videoGuide from './videoGuide';
import staff from './staff';
import structure from './structure';
import hrQuality from './hrQuality';
import responsibles from './responsibles';
import regStatus from './regStatus';
import ijro from './ijro';
import chrono from './chrono';
import orderTypes from './orderTypes';
import tempOrders from './tempOrders';
import talent from './talent';

export default {
  common,
  status,
  notifications,
  errors,
  attendance,
  leaves,
  orders,
  letters,
  birthdays,
  news,
  dashboard,
  visitors,
  documents,
  kpi,
  kpiCorp,
  timesheet,
  assistant,
  projects,
  profile,
  employees,
  security,
  auth,
  modules,
  components,
  update,
  ota,
  support,
  terminals,
  chairman,
  directory,
  qrLogin,
  password,
  loginName,
  tabs,
  kpp,
  monitoring,
  tabelSettings,
  weekendTabel,
  dictionaries,
  customFields,
  turnstiles,
  branches,
  registrations,
  users,
  auditLog,
  lms,
  sysHealth,
  vehicles,
  reports,
  medical,
  medicalExam,
  medicalRequest,
  sanatorium: { ...sanatorium0, s2: sanatorium2.s2, errors: { ...sanatorium0.errors, ...sanatorium2.errors } },
  san1,
  sanSimple,
  sanFlow,
  sanBulk,
  sanCare,
  sanDay,
  sanVisit,
  sanTurn,
  sanGuide,
  sanGuests,
  sanStaff,
  sanStaffBot,
  sanPlaces,
  sanCatalog,
  sanMgmt,
  zoom,
  health,
  inspections,
  checkin,
  learning,
  trainings,
  workPlan,
  services,
  videoGuide,
  staff,
  structure,
  hrQuality,
  responsibles,
  regStatus,
  ijro,
  chrono,
  orderTypes,
  tempOrders,
  talent,
} as const;
