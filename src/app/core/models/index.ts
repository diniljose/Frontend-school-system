// ── API Response Models ──
export interface ApiResponse<T = any> {
  statusCode: number;
  message: string;
  data: T;
  timestamp?: string;
}

export interface PaginatedResult<T = any> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNext: boolean;
  hasPrevious: boolean;
}

export interface PaginatedResponse<T = any> extends ApiResponse<PaginatedResult<T>> {}

// ── Auth Models ──
export interface LoginRequest { email: string; password: string; schoolCode?: string; }
export interface RegisterRequest { firstName: string; lastName: string; email: string; password: string; role?: string; schoolCode?: string; }
export interface RegisterSchoolRequest {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  schoolName: string;
  phoneNumber?: string;
  schoolAddress?: string;
  schoolEmail?: string;
  schoolPhone?: string;
}
export interface AuthResponse { accessToken: string; refreshToken: string; user: User; school?: SchoolInfo; }
export interface SchoolInfo {
  id: string;
  name: string;
  code: string;
  settings?: Pick<SchoolSettings, 'academicYearStart' | 'academicYearEnd'>;
  academicYearStart?: number;
  academicYearEnd?: number;
}

// ── User Model ──
export interface User {
  _id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: UserRole;
  roleCode?: string;
  permissions?: string[]; // Dynamic permissions from role
  school?: string | School;
  isActive: boolean;
  avatar?: string;
  phone?: string;
  lastLogin?: string;
  createdAt?: string;
  updatedAt?: string;
  /** the school gave or reset this password: choose your own before going on */
  mustChangePassword?: boolean;
}

export enum UserRole {
  PLATFORM_ADMIN = 'platform_admin', // Software owner/developer - manages the SaaS platform
  PRINCIPAL = 'principal', // School's top administrator
  VICE_PRINCIPAL = 'vice_principal',
  TEACHER = 'teacher',
  CLASS_TEACHER = 'class_teacher',
  PARENT = 'parent',
  STUDENT = 'student',
  ACCOUNTANT = 'accountant',
  LIBRARIAN = 'librarian',
  RECEPTIONIST = 'receptionist',
}

// Backward compatibility aliases
export const SUPER_ADMIN = UserRole.PLATFORM_ADMIN;
export const SCHOOL_ADMIN = UserRole.PRINCIPAL;

// ── School Model ──
export interface School {
  _id: string;
  name: string;
  code: string;
  slug: string;
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  zipCode?: string;
  phone?: string;
  email?: string;
  website?: string;
  logo?: string;
  settings?: SchoolSettings;
  features?: Record<string, boolean>;
  isActive: boolean;
  createdAt?: string;
}

export interface SchoolSettings {
  academicYearStart?: number;
  academicYearEnd?: number;
  currency?: string;
  timezone?: string;
  dateFormat?: string;
  workingDays?: string[];
}

// ── Student Model ──
export interface Student {
  _id: string;
  firstName: string;
  middleName?: string;
  lastName: string;
  email?: string;
  dateOfBirth?: string;
  gender?: string;
  admissionNumber: string;
  admissionDate?: string;
  currentClass?: string | ClassModel;
  currentSection?: string;
  currentAcademicYear?: string;
  rollNumber?: string;
  status?: string;
  contact?: { phone?: string; address?: string; };
  photo?: string;
  school?: string;
  transportInfo?: StudentTransportInfo;
  parents?: any[];
  createdAt?: string;
  updatedAt?: string;
}

export interface StudentTransportInfo {
  usesTransport: boolean;
  distanceKm?: number;
}

// ── Teacher Model ──
export interface Teacher {
  _id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  subjects?: string[] | Subject[];
  qualification?: string;
  experience?: number;
  joiningDate?: string;
  assignedClasses?: string[];
  school?: string;
  user?: string | User;
  employeeId?: string;
  staffId?: string;
  createdAt?: string;
}

