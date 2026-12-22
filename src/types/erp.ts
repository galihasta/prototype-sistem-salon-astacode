export type ModuleKey =
  | 'dashboard'
  | 'pusat'
  | 'reservasi'
  | 'member'
  | 'portal'
  | 'booking'
  | 'tugas'
  | 'kpi'
  | 'akuntansi'
  | 'master';

export type AccessLevel = 'full' | 'view' | 'none';

export type ReservationStatus =
  | 'booked'
  | 'checkin'
  | 'dilayani'
  | 'selesai'
  | 'batal'
  | 'tidak_datang';

export type AccountGroup =
  | 'Aset'
  | 'Kewajiban'
  | 'Modal'
  | 'Pendapatan'
  | 'Beban';

export interface Branch {
  id: string;
  code: string;
  name: string;
  address: string;
  phone: string;
  openHours: string;
  whatsapp: string;
  isActive: boolean;
}

export interface Role {
  id: string;
  name: string;
  description: string;
  isActive: boolean;
}

export interface StaffUser {
  id: string;
  name: string;
  email: string;
  password: string;
  roleId: string;
  branchId: string | 'all';
  isActive: boolean;
}

// key: `${branchId}:${roleId}:${moduleKey}`
export type PermissionMap = Record<string, AccessLevel>;

export interface AuditLog {
  id: string;
  timestamp: string; // ISO string
  userId: string;
  userName: string;
  branchName: string;
  module: string;
  action: 'create' | 'update' | 'delete' | 'post' | 'lock' | 'status' | 'login' | 'reset';
  detail: string;
}

export interface ServiceCategory {
  id: string;
  name: string;
  description: string;
  imageKey: 'hair' | 'facial' | 'nail' | 'hero';
  isActive: boolean;
}

export interface ServiceItem {
  id: string;
  categoryId: string;
  name: string;
  description: string;
  durationMin: number;
  prices: Record<string, number>; // branchId -> price in IDR
  isActive: boolean;
}

export interface PromoBanner {
  id: string;
  title: string;
  subtitle: string;
  discountLabel: string;
  branchId: string | 'all';
  validUntil: string; // YYYY-MM-DD
  isActive: boolean;
}

export interface MembershipTier {
  id: string;
  name: string;
  benefit: string;
  priority: number;
  discountPercent: number;
  isActive: boolean;
}

export interface VipMember {
  id: string;
  name: string;
  phone: string;
  tierId: string;
  branchId: string;
  email?: string;
  notes?: string;
  joinedAt: string; // YYYY-MM-DD
  isActive: boolean;
}

export interface Shift {
  id: string;
  name: string;
  startHour: string; // "09:00"
  endHour: string; // "17:00"
  isActive: boolean;
}

export interface Therapist {
  id: string;
  name: string;
  branchId: string;
  shiftId: string;
  capacityPerDay: number;
  specialty: string;
  isActive: boolean;
}

export interface Reservation {
  id: string;
  queueCode: string;
  date: string; // YYYY-MM-DD
  branchId: string;
  memberId?: string;
  customerName: string;
  tierLabel: string;
  phone: string;
  serviceId: string;
  therapistId: string | null;
  preferredTherapistId: string | null; // null = tercepat tersedia
  scheduledMin: number; // minutes from 00:00 (e.g. 9:00 = 540)
  durationMin: number;
  price: number;
  status: ReservationStatus;
  actualStartMin: number | null;
  actualEndMin: number | null;
  arrivedOrder: number;
  source: 'vip_portal' | 'admin' | 'walkin';
  notes: string;
  journalId?: string;
}

export interface Department {
  id: string;
  name: string;
  description: string;
  isActive: boolean;
}

export interface Position {
  id: string;
  name: string;
  departmentId: string;
  description: string;
  isActive: boolean;
}

export interface Employee {
  id: string;
  name: string;
  branchId: string;
  departmentId: string;
  positionId: string;
  shiftId: string;
  phone: string;
  therapistId?: string;
  joinDate: string;
  isActive: boolean;
}