// ── Parent Model ──
export interface Parent {
  _id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  relationship?: 'father' | 'mother' | 'guardian' | string;
  alternatePhone?: string;
  children?: string[] | Student[];
  occupation?: string;
  workplace?: string;
  address?: {
    street?: string;
    city?: string;
    state?: string;
    country?: string;
    zipCode?: string;
  };
  isActive?: boolean;
  isPrimary?: boolean;
  school?: string;
  user?: string | User;
  createdAt?: string;
}

// ── Class Model ──
export interface ClassSection {
  name: string;
  capacity?: number;
  classTeacher?: string | Teacher;
}

export interface ClassModel {
  _id: string;
  name: string;
  grade?: number;
  sections?: ClassSection[];
  capacity?: number;
  classTeacher?: string | Teacher;
  academicYear?: string;
  school?: string;
  createdAt?: string;
}

// ── Subject Model ──
export interface Subject {
  _id: string;
  name: string;
  code?: string;
  type?: string;
  classes?: Array<string | ClassModel>;
  teacher?: string | Teacher;
  periodsPerWeek?: number;
  maxMarks?: number;
  passingMarks?: number;
  assessmentScheme?: AssessmentScheme;
  classAssessmentSchemes?: ClassAssessmentScheme[];
  school?: string;
}

export interface AssessmentComponent {
  name: string;
  category: 'theory' | 'assignment' | 'lab' | 'internal' | 'external' | 'other';
  maxMarks: number;
}

export interface AssessmentScheme {
  components: AssessmentComponent[];
  passingMarks: number;
}

export interface ClassAssessmentScheme extends AssessmentScheme {
  class: string | ClassModel;
}

// ── Academic Year ──
export interface AcademicYear {
  _id: string;
  name: string;
  startDate?: string | null;
  endDate?: string | null;
  datePrecision?: 'year' | 'month' | 'day';
  isCurrent: boolean;
  school?: string;
}

// ── Enrollment ──
export interface Enrollment {
  _id: string;
  student: string | Student;
  class: string | ClassModel;
  section: string;
  academicYear: string | AcademicYear;
  rollNumber?: string;
  status: EnrollmentStatus;
  result?: string; // pass, fail, promoted, retained, pending
  percentage?: number;
  rank?: number;
  enrollmentDate?: string;
  withdrawalDate?: string;
  withdrawalReason?: string;
  remarks?: string;
  enrolledBy?: string | User;
  previousEnrollment?: {
    academicYear: string;
    class: string;
    section: string;
    rollNumber: string;
  };
  createdAt?: string;
  updatedAt?: string;
}

export enum EnrollmentStatus {
  ACTIVE = 'active',
  COMPLETED = 'completed',
  WITHDRAWN = 'withdrawn',
  TRANSFERRED = 'transferred',
  PROMOTED = 'promoted',
  PASSED = 'passed',
  FAILED = 'failed',
  RETAINED = 'retained',
}

// ── Attendance ──
export interface Attendance {
  period?: number;
  remark?: string;
  markedBy?: string | User;
}

export enum AttendanceStatus {
  PRESENT = 'present',
  ABSENT = 'absent',
  LATE = 'late',
  HALF_DAY = 'half_day',
  EXCUSED = 'excused',
}

export interface AttendanceRecord {
  student: string;
  status: AttendanceStatus;
  remark?: string;
}

// ── Exam ──
export interface Exam {
  _id: string;
  name: string;
  examType?: string;
  academicYear?: string;
  startDate?: string;
  endDate?: string;
  classes?: string[];
  subjects?: string[];
  school?: string;
  createdAt?: string;
}

// ── Result ──
export interface Result {
  _id: string;
  student: string | Student;
  exam: string | Exam;
  class: string | ClassModel;
  academicYear?: string;
  subjects: ResultSubject[];
  totalMarks?: number;
  obtainedMarks?: number;
  percentage?: number;
  grade?: string;
  rank?: number;
  remarks?: string;
  isPublished?: boolean;
}

export interface ResultSubject {
  subject: string | Subject;
  maxMarks: number;
  obtainedMarks: number;
  grade?: string;
  remarks?: string;
}

// ── Fee ──
export interface Fee {
  _id: string;
  student: string | Student;
  class?: string | ClassModel;
  section?: string;
  academicYear?: string;
  feeStructure?: string;
  periodType?: FeePeriodType;
  periodNumber?: number;
  periodLabel?: string;
  month?: number;
  year?: number;
  totalAmount?: number;
  paidAmount?: number;
  dueAmount?: number;
  balanceAmount?: number;
  netAmount?: number;
  discount?: number;
  fine?: number;
  status?: FeeStatus;
  dueDate?: string;
  feeComponents?: FeeComponent[];
  payments?: Payment[];
  discounts?: Discount[];
  fines?: Fine[];
  isCustom?: boolean;
  remarks?: string;
}

export enum FeeStatus {
  PENDING = 'pending',
  PARTIAL = 'partial',
  PAID = 'paid',
  OVERDUE = 'overdue',
  WAIVED = 'waived',
}

export enum FeePeriodType {
  MONTHLY = 'monthly',
  QUARTERLY = 'quarterly',
  HALF_YEARLY = 'half_yearly',
  YEARLY = 'yearly',
}

export enum BillingCycle {
  MONTHLY = 'monthly',
  QUARTERLY = 'quarterly',
  HALF_YEARLY = 'half_yearly',
  YEARLY = 'yearly',
}

export enum SplitOption {
  NO_SPLIT = 'no_split',
  MONTHLY = 'monthly',
  QUARTERLY = 'quarterly',
  HALF_YEARLY = 'half_yearly',
}

export interface FeeStructure {
  _id: string;
  academicYear: string | AcademicYear;
  class: string | ClassModel;
  section?: string;
  name: string;
  billingCycle: BillingCycle;
  splitOption?: SplitOption;
  components: FeeComponentDef[];
  totalAmount: number;
  dueDays?: number[];
  lateFeePenalty?: number;
  gracePeriodDays?: number;
  isActive: boolean;
  description?: string;
}

export interface FeeComponentDef {
  name: string;
  amount: number;
  isOptional?: boolean;
  description?: string;
  pricingType?: FeeComponentPricingType;
  appliesTo?: FeeComponentApplicability;
  distanceTiers?: FeeDistanceTier[];
}

export enum FeeComponentPricingType {
  FIXED = 'fixed',
  DISTANCE_TIERED = 'distance_tiered',
}

export enum FeeComponentApplicability {
  ALL_STUDENTS = 'all_students',
  TRANSPORT_USERS = 'transport_users',
}

export interface FeeDistanceTier {
  maxDistanceKm: number | null;
  amount: number;
}

export interface FeeComponent {
  name: string;
  amount: number;
  dueDate?: string;
  calculationDetails?: {
    pricingType: string;
    distanceKm?: number;
    distanceBand?: string;
  };
}
export interface Payment { 
  amount: number; 
  method?: string; 
  paymentMethod?: string;
  date?: string; 
  paidAt?: string;
  transactionId?: string;
  remarks?: string; 
}
export interface Discount { amount: number; reason?: string; }
export interface Fine { amount: number; reason?: string; }

// ── Transport ──
export interface Transport {
  _id: string;
  vehicleNumber: string;
  vehicleType?: string;
  make?: string;
  model?: string;
  year?: number;
  capacity: number;
  routeName: string;
  routeNumber?: string;
  stops?: TransportStop[];
  driver?: TransportDriver;
  attendant?: TransportAttendant;
  assignedStudents?: string[];
  status?: string;
  monthlyFee?: number;
  currentLocation?: GpsLocation;
  locationHistory?: GpsLocation[];
  maintenanceRecords?: MaintenanceRecord[];
  school?: string;
}