export interface KpiIndicator {
  id: string;
  name: string;
  weight: number; // total ideally 100
  description: string;
  isActive: boolean;
}

export interface TaskStatus {
  id: string;
  name: string;
  order: number;
  colorKey: 'neutral' | 'info' | 'warn' | 'ok';
  isActive: boolean;
}

export interface PayrollComponent {
  id: string;
  name: string;
  type: 'Komisi' | 'Tunjangan' | 'Kehadiran' | 'Bonus KPI';
  referenceNote: string;
  isActive: boolean;
}

export interface AttachmentMeta {
  name: string;
  size: number;
  type: string;
  uploadedAt: string;
}

export interface TaskItem {
  id: string;
  title: string;
  description: string;
  branchId: string;
  assigneeId: string; // employeeId
  dueDate: string; // YYYY-MM-DD
  kpiIndicatorId: string;
  statusId: string;
  attachments: AttachmentMeta[];
  proofNotes: string;
  proofAttachments: AttachmentMeta[];
  submittedAt?: string;
  kpiScore?: number; // 1..5
  kpiComment?: string;
  ratedAt?: string;
  ratedBy?: string;
  createdAt: string;
}

export interface KpiSupervisorNote {
  id: string;
  employeeId: string;
  period: string; // YYYY-MM
  note: string;
  updatedAt: string;
}

export interface ManualDailyRecap {
  id: string;
  date: string; // YYYY-MM-DD
  branchId: string;
  employeeId: string;
  serviceName: string;
  customerLabel: string;
  durationMin: number;
  notes: string;
}

export interface AccountCategory {
  id: string;
  code: string;
  name: AccountGroup;
  normalBalance: 'debit' | 'credit';
  isActive: boolean;
}

export interface AccountSubcategory {
  id: string;
  categoryId: string;
  code: string;
  name: string;
  isActive: boolean;
}

export interface Account {
  id: string;
  code: string;
  name: string;
  subcategoryId: string;
  isCashBank: boolean;
  openingBalance: number;
  isActive: boolean;
}

export interface AccountMapping {
  id: string;
  key: string;
  label: string;
  debitAccountId: string;
  creditAccountId: string;
  description: string;
  isActive: boolean;
}

export interface AccountingPeriod {
  id: string;
  period: string; // YYYY-MM
  label: string;
  status: 'open' | 'locked';
  closedAt?: string;
  closedBy?: string;
}

export interface BankAccount {
  id: string;
  bankName: string;
  accountNumber: string;
  accountHolder: string;
  branchId: string | 'all';
  linkedAccountId: string;
  isActive: boolean;
}

export interface JournalLine {
  id: string;
  accountId: string;
  debit: number;
  credit: number;
  memo: string;
}

export interface JournalEntry {
  id: string;
  number: string;
  date: string; // YYYY-MM-DD
  branchId: string;
  description: string;
  status: 'draft' | 'posted';
  lines: JournalLine[];
  createdBy: string;
  createdAt: string;
  postedAt?: string;
  sourceReservationId?: string;
}

export interface ErpDatabase {
  version: number;
  branches: Branch[];
  roles: Role[];
  users: StaffUser[];
  permissions: PermissionMap;
  auditLogs: AuditLog[];
  serviceCategories: ServiceCategory[];
  services: ServiceItem[];
  promos: PromoBanner[];
  membershipTiers: MembershipTier[];
  vipMembers: VipMember[];
  shifts: Shift[];
  therapists: Therapist[];
  reservations: Reservation[];
  departments: Department[];
  positions: Position[];
  employees: Employee[];
  kpiIndicators: KpiIndicator[];
  taskStatuses: TaskStatus[];
  payrollComponents: PayrollComponent[];
  tasks: TaskItem[];
  kpiNotes: KpiSupervisorNote[];
  manualRecaps: ManualDailyRecap[];
  accountCategories: AccountCategory[];
  accountSubcategories: AccountSubcategory[];
  accounts: Account[];
  accountMappings: AccountMapping[];
  accountingPeriods: AccountingPeriod[];
  bankAccounts: BankAccount[];
  journals: JournalEntry[];
}