export interface TransportStop { name: string; pickupTime?: string; dropTime?: string; latitude?: number; longitude?: number; order?: number; }
export interface TransportDriver { name: string; phone?: string; licenseNumber?: string; licenseExpiry?: string; }
export interface TransportAttendant { name: string; phone?: string; }
export interface GpsLocation { latitude: number; longitude: number; speed?: number; timestamp?: string; }
export interface MaintenanceRecord { date?: string; type?: string; description?: string; cost?: number; vendor?: string; nextDueDate?: string; }

// ── Transfer ──
export interface Transfer {
  _id: string;
  student: string | Student;
  type?: string;
  status?: string;
  transferDate?: string;
  reason?: string;
  externalSchoolName?: string;
  externalSchoolAddress?: string;
  certificateNumber?: string;
  createdAt?: string;
}

// ── Promotion ──
export interface Promotion {
  _id: string;
  student: string | Student;
  fromClass: string | ClassModel;
  toClass?: string | ClassModel;
  fromAcademicYear: string;
  toAcademicYear?: string;
  fromSection?: string;
  toSection?: string;
  status?: string;
  remarks?: string;
  createdAt?: string;
}

// ── Timetable ──
export interface Timetable {
  _id: string;
  class: string | ClassModel;
  section?: string;
  academicYear?: string;
  schedule?: DaySchedule[];
}

export interface DaySchedule {
  day: string;
  periods: TimetablePeriod[];
}

export interface TimetablePeriod {
  periodNumber: number;
  startTime: string;
  endTime: string;
  subject?: string | Subject;
  teacher?: string | Teacher;
  type?: string;
}

// ── Notification ──
export interface Notification {
  _id: string;
  title: string;
  message: string;
  type?: string;
  priority?: string;
  recipientType?: string;
  recipientIds?: string[];
  isRead?: boolean;
  createdAt?: string;
}

// ── Subscription ──
export interface Subscription {
  _id: string;
  school: string | School;
  plan?: string;
  startDate?: string;
  endDate?: string;
  maxStudents?: number;
  maxTeachers?: number;
  amount?: number;
  status?: string;
}

// ── Dashboard Stats (flat version for component use) ──
export interface DashboardStats {
  totalStudents: number;
  totalTeachers: number;
  totalClasses: number;
  totalParents: number;
  attendanceRate: number;
  feeCollectionRate: number;
  totalFeeCollected: number;
  totalFeePending: number;
  /** Money received this calendar month */
  feeReceivedThisMonth?: number;
  /** % change in money received vs last month (null when no data last month) */
  feeMonthChange?: number | null;
  activeTransport: number;
  upcomingExams: number;
  // Additional fields from backend
  activeStudents?: number;
  activeTeachers?: number;
  activeClasses?: number;
  totalSubjects?: number;
  totalEnrollments?: number;
  todayPresent?: number;
  todayAbsent?: number;
  todayLate?: number;
}

// ── Dashboard Stats API Response (nested backend format) ──
export interface DashboardStatsApiResponse {
  success: boolean;
  data: {
    overview?: {
      totalStudents?: number;
      activeStudents?: number;
      totalTeachers?: number;
      activeTeachers?: number;
      totalClasses?: number;
      activeClasses?: number;
      totalSubjects?: number;
      totalEnrollments?: number;
    };
    attendance?: {
      today?: {
        present?: number;
        absent?: number;
        late?: number;
        total?: number;
        percentage?: number | string;
      };
    };
    fees?: {
      thisMonth?: {
        total?: number;
        collected?: number;
        pending?: number;
        collectionPercentage?: number | string;
      };
    };
    enrollments?: {
      totalActive?: number;
      classWise?: any[];
    };
    events?: {
      upcoming?: any[];
      today?: any[];
      upcomingCount?: number;
      todayCount?: number;
    };
  };
}
